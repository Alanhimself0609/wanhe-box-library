export function supportsSplit(asset) {
  return /^data:image\/(png|jpeg);base64,/.test(asset?.src || '');
}

export function splitBitmap(image, outline) {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (width * height > 16000000) throw Error('拆层支持 1600 万像素以内的图片。请缩小后重试。');

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.beginPath();
  outline.forEach(({x,y}, index) => index ? ctx.lineTo(x * width, y * height) : ctx.moveTo(x * width, y * height));
  ctx.closePath();
  ctx.fill();
  const mask = ctx.getImageData(0, 0, width, height).data;
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0);
  const rest = ctx.getImageData(0, 0, width, height);
  const extracted = ctx.createImageData(width, height);
  let left = width, top = height, right = 0, bottom = 0, remaining = false;
  // Assign each source pixel to one layer so composing at the same position preserves its alpha.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!rest.data[i+3]) continue;
      if (mask[i+3] < 128) {
        remaining = true;
        continue;
      }
      extracted.data[i] = rest.data[i];
      extracted.data[i+1] = rest.data[i+1];
      extracted.data[i+2] = rest.data[i+2];
      extracted.data[i+3] = rest.data[i+3];
      rest.data[i+3] = 0;
      left = Math.min(left,x); top = Math.min(top,y); right = Math.max(right,x+1); bottom = Math.max(bottom,y+1);
    }
  }
  if (right <= left || !remaining) throw Error('请框住图片中的一个局部，并留下一部分内容作为剩余层。');

  ctx.putImageData(rest,0,0);
  const background = canvas.toDataURL('image/png');
  ctx.putImageData(extracted,0,0);
  return {
    background,
    foreground:canvas.toDataURL('image/png'),
    region:[left/width,top/height,(right-left)/width,(bottom-top)/height],
    frame:[width,height]
  };
}

export function placeReplacement(image, [width,height], region) {
  const [left,top,w,h] = region.map((value,i) => value * (i % 2 ? height : width));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const scale = Math.min(w/image.naturalWidth,h/image.naturalHeight);
  const imageWidth = image.naturalWidth * scale;
  const imageHeight = image.naturalHeight * scale;
  canvas.getContext('2d').drawImage(image,left+(w-imageWidth)/2,top+(h-imageHeight)/2,imageWidth,imageHeight);
  return canvas.toDataURL('image/png');
}

function loadImg(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(Error('分层图像解码失败。'));
    img.src = src;
  });
}

