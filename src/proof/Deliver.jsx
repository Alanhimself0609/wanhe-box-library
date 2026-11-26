import React, { useRef, useState } from 'react';
import { exportCdrPdf, exportPsd, exportGlb, exportDxf, exportEps, exportProject, importProject } from './cdrExport.js';

export function Deliver({ p, scheme, onImport }) {
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [bleed, setBleed] = useState(3);
  const [lineWidth, setLineWidth] = useState(0.25);
  const [dashed, setDashed] = useState(true);
  const [artwork, setArtwork] = useState(true);
  const [editableText, setEditableText] = useState(true);
  const [dpi, setDpi] = useState(300);
  const [glbPose, setGlbPose] = useState('闭合');
  const file = useRef();

  async function run(key, fn) {
    if (busy) return;
    setBusy(key);
    setError('');
    setNote('');
    try {
      const result = await fn();
      if (result) setNote(result);
    } catch (e) {
      setError(e.message || '导出失败，请重试。');
    } finally {
      setBusy('');
    }
  }

  const label = key => (busy === key ? '生成中…' : null);

  async function receive(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy('import');
    setError('');
    setNote('');
    try {
      const project = await importProject(f);
      onImport(project);
      setNote('已导入工程：' + project.title);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="deliver">
      <div className="deliver-group">
        <h3>3D 模型与工程文件</h3>
        <div className="deliver-actions">
          <button type="button" disabled={!!busy} onClick={() => run('glb', async () => {
            const r = await exportGlb(p, scheme, { pose: glbPose });
            return 'GLB：' + (r.bytes / 1024).toFixed(0) + ' KB，米制单位，含贴图。';
          })}>{label('glb') || '导出 GLB'}</button>
          <select aria-label="GLB 姿态" value={glbPose} onChange={e => setGlbPose(e.target.value)}>
            {['闭合', '开盒', '展开'].map(v => <option key={v}>{v}</option>)}
          </select>
          <button type="button" disabled={!!busy} onClick={() => run('proj', async () => {
            exportProject(p);
            return '工程 JSON 含模板版本、尺寸、盒面图层与原图素材。';
          })}>{label('proj') || '导出工程'}</button>
          <button type="button" disabled={!!busy} onClick={() => file.current.click()}>{label('import') || '导入工程'}</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={receive} />
        </div>
      </div>

      <details className="deliver-pro">
        <summary>印厂 / CorelDRAW / Photoshop 专业交付</summary>
        <div className="deliver-pro-body">
          <div className="deliver-options">
            <label>出血 mm<input type="number" min="0" max="10" step="0.5" value={bleed} onChange={e => { const v = e.target.valueAsNumber; if (v >= 0 && v <= 10) setBleed(v); }} /></label>
            <label>刀线宽 mm<select value={lineWidth} onChange={e => setLineWidth(Number(e.target.value))}>{[0.15, 0.25, 0.5].map(v => <option key={v} value={v}>{v}</option>)}</select></label>
            <label className="check"><input type="checkbox" checked={dashed} onChange={e => setDashed(e.target.checked)} />折线虚线</label>
            <label className="check"><input type="checkbox" checked={artwork} onChange={e => setArtwork(e.target.checked)} />含图稿</label>
            <label className="check"><input type="checkbox" checked={editableText} onChange={e => setEditableText(e.target.checked)} />文字可编辑</label>
            <label>PSD 分辨率<select value={dpi} onChange={e => setDpi(Number(e.target.value))}>{[150, 300, 600].map(v => <option key={v} value={v}>{v} dpi</option>)}</select></label>
          </div>
          <div className="deliver-actions">
            <button type="button" className="primary" disabled={!!busy} onClick={() => run('pdf', async () => {
              const r = await exportCdrPdf(p, scheme, { bleed, lineWidth, dashed, artwork, editableText });
              return 'PDF：' + r.layers + ' 个图层组 · ' + (r.editableText ? '中文可编辑文字' : '文字已栅格化') + ' · 页面 ' + r.pageMm.map(v => v.toFixed(1)).join('×') + ' mm';
            })}>{label('pdf') || '可编辑 PDF'}</button>
            <button type="button" disabled={!!busy} onClick={() => run('ai', async () => {
              const r = await exportCdrPdf(p, scheme, { bleed, lineWidth, dashed, artwork, editableText, ai: true });
              return 'AI（PDF 兼容）：' + r.layers + ' 个图层组，CorelDRAW 可直接打开。';
            })}>{label('ai') || 'CorelDRAW .ai'}</button>
            <button type="button" disabled={!!busy} onClick={() => run('psd', async () => {
              const r = await exportPsd(p, scheme, { dpi });
              return 'PSD：' + r.groups + ' 个盒面组 · ' + r.width + '×' + r.height + ' px @' + dpi + ' dpi';
            })}>{label('psd') || '分层 PSD'}</button>
            <button type="button" disabled={!!busy} onClick={() => run('dxf', async () => {
              exportDxf(p, { bleed });
              return 'DXF R12：CUT／CREASE／BLEED 三层，单位毫米。';
            })}>{label('dxf') || 'DXF'}</button>
            <button type="button" disabled={!!busy} onClick={() => run('eps', async () => {
              exportEps(p, { bleed, lineWidth, dashed });
              return 'EPS：CMYK 矢量刀线，含出血框。';
            })}>{label('eps') || 'EPS'}</button>
          </div>
          <small>PDF／AI 按毫米建页，图像独立对象、文字嵌入思源黑体 subset；交印前请用 CorelDRAW 与 Photoshop 实机核对。</small>
        </div>
      </details>

      {note && <p className="deliver-note" role="status">{note}</p>}
      {error && <p className="deliver-error" role="alert">{error}</p>}
    </div>
  );
}
