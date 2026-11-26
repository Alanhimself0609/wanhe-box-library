export const BASE_PAPER_COLORS = [
  { name: '细纹白', hex: '#F4F3EE' },
  { name: '米宣纸', hex: '#E9E4D5' },
  { name: '牛皮棕', hex: '#B89464' },
  { name: '青墨绿', hex: '#1D3B32' },
  { name: '朱砂红', hex: '#9E382E' },
  { name: '藏青蓝', hex: '#1F3044' },
  { name: '雅炭黑', hex: '#222526' }
];

const AUXILIARY_PANEL_RE = /(^glue|glue-|flap|dust|tab|lock|hook|ear|inner)/i;

function panelArea(pts) {
  if (!pts?.length) return 0;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return Math.max(0, maxX - minX) * Math.max(0, maxY - minY);
}

export function pickHeroFace(tplId, boxes, panels) {
  const configured = boxes[tplId]?.hero;
  if (configured && panels.some(p => p.panelId === configured)) return configured;
  const designPanels = panels.filter(p => !AUXILIARY_PANEL_RE.test(p.panelId));
  const pool = designPanels.length ? designPanels : panels;
  let best = pool[0]?.panelId || null;
  let bestArea = -1;
  for (const panel of pool) {
    const area = panelArea(panel.pts);
    if (area > bestArea) {
      bestArea = area;
      best = panel.panelId;
    }
  }
  return best;
}

export function pickFaceForView(tplId, boxes, panels, view) {
  if (view === 'front') {
    const front = panels.find(p => /(^front$|lid-front|base-front|mailer-front|:front$)/i.test(p.panelId));
    if (front) return front.panelId;
  }
  if (view === 'side') {
    const side = panels.find(p => /(lid-left|lid-right|side_a|side-left|mailer-wall-left|:side_a$)/i.test(p.panelId));
    if (side) return side.panelId;
  }
  return pickHeroFace(tplId, boxes, panels);
}

function rgbToHex(r, g, b) {
  const c = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
  return `#${c(r)}${c(g)}${c(b)}`;
}

function hexToRgb(hex) {
  const clean = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!clean) return [29, 59, 50];
  const n = parseInt(clean[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function makeSolidSwatchPng(hex) {
  const [r, g, b] = hexToRgb(hex);
  const r2 = Math.max(0, Math.round(r * 0.96));
  const g2 = Math.max(0, Math.round(g * 0.96));
  const b2 = Math.max(0, Math.round(b * 0.96));
  return makeSwatchDataUrl(r, g, b, r2, g2, b2);
}

export function extractPhotoPalette(photoSrc) {
  return new Promise(resolve => {
    const fallback = [
      { label: '推荐主色', hex: '#1D3B32' },
      { label: '推荐副色', hex: '#162C25' },
      { label: '搭配浅色', hex: '#E9E4D5' }
    ];
    if (!photoSrc) {
      resolve(fallback);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const size = 80;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        const margin = Math.floor(size * 0.15);
        const buckets = new Map();
        for (let y = margin; y < size - margin; y++) {
          for (let x = margin; x < size - margin; x++) {
            const idx = (y * size + x) * 4;
            if (data[idx + 3] < 180) continue;
            const r = data[idx], g = data[idx + 1], b = data[idx + 2];
            const lum = (r * 299 + g * 587 + b * 114) / 1000;
            const sat = Math.max(r, g, b) - Math.min(r, g, b);
            const weight = lum > 235 && sat < 18 ? 0.15 : sat > 22 ? 1.8 : 1;
            const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
            const cur = buckets.get(key) || { w: 0, r: 0, g: 0, b: 0 };
            cur.w += weight;
            cur.r += r * weight;
            cur.g += g * weight;
            cur.b += b * weight;
            buckets.set(key, cur);
          }
        }
        const ranked = [...buckets.values()]
          .map(v => ({ w: v.w, rgb: [v.r / v.w, v.g / v.w, v.b / v.w] }))
          .sort((a, b) => b.w - a.w);
        if (!ranked.length) {
          resolve(fallback);
          return;
        }
        const primaryRgb = ranked[0].rgb;
        const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        const distinct = [primaryRgb];
        for (const item of ranked.slice(1)) {
          if (distinct.every(picked => dist(picked, item.rgb) > 42)) {
            distinct.push(item.rgb);
          }
          if (distinct.length >= 3) break;
        }
        const primaryHex = rgbToHex(...distinct[0]);
        const secondaryHex = distinct[1]
          ? rgbToHex(...distinct[1])
          : rgbToHex(distinct[0][0] * 0.84, distinct[0][1] * 0.84, distinct[0][2] * 0.84);
        const thirdHex = distinct[2]
          ? rgbToHex(...distinct[2])
          : '#E9E4D5';
        resolve([
          { label: '推荐主色', hex: primaryHex },
          { label: '推荐副色', hex: secondaryHex },
          { label: '搭配色', hex: thirdHex }
        ]);
      } catch {
        resolve(fallback);
      }
    };
    img.onerror = () => resolve(fallback);
    img.src = photoSrc;
  });
}

export function isOuterColorPanel(panelId, heroFace) {
  return Boolean(panelId && panelId !== heroFace && !AUXILIARY_PANEL_RE.test(panelId));
}

export function downscaleImageDataUrl(src, maxEdge = 1152, quality = 0.9) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        reject(Error('图片尺寸无效，无法读取。'));
        return;
      }
      const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(Error('参考图读取失败，请换一张图片重试。'));
    img.src = src;
  });
}

function medianChannel(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 220;
}

function makeSwatchDataUrl(r, g, b, r2, g2, b2) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, `rgb(${r}, ${g}, ${b})`);
  grad.addColorStop(1, `rgb(${r2}, ${g2}, ${b2})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return canvas.toDataURL('image/png');
}

export function sampleSideSwatchAssets(heroDataUrl) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const size = 96;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;
      const border = Math.floor(size * 0.12);
      const rs = [], gs = [], bs = [];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (x >= border && x < size - border && y >= border && y < size - border) continue;
          const idx = (y * size + x) * 4;
          if (data[idx + 3] < 200) continue;
          rs.push(data[idx]);
          gs.push(data[idx + 1]);
          bs.push(data[idx + 2]);
        }
      }
      const r = medianChannel(rs), g = medianChannel(gs), b = medianChannel(bs);
      const shade = v => Math.max(0, Math.round(v * 0.88));
      const deepen = v => Math.max(0, Math.round(v * 0.82));
      resolve({
        lidSrc: makeSwatchDataUrl(r, g, b, Math.max(0, r - 6), Math.max(0, g - 6), Math.max(0, b - 6)),
        baseSrc: makeSwatchDataUrl(shade(r), shade(g), shade(b), deepen(r), deepen(g), deepen(b))
      });
    };
    img.onerror = () => {
      resolve({
        lidSrc: makeSwatchDataUrl(45, 72, 63, 39, 63, 55),
        baseSrc: makeSwatchDataUrl(36, 58, 51, 30, 48, 42)
      });
    };
    img.src = heroDataUrl;
  });
}
