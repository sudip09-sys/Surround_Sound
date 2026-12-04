import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeAudius } from '../src/lib/audius.js';
import { byId, createMix, parseLyrics } from '../src/lib/catalog.js';
import { openDatabase } from '../server/local.mjs';
import { roomsApi } from '../server/rooms.js';

test('room state flows from host to guests, with host-only transport and close', async () => {
  const db = openDatabase(':memory:');
  const state = { queue: ['last-train', 'green-water'], index: 0, position: 17, playing: true };
  const root = '/api/rooms';
  async function request(path, method = 'GET', body, key) {
    const res = await roomsApi(new Request(`https://surround.test${path}`, {
      method, headers: key ? { authorization: `Bearer ${key}` } : {},
      body: body && JSON.stringify(body),
    }), db);
    return { status: res.status, data: await res.json() };
  }
  try {
    assert.equal((await request(root, 'POST', { state: { ...state, queue: ['constructor'] } })).status, 400);
    const created = await request(root, 'POST', { state });
    assert.equal(created.status, 201);
    const { code, key } = created.data;
    const room = `${root}/${code}`;
    const member = crypto.randomUUID();
    assert.equal((await request(`${room}/presence`, 'POST', { member, name: 'Guest' })).status, 200);
    const joined = await request(room);
    assert.deepEqual(joined.data.guests, ['Guest']);
    assert.equal(joined.data.state.position, 17);
    assert.equal(Object.hasOwn(joined.data, 'key'), false);
    assert.equal((await request(room, 'PUT', { state })).status, 403);
    const next = { ...state, queue: ['last-train', 'audius-xjadX'], index: 1, position: 8, focus: { mood: 'Focus', minutes: 25, remaining: 1010, running: true } };
    assert.equal((await request(room, 'PUT', { state: next }, key)).status, 200);
    assert.deepEqual((await request(room)).data.state.focus, next.focus);
    assert.equal((await request(room)).data.state.index, 1);
    const video = { ...state, queue: ['last-train', 'yt-QtXby3twMmI'], index: 1, position: 42 };
    assert.equal((await request(room, 'PUT', { state: video }, key)).status, 200);
    assert.deepEqual((await request(room)).data.state.queue, video.queue);
    assert.equal((await request(room, 'PUT', { state: { ...video, queue: ['yt-<script>'] , index: 0 } }, key)).status, 400);
    assert.equal((await request(room, 'DELETE', undefined, key)).status, 200);
    assert.equal((await request(room)).status, 404);
  } finally {
    db.close();
  }
});

test('study mix covers both session lengths with matching instrumentals and no early repeats', () => {
  for (const mood of ['Calm', 'Focus', 'Energy']) {
    for (const seconds of [1500, 3000]) {
      const mix = createMix(mood, seconds);
      assert.ok(mix.duration >= seconds);
      assert.ok(mix.duration - byId[mix.queue.at(-1)].duration < seconds);
      assert.equal(new Set(mix.queue).size, mix.queue.length - mix.repeats);
      mix.queue.forEach((id, i) => {
        assert.equal(byId[id].vocals, undefined);
        assert.ok(byId[id].moods.includes(mood));
        assert.notEqual(id, mix.queue[i + 1]);
      });
    }
  }
});

test('timed lyrics parse in timestamp order and skip metadata', () => {
  assert.deepEqual(parseLyrics('[00:27.00]Chorus\n[ar:Artist]\n[00:03.20]Intro'), [
    { at: 3.2, text: 'Intro' }, { at: 27, text: 'Chorus' },
  ]);
});

test('Audius tracks render only public full streams with safe catalog identifiers', () => {
  const track = {
    id: 'xjadX', title: 'Higher Ground (Reprise) - Instrumental', user: { name: 'ODESZA' },
    duration: 228, is_streamable: true, artwork: { '480x480': 'https://example.com/art.jpg' },
    permalink: '/odesza/higher-ground-reprise-instrumental',
  };
  const result = normalizeAudius(track);
  assert.equal(result.id, 'audius-xjadX');
  assert.equal(result.sourcePage, 'https://audius.co/odesza/higher-ground-reprise-instrumental');
  assert.equal(normalizeAudius({ ...track, is_stream_gated: true }), null);
  assert.equal(normalizeAudius({ ...track, stream_conditions: { purchase: true } }), null);
  assert.equal(normalizeAudius({ ...track, id: '../../bad' }), null);
  assert.equal(normalizeAudius({ ...track, artwork: { '480x480': 'javascript:bad' } }).artwork, '');
});
