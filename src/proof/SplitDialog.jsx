import React,{useEffect,useRef,useState} from 'react';
import {splitBitmap} from './layerSplit.js';

export function SplitDialog({asset,close,apply}) {
  const dialog = useRef(null);
  const image = useRef(null);
  const [outline,setOutline] = useState([]);
  const [cursor,setCursor] = useState({x:.5,y:.5});
  const [name,setName] = useState('');
  const [error,setError] = useState('');
  useEffect(() => { dialog.current.showModal(); }, []);

  function addPoint(point) {
    if (outline.length < 80) setOutline([...outline,point]);
    setError('');
  }
  function pick(event) {
    const box = image.current.getBoundingClientRect();
    addPoint({x:(event.clientX-box.left)/box.width,y:(event.clientY-box.top)/box.height});
  }
  function key(event) {
    const step = event.shiftKey ? .04 : .008;
    const offsets = {ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      addPoint(cursor);
    } else if (offsets[event.key]) {
      event.preventDefault();
      const [x,y] = offsets[event.key];
      const clamp = value => Math.max(0,Math.min(1,value));
      setCursor({x:clamp(cursor.x+x),y:clamp(cursor.y+y)});
    }
  }
  function submit() {
    try {
      apply(splitBitmap(image.current,outline),name.trim() || '拆出图案');
    } catch (error) {
      setError(error.message);
    }
  }
  return <dialog ref={dialog} className="photo-dialog split-dialog" aria-labelledby="split-title" onCancel={event=>{event.preventDefault();close();}}>
    <h2 id="split-title">拆分图层</h2>
    <p>沿着要拆出的图案边缘依次点选，剩下的内容会留在另一层。</p>
    <div className="split-canvas" role="group" tabIndex={0} aria-label="拆层选区。方向键移动选点，回车添加"
      onKeyDown={key} onClick={pick}>
      <img ref={image} src={asset.src} alt="待拆分图层原图" draggable={false}/>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon points={outline.map(({x,y})=>[x*100,y*100].join(',')).join(' ')}
          fill="#14694535" stroke="#ffffef" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>
        {outline.map(({x,y},i)=><circle key={i} cx={x*100} cy={y*100} r=".6" fill="#ffffef"/>)}
        <circle className="split-cursor" cx={cursor.x*100} cy={cursor.y*100} r="1.1" fill="#268060" stroke="#fff" strokeWidth=".3"/>
      </svg>
    </div>
    <label>新图层名称<input value={name} onChange={event=>setName(event.target.value)} maxLength={100} placeholder="例如 商品图案"/></label>
    {error&&<p role="alert">{error}</p>}
    <div className="photo-actions">
      <button onClick={()=>setOutline(outline.slice(0,-1))} disabled={!outline.length}>撤回选点</button>
      <button onClick={close}>取消</button>
      <button className="primary" onClick={submit} disabled={outline.length<3}>拆成两层</button>
    </div>
  </dialog>;
}
