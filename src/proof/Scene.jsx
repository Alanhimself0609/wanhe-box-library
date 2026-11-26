import {pacxioFold} from './pacxioFold.js';
import {packFold} from './packFold.js';
import React,{useEffect,useRef,useState} from 'react';
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {Folder,makePieces} from '../render3d/fold.js';
import {boxes,geometry,initialCamera,bounds,draft} from './project.js';
import {atlas} from './atlas.js';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function paperShadow(){
  const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');
  const g=ctx.createRadialGradient(64,64,3,64,64,63);g.addColorStop(0,'rgba(39,49,46,.30)');g.addColorStop(.52,'rgba(39,49,46,.15)');g.addColorStop(1,'rgba(39,49,46,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);return new T.CanvasTexture(c);
}
function setIds(node,panels){
  const panel=panels.find(p=>bounds(p.pts).every((v,i)=>Math.abs(v-node.uv[i])<0.02));
  if(panel)node.panelId=panel.panelId;
  else if(node.shape==='disc')node.panelId=node.attach==='t'?'tube-top':'tube-bottom';
  else if(panels.some(p=>p.panelId==='tube-body')&&panels.length===3)node.panelId='tube-body';
  for(const kid of node.kids||[])setIds(kid,panels);
}
export class Stage{
  constructor(host){
    this.host=host;this.scene=new T.Scene();this.scene.background=new T.Color('#E9EDEF');
    this.r=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'low-power'});
    this.r.setPixelRatio(Math.min(devicePixelRatio,1.75));host.append(this.r.domElement);
    this.cam=new T.OrthographicCamera(-1,1,1,-1,.1,15000);
    const pm=new T.PMREMGenerator(this.r),room=new RoomEnvironment();
    this.env=pm.fromScene(room,.035);this.scene.environment=this.env.texture;room.dispose();pm.dispose();
    this.scene.environmentIntensity=.72;
    this.scene.add(new T.HemisphereLight(0xffffff,0xc3c8bc,1.55));
    const key=new T.DirectionalLight(0xfff9ea,2.1);key.position.set(-150,400,260);this.scene.add(key);
    const rim=new T.DirectionalLight(0xdfe9f2,1.15);rim.position.set(160,260,-300);this.scene.add(rim);
    this.face=new T.MeshPhysicalMaterial();this.core=new T.MeshStandardMaterial({color:0xb4a68c,roughness:.95});
    this.shadowTex=paperShadow();this.shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:this.shadowTex,transparent:true,depthWrite:false}));
    this.shadow.rotation.x=-Math.PI/2;this.scene.add(this.shadow);
    this.ro=new ResizeObserver(()=>this.draw());this.ro.observe(host);
  }
  model(p){
    this.g=geometry(p);const {L,W,H,glue}=this.g.params,t=this.g.t;
    if(this.root){this.scene.remove(this.root);this.root.traverse(m=>m.geometry?.dispose());}
    this.pack=this.g.pacxio?pacxioFold(this.g,this.face):this.g.tree?packFold(this.g,this.face):null;
    this.face.side=this.pack?T.DoubleSide:T.FrontSide;
    if(this.pack){this.root=this.pack.root;this.scene.add(this.root);this.tpl=p.tpl;return;}
    const renderTpl=this.g.params?.tpl||p.tpl;
    this.pieces=makePieces(renderTpl,L,W,H,t,glue);
    if(renderTpl==='drawer')Object.assign(this.pieces[0],{sign:-1,flip:true,lift:H});
    this.pieces.forEach(x=>setIds(x.tree,this.g.panels));
    const f=this.folder=new Folder(T,this.g.sbb);f._dims={L,W,H,t};
    this.root=f.build(this.pieces,t,this.face,this.core);this.scene.add(this.root);this.tpl=renderTpl;
  }
  applyFoldTransform(value){
    if(this.pack)this.pack.pose(value);
    else this.folder.applyFold(this.pieces,value);
    if(!this.pack&&value>100){
      const openness=Math.min(1,(value-100)/10);
      this.root.traverse(mesh=>{if(mesh.userData.panel?.panelId===({mailer:'mailer-lid',tri:'tube-top',pent:'tube-top',oct:'tube-top',hex:'tube-top',cyl:'tube-top'}[this.tpl]||'top'))mesh.parent.rotation.x+=openness*1.9;});
    }
    if(this.tpl==='drawer'&&value>70){
      const tray=this.pieces[0],k=clamp((value-70)/15,0,1);tray.pivot.position.z-=this.folder._dims.W*k*k*(3-2*k);
      tray.pivot.position.y-=this.g.t*1.9*clamp((value-70)/20,0,1);tray.pivot.position.x+=this.folder._dims.L*.15*Math.min(1,(value-70)/30);
    }
    this.root.updateMatrixWorld(true);
  }
  pose(value){
    this.applyFoldTransform(value);
    const b=new T.Box3().setFromObject(this.root);this.size=b.getSize(new T.Vector3());this.center=b.getCenter(new T.Vector3());
    this.shadow.position.set(this.center.x,b.min.y-.8,this.center.z);this.shadow.scale.set(this.size.x*1.55,this.size.z*1.62,1);this.draw();
  }
  async paint(p,s){
    const seq=this.seq=(this.seq||0)+1;
    const maps=await atlas(p,this.g,s,innerWidth<600?1200:2200);if(this.dead||seq!==this.seq)return false;
    this.face.map?.dispose();this.face.metalnessMap?.dispose();this.face.clearcoatMap?.dispose();
    this.face.map=new T.CanvasTexture(maps.color);this.face.map.colorSpace=T.SRGBColorSpace;this.face.map.anisotropy=Math.min(8,this.r.capabilities.getMaxAnisotropy());
    this.face.metalnessMap=new T.CanvasTexture(maps.metal);this.face.metalness=s.foil ? .92 : 0;
    this.face.clearcoatMap=maps.hasUv?new T.CanvasTexture(maps.uv):null;
    this.face.roughness=s.matte?.72:(s.paper==='white'?.52:.91);
    this.face.clearcoat=maps.hasUv?1:(s.matte?.16:0);
    this.face.clearcoatRoughness=maps.hasUv?.08:.8;
    this.face.color.set(s.paper==='kraft'?'#e4c79e':'#ffffff');this.face.needsUpdate=true;
    this.draw();return true;
  }
  highlight(id,edge){
    if(this.outline){this.outline.parent?.remove(this.outline);this.outline.geometry.dispose();this.outline.material.dispose();this.outline=null;}
    if(!id)return this.draw();
    let mesh;this.root.traverse(m=>{if(m.userData.panel?.panelId===id)mesh=m;});if(!mesh)return;
    const box=new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
    const z=box.max.z+.12;
    let pts=[[box.min.x,box.min.y],[box.max.x,box.min.y],[box.max.x,box.max.y],[box.min.x,box.max.y],[box.min.x,box.min.y]];
    if(edge){
      const [x,y,ex,ey]=this.g.sbb;
      const pos=mesh.geometry.attributes.position,uv=mesh.geometry.attributes.uv;
      const nearest=([a,b])=>{let dist=Infinity,result;for(let i=0;i<pos.count;i++){if(Math.abs(pos.getZ(i)-box.max.z)>.001)continue;const d=Math.hypot(x+uv.getX(i)*(ex-x)-a,y+(1-uv.getY(i))*(ey-y)-b);if(d<dist){dist=d;result=[pos.getX(i),pos.getY(i)];}}return result;};
      pts=edge.map(nearest).filter(Boolean);
    }
    this.outline=new T.Line(new T.BufferGeometry().setFromPoints(pts.map(([a,b])=>new T.Vector3(a,b,z))),new T.LineBasicMaterial({color:0xA63A30,depthTest:true}));this.outline.renderOrder=3;mesh.add(this.outline);this.draw();
  }
  draw(){
    if(!this.center||this.dead)return;const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;
    const cam=this.view||initialCamera,aspect=w/h;
    const span=Math.max(this.size.y*.96+this.size.z*.56+this.size.x*.40,Math.hypot(this.size.x,this.size.z)/aspect)*1.28/cam.zoom;
    this.cam.left=-span*aspect/2;this.cam.right=span*aspect/2;this.cam.top=span/2;this.cam.bottom=-span/2;
    this.cam.position.copy(this.center).add(new T.Vector3(Math.sin(cam.yaw)*Math.cos(cam.pitch),Math.sin(cam.pitch),Math.cos(cam.yaw)*Math.cos(cam.pitch)).multiplyScalar(2400));
    this.cam.lookAt(this.center);this.cam.updateProjectionMatrix();
    if(this.w!==w||this.h!==h){this.w=w;this.h=h;this.r.setSize(w,h);}
    this.r.render(this.scene,this.cam);
    if(this.spot){
      const {panelId,cb}=this.spot;let mesh=null;
      if(this.root)this.root.traverse(m=>{if(!mesh&&m.userData.panel?.panelId===panelId)mesh=m;});
      if(mesh){
        mesh.updateWorldMatrix(true,false);
        const b=new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position).applyMatrix4(mesh.matrixWorld);
        const c=b.getCenter(new T.Vector3()).project(this.cam);
        cb({x:(c.x+1)/2*w,y:(1-c.y)/2*h,visible:Math.abs(c.x)<1&&Math.abs(c.y)<1&&Math.abs(c.z)<1&&this.hitPanel(c)===panelId});
      }else cb(null);
    }
  }
  capture(width,height){
    // Render at delivery resolution, keeping the same model orientation and lighting.
    const ratio=this.r.getPixelRatio(),original=[this.cam.left,this.cam.right,this.cam.top,this.cam.bottom];
    const cam=this.view||initialCamera,aspect=width/height;
    const span=this.size?Math.max(this.size.y*.96+this.size.z*.56+this.size.x*.40,Math.hypot(this.size.x,this.size.z)/aspect)*1.28/cam.zoom:Math.max(this.cam.top*2,this.cam.right*2/aspect);
    this.cam.left=-span*aspect/2;this.cam.right=span*aspect/2;this.cam.top=span/2;this.cam.bottom=-span/2;
    this.cam.position.copy(this.center).add(new T.Vector3(Math.sin(cam.yaw)*Math.cos(cam.pitch),Math.sin(cam.pitch),Math.cos(cam.yaw)*Math.cos(cam.pitch)).multiplyScalar(2400));
    this.cam.lookAt(this.center);this.cam.updateProjectionMatrix();
    try{this.r.setPixelRatio(1);this.r.setSize(width,height,false);this.r.render(this.scene,this.cam);
      const copy=document.createElement('canvas');copy.width=width;copy.height=height;copy.getContext('2d').drawImage(this.r.domElement,0,0);return copy;
    }finally{[this.cam.left,this.cam.right,this.cam.top,this.cam.bottom]=original;this.cam.updateProjectionMatrix();this.r.setPixelRatio(ratio);if(this.w&&this.h)this.r.setSize(this.w,this.h);this.draw();}
  }
  async recordTurntable({width=1080,height=1920,openOnly=false,onProgress}={}){
    if(!this.center||this.dead)throw Error('3D 模型尚未就绪，请稍候重试。');
    if(typeof MediaRecorder==='undefined')throw Error('当前浏览器不支持录制视频，请使用最新版 Chrome、Edge 或 Safari。');
    const candidates=[
      ['video/mp4;codecs=avc1.42E01E','mp4'],
      ['video/mp4;codecs=avc1','mp4'],
      ['video/mp4','mp4'],
      ['video/webm;codecs=vp9','webm'],
      ['video/webm;codecs=vp8','webm'],
      ['video/webm','webm']
    ];
    const matched=candidates.find(([m])=>MediaRecorder.isTypeSupported(m))||['','webm'];
    const [mime,ext]=matched;
    const prevView=this.view,prevValue=this.value??100,prevPixelRatio=this.r.getPixelRatio();
    const prevOutlineVisible=this.outline?this.outline.visible:true;
    const prevCam=[this.cam.left,this.cam.right,this.cam.top,this.cam.bottom];
    cancelAnimationFrame(this.anim);
    if(this.outline)this.outline.visible=false;

    this.applyFoldTransform(100);
    const closedBox=new T.Box3().setFromObject(this.root);
    const unionBox=closedBox.clone();
    const openFold=foldFor(this.tpl,'开盒');
    if(!openOnly&&openFold!==100){
      this.applyFoldTransform(openFold);
      unionBox.union(new T.Box3().setFromObject(this.root));
      this.applyFoldTransform(100);
    }
    const fixedSize=unionBox.getSize(new T.Vector3());
    const fixedCenter=unionBox.getCenter(new T.Vector3());
    const closedSize=closedBox.getSize(new T.Vector3());
    const closedCenter=closedBox.getCenter(new T.Vector3());
    const shadowBaseY=closedBox.min.y-.8;

    const recordCanvas=document.createElement('canvas');
    recordCanvas.width=width;recordCanvas.height=height;
    const ctx=recordCanvas.getContext('2d');
    const stream=recordCanvas.captureStream(30);
    const recorder=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:width>=1920?8_000_000:7_500_000});
    const chunks=[];
    recorder.ondataavailable=e=>{if(e.data&&e.data.size>0)chunks.push(e.data);};
    const stopped=new Promise((resolve,reject)=>{
      recorder.onstop=()=>resolve();
      recorder.onerror=e=>reject(e?.error||Error('视频录制失败，请重试。'));
    });

    const smooth=x=>x*x*(3-2*x);
    const totalMs=7500,orbitMs=4500,openMs=3000;
    const aspect=width/height;
    const span=Math.max(fixedSize.y*.98+fixedSize.z*.56+fixedSize.x*.42,Math.hypot(fixedSize.x,fixedSize.z)/aspect)*1.34;
    this.cam.left=-span*aspect/2;this.cam.right=span*aspect/2;this.cam.top=span/2;this.cam.bottom=-span/2;
    this.r.setPixelRatio(1);this.r.setSize(width,height,false);

    const renderAt=elapsed=>{
      let yaw,pitch,foldVal=100;
      if(elapsed<=orbitMs){
        const u=elapsed/orbitMs;
        const uEase=.86*u+.14*smooth(u);
        yaw=initialCamera.yaw+uEase*Math.PI*2;
        pitch=.42-.18*Math.sin(u*Math.PI*2)+.18*Math.sin(u*Math.PI);
      }else{
        const v=Math.min(1,(elapsed-orbitMs)/openMs);
        yaw=initialCamera.yaw+Math.PI*2+smooth(v)*.42;
        if(!openOnly){
          pitch=.42+smooth(Math.min(1,v/.35))*.16;
          if(v<.34)foldVal=100+(openFold-100)*smooth(v/.34);
          else if(v<.68)foldVal=openFold;
          else foldVal=openFold+(100-openFold)*smooth((v-.68)/.32);
        }else{
          pitch=.42+Math.sin(v*Math.PI)*.46;
        }
      }
      this.applyFoldTransform(foldVal);
      this.shadow.position.set(closedCenter.x,shadowBaseY,closedCenter.z);
      this.shadow.scale.set(closedSize.x*1.55,closedSize.z*1.62,1);
      this.cam.position.copy(fixedCenter).add(new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(2400));
      this.cam.lookAt(fixedCenter);this.cam.updateProjectionMatrix();
      this.r.render(this.scene,this.cam);
      ctx.drawImage(this.r.domElement,0,0,width,height);
    };

    try{
      recorder.start(150);
      renderAt(0);
      onProgress?.(0);
      const startTime=performance.now();
      let lastFrame=startTime;
      await new Promise(resolve=>{
        const tick=now=>{
          if(this.dead){resolve();return;}
          const elapsed=now-startTime;
          if(elapsed>=totalMs){
            renderAt(totalMs);
            onProgress?.(1);
            resolve();
            return;
          }
          if(now-lastFrame>=1000/32){
            lastFrame=now;
            renderAt(elapsed);
            onProgress?.(Math.min(.99,elapsed/totalMs));
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      if(recorder.state!=='inactive')recorder.stop();
      await stopped;
      const outMime=recorder.mimeType||mime||'video/webm';
      const outExt=outMime.includes('mp4')?'mp4':ext;
      return {blob:new Blob(chunks,{type:outMime}),ext:outExt,mime:outMime,durationSec:7.5};
    }finally{
      stream.getTracks().forEach(track=>track.stop());
      if(this.outline)this.outline.visible=prevOutlineVisible;
      this.view=prevView;this.value=prevValue;
      [this.cam.left,this.cam.right,this.cam.top,this.cam.bottom]=prevCam;
      this.cam.updateProjectionMatrix();
      this.r.setPixelRatio(prevPixelRatio);
      if(this.w&&this.h)this.r.setSize(this.w,this.h);
      this.pose(prevValue);
    }
  }
  pick(x,y){
    const r=this.host.getBoundingClientRect();
    return this.hitPanel({x:(x-r.left)/r.width*2-1,y:1-(y-r.top)/r.height*2});
  }
  hitPanel(point){
    const ray=new T.Raycaster();
    ray.setFromCamera(point,this.cam);
    const hit=ray.intersectObject(this.root,true).find(h=>h.object.isMesh);return hit?.object.userData.panel?.panelId;
  }
  release(){
    this.dead=true;cancelAnimationFrame(this.anim);this.ro.disconnect();this.env.dispose();this.shadowTex.dispose();this.face.map?.dispose();this.face.metalnessMap?.dispose();this.face.clearcoatMap?.dispose();
    this.scene.traverse(m=>m.geometry?.dispose());this.face.dispose();this.core.dispose();this.shadow.material.dispose();this.outline?.material.dispose();this.r.dispose();this.r.forceContextLoss();this.r.domElement.remove();
  }
}
export const foldFor=(tpl,pose)=>pose==='展开'?0:pose==='开盒'?({lidbase:88,fullcap:88,drawer:90,sleeve:75}[tpl]??110):100;
export function Scene({p,scheme,view,onView,pose='闭合',onPick,highlight,edge,report,caption,onReady,bg='#E9EDEF',hotFace,autoPlay=false}){
  const host=useRef(),stage=useRef(),last=useRef(),points=useRef(new Map()),start=useRef(),drag=useRef(false),autoTime=useRef(0),[error,setError]=useState(''),[retry,setRetry]=useState(0),[ready,setReady]=useState(false),[spot,setSpot]=useState(null);
  useEffect(()=>{onReady?.(ready&&!error);},[ready,error,onReady]);
  const [cached,setCached]=useState('');
  const signature=JSON.stringify([p.title,p.tpl,p.size,p.sample,p.layers,scheme,pose]);
  const snapshotRef=useRef();snapshotRef.current=signature;
  useEffect(()=>{let live=true;setCached('');draft(true,null,'preview').then(saved=>{if(live&&saved?.key===signature)setCached(saved.image);}).catch(()=>{});return()=>{live=false;};},[signature]);last.current={onView,onPick,view,report};
  const modelKey=p.tpl+'-'+p.size.join('-');
  useEffect(()=>{
    let s;try{s=new Stage(host.current);stage.current=s;}catch(e){setError('当前设备无法启动 3D');return;}
    const canvas=s.r.domElement,loss=e=>{e.preventDefault();if(!s.dead)setError('3D 预览已中断');};canvas.addEventListener('webglcontextlost',loss);
    const wheel=e=>{e.preventDefault();const v=last.current.view;last.current.onView?.({...v,zoom:clamp(v.zoom*Math.exp(-e.deltaY*.0015),.45,2.5)});};
    host.current.addEventListener('wheel',wheel,{passive:false});const el=host.current;
    return()=>{el.removeEventListener('wheel',wheel);canvas.removeEventListener('webglcontextlost',loss);s.release();stage.current=null;};
  },[retry]);
  useEffect(()=>{const s=stage.current;if(!s)return;s.model(p);s.value=foldFor(p.tpl,pose);s.pose(s.value);},[modelKey,retry]);
  useEffect(()=>{const s=stage.current;if(!s)return;let live=true;setReady(false);s.paint(p,scheme).then(done=>{if(live&&done){setReady(true);const cap=(w,h)=>s.capture(w,h);cap.recordTurntable=opts=>s.recordTurntable(opts);last.current.report?.(cap);}}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[modelKey,p.layers,p.assets,p.sample,scheme,retry]);
  useEffect(()=>{const s=stage.current;if(!s)return;s.scene.background=new T.Color(bg);s.draw();},[bg,retry]);
  useEffect(()=>{const s=stage.current;if(!s)return;s.view=view;s.draw();},[view,retry,modelKey]);
  useEffect(()=>{const s=stage.current;if(!s)return;s.highlight(highlight,edge);},[highlight,edge,modelKey,retry]);
  useEffect(()=>{const s=stage.current;if(!s)return;s.spot=hotFace?{panelId:hotFace,cb:setSpot}:null;if(!hotFace)setSpot(null);s.draw();return()=>{s.spot=null;};},[hotFace,retry,modelKey]);
  useEffect(()=>{const s=stage.current;if(!s)return;const to=foldFor(p.tpl,pose),from=s.value,t0=performance.now();cancelAnimationFrame(s.anim);
    if(from===to||matchMedia('(prefers-reduced-motion: reduce)').matches){s.value=to;s.pose(to);return;}
    const step=t=>{const k=Math.min(1,(t-t0)/340);s.value=from+(to-from)*k*k*(3-2*k);s.pose(s.value);if(k<1)s.anim=requestAnimationFrame(step);};s.anim=requestAnimationFrame(step);return()=>cancelAnimationFrame(s.anim);
  },[pose,modelKey,retry]);
  useEffect(()=>{
    const s=stage.current;if(!autoPlay||!ready||!s||error||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    let raf,lastDraw=0,elapsed=autoTime.current;const started=performance.now();
    const step=now=>{
      if(now-lastDraw>=1000/30){
        lastDraw=now;elapsed=autoTime.current+now-started;
        s.view={...initialCamera,yaw:initialCamera.yaw+Math.sin(elapsed*.00018)*.22,pitch:initialCamera.pitch+Math.sin(elapsed*.00013)*.035,zoom:1.04};
        s.value=94+6*Math.cos(elapsed*.00035);s.pose(s.value);
      }
      raf=requestAnimationFrame(step);
    };
    raf=requestAnimationFrame(step);
    return()=>{autoTime.current=elapsed;cancelAnimationFrame(raf);};
  },[autoPlay,ready,error,modelKey,retry]);
  useEffect(()=>{const s=stage.current;if(!ready||!s||error)return;
    const timer=setTimeout(()=>{if(s.dead)return;try{const im=s.r.domElement,thumb=document.createElement('canvas');
      thumb.width=Math.min(720,im.width);thumb.height=Math.max(1,Math.round(im.height*thumb.width/im.width));thumb.getContext('2d').drawImage(im,0,0,thumb.width,thumb.height);
      const image=thumb.toDataURL('image/jpeg',.8);if(snapshotRef.current===signature){setCached(image);draft(false,{key:signature,image},'preview').catch(()=>{});}
    }catch{}},500);return()=>clearTimeout(timer);
  },[signature,ready,error,view,retry]);
  function down(e){if(!stage.current||!onView)return;e.currentTarget.setPointerCapture(e.pointerId);points.current.set(e.pointerId,[e.clientX,e.clientY]);start.current=[e.clientX,e.clientY];drag.current=points.current.size>1;}
  function move(e){const m=points.current,old=m.get(e.pointerId);if(!old)return;const next=[e.clientX,e.clientY],v=last.current.view;
    const other=[...m].find(([id])=>id!==e.pointerId)?.[1];m.set(e.pointerId,next);
    if(other){const d=a=>Math.max(1,Math.hypot(other[0]-a[0],other[1]-a[1]));onView({...v,zoom:clamp(v.zoom*d(next)/d(old),.45,2.5)});return;}
    if(Math.hypot(next[0]-start.current[0],next[1]-start.current[1])>4)drag.current=true;
    if(drag.current)onView({...v,yaw:v.yaw-(next[0]-old[0])*.009,pitch:clamp(v.pitch+(next[1]-old[1])*.008,-1.35,1.45)});
  }
  function up(e){if(points.current.has(e.pointerId)&&!drag.current&&onPick){const id=stage.current?.pick(e.clientX,e.clientY);if(id)onPick(id);}points.current.delete(e.pointerId);}
  return <div className="scene" data-ready={ready&&!error} aria-label={caption||'可旋转的包装模型'}><div className="gl" ref={host} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={e=>points.current.delete(e.pointerId)}/>{spot?.visible&&hotFace&&<button className="hotspot" style={{left:spot.x,top:spot.y}} onClick={()=>onPick?.(hotFace)} aria-label="盒面 01 标记，点击同步高亮">01</button>}{error&&<div className="fallback"><img src={cached||import.meta.env.BASE_URL+(boxes[p.tpl].cover||'samples/'+p.tpl+'-'+pose+'.jpg')} alt="盒型静态参考"/><div>{error} · {cached?'上次预览':'示例图'} <button onClick={()=>{setError('');setRetry(n=>n+1);}}>重试 3D</button></div></div>}</div>;
}
