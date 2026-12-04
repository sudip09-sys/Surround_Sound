// A user's library: what gets saved to their account and synced between devices.
// Used by the browser (merging) and by the server (validation), so it has no browser-only code.

export const emptyLibrary = () => ({ liked: [], playlists: [], recent: [], daily: {}, sessions: [], tracks: {} });

const LIMITS = { liked: 1000, playlists: 100, playlistTracks: 500, recent: 18, days: 400, sessions: 80, tracks: 1500 };
const dayPattern = /^\d{4}-\d{1,2}-\d{1,2}$/;
const moodNames = new Set(['Calm', 'Focus', 'Energy']);
const safeLink = /^https:\/\/(audius\.co|www\.youtube\.com|music\.youtube\.com)\//;
const safeImage = /^https:\/\//;

const text = (value, max) => typeof value === 'string' ? value.slice(0, max) : '';
const num = (value, max = 1e9) => Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
const unique = list => [...new Set(list)];

/** Keep only the fields we know, with safe types and links. */
function cleanTrack(raw, id) {
  if (!raw || typeof raw !== 'object') return null;
  const sourcePage = text(raw.sourcePage, 300);
  const artwork = text(raw.artwork, 400);
  return {
    id,
    ...(raw.videoId ? { videoId: text(raw.videoId, 11) } : {}),
    provider: raw.provider === 'YouTube' ? 'YouTube' : 'Audius',
    title: text(raw.title, 180) || 'Untitled',
    artist: text(raw.artist, 100) || 'Unknown artist',
    genre: text(raw.genre, 50) || 'Music',
    duration: num(raw.duration, 86400),
    art: 'after-hours',
    artwork: safeImage.test(artwork) ? artwork : undefined,
    sourcePage: safeLink.test(sourcePage) ? sourcePage : undefined,
    moods: [],
  };
}

/**
 * Validate a library from an untrusted source. Unknown keys are dropped, lists are capped,
 * and track IDs must pass `isPlayable`. Returns null if `raw` is not an object.
 */
export function cleanLibrary(raw, isPlayable) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const ids = (list, max) => Array.isArray(list) ? unique(list.filter(id => typeof id === 'string' && isPlayable(id))).slice(0, max) : [];
  const playlists = Array.isArray(raw.playlists) ? raw.playlists.filter(list => list && typeof list.id === 'string')
    .slice(0, LIMITS.playlists).map(list => ({
      id: text(list.id, 64), name: text(list.name, 48).trim() || 'Playlist', ids: ids(list.ids, LIMITS.playlistTracks),
    })) : [];
  const daily = {};
  for (const [day, row] of Object.entries(raw.daily && typeof raw.daily === 'object' ? raw.daily : {}).slice(-LIMITS.days)) {
    if (!dayPattern.test(day) || !row || typeof row !== 'object') continue;
    const moods = {};
    for (const [mood, seconds] of Object.entries(row.moods && typeof row.moods === 'object' ? row.moods : {})) {
      if (moodNames.has(mood)) moods[mood] = num(seconds, 86400);
    }
    daily[day] = { total: num(row.total, 86400), moods };
  }
  const sessions = Array.isArray(raw.sessions) ? raw.sessions.filter(item => item && typeof item === 'object')
    .slice(-LIMITS.sessions).map(item => ({
      mood: moodNames.has(item.mood) ? item.mood : 'Focus',
      status: item.status === 'complete' ? 'complete' : 'ended',
      seconds: num(item.seconds, 86400),
      date: num(item.date, 4e12),
    })) : [];
  const tracks = {};
  for (const [id, track] of Object.entries(raw.tracks && typeof raw.tracks === 'object' ? raw.tracks : {}).slice(0, LIMITS.tracks)) {
    if (!isPlayable(id)) continue;
    const clean = cleanTrack(track, id);
    if (clean) tracks[id] = clean;
  }
  return { liked: ids(raw.liked, LIMITS.liked), playlists, recent: ids(raw.recent, LIMITS.recent), daily, sessions, tracks };
}

/**
 * Combine two copies of a library without losing anything: used when a guest library is moved
 * into an account, and when two devices saved at the same time. `primary` wins on names and order.
 */
export function mergeLibraries(primary, secondary) {
  const a = { ...emptyLibrary(), ...primary };
  const b = { ...emptyLibrary(), ...secondary };
  const playlists = a.playlists.map(list => {
    const other = b.playlists.find(item => item.id === list.id);
    return other ? { ...list, ids: unique([...list.ids, ...other.ids]) } : list;
  });
  for (const list of b.playlists) if (!playlists.some(item => item.id === list.id)) playlists.push(list);
  const daily = { ...b.daily };
  for (const [day, row] of Object.entries(a.daily)) {
    const other = daily[day];
    // The same listening is counted on whichever copy saw more of it, never twice.
    daily[day] = !other || row.total >= other.total ? row : other;
  }
  const seen = new Set();
  const sessions = [...b.sessions, ...a.sessions].filter(item => {
    const key = `${item.date}-${item.mood}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((x, y) => x.date - y.date).slice(-LIMITS.sessions);
  return {
    liked: unique([...a.liked, ...b.liked]).slice(0, LIMITS.liked),
    playlists: playlists.slice(0, LIMITS.playlists),
    recent: unique([...a.recent, ...b.recent]).slice(0, LIMITS.recent),
    daily,
    sessions,
    tracks: { ...b.tracks, ...a.tracks },
  };
}

/** True when the library holds anything worth keeping. */
export function hasContent(library) {
  return Boolean(library && (library.liked?.length || library.playlists?.length || library.recent?.length
    || library.sessions?.length || Object.keys(library.daily ?? {}).length));
}
