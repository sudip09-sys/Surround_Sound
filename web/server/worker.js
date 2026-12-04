import { handleApi } from './api.js';
import { withRange } from './ranges.js';

// Basic hardening for the site's own pages and files.
function harden(response) {
  const headers = new Headers(response.headers);
  headers.set('x-content-type-options', 'nosniff');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  headers.set('x-frame-options', 'SAMEORIGIN');
  headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request, env) {
    const pathname = new URL(request.url).pathname;
    if (pathname.startsWith('/api/')) return handleApi(request, env.DB, env);
    const asset = await env.ASSETS.fetch(request);
    // Built-in audio must be seekable for lyric jumps and room sync.
    return harden(pathname.startsWith('/audio/') && asset.status === 200 ? await withRange(request, asset) : asset);
  },
};
