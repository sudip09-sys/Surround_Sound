// Pure helpers for the player: equalizer, sleep timer, seekability, queue edits.
// Kept free of React and the DOM so they can be unit-tested with node --test.

export const eqBands = [
  { key: 'bass', label: 'Bass', type: 'lowshelf', frequency: 180 },
  { key: 'mid', label: 'Mids', type: 'peaking', frequency: 1100 },
  { key: 'treble', label: 'Treble', type: 'highshelf', frequency: 4500 },
];

export const eqPresets = {
  Flat: { bass: 0, mid: 0, treble: 0 },
  'Bass boost': { bass: 6, mid: 0, treble: -1 },
  Vocal: { bass: -2, mid: 4, treble: 2 },
  Study: { bass: -1, mid: -2, treble: -4 },
  Bright: { bass: -1, mid: 1, treble: 5 },
};

export const EQ_LIMIT = 12;

export function cleanEq(value) {
  const out = {};
  for (const { key } of eqBands) {
    const gain = Number(value?.[key]);
    out[key] = Number.isFinite(gain) ? Math.max(-EQ_LIMIT, Math.min(EQ_LIMIT, Math.round(gain))) : 0;
  }
  return out;
}

export function matchPreset(eq) {
  const clean = cleanEq(eq);
  return Object.keys(eqPresets).find(name =>
    eqBands.every(({ key }) => eqPresets[name][key] === clean[key])) ?? 'Custom';
}

export const sleepOptions = [
  { label: 'Off', minutes: 0 },
  { label: '15 min', minutes: 15 },
  { label: '30 min', minutes: 30 },
  { label: '45 min', minutes: 45 },
  { label: '60 min', minutes: 60 },
  { label: 'End of track', minutes: -1 },
];

/** Returns the sleep timer state for an option, relative to `now` (ms). */
export function sleepFor(minutes, now = Date.now()) {
  if (minutes === -1) return { mode: 'track' };
  if (minutes > 0) return { mode: 'clock', deadline: now + minutes * 60_000 };
  return null;
}

/** True when a TimeRanges-like object covers `seconds`. */
export function canSeekTo(ranges, seconds) {
  if (!ranges) return false;
  for (let i = 0; i < ranges.length; i++) {
    if (seconds >= ranges.start(i) - 0.05 && seconds <= ranges.end(i) + 0.05) return true;
  }
  return false;
}

/** True when the element can seek across (almost) the whole track. */
export function fullySeekable(ranges, duration) {
  if (!Number.isFinite(duration) || duration <= 0) return false;
  return canSeekTo(ranges, 0) && canSeekTo(ranges, Math.max(0, duration - 1));
}

/** Insert `id` right after the current track. Returns the new queue. */
export function playNext(queue, index, id) {
  const next = queue.filter((item, at) => at <= index || item !== id);
  next.splice(Math.min(index + 1, next.length), 0, id);
  return next.slice(0, 80);
}

/** Append `id` to the end of the queue unless it is already upcoming. */
export function addToQueue(queue, index, id) {
  if (queue.slice(index + 1).includes(id)) return queue;
  return [...queue, id].slice(0, 80);
}

/** Drop every track after the current one. */
export function clearUpcoming(queue, index) {
  return queue.slice(0, index + 1);
}

/** Index of the lyric line that should be highlighted at `position`. */
export function lyricIndex(lines, position) {
  return lines.findLastIndex(line => line.at <= position + 0.05);
}
