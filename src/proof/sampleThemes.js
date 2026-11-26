// 10套贴合真实商品品类的商业包装视觉主题（用于示例展示与80款盒型库封面渲染）

const THEMES = {
  tea: {
    outer: '#163A2F',
    base: '#1A302A',
    inner: '#DED7C5',
    accent: '#C8BC95',
    stamp: '#A63A30',
    title: '青岚',
    subtitle: 'Q I N G L A N  ·  T E A',
    footerL: '高山春茶',
    footerR: 'SPRING NO. 01',
    motif: 'mountain'
  },
  beauty: {
    outer: '#F4EFE7',
    base: '#E7DDD0',
    inner: '#FAF7F2',
    accent: '#9C7B47',
    stamp: '#C48A7E',
    title: '素颜集',
    subtitle: 'S U Y A N  ·  B O T A N I C A',
    footerL: '植萃修护精华',
    footerR: '30 ML  /  SERUM',
    motif: 'arch'
  },
  bakery: {
    outer: '#FDF5E6',
    base: '#E7CAA1',
    inner: '#FFFBF2',
    accent: '#6B3D24',
    stamp: '#C96D3B',
    title: '麦时记',
    subtitle: 'M A I S O N  ·  B A K E R Y',
    footerL: '现烤法式酥点',
    footerR: 'FRESHLY BAKED',
    motif: 'stripe'
  },
  coffee: {
    outer: '#231C18',
    base: '#342822',
    inner: '#E8DEC8',
    accent: '#D5B076',
    stamp: '#B3532B',
    title: 'ROAST',
    subtitle: 'S I N G L E  ·  O R I G I N',
    footerL: '高山手冲挂耳',
    footerR: 'MEDIUM ROAST',
    motif: 'roast'
  },
  tech: {
    outer: '#1E242B',
    base: '#2B333D',
    inner: '#D4DBE2',
    accent: '#69B5C9',
    stamp: '#E5E9EE',
    title: 'AURA',
    subtitle: 'A C O U S T I C  ·  S E R I E S',
    footerL: '无线空间声学',
    footerR: 'PRO EDITION',
    motif: 'wave'
  },
  gift: {
    outer: '#8E2822',
    base: '#6E1E19',
    inner: '#F2E5CE',
    accent: '#E2C383',
    stamp: '#E2C383',
    title: '锦年',
    subtitle: 'J I N N I A N  ·  G I F T',
    footerL: '东方礼遇臻选',
    footerR: 'LIMITED GIFT',
    motif: 'frame'
  },
  wine: {
    outer: '#4A1822',
    base: '#2E0F15',
    inner: '#E5D8C5',
    accent: '#D6B778',
    stamp: '#8C3542',
    title: 'CHÂTEAU',
    subtitle: 'R É S E R V E  ·  1 9 2 8',
    footerL: '橡木桶陈酿',
    footerR: '750 ML  ·  VINTAGE',
    motif: 'crest'
  },
  card: {
    outer: '#1A2440',
    base: '#233154',
    inner: '#E5E8F0',
    accent: '#DFB96E',
    stamp: '#B63E4A',
    title: 'ARCANA',
    subtitle: 'E D I T I O N  ·  D E C K',
    footerL: '收藏典藏卡牌',
    footerR: '54 CARDS',
    motif: 'diamond'
  },
  apparel: {
    outer: '#DFD6C7',
    base: '#CFC4B2',
    inner: '#F4EFE7',
    accent: '#2D3531',
    stamp: '#8D6E48',
    title: 'LINEN',
    subtitle: 'C R A F T  ·  W E A R',
    footerL: '天然亚麻织物',
    footerR: 'ATELIER',
    motif: 'grid'
  },
  logistics: {
    outer: '#C5A275',
    base: '#B38E60',
    inner: '#D9BC94',
    accent: '#24201B',
    stamp: '#A43E34',
    title: 'SWIFT',
    subtitle: 'P R I O R I T Y  ·  P A C K',
    footerL: '加厚瓦楞 · 防震护送',
    footerR: 'ECO KRAFT',
    motif: 'cargo'
  }
};

