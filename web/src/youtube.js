export const featuredVideos = [
  { id: 'xarC5jAiO7w', title: 'A Moment Apart', artist: 'ODESZA' },
  { id: 'Sh8ZYHnb86c', title: 'Sarangi', artist: 'Sushant KC' },
  { id: 'BddP6PYo2gs', title: 'Kesariya', artist: 'Pritam, Arijit Singh · Sony Music India' },
  { id: '60ItHLz5WEA', title: 'Faded', artist: 'Alan Walker' },
  { id: 'QtXby3twMmI', title: 'Adventure of a Lifetime', artist: 'Coldplay' },
  { id: 'adLGHcj_fmA', title: 'Leave the Door Open', artist: 'Silk Sonic' },
];

export const isYouTubeId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(id);
const longHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);

export function parseYouTubeLink(value) {
  const input = value.trim();
  if (isYouTubeId(input)) return input;

  let url;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(input) ? input : `https://${input}`);
  } catch {
    return null;
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null;

  const parts = url.pathname.split('/').filter(Boolean);
  let id;
  if (url.hostname === 'youtu.be' && parts.length === 1) id = parts[0];
  if (longHosts.has(url.hostname)) {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else if (parts.length === 2 && ['shorts', 'live', 'embed'].includes(parts[0])) id = parts[1];
  }
  return isYouTubeId(id) ? id : null;
}

export const youtubeEmbed = id => `https://www.youtube.com/embed/${id}?playsinline=1`;
export const youtubeWatch = id => `https://www.youtube.com/watch?v=${id}`;
export const youtubeMusicSearch = query => `https://music.youtube.com/search?${new URLSearchParams({ q: query })}`;

// A YouTube video as a Surround Sound track. Playback uses the official IFrame player.
export function youtubeTrack(video) {
  const duration = Number(video.duration);
  return {
    id: `yt-${video.id}`,
    videoId: video.id,
    provider: 'YouTube',
    title: String(video.title || 'YouTube video').slice(0, 180),
    artist: String(video.artist || 'YouTube').slice(0, 100),
    genre: 'YouTube',
    duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
    art: 'after-hours',
    artwork: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
    sourcePage: youtubeWatch(video.id),
    moods: [],
  };
}

// ISO 8601 durations from the YouTube Data API, e.g. PT1H2M3S.
export function parseIsoDuration(value) {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value ?? '');
  if (!match) return 0;
  const [, d = 0, h = 0, m = 0, s = 0] = match;
  return Number(d) * 86400 + Number(h) * 3600 + Number(m) * 60 + Number(s);
}
