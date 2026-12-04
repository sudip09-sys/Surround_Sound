// Serve byte ranges for static media when the asset host ignores Range headers.
// Browsers need 206 Partial Content to seek inside an MP3 (lyrics, room sync).
export function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '');
  if (!match || (!match[1] && !match[2]) || !(size > 0)) return null;
  let start, end;
  if (!match[1]) {
    start = Math.max(0, size - Number(match[2]));
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  }
  return start <= end && start < size ? { start, end } : 'invalid';
}

export async function withRange(request, response) {
  const header = request.headers.get('range');
  if (request.method !== 'GET' || response.status !== 200) return response;
  const headers = new Headers(response.headers);
  headers.set('accept-ranges', 'bytes');
  if (!header) return new Response(response.body, { status: 200, headers });
  const body = new Uint8Array(await response.arrayBuffer());
  const range = parseRange(header, body.byteLength);
  if (range === null) return new Response(body, { status: 200, headers });
  if (range === 'invalid') {
    headers.set('content-range', `bytes */${body.byteLength}`);
    headers.delete('content-length');
    return new Response(null, { status: 416, headers });
  }
  headers.set('content-range', `bytes ${range.start}-${range.end}/${body.byteLength}`);
  headers.set('content-length', String(range.end - range.start + 1));
  return new Response(body.subarray(range.start, range.end + 1), { status: 206, headers });
}