const BOX_THEME_MAP = {
  // 套盖与抽拉 (12)
  lidbase: 'tea',
  fullcap: 'tea',
  drawer: 'beauty',
  sleeve: 'bakery',
  'px-0310': 'logistics',
  'px-0322': 'gift',
  'book-magnetic': 'coffee',
  'shoulder-box': 'beauty',
  'flip-clamshell': 'tech',
  'double-door-gift': 'gift',
  'drawer-ribbon': 'beauty',
  'collar-lidbase': 'wine',
  'window-sleeve': 'bakery',

  // 折叠插口 (15)
  ste: 'tea',
  rte: 'beauty',
  'tuck-top-auto-bottom': 'beauty',
  'px-a20-21-01-01': 'tech',
  'px-0722': 'bakery',
  'px-a55-20-03-01': 'beauty',
  'px-a20-40-03-01': 'coffee',
  'hang-tab-tuck': 'tech',
  'window-tuck': 'bakery',
  'double-wall-tuck': 'beauty',
  'reverse-tuck-lock': 'beauty',
  'crash-lock-bottom': 'coffee',
  'dispenser-tuck': 'coffee',
  'euro-slot-box': 'tech',
  'bottle-neck-carton': 'beauty',
  'side-window-carton': 'bakery',

  // 运输与周转 (13)
  rsc: 'logistics',
  hsc: 'logistics',
  'px-0711': 'logistics',
  'px-0207': 'wine',
  'px-0218': 'logistics',
  'px-0886': 'apparel',
  'fol-box': 'logistics',
  'five-panel-folder': 'tech',
  'telescope-tray': 'apparel',
  'css-overlap': 'logistics',
  'book-wrap-mailer': 'apparel',
  'snap-bottom-shipper': 'logistics',
  'divider-4cell': 'wine',

  // 卡牌与数码 (6)
  'card-deck-lock': 'card',
  'card-deck': 'card',
  'card-tuck-thumb': 'card',
  'card-two-piece': 'card',
  'card-flip-deck': 'card',
  'slim-device-box': 'tech',
  'cable-sleeve-box': 'tech',

  // 翻盖与托盘 (18)
  mailer: 'apparel',
  tray: 'bakery',
  'auto-lock-tray': 'bakery',
  'px-0425': 'bakery',
  'px-0435': 'logistics',
  'px-0476': 'gift',
  'px-0457': 'apparel',
  'px-0446': 'coffee',
  'pizza-flip': 'bakery',
  'display-counter': 'beauty',
  'angled-tray': 'coffee',
  'mailer-front-lock': 'tech',
  'mailer-cherry-lock': 'gift',
  'roll-end-tray': 'bakery',
  'hinged-cake-box': 'bakery',
  'sleeve-tray-combo': 'gift',
  'tiered-display-tray': 'beauty',
  'flat-apparel-box': 'apparel',

  // 圆筒与多棱 (6)
  cyl: 'tea',
  hex: 'gift',
  tri: 'bakery',
  pent: 'beauty',
  oct: 'tea',
  'tall-wine-tube': 'wine',
  'flat-tin-cyl': 'bakery',
  'trapezoid-prism': 'tea',
  'diamond-oct-box': 'gift',

  // 手提与展示 (10)
  'px-0217': 'bakery',
  'px-0801': 'coffee',
  'px-0222': 'gift',
  'px-0825': 'logistics',
  'px-tear-display-tray': 'coffee',
  'gable-mini': 'bakery',
  'pillow-gift': 'gift',
  'pyramid-box': 'gift',
  'paper-tote-bag': 'apparel',
  'takeaway-handle': 'coffee'
};

export function themeForBox(tplId) {
  const key = BOX_THEME_MAP[tplId] || 'tea';
  return THEMES[key] || THEMES.tea;
}

function drawMountainMotif(c, w, h, mask, theme) {
  const ridge = (x, j) =>
    0.64 + 0.043 * j - 0.12 * Math.sin(x * 4.8 + j * 0.48) - 0.06 * Math.cos(x * 9.3 - j * 0.59) - 0.024 * Math.cos(x * 21 + j * 0.39);
  if (!mask) {
    c.fillStyle = theme.stamp;
    c.beginPath();
    c.arc(w * 0.765, h * 0.28, Math.min(h, w) * 0.08, 0, Math.PI * 2);
    c.fill();
  }
  for (let j = 0; j < 4; j++) {
    if (!mask) {
      c.beginPath();
      for (let k = 0; k <= 120; k++) {
        const x = k / 120;
        const y = ridge(x, j);
        k ? c.lineTo(w * x, h * y) : c.moveTo(0, h * y);
      }
      c.lineTo(w, h);
      c.lineTo(0, h);
      c.closePath();
      c.fillStyle = ['#456654', '#385747', '#284d41', '#1e4137'][j];
      c.fill();
    }
    for (let n = 0; n < (mask ? 1 : 5); n++) {
      if (mask && j !== 0 && j !== 2) continue;
      c.beginPath();
      for (let k = 0; k <= 120; k++) {
        const x = k / 120;
        const y = ridge(x, j) + n * 0.011;
        k ? c.lineTo(w * x, h * y) : c.moveTo(0, h * y);
      }
      c.lineWidth = Math.max(0.5, w * (n === 0 ? 0.0022 : 0.001));
      c.strokeStyle = mask ? '#fff' : n === 0 ? theme.accent : '#79907b';
      c.stroke();
    }
  }
}

