'use client';
import { useEffect, useRef } from 'react';

export default function Player({ src, poster, kind = 'hls' }) {
  const ref = useRef(null);

  useEffect(() => {
    const video = ref.current;
    if (!video || !src) return;
    const url = `/api/proxy?u=${encodeURIComponent(src)}`;
    let hls;

    if (kind === 'hls') {
      import('hls.js').then(({ default: Hls }) => {
        if (Hls.isSupported()) {
          hls = new Hls({ maxBufferLength: 30 });
          hls.loadSource(url);
          hls.attachMedia(video);
        } else {
          video.src = url;
        }
      });
    } else {
      video.src = url;
    }

    return () => { if (hls) hls.destroy(); };
  }, [src, kind]);

  return (
    <video
      ref={ref}
      poster={poster ? `/api/proxy?u=${encodeURIComponent(poster)}` : undefined}
      controls
      playsInline
      className="player"
    />
  );
}