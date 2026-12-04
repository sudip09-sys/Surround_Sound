import { isAudiusId } from './catalog.js';

const apiRoot = 'https://api.audius.co/v1';
export const audiusStream = id => `${apiRoot}/tracks/${id.slice(7)}/stream`;

function safeArtwork(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    // Artwork is optional.
  }
  return '';
}

export function normalizeAudius(track) {
  const id = `audius-${track?.id}`;
  const artist = track?.user;
  if (!isAudiusId(id) || typeof track.id !== 'string' || typeof track.title !== 'string'
    || typeof artist?.name !== 'string' || !track.is_streamable || track.is_available === false
    || track.is_stream_gated || track.is_unlisted || track.stream_conditions
    || !Number.isFinite(track.duration) || track.duration <= 0 || track.duration > 86400) return null;
  const sourcePage = typeof track.permalink === 'string' && /^\/[A-Za-z0-9_.%~-]+\/[A-Za-z0-9_.%~-]+\/?$/.test(track.permalink)
    ? `https://audius.co${track.permalink}` : 'https://audius.co';
  return {
    id,
    provider: 'Audius',
    title: track.title.slice(0, 180),
    artist: artist.name.slice(0, 100),
    genre: typeof track.genre === 'string' ? track.genre.slice(0, 50) : 'Music',
    duration: track.duration,
    art: 'after-hours',
    artwork: safeArtwork(track.artwork?.['480x480'] || track.artwork?.['150x150']),
    sourcePage,
    moods: [],
  };
}

async function request(path, params, signal) {
  const response = await fetch(`${apiRoot}${path}?${params}`, { signal });
  if (!response.ok) throw new Error('Audius is unavailable right now. Try again.');
  const { data } = await response.json();
  return (Array.isArray(data) ? data : [data]).map(normalizeAudius).filter(Boolean);
}

export function searchAudius(query, signal) {
  const params = new URLSearchParams(query ? { query, limit: '30' } : { limit: '18' });
  return request(query ? '/tracks/search' : '/tracks/trending', params, signal);
}

export function resolveAudius(ids, signal) {
  const params = new URLSearchParams(ids.map(id => ['id', id.slice(7)]));
  return request('/tracks', params, signal);
}
