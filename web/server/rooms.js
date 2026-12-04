import { byId, isPlayableId } from '../src/lib/catalog.js';

const lifespan = 6 * 60 * 60 * 1000;
const codePattern = /^[A-F0-9]{8}$/;
const idPattern = /^[a-f0-9-]{36}$/i;

function reply(value, status = 200) {
  return Response.json(value, { status, headers: { 'cache-control': 'no-store' } });
}

function cleanState(raw, now) {
  if (!raw || !Array.isArray(raw.queue) || !raw.queue.length || raw.queue.length > 80
      || raw.queue.some(id => !isPlayableId(id))
      || !Number.isInteger(raw.index) || raw.index < 0 || raw.index >= raw.queue.length
      || !Number.isFinite(raw.position) || typeof raw.playing !== 'boolean') {
    return null;
  }
  const track = byId[raw.queue[raw.index]];
  const focus = raw.focus;
  const validFocus = focus && Number.isFinite(focus.remaining) && [25, 50].includes(focus.minutes)
    && ['Calm', 'Focus', 'Energy'].includes(focus.mood);
  return {
    queue: raw.queue,
    index: raw.index,
    position: Math.max(0, Math.min(track?.duration ?? 86400, raw.position)),
    playing: raw.playing,
    updatedAt: now,
    focus: validFocus ? {
      minutes: focus.minutes,
      mood: focus.mood,
      remaining: Math.min(focus.minutes * 60, Math.max(0, focus.remaining)),
      running: focus.running === true && raw.playing,
    } : null,
  };
}

export async function roomsApi(request, db) {
  const url = new URL(request.url);
  const parts = url.pathname.split('/').filter(Boolean);
  const code = parts[2];
  const action = parts[3];
  const method = request.method;
  const now = Date.now();
  if (parts[0] !== 'api' || parts[1] !== 'rooms') return reply({ error: 'Not found.' }, 404);
  if (method !== 'GET' && request.headers.has('origin') && request.headers.get('origin') !== url.origin) {
    return reply({ error: 'Request origin does not match.' }, 403);
  }
  if (method === 'POST' && !code) {
    const body = await request.json().catch(() => null);
    const state = cleanState(body?.state, now);
    if (!state) return reply({ error: 'Choose a track before starting a room.' }, 400);
    const key = crypto.randomUUID();
    const newCode = crypto.randomUUID().slice(0, 8).toUpperCase();
    await db.prepare('DELETE FROM rooms WHERE expires_at <= ?').bind(now).run();
    await db.prepare('INSERT INTO rooms VALUES (?, ?, ?, ?, ?)').bind(
      newCode, key, JSON.stringify(state), now, now + lifespan,
    ).run();
    return reply({ code: newCode, key, state, serverTime: now }, 201);
  }
  if (!codePattern.test(code ?? '') || parts.length > 4) return reply({ error: 'Room not found.' }, 404);
  const room = await db.prepare('SELECT * FROM rooms WHERE code = ? AND expires_at > ?').bind(code, now).first();
  if (!room) return reply({ error: 'This room was closed or the invite expired.' }, 404);
  const isHost = request.headers.get('authorization') === `Bearer ${room.host_key}`;
  if (method === 'GET' && !action) {
    const people = await db.prepare('SELECT name FROM room_members WHERE code = ? AND seen_at > ? ORDER BY name')
      .bind(code, now - 15_000).all();
    return reply({ code, state: JSON.parse(room.state), guests: people.results.map(row => row.name), serverTime: now });
  }
  if (method === 'POST' && action === 'presence') {
    const body = await request.json().catch(() => null);
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 28) : '';
    if (!idPattern.test(body?.member ?? '') || !name) return reply({ error: 'Enter a display name to join.' }, 400);
    const old = await db.prepare('SELECT member FROM room_members WHERE code = ? AND member = ?').bind(code, body.member).first();
    if (!old) {
      await db.prepare('DELETE FROM room_members WHERE code = ? AND seen_at <= ?').bind(code, now - 15_000).run();
      const count = await db.prepare('SELECT COUNT(*) AS count FROM room_members WHERE code = ?').bind(code).first();
      if (count.count >= 24) return reply({ error: 'This room is full.' }, 409);
    }
    await db.prepare(`INSERT INTO room_members VALUES (?, ?, ?, ?)
      ON CONFLICT(code, member) DO UPDATE SET name = excluded.name, seen_at = excluded.seen_at`)
      .bind(code, body.member, name, now).run();
    return reply({ ok: true });
  }
  if (method === 'DELETE' && action === 'presence') {
    const member = url.searchParams.get('member');
    if (!idPattern.test(member ?? '')) return reply({ error: 'Invalid member.' }, 400);
    await db.prepare('DELETE FROM room_members WHERE code = ? AND member = ?').bind(code, member).run();
    return reply({ ok: true });
  }
  if (action || !['PUT', 'DELETE'].includes(method)) return reply({ error: 'Not found.' }, 404);
  if (!isHost) return reply({ error: 'Only the host controls playback.' }, 403);
  if (method === 'DELETE') {
    await db.prepare('DELETE FROM rooms WHERE code = ? AND host_key = ?').bind(code, room.host_key).run();
    return reply({ ok: true });
  }
  const body = await request.json().catch(() => null);
  const state = cleanState(body?.state, now);
  if (!state) return reply({ error: 'Invalid playback update.' }, 400);
  await db.prepare('UPDATE rooms SET state = ? WHERE code = ? AND host_key = ?')
    .bind(JSON.stringify(state), code, room.host_key).run();
  return reply({ state, serverTime: now });
}
