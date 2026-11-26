import React, { useEffect, useRef, useState } from 'react';
import { rectifyPhoto } from './photoRectify.js';

const labels = ['左上', '右上', '右下', '左下'];
const startingCorners = () => [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 }
];
const clamp = n => Math.max(0, Math.min(1, n));

export function PhotoCrop({ src, face, faceId, faces, onFaceChange, confirmLabel = '确认并贴到盒面', ratio, initialCorners, close, apply }) {
  const dialog = useRef(null);
  const image = useRef(null);
  const drag = useRef(null);
  const [corners, setCorners] = useState(() => initialCorners?.length === 4 ? initialCorners.map(pt => ({ ...pt })) : startingCorners());
  const [error, setError] = useState('');

  useEffect(() => { dialog.current.showModal(); }, []);

  function setCorner(index, point) {
    setCorners(previous => previous.map((corner, i) => (i === index ? point(corner) : corner)));
  }

  function move(event) {
    const held = drag.current;
    if (!held || held.pointer !== event.pointerId) return;
    const box = image.current.getBoundingClientRect();
    if (!box.width || !box.height) return;
    setCorner(held.index, () => ({ x: clamp((event.clientX - box.left) / box.width), y: clamp((event.clientY - box.top) / box.height) }));
  }

  function key(event, index) {
    const shift = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!shift) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.02 : 0.003;
    setCorner(index, ({ x, y }) => ({ x: clamp(x + shift[0] * step), y: clamp(y + shift[1] * step) }));
  }

  function submit() {
    try {
      apply(rectifyPhoto(image.current, corners, ratio), corners);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <dialog ref={dialog} className="photo-dialog" aria-labelledby="photo-crop-title" onCancel={close}>
      <h2 id="photo-crop-title">{faces?.length > 1 ? '确认贴图盒面并校准图片' : `框选并校准${face}图片`}</h2>
      <p>默认已全选整张图片；不动选框直接确认即全部贴上，也可拖动四个角点校正透视。</p>
      {faces?.length > 1 && (
        <label className="photo-face-switch">
          <span>贴到盒面（贴错可换）</span>
          <select value={faceId} onChange={e => onFaceChange?.(e.target.value)}>
            {faces.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
      )}
      <div className="photo-points" onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        <img ref={image} src={src} alt="待校正的盒面照片" draggable={false} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={corners.map(({ x, y }) => [x * 100, y * 100].join(',')).join(' ')} fill="#1a73572b" stroke="white" vectorEffect="non-scaling-stroke" />
        </svg>
        {corners.map(({ x, y }, index) => (
          <button
            type="button"
            key={labels[index]}
            aria-label={labels[index] + '角'}
            style={{ left: x * 100 + '%', top: y * 100 + '%' }}
            onKeyDown={e => key(e, index)}
            onPointerDown={e => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { index, pointer: e.pointerId };
            }}
          >
            {index + 1}
          </button>
        ))}
      </div>
      {error && <p className="deliver-error" role="alert">{error}</p>}
      <div className="photo-actions">
        <button type="button" onClick={() => { setCorners(startingCorners()); setError(''); }}>全选整图</button>
        <button type="button" onClick={close}>取消</button>
        <button type="button" className="primary" onClick={submit}>{confirmLabel}</button>
      </div>
    </dialog>
  );
}
