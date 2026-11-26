import React, { useEffect, useRef, useState } from 'react';
import cards from '../../proof-public/box-library/catalog.json';

const featured = [
  { id: 'lidbase', name: '天地盖', action: '整盖提起', image: 'campaign/lidbase.webp' },
  { id: 'drawer', name: '抽屉盒', action: '内托抽出', image: 'campaign/drawer.webp' },
  { id: 'px-0217', name: '屋顶手提盒', action: '手提开合', image: 'campaign/gable.webp' }
];

export function Home() {
  const videoRef = useRef(null);
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setPaused(preference.matches);
    preference.addEventListener('change', change);
    return () => preference.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (paused) {
      el.pause();
    } else {
      el.play().catch(() => {});
    }
  }, [paused]);

  return (
    <main className="home jade-home">
      <section className="campaign cinema-hero" aria-labelledby="campaign-title">
        <video
          ref={videoRef}
          className="hero-video"
          src={import.meta.env.BASE_URL + 'campaign/hero-promo.mp4'}
          poster={import.meta.env.BASE_URL + 'campaign/hero-poster.jpg'}
          autoPlay={!paused}
          muted
          loop
          playsInline
          preload="auto"
          aria-label="万盒开卷 3D 盒型库宣传视频"
        />
        <div className="campaign-scrim" aria-hidden="true" />

        <div className="campaign-overlay">
          <span className="campaign-eyebrow">{cards.length} 款可编辑 3D 包装结构 · 纯前端零门槛</span>
          <div className="campaign-copy">
            <h1 id="campaign-title">
              <span className="campaign-brand-title">万盒开卷</span>
            </h1>
            <p className="campaign-subtitle">一款可编辑的 <span className="display-latin">3D</span> 盒型库</p>
            <p className="home-lede">
              <span>选定盒型</span><i aria-hidden="true">·</i><span>分层贴图</span><i aria-hidden="true">·</i><span>3D 看样</span>
            </p>
          </div>
          <div className="campaign-actions">
            <a className="home-primary-cta" href="#/library">
              浏览全部盒型 <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>

        <button
          className="motion-toggle cinema-pause-btn"
          type="button"
          aria-label={paused ? '播放宣传视频' : '暂停宣传视频'}
          aria-pressed={paused}
          title={paused ? '播放视频' : '暂停视频'}
          onClick={() => setPaused(value => !value)}
        >
          {paused ? (
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 5l8 5-8 5z" /></svg>
          ) : (
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6.5 5v10M13.5 5v10" /></svg>
          )}
        </button>
      </section>

      <section className="featured-section" aria-labelledby="featured-title">
        <div className="featured-heading">
          <h2 id="featured-title">精选盒型</h2>
          <a href="#/library">浏览{cards.length}款主流盒型 <span aria-hidden="true">→</span></a>
        </div>
        <div className="featured-boxes">
          {featured.map(item => (
            <a key={item.id} className="featured-card" href={'#/box/' + item.id}>
              <span className="featured-card-copy">
                <strong>{item.name}</strong>
                <i aria-hidden="true" />
                <small>{item.action}</small>
              </span>
              <img src={import.meta.env.BASE_URL + item.image} alt={item.name + '青岚礼盒看样'} />
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}
