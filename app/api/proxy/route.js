export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36';
const OK = /(^|\.)(movielinkbd\.(com|tv|one|work|shop|app|info)|workers\.dev|movielinkbdcdn\d*\.workers\.dev)$/i;

function allowed(u) {
  try {
    const { hostname } = new URL(u);
    return OK.test(hostname) || /workers\.dev$/i.test(hostname);
  } catch { return false; }
}

function rewrite(text, base, origin) {
  return text
    .split('\n')
    .map((line) => {
      const l = line.trim();
      if (!l) return l;
      if (l.startsWith('#')) {
        return l.replace(/URI="([^"]+)"/g, (_, u) => `URI="${origin}/api/proxy?u=${encodeURIComponent(new URL(u, base).href)}"`);
      }
      return `${origin}/api/proxy?u=${encodeURIComponent(new URL(l, base).href)}`;
    })
    .join('\n');
}

export async function GET(req) {
  const u = new URL(req.url).searchParams.get('u');
  if (!u || !allowed(u)) return new Response('bad url', { status: 400 });

  const range = req.headers.get('range') || undefined;
  const upstream = await fetch(u, {
    headers: { 'user-agent': UA, referer: 'https://movielinkbd.tv/', ...(range ? { range } : {}) },
  });

  const type = upstream.headers.get('content-type') || '';
  const isPlaylist = /mpegurl/i.test(type) || /\.m3u8(\?|$)/i.test(u);

  if (isPlaylist) {
    const body = rewrite(await upstream.text(), u, new URL(req.url).origin);
    return new Response(body, {
      status: upstream.status,
      headers: { 'content-type': 'application/vnd.apple.mpegurl', 'cache-control': 'no-store' },
    });
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      'content-type': type || 'application/octet-stream',
      'content-length': upstream.headers.get('content-length') || '',
      'accept-ranges': 'bytes',
      'content-range': upstream.headers.get('content-range') || '',
      'cache-control': 'public, max-age=3600',
    },
  });
}