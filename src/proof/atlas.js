import { logoAsset } from './logo.js';
import { paintText } from './textObject.js';
import { bounds, boxes } from './project.js';
import { isPsd, readPhotoshopPreview } from './photoshop.js';
import { paintThemedSample } from './sampleThemes.js';

const imageCache = new Map();
export function loadImage(src) {
  if (!imageCache.has(src)) {
    if (imageCache.size >= 40) {
      const oldest = imageCache.keys().next().value;
      imageCache.delete(oldest);
    }
    imageCache.set(
      src,
      new Promise((ok, fail) => {
        const im = new Image();
        im.onload = () => ok(im);
        im.onerror = () => {
          imageCache.delete(src);
          fail(Error('图片解码失败，请换一张 PNG 或 JPG。'));
        };
        im.src = src;
      })
    );
  }
  return imageCache.get(src);
}

export async function uploaded(file) {
  if (file && /\.svg$/i.test(file.name)) return logoAsset(file);
  if (file && isPsd(file)) {
    if (file.size > 64 * 1024 * 1024) throw Error('请选择 64 MB 以内的 PSD。');
    return { id: crypto.randomUUID(), name: file.name, src: await readPhotoshopPreview(file) };
  }
  const isWebp = file && (file.type === 'image/webp' || /\.webp$/i.test(file.name));
  if (!file || (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) && !isWebp) || file.size > 16 * 1024 * 1024) {
    throw Error('请选择 16 MB 以内的 PNG、JPG 或 WebP。');
  }
  return new Promise((ok, fail) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const im = await loadImage(reader.result);
        if (im.width * im.height > 36000000) throw Error('图稿像素过高，请缩至 3600 万像素以内。');
        let src = reader.result;
        if (isWebp || /^data:image\/webp/i.test(src)) {
          const canvas = document.createElement('canvas');
          canvas.width = im.width;
          canvas.height = im.height;
          canvas.getContext('2d').drawImage(im, 0, 0);
          src = canvas.toDataURL('image/png');
        }
        ok({ id: crypto.randomUUID(), name: file.name, src });
      } catch (e) {
        fail(e);
      }
    };
    reader.onerror = () => fail(Error('读取失败，请重新选择文件。'));
    reader.readAsDataURL(file);
  });
}

function area(c, pts) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

function landscape(c, w, h, mask) {
  const ridge = (x, j) =>
    0.64 + 0.043 * j - 0.12 * Math.sin(x * 4.8 + j * 0.48) - 0.06 * Math.cos(x * 9.3 - j * 0.59) - 0.024 * Math.cos(x * 21 + j * 0.39) - 0.012 * Math.sin(x * 53 + j * 0.9);
  if (!mask) {
    c.fillStyle = '#A63A30';
    c.beginPath();
    c.arc(w * 0.765, h * 0.28, Math.min(h * 0.079, w * 0.085), 0, 2 * Math.PI);
    c.fill();
  }
  for (let j = 0; j < 4; j++) {
    if (!mask) {
      c.beginPath();
      for (let k = 0; k <= 180; k++) {
        const x = k / 180;
        const y = ridge(x, j);
        k ? c.lineTo(w * x, h * y) : c.moveTo(0, h * y);
      }
      c.lineTo(w, h);
      c.lineTo(0, h);
      c.closePath();
      c.fillStyle = ['#456654', '#385747', '#284d41', '#1e4137'][j];
      c.fill();
    }
    for (let n = 0; n < (mask ? 1 : 7); n++) {
      if (mask && j !== 0 && j !== 2) continue;
      c.beginPath();
      for (let k = 0; k <= 180; k++) {
        const x = k / 180;
        const y = ridge(x, j) + n * 0.009 + 0.004 * n * Math.sin(x * 12 + j);
        k ? c.lineTo(w * x, h * y) : c.moveTo(0, h * y);
      }
      c.lineWidth = w * (n === 0 ? 0.0018 : 0.00085);
      c.strokeStyle = mask ? 'white' : n === 0 ? '#b9a979' : '#79907b';
      c.stroke();
    }
  }
}

let grain;
function printGrain(c, w, h) {
  if (!grain) {
    grain = document.createElement('canvas');
    grain.width = grain.height = 128;
    const ctx = grain.getContext('2d');
    const d = ctx.createImageData(128, 128);
    let seed = 17;
    for (let i = 0; i < d.data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const light = seed % 2 ? 255 : 0;
      d.data.set([light, light, light, (seed >>> 24) % 22], i);
    }
    ctx.putImageData(d, 0, 0);
  }
  c.save();
  c.scale(0.18, 0.18);
  c.fillStyle = c.createPattern(grain, 'repeat');
  c.fillRect(0, 0, w / 0.18, h / 0.18);
  c.restore();
}

function sampleArt(c, w, h, kind, hero, mask, tplId) {
  paintThemedSample(c, w, h, kind, hero, mask, tplId, printGrain);
}

function resolveSampleHeroPanel(tplId, panels) {
  const configured = boxes[tplId]?.hero;
  if (configured && panels.some(panel => panel.panelId === configured)) return configured;
  const nonAux = panels.filter(panel => !/(glue|flap|dust|tab|lock|hook|ear|inner)/i.test(panel.panelId));
  const pool = nonAux.length ? nonAux : panels;
  const preferred = pool.find(panel => /(^|[:_-])(front|top|lid|lid-top|mailer-lid|sleeve-top|tube-body)$/i.test(panel.panelId));
  if (preferred) return preferred.panelId;
  let best = pool[0]?.panelId || null;
  let bestArea = -1;
  for (const panel of pool) {
    const [, , pw, ph] = bounds(panel.pts);
    const area = pw * ph;
    if (area > bestArea) {
      bestArea = area;
      best = panel.panelId;
    }
  }
  return best;
}

