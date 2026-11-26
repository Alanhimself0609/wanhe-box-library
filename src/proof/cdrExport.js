import {PDFDocument,PDFName,PDFHexString} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {writePsdUint8Array} from 'ag-psd';
import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {Folder,makePieces} from '../render3d/fold.js';
import {loadStructure} from './pacxio.js';
import {pacxioFold} from './pacxioFold.js';
import {packFold} from './packFold.js';
import {atlas,imagePlacement,loadImage} from './atlas.js';
import {paintText} from './textObject.js';
import {bounds,boxes,download,faceName,geometry,validate} from './project.js';
import fontUrl from '../fonts/NotoSansSC-Regular.ttf?url';

const K=72/25.4;
const CUT=[0.77,0.28,0.18],CREASE=[0.18,0.39,0.79],MARK=[0.10,0.12,0.14];

export function diePolylines(p){
  const g=geometry(p);
  if(p.dieLines?.length){
    const out={cut:[],crease:[]};
    for(const line of p.dieLines){
      if(line.role==='ignore')continue;
      out[line.role==='fold'?'crease':'cut'].push(...parsePath(line.d));
    }
    return {g,...out};
  }
  const cut=[],crease=[];
  for(const s of g.segs)(s.t==='crease'?crease:cut).push(s.pts);
  return {g,cut,crease};
}

