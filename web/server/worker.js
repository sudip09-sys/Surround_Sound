import { roomsApi } from './rooms.js';
import { youtubeSearch } from './youtube.js';

export default {
  async fetch(request, env) {
    const pathname = new URL(request.url).pathname;
    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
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
