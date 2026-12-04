// Fixed-window rate limits stored in the database, so they hold across every Worker instance.

export function clientIp(request) {
  return request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
}

/**
 * Count one hit for `key`. Returns { ok, retryAfter } where retryAfter is in seconds.
 * `limit` hits are allowed per `windowMs`.
 */
export async function hit(db, key, limit, windowMs, now = Date.now()) {
  const row = await db.prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?').bind(key).first();
  if (!row || row.reset_at <= now) {
    await db.prepare(`INSERT INTO rate_limits VALUES (?, 1, ?)
      ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at`).bind(key, now + windowMs).run();
    return { ok: true, retryAfter: 0 };
  }
  if (row.count >= limit) return { ok: false, retryAfter: Math.ceil((row.reset_at - now) / 1000) };
  await db.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
  return { ok: true, retryAfter: 0 };
}

export function tooMany(retryAfter, error = 'Too many requests. Try again in a little while.') {
  return Response.json({ error }, {
    status: 429, headers: { 'retry-after': String(Math.max(1, retryAfter)), 'cache-control': 'no-store' },
  });
}

/** Remove expired rows now and then so the tables stay small. */
export async function sweep(db, now = Date.now()) {
  if (Math.random() > 0.02) return;
  await db.prepare('DELETE FROM rate_limits WHERE reset_at <= ?').bind(now).run();
  await db.prepare('DELETE FROM search_cache WHERE expires_at <= ?').bind(now).run();
  await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();
}
