import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../server/local.mjs';
import { handleApi } from '../server/api.js';
import { cleanLibrary, mergeLibraries, hasContent, emptyLibrary } from '../src/lib/library.js';
import { isPlayableId } from '../src/lib/catalog.js';

const site = 'https://surround.test';

function client(db, ip = '203.0.113.7') {
  let cookie = '';
  return async function call(method, path, body, extra = {}) {
    const headers = { 'cf-connecting-ip': ip, origin: site, ...extra };
    if (cookie) headers.cookie = cookie;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await handleApi(new Request(site + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    }), db);
    const set = response.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
    return { status: response.status, body: await response.json(), headers: response.headers, setCookie: set };
  };
}

test('sign up, stay signed in, log out, log back in', async () => {
  const db = openDatabase(':memory:');
  const call = client(db);
  assert.deepEqual((await call('GET', '/api/auth/me')).body, { user: null });

  const signup = await call('POST', '/api/auth/signup', { name: ' Sudip ', email: 'Sudip@Example.com', password: 'correct horse' });
  assert.equal(signup.status, 201);
  assert.equal(signup.body.user.email, 'sudip@example.com');
  assert.match(signup.setCookie, /HttpOnly; SameSite=Lax; Max-Age=2592000; Secure/);
  assert.equal((await call('GET', '/api/auth/me')).body.user.name, 'Sudip');

  // Passwords are stored only as salted PBKDF2 hashes.
  const row = db.prepare('SELECT * FROM users').bind().first();
  assert.notEqual(row.password_hash, 'correct horse');
  assert.equal(row.password_hash.length, 64);

  assert.equal((await call('POST', '/api/auth/signup', { name: 'X', email: 'sudip@example.com', password: '12345678' })).status, 409);
  assert.equal((await call('POST', '/api/auth/logout', {})).status, 200);
  assert.deepEqual((await call('GET', '/api/auth/me')).body, { user: null });
  // The old session token no longer works even if replayed.
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').bind().first().n, 0);

  assert.equal((await call('POST', '/api/auth/login', { email: 'sudip@example.com', password: 'wrong pass' })).status, 401);
  const login = await call('POST', '/api/auth/login', { email: 'SUDIP@example.com', password: 'correct horse' });
  assert.equal(login.status, 200);
  assert.equal((await call('GET', '/api/auth/me')).body.user.email, 'sudip@example.com');
});

test('sign-up input is validated', async () => {
  const call = client(openDatabase(':memory:'));
  assert.equal((await call('POST', '/api/auth/signup', { name: '', email: 'a@b.co', password: '12345678' })).status, 400);
  assert.equal((await call('POST', '/api/auth/signup', { name: 'A', email: 'not-an-email', password: '12345678' })).status, 400);
  assert.equal((await call('POST', '/api/auth/signup', { name: 'A', email: 'a@b.co', password: 'short' })).status, 400);
});

test('library syncs per user, rejects stale saves, and is cleaned', async () => {
  const db = openDatabase(':memory:');
  const phone = client(db, '198.51.100.1');
  const laptop = client(db, '198.51.100.2');
  assert.equal((await phone('GET', '/api/library')).status, 401);
  await phone('POST', '/api/auth/signup', { name: 'A', email: 'a@example.com', password: 'password1' });
  await laptop('POST', '/api/auth/login', { email: 'a@example.com', password: 'password1' });

  const empty = await phone('GET', '/api/library');
  assert.deepEqual(empty.body, { data: null, updatedAt: 0 });

  const saved = await phone('PUT', '/api/library', { baseUpdatedAt: 0, data: {
    liked: ['last-train', 'not a real id'],
    playlists: [{ id: 'p1', name: 'Study', ids: ['soft-circuit'] }],
    tracks: { 'yt-QtXby3twMmI': { title: 'Adventure', sourcePage: 'javascript:alert(1)', artwork: 'http://evil.test/x.png' } },
    hacked: true,
  } });
  assert.equal(saved.status, 200);

  const fromLaptop = await laptop('GET', '/api/library');
  assert.deepEqual(fromLaptop.body.data.liked, ['last-train']);
  assert.equal(fromLaptop.body.data.playlists[0].name, 'Study');
  assert.equal(fromLaptop.body.data.hacked, undefined);
  assert.equal(fromLaptop.body.data.tracks['yt-QtXby3twMmI'].sourcePage, undefined, 'unsafe links are dropped');
  assert.equal(fromLaptop.body.data.tracks['yt-QtXby3twMmI'].artwork, undefined, 'non-https images are dropped');

  // The phone saves again without having seen the laptop's copy: conflict, with the server copy returned.
  const laptopSave = await laptop('PUT', '/api/library', { baseUpdatedAt: fromLaptop.body.updatedAt, data: { liked: ['green-water'] } });
  assert.equal(laptopSave.status, 200);
  const stale = await phone('PUT', '/api/library', { baseUpdatedAt: saved.body.updatedAt, data: { liked: ['last-train'] } });
  assert.equal(stale.status, 409);
  assert.deepEqual(stale.body.data.liked, ['green-water']);

  // Another account cannot see this library.
  const stranger = client(db, '198.51.100.3');
  await stranger('POST', '/api/auth/signup', { name: 'B', email: 'b@example.com', password: 'password2' });
  assert.deepEqual((await stranger('GET', '/api/library')).body.data, null);
});

