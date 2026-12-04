import { isYouTubeId, parseIsoDuration } from '../src/lib/youtube.js';

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function displayText(value) {
  return typeof value === 'string' ? value.replace(/&(amp|lt|gt|quot|apos|#\d{1,7}|#x[\da-f]{1,6});/gi, (match, entity) => {
    if (!entity.startsWith('#')) return entities[entity.toLowerCase()] ?? match;
    const number = entity.startsWith('#x') || entity.startsWith('#X')
      ? Number.parseInt(entity.slice(2), 16)
      : Number.parseInt(entity.slice(1), 10);
    return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : match;
  }) : '';
}

export async function youtubeSearch(request, key, fetchUpstream = fetch) {
  if (request.method !== 'GET') return Response.json({ error: 'Use GET to search.' }, { status: 405 });
  const query = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (query.length > 120) return Response.json({ error: 'Use 120 characters or fewer.' }, { status: 400 });
  if (!key || !query) return Response.json({ enabled: Boolean(key), items: [] });

  const parameters = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoCategoryId: '10',
    videoEmbeddable: 'true',
    videoSyndicated: 'true',
    maxResults: '12',
    fields: 'items(id/videoId,snippet(title,channelTitle))',
    q: query,
    key,
  });
  try {
    const response = await fetchUpstream(`https://www.googleapis.com/youtube/v3/search?${parameters}`, {
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw new Error('YouTube API error');
    const data = await response.json();
    const found = (data.items ?? []).flatMap(item => {
      const id = item.id?.videoId;
      const title = displayText(item.snippet?.title);
      if (!isYouTubeId(id) || !title) return [];
      return [{ id, title, artist: displayText(item.snippet?.channelTitle) }];
    });
    // Song lengths come from videos.list (1 quota unit). Live streams have no length and are dropped.
    let lengths = null;
    if (found.length) {
      try {
        const details = await fetchUpstream(`https://www.googleapis.com/youtube/v3/videos?${new URLSearchParams({
          part: 'contentDetails', id: found.map(item => item.id).join(','), fields: 'items(id,contentDetails/duration)', key,
        })}`, { signal: AbortSignal.timeout(9000) });
        if (details.ok) {
          lengths = new Map(((await details.json()).items ?? []).map(item => [item.id, parseIsoDuration(item.contentDetails?.duration)]));
        }
      } catch {
        // Lengths are optional; the player reports them once a video loads.
      }
    }
    const items = lengths
      ? found.filter(item => lengths.get(item.id) > 0).map(item => ({ ...item, duration: lengths.get(item.id) }))
      : found;
    return Response.json({ enabled: true, items });
  } catch {
    return Response.json({ error: 'YouTube search is temporarily unavailable.' }, { status: 502 });
  }
}
