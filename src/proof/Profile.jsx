import React, { useEffect, useRef, useState } from 'react';
import { boxes, clearLastSession, draft, localWorks, removeDraft, sizeLabel } from './project.js';
import { exportProject, importProject } from './cdrExport.js';

function formatTime(ts) {
  if (!ts) return '刚刚';
  return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function Profile() {
  const [works, setWorks] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState('');
  const fileRef = useRef(null);

  useEffect(() => {
    let active = true;
    localWorks()
      .then(entries => {
        if (active) setWorks(entries);
      })
      .catch(() => {
        if (active) setError('读取本机作品失败，请刷新后重试。');
      });
    return () => { active = false; };
  }, []);

  async function handleImport(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setNotice('');
    try {
      const project = await importProject(file);
      await draft(false, { ...project, updatedAt: Date.now() }, 'mockup/' + project.tpl + '/imported');
      location.hash = '/edit/' + project.tpl + '/imported';
    } catch (e) {
      setError(e.message || '工程文件无效，请重试。');
    }
  }

  async function handleExportWork(work) {
    setError('');
    setNotice('');
    try {
      const data = await draft(true, null, 'mockup/' + work.path);
      if (!data) throw Error('找不到该工程数据');
      exportProject(data);
      setNotice('已导出工程：' + work.title);
    } catch (e) {
      setError(e.message || '导出失败，请重试。');
    }
  }

  async function handleDeleteWork(path) {
    setError('');
    setNotice('');
    try {
      await removeDraft('mockup/' + path);
      clearLastSession(path);
      setWorks(prev => prev.filter(item => item.path !== path));
      setConfirmDelete('');
      setNotice('已删除作品草稿');
    } catch {
      setError('删除失败，请重试。');
    }
  }

  return (
    <main className="profile-page">
      {error && <p className="deliver-error" role="alert">{error}</p>}
      {notice && <p className="deliver-note" role="status">{notice}</p>}

      <section aria-labelledby="works-heading">
        <div className="works-heading">
          <h2 id="works-heading">我的作品 {works && <small className="mono">{works.length} 件</small>}</h2>
          <div className="works-actions">
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={handleImport} />
            <button type="button" onClick={() => fileRef.current.click()}>导入工程</button>
          </div>
        </div>

        {!works && !error && <p role="status">正在读取作品…</p>}
        {works?.length === 0 && (
          <div className="works-empty">
            <p>还没有作品。选择一个盒型，贴上第一张图就会自动保存草稿，或直接导入已有工程文件。</p>
            <a href="#/library">选择盒型 →</a>
          </div>
        )}

        {!!works?.length && (
          <div className="catalog-grid works-grid">
            {works.map(work => (
              <article className="cover-card work-card" key={work.path}>
                <a href={'#/edit/' + work.path} className="catalog-card">
                  <div className="catalog-thumb">
                    <img
                      src={work.preview || import.meta.env.BASE_URL + (boxes[work.tpl].cover || 'samples/' + work.tpl + '-开盒.jpg')}
                      alt={work.preview ? '作品预览' : '盒型示意'}
                    />
                  </div>
                  <div className="catalog-card-body">
                    <div className="catalog-card-head">
                      <h3>{work.title}</h3>
                      <span className="catalog-arrow" aria-hidden="true">↗</span>
                    </div>
                    <p>{boxes[work.tpl].name} · <span className="mono">{sizeLabel(work.tpl, work.size)} mm</span></p>
                    <small className="mono work-time">更新于 {formatTime(work.updatedAt)}</small>
                  </div>
                </a>
                <div className="work-card-actions">
                  <a href={'#/edit/' + work.path}>继续编辑</a>
                  <button type="button" className="link" onClick={() => handleExportWork(work)}>导出工程</button>
                  {confirmDelete === work.path ? (
                    <span className="work-delete-confirm">
                      <button type="button" className="link danger" onClick={() => handleDeleteWork(work.path)}>确认删除</button>
                      <button type="button" className="link" onClick={() => setConfirmDelete('')}>取消</button>
                    </span>
                  ) : (
                    <button type="button" className="link" onClick={() => setConfirmDelete(work.path)}>删除</button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
