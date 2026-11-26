import { isRectangularFace } from './photoRectify.js';
import React, { useEffect, useId, useRef, useState } from 'react';
import { bounds, faceName } from './project.js';
import { atlas, imagePlacement, loadImage } from './atlas.js';

const orientationText = {
  0: '↑ 3D 朝上',
  90: '← 3D 朝上',
  180: '↓ 3D 朝上',
  270: '→ 3D 朝上'
};

export function FaceEditor({ p, g, face, uprightAngle = 0, selected, select, reference, move, openFace, close, upload, uploadPhoto, addText, dropFiles, uploading }) {
  const panel = g.panels.find(item => item.panelId === face);
  const box = bounds(panel.pts);
  const [x, y, w, h] = box;
  const [left, top, right, bottom] = g.sbb;
  const sheet = [left, top, right - left, bottom - top];
  const margin = Math.max(w, h) * 0.075;
  const svg = useRef(null);
  const pointer = useRef(null);
  const [drag, setDrag] = useState(null);
  const [dropping, setDropping] = useState(false);
  const [sizes, setSizes] = useState({});
  const clip = useId().replace(/:/g, '');

  function onDrop(event) {
    event.preventDefault();
    setDropping(false);
    const files = [...(event.dataTransfer?.files || [])].filter(f => f.type.startsWith('image/') || /\.(svg|psd)$/i.test(f.name));
    if (files.length) dropFiles(files);
  }

  useEffect(() => {
    let active = true;
    Promise.all(
      p.assets.map(async asset => {
        const img = await loadImage(asset.src);
        return [asset.id, { width: img.width, height: img.height }];
      })
    )
      .then(entries => {
        if (active) setSizes(Object.fromEntries(entries));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [p.assets]);

  function point(event) {
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
  }

  function start(event, layer) {
    if (reference || layer.kind === 'sheet' || pointer.current || event.button !== 0) return;
    select(layer.id);
    svg.current.setPointerCapture(event.pointerId);
    pointer.current = { id: event.pointerId, layer, origin: point(event) };
  }

  function update(event, finish) {
    const held = pointer.current;
    if (!held || held.id !== event.pointerId) return;
    const pos = point(event);
    const layer = held.layer;
    const target = layer.kind === 'sheet' ? sheet : box;
    const clamp = value => Math.max(-100, Math.min(100, value));
    const shift = {
      x: clamp(layer.x + (100 * (pos.x - held.origin.x)) / target[2]),
      y: clamp(layer.y + (100 * (pos.y - held.origin.y)) / target[3])
    };
    if (finish) {
      pointer.current = null;
      setDrag(null);
      if (shift.x !== layer.x || shift.y !== layer.y) move(layer.id, shift);
    } else setDrag({ id: layer.id, ...shift });
  }

  const visible = p.layers.filter(
    l =>
      !l.pending &&
      l.kind !== 'mask' &&
      (l.kind === 'sheet' || l.face === face) &&
      ((reference && l.id === reference.id) || (!l.hidden && (!reference || l.splitRef !== reference.id)))
  );
  const showSample = p.sample && !visible.length;
  const [sampleImage, setSampleImage] = useState('');

  useEffect(() => {
    if (!showSample) return;
    let active = true;
    atlas({ ...p, layers: [], assets: [] }, g, p.schemes[1], 1400)
      .then(({ color }) => {
        if (active) setSampleImage(color.toDataURL());
      })
      .catch(() => {
        if (active) setSampleImage('');
      });
    return () => { active = false; };
  }, [showSample, g, p.schemes]);

  return (
    <section className="face-editor" aria-label="单面编辑">
      <div className="face-heading">
        <label className="face-picker">
          当前盒面
          <select value={face} onChange={event => openFace(event.target.value)}>
            {g.panels.map(item => (
              <option key={item.panelId} value={item.panelId}>{faceName(item.panelId)}</option>
            ))}
          </select>
        </label>
        <div className="face-heading-right">
          <span className="face-orient-badge mono">{orientationText[uprightAngle] || '↑ 3D 朝上'}</span>
          <button type="button" onClick={close}>返回整图</button>
        </div>
      </div>

      <svg
        ref={svg}
        viewBox={[x - margin, y - margin, w + 2 * margin, h + 2 * margin].join(' ')}
        aria-label="拖动盒面上的文字或图片，也可直接拖入图片文件叠加图层"
        className={dropping ? 'is-dropping' : undefined}
        onDragOver={e => { e.preventDefault(); setDropping(true); }}
        onDragLeave={() => setDropping(false)}
        onDrop={onDrop}
        onPointerMove={e => update(e, false)}
        onPointerUp={e => update(e, true)}
        onPointerCancel={() => {
          pointer.current = null;
          setDrag(null);
        }}
      >
        <defs>
          <clipPath id={clip}>
            <path d={panel.path || 'M' + panel.pts.join('L') + 'Z'} clipRule="evenodd" />
          </clipPath>
        </defs>
        <g clipPath={'url(#' + clip + ')'}>
          <rect x={x} y={y} width={w} height={h} fill={p.schemes[1].paper === 'white' ? '#e5e4d8' : '#b49568'} />
          {showSample && sampleImage && <image href={sampleImage} x={left} y={top} width={sheet[2]} height={sheet[3]} preserveAspectRatio="none" pointerEvents="none" />}
          {visible.map(original => {
            const layer = drag?.id === original.id ? { ...original, ...drag } : original;
            const target = layer.kind === 'sheet' ? sheet : box;
            const cx = target[0] + target[2] * (0.5 + layer.x / 100);
            const cy = target[1] + target[3] * (0.5 + layer.y / 100);
            const bitmap = sizes[layer.asset];
            const frame = bitmap && imagePlacement(bitmap, layer, target);
            const asset = p.assets.find(item => item.id === layer.asset);
            if (layer.kind !== 'text' && !frame) return null;
            return (
              <g
                key={layer.id}
                transform={'translate(' + cx + ' ' + cy + ') rotate(' + layer.angle + ')'}
                pointerEvents={layer.kind === 'sheet' ? 'none' : undefined}
                className="face-object"
                onPointerDown={e => start(e, original)}
              >
                {layer.kind === 'text' ? (
                  <text
                    textAnchor="middle"
                    fontFamily="sans-serif"
                    fontSize={layer.fontSize * layer.scale}
                    fill={layer.color}
                    opacity={layer.opacity}
                    textDecoration={!reference && selected === layer.id ? 'underline' : undefined}
                  >
                    {layer.text}
                  </text>
                ) : (
                  <>
                    <image href={asset.src} x={-frame.width / 2} y={-frame.height / 2} width={frame.width} height={frame.height} opacity={layer.opacity} />
                    {!reference && selected === layer.id && (
                      <rect x={-frame.width / 2} y={-frame.height / 2} width={frame.width} height={frame.height} fill="none" stroke="#A43E34" vectorEffect="non-scaling-stroke" />
                    )}
                  </>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      <div className="face-upload">
        <button type="button" className="primary" disabled={uploading} onClick={upload}>
          上传图片/贴图（可多选叠加）
        </button>
        <button
          type="button"
          disabled={uploading || !isRectangularFace(panel.pts)}
          title={isRectangularFace(panel.pts) ? undefined : '该盒面非矩形，暂不支持四角校准'}
          onClick={uploadPhoto}
        >
          上传实拍并四角校准
        </button>
        <button type="button" disabled={uploading} onClick={addText}>
          添加文字层
        </button>
      </div>
      <small>{reference ? '正在对照分层或拆图前的原稿。' : visible.length ? '拖动对象调整位置，也可把图片文件直接拖到画布上叠加；右侧面板可拆分图层、替换贴图或指定单层工艺。' : '上传单面照片（支持默认全选或四角透视校准）、原图/PSD/SVG，或添加文字；也可直接拖图片到画布。'}</small>
    </section>
  );
}
