import { Sheet } from './Sheet.jsx';
import React, { useEffect, useState } from 'react';
import { boxes, sizeLabel, validSize } from './project.js';
import cards from '../../proof-public/box-library/catalog.json';

const groups = [...new Set(cards.map(card => card.category))];
const openings = [...new Set(cards.map(card => card.opening))];
const scenes = [
  ['全部', []],
  ['茶礼', ['茶礼', '茶叶', '茶']],
  ['美妆护肤', ['美妆', '护肤', '香水', '精油', '口红', '化妆', '日化', '珠宝']],
  ['食品烘焙', ['食品', '烘焙', '披萨', '点心', '喜糖', '零食', '袋泡', '咖啡', '巧克力', '蛋糕', '伴手']],
  ['电商物流', ['电商', '快递', '物流', '发货', '运输', '周转', '平邮', '重型']],
  ['3C 数码', ['3C', '数码', '数据线', '耳机', '键盘', '手机']],
  ['卡牌与数码', ['卡牌', '扑克', '桌游', '塔罗', 'TCG', '集换卡', '卡组', '数码', '手机', '耳机', '手表', '充电', '数据线', 'U盘']],
  ['礼袋伴手礼', ['礼袋', '手提袋', '纸袋', '伴手', '喜糖', '枕头', '金字塔', '手提', '外带', '轻食']],
  ['节庆礼赠', ['礼赠', '礼盒', '礼品', '节庆', '喜糖', '伴手']]
];
function sceneMatch(card, keywords) {
  const text = [card.name, card.action, ...card.aliases, ...card.templates.map(id => boxes[id].use)].join(' ').toLowerCase();
  return keywords.some(keyword => text.includes(keyword.toLowerCase()));
}

function openingFromHash() {
  const [, query = ''] = location.hash.split('?');
  const value = new URLSearchParams(query).get('opening') || '';
  return openings.includes(value) ? value : '';
}

function BoxCard({ card, id, eager }) {
  const box = boxes[id];
  const specTag = box.specs ? '预设规格' : '自由尺寸';
  return (
    <article className="cover-card">
      <a href={'#/box/' + id} className="catalog-card">
        <div className="catalog-thumb">
          <img loading={eager ? 'eager' : 'lazy'} decoding="async" src={import.meta.env.BASE_URL + card.cover} alt={card.name + '结构封面'} title={card.coverSource} />
        </div>
        <div className="catalog-card-body">
          <div className="catalog-card-head">
            <h2>{card.name}</h2>
            <span className="catalog-arrow" aria-hidden="true">↗</span>
          </div>
          <p>{box.use} · {card.action}</p>
          <div className="catalog-card-meta">
            <small className="mono">{sizeLabel(id, box.size)} mm</small>
            <small className="catalog-spec-tag">{specTag}</small>
          </div>
        </div>
      </a>
    </article>
  );
}

