// One router for every /api/ request, shared by the Cloudflare Worker and the local Node server.
import { accountsApi } from './accounts.js';
import { roomsApi } from './rooms.js';
import { youtubeSearch } from './youtube.js';
import { clientIp, hit, sweep, tooMany } from './limits.js';

const SEARCH_CACHE_MS = 24 * 3_600_000;
// Each search costs about 101 of the 10,000 free daily YouTube units; keep a margin.
const SEARCHES_PER_DAY = 90;
const SEARCHES_PER_IP_HOUR = 25;

const securityHeaders = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

async function cachedSearch(request, db, key, fetchUpstream) {
  const url = new URL(request.url);
  const query = url.searchParams.get('q')?.trim() ?? '';
  // An empty query only reports whether search is on, and costs no quota.
  if (!key || !query || query.length > 120) return youtubeSearch(request, key, fetchUpstream);
  const cacheKey = query.toLowerCase().replace(/\s+/g, ' ');
  const now = Date.now();
  const cached = await db.prepare('SELECT body FROM search_cache WHERE query = ? AND expires_at > ?').bind(cacheKey, now).first();
  if (cached) return new Response(cached.body, { headers: { 'content-type': 'application/json', 'x-cache': 'hit' } });

  const perIp = await hit(db, `search-ip:${clientIp(request)}`, SEARCHES_PER_IP_HOUR, 3_600_000, now);
  if (!perIp.ok) return tooMany(perIp.retryAfter, 'You have searched a lot in the last hour. Try again later, or paste a YouTube link.');
  const daily = await hit(db, `search-day:${new Date(now).toISOString().slice(0, 10)}`, SEARCHES_PER_DAY, 86_400_000, now);
  if (!daily.ok) return tooMany(daily.retryAfter, 'Today’s YouTube search limit is used up. Paste a YouTube link instead; search returns tomorrow.');

  const response = await youtubeSearch(request, key, fetchUpstream);
  if (response.ok) {
    const body = await response.text();
    await db.prepare(`INSERT INTO search_cache VALUES (?, ?, ?)
      ON CONFLICT(query) DO UPDATE SET body = excluded.body, expires_at = excluded.expires_at`)
      .bind(cacheKey, body, now + SEARCH_CACHE_MS).run();
    return new Response(body, { status: response.status, headers: { 'content-type': 'application/json', 'x-cache': 'miss' } });
  }
  return response;
}

async function route(request, db, env, fetchUpstream) {
  const { pathname } = new URL(request.url);
  if (pathname === '/api/youtube/search') return cachedSearch(request, db, env.YOUTUBE_API_KEY, fetchUpstream);
  if (pathname.startsWith('/api/auth/') || pathname === '/api/library') return accountsApi(request, db);
  if (pathname === '/api/health') return Response.json({ ok: true });
  if (pathname === '/api/rooms' && request.method === 'POST') {
    const limit = await hit(db, `room:${clientIp(request)}`, 30, 3_600_000);
    if (!limit.ok) return tooMany(limit.retryAfter, 'Too many rooms created from this network. Try again later.');
  }
  return roomsApi(request, db);
}

export async function handleApi(request, db, env = {}, fetchUpstream = fetch) {
  let response;
  try {
    response = await route(request, db, env, fetchUpstream);
    await sweep(db).catch(() => {});
  } catch (error) {
    console.error(error);
    response = Response.json({ error: 'The service is unavailable. Try again.' }, { status: 500 });
  }
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(securityHeaders)) headers.set(name, value);
  if (!headers.has('cache-control')) headers.set('cache-control', 'no-store');
  return new Response(response.body, { status: response.status, headers });
}