function parsePath(d){
  const runs=[];let pts=[],x=0,y=0,sx=0,sy=0;
  const tokens=d.match(/[MmLlHhVvCcQqZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi)||[];
  let i=0,cmd='';
  const num=()=>parseFloat(tokens[i++]);
  const push=(px,py)=>pts.push([px,py]);
  const flush=()=>{if(pts.length>1)runs.push(pts);pts=[];};
  const curve=(p0,c1,c2,p1)=>{for(let s=1;s<=12;s++){const t=s/12,u=1-t;push(u*u*u*p0[0]+3*u*u*t*c1[0]+3*u*t*t*c2[0]+t*t*t*p1[0],u*u*u*p0[1]+3*u*u*t*c1[1]+3*u*t*t*c2[1]+t*t*t*p1[1]);}};
  while(i<tokens.length){
    const t=tokens[i];
    if(/[a-z]/i.test(t)){cmd=t;i++;}
    const rel=cmd===cmd.toLowerCase();
    const bx=rel?x:0,by=rel?y:0;
    switch(cmd.toUpperCase()){
      case 'M':flush();x=bx+num();y=by+num();sx=x;sy=y;push(x,y);cmd=rel?'l':'L';break;
      case 'L':x=bx+num();y=by+num();push(x,y);break;
      case 'H':x=bx+num();push(x,y);break;
      case 'V':y=by+num();push(x,y);break;
      case 'C':{const c1=[bx+num(),by+num()],c2=[bx+num(),by+num()],p1=[bx+num(),by+num()];curve([x,y],c1,c2,p1);x=p1[0];y=p1[1];break;}
      case 'Q':{const c=[bx+num(),by+num()],p1=[bx+num(),by+num()];curve([x,y],[x+2/3*(c[0]-x),y+2/3*(c[1]-y)],[p1[0]+2/3*(c[0]-p1[0]),p1[1]+2/3*(c[1]-p1[1])],p1);x=p1[0];y=p1[1];break;}
      case 'Z':push(sx,sy);flush();x=sx;y=sy;break;
      default:i++;
    }
  }
  flush();
  return runs;
}

function sheetFrame(p,bleed){
  const {g}=diePolylines(p);
  const [x,y,right,bottom]=g.sbb;
  const pad=bleed+5;
  return {g,ox:x-pad,oy:y-pad,w:right-x+2*pad,h:bottom-y+2*pad,trim:[x,y,right,bottom],bleed};
}

export function exportDxf(p,{bleed=3}={}){
  const {cut,crease}=diePolylines(p);
  const f=sheetFrame(p,bleed);
  const X=v=>v-f.ox,Y=v=>-(v-f.oy);
  const all=[...cut,...crease];
  const xs=all.flatMap(r=>r.map(q=>q[0])),ys=all.flatMap(r=>r.map(q=>q[1]));
  const L=[];
  const pair=(a,b)=>L.push(String(a),String(b));
  L.push('0','SECTION','2','HEADER');
  pair(9,'$ACADVER');pair(1,'AC1009');
  pair(9,'$INSUNITS');pair(70,4);
  pair(9,'$EXTMIN');pair(10,X(Math.min(...xs)).toFixed(3));pair(20,Y(Math.max(...ys)).toFixed(3));
  pair(9,'$EXTMAX');pair(10,X(Math.max(...xs)).toFixed(3));pair(20,Y(Math.min(...ys)).toFixed(3));
  L.push('0','ENDSEC','0','SECTION','2','TABLES','0','TABLE','2','LAYER','70','3');
  for(const [name,color] of [['CUT',1],['CREASE',5],['BLEED',3]])L.push('0','LAYER','2',name,'70','0','62',String(color),'6','CONTINUOUS');
  L.push('0','ENDTAB','0','ENDSEC','0','SECTION','2','ENTITIES');
  const poly=(pts,layer,closed)=>{
    L.push('0','POLYLINE','8',layer,'66','1','70',closed?'1':'0');
    for(const [px,py] of pts)L.push('0','VERTEX','8',layer,'10',X(px).toFixed(3),'20',Y(py).toFixed(3),'30','0');
    L.push('0','SEQEND');
  };
  cut.forEach(r=>poly(r,'CUT',false));
  crease.forEach(r=>poly(r,'CREASE',false));
  const [tx,ty,tr,tb]=f.trim;
  poly([[tx-bleed,ty-bleed],[tr+bleed,ty-bleed],[tr+bleed,tb+bleed],[tx-bleed,tb+bleed]],'BLEED',true);
  L.push('0','ENDSEC','0','EOF');
  download(new Blob([L.join('\n')+'\n'],{type:'application/dxf'}),baseName(p)+'-刀线.dxf');
}

export function exportEps(p,{bleed=3,lineWidth=0.25,dashed=true}={}){
  const {cut,crease}=diePolylines(p);
  const f=sheetFrame(p,bleed);
  const W=f.w*K,H=f.h*K;
  const X=v=>(v-f.ox)*K,Y=v=>(f.h-(v-f.oy))*K;
  const path=runs=>runs.map(pts=>pts.map(([x,y],i)=>(i?'L':'M')+X(x).toFixed(2)+' '+Y(y).toFixed(2)).join(' ')).join('\n');
  const [tx,ty,tr,tb]=f.trim;
  const bleedRect=path([[[tx-bleed,ty-bleed],[tr+bleed,ty-bleed],[tr+bleed,tb+bleed],[tx-bleed,tb+bleed]]])+' closepath';
  const eps=[
    '%!PS-Adobe-3.0 EPSF-3.0',
    '%%BoundingBox: 0 0 '+Math.ceil(W)+' '+Math.ceil(H),
    '%%HiResBoundingBox: 0 0 '+W.toFixed(2)+' '+H.toFixed(2),
    '%%Title: '+baseName(p)+' dieline',
    '%%Creator: Zhedie Hepu',
    '%%CreationDate: '+new Date().toISOString(),
    '%%DocumentProcessColors: Cyan Magenta Yellow Black',
    '%%LanguageLevel: 2',
    '%%Pages: 1',
    '%%EndComments',
    '%%BeginProlog',
    '/mm {2.834645669 mul} def',
    '%%EndProlog',
    '%%Page: 1 1',
    'gsave',
    lineWidth+' mm setlinewidth',
    '0 0 0 1 setcmykcolor',path(cut),'stroke',
    '1 0.62 0 0.05 setcmykcolor',dashed?'[3 mm 2 mm] 0 setdash':'[] 0 setdash',path(crease),'stroke',
    '[] 0 setdash','0 1 0.62 0.05 setcmykcolor','0.15 mm setlinewidth',bleedRect,'stroke',
    'grestore',
    'showpage',
    '%%EOF'
  ].join('\n');
  download(new Blob([eps],{type:'application/postscript'}),baseName(p)+'-刀线.eps');
}

let fontBytes;
async function cjkFont(pdf){
  fontBytes??=new Uint8Array(await (await fetch(fontUrl)).arrayBuffer());
  return pdf.embedFont(fontBytes,{subset:true});
}

export async function exportCdrPdf(p,scheme,{bleed=3,lineWidth=0.25,dashed=true,artwork=true,editableText=true,ai=false,dpi=300}={}){
  const {g,cut,crease}=diePolylines(p);
  const f=sheetFrame(p,bleed);
  const pdf=await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const ctx=pdf.context;
  const W=f.w*K,H=f.h*K;
  const page=pdf.addPage([W,H]);
  const X=v=>(v-f.ox)*K,Y=v=>(f.h-(v-f.oy))*K;
  const font=editableText?await cjkFont(pdf):null;
  const fontKey=font?page.node.newFontDictionary('CJK',font.ref):null;
  const ocgs=[],props={};
  const layerRef=name=>{
    const key='L'+ocgs.length;
    const ref=ctx.register(ctx.obj({Type:'OCG',Name:PDFHexString.fromText(name)}));
    ocgs.push(ref);props[key]=ref;return '/OC /'+key;
  };
  const content=[];
  let gsCount=0;
  const opacityState=value=>{
    if(value>=1)return '';
    const name='Gs'+(gsCount++);
    page.node.setExtGState(PDFName.of(name),ctx.register(ctx.obj({Type:'ExtGState',CA:value,ca:value})));
    return '/'+name+' gs ';
  };
  const stroke=(runs,color,oc,close,dash)=>{
    content.push('q '+oc+' BDC');
    content.push(color.map(v=>v.toFixed(3)).join(' ')+' RG '+(lineWidth*K)+' w'+(dash?' [3 2] 0 d':' [] 0 d'));
    for(const pts of runs){
      pts.forEach(([x,y],i)=>content.push(X(x).toFixed(2)+' '+Y(y).toFixed(2)+(i?' l':' m')));
      if(close)content.push('h');
      content.push('S');
    }
    content.push('EMC Q');
  };
  const clipRuns=runs=>{for(const pts of runs){pts.forEach(([x,y],i)=>content.push(X(x).toFixed(2)+' '+Y(y).toFixed(2)+(i?' l':' m')));content.push('h');}content.push('W n');};
  const place=(cx,cy,angle)=>{
    const a=-angle*Math.PI/180;
    content.push('1 0 0 1 '+X(cx).toFixed(2)+' '+Y(cy).toFixed(2)+' cm');
    content.push(Math.cos(a).toFixed(5)+' '+Math.sin(a).toFixed(5)+' '+(-Math.sin(a)).toFixed(5)+' '+Math.cos(a).toFixed(5)+' 0 0 cm');
  };

  if(artwork){
    content.push('q '+layerRef('Artwork 图稿')+' BDC');
    const layers=p.layers.filter(l=>!l.pending&&!l.hidden&&l.kind!=='mask');
    const sheetBox=[g.sbb[0],g.sbb[1],g.sbb[2]-g.sbb[0],g.sbb[3]-g.sbb[1]];
    if(p.sample||!layers.length){
      const base={...p,layers:layers.map(l=>({...l,kind:l.kind==='sheet'?'sheet':'text',text:'',opacity:0}))};
      const {color}=await atlas(base,g,scheme,Math.round(Math.max(f.w,f.h)*dpi/25.4));
      const img=await pdf.embedPng(color.toDataURL('image/png'));
      page.node.setXObject(PDFName.of('Sheet'),img.ref);
      content.push('q');clipRuns(parsePath(g.fillPath));
      content.push([sheetBox[2]*K,0,0,sheetBox[3]*K,X(sheetBox[0]),Y(sheetBox[1]+sheetBox[3])].join(' ')+' cm /Sheet Do Q');
    }
    {
      let n=0;
      for(const layer of layers){
        const panel=layer.kind==='sheet'?null:g.panels.find(item=>item.panelId===layer.face);
        const box=panel?bounds(panel.pts):sheetBox;
        content.push('q '+opacityState(layer.opacity));
        clipRuns(panel?[panel.pts]:parsePath(g.fillPath));
        if(layer.kind==='text'&&font){
          const size=layer.fontSize*layer.scale*K;
          const cx=box[0]+box[2]*(.5+layer.x/100),cy=box[1]+box[3]*(.5+layer.y/100);
          const w=font.widthOfTextAtSize(layer.text,size);
          const [r,gg,b]=hexRgb(layer.color);
          content.push('q');place(cx,cy,layer.angle);
          content.push(r.toFixed(3)+' '+gg.toFixed(3)+' '+b.toFixed(3)+' rg BT '+fontKey+' '+size.toFixed(2)+' Tf 1 0 0 1 '+(-w/2).toFixed(2)+' 0 Tm '+font.encodeText(layer.text)+' Tj ET Q');
        }else if(layer.kind==='text'){
          const canvas=document.createElement('canvas'),scale=dpi/25.4;
          canvas.width=Math.max(1,Math.ceil(box[2]*scale));canvas.height=Math.max(1,Math.ceil(box[3]*scale));
          const c=canvas.getContext('2d');c.scale(scale,scale);
          paintText(c,{...layer,opacity:1},[0,0,box[2],box[3]]);
          const name='Text'+n++,img=await pdf.embedPng(canvas.toDataURL());
          page.node.setXObject(PDFName.of(name),img.ref);
          content.push([box[2]*K,0,0,box[3]*K,X(box[0]),Y(box[1]+box[3])].join(' ')+' cm /'+name+' Do');
        }else{
          const asset=p.assets.find(item=>item.id===layer.asset);
          if(!asset){content.push('Q');continue;}
          const bitmap=await loadImage(asset.src);
          const {cx,cy,width,height}=imagePlacement(bitmap,layer,box);
          const img=/^data:image\/png/.test(asset.src)?await pdf.embedPng(asset.src):await pdf.embedJpg(asset.src);
          const name='Im'+(n++);
          page.node.setXObject(PDFName.of(name),img.ref);
          content.push('q');place(cx,cy,layer.angle);
          content.push((width*K).toFixed(2)+' 0 0 '+(height*K).toFixed(2)+' '+(-width*K/2).toFixed(2)+' '+(-height*K/2).toFixed(2)+' cm /'+name+' Do Q');
        }
        content.push('Q');
      }
    }
    content.push('EMC Q');
  }
  stroke(cut,CUT,layerRef('Cut 裁切线'),false,false);
  stroke(crease,CREASE,layerRef('Crease 压痕线'),false,dashed);
  const [tx,ty,tr,tb]=f.trim;
  stroke([[[tx-bleed,ty-bleed],[tr+bleed,ty-bleed],[tr+bleed,tb+bleed],[tx-bleed,tb+bleed]]],MARK,layerRef('Bleed 出血框'),true,false);
  const marks=[];
  for(const [cx,cy,dx,dy] of [[tx,ty,-1,-1],[tr,ty,1,-1],[tr,tb,1,1],[tx,tb,-1,1]]){
    marks.push([[cx+dx*bleed,cy+dy*bleed],[cx+dx*(bleed+4),cy+dy*bleed]]);
    marks.push([[cx+dx*bleed,cy+dy*bleed],[cx+dx*bleed,cy+dy*(bleed+4)]]);
  }
  stroke(marks,MARK,layerRef('Marks 规准线'),false,false);

  page.node.addContentStream(ctx.register(ctx.flateStream(content.join('\n'))));
  page.node.normalizedEntries().Resources.set(PDFName.of('Properties'),ctx.obj(props));
  pdf.catalog.set(PDFName.of('OCProperties'),ctx.obj({OCGs:ctx.obj(ocgs),D:ctx.obj({Order:ctx.obj(ocgs),ON:ctx.obj(ocgs)})}));
  const box=(x0,y0,x1,y1)=>ctx.obj([X(x0),Y(y1),X(x1),Y(y0)]);
  page.node.set(PDFName.of('TrimBox'),box(tx,ty,tr,tb));
  page.node.set(PDFName.of('BleedBox'),box(tx-bleed,ty-bleed,tr+bleed,tb+bleed));
  pdf.setTitle(baseName(p)+' · 可编辑交付稿');
  pdf.setCreator('万盒开卷');
  pdf.setProducer('万盒开卷 pdf-lib');
  pdf.setCreationDate(new Date());
  const bytes=await pdf.save();
  download(new Blob([bytes],{type:ai?'application/illustrator':'application/pdf'}),baseName(p)+(ai?'-CorelDRAW.ai':'-CorelDRAW.pdf'));
  return {layers:ocgs.length,editableText:!!font,pageMm:[f.w,f.h]};
}

export async function exportPsd(p,scheme,{dpi=300}={}){
  const {g}=diePolylines(p);
  const f=sheetFrame(p,3);
  const scale=dpi/25.4;
  const W=Math.round(f.w*scale),H=Math.round(f.h*scale);
  const groups=[];
  const active=p.layers.filter(l=>!l.pending&&l.kind!=='mask');
  const sheetLayers=active.filter(l=>l.kind==='sheet');
  if(sheetLayers.length){
    const children=[];
    for(const layer of sheetLayers){
      const asset=p.assets.find(a=>a.id===layer.asset);
      if(!asset)continue;
      const bitmap=await loadImage(asset.src);
      const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
      const c=canvas.getContext('2d');
      const {cx,cy,width,height}=imagePlacement(bitmap,layer,[g.sbb[0],g.sbb[1],g.sbb[2]-g.sbb[0],g.sbb[3]-g.sbb[1]]);
      c.save();c.globalAlpha=layer.opacity;
      c.translate((cx-f.ox)*scale,(cy-f.oy)*scale);c.rotate(layer.angle*Math.PI/180);
      c.drawImage(bitmap,-width*scale/2,-height*scale/2,width*scale,height*scale);
      c.restore();
      children.push({name:layer.name||asset.name,hidden:!!layer.hidden,imageData:c.getImageData(0,0,W,H),left:0,top:0});
    }
    groups.push({name:'整张刀版图稿',opened:true,children});
  }
  const hasSheet=sheetLayers.some(l=>!l.hidden);
  const base=p.sample&&!hasSheet?(await atlas({...p,layers:[]},g,scheme,Math.ceil(Math.max(f.w,f.h)*scale))).color:null;
  for(const panel of g.panels){
    const face=panel.panelId;
    const [bx,by,bw,bh]=bounds(panel.pts);
    const pw=Math.max(1,Math.round(bw*scale)),ph=Math.max(1,Math.round(bh*scale));
    const left=Math.round((bx-f.ox)*scale),top=Math.round((by-f.oy)*scale);
    const children=[];
    const own=active.filter(l=>l.face===face);
    function surface(){
      const canvas=document.createElement('canvas');canvas.width=pw;canvas.height=ph;
      const c=canvas.getContext('2d');
      c.beginPath();
      panel.pts.forEach(([x,y],i)=>i?c.lineTo((x-bx)*scale,(y-by)*scale):c.moveTo((x-bx)*scale,(y-by)*scale));
      c.closePath();c.clip();return c;
    }
    const useSample=base&&!own.some(l=>!l.hidden);
    if(!hasSheet){
      const c=surface();
      if(useSample){
        const sx=base.width/(g.sbb[2]-g.sbb[0]),sy=base.height/(g.sbb[3]-g.sbb[1]);
        c.drawImage(base,(bx-g.sbb[0])*sx,(by-g.sbb[1])*sy,bw*sx,bh*sy,0,0,pw,ph);
      }else{c.fillStyle=scheme.paper==='white'?'#e5e4d8':'#b49568';c.fillRect(0,0,pw,ph);}
      children.push({name:useSample?'示例图稿':'纸色',left,top,imageData:c.getImageData(0,0,pw,ph)});
    }
    for(const layer of own){
      const c=surface();
      if(layer.kind==='text'){
        c.save();c.scale(scale,scale);paintText(c,layer,[0,0,bw,bh]);c.restore();
        children.push({name:layer.name||layer.text||'文字',hidden:!!layer.hidden,imageData:c.getImageData(0,0,pw,ph),left,top});
      }else{
        const asset=p.assets.find(a=>a.id===layer.asset);
        if(!asset)continue;
        const bitmap=await loadImage(asset.src);
        const {cx,cy,width,height}=imagePlacement(bitmap,layer,[bx,by,bw,bh]);
        c.save();c.globalAlpha=layer.opacity;
        c.translate((cx-bx)*scale,(cy-by)*scale);c.rotate(layer.angle*Math.PI/180);
        c.drawImage(bitmap,-width*scale/2,-height*scale/2,width*scale,height*scale);
        c.restore();
        children.push({name:layer.reference?'原稿对照':layer.name||asset.name,hidden:!!layer.hidden,protected:layer.reference?{transparency:true,position:true,composite:true}:undefined,imageData:c.getImageData(0,0,pw,ph),left,top});
      }
    }
    if(!children.length)children.push({name:'盒面图稿',left,top});
    groups.push({name:faceName(face),opened:true,children});
  }
  const bytes=writePsdUint8Array({width:W,height:H,children:groups},{});
  download(new Blob([bytes],{type:'image/vnd.adobe.photoshop'}),baseName(p)+'-分层.psd');
  return {groups:g.panels.length,width:W,height:H};
}

export async function exportGlb(p,scheme,{pose='闭合'}={}){
  const g=geometry(p);
  const {L,W,H,glue}=g.params,t=g.t;
  const maps=await atlas(p,g,scheme,2200);
  const face=new T.MeshPhysicalMaterial({
    map:new T.CanvasTexture(maps.color),metalnessMap:new T.CanvasTexture(maps.metal),
    clearcoatMap:maps.hasUv?new T.CanvasTexture(maps.uv):null,
    metalness:scheme.foil?.92:0,roughness:scheme.matte?.72:(scheme.paper==='white'?.52:.91),
    clearcoat:maps.hasUv?1:(scheme.matte?.16:0),clearcoatRoughness:maps.hasUv?.08:.8,side:T.DoubleSide
  });
  face.map.colorSpace=T.SRGBColorSpace;
  face.color.set(scheme.paper==='kraft'?'#e4c79e':'#ffffff');
  const core=new T.MeshStandardMaterial({color:0xb4a68c,roughness:.95});
  const value=pose==='展开'?0:pose==='开盒'?({lidbase:88,fullcap:88,drawer:90,sleeve:75}[p.tpl]??110):100;
  let root,pack=null,folder=null,pieces=null;
  if(g.tree||g.pacxio){pack=g.pacxio?pacxioFold(g,face):packFold(g,face);root=pack.root;pack.pose(value);}
  else{
    const renderTpl=g.params?.tpl||p.tpl;
    pieces=makePieces(renderTpl,L,W,H,t,glue);
    if(renderTpl==='drawer')Object.assign(pieces[0],{sign:-1,flip:true,lift:H});
    pieces.forEach(x=>setPanelIds(x.tree,g.panels));
    folder=new Folder(T,g.sbb);folder._dims={L,W,H,t};
    root=folder.build(pieces,t,face,core);
    folder.applyFold(pieces,value);
  }
  root.updateMatrixWorld(true);
  root.scale.setScalar(0.001);
  root.name=baseName(p);
  const buffer=await new Promise((resolve,reject)=>new GLTFExporter().parse(root,resolve,reject,{binary:true}));
  root.traverse(m=>{m.geometry?.dispose();});
  face.map.dispose();face.metalnessMap.dispose();face.clearcoatMap?.dispose();face.dispose();core.dispose();
  download(new Blob([buffer],{type:'model/gltf-binary'}),baseName(p)+'-'+pose+'.glb');
  return {bytes:buffer.byteLength};
}

function setPanelIds(node,panels){
  const panel=panels.find(p=>bounds(p.pts).every((v,i)=>Math.abs(v-node.uv[i])<0.02));
  if(panel)node.panelId=panel.panelId;
  else if(node.shape==='disc')node.panelId=node.attach==='t'?'tube-top':'tube-bottom';
  else if(panels.some(p=>p.panelId==='tube-body')&&panels.length===3)node.panelId='tube-body';
  for(const kid of node.kids||[])setPanelIds(kid,panels);
}

export function exportProject(p){
  download(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}),baseName(p)+'-盒谱工程.json');
}

export async function importProject(file){
  if(file.size>64*1024*1024)throw Error('工程文件请控制在 64 MB 以内。');
  const project=JSON.parse(await file.text());
  if(typeof project?.tpl==='string')await loadStructure(project.tpl);
  return validate(project);
}

function baseName(p){return (p.title||boxes[p.tpl]?.name||'盒谱').replace(/[\\/:*?"<>|]/g,'-');}
function hexRgb(hex){
  const m=/^#?([0-9a-f]{6})$/i.exec(hex||'#22303a');
  const n=parseInt(m?m[1]:'22303a',16);
  return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];
}