function drawArchMotif(c, w, h, mask, theme) {
  const cx = w * 0.68, cy = h * 0.52;
  const rx = Math.min(w * 0.22, h * 0.26);
  const ry = h * 0.36;
  if (!mask) {
    c.fillStyle = theme.stamp;
    c.globalAlpha = 0.22;
    c.beginPath();
    c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
  }
  c.strokeStyle = mask ? '#fff' : theme.accent;
  c.lineWidth = Math.max(0.6, Math.min(w, h) * 0.012);
  c.beginPath();
  c.ellipse(cx, cy, rx * 0.78, ry * 0.82, 0, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.moveTo(cx, cy - ry * 0.65);
  c.lineTo(cx, cy + ry * 0.65);
  c.stroke();
  for (let i = -2; i <= 2; i++) {
    if (!i) continue;
    c.beginPath();
    c.ellipse(cx + Math.sign(i) * rx * 0.22, cy + i * ry * 0.2, rx * 0.22, ry * 0.1, Math.sign(i) * 0.5, 0, Math.PI * 2);
    c.stroke();
  }
}

function drawStripeMotif(c, w, h, mask, theme) {
  if (!mask) {
    c.fillStyle = theme.stamp;
    c.globalAlpha = 0.16;
    const step = Math.max(8, w * 0.09);
    for (let sx = 0; sx < w; sx += step * 2) {
      c.fillRect(sx, 0, step, h);
    }
    c.globalAlpha = 1;
    c.fillStyle = theme.outer;
    c.fillRect(w * 0.06, h * 0.14, w * 0.88, h * 0.62);
  }
  c.strokeStyle = mask ? '#fff' : theme.accent;
  c.lineWidth = Math.max(0.7, Math.min(w, h) * 0.014);
  c.strokeRect(w * 0.06, h * 0.14, w * 0.88, h * 0.62);
}

function drawRoastMotif(c, w, h, mask, theme) {
  if (!mask) {
    c.fillStyle = theme.stamp;
    c.fillRect(w * 0.66, 0, w * 0.34, h);
  }
  c.strokeStyle = mask ? '#fff' : theme.accent;
  c.lineWidth = Math.max(0.6, Math.min(w, h) * 0.012);
  const cx = w * 0.83, cy = h * 0.5, r = Math.min(w * 0.12, h * 0.22);
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.moveTo(cx - r * 0.3, cy - r * 0.65);
  c.quadraticCurveTo(cx + r * 0.2, cy, cx - r * 0.2, cy + r * 0.65);
  c.stroke();
}

function drawWaveMotif(c, w, h, mask, theme) {
  c.strokeStyle = mask ? '#fff' : theme.accent;
  for (let i = 0; i < 6; i++) {
    c.lineWidth = Math.max(0.5, Math.min(w, h) * (i === 0 ? 0.014 : 0.008));
    c.beginPath();
    for (let k = 0; k <= 60; k++) {
      const t = k / 60;
      const py = h * (0.56 + 0.045 * i) + Math.sin(t * 7 + i * 0.6) * h * 0.07;
      k ? c.lineTo(w * t, py) : c.moveTo(0, py);
    }
    c.stroke();
  }
}

function drawFrameMotif(c, w, h, mask, theme) {
  c.strokeStyle = mask ? '#fff' : theme.accent;
  const pad = Math.min(w, h) * 0.08;
  c.lineWidth = Math.max(0.8, Math.min(w, h) * 0.015);
  c.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
  c.lineWidth = Math.max(0.5, Math.min(w, h) * 0.007);
  c.strokeRect(pad * 1.45, pad * 1.45, w - pad * 2.9, h - pad * 2.9);
  if (!mask) {
    c.fillStyle = theme.accent;
    c.globalAlpha = 0.2;
    c.beginPath();
    c.arc(w * 0.76, h * 0.5, Math.min(w, h) * 0.19, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
  }
}

function drawCrestMotif(c, w, h, mask, theme) {
  const cx = w * 0.75, cy = h * 0.48, r = Math.min(w, h) * 0.2;
  c.strokeStyle = mask ? '#fff' : theme.accent;
  c.lineWidth = Math.max(0.7, Math.min(w, h) * 0.014);
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.arc(cx, cy, r * 0.76, 0, Math.PI * 2);
  c.stroke();
}

function drawDiamondMotif(c, w, h, mask, theme) {
  const cx = w * 0.74, cy = h * 0.48, rx = w * 0.14, ry = h * 0.26;
  c.strokeStyle = mask ? '#fff' : theme.accent;
  c.lineWidth = Math.max(0.7, Math.min(w, h) * 0.014);
  c.beginPath();
  c.moveTo(cx, cy - ry);
  c.lineTo(cx + rx, cy);
  c.lineTo(cx, cy + ry);
  c.lineTo(cx - rx, cy);
  c.closePath();
  c.stroke();
  if (!mask) {
    c.fillStyle = theme.stamp;
    c.beginPath();
    c.moveTo(cx, cy - ry * 0.55);
    c.lineTo(cx + rx * 0.55, cy);
    c.lineTo(cx, cy + ry * 0.55);
    c.lineTo(cx - rx * 0.55, cy);
    c.closePath();
    c.fill();
  }
}

function drawGridMotif(c, w, h, mask, theme) {
  if (!mask) {
    c.fillStyle = theme.stamp;
    c.globalAlpha = 0.14;
    c.fillRect(0, h * 0.62, w, h * 0.2);
    c.globalAlpha = 1;
  }
  c.strokeStyle = mask ? '#fff' : theme.accent;
  c.lineWidth = Math.max(0.5, Math.min(w, h) * 0.008);
  c.strokeRect(w * 0.06, h * 0.1, w * 0.88, h * 0.8);
}

function drawCargoMotif(c, w, h, mask, theme) {
  if (mask) return;
  c.strokeStyle = theme.accent;
  c.fillStyle = theme.accent;
  c.globalAlpha = 0.78;
  c.lineWidth = Math.max(0.7, Math.min(w, h) * 0.014);
  const bx = w * 0.68, by = h * 0.56, bw = w * 0.24, bh = h * 0.18;
  for (let i = 0; i < 8; i++) {
    c.fillRect(bx + i * (bw / 8), by, (i % 3 === 0 ? 0.6 : 0.35) * (bw / 8), bh);
  }
  c.strokeRect(w * 0.06, h * 0.09, w * 0.88, h * 0.82);
  c.globalAlpha = 1;
}

const MOTIF_FNS = {
  mountain: drawMountainMotif,
  arch: drawArchMotif,
  stripe: drawStripeMotif,
  roast: drawRoastMotif,
  wave: drawWaveMotif,
  frame: drawFrameMotif,
  crest: drawCrestMotif,
  diamond: drawDiamondMotif,
  grid: drawGridMotif,
  cargo: drawCargoMotif
};

export function paintThemedSample(c, w, h, kind, hero, mask, tplId, printGrain) {
  const theme = themeForBox(tplId);

  if (!mask) {
    c.fillStyle = kind === 'inner' ? theme.inner : kind === 'base' ? theme.base : theme.outer;
    c.fillRect(0, 0, w, h);
  }

  if (!hero) {
    if (!mask) {
      printGrain?.(c, w, h);
      if (w > h * 1.9 && kind === 'base') {
        c.fillStyle = theme.accent;
        c.globalAlpha = 0.82;
        c.textAlign = 'center';
        c.font = `${Math.max(4, h * 0.13)}px Georgia,serif`;
        c.fillText(theme.subtitle, w * 0.5, h * 0.76);
        c.textAlign = 'left';
        c.globalAlpha = 1;
      }
    }
    return;
  }

  const drawMotif = MOTIF_FNS[theme.motif] || drawMountainMotif;
  drawMotif(c, w, h, mask, theme);

  const minSide = Math.min(w, h);
  const titleSize = Math.max(6, Math.min(h * 0.20, w * 0.22));
  c.fillStyle = mask ? '#fff' : theme.accent;
  c.font = `600 ${titleSize}px "Songti SC","STSong",Georgia,serif`;
  c.fillText(theme.title, w * 0.075, h * 0.31);

  c.font = `${Math.max(3, minSide * 0.042)}px Georgia,serif`;
  c.fillText(theme.subtitle, w * 0.078, h * 0.39);

  if (!mask) {
    c.fillStyle = theme.accent;
    c.globalAlpha = 0.88;
    c.font = `${Math.max(3.5, minSide * 0.046)}px "Songti SC",sans-serif`;
    c.fillText(theme.footerL, w * 0.075, h * 0.89);
    c.textAlign = 'right';
    c.font = `${Math.max(3, minSide * 0.036)}px Georgia,serif`;
    c.fillText(theme.footerR, w * 0.925, h * 0.89);
    c.textAlign = 'left';
    c.globalAlpha = 1;
    printGrain?.(c, w, h);
  }
}