export function Library() {
  const [category, setCategory] = useState('全部');
  const [scene, setScene] = useState('全部');
  const [query, setQuery] = useState('');
  const [dims, setDims] = useState(null);
  const [opening, setOpening] = useState(openingFromHash);

  useEffect(() => {
    const sync = () => setOpening(openingFromHash());
    addEventListener('hashchange', sync);
    return () => removeEventListener('hashchange', sync);
  }, []);

  const word = query.trim().toLowerCase();
  const shown = groups
    .map(group => {
      const found = [];
      for (const card of cards.filter(entry => entry.category === group)) {
        if (opening && card.opening !== opening) continue;
        if (scene !== '全部' && !sceneMatch(card, scenes.find(([name]) => name === scene)[1])) continue;
        const familyMatch = [card.name, card.action, card.opening].some(value => value.toLowerCase().includes(word));
        const aliasMatch = card.aliases.some(value => value.toLowerCase().includes(word));
        const variants = card.templates.filter(id => !dims || validSize(id, dims));
        const matching = variants.filter(id => [id, boxes[id].name, boxes[id].use, boxes[id].code || ''].some(value => value.toLowerCase().includes(word)));
        const target = word && matching.length ? matching[0] : variants.includes(card.id) ? card.id : variants[0];
        if (target && (familyMatch || aliasMatch || matching.length)) found.push({ card, id: target });
      }
      return [group, found];
    })
    .filter(([group, found]) => (category === '全部' || category === group) && found.length);

  function findBySize(event) {
    event.preventDefault();
    const data = new FormData(event.target);
    setDims(['L', 'W', 'H'].map(k => Number(data.get(k))));
  }

  const categories = ['全部', ...groups];
  function reset() {
    setOpening('');
    setQuery('');
    setDims(null);
    setCategory('全部');
    setScene('全部');
    if (location.hash.includes('?')) location.hash = '/library';
  }

  function categoryButtons() {
    return categories.map(name => (
      <button key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>
        <span>{name}</span>
        <small className="mono">{name === '全部' ? cards.length : cards.filter(card => card.category === name).length}</small>
      </button>
    ));
  }

  const count = shown.reduce((sum, [, items]) => sum + items.length, 0);

  return (
    <main className="catalog">
      <div className="catalog-banner">
        <div>
          <h1>盒型库</h1>
          <p>万盒开卷 · {cards.length} 款包装结构 · {Object.keys(boxes).length} 个可编辑模板</p>
        </div>
      </div>

      <div className="library-layout">
        <nav className="library-side" aria-label="盒型分类">{categoryButtons()}</nav>
        <div className="library-main">
          <div className="catalog-tools">
            <input
              className="library-search"
              type="search"
              aria-label="搜索盒型"
              placeholder="搜索盒型或用途，如茶礼、抽屉"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
            <Sheet label="筛选盒型">
              {close => (
                <>
                  <div className="filter-categories mobile-only-categories" aria-label="结构分类">{categoryButtons()}</div>
                  <div className="size-finder">
                    <label className="opening-filter">
                      开盒方式
                      <select value={opening} onChange={e => setOpening(e.target.value)}>
                        <option value="">全部开法</option>
                        {openings.map(value => <option key={value}>{value}</option>)}
                      </select>
                    </label>
                    <h3>模板尺寸范围（毫米）</h3>
                    <form
                      key={dims?.join() ?? 'default'}
                      onSubmit={e => {
                        findBySize(e);
                        close();
                      }}
                    >
                      {['L', 'W', 'H'].map((key, i) => (
                        <label key={key}>
                          {['长', '宽', '高'][i]}
                          <input name={key} type="number" min="1" step="any" required defaultValue={dims?.[i] ?? [240, 160, 65][i]} />
                        </label>
                      ))}
                      <button type="submit">应用尺寸</button>
                    </form>
                  </div>
                  <div className="filter-actions">
                    <button type="button" onClick={reset}>清除筛选</button>
                    <button type="button" className="primary" onClick={close}>查看 {count} 款盒型</button>
                  </div>
                </>
              )}
            </Sheet>
          </div>
          <div className="scene-chips" role="group" aria-label="用途场景筛选">
            {scenes.map(([name]) => (
              <button key={name} type="button" aria-pressed={scene === name} onClick={() => setScene(name)}>{name}</button>
            ))}
          </div>

          <p className="catalog-count" role="status">
            <span>{category} · <span className="mono">{count}</span> 款{scene !== '全部' ? ' · ' + scene : ''}{opening ? ' · ' + opening : ''}{dims ? ' · ' + dims.join(' × ') + ' mm' : ''}</span>
          </p>

          {shown.length ? (
            (() => {
              let rendered = 0;
              return shown.map(([name, ids]) => (
                <section className="catalog-group" key={name}>
                  <h2>{name}</h2>
                  <div className="catalog-grid">
                    {ids.map(({ card, id }) => {
                      const eager = rendered < 9;
                      rendered += 1;
                      return <BoxCard key={card.id} card={card} id={id} eager={eager} />;
                    })}
                  </div>
                </section>
              ));
            })()
          ) : (
            <p className="works-empty">没有匹配的盒型，换个关键词或清除尺寸试试。</p>
          )}
        </div>
      </div>
    </main>
  );
}
