import React from 'react';
import {faceName} from './project.js';

export function FaceLayers({face,layers,assets,active,select,update,reorder,duplicate,replace,remove}){
  const index=layers.indexOf(active);
  return <section className="layer-stack" aria-label="盒面图层">
    <h3>{faceName(face)} <small>{layers.length} 层</small></h3>
    {!layers.length&&<small>上传该面图片或添加文字后，图层会出现在这里。</small>}
    {[...layers].reverse().map(item=>{
      const asset=assets.find(a=>a.id===item.asset);
      const name=item.name||item.text||asset?.name||'文字';
      return <div className="layer-row" key={item.id}>
        <button className="layer-pick" aria-pressed={item===active} onClick={()=>select(item.id)} title={asset?.name||item.text||''}>
          {asset?<img src={asset.src} alt=""/>:<b aria-hidden="true">T</b>}
          <span>{name}</span>
          {item.name&&asset&&<small className="layer-file">{asset.name}</small>}
        </button>
        <button aria-label={(item.hidden?'显示':'隐藏')+name} onClick={()=>update(item.id,{hidden:!item.hidden})}>{item.hidden?'显示':'隐藏'}</button>
      </div>;
    })}
    {active&&<><div className="layer-order"><button disabled={index===layers.length-1} onClick={()=>reorder(1)}>上移一层</button><button disabled={index===0} onClick={()=>reorder(-1)}>下移一层</button></div>
      <div className="layer-actions">
        <button onClick={()=>duplicate(active.id)}>复制图层</button>
        <button onClick={()=>replace(active.id)}>替换该层</button>
        <button onClick={()=>remove(active.id)}>删除</button>
      </div>
      <div className="layer-meta-grid">
        <label>图层名称<input value={active.name??(active.text||assets.find(a=>a.id===active.asset)?.name||'')} maxLength={100} onChange={e=>update(active.id,{name:e.target.value})}/></label>
        <label>图层工艺<select value={active.finish||''} onChange={e=>update(active.id,{finish:e.target.value})}><option value="">普通印刷</option><option value="Foil">烫金</option><option value="UV">局部 UV</option></select></label>
      </div></>}
  </section>;
}