function medianOf(arr, fallback) {
  if (!arr.length) return fallback;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function rotatedShiftPct(cx, cy, layerAngle = 0) {
  const dx = cx - 0.5;
  const dy = cy - 0.5;
  const q = ((Math.round((layerAngle || 0) / 90) % 4) + 4) % 4;
  const clampPct = v => Math.max(-95, Math.min(95, Math.round(v * 1000) / 10));
  if (q === 1) return { x: clampPct(-dy), y: clampPct(dx) };
  if (q === 2) return { x: clampPct(-dx), y: clampPct(-dy) };
  if (q === 3) return { x: clampPct(dy), y: clampPct(-dx) };
  return { x: clampPct(dx), y: clampPct(dy) };
}

function extractMaskedCutout(origData, bgData, w, h, bbox) {
  const [nx0, ny0, nx1, ny1] = bbox;
  const x0 = Math.max(0, Math.floor(nx0 * w));
  const y0 = Math.max(0, Math.floor(ny0 * h));
  const x1 = Math.min(w, Math.ceil(nx1 * w));
  const y1 = Math.min(h, Math.ceil(ny1 * h));
  if (x1 - x0 < 4 || y1 - y0 < 4) return null;

  const br = [], bg = [], bb = [];
  for (let x = x0; x < x1; x++) {
    for (const y of [y0, y1 - 1]) {
      const i = (y * w + x) * 4;
      if (origData[i + 3] > 200) { br.push(origData[i]); bg.push(origData[i + 1]); bb.push(origData[i + 2]); }
    }
  }
  for (let y = y0; y < y1; y++) {
    for (const x of [x0, x1 - 1]) {
      const i = (y * w + x) * 4;
      if (origData[i + 3] > 200) { br.push(origData[i]); bg.push(origData[i + 1]); bb.push(origData[i + 2]); }
    }
  }
  const lr = medianOf(br, 36), lg = medianOf(bg, 58), lb = medianOf(bb, 50);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const out = ctx.createImageData(w, h);
  let solidCount = 0;

  for (let y = y0; y < y1; y++) {
    const edgeY = Math.min(1, Math.min(y - y0 + 1, y1 - y) / 3);
    for (let x = x0; x < x1; x++) {
      const edgeX = Math.min(1, Math.min(x - x0 + 1, x1 - x) / 3);
      const i = (y * w + x) * 4;
      const srcAlpha = origData[i + 3] / 255;
      if (srcAlpha < 0.05) continue;

      const dClean = Math.hypot(origData[i] - bgData[i], origData[i + 1] - bgData[i + 1], origData[i + 2] - bgData[i + 2]);
      const dLocal = Math.hypot(origData[i] - lr, origData[i + 1] - lg, origData[i + 2] - lb);
      const dist = Math.min(dClean, dLocal * 1.15);
      const ramp = Math.max(0, Math.min(1, (dist - 20) / 32));
      const alpha = Math.round(ramp * Math.min(edgeX, edgeY) * srcAlpha * 255);
      if (alpha < 12) continue;

      out.data[i] = origData[i];
      out.data[i + 1] = origData[i + 1];
      out.data[i + 2] = origData[i + 2];
      out.data[i + 3] = alpha;
      if (alpha > 96) solidCount++;
    }
  }
  if (solidCount < 12) return null;
  ctx.putImageData(out, 0, 0);
  return {
    image: canvas.toDataURL('image/png'),
    region: [x0 / w, y0 / h, (x1 - x0) / w, (y1 - y0) / h],
    frame: [w, h]
  };
}

export async function buildAiSeparatedLayers(origSrc, splitResponse, { uprightWidthMm = 160, uprightHeightMm = 120, layerAngle = 0 } = {}) {
  const [origImg, bgImg] = await Promise.all([loadImg(origSrc), loadImg(splitResponse.cleanBackground)]);
  const scale = Math.min(1, 1600 / Math.max(origImg.naturalWidth, origImg.naturalHeight));
  const w = Math.max(16, Math.round(origImg.naturalWidth * scale));
  const h = Math.max(16, Math.round(origImg.naturalHeight * scale));

  const origCanvas = document.createElement('canvas');
  origCanvas.width = w;
  origCanvas.height = h;
  const origCtx = origCanvas.getContext('2d', { willReadFrequently: true });
  origCtx.drawImage(origImg, 0, 0, w, h);
  const origData = origCtx.getImageData(0, 0, w, h).data;

  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = w;
  bgCanvas.height = h;
  const bgCtx = bgCanvas.getContext('2d', { willReadFrequently: true });
  bgCtx.drawImage(bgImg, 0, 0, w, h);
  const bgData = bgCtx.getImageData(0, 0, w, h).data;
  const cleanBgPng = bgCanvas.toDataURL('image/png');

  const bgDesc = splitResponse.background?.description?.slice(0, 12) || '纯底';
  const result = [
    {
      kind: 'face',
      name: `底纹背景 · ${bgDesc}`,
      roleLabel: '底色/底纹',
      image: cleanBgPng,
      finish: '',
      isBackground: true
    }
  ];

  const visualRegions = [];
  for (const g of splitResponse.graphics || []) {
    visualRegions.push({
      name: g.name,
      roleLabel: g.finish === 'foil' ? '图形 · 建议烫金' : g.finish === 'uv' ? '图形 · 局部UV' : '独立图形',
      bbox: g.bbox,
      finish: g.finish === 'foil' ? 'Foil' : g.finish === 'uv' ? 'UV' : ''
    });
  }
  const nativeTexts = [];
  for (const t of splitResponse.texts || []) {
    if (t.artistic || t.vertical) {
      visualRegions.push({
        name: `艺术字 · ${t.text.slice(0, 10)}`,
        roleLabel: '艺术字透明层',
        bbox: t.bbox,
        finish: ''
      });
    } else {
      nativeTexts.push(t);
    }
  }

  let extractedVisuals = 0;
  for (const region of visualRegions) {
    const cutout = extractMaskedCutout(origData, bgData, w, h, region.bbox);
    if (!cutout) continue;
    extractedVisuals++;
    result.push({
      kind: 'face',
      name: region.name,
      roleLabel: region.roleLabel,
      image: cutout.image,
      region: cutout.region,
      frame: cutout.frame,
      finish: region.finish,
      isForeground: true
    });
  }

  if (extractedVisuals === 0) {
    const fallback = extractMaskedCutout(origData, bgData, w, h, [0, 0, 1, 1]);
    if (fallback) {
      result.push({
        kind: 'face',
        name: '主体前景',
        roleLabel: '透明前景',
        image: fallback.image,
        region: fallback.region,
        frame: fallback.frame,
        finish: '',
        isForeground: true
      });
    }
  }

  for (const t of nativeTexts) {
    const [x0, y0, x1, y1] = t.bbox;
    const { x, y } = rotatedShiftPct((x0 + x1) / 2, (y0 + y1) / 2, layerAngle);
    const fontSize = Math.max(2, Math.min(60, Math.round((y1 - y0) * uprightHeightMm * 0.72)));
    const color = /^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '#FFFFFF';
    result.push({
      kind: 'text',
      name: `文字 · ${t.text.slice(0, 10)}`,
      roleLabel: '可编辑文字',
      text: t.text,
      color,
      fontSize,
      x,
      y,
      finish: ''
    });
  }

  return { layers: result, model: splitResponse.model };
}

export async function stripUniformBackdrop(src) {
  const img = await loadImg(src);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;

  const br = [], bg = [], bb = [];
  let transparentCount = 0;
  let edgeCount = 0;
  const sampleEdge = (x, y) => {
    const i = (y * w + x) * 4;
    edgeCount++;
    if (px[i + 3] < 30) {
      transparentCount++;
      return;
    }
    br.push(px[i]);
    bg.push(px[i + 1]);
    bb.push(px[i + 2]);
  };
  for (let x = 0; x < w; x += Math.max(1, Math.floor(w / 120))) {
    sampleEdge(x, 0);
    sampleEdge(x, h - 1);
  }
  for (let y = 0; y < h; y += Math.max(1, Math.floor(h / 120))) {
    sampleEdge(0, y);
    sampleEdge(w - 1, y);
  }
  if (edgeCount > 0 && transparentCount / edgeCount >= 0.25) return src;

  const r0 = medianOf(br, 255);
  const g0 = medianOf(bg, 255);
  const b0 = medianOf(bb, 255);
  for (let i = 0; i < px.length; i += 4) {
    const dist = Math.hypot(px[i] - r0, px[i + 1] - g0, px[i + 2] - b0);
    const ramp = Math.max(0, Math.min(1, (dist - 18) / 32));
    px[i + 3] = Math.round(px[i + 3] * ramp);
  }
  ctx.putImageData(data, 0, 0);
  return canvas.toDataURL('image/png');
}
