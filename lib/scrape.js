import * as cheerio from 'cheerio';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36';
const BASE = 'https://movielinkbd.tv';
const ALLOWED = /^https?:\/\/([a-z0-9-]+\.)?movielinkbd\.(com|tv|one|work|shop|app|info)\//i;
const HEADERS = {
  'user-agent': UA,
  'accept-language': 'en-US,en;q=0.9',
  accept: 'text/html,application/xhtml+xml',
  referer: BASE + '/',
};

const TTL = 3 * 60 * 60 * 1000; // 3 ঘণ্টা
const store = new Map();

const MIRROR_HOSTS = ['movielinkbd.tv', 'movielinkbd.one', 'movielinkbd.work', 'movielinkbd.shop'];

function requestCandidates(url) {
  const parsed = new URL(url);
  const host = parsed.hostname.toLowerCase().replace(/^www\\./, '');
  if (!MIRROR_HOSTS.includes(host)) return [url];

  return [
    url,
    ...MIRROR_HOSTS
      .filter((mirror) => mirror !== host)
      .map((mirror) => {
        const candidate = new URL(url);
        candidate.hostname = mirror;
        return candidate.toString();
      }),
  ];
}

async function fetchText(url) {
  let lastError;
  for (const candidate of requestCandidates(url)) {
    try {
      const origin = new URL(candidate).origin;
      const res = await fetch(candidate, {
        headers: { ...HEADERS, referer: origin + '/' },
        redirect: 'follow',
        cache: 'no-store',
      });
      if (!res.ok) {
        lastError = new Error(`HTTP ${res.status} — ${candidate}`);
        if (res.status === 403 || res.status === 429 || res.status >= 500) continue;
        throw lastError;
      }
      return { html: await res.text(), url: res.url || candidate };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('MovieLinkBD-এর কোনো অফিসিয়াল মিরর থেকে তথ্য পাওয়া যায়নি।');
}

function decDl(b64, seed, rounds) {
  let x = parseInt(seed, 16) >>> 0;
  for (let i = 0; i < rounds; i++) x = (Math.imul(x, 1103515245) + 12345) >>> 0;
  const raw = Buffer.from(b64, 'base64');
  const out = [];
  for (const b of raw) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    out.push(b ^ ((x >>> 16) & 255));
  }
  return Buffer.from(out).toString('utf8');
}

function decG(b64, key) {
  const raw = Buffer.from(b64.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  return [...raw].map((b, i) => String.fromCharCode(b ^ key.charCodeAt(i % key.length))).join('');
}

export function normalize(input) {
  const s = String(input || '').trim();
  if (!s) throw new Error('খালি ইনপুট');
  if (/^https?:\/\//i.test(s)) {
    if (!ALLOWED.test(s)) throw new Error('শুধু movielinkbd ডোমেইনের লিংক চলবে');
    return s.split('#')[0];
  }
  if (/^mKs_[a-z0-9]+$/i.test(s)) return `${BASE}/movie/${s}`;
  return null;
}

export async function searchFirst(query) {
  const response = await fetchText(`${BASE}/search?q=${encodeURIComponent(query)}`);
  const $ = cheerio.load(response.html);
  const href = $('.movie-card a[href*="/movie/"], .movie-card a[href*="/series/"], .movie-card a[href*="/anime/"], .movie-card a[href*="/drama/"]')
    .first()
    .attr('href');
  if (!href) throw new Error('কিছু পাওয়া যায়নি');
  return new URL(href, response.url).toString();
}

async function resolveDownloads($, pageUrl) {
  const list = [];
  const anchors = $('a[data-mlbd-dlk], a[data-dl]').get();
  for (const el of anchors) {
    const a = $(el);
    const label = a.text().replace(/\s+/g, ' ').trim();
    let href = a.attr('href');
    if (!href && a.attr('data-dl')) {
      try {
        href = decDl(a.attr('data-dl'), a.attr('data-ds') || '0', Number(a.attr('data-dr') || 0));
      } catch {}
    }
    if (!href) continue;

    let url;
    try { url = new URL(href, pageUrl).toString(); } catch { continue; }
    let final = null;

    for (let hop = 0; hop < 4; hop++) {
      if (!/movielinkbd\./i.test(url)) { final = url; break; }
      let response;
      try { response = await fetchText(url); } catch { break; }
      const page = response.html;
      const p = cheerio.load(page);
      const key = (page.match(/var K="([a-f0-9]+)"/i) || [])[1];

      const cands = [];
      if (key) {
        p('a[data-g]').each((_, e) => {
          try { cands.push(decG(p(e).attr('data-g'), key)); } catch {}
        });
      }
      p('a.dlh-arow[href], a[href*="/file/"], a[href*="/go/"]').each((_, e) => cands.push(p(e).attr('href')));

      const external = cands.find((u) => /^https?:\/\//.test(u) && !/movielinkbd\./i.test(u));
      if (external) { final = external; break; }

      const next = cands.find((u) => u && (u.startsWith('/file/') || u.startsWith('/go/') || /movielinkbd\./i.test(u)));
      if (!next) break;
      url = new URL(next, response.url).toString();
    }
    list.push({ label: label || 'Download', url: final || url });
  }
  return list;
}

export async function resolve(input) {
  let url = normalize(input);
  if (!url) url = await searchFirst(String(input).trim());

  const key = url;
  const hit = store.get(key);
  if (hit && hit.exp > Date.now()) return { ...hit.data, cached: true };

  const response = await fetchText(url);
  const html = response.html;
  const pageUrl = response.url;
  const $ = cheerio.load(html);
  const m = html.match(/window\.__PD2\s*=\s*(\{[\s\S]*?\});/);
  if (!m) throw new Error('এই পেজে প্লেয়ার ডেটা নেই');

  const pd2 = JSON.parse(m[1]);
  const pick = (re) => (html.match(re) || [])[1]?.trim() || null;

  const episodes = (pd2.episodes || []).map((ep) => ({
    label: ep.label || `EP ${ep.number}`,
    season: ep.season || 0,
    hls: ep.master || pd2.master,
    mp4: ep.mp4 || null,
  }));

  const data = {
    source: url,
    info: {
      title: (pd2.title || $('h1').first().text()).trim(),
      year: pd2.year || null,
      languages: pd2.langs || null,
      poster: pd2.poster || null,
      type: $('.movie-info-view .type').text().trim() || null,
      quality: pick(/Quality:<\/b>\s*([^<]+)/),
      resolution: pick(/Resolution:<\/b>\s*([^<]+)/),
      genre: pick(/Genre:<\/b>\s*([^<]+)/),
      released: pick(/Released:<\/b>\s*([^<]+)/),
      cast: $('.mlbd-cast__p b').map((_, e) => $(e).text().trim()).get(),
      story: $('.story-text').text().trim() || null,
      screenshots: $('img.screenshot-img, .mlbd-shots__item img').map((_, e) => $(e).attr('src')).get(),
    },
    stream: { hls: pd2.master || null, mp4: pd2.episodes?.[0]?.mp4 || null, episodes },
    downloads: await resolveDownloads($, pageUrl),
  };

  store.set(key, { data, exp: Date.now() + TTL });
  if (store.size > 500) store.delete(store.keys().next().value);
  return { ...data, cached: false };
}