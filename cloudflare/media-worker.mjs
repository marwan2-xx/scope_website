const RENDER_ORIGIN = 'https://scope-api-h3n6.onrender.com';
const contentTypes = {
  m3u8: 'application/vnd.apple.mpegurl',
  ts: 'video/mp2t',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

// Only serve playback assets and profile images. Original uploads stay on the API.
const publicMedia = /^\/uploads\/(?:media(?:\/[a-zA-Z0-9_-]+)+\.(?:m3u8|ts|jpg)|avatars\/[a-zA-Z0-9_-]+\.(?:jpg|png|webp))$/;

async function proxyToRender(request, url) {
  const headers = new Headers(request.headers);
  headers.delete('host');

  const init = {
    method: request.method,
    headers,
    redirect: 'manual',
  };

  if (request.method !== 'GET' && request.method !== 'HEAD' && request.method !== 'OPTIONS' && request.body) {
    init.body = request.body;
  }

  return fetch(`${RENDER_ORIGIN}${url.pathname}${url.search}`, init);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname.startsWith('/api/') || pathname.startsWith('/uploads/raw/')) {
      return proxyToRender(request, url);
    }
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    if (!publicMedia.test(pathname)) return new Response('Not found', { status: 404, headers });
    if (!env.MEDIA_BUCKET || !env.APP_ORIGIN) {
      return new Response('Media delivery is unavailable', { status: 503, headers });
    }

    headers.set('Access-Control-Allow-Origin', env.APP_ORIGIN);
    headers.set('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Length, Content-Range, ETag');
    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      headers.set('Access-Control-Allow-Headers', 'Range');
      headers.set('Access-Control-Max-Age', '600');
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      headers.set('Allow', 'GET, HEAD, OPTIONS');
      return new Response(null, { status: 405, headers });
    }

    const key = pathname.slice(1);
    const head = request.method === 'HEAD';
    let object;
    try {
      object = head
        ? await env.MEDIA_BUCKET.head(key)
        : await env.MEDIA_BUCKET.get(key, { range: request.headers });
    } catch (error) {
      const status = error.message?.endsWith('(10039)') ? 416 : 502;
      return new Response(null, { status, headers });
    }
    if (!object) return new Response('Not found', { status: 404, headers });

    headers.set('Cache-Control', 'public, max-age=300');
    headers.set('Content-Type', contentTypes[pathname.split('.').at(-1)]);
    headers.set('Accept-Ranges', 'bytes');
    headers.set('ETag', object.httpEtag);

    const range = !head && request.headers.has('Range') && object.range;
    if (range) {
      headers.set('Content-Range', `bytes ${range.offset}-${range.offset + range.length - 1}/${object.size}`);
    }
    headers.set('Content-Length', String(range ? range.length : object.size));
    return new Response(head ? null : object.body, { status: range ? 206 : 200, headers });
  },
};
