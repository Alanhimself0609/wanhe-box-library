import { SplitDialog } from './SplitDialog.jsx';
import { placeReplacement, supportsSplit } from './layerSplit.js';
import { isRectangularFace } from './photoRectify.js';
import { PhotoCrop } from './PhotoCrop.jsx';
import { FaceLayers } from './FaceLayers.jsx';
import { FaceEditor } from './FaceEditor.jsx';
import { Production } from './Production.jsx';
import {
  BASE_PAPER_COLORS,
  downscaleImageDataUrl,
  extractPhotoPalette,
  isOuterColorPanel,
  makeSolidSwatchPng
} from './aiDesign.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  bounds,
  boxes,
  baseTransform,
  sample,
  validSize,
  sizeLabel,
  sizeFields,
  geometry,
  faceName,
  faceUprightAngle,
  initialCamera,
  validate,
  draft,
  readLastSession,
  saveLastSession,
  markSessionClosedCleanly,
  clearLastSession
} from './project.js';
import { loadImage, uploaded } from './atlas.js';
import { Scene } from './Scene.jsx';
import { Library } from './Library.jsx';
import { Profile } from './Profile.jsx';
import { Net, Sizes, LayerControls } from './Inspect.jsx';
import { Export, VideoExport } from './Export.jsx';
import { Sheet } from './Sheet.jsx';
import { Deliver } from './Deliver.jsx';
import { Home } from './Home.jsx';
import { loadStructure } from './pacxio.js';
import { Detail } from './Detail.jsx';

function route() {
  const [path, query] = location.hash.split('?');
  const [, page, id, work] = path.split('/');
  const params = new URLSearchParams(query);
  const startFace = params.get('face');
  const recovered = params.get('recovered') === '1';
  if (page === 'profile') return { page };
  if (page === 'box' && Object.hasOwn(boxes, id)) return { page, id };
  if (page === 'edit' && Object.hasOwn(boxes, id) && (!work || /^[\w-]+$/.test(work))) return { page, id, work, startFace, recovered };
  if (page === 'library') return { page };
  return { page: 'home' };
}

function StructurePage({ id, children }) {
  const [state, setState] = useState('loading');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    loadStructure(id)
      .then(() => active && setState('ready'))
      .catch(() => active && setState('error'));
    return () => { active = false; };
  }, [id, attempt]);
  if (state === 'error') {
    return (
      <main role="alert" className="state-notice">
        盒型加载失败。
        <button type="button" onClick={() => { setState('loading'); retry(attempt + 1); }}>重新加载</button>
      </main>
    );
  }
  return state === 'ready' ? children : <main role="status" className="state-notice">正在载入盒型…</main>;
}

