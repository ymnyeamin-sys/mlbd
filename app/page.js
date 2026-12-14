'use client';

import { useMemo, useState } from 'react';
import Player from '../components/Player';

export default function Home() {
  const [query, setQuery] = useState('');
  const [data, setData] = useState(null);
  const [episodeIndex, setEpisodeIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const episodes = data?.stream?.episodes || [];
  const activeEpisode = episodes[episodeIndex] || null;
  const streamSrc = activeEpisode?.hls || activeEpisode?.mp4 || data?.stream?.hls || data?.stream?.mp4;
  const streamKind = activeEpisode?.hls || data?.stream?.hls ? 'hls' : 'mp4';

  async function search(e) {
    e?.preventDefault();
    const value = query.trim();
    if (!value || loading) return;
    setLoading(true);
    setError('');
    setData(null);
    setEpisodeIndex(0);
    try {
      const res = await fetch('/api/resolve', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: value }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'তথ্য পাওয়া যায়নি। আবার চেষ্টা করুন।');
      setData(json);
    } catch (err) {
      setError(err.message || 'একটি সমস্যা হয়েছে।');
    } finally {
      setLoading(false);
    }
  }

  const info = data?.info || {};
  const details = useMemo(() => [
    ['Year', info.year], ['Language', info.languages], ['Type', info.type],
    ['Quality', info.quality], ['Resolution', info.resolution], ['Released', info.released],
    ['Genre', info.genre],
  ].filter(([, value]) => value), [info]);

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="MovieLinkBD home">
          <span className="brand-mark">M</span>
          <span>MovieLink<span className="brand-accent">BD</span><small>SEARCH • STREAM • DISCOVER</small></span>
        </a>
        <span className="status-pill"><i /> API ONLINE</span>
      </header>

      <section className="hero">
        <div className="eyebrow">MOVIELINKBD STREAMING HUB</div>
        <h1>Find your next <span>watch.</span></h1>
        <p>মুভির নাম, MovieLinkBD লিংক অথবা Movie ID দিয়ে সার্চ করুন।</p>
        <form className="search" onSubmit={search}>
          <span className="search-icon">⌕</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="মুভির নাম / MovieLinkBD URL / mKs_ID" aria-label="Search movie" />
          <button type="submit" disabled={loading || !query.trim()}>{loading ? 'খুঁজছি…' : 'Search'} <span>→</span></button>
        </form>
        <div className="search-hint">উদাহরণ: movie name, https://movielinkbd.tv/movie/... অথবা mKs_...</div>
      </section>

      {loading && <div className="notice"><span className="spinner" /> MovieLinkBD থেকে তথ্য সংগ্রহ করা হচ্ছে…</div>}
      {error && <div className="error-box"><strong>সার্চ করা যায়নি</strong><span>{error}</span></div>}

      {data && (
        <section className="results">
          <div className="section-kicker">YOUR RESULT</div>
          <div className="movie-head">
            {info.poster ? <img className="poster" src={info.poster} alt={info.title || 'Movie poster'} /> : <div className="poster poster-empty">MLBD</div>}
            <div className="movie-info">
              <div className="result-label">RESULT FOUND {data.cached ? '• CACHED' : ''}</div>
              <h2>{info.title || 'Untitled'}</h2>
              <ul className="meta">{details.map(([label, value]) => <li key={label}><b>{label}</b> {value}</li>)}</ul>
              {info.cast?.length > 0 && <p className="cast"><b>Cast:</b> {info.cast.join(', ')}</p>}
              {info.story && <p className="story">{info.story}</p>}
              <a className="source-link" href={data.source} target="_blank" rel="noreferrer">মূল সোর্স পেজ দেখুন ↗</a>
            </div>
          </div>

          {streamSrc ? (
            <div className="panel">
              <div className="panel-title"><div><span className="live-dot" /> NOW PLAYING</div><span>{activeEpisode?.label || 'Main stream'}</span></div>
              {episodes.length > 1 && <div className="episodes">{episodes.map((ep, i) => <button key={i} className={i === episodeIndex ? 'active' : ''} onClick={() => setEpisodeIndex(i)}>{ep.label || `EP ${i + 1}`}</button>)}</div>}
              <Player key={streamSrc} src={streamSrc} poster={info.poster} kind={streamKind} />
            </div>
          ) : <div className="empty-stream">এই কনটেন্টের জন্য কোনো Stream পাওয়া যায়নি।</div>}

          {data.downloads?.length > 0 && <div className="panel downloads">
            <div className="panel-title"><div>DOWNLOAD LINKS</div><span>{data.downloads.length} available</span></div>
            <div className="download-list">{data.downloads.map((item, i) => <a key={i} href={item.url} target="_blank" rel="noreferrer">{item.label || 'Download'} <span>↓</span></a>)}</div>
          </div>}

          {info.screenshots?.length > 0 && <div className="panel">
            <div className="panel-title"><div>SCREENSHOTS</div><span>{info.screenshots.length} images</span></div>
            <div className="shots">{info.screenshots.map((src, i) => <a key={i} href={src} target="_blank" rel="noreferrer"><img src={src} alt={`Screenshot ${i + 1}`} loading="lazy" /></a>)}</div>
          </div>}
        </section>
      )}

      {!data && !loading && !error && <section className="feature-grid">
        <div className="feature"><span>01</span><b>Smart Search</b><p>নাম, সরাসরি লিংক অথবা Movie ID দিয়ে খুঁজুন।</p></div>
        <div className="feature"><span>02</span><b>Built-in Player</b><p>সাপোর্টেড HLS ও MP4 ভিডিও সরাসরি দেখুন।</p></div>
        <div className="feature"><span>03</span><b>Download Access</b><p>উপলব্ধ ডাউনলোড লিংক এক জায়গায় পান।</p></div>
      </section>}

      <footer><span>© {new Date().getFullYear()} MovieLinkBD</span><span>Powered by MLBD API</span></footer>
    </main>
  );
}
