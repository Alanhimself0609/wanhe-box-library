import React, { useMemo, useState } from 'react';
import { boxes, sample, sizeLabel } from './project.js';
import { BoxShowcase } from './BoxShowcase.jsx';
import cards from '../../proof-public/box-library/catalog.json';

export function Detail({ id }) {
  const box = boxes[id];
  const card = cards.find(entry => entry.templates.includes(id));
  const [preset, setPreset] = useState(0);
  const size = box.specs?.[preset] || box.size;
  const editHref = '#/edit/' + id + (preset ? '/preset-2' : '');
  const demoHref = preset ? editHref : editHref + '/demo';
  const p = useMemo(() => ({ ...sample(), tpl: id, size, title: box.name + ' · 青岚示例' }), [id, box, size]);

  return (
    <main className="detail">
      <div className="titleline">
        <div>
          <p className="muted breadcrumb"><a href="#/library">盒型库</a> / {box.name}</p>
          <h1>{card.name}</h1>
          <p className="muted">{box.use}</p>
        </div>
        <div className="detail-actions">
          {!preset && <a className="home-secondary detail-demo" href={demoHref}>体验青岚示例</a>}
          <a className="home-primary detail-cta" href={editHref}>使用此盒型</a>
        </div>
      </div>

      <div className="detail-grid">
        <BoxShowcase p={p} editHref={demoHref} />
        <aside className="detail-side">
          <h2>结构说明</h2>
          <p>{box.desc || '沿真实折线成型，可逐面贴图编辑。'}</p>
          {card.templates.length > 1 && (
            <label className="variant-picker">
              结构变体
              <select value={id} onChange={e => { location.hash = '/box/' + e.target.value; }}>
                {card.templates.map(key => (
                  <option key={key} value={key}>{boxes[key].name} · {sizeLabel(key, boxes[key].size)} mm</option>
                ))}
              </select>
            </label>
          )}
          {box.specs && (
            <label className="variant-picker">
              规格（毫米）
              <select value={preset} onChange={e => setPreset(Number(e.target.value))}>
                {box.specs.map((s, i) => <option key={i} value={i}>{s.join(' × ')}</option>)}
              </select>
            </label>
          )}
          <dl>
            <div><dt>成品尺寸</dt><dd>{sizeLabel(id, size)} mm</dd></div>
            <div><dt>开盒方式</dt><dd>{card.action}</dd></div>
            <div><dt>尺寸模式</dt><dd>{box.specs ? '预设规格' : '自由尺寸'}</dd></div>
          </dl>
        </aside>
      </div>
    </main>
  );
}
