import React,{useState} from 'react';
import {boxes,initialCamera,faceName} from './project.js';
import {Scene} from './Scene.jsx';
import {Net} from './Inspect.jsx';
import {Sheet} from './Sheet.jsx';

export function PoseButtons({pose,setPose,formed=false}){
  return <div className="seg" role="group" aria-label="开合姿态">{(formed?['闭合','展开']:['闭合','开盒','展开']).map(option=><button key={option} aria-pressed={pose===option} onClick={()=>setPose(option)}>{formed&&option==='闭合'?'成型':option}</button>)}</div>;
}
export function StageControls({pose,setPose,view,setView,scheme,setScheme}){
  const degree=r=>Math.round(r*180/Math.PI);
  const rotate=(axis,value)=>setView(v=>({...v,[axis]:value}));
  return <div className="home-controls">
    {setPose&&<PoseButtons pose={pose} setPose={setPose}/>}
    <label className="slider">旋转<input aria-label="水平旋转" type="range" min="-180" max="180" value={degree(view.yaw)} onChange={e=>rotate('yaw',e.target.valueAsNumber*Math.PI/180)}/><output>{degree(view.yaw)}°</output></label>
    <label className="slider">俯仰<input aria-label="俯仰角" type="range" min="-60" max="80" value={degree(view.pitch)} onChange={e=>rotate('pitch',e.target.valueAsNumber*Math.PI/180)}/><output>{degree(view.pitch)}°</output></label>
    <label className="slider">缩放<input aria-label="缩放" type="range" min="45" max="250" value={Math.round(view.zoom*100)} onChange={e=>rotate('zoom',e.target.valueAsNumber/100)}/><output>{Math.round(view.zoom*100)}%</output></label>
    <label className="home-paper">纸张<select value={scheme.paper} onChange={e=>setScheme(s=>({...s,paper:e.target.value}))}><option value="white">白卡</option><option value="kraft">牛皮纸</option></select></label>
    <label className="check"><input type="checkbox" checked={scheme.matte} onChange={e=>setScheme(s=>({...s,matte:e.target.checked}))}/>哑光</label>
    <label className="check"><input type="checkbox" checked={scheme.foil} onChange={e=>setScheme(s=>({...s,foil:e.target.checked}))}/>烫金</label>
    <button onClick={()=>setView(initialCamera)}>复位视角</button>
  </div>;
}
export function BoxShowcase({p,editHref}){
  const [pose,setPose]=useState(boxes[p.tpl].openOnly?'闭合':'开盒'),[view,setView]=useState(initialCamera);
  const [hotFace,setHotFace]=useState(boxes[p.tpl].hero);
  const [scheme,setScheme]=useState(()=>({...p.schemes[1]}));
  return <section className="showcase-panel" aria-label="盒型主展台">
        <div className="showcase-model">
          <div className="showcase-toolbar"><h2>3D 看样</h2><PoseButtons formed={boxes[p.tpl].openOnly} pose={pose} setPose={setPose}/></div>
          <div className="showcase-scene"><Scene p={p} scheme={scheme} view={view} onView={setView} pose={pose} onPick={setHotFace} highlight={hotFace} hotFace={hotFace} bg="#E7ECEF" caption="可旋转的示例盒"/></div>
          <div className="showcase-model-foot"><small>拖动旋转 · 点选盒面</small><Sheet label="看样设置"><StageControls view={view} setView={setView} scheme={scheme} setScheme={setScheme}/></Sheet></div>
        </div>
        <div className="showcase-net">
          <div className="showcase-toolbar"><h2>完整刀版</h2><small>mm</small></div>
          <Net p={p} scheme={scheme} face={hotFace} onFace={setHotFace} marker compact/>
          <div className="showcase-model-foot"><small>裁切实线 · 压线虚线</small></div>
        </div>
        <div className="showcase-selection">
          <span className="selection-index" aria-hidden="true">01</span>
          <strong aria-live="polite">{faceName(hotFace)}</strong>
          <a href={editHref+'?face='+encodeURIComponent(hotFace)}>进入该面编辑 <span aria-hidden="true">↗</span></a>
        </div>
      </section>;
}