export function imagePlacement(im, l, box) {
  const [x, y, w, h] = box;
  const quarter = Math.abs(Math.round(l.angle / 90)) % 2;
  const scale = (l.fit === 'cover' ? Math.max : Math.min)((quarter ? h : w) / im.width, (quarter ? w : h) / im.height) * l.scale;
  return { cx: x + w * (0.5 + l.x / 100), cy: y + h * (0.5 + l.y / 100), width: im.width * scale, height: im.height * scale };
}

function paintLayer(c, im, l, box) {
  const { cx, cy, width, height } = imagePlacement(im, l, box);
  c.save();
  c.translate(cx, cy);
  c.rotate((l.angle * Math.PI) / 180);
  c.globalAlpha = l.opacity;
  c.drawImage(im, -width / 2, -height / 2, width, height);
  c.restore();
}

function buildBinaryMask(sourceCanvas) {
  const out = document.createElement('canvas');
  out.width = sourceCanvas.width;
  out.height = sourceCanvas.height;
  const mc = out.getContext('2d');
  mc.drawImage(sourceCanvas, 0, 0);
  mc.globalCompositeOperation = 'source-in';
  mc.fillStyle = 'white';
  mc.fillRect(0, 0, out.width, out.height);
  mc.globalCompositeOperation = 'destination-over';
  mc.fillStyle = 'black';
  mc.fillRect(0, 0, out.width, out.height);
  return out;
}

export async function atlas(p, g, scheme, edge = 1800) {
  const [x, y, ex, ey] = g.sbb;
  const w = ex - x;
  const h = ey - y;
  const px = edge / Math.max(w, h);
  function surface() {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * px);
    canvas.height = Math.ceil(h * px);
    const c = canvas.getContext('2d');
    c.scale(canvas.width / w, canvas.height / h);
    c.translate(-x, -y);
    return c;
  }
  const color = surface();
  const foil = surface();
  const uv = surface();
  const paper = scheme.paper === 'white' ? '#e5e4d8' : '#b49568';
  color.fillStyle = paper;
  color.fillRect(x, y, w, h);

  const active = p.layers.filter(l => !l.pending && !l.hidden);
  const images = new Map(
    await Promise.all(
      [...new Set(active.filter(l => l.kind !== 'text').map(l => l.asset))].map(async id => [
        id,
        await loadImage(p.assets.find(a => a.id === id).src)
      ])
    )
  );

  color.save();
  color.clip(new Path2D(g.fillPath));
  for (const l of active.filter(l => l.kind === 'sheet')) paintLayer(color, images.get(l.asset), l, [x, y, w, h]);
  color.restore();

  const heroPanelId = resolveSampleHeroPanel(p.tpl, g.panels);
  let hasUv = false;
  for (const panel of g.panels) {
    const id = panel.panelId;
    const hero = id === heroPanelId;
    const own = active.filter(l => l.kind === 'sheet' || l.face === id);
    const withArt = own.some(l => l.kind !== 'mask');
    const [ox, oy, pw, ph] = bounds(panel.pts);

    for (const [c, mode] of [[color, 'color'], [foil, 'foil'], [uv, 'uv']]) {
      c.save();
      if (panel.path) c.clip(new Path2D(panel.path), 'evenodd');
      else {
        area(c, panel.pts);
        c.clip();
      }
      if (mode === 'color' && withArt) {
        c.fillStyle = paper;
        c.fillRect(ox, oy, pw, ph);
      }
      if (mode !== 'uv' && p.sample && !withArt && (mode === 'color' || !own.some(l => l.kind === 'mask'))) {
        c.save();
        c.translate(ox, oy);
        const sideways = p.tpl === 'drawer' && hero;
        if (sideways) {
          c.translate(0, ph);
          c.rotate(-Math.PI / 2);
        }
        sampleArt(
          c,
          sideways ? ph : pw,
          sideways ? pw : ph,
          id.startsWith('drawer-') ? 'inner' : /^(base|body|main):|^base-/.test(id) ? 'base' : 'outer',
          hero,
          mode === 'foil',
          p.tpl
        );
        c.restore();
      }
      const matched = own.filter(l => {
        if (mode === 'foil') return l.kind === 'mask' || l.finish === 'Foil';
        if (mode === 'uv') return l.finish === 'UV';
        return l.kind !== 'mask';
      });
      for (const l of matched) {
        if (mode === 'uv') hasUv = true;
        if (l.kind === 'text') paintText(c, l, [ox, oy, pw, ph]);
        else paintLayer(c, images.get(l.asset), l, l.kind === 'sheet' ? [x, y, w, h] : [ox, oy, pw, ph]);
      }
      c.restore();
    }
  }

  const metallic = buildBinaryMask(foil.canvas);
  const uvMask = buildBinaryMask(uv.canvas);

  if (scheme.foil) {
    foil.save();
    foil.globalCompositeOperation = 'source-in';
    foil.fillStyle = '#c7a865';
    foil.fillRect(x, y, w, h);
    foil.restore();
    color.save();
    color.resetTransform();
    color.drawImage(foil.canvas, 0, 0);
    color.restore();
  }

  color.save();
  color.resetTransform();
  color.fillStyle = paper;
  color.fillRect(0, 0, 3, 3);
  color.restore();

  return { color: color.canvas, metal: metallic, uv: uvMask, hasUv };
}