test('cross-site writes and repeated guessing are blocked', async () => {
  const db = openDatabase(':memory:');
  const call = client(db);
  await call('POST', '/api/auth/signup', { name: 'A', email: 'a@example.com', password: 'password1' });
  const forged = await call('POST', '/api/auth/logout', {}, { origin: 'https://evil.test' });
  assert.equal(forged.status, 403);

  const attacker = client(db, '192.0.2.50');
  const statuses = [];
  for (let i = 0; i < 10; i++) statuses.push((await attacker('POST', '/api/auth/login', { email: 'a@example.com', password: `guess${i}` })).status);
  assert.deepEqual(statuses.slice(0, 8), Array(8).fill(401));
  assert.equal(statuses[8], 429);
  // Even the right password is refused while the lockout lasts.
  assert.equal((await attacker('POST', '/api/auth/login', { email: 'a@example.com', password: 'password1' })).status, 429);
});

test('deleting an account needs the password and removes its data', async () => {
  const db = openDatabase(':memory:');
  const call = client(db);
  await call('POST', '/api/auth/signup', { name: 'A', email: 'a@example.com', password: 'password1' });
  await call('PUT', '/api/library', { baseUpdatedAt: 0, data: { liked: ['last-train'] } });
  assert.equal((await call('DELETE', '/api/auth/account', { password: 'nope' })).status, 401);
  assert.equal((await call('DELETE', '/api/auth/account', { password: 'password1' })).status, 200);
  for (const table of ['users', 'sessions', 'libraries']) {
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).bind().first().n, 0, table);
  }
});

test('YouTube search results are cached and quota is protected', async () => {
  const db = openDatabase(':memory:');
  let upstream = 0;
  const fakeGoogle = async url => {
    upstream++;
    return String(url).includes('/search?')
      ? Response.json({ items: [{ id: { videoId: 'QtXby3twMmI' }, snippet: { title: 'Song', channelTitle: 'Band' } }] })
      : Response.json({ items: [{ id: 'QtXby3twMmI', contentDetails: { duration: 'PT3M' } }] });
  };
  const search = (q, ip = '203.0.113.1') => handleApi(new Request(`${site}/api/youtube/search?q=${encodeURIComponent(q)}`,
    { headers: { 'cf-connecting-ip': ip } }), db, { YOUTUBE_API_KEY: 'test-key' }, fakeGoogle);

  const first = await search('Coldplay');
  assert.equal(first.headers.get('x-cache'), 'miss');
  assert.equal((await first.json()).items[0].duration, 180);
  const again = await search('  coldplay ');
  assert.equal(again.headers.get('x-cache'), 'hit');
  assert.equal(upstream, 2, 'the repeat search did not call Google');

  let last;
  for (let i = 0; i < 25; i++) last = await search(`song ${i}`);
  assert.equal(last.status, 429, 'one visitor cannot use up the daily quota');
  assert.ok(last.headers.get('retry-after'));
  assert.equal((await search('Coldplay')).status, 200, 'cached searches still work when limited');
});

test('library merging keeps everything from both copies', () => {
  const guest = { ...emptyLibrary(), liked: ['last-train'], playlists: [{ id: 'p1', name: 'Mine', ids: ['soft-circuit'] }],
    daily: { '2026-12-4': { total: 50, moods: {} } }, sessions: [{ mood: 'Focus', status: 'complete', seconds: 1500, date: 2 }] };
  const cloud = { ...emptyLibrary(), liked: ['green-water', 'last-train'], playlists: [{ id: 'p1', name: 'Old', ids: ['blue-mile'] }, { id: 'p2', name: 'Gym', ids: [] }],
    daily: { '2026-12-4': { total: 80, moods: {} } }, sessions: [{ mood: 'Calm', status: 'ended', seconds: 60, date: 1 }] };
  const merged = mergeLibraries(guest, cloud);
  assert.deepEqual(merged.liked, ['last-train', 'green-water']);
  assert.deepEqual(merged.playlists.map(list => [list.name, list.ids]), [['Mine', ['soft-circuit', 'blue-mile']], ['Gym', []]]);
  assert.equal(merged.daily['2026-12-4'].total, 80, 'listening time is not double counted');
  assert.deepEqual(merged.sessions.map(item => item.date), [1, 2]);
  assert.equal(hasContent(emptyLibrary()), false);
  assert.equal(hasContent(merged), true);
  assert.equal(cleanLibrary('nope', isPlayableId), null);
});
