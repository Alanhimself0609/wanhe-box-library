import React, { useState } from 'react';
import { download } from './project.js';
import { dielineSvg } from './dielineExport.js';

export function Export({ capture, name, ready, p, scheme }) {
  const [width, setWidth] = useState(1920);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  async function saveSvg(lines) {
    setBusy(lines ? 'svgart' : 'svgline');
    setError('');
    setNote('');
    try {
      const source = await dielineSvg(p, scheme, true, lines);
      download(
        new Blob([source], { type: 'image/svg+xml' }),
        (name || p.title || '万盒开卷') + (lines ? '-刀线含图稿.svg' : '-纯刀线.svg')
      );
      setNote(lines ? '已导出含图稿 SVG 刀版。' : '已导出纯刀线 SVG（1:1 毫米裁切与压线，无位图）。');
    } catch (e) {
      setError(e.message || 'SVG 导出失败，请重试。');
    } finally {
      setBusy('');
    }
  }

  async function savePng(flat) {
    setBusy(flat ? 'flatpng' : '3dpng');
    setError('');
    setNote('');
    try {
      let image;
      if (flat) {
        const svg = await dielineSvg(p, scheme);
        const source = new Image();
        const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        try {
          source.src = url;
          await source.decode();
          image = document.createElement('canvas');
          image.width = width;
          image.height = Math.max(1, Math.round((width * source.naturalHeight) / source.naturalWidth));
          image.getContext('2d').drawImage(source, 0, 0, image.width, image.height);
        } finally {
          URL.revokeObjectURL(url);
        }
      } else {
        if (!capture.current) throw Error('3D 视图尚未就绪，请稍候重试。');
        image = capture.current(width, Math.round(width * 0.75));
      }
      const blob = await new Promise(resolve => image.toBlob(resolve, 'image/png'));
      if (!blob) throw Error('图片生成失败，请降低尺寸重试。');
      download(blob, (name || '万盒开卷') + (flat ? ' · 展开图.png' : ' · 3D效果图.png'));
      setNote(flat ? `已导出 ${width} px 展开图 PNG。` : `已导出 ${width} px 3D 效果图 PNG。`);
    } catch (e) {
      setError(e.message || '图片导出失败，请重试。');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="export-sections">
      <div className="export-section">
        <h3>刀版与图片</h3>
        <div className="deliver-actions">
          <button type="button" className="primary" disabled={!!busy} onClick={() => saveSvg(false)}>
            {busy === 'svgline' ? '生成中…' : '纯刀线 SVG'}
          </button>
          <button type="button" disabled={!!busy} onClick={() => saveSvg(true)}>
            {busy === 'svgart' ? '生成中…' : '含图稿刀版 SVG'}
          </button>
        </div>
        <div className="export-controls">
          <select aria-label="图片宽度" value={width} disabled={!!busy} onChange={e => setWidth(Number(e.target.value))}>
            {[1280, 1920, 2560].map(w => <option key={w} value={w}>{w} px</option>)}
          </select>
          <button type="button" disabled={!!busy} onClick={() => savePng(true)}>
            {busy === 'flatpng' ? '导出中…' : '展开图 PNG'}
          </button>
          <button type="button" disabled={!ready || !!busy} onClick={() => savePng(false)}>
            {busy === '3dpng' ? '导出中…' : '3D 效果图 PNG'}
          </button>
        </div>
      </div>
      {note && <p className="deliver-note" role="status">{note}</p>}
      {error && <small className="deliver-error" role="alert">{error}</small>}
    </div>
  );
}

const orientations = {
  portrait: { key: 'portrait', title: '竖屏 9:16', dims: '1080 × 1920', usage: '朋友圈 / 抖音', fileTag: '竖屏9x16', width: 1080, height: 1920 },
  landscape: { key: 'landscape', title: '横屏 16:9', dims: '1920 × 1080', usage: '微信公众号', fileTag: '横屏16x9', width: 1920, height: 1080 }
};

export function VideoExport({ capture, name, ready, openOnly = false }) {
  const [orientation, setOrientation] = useState('portrait');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const spec = orientations[orientation];

  async function record() {
    if (!capture.current?.recordTurntable) {
      setError('3D 渲染尚未准备完成，请稍后再试。');
      return;
    }
    setBusy(true);
    setProgress(0);
    setError('');
    setNote('');
    try {
      const result = await capture.current.recordTurntable({
        width: spec.width,
        height: spec.height,
        openOnly,
        onProgress: p => setProgress(p)
      });
      download(result.blob, `${name || '万盒开卷'} · 3D旋转展示-${spec.fileTag}.${result.ext}`);
      const mb = Math.max(0.1, result.blob.size / (1024 * 1024)).toFixed(1);
      setNote(`已导出 ${spec.title}（${spec.dims}）3D 旋转展示视频，格式 ${result.ext.toUpperCase()} · ${mb} MB。`);
    } catch (e) {
      setError(e.message || '视频导出失败，请重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="export-sections">
      <div className="export-section">
        <h3>选择画面比例</h3>
        <div className="video-orientation-group" role="radiogroup" aria-label="展示视频画幅">
          {Object.values(orientations).map(item => (
            <button
              key={item.key}
              type="button"
              role="radio"
              aria-checked={orientation === item.key}
              className="video-orientation-card"
              disabled={busy}
              onClick={() => setOrientation(item.key)}
            >
              <strong>{item.title}</strong>
              <span className="mono">{item.dims}</span>
              <small>{item.usage}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="export-section">
        <button type="button" className="primary" disabled={!ready || busy} onClick={record}>
          {busy ? `正在录制 ${Math.round(progress * 100)}%…` : '开始导出 3D 旋转视频'}
        </button>
        <p className="export-hint">约 7.5 秒 · 正常速度 360° 环绕展示每一面特点，并自动演示开合结构（纯本地合成，不消耗算力或费用）。</p>
      </div>
      {note && <p className="deliver-note" role="status">{note}</p>}
      {error && <small className="deliver-error" role="alert">{error}</small>}
    </div>
  );
}
