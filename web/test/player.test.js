import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRange, withRange } from '../server/ranges.js';
import { planGuestSync } from '../src/lib/sync.js';
import {
  addToQueue, canSeekTo, cleanEq, clearUpcoming, eqPresets, fullySeekable, lyricIndex, matchPreset, playNext, sleepFor,
} from '../src/lib/sound.js';

const ranges = (...pairs) => ({ length: pairs.length, start: i => pairs[i][0], end: i => pairs[i][1] });

test('audio responses honour Range so built-in tracks can seek', async () => {
  const bytes = new Uint8Array(1000).map((_, i) => i % 256);
  const asset = () => new Response(bytes, { headers: { 'content-type': 'audio/mpeg' } });
  const get = range => new Request('https://surround.test/audio/last-train.mp3', { headers: range ? { range } : {} });

  const partial = await withRange(get('bytes=100-199'), asset());
  assert.equal(partial.status, 206);
  assert.equal(partial.headers.get('content-range'), 'bytes 100-199/1000');
  assert.equal(partial.headers.get('content-type'), 'audio/mpeg');
  assert.deepEqual([...new Uint8Array(await partial.arrayBuffer())], [...bytes.subarray(100, 200)]);

  const open = await withRange(get('bytes=990-'), asset());
  assert.equal(open.headers.get('content-range'), 'bytes 990-999/1000');
  const suffix = await withRange(get('bytes=-10'), asset());
  assert.equal(suffix.headers.get('content-range'), 'bytes 990-999/1000');

  const whole = await withRange(get(), asset());
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get('accept-ranges'), 'bytes');
  assert.equal((await withRange(get('bytes=5000-'), asset())).status, 416);
  assert.equal(parseRange('items=0-1', 10), null);
  const missing = new Response('nope', { status: 404 });
  assert.equal(await withRange(get('bytes=0-1'), missing), missing);
});

test('seekability checks detect hosts that cannot seek', () => {
  assert.equal(canSeekTo(ranges([0, 168]), 27), true);
  assert.equal(canSeekTo(ranges([0, 0]), 27), false);
  assert.equal(canSeekTo(ranges(), 0), false);
  assert.equal(fullySeekable(ranges([0, 168]), 168), true);
  assert.equal(fullySeekable(ranges([0, 4]), 168), false);
  assert.equal(fullySeekable(ranges([0, 168]), Infinity), false);
});

test('guest sync follows host track changes, seeks, pauses and waits for a tap', () => {
  const state = { queue: ['last-train', 'soft-circuit'], index: 0, position: 30, playing: true, updatedAt: 1000, focus: null };
  const base = { state, serverTime: 1500, trip: 100, enabled: true, selectedId: 'last-train', appliedAt: 1000,
    currentTime: 30.6, paused: false, duration: 168 };

  assert.equal(planGuestSync(base).action, 'none');

  const drifted = planGuestSync({ ...base, currentTime: 5 });
  assert.equal(drifted.action, 'seek');
  assert.ok(Math.abs(drifted.target - 30.6) < 1e-9, 'target includes network latency');

  const newTrack = planGuestSync({ ...base, state: { ...state, index: 1, position: 0, updatedAt: 2000 }, serverTime: 2000, trip: 0 });
  assert.deepEqual([newTrack.action, newTrack.trackId, newTrack.play, newTrack.applied], ['select', 'soft-circuit', true, 2000]);

  const paused = planGuestSync({ ...base, state: { ...state, playing: false, position: 93.5, updatedAt: 3000 } });
  assert.deepEqual([paused.action, paused.play, paused.target], ['select', false, 93.5]);

  const stillPaused = planGuestSync({ ...base, state: { ...state, playing: false, position: 93.5, updatedAt: 3000 },
    appliedAt: 3000, currentTime: 93.4, paused: true });
  assert.equal(stillPaused.action, 'none');

  // YouTube uses a looser drift limit: 1.5 s is fine, 2.5 s re-seeks.
  assert.equal(planGuestSync({ ...base, currentTime: 29.1, driftLimit: 2 }).action, 'none');
  assert.equal(planGuestSync({ ...base, currentTime: 28.1, driftLimit: 2 }).action, 'seek');

  const locked = planGuestSync({ ...base, enabled: false, appliedAt: 0 });
  assert.equal(locked.play, false);
  assert.equal(locked.needsTap, true);

  const ended = planGuestSync({ ...base, state: { ...state, focus: { mood: 'Focus', minutes: 25, remaining: 0.2, running: true } },
    paused: true });
  assert.equal(ended.focusLeft, 0);
  assert.equal(ended.action, 'none');
});

test('queue edits: play next, add to queue, clear upcoming', () => {
  const queue = ['a', 'b', 'c', 'd'];
  assert.deepEqual(playNext(queue, 1, 'd'), ['a', 'b', 'd', 'c']);
  assert.deepEqual(playNext(queue, 1, 'a'), ['a', 'b', 'a', 'c', 'd'], 'already-played tracks can be replayed');
  assert.deepEqual(playNext(queue, 3, 'x'), ['a', 'b', 'c', 'd', 'x']);
  assert.deepEqual(addToQueue(queue, 0, 'c'), queue);
  assert.deepEqual(addToQueue(queue, 0, 'x'), [...queue, 'x']);
  assert.deepEqual(clearUpcoming(queue, 1), ['a', 'b']);
  assert.equal(playNext(Array.from({ length: 80 }, (_, i) => `t${i}`), 0, 'new').length, 80);
});

test('equalizer values are clamped and presets are recognised', () => {
  assert.deepEqual(cleanEq({ bass: 40, mid: 'x', treble: -2.4 }), { bass: 12, mid: 0, treble: -2 });
  assert.equal(matchPreset(eqPresets.Vocal), 'Vocal');
  assert.equal(matchPreset({ bass: 1, mid: 0, treble: 0 }), 'Custom');
});

test('sleep timer options and lyric highlighting', () => {
  assert.deepEqual(sleepFor(30, 1_000), { mode: 'clock', deadline: 1_801_000 });
  assert.deepEqual(sleepFor(-1), { mode: 'track' });
  assert.equal(sleepFor(0), null);
  const lines = [{ at: 8, text: 'a' }, { at: 17, text: 'b' }, { at: 27, text: 'c' }];
  assert.equal(lyricIndex(lines, 3), -1);
  assert.equal(lyricIndex(lines, 26.97), 2, 'a seek to a line timestamp highlights that line');
  assert.equal(lyricIndex(lines, 100), 2);
});
