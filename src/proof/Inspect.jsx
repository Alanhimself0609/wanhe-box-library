import {prismSides} from '../dieline/templates.js';
import React,{useEffect,useId,useMemo,useRef,useState} from 'react';
import {boxes,geometry,bounds,faceName,download,sizeFields,TPL_ALIAS} from './project.js';
import {atlas} from './atlas.js';

export function Net({p,scheme,face,onFace,edge,onEdge,marker=false,compact=false,onOpenFace}){
  const g=useMemo(()=>geometry(p),[p.tpl,p.size,p.dieLines]);const [img,setImg]=useState(''),[failure,setFailure]=useState('');const svg=useRef();
  useEffect(()=>{let active=true;atlas(p,g,scheme,1400).then(a=>{if(active){setImg(a.color.toDataURL());setFailure('');}}).catch(e=>{if(active)setFailure(e.message);});return()=>{active=false;};},[g,p.layers,p.assets,p.sample,scheme]);
  const [x,y,ex,ey]=g.sbb,w=ex-x,h=ey-y;
  const pickLine=s=>{
    const a=s.pts[0],b=s.pts.at(-1);const f=g.panels.find(p=>p.pts.some((q,i)=>{const r=p.pts[(i+1)%p.pts.length];return [a,b].every(pt=>Math.abs((r[0]-q[0])*(pt[1]-q[1])-(r[1]-q[1])*(pt[0]-q[0]))<.1&&pt[0]>=Math.min(q[0],r[0])-.01&&pt[0]<=Math.max(q[0],r[0])+.01&&pt[1]>=Math.min(q[1],r[1])-.01&&pt[1]<=Math.max(q[1],r[1])+.01);}));
    if(f){onFace(f.panelId);onEdge?.(s.pts);}
  };
  const keyboard=fn=>e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fn();}};
  function template(){const text='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="'+[x,y,w,h].join(' ')+'"><path d="'+g.cutPath+'" fill="none" stroke="#252d2c" stroke-width=".35"/><path d="'+g.creasePath+'" fill="none" stroke="#5B7186" stroke-width=".3" stroke-dasharray="3 2"/>'+[['perf',g.perfPath],['partial_cut',g.partialPath],['reverse_crease',g.reversePath]].filter(([,d])=>d).map(([type,d])=>'<path data-type="'+type+'" d="'+d+'" fill="none" stroke="#905c35" stroke-width=".25"/>').join('')+'</svg>';download(new Blob([text],{type:'image/svg+xml'}),'万盒开卷-'+p.tpl+'-展开参考.svg');}
  const FaceShape=g.pacxio?'path':'polygon';
  const artId='netart'+useId().replace(/:/g,'');
  return <div className="net">{!compact&&<div className="net-head"><b>展开图</b><button className="link" onClick={template}>下载参考刀版 ↓</button></div>}<svg ref={svg} viewBox={[x-w*.045,y-h*.08,w*1.09,h*1.16].join(' ')} aria-label="点选盒面或折线"><defs><pattern id={artId} patternUnits="userSpaceOnUse" x={x} y={y} width={w} height={h}>{img&&<image href={img} x={x} y={y} width={w} height={h} preserveAspectRatio="none"/>}</pattern></defs><path d={g.fillPath} fill="#e0dfd2"/>{img&&<path d={g.fillPath} fill={'url(#'+artId+')'}/>}<path d={g.cutPath} fill="none" stroke="#252D2C" strokeWidth="1"/><path d={g.creasePath} fill="none" stroke="#5B7186" strokeDasharray="4 2"/>{g.perfPath&&<path d={g.perfPath} fill="none" stroke="#a66436" strokeDasharray="1 2"/>}{g.panels.map(f=><FaceShape key={f.panelId} points={g.pacxio?undefined:f.pts.join(' ')} d={f.path||'M'+f.pts.join('L')+'Z'} fillRule="evenodd" fill={face===f.panelId?'rgba(166,58,48,.12)':'transparent'} stroke={face===f.panelId?'#A63A30':'none'} strokeWidth="2" role="button" aria-pressed={face===f.panelId} tabIndex="0" onDoubleClick={()=>onOpenFace?.(f.panelId)} aria-label={'选择'+faceName(f.panelId)} onClick={()=>onFace(f.panelId)} onKeyDown={keyboard(()=>onFace(f.panelId))}/>)}{onEdge&&g.segs.filter(s=>s.t==='crease').map((s,i)=><polyline key={i} points={s.pts.map(a=>a.join(',')).join(' ')} stroke="transparent" strokeWidth="7" fill="none" onClick={()=>pickLine(s)}/>)}{edge&&<polyline points={edge.map(a=>a.join(',')).join(' ')} stroke="#04a571" strokeWidth="3"/>}{marker&&face&&(()=>{const f=g.panels.find(x=>x.panelId===face);if(!f)return null;const c=f.pts.reduce((a,q)=>[a[0]+q[0]/f.pts.length,a[1]+q[1]/f.pts.length],[0,0]);return <g aria-hidden="true" pointerEvents="none"><circle cx={c[0]} cy={c[1]} r="9" fill="#A63A30"/><text x={c[0]} y={c[1]+3.5} textAnchor="middle" fontSize="10" fill="#FFF7F5" fontFamily="ui-monospace,Menlo,monospace">01</text></g>;})()}</svg>{failure?<small>{failure}</small>:!compact&&<div className="net-legend"><span className="net-legend-item"><i className="net-swatch" aria-hidden="true"/>裁切线</span><span className="net-legend-item"><i className="net-swatch is-crease" aria-hidden="true"/>折线</span><span>点击盒面进入编辑 · 点击折线定位盒边</span></div>}</div>;
}
export function Sizes({p,onChange}){
  const [v,set]=useState(p.size),[msg,error]=useState('');
  useEffect(()=>{set(p.size);error('');},[p.size,p.tpl]);
  if(boxes[p.tpl].specs)return <label>规格（毫米）<select value={p.size.join()} onChange={e=>error(onChange(e.target.value.split(',').map(Number))||'')}>{boxes[p.tpl].specs.map(s=><option key={s.join()} value={s.join()}>{s.join(' × ')}</option>)}</select>{msg&&<span role="alert">{msg}</span>}</label>;
  return <form onSubmit={e=>{e.preventDefault();const n=v.map(x=>x===''?NaN:Number(x));const tpl=TPL_ALIAS[p.tpl]||p.tpl;if(tpl==='cyl')n[1]=n[0];if(prismSides[tpl])n[0]=Math.round(n[1]/Math.sin(Math.PI/prismSides[tpl])*100)/100;const result=onChange(n);error(result||'');}}><div className="size-fields">{sizeFields(p.tpl).map(([i,vname])=><label key={vname}>{vname}<input aria-label={'成品'+vname} type="number" inputMode="decimal" step="any" value={v[i]} onChange={e=>set(v.map((x,j)=>j===i?e.target.value:x))}/></label>)}</div>{msg&&<p role="alert">{msg}</p>}<button className="wide">应用尺寸</button></form>;
}
export function LayerControls({layer,onChange}){
  if(!layer)return null;
  return <div className="transforms"><div className="seg">{[['contain','适配'],['cover','填满']].map(([id,n])=><button key={id} aria-pressed={layer.fit===id} onClick={()=>onChange({fit:id,scale:1,x:0,y:0})}>{n}</button>)}<button onClick={()=>onChange({angle:(layer.angle+90)%360})}>旋转 90°</button></div>{[['scale','缩放',.1,3,.01],['x','水平',-100,100,1],['y','垂直',-100,100,1],['opacity','透明度',0,1,.01]].map(([key,n,min,max,step])=><label className="slider" key={key}>{n}<input type="range" min={min} max={max} step={step} value={layer[key]} onChange={e=>onChange({[key]:Number(e.target.value)})}/><output>{Math.round(layer[key]*(['scale','opacity'].includes(key)?100:1))}%</output></label>)}</div>;
}
export function MaterialDetail({p,face}){
  const images=useRef([]);const [err,error]=useState('');
  useEffect(()=>{let live=true;const g=geometry(p),panel=g.panels.find(f=>f.panelId===face);if(!panel)return;
    const [x,y,w,h]=bounds(panel.pts),[a,b,c,d]=g.sbb;
    Promise.all(p.schemes.map(s=>atlas(p,g,s,1500))).then(maps=>{
      if(!live)return;error('');
      maps.forEach((map,i)=>{const el=images.current[i];if(!el)return;const ctx=el.getContext('2d'),im=map.color;
        const sx=im.width/(c-a),sy=im.height/(d-b),span=Math.min(w,h)*.58;
        const cx=x+w*.67,cy=y+h*.43;
        ctx.drawImage(im,(cx-span/2-a)*sx,(cy-span/2-b)*sy,span*sx,span*sy,0,0,192,192);
        if(p.schemes[i].paper==='kraft'){ctx.globalCompositeOperation='multiply';ctx.fillStyle='#e4c79e';ctx.fillRect(0,0,192,192);ctx.globalCompositeOperation='source-over';}
      });
    }).catch(e=>{if(live)error(e.message);});return()=>{live=false;};},[p.tpl,p.size,p.layers,p.assets,p.sample,p.schemes,face]);
  return <div className="detail-samples"><small>{faceName(face)} · 同区图稿细节</small><div>{p.schemes.map((s,i)=><figure key={i}><canvas width="192" height="192" ref={n=>images.current[i]=n}/><figcaption>{i?'B':'A'} · {s.foil?'烫金':'印刷'}</figcaption></figure>)}</div>{err&&<small>{err}</small>}</div>;
}