export function Workbench() {
  const [location, setLocation] = useState(route);
  const [lastSession, setLastSession] = useState(readLastSession);
  const prevPageRef = useRef(location.page);

  useEffect(() => {
    const syncSession = () => setLastSession(readLastSession());
    const change = () => {
      const nextLoc = route();
      if (prevPageRef.current === 'edit' && nextLoc.page !== 'edit') {
        markSessionClosedCleanly();
      }
      prevPageRef.current = nextLoc.page;
      setLocation(nextLoc);
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', change);
    addEventListener('heyang-session-change', syncSession);
    addEventListener('storage', syncSession);
    return () => {
      removeEventListener('hashchange', change);
      removeEventListener('heyang-session-change', syncSession);
      removeEventListener('storage', syncSession);
    };
  }, []);

  useEffect(() => {
    let isFreshOpen = false;
    try {
      isFreshOpen = !sessionStorage.getItem('heyang.sessionActive');
      sessionStorage.setItem('heyang.sessionActive', '1');
    } catch {}
    if (!isFreshOpen || route().page !== 'home') return;
    const last = readLastSession();
    if (!last?.wasEditing || !last?.path) return;
    let active = true;
    draft(true, null, 'mockup/' + last.path)
      .then(saved => {
        if (!active) return;
        if (saved) {
          window.location.hash = '#/edit/' + last.path + '?recovered=1';
        } else {
          clearLastSession(last.path);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const { page, id, work, startFace, recovered } = location;
  const resumeHref = lastSession?.path ? '#/edit/' + lastSession.path : '#/edit/lidbase/demo';

  return (
    <>
      <header className="site-header">
        <a className="brand" href="#/">
          <svg className="brand-mark" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <path d="M14 3.5 24 8.75 14 14 4 8.75Z" fill="#B89358" fillOpacity="0.22" />
            <path d="M4 8.75 14 14v10.5L4 19.25Z" fill="#173E36" fillOpacity="0.07" />
            <path d="M24 8.75 14 14v10.5l10-5.25Z" fill="#173E36" fillOpacity="0.16" />
            <path d="M14 3.5 24 8.75v10.5L14 24.5 4 19.25V8.75Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M4 8.75 14 14l10-5.25M14 14v10.5" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
            <path d="M4 11.75 14 17l10-5.25" stroke="#B89358" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="box-library-wordmark"><span className="wordmark-cn">万盒开卷</span><span className="wordmark-badge">3D</span></span>
        </a>
        <nav className="main-nav" aria-label="主导航">
          <a href="#/" aria-current={page === 'home' ? 'page' : undefined}>首页</a>
          <a href="#/library" aria-current={page === 'library' || page === 'box' ? 'page' : undefined}>盒型库</a>
          {page !== 'home' && (
            <a href={page === 'edit' ? window.location.hash : resumeHref} aria-current={page === 'edit' ? 'page' : undefined}>工作台</a>
          )}
          <a href="#/profile" aria-current={page === 'profile' ? 'page' : undefined}>我的作品</a>
          {page === 'home' && <a className="nav-workbench" href={resumeHref}>{lastSession?.path ? '继续编辑' : '进入工作台'}</a>}
        </nav>
      </header>

      {(page === 'edit' || page === 'box') ? (
        <StructurePage key={id} id={id}>
          {page === 'edit' ? (
            <Editor key={[id, work, startFace].join('/')} startFace={startFace} recovered={recovered} id={id} work={work} />
          ) : (
            <Detail id={id} />
          )}
        </StructurePage>
      ) : page === 'profile' ? (
        <Profile />
      ) : page === 'home' ? (
        <Home lastSession={lastSession} />
      ) : (
        <Library />
      )}

      <footer className="site-footer">
        <span>万盒开卷 · 一款可编辑的 3D 盒型库</span>
      </footer>
    </>
  );
}

const fullCorners = () => [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const isBasePanel = panelId => /^(base|drawer|tray|lower_cap)/i.test(panelId || '');

function Editor({ id, work, startFace, recovered }) {
  const box = boxes[id];
  const sessionPath = id + (work ? '/' + work : '');
  const key = 'mockup/' + sessionPath;
  const [missing, setMissing] = useState(false);
  const [p, setP] = useState(null);
  const [face, pick] = useState(null);
  const [pose, setPose] = useState('闭合');
  const [view, cam] = useState(initialCamera);
  const [message, say] = useState('');
  const [net, showNet] = useState(true);
  const [edge, setEdge] = useState(null);
  const [selected, select] = useState('');
  const [uploading, setUploading] = useState(false);
  const file = useRef();
  const target = useRef();
  const capture = useRef();
  const history = useRef([]);
  const future = useRef([]);
  const live = useRef(false);
  const blocked = useRef(false);
  const [editingFace, setEditingFace] = useState(false);
  const [ready, setReady] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [darkStage, setDarkStage] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [compare, setCompare] = useState(false);
  const [recoveredNotice, setRecoveredNotice] = useState('');
  const [palette, setPalette] = useState([]);
  const [fillPrimary, setFillPrimary] = useState('#1D3B32');
  const [fillSecondary, setFillSecondary] = useState('#162C25');
  const [splitTone, setSplitTone] = useState(true);
  const [customHex, setCustomHex] = useState('#1D3B32');
  const latestSaveRef = useRef(null);
  const previewStampRef = useRef(0);

  useEffect(() => {
    live.current = true;
    let cancelled = false;
    async function load() {
      let q = { ...sample(), tpl: id, title: box.name, size: work === 'preset-2' && box.specs ? box.specs[1] : box.size, sample: work === 'demo' };
      try {
        let saved = await draft(true, null, key);
        if (!saved && !work) {
          const old = await draft(true);
          if (old?.tpl === id && (old.layers?.length || old.assets?.length)) saved = old;
        }
        if (saved) q = validate(saved);
        else if (work && work !== 'demo' && !(box.specs && work === 'preset-2')) {
          if (!cancelled) setMissing(true);
          return;
        }
      } catch {
        if (!cancelled) {
          blocked.current = true;
          say('草稿读取失败，已打开空白盒型；原草稿保留，不会被覆盖。');
        }
      }
      if (!cancelled) {
        setP(q);
        cam(q.camera);
        if (recovered) {
          const last = readLastSession();
          const validLastFace = last?.path === sessionPath && last.face && geometry(q).panels.some(panel => panel.panelId === last.face);
          if (last?.path === sessionPath) {
            if (validLastFace) {
              pick(last.face);
              setEditingFace(Boolean(last.editingFace));
              showNet(Boolean(last.net));
            } else {
              showNet(last.net !== false);
            }
          }
          window.history.replaceState(null, '', '#/edit/' + sessionPath);
          setRecoveredNotice(`已自动恢复上次关闭前的文件「${work ? q.title : box.name}」`);
        } else if (startFace && geometry(q).panels.some(panel => panel.panelId === startFace)) {
          pick(startFace);
          setEditingFace(true);
          showNet(false);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
      live.current = false;
    };
  }, [id, key, box, work, startFace, recovered, sessionPath]);

  const hasMeaningfulWork = Boolean(
    p && (!p.sample || p.layers.some(l => !l.pending) || p.updatedAt || p.size?.some((v, idx) => v !== box.size[idx]))
  );
  latestSaveRef.current =
    p && !blocked.current
      ? {
          project: { ...p, camera: view },
          key,
          meta: hasMeaningfulWork
            ? { path: sessionPath, tpl: p.tpl, title: p.title, size: p.size, face, editingFace, net, updatedAt: p.updatedAt || Date.now() }
            : null
        }
      : null;

  useEffect(() => {
    if (!p || blocked.current) return;
    const snap = latestSaveRef.current;
    const timer = setTimeout(() => {
      if (!live.current || !snap) return;
      draft(false, snap.project, snap.key).catch(() => {
        if (live.current) say('本机保存失败，请在离开前导出工程或图片。');
      });
      if (snap.meta) saveLastSession({ ...snap.meta, wasEditing: true });
    }, 150);
    return () => clearTimeout(timer);
  }, [p, view, key, face, editingFace, net]);

  useEffect(() => {
    const flushNow = () => {
      const snap = latestSaveRef.current;
      if (!live.current || !snap) return;
      draft(false, snap.project, snap.key).catch(() => {});
      if (snap.meta) saveLastSession({ ...snap.meta, wasEditing: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!ready || !capture.current || !p || blocked.current || !hasMeaningfulWork || !p.updatedAt) return;
    if (previewStampRef.current === p.updatedAt) return;
    const stamp = p.updatedAt;
    const timer = setTimeout(() => {
      if (!live.current || !capture.current || !latestSaveRef.current) return;
      try {
        const preview = capture.current(480, 320).toDataURL('image/jpeg', 0.84);
        if (!preview) return;
        previewStampRef.current = stamp;
        draft(false, { ...latestSaveRef.current.project, workPreview: preview }, latestSaveRef.current.key).catch(() => {});
      } catch {}
    }, 450);
    return () => clearTimeout(timer);
  }, [ready, p?.updatedAt, key, hasMeaningfulWork]);

  const g = useMemo(() => p && geometry(p), [id, p?.size, p?.dieLines]);

  function buildAutoColorPatch(baseProject, geom, hexA, hexB = hexA, useSplitTone = splitTone) {
    const hasUserArt = panelId =>
      baseProject.layers.some(l => !l.pending && !l.reference && !l.hidden && !l.aiAutoColor && l.kind !== 'mask' && l.face === panelId);
    const targets = geom.panels.filter(panel => isOuterColorPanel(panel.panelId, null) && !hasUserArt(panel.panelId));
    if (!targets.length) return null;
    const lidSwatch = { id: crypto.randomUUID(), name: '主色填充 ' + hexA, src: makeSolidSwatchPng(hexA) };
    const useSec = useSplitTone ? hexB : hexA;
    const baseSwatch = { id: crypto.randomUUID(), name: '副色填充 ' + useSec, src: makeSolidSwatchPng(useSec) };
    const targetIds = new Set(targets.map(t => t.panelId));
    const kept = baseProject.layers.filter(l => !(l.aiAutoColor && targetIds.has(l.face)));
    const added = targets.map(panel => ({
      ...baseTransform,
      id: crypto.randomUUID(),
      asset: isBasePanel(panel.panelId) ? baseSwatch.id : lidSwatch.id,
      kind: 'face',
      face: panel.panelId,
      fit: 'cover',
      angle: 0,
      aiAutoColor: true
    }));
    const usedIds = new Set([...kept.map(l => l.asset), ...added.map(l => l.asset), ...kept.map(l => l.sourceAsset).filter(Boolean)]);
    const nextAssets = [...baseProject.assets.filter(a => usedIds.has(a.id)), lidSwatch, baseSwatch];
    return {
      assets: nextAssets,
      layers: [...added, ...kept],
      count: added.length,
      useSec
    };
  }

  async function applyAutoColorsFromPhoto(photoSrc, { silent = false } = {}) {
    if (!photoSrc) return;
    const cols = await extractPhotoPalette(photoSrc);
    if (!live.current || !cols?.length) return;
    const primary = cols[0].hex;
    const secondary = cols[1]?.hex || primary;
    setPalette(cols);
    setFillPrimary(primary);
    setFillSecondary(secondary);
    setCustomHex(primary);
    setP(curr => {
      if (!curr) return curr;
      const patch = buildAutoColorPatch(curr, geometry(curr), primary, secondary, splitTone);
      if (!patch) return curr;
      return { ...curr, sample: false, assets: patch.assets, layers: patch.layers, updatedAt: Date.now() };
    });
    if (!silent) {
      say('已按照片自动填充推荐底色（可随时在右侧换色），点击任意盒面上传单面图精修。');
    }
  }

  if (missing) {
    return (
      <main className="state-notice">
        <p>当前浏览器中找不到这件作品。</p>
        <a href="#/profile">返回我的作品</a>
      </main>
    );
  }
  if (!p) return <main className="state-notice">正在打开盒型…</main>;

  const faceScope = Boolean(face) && (editingFace || net);
  const layers = p.layers.filter(l => !l.pending && !l.reference && (faceScope ? l.face === face : net && l.kind === 'sheet') && l.kind !== 'mask');
  const layer = layers.find(l => l.id === selected) || layers.at(-1);
  const asset = p.assets.find(item => item.id === layer?.asset);
  const reference = p.layers.find(item => item.reference && item.id === layer?.splitRef);
  const canSplit = editingFace && layer?.kind === 'face' && !layer.hidden && supportsSplit(asset);
  const sourceAsset = layer?.sourceAsset && p.assets.find(item => item.id === layer.sourceAsset);

  const userArtCounts = new Map();
  const autoColorFaces = new Set();
  for (const item of p.layers) {
    if (item.pending || item.reference || item.hidden || item.kind === 'mask' || !item.face) continue;
    if (item.aiAutoColor) {
      autoColorFaces.add(item.face);
    } else {
      userArtCounts.set(item.face, (userArtCounts.get(item.face) || 0) + 1);
    }
  }
  const paintedPanelCount = g.panels.filter(panel => userArtCounts.has(panel.panelId)).length;
  const coloredPanelCount = g.panels.filter(panel => autoColorFaces.has(panel.panelId) && !userArtCounts.has(panel.panelId)).length;

  function edit(next) {
    history.current = [...history.current.slice(-15), p];
    future.current = [];
    setP({ ...next, updatedAt: Date.now() });
  }

  function undo() {
    if (!history.current.length) return;
    future.current = [...future.current.slice(-15), p];
    setReady(false);
    setP(history.current.pop());
    select('');
    say('已撤销');
  }

  function redo() {
    if (!future.current.length) return;
    history.current = [...history.current.slice(-15), p];
    setReady(false);
    setP(future.current.pop());
    select('');
    say('已重做');
  }

  function addText() {
    const item = { ...baseTransform, id: crypto.randomUUID(), face, kind: 'text', text: '包装品名', fontSize: 6, color: '#173E36' };
    edit({ ...p, layers: [...p.layers, item] });
    select(item.id);
  }

  function choose(kind, layerOverride) {
    target.current = { kind, face, layer: layerOverride || layer };
    file.current.accept = ['photo', 'replace'].includes(kind) ? 'image/jpeg,image/png,image/webp' : 'image/jpeg,image/png,image/webp,.psd,.svg';
    file.current.multiple = kind === 'face';
    file.current.value = '';
    file.current.click();
  }

  function dropFiles(files) {
    target.current = { kind: 'face', face, layer };
    receive({ target: { files } });
  }

  function duplicateLayer(itemId) {    const source = p.layers.find(item => item.id === itemId);
    if (!source) return;
    const copy = { ...source, id: crypto.randomUUID(), name: (source.name || source.text || p.assets.find(a => a.id === source.asset)?.name || '图层') + ' 副本' };
    edit({ ...p, layers: [...p.layers, copy] });
    select(copy.id);
    say('已复制图层，可单独移动或指定工艺。');
  }

  function removeLayer(itemId) {
    edit({ ...p, layers: p.layers.filter(item => item.id !== itemId) });
  }

  async function receive(e) {
    const files = [...(e.target.files || [])];
    if (!files.length) return;
    const dest = target.current;
    setUploading(true);
    try {
      if (dest.kind === 'face' && files.length > 1) {
        const addedAssets = [];
        const addedLayers = [];
        for (const f of files) {
          const a = await uploaded(f);
          if (f.type === 'image/webp' || /\.webp$/i.test(f.name) || /^data:image\/webp/i.test(a.src)) {
            a.src = await downscaleImageDataUrl(a.src, 1800, 0.92);
          }
          if (!live.current) return;
          addedAssets.push(a);
          addedLayers.push({ ...baseTransform, id: crypto.randomUUID(), asset: a.id, kind: 'face', face: dest.face });
        }
        const nextLayers = p.layers.filter(item => !(item.aiAutoColor && item.face === dest.face));
        edit({ ...p, sample: false, assets: [...p.assets, ...addedAssets], layers: [...nextLayers, ...addedLayers] });
        select(addedLayers[addedLayers.length - 1].id);
        pick(dest.face);
        setEditingFace(true);
        showNet(false);
        say('已叠加 ' + addedLayers.length + ' 个独立图层到' + faceName(dest.face) + '，透明底自动保留。');
        return;
      }
      const f = files[0];
      const isWebp = f.type === 'image/webp' || /\.webp$/i.test(f.name);
      if (['photo', 'replace'].includes(dest.kind) && !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) && !isWebp) {
        throw Error('请选择 JPG、PNG 或 WebP 格式的照片。');
      }
      const a = await uploaded(f);
      if (isWebp || /^data:image\/webp/i.test(a.src)) {
        a.src = await downscaleImageDataUrl(a.src, 1800, 0.92);
      }
      if (!live.current) return;
      if (dest.kind === 'replace') {
        if (dest.layer.splitFrame && dest.layer.splitRegion) {
          const image = await loadImage(a.src);
          if (!live.current) return;
          a.src = placeReplacement(image, dest.layer.splitFrame, dest.layer.splitRegion);
        }
        edit({ ...p, assets: [...p.assets, a], layers: p.layers.map(item => (item.id === dest.layer.id ? { ...item, asset: a.id } : item)) });
        say('已替换选中图层。');
        return;
      }
      if (dest.kind === 'photo') {
        setPhoto({ ...a, face: dest.face });
        return;
      }
      const hadAutoColor = p.layers.some(l => l.aiAutoColor);
      const l = { ...baseTransform, id: crypto.randomUUID(), asset: a.id, kind: dest.kind, face: dest.kind === 'sheet' ? null : dest.face };
      const nextLayers = dest.kind === 'face' && dest.face ? p.layers.filter(item => !(item.aiAutoColor && item.face === dest.face)) : p.layers;
      edit({ ...p, sample: false, assets: [...p.assets, a], layers: [...nextLayers, l] });
      select(l.id);
      pick(dest.face);
      if (l.kind === 'sheet') {
        setEditingFace(false);
        showNet(true);
      } else if (l.kind === 'face') {
        setEditingFace(true);
        showNet(false);
        if (!hadAutoColor && !/^data:image\/svg\+xml/i.test(a.src)) {
          applyAutoColorsFromPhoto(a.src, { silent: true });
        }
      }
      say(l.kind === 'sheet' ? '已按当前盒型映射展开图，可调整位置和比例。' : '已贴到' + faceName(dest.face) + '，可继续叠加贴图或手动拆分图层。');
    } catch (err) {
      if (live.current) say(err.message);
    } finally {
      if (live.current) setUploading(false);
    }
  }

  function reopenCrop() {
    if (!layer || !sourceAsset) return;
    setPhoto({
      id: crypto.randomUUID(),
      name: sourceAsset.name.replace(/ · 原图$/, ''),
      src: sourceAsset.src,
      face: layer.face,
      sourceId: sourceAsset.id,
      initialCorners: layer.corners,
      targetLayerId: layer.id
    });
  }

  function applyPhoto(src, corners) {
    const outAsset = { id: crypto.randomUUID(), name: photo.name, src };
    const hadAutoColor = p.layers.some(l => l.aiAutoColor);
    if (photo.targetLayerId) {
      edit({
        ...p,
        sample: false,
        assets: [...p.assets, outAsset],
        layers: p.layers
          .filter(item => !(item.aiAutoColor && item.face === photo.face))
          .map(item =>
            item.id === photo.targetLayerId
              ? { ...item, asset: outAsset.id, corners, angle: faceUprightAngle(id, photo.face) }
              : item
          )
      });
      pick(photo.face);
      select(photo.targetLayerId);
      setEditingFace(true);
      showNet(false);
      setPhoto(null);
      say('已重新校准并更新「' + faceName(photo.face) + '」。');
      return;
    }
    const sourceId = photo.sourceId || photo.id;
    const rawAsset = { id: sourceId, name: photo.name + ' · 原图', src: photo.src };
    const newLayer = {
      ...baseTransform,
      id: crypto.randomUUID(),
      asset: outAsset.id,
      sourceAsset: sourceId,
      corners,
      kind: 'face',
      face: photo.face,
      fit: 'cover',
      angle: faceUprightAngle(id, photo.face)
    };
    const cleaned = p.layers.filter(item => !(item.aiAutoColor && item.face === photo.face));
    edit({ ...p, sample: false, assets: [...p.assets, rawAsset, outAsset], layers: [...cleaned, newLayer] });
    pick(photo.face);
    select(newLayer.id);
    setEditingFace(true);
    showNet(false);
    setPhoto(null);
    if (!hadAutoColor) {
      applyAutoColorsFromPhoto(src, { silent: true });
    } else if (!palette.length) {
      extractPhotoPalette(src).then(cols => {
        if (!live.current || !cols?.length) return;
        setPalette(cols);
        setFillPrimary(cols[0].hex);
        setFillSecondary(cols[1]?.hex || cols[0].hex);
        setCustomHex(cols[0].hex);
      });
    }
    say('已校准并贴到「' + faceName(photo.face) + '」，可继续叠加贴图或手动拆分图层精修。');
  }

  function moveLayerToFace(targetLayer, nextFaceId) {
    if (!targetLayer || !nextFaceId || targetLayer.face === nextFaceId) return;
    const oldFace = targetLayer.face;
    const nextAngle = targetLayer.kind === 'face' ? faceUprightAngle(id, nextFaceId) : targetLayer.angle;
    const extraAssets = [];
    let nextLayers = p.layers
      .filter(item => !(item.aiAutoColor && item.face === nextFaceId))
      .map(item => (item.id === targetLayer.id ? { ...item, face: nextFaceId, angle: nextAngle } : item));
    if (oldFace) {
      const oldHasArt = nextLayers.some(l => !l.pending && !l.reference && !l.hidden && !l.aiAutoColor && l.kind !== 'mask' && l.face === oldFace);
      if (!oldHasArt && isOuterColorPanel(oldFace, nextFaceId)) {
        const hex = isBasePanel(oldFace) && splitTone ? fillSecondary : fillPrimary;
        const patchAsset = { id: crypto.randomUUID(), name: '纯色填充 ' + hex, src: makeSolidSwatchPng(hex) };
        extraAssets.push(patchAsset);
        nextLayers = [
          { ...baseTransform, id: crypto.randomUUID(), asset: patchAsset.id, kind: 'face', face: oldFace, fit: 'cover', angle: 0, aiAutoColor: true },
          ...nextLayers
        ];
      }
    }
    edit({ ...p, sample: false, assets: [...p.assets, ...extraAssets], layers: nextLayers });
    pick(nextFaceId);
    select(targetLayer.id);
    setCompare(false);
    say('已将图层调整到「' + faceName(nextFaceId) + '」');
  }

  function applySolidColorFill(hexA, hexB = hexA, singleFaceOnly = false, useSplit = splitTone) {
    if (singleFaceOnly && face) {
      const swatchAsset = { id: crypto.randomUUID(), name: '单面底色 ' + hexA, src: makeSolidSwatchPng(hexA) };
      const kept = p.layers.filter(l => !(l.aiAutoColor && l.face === face));
      const newLayer = {
        ...baseTransform,
        id: crypto.randomUUID(),
        asset: swatchAsset.id,
        kind: 'face',
        face,
        fit: 'cover',
        angle: 0,
        aiAutoColor: true
      };
      edit({ ...p, sample: false, assets: [...p.assets, swatchAsset], layers: [newLayer, ...kept] });
      say('已将「' + faceName(face) + '」底色填充为 ' + hexA);
      return;
    }

    const patch = buildAutoColorPatch(p, g, hexA, hexB, useSplit);
    if (!patch) {
      say('当前所有盒面均已贴有照片或图稿，如需改色可切到单面填底色。');
      return;
    }
    edit({ ...p, sample: false, assets: patch.assets, layers: patch.layers });
    say(useSplit && hexA !== patch.useSec
      ? `已按主色 ${hexA} / 副色 ${patch.useSec} 更新 ${patch.count} 个未贴图面。`
      : `已将 ${patch.count} 个未贴图面更新为 ${hexA}。`);
  }

  function applySplit(result, name) {
    const original = reference || { ...layer, id: crypto.randomUUID(), hidden: true, reference: true };
    const background = { id: crypto.randomUUID(), name: '剩余图案', src: result.background };
    const foreground = { id: crypto.randomUUID(), name, src: result.foreground };
    const shared = { ...layer, splitRef: original.id };
    delete shared.sourceAsset;
    delete shared.corners;
    const rest = { ...shared, asset: background.id, name: background.name };
    const extracted = { ...shared, id: crypto.randomUUID(), asset: foreground.id, name, splitRegion: result.region, splitFrame: result.frame };
    edit({
      ...p,
      assets: [...p.assets, background, foreground],
      layers: p.layers.flatMap(item => (item === layer ? [...(reference ? [] : [original]), rest, extracted] : [item]))
    });
    select(extracted.id);
    setSplitting(false);
    setCompare(false);
    say('已拆成两个图层，可点「对照原稿」检查。');
  }

  function selectFace(faceId) {
    pick(faceId);
    select('');
    setCompare(false);
    setEdge(null);
    showNet(true);
    setEditingFace(false);
  }

  function openFace(faceId) {
    if (!g.panels.some(item => item.panelId === faceId)) return;
    pick(faceId);
    select('');
    setCompare(false);
    setEditingFace(true);
    showNet(false);
  }

  function moveObject(itemId, shift) {
    edit({ ...p, layers: p.layers.map(item => (item.id === itemId ? { ...item, ...shift } : item)) });
  }

  function modify(patch) {
    edit({ ...p, layers: p.layers.map(l => (l === layer ? { ...l, ...patch } : l)) });
  }

  function updateScheme(patch) {
    const nextSchemes = [p.schemes[0], { ...p.schemes[1], ...patch }];
    edit({ ...p, schemes: nextSchemes });
  }

  function updateLayer(itemId, patch) {
    const schemePatch = patch.finish === 'Foil' ? { foil: true } : patch.finish === 'UV' ? { matte: true } : null;
    const nextScheme = schemePatch && !p.schemes[1][Object.keys(schemePatch)[0]]
      ? [p.schemes[0], { ...p.schemes[1], ...schemePatch }]
      : p.schemes;
    edit({
      ...p,
      layers: p.layers.map(item => item.id === itemId ? { ...item, ...patch } : item),
      schemes: nextScheme
    });
    if (patch.finish === 'Foil') say('已开启该层烫金，切到 3D 看样即可转动查看反光效果');
    if (patch.finish === 'UV') say('已开启该层局部UV，切到 3D 看样即可转动查看反光效果');
  }

  function reorder(direction) {
    const next = [...p.layers];
    const from = next.indexOf(layer);
    const to = next.indexOf(layers[layers.indexOf(layer) + direction]);
    if (to < 0) return;
    [next[from], next[to]] = [next[to], next[from]];
    edit({ ...p, layers: next });
  }

  async function importWork(project) {
    if (project.tpl === id) {
      edit({ ...project });
      setTitle(project.title);
      cam(project.camera);
      select('');
      setCompare(false);
      say('已导入工程，图层与素材已就位。');
      return;
    }
    try {
      await draft(false, project, 'mockup/' + project.tpl + '/imported');
      location.hash = '/edit/' + project.tpl + '/imported';
    } catch {
      say('导入成功但无法写入本机草稿，请重试。');
    }
  }

  async function saveWork(event) {
    event.preventDefault();
    const name = title.trim();
    if (!name || savingCopy) return;
    setSavingCopy(true);
    try {
      const copy = crypto.randomUUID();
      const image = ready && capture.current ? capture.current(480, 320).toDataURL('image/jpeg', 0.84) : undefined;
      await draft(false, { ...p, title: name, camera: view, workPreview: image, updatedAt: Date.now() }, 'mockup/' + id + '/' + copy);
      if (live.current) window.location.hash = '/profile';
    } catch {
      if (live.current) say('无法保存作品，请重试。');
    } finally {
      if (live.current) setSavingCopy(false);
    }
  }

  const activePanel = g.panels.find(panel => panel.panelId === face);
  const photoPanel = photo && g.panels.find(panel => panel.panelId === photo.face);
  const photoSize = photoPanel && bounds(photoPanel.pts);
  const photoAngle = photo ? faceUprightAngle(id, photo.face) : 0;
  const photoQuarter = Math.abs(Math.round(photoAngle / 90)) % 2;
  const scheme = p.schemes[1];

  return (
    <main className="workbench-main">
      {splitting && canSplit && <SplitDialog asset={asset} close={() => setSplitting(false)} apply={applySplit} />}
      {photoSize && (
        <PhotoCrop
          src={photo.src}
          face={faceName(photo.face)}
          ratio={photoQuarter ? photoSize[3] / photoSize[2] : photoSize[2] / photoSize[3]}
          initialCorners={photo.initialCorners}
          close={() => setPhoto(null)}
          apply={applyPhoto}
        />
      )}

      <div className="titleline workbench-title">
        <div>
          <h1>{work ? p.title : box.name}</h1>
          <p className="muted mono">
            {sizeLabel(id, p.size)} mm{!p.sample ? ` · 已贴 ${paintedPanelCount}/${g.panels.length} 面${coloredPanelCount ? ` · 底色 ${coloredPanelCount} 面` : ''}` : ' · 青岚示例'}
          </p>
        </div>
      </div>

      <input type="file" ref={file} accept="image/jpeg,image/png,image/webp,.psd,.svg" hidden onChange={receive} />

      {recoveredNotice && (
        <div className="recovery-banner" role="status">
          <span>{recoveredNotice}</span>
          <div className="recovery-actions">
            <button
              type="button"
              onClick={() => {
                markSessionClosedCleanly();
                window.location.hash = '#/';
              }}
            >
              返回首页
            </button>
            <button type="button" onClick={() => setRecoveredNotice('')}>知道了</button>
          </div>
        </div>
      )}

      <div className="workgrid has-rail">
        <nav className="face-rail" aria-label="盒面列表">
          <h2>盒面 · <span className="mono">{g.panels.length}</span></h2>
          <button type="button" aria-pressed={net && !face} onClick={() => selectFace(null)}>
            <span>整张刀版</span>
            <small className="mono">整图</small>
          </button>
          {g.panels.map(panel => {
            const dim = bounds(panel.pts);
            const count = userArtCounts.get(panel.panelId) || 0;
            const hasAutoColor = !count && autoColorFaces.has(panel.panelId);
            return (
              <button
                type="button"
                key={panel.panelId}
                aria-pressed={faceScope && face === panel.panelId}
                onClick={() => (editingFace ? openFace(panel.panelId) : selectFace(panel.panelId))}
              >
                <span className="face-rail-label">
                  <i className={'face-dot' + (count ? ' has-art' : '')} aria-hidden="true" />
                  <span>{faceName(panel.panelId)}</span>
                </span>
                <small className="mono">{count ? `${count}层` : hasAutoColor ? '底色' : `${Math.round(dim[2])}×${Math.round(dim[3])}`}</small>
              </button>
            );
          })}
        </nav>

        <section className="workarea">
          <div className="tabs" aria-label="画布视图">
            <button type="button" aria-pressed={net} onClick={() => { showNet(true); setEditingFace(false); }}>2D 刀版</button>
            <button type="button" aria-pressed={editingFace} disabled={!face} onClick={() => openFace(face)}>单面编辑</button>
            <button type="button" aria-pressed={!net && !editingFace} onClick={() => { showNet(false); setEditingFace(false); }}>3D 看样</button>
          </div>

          {!editingFace && (
            <label className="face-selector">
              定位盒面
              <select value={face || ''} onChange={e => (editingFace && e.target.value ? openFace(e.target.value) : selectFace(e.target.value || null))}>
                <option value="">整张刀版</option>
                {g.panels.map(panel => (
                  <option key={panel.panelId} value={panel.panelId}>{faceName(panel.panelId)}</option>
                ))}
              </select>
            </label>
          )}

          {editingFace && (
            <FaceEditor
              key={face}
              p={p}
              g={g}
              face={face}
              uprightAngle={faceUprightAngle(id, face)}
              selected={layer?.id}
              select={itemId => { select(itemId); setCompare(false); }}
              reference={compare ? reference : null}
              move={moveObject}
              openFace={openFace}
              close={() => { setEditingFace(false); showNet(true); }}
              upload={() => choose('face')}
              uploadPhoto={() => choose('photo')}
              addText={addText}
              dropFiles={dropFiles}
              uploading={uploading}
            />
          )}

          {net && (
            <div className="full-net">
              <Net p={p} scheme={scheme} face={face} onFace={selectFace} onOpenFace={openFace} edge={edge} onEdge={setEdge} />
            </div>
          )}

          <div
            style={editingFace || net ? { position: 'absolute', inset: '0 auto auto 0', width: '100%', visibility: 'hidden', pointerEvents: 'none' } : undefined}
            aria-hidden={editingFace || net || undefined}
            inert={editingFace || net ? '' : undefined}
            className="viewport"
          >
            <div className="model-slot">
              <Scene
                p={p}
                scheme={scheme}
                view={view}
                onView={cam}
                pose={pose}
                onPick={openFace}
                highlight={face}
                onReady={setReady}
                report={fn => { capture.current = fn; }}
                bg={darkStage ? '#182420' : '#E3E9E5'}
              />
            </div>
            <div className="float-tools">
              {(box.openOnly ? ['闭合'] : ['闭合', '开盒']).map(n => (
                <button type="button" key={n} aria-pressed={pose === n} onClick={() => setPose(n)}>{box.openOnly ? '成型' : n}</button>
              ))}
              <button type="button" onClick={() => showNet(true)}>展开图</button>
              <button type="button" aria-pressed={darkStage} onClick={() => setDarkStage(d => !d)}>{darkStage ? '深底' : '浅底'}</button>
              <button type="button" aria-label="复位视角" onClick={() => cam(initialCamera)}>↺</button>
            </div>
          </div>

          <div className="stage-foot">
            <span>
              {net
                ? face
                  ? faceName(face) + ' · 已选中'
                  : '未传图的面已自动配推荐底色（右侧可随时换色）· 点击任意盒面上传单面照精修'
                : editingFace
                  ? '单面编辑中 · 改动实时同步 3D'
                  : '拖动旋转 · 点击盒面进入编辑'}
            </span>
          </div>
        </section>

        <aside className="workbench-aside">
          <div className="aside-head">
            <h2>{faceScope ? '图层' : net ? '整图设置' : '看样设置'}</h2>
            <div className="aside-history">
              <button type="button" className="link" disabled={!history.current.length || uploading} onClick={undo}>撤销</button>
              <button type="button" className="link" disabled={!future.current.length || uploading} onClick={redo}>重做</button>
            </div>
          </div>

          <div className="aside-scroll">
          {(net || editingFace) && (
            <fieldset className="panel-body editor-controls" disabled={uploading}>
              {net && !faceScope && (
                <>
                  <small>点左侧或刀版图上的任意盒面进入「单面编辑」，上传该面照片并拉四角校准；未贴图的盒面可在下方「空白面纯色填充」随时换色。</small>
                  <button type="button" onClick={() => choose('sheet')}>上传整张展开稿（可选）</button>
                </>
              )}

              {faceScope && (
                <>
                  {net && (
                    <>
                      <button type="button" className="primary" onClick={() => openFace(face)}>
                        进入单面编辑
                      </button>
                      <div className="aside-action-pair">
                        <button
                          type="button"
                          onClick={() => choose(isRectangularFace(activePanel?.pts) ? 'photo' : 'face')}
                        >
                          {isRectangularFace(activePanel?.pts) ? '上传单面照校准' : '上传该面图片'}
                        </button>
                        <button type="button" onClick={addText}>添加文字</button>
                      </div>
                    </>
                  )}
                  <FaceLayers face={face} layers={layers} assets={p.assets} active={layer} select={itemId => { select(itemId); setCompare(false); }} update={(itemId, patch) => { moveObject(itemId, patch); if (patch.finish === 'Foil') { if (!scheme.foil) updateScheme({ foil: true }); say('已开启该层烫金，切到 3D 看样即可转动查看反光效果'); } if (patch.finish === 'UV') { if (!scheme.matte) updateScheme({ matte: true }); say('已开启该层局部UV，切到 3D 看样即可转动查看反光效果'); } }} reorder={reorder} duplicate={duplicateLayer} replace={itemId => choose('replace', p.layers.find(l => l.id === itemId))} remove={removeLayer} />
                </>
              )}

              {editingFace && layer?.kind === 'face' && ((sourceAsset && layer.corners) || canSplit || reference) && (
                <div className="face-layer-actions" aria-label="图层还原操作">
                  {sourceAsset && layer.corners && <button type="button" onClick={reopenCrop}>重新框选四角</button>}
                  {canSplit && <button type="button" onClick={() => setSplitting(true)}>手动拆分图层</button>}
                  {reference && <button type="button" aria-pressed={compare} onClick={() => setCompare(!compare)}>{compare ? '返回图层' : '对照原稿'}</button>}
                </div>
              )}

              {net && !faceScope && layers.length > 1 && (
                <label>
                  编辑对象
                  <select value={layer.id} onChange={e => select(e.target.value)}>
                    {layers.map(l => (
                      <option key={l.id} value={l.id}>{l.kind === 'text' ? l.text || '文字' : p.assets.find(a => a.id === l.asset)?.name}</option>
                    ))}
                  </select>
                </label>
              )}

              {layer?.kind === 'text' && (
                <>
                  <label>文字内容<input value={layer.text} maxLength={240} onChange={e => modify({ text: e.target.value })} /></label>
                  <label>字号（mm）<input type="number" min="1" max="100" value={layer.fontSize} onChange={e => { const size = e.target.valueAsNumber; if (size >= 1 && size <= 100) modify({ fontSize: size }); }} /></label>
                  <label>文字颜色<input type="color" value={layer.color} onChange={e => modify({ color: e.target.value })} /></label>
                  <button type="button" onClick={() => modify({ x: 0 })}>水平居中</button>
                </>
              )}

              <LayerControls layer={layer} onChange={modify} />

              {!faceScope && layer && (
                <button type="button" onClick={() => edit({ ...p, layers: p.layers.filter(l => l !== layer) })}>
                  {layer.kind === 'text' ? '移除文字' : '移除当前图片'}
                </button>
              )}

              {net && !faceScope && (
                <details>
                  <summary>调整盒型尺寸</summary>
                  <Sizes
                    p={p}
                    onChange={size => {
                      if (p.dieLines) return '调整尺寸前请恢复模板刀线。';
                      if (!validSize(id, size)) return sizeFields(id).map(([i, label]) => label + ' ' + box.limits[i].join('–') + ' mm').join('，');
                      edit({ ...p, size });
                      if (p.layers.some(item => !item.pending && !item.reference)) {
                        say('尺寸已更新，请检查各面裁切与接缝。');
                      }
                      return '';
                    }}
                  />
                </details>
              )}
            </fieldset>
          )}

          {!net && !editingFace && (
            <div className="panel-body editor-controls preview-controls">
              <label>
                纸张材质
                <select value={scheme.paper} onChange={e => updateScheme({ paper: e.target.value })}>
                  <option value="white">细纹白卡</option>
                  <option value="kraft">本色牛皮纸</option>
                </select>
              </label>
              <label className="check">
                <input type="checkbox" checked={scheme.matte} onChange={e => updateScheme({ matte: e.target.checked })} />
                <span>哑膜质感</span>
              </label>
              <label className="check">
                <input type="checkbox" checked={scheme.foil} onChange={e => updateScheme({ foil: e.target.checked })} />
                <span>局部烫金</span>
              </label>
              <button type="button" onClick={() => cam(initialCamera)}>复位 3D 视角</button>
              <small>单个图层的烫金或局部 UV 工艺可在进入对应盒面后单独指定。</small>
            </div>
          )}

          <div hidden={!net || faceScope}><Production p={p} edit={edit} layer={net ? layer : null} modify={modify} /></div>

          <details className="palette-panel" open={!editingFace ? true : undefined}>
            <summary>空白面纯色填充</summary>
            <div className="palette-panel-body" aria-label="空白面纯色填充">
              <p className="palette-sub">点色块仅填充未贴照片的面，不覆盖已贴图稿。</p>
              {palette.length > 0 && (
                <>
                  <div className="swatch-row">
                    {palette.map(item => (
                      <button
                        key={item.label}
                        type="button"
                        className="swatch-chip"
                        aria-pressed={fillPrimary === item.hex}
                        onClick={() => {
                          setFillPrimary(item.hex);
                          setCustomHex(item.hex);
                          applySolidColorFill(item.hex, fillSecondary, false, splitTone);
                        }}
                      >
                        <i className="swatch-dot" style={{ background: item.hex }} aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="palette-custom-row">
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={splitTone}
                        onChange={e => {
                          const next = e.target.checked;
                          setSplitTone(next);
                          applySolidColorFill(fillPrimary, fillSecondary, false, next);
                        }}
                      />
                      <span>盖/底分色</span>
                    </label>
                    <button type="button" onClick={() => applySolidColorFill(fillPrimary, fillSecondary, false, splitTone)}>按主副色铺满空白面</button>
                  </div>
                </>
              )}
              <div className="swatch-row">
                {BASE_PAPER_COLORS.map(item => (
                  <button
                    key={item.hex}
                    type="button"
                    className="swatch-chip"
                    aria-pressed={customHex === item.hex && !splitTone}
                    onClick={() => {
                      setFillPrimary(item.hex);
                      setCustomHex(item.hex);
                      setSplitTone(false);
                      applySolidColorFill(item.hex, item.hex, false, false);
                    }}
                  >
                    <i className="swatch-dot" style={{ background: item.hex }} aria-hidden="true" />
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>
              <div className="palette-custom-row">
                <input
                  type="color"
                  aria-label="自定义纯色"
                  value={customHex}
                  onChange={e => {
                    const hex = e.target.value.toUpperCase();
                    setCustomHex(hex);
                    setFillPrimary(hex);
                    applySolidColorFill(hex, fillSecondary, false, splitTone);
                  }}
                />
                <button type="button" onClick={() => { setFillPrimary(customHex); applySolidColorFill(customHex, fillSecondary, false, splitTone); }}>
                  填充空白面
                </button>
                {editingFace && face && (
                  <button type="button" onClick={() => applySolidColorFill(customHex, customHex, true, false)}>
                    仅填当前面
                  </button>
                )}
              </div>
            </div>
          </details>

          <details className="proof">
            <summary>结构校对</summary>
            <p className="legend-note">裁切深色实线 · 压线蓝灰虚线 · 出血 3 mm。修改尺寸会同步刀线、折线与盒面编号。</p>
            <table className="rev">
              <tbody>
                <tr><th>REV</th><th>内容</th><th>来源</th></tr>
                <tr><td>v1</td><td className="mono">模板刀线 · {sizeLabel(id, p.size)} mm</td><td>模板 v1</td></tr>
                {p.updatedAt && <tr><td>v1.1</td><td>最近改稿</td><td className="mono">{new Date(p.updatedAt).toLocaleDateString('zh-CN')}</td></tr>}
              </tbody>
            </table>
          </details>

          {message && <p className="feedback" role="status">{message}</p>}
          </div>

          <div className="aside-export-dock" aria-label="导出交付">
            <Sheet className="aside-export-entry" label="导出文件" disabled={uploading} title="导出刀版、图片与工程文件">
              <Export capture={capture} ready={ready && !uploading} name={box.name} p={p} scheme={scheme} />
              <Deliver p={p} scheme={scheme} onImport={importWork} />
            </Sheet>
            <Sheet className="aside-video-entry" label="导出展示视频" disabled={uploading} title="导出 3D 旋转展示视频">
              <VideoExport capture={capture} ready={ready && !uploading} name={box.name} openOnly={Boolean(box.openOnly)} />
            </Sheet>
          </div>
        </aside>
      </div>
    </main>
  );
}
