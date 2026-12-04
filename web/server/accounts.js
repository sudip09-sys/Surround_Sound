import { isPlayableId } from '../src/lib/catalog.js';
import { cleanLibrary } from '../src/lib/library.js';
import { clientIp, hit, tooMany } from './limits.js';

const COOKIE = 'ss_session';
const SESSION_DAYS = 30;
// Cloudflare Workers allow at most 100,000 PBKDF2 iterations.
const ITERATIONS = 100_000;
const MAX_LIBRARY_BYTES = 300_000;
const emailPattern = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const encoder = new TextEncoder();

const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const randomHex = size => hex(crypto.getRandomValues(new Uint8Array(size)));

function reply(value, status = 200, headers = {}) {
  return Response.json(value, { status, headers: { 'cache-control': 'no-store', ...headers } });
}

async function hashPassword(password, saltHex) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = Uint8Array.from(saltHex.match(/../g), byte => parseInt(byte, 16));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256);
  return hex(bits);
}

async function sha256(text) {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
}

/** Compare two equal-length hex strings without returning early. */
function sameHex(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function cookie(request, token, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function readCookie(request) {
  const raw = request.headers.get('cookie') ?? '';
  const match = raw.split(/;\s*/).find(part => part.startsWith(`${COOKIE}=`));
  const token = match?.slice(COOKIE.length + 1) ?? '';
  return /^[a-f0-9]{64}$/.test(token) ? token : '';
}

const publicUser = row => ({ name: row.name, email: row.email, createdAt: row.created_at });

async function startSession(db, request, userId, now) {
  const token = randomHex(32);
  await db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), userId, now, now + SESSION_DAYS * 86_400_000).run();
  return cookie(request, token, SESSION_DAYS * 86_400);
}

/** The signed-in user for this request, or null. */
export async function currentUser(db, request, now = Date.now()) {
  const token = readCookie(request);
  if (!token) return null;
  return await db.prepare(`SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?`).bind(await sha256(token), now).first() ?? null;
}

function readCredentials(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  return { email, password };
}

export async function accountsApi(request, db) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const now = Date.now();
  const ip = clientIp(request);

  // Block cross-site form posts (CSRF): writes must come from this site.
  if (method !== 'GET' && request.headers.get('origin') && request.headers.get('origin') !== url.origin) {
    return reply({ error: 'Request origin does not match.' }, 403);
  }

  if (path === '/api/auth/me' && method === 'GET') {
    const user = await currentUser(db, request, now);
    return reply({ user: user ? publicUser(user) : null });
  }

  if (path === '/api/auth/signup' && method === 'POST') {
    const limit = await hit(db, `signup:${ip}`, 5, 3_600_000, now);
    if (!limit.ok) return tooMany(limit.retryAfter, 'Too many new accounts from this network. Try again later.');
    const body = await request.json().catch(() => null);
    const { email, password } = readCredentials(body);
    const name = typeof body?.name === 'string' ? body.name.trim().replace(/\s+/g, ' ').slice(0, 40) : '';
    if (!name) return reply({ error: 'Enter your name.' }, 400);
    if (!emailPattern.test(email) || email.length > 254) return reply({ error: 'Enter a valid email address.' }, 400);
    if (password.length < 8 || password.length > 200) return reply({ error: 'Use a password of at least 8 characters.' }, 400);
    if (await db.prepare('SELECT 1 AS found FROM users WHERE email = ?').bind(email).first()) {
      return reply({ error: 'An account with this email already exists. Log in instead.' }, 409);
    }
    const id = crypto.randomUUID();
    const salt = randomHex(16);
    await db.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, email, name, await hashPassword(password, salt), salt, now).run();
    const setCookie = await startSession(db, request, id, now);
    return reply({ user: { name, email, createdAt: now } }, 201, { 'set-cookie': setCookie });
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const body = await request.json().catch(() => null);
    const { email, password } = readCredentials(body);
    const byIp = await hit(db, `login-ip:${ip}`, 20, 900_000, now);
    const byEmail = await hit(db, `login-email:${email}`, 8, 900_000, now);
    if (!byIp.ok || !byEmail.ok) {
      return tooMany(Math.max(byIp.retryAfter, byEmail.retryAfter), 'Too many sign-in attempts. Wait 15 minutes and try again.');
    }
    const user = await db.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    // Hash even when the email is unknown, so response time does not reveal which emails exist.
    const attempt = await hashPassword(password, user?.salt ?? '00'.repeat(16));
    if (!user || !sameHex(attempt, user.password_hash)) return reply({ error: 'Email or password is incorrect.' }, 401);
    const setCookie = await startSession(db, request, user.id, now);
    return reply({ user: publicUser(user) }, 200, { 'set-cookie': setCookie });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const token = readCookie(request);
    if (token) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    return reply({ ok: true }, 200, { 'set-cookie': cookie(request, '', 0) });
  }

  const user = await currentUser(db, request, now);
  if (!user) return reply({ error: 'Log in to continue.' }, 401);

  if (path === '/api/auth/account' && method === 'DELETE') {
    const body = await request.json().catch(() => null);
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!sameHex(await hashPassword(password, user.salt), user.password_hash)) {
      return reply({ error: 'Password is incorrect.' }, 401);
    }
    // Sessions and the saved library are removed by ON DELETE CASCADE.
    await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM libraries WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
    return reply({ ok: true }, 200, { 'set-cookie': cookie(request, '', 0) });
  }

  if (path === '/api/library' && method === 'GET') {
    const row = await db.prepare('SELECT data, updated_at FROM libraries WHERE user_id = ?').bind(user.id).first();
    return reply({ data: row ? JSON.parse(row.data) : null, updatedAt: row?.updated_at ?? 0 });
  }

  if (path === '/api/library' && method === 'PUT') {
    const limit = await hit(db, `library:${user.id}`, 90, 60_000, now);
    if (!limit.ok) return tooMany(limit.retryAfter);
    const text = await request.text();
    if (text.length > MAX_LIBRARY_BYTES) return reply({ error: 'Your library is too large to save.' }, 413);
    let body = null;
    try { body = JSON.parse(text); } catch { /* handled below */ }
    const data = cleanLibrary(body?.data, isPlayableId);
    if (!data) return reply({ error: 'Invalid library.' }, 400);
    const row = await db.prepare('SELECT data, updated_at FROM libraries WHERE user_id = ?').bind(user.id).first();
    // Another device saved since this one last loaded: send that copy back so the client can merge.
    if (row && Number(body.baseUpdatedAt) !== row.updated_at) {
      return reply({ error: 'Library changed on another device.', data: JSON.parse(row.data), updatedAt: row.updated_at }, 409);
    }
    const updatedAt = Math.max(now, (row?.updated_at ?? 0) + 1);
    await db.prepare(`INSERT INTO libraries VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`)
      .bind(user.id, JSON.stringify(data), updatedAt).run();
    return reply({ updatedAt });
  }

  return reply({ error: 'Not found.' }, 404);
}
