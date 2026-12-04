import { roomsApi } from './rooms.js';
import { youtubeSearch } from './youtube.js';
import { withRange } from './ranges.js';

export default {
  async fetch(request, env) {
    const pathname = new URL(request.url).pathname;
    if (!pathname.startsWith('/api/')) {
      const asset = await env.ASSETS.fetch(request);
      // Built-in audio must be seekable for lyric jumps and room sync.
      return pathname.startsWith('/audio/') && asset.status === 200 ? withRange(request, asset) : asset;
    }
    if (pathname === '/api/youtube/search') return youtubeSearch(request, env.YOUTUBE_API_KEY);
    try {
      return await roomsApi(request, env.DB);
    } catch (error) {
      console.error(error);
      return Response.json({ error: 'The room service is unavailable. Try again.' }, { status: 500 });
    }
  },
};
