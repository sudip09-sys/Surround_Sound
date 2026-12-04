export const moods = {
  Focus: { title: 'Deep Focus', art: 'signal', color: '#c48d91', label: 'Downtempo & soft electronics' },
  Calm: { title: 'Slow Mornings', art: 'still-water', color: '#aab783', label: 'Ambient & lo-fi' },
  Energy: { title: 'Night Drive', art: 'amber', color: '#e2a876', label: 'Synthwave & electronic' },
};

export const tracks = [
  { id: 'last-train', title: 'Last Train Home', artist: 'Low Meridian', genre: 'Downtempo', duration: 168, art: 'after-hours', moods: ['Focus'], vocals: true },
  { id: 'soft-circuit', title: 'Soft Circuit', artist: 'Paper Signal', genre: 'Lo-fi', duration: 192, art: 'signal', moods: ['Focus', 'Calm'], energy: 2 },
  { id: 'green-water', title: 'Green Water', artist: 'June Static', genre: 'Ambient', duration: 201, art: 'still-water', moods: ['Focus', 'Calm'], energy: 1 },
  { id: 'signal-bloom', title: 'Signal Bloom', artist: 'Low Meridian', genre: 'Electronic', duration: 183, art: 'after-hours', moods: ['Focus', 'Energy'], energy: 4 },
  { id: 'open-road', title: 'Nothing But Sky', artist: 'Amber Archive', genre: 'Synthwave', duration: 186, art: 'amber', moods: ['Energy'], vocals: true },
  { id: 'glass-hours', title: 'Glass Hours', artist: 'Paper Signal', genre: 'Lo-fi', duration: 205, art: 'signal', moods: ['Focus', 'Calm'], energy: 2 },
  { id: 'still-forest', title: 'Still Forest', artist: 'June Static', genre: 'Ambient', duration: 212, art: 'still-water', moods: ['Focus', 'Calm'], energy: 1 },
  { id: 'amber-exit', title: 'Amber Exit', artist: 'Amber Archive', genre: 'Synthwave', duration: 178, art: 'amber', moods: ['Focus', 'Energy'], energy: 5 },
  { id: 'quiet-motor', title: 'Quiet Motor', artist: 'Low Meridian', genre: 'Downtempo', duration: 214, art: 'after-hours', moods: ['Focus', 'Calm', 'Energy'], energy: 3 },
  { id: 'blue-mile', title: 'Blue Mile', artist: 'June Static', genre: 'Ambient', duration: 221, art: 'still-water', moods: ['Focus', 'Calm'], energy: 2 },
];

export const byId = Object.fromEntries(tracks.map(track => [track.id, track]));

export function isAudiusId(id) {
  return typeof id === 'string' && /^audius-[A-Za-z0-9]{3,16}$/.test(id);
}

export function isYouTubeTrackId(id) {
  return typeof id === 'string' && /^yt-[A-Za-z0-9_-]{11}$/.test(id);
}

export function isPlayableId(id) {
  return typeof id === 'string' && (Object.hasOwn(byId, id) || isAudiusId(id) || isYouTubeTrackId(id));
}

export function formatTime(seconds) {
  const time = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`;
}

export function createMix(mood, seconds, recentlyPlayed = []) {
  const energy = { Calm: 1, Focus: 2, Energy: 5 }[mood];
  const history = new Set(recentlyPlayed);
  const matches = tracks.filter(track => !track.vocals && track.moods.includes(mood));
  matches.sort((a, b) => Number(history.has(a.id)) - Number(history.has(b.id))
    || Math.abs(a.energy - energy) - Math.abs(b.energy - energy));
  const queue = [];
  let duration = 0;
  while (matches.length && duration < seconds) {
    const track = matches[queue.length % matches.length];
    queue.push(track.id);
    duration += track.duration;
  }
  return { queue, duration, repeats: Math.max(0, queue.length - matches.length) };
}

export function parseLyrics(lrc) {
  return lrc.split(/\r?\n/).flatMap(line => {
    const match = line.match(/^\[(\d+):(\d{2}(?:\.\d+)?)\](.+)$/);
    return match ? [{ at: Number(match[1]) * 60 + Number(match[2]), text: match[3].trim() }] : [];
  }).sort((first, second) => first.at - second.at);
}
