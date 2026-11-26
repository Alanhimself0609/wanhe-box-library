import {pacxioBoxes,pacxioGeometry} from './pacxio.js';
import {packBoxes,packGeometry} from './packbox.js';
import {prismSides} from '../dieline/templates.js';
import {geomOf} from '../dieline/geom.js';

export const boxes = {
  ...packBoxes, ...pacxioBoxes,
  lidbase: {name:'天地盖', code:'TDG', use:'茶礼、精品礼赠', desc:'盖与底盒分离，适合在宽幅盖面展示主图。', hero:'lid-top', size:[240,160,65], limits:[[60,480],[45,360],[20,160]]},
  drawer: {name:'抽屉盒', code:'DRW', use:'首饰、小件套装', desc:'外套包住内托，抽出时可以检查内外两层图稿。', hero:'sleeve-top', size:[200,100,48], limits:[[60,420],[40,280],[20,130]]},
  ste: {name:'直插口盒', code:'STE', use:'茶罐、日用零售', desc:'一片纸板折成盒身，正背与侧面沿折线连续。', hero:'front', size:[90,55,150], limits:[[30,320],[25,220],[35,360]]},
  mailer: {name:'飞机盒', use:'电商寄送、品牌套装', hero:'mailer-lid', size:[240,160,60], limits:[[80,500],[55,360],[20,150]]},
  cyl: {name:'圆筒盒', use:'茶叶、香氛', hero:'tube-body', size:[86,86,150], limits:[[35,200],[35,200],[30,320]]},
  hex: {name:'六棱盒', use:'糖果、节日礼赠', hero:'tube-body', size:[90,45,110], limits:[[40,240],[20,120],[25,300]]},
  sleeve:{name:'双开口纸套',use:'皂盒外套、礼品腰封',hero:'sleeve-top',size:[120,80,35],limits:[[30,400],[25,240],[10,120]]},
  fullcap:{name:'全盖式天地盖',use:'深盖茶礼、收藏礼盒',hero:'lid-top',size:[220,140,75],limits:[[60,480],[45,360],[20,160]]},
  tri:{name:'三棱盒',use:'糖果条、笔具',hero:'tube-body',size:[69,60,160],limits:[[10,500],[20,120],[25,300]]},
  pent:{name:'五棱盒',use:'香氛、小件礼赠',hero:'tube-body',size:[82,48,105],limits:[[10,500],[20,120],[25,300]]},
  oct:{name:'八棱盒',use:'茶罐、节庆礼品',hero:'tube-body',size:[91,35,90],limits:[[10,500],[20,120],[25,300]]},
  tray: {name:'敞口纸托',use:'糕点、展示托盘',hero:'base-bottom',size:[180,120,35],limits:[[60,420],[40,280],[15,100]]},
  rte: {name:'反插口盒', use:'护肤品、小件零售', hero:'front', size:[65,40,120], limits:[[30,320],[25,220],[35,360]]},
  'tall-wine-tube': {name:'细长酒瓶香薰圆筒', use:'红酒、无火香薰、长条茶叶', hero:'tube-body', size:[92,92,260], limits:[[50,200],[50,200],[120,400]]},
  'flat-tin-cyl': {name:'扁圆茶叶月饼圆盒', use:'散茶、月饼、手工曲奇、面霜', hero:'tube-body', size:[135,135,65], limits:[[60,260],[60,260],[20,160]]},
  'diamond-oct-box': {name:'八角精品茶叶礼盒', use:'高端茶叶、月饼、节日礼盒', hero:'tube-body', size:[130,54,75], limits:[[60,240],[20,120],[25,200]]}
};
export const TPL_ALIAS = {'tall-wine-tube':'cyl','flat-tin-cyl':'cyl','diamond-oct-box':'oct'};
export function sizeFields(id){
  const tpl=TPL_ALIAS[id]||id;
  if(tpl==='cyl')return [[0,'直径'],[2,'高']];
  if(prismSides[tpl])return [[1,'底面边长'],[2,'高']];
  return [[0,'长'],[1,'宽'],[2,'高']];
}
export function sizeLabel(id,size){
  const tpl=TPL_ALIAS[id]||id;
  if(tpl==='cyl')return '直径 '+size[0]+' × 高 '+size[2];
  if(prismSides[tpl])return '边长 '+size[1]+' × 高 '+size[2];
  return dimensions(size);
}
export const papers={white:'细纹白卡',kraft:'本色牛皮纸'};
export const baseTransform={fit:'contain',scale:1,x:0,y:0,angle:0,opacity:1};
export const initialCamera={yaw:0.60,pitch:0.57,zoom:1};
export const sample=()=>({format:'heyang',version:1,templateVersion:1,title:'青岚 · 山茶礼盒',tpl:'lidbase',size:[240,160,65],sample:true,assets:[],layers:[],schemes:[{paper:'white',matte:true,foil:false},{paper:'white',matte:true,foil:true}],camera:{...initialCamera}});
export const dimensions=s=>s.join(' × ');
export const validSize=(t,s)=>Array.isArray(s)&&s.length===3&&(!boxes[t].specs||boxes[t].specs.some(v=>v.every((n,i)=>n===s[i])))&&s.every((n,i)=>Number.isFinite(n)&&n>=boxes[t].limits[i][0]&&n<=boxes[t].limits[i][1]);
export function geometry(p){
  // Inputs are external extents. Deduct the covering walls and the assembly allowance used by the upstream dieline.
  const t=['ste','rte'].includes(p.tpl)?0.45:0.9;
  const [l,w,h]=p.size;
  const [L,W,H]=['lidbase','fullcap'].includes(p.tpl)?[l-4*t-1,w-4*t-1,h-3*t+.05]:p.tpl==='drawer'?[l-2*t,w-5*t,h-4*t]:[l-2*t,w-2*t,h-2*t];
  const tpl=TPL_ALIAS[p.tpl]||p.tpl;
  const params={tpl,L,W:prismSides[tpl]?w:W,H,glue:14,bleed:3};
  const base=boxes[p.tpl].specs?pacxioGeometry(p.tpl,p.size):Object.hasOwn(packBoxes,p.tpl)?packGeometry(p.tpl,p.size):geomOf(params,t);
  // geomOf memoises its result; overriding dieline paths must not leak into other projects.
  const g=p.dieLines?{...base}:base;
  if(p.dieLines){
    g.cutPath=p.dieLines.filter(line=>line.role==='cut').map(line=>line.d).join(' ');
    g.creasePath=p.dieLines.filter(line=>line.role==='fold').map(line=>line.d).join(' ');
  }
  return {...g,params,t};
}
export function bounds(pts){const x=pts.map(p=>p[0]),y=pts.map(p=>p[1]);return [Math.min(...x),Math.min(...y),Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y)];}
export function faceName(id){
  if(id?.includes(':')){const [part,face]=id.split(':');const labels={front:'正面',back:'背面',base:'底面',side_a:'左侧',side_b:'右侧',glue:'糊口',handle_front:'前提手',handle_back:'后提手',roof_front:'前斜顶',roof_back:'后斜顶'};return ({main:'',base:'底盒 · ',lid:'盒盖 · ',body:'盒身 · ',cap:'上盖 · ',lower_cap:'下盖 · '}[part]||'')+(labels[face]||face.split('_').map(word=>({top:'上',btm:'下',lid:'盖片',base:'底面',front:'前',back:'后',side:'侧',a:'A',b:'B',c:'C',sa:'侧 A',sb:'侧 B',ta:'上 A',tb:'上 B',fa:'前 A',fb:'前 B',ba:'后 A',bb:'后 B',roof:'斜顶',rim:'翻边',corner:'角片',ear:'耳片',bevel:'斜角',dust:'防尘翼',inner:'内盖',in:'内壁',wall:'壁',wing:'折翼',tab:'插片',tuck:'插舌',lock:'锁舌',hook:'锁钩',r:'回折',display:'展示板',hanger:'挂板',end:'端翼',glue:'糊口'}[word]||word)).join(''));}
  if(id?.includes('flap-'))return (id.includes('bottom')?'底部':'顶部')+({'front':'前','back':'后','left':'左','right':'右'}[id.split('-').pop()]||'')+'折翼';
  if(id==='glue'||id?.startsWith('glue-'))return '粘合片'+id.slice(4);
  if(id?.startsWith('tube-face-'))return '侧面 '+(Number(id.slice(10))+1);
  const special={'tube-top':'筒盖','tube-bottom':'筒底','tube-body':'筒身主面','mailer-lid':'翻盖','mailer-front':'前壁','mailer-bottom':'盒底','mailer-back':'后壁','mailer-wall-left':'左侧壁','mailer-wall-right':'右侧壁','lid-top':'盒盖主面','base-bottom':'盒底','drawer-bottom':'内托底面','sleeve-top':'外套主面','sleeve-bottom':'外套底面',front:'盒身正面',back:'盒身背面',top:'顶盖',bottom:'底盖','roof-front':'前斜顶','roof-back':'后斜顶','tab-hang':'吊挂背板','tab-handle':'前提手','tab-handle-2':'后提手','inner-neck':'内围框 · 前','inner-neck-2':'内围框 · 左','inner-neck-3':'内围框 · 后','inner-neck-4':'内围框 · 右','inner-rim':'回折内壁 · 左','inner-rim-2':'回折内壁 · 右','inner-rim-3':'回折内壁 · 后','inner-rim-4':'回折内壁 · 前','inner-drawer':'内盒后壁','divider-x':'内格 · 纵向隔板','divider-z':'内格 · 横向隔板','roof-left':'左斜顶','roof-right':'右斜顶'};
  if(special[id])return special[id];
  const prefix={lid:'盒盖',base:'底盒',drawer:'内托',sleeve:'外套',side:'盒身'}[id?.split('-')[0]]||'';
  return prefix+({left:'左侧',right:'右侧',front:'前侧',back:'后侧'}[id?.split('-').pop()]||'盒面');
}
export function faceUprightAngle(tpl,panelId){
  if(['lid-back','base-back','drawer-back'].includes(panelId))return 180;
  if(['lid-left','base-right','drawer-right'].includes(panelId))return 90;
  if(['lid-right','base-left','drawer-left'].includes(panelId))return 270;
  return 0;
}
export function replaceBox(p,tpl){
  if(tpl===p.tpl)return p;
  const size=validSize(tpl,p.size)?p.size:boxes[tpl].size;
  const migratable=[p.tpl,tpl].every(id=>id==='drawer'||id==='lidbase');
  const layers=p.layers.map(l=>{
    if(migratable&&!l.pending&&l.kind==='face'&&l.face===boxes[p.tpl].hero){
      return {...l,face:boxes[tpl].hero,angle:l.angle+(tpl==='drawer'?-90:90),review:true};
    }
    return {...l,pending:true,review:true};
  });
  return {...p,tpl,size,layers};
}
export const describe=s=>[papers[s.paper],s.matte?'哑膜':'原纸',s.foil?'局部烫金':'无烫金'].join(' · ');
export function validate(p){
  const fail=()=>{throw Error('工程格式或参数无效，请选择盒样导出的工程文件。');};
  if(!p||p.format!=='heyang'||p.version!==1||p.templateVersion!==1||!Object.hasOwn(boxes,p.tpl)||!validSize(p.tpl,p.size)||typeof p.title!=='string'||typeof p.sample!=='boolean'||!Array.isArray(p.assets)||!Array.isArray(p.layers)||!Array.isArray(p.schemes)||p.schemes.length!==2)fail();
  const ids=new Set();
  for(const a of p.assets){if(typeof a?.id!=='string'||ids.has(a.id)||typeof a.name!=='string'||!/^data:image\/(png|jpeg|svg\+xml);base64,/.test(a.src))fail();ids.add(a.id);}
  const faces=geometry(p).panels.map(f=>f.panelId);
  for(const l of p.layers){if(!l||(l.kind==='text'?(typeof l.text!=='string'||l.text.length>240||!Number.isFinite(l.fontSize)||l.fontSize<1||l.fontSize>100||!/^#[0-9a-f]{6}$/i.test(l.color)):!ids.has(l.asset))||!['mask','sheet','face','text'].includes(l.kind)||!['contain','cover'].includes(l.fit)||(!l.pending&&l.kind!=='sheet'&&!faces.includes(l.face))||!['scale','x','y','angle','opacity'].every(k=>Number.isFinite(l[k]))||l.scale<=0||l.scale>10||l.opacity<0||l.opacity>1)fail();}
  for(const s of p.schemes){if(!s||!Object.hasOwn(papers,s.paper)||typeof s.matte!=='boolean'||typeof s.foil!=='boolean')fail();}
  if(!p.camera||!['yaw','pitch','zoom'].every(k=>Number.isFinite(p.camera[k]))||p.camera.zoom<0.45||p.camera.zoom>2.5)fail();
  return p;
}
let connection;
function db(){return connection??=new Promise((resolve,reject)=>{const r=indexedDB.open('heyang-workbench',1);r.onupgradeneeded=()=>r.result.createObjectStore('drafts');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
export async function draft(read,p,key='current'){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('drafts',read?'readonly':'readwrite');const s=tx.objectStore('drafts');const q=read?s.get(key):s.put(p,key);tx.oncomplete=()=>resolve(q.result);tx.onabort=tx.onerror=()=>reject(tx.error);});}
export async function removeDraft(key){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('drafts','readwrite');tx.objectStore('drafts').delete(key);tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(tx.error);});}
export function download(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}

export async function localWorks(){
  const database=await db();
  return new Promise((resolve,reject)=>{
    const transaction=database.transaction('drafts','readonly');
    const request=transaction.objectStore('drafts').openCursor(IDBKeyRange.bound('mockup/','mockup/\uffff'));
    const works=[];
    request.onsuccess=()=>{
      const cursor=request.result;
      if(!cursor)return;
      const project=cursor.value;
      const box=boxes[project?.tpl];
      const [template,copy]=cursor.key.slice('mockup/'.length).split('/');
      if(box&&template===project.tpl&&(copy||project.layers?.some(layer=>!layer.pending)||project.size?.some((value,index)=>value!==box.size[index]))){
        works.push({
          path:cursor.key.slice('mockup/'.length),
          tpl:template,
          title:project.title,
          size:project.size,
          updatedAt:project.updatedAt||0,
          preview:project.workPreview
        });
      }
      cursor.continue();
    };
    transaction.oncomplete=()=>resolve(works.sort((a,b)=>b.updatedAt-a.updatedAt));
    transaction.onerror=transaction.onabort=()=>reject(transaction.error);
  });
}

const LAST_SESSION_KEY='heyang.lastSession';
function emitSessionChange(){try{window.dispatchEvent(new Event('heyang-session-change'));}catch{}}
export function readLastSession(){
  try{
    const raw=localStorage.getItem(LAST_SESSION_KEY);
    if(!raw)return null;
    const data=JSON.parse(raw);
    if(!data||typeof data.path!=='string'||!data.path)return null;
    const tpl=data.tpl||data.path.split('/')[0];
    if(!Object.hasOwn(boxes,tpl))return null;
    return {...data,tpl};
  }catch{return null;}
}
export function saveLastSession(info){
  if(!info?.path||!Object.hasOwn(boxes,info.tpl||info.path.split('/')[0]))return;
  const next={
    path:info.path,
    tpl:info.tpl||info.path.split('/')[0],
    title:String(info.title||''),
    size:Array.isArray(info.size)?info.size:undefined,
    face:info.face||null,
    editingFace:Boolean(info.editingFace),
    net:info.net!==false,
    updatedAt:info.updatedAt||Date.now(),
    wasEditing:info.wasEditing!==false
  };
  try{
    localStorage.setItem(LAST_SESSION_KEY,JSON.stringify(next));
    emitSessionChange();
  }catch{}
}
export function markSessionClosedCleanly(){
  const current=readLastSession();
  if(!current||current.wasEditing===false)return;
  try{
    localStorage.setItem(LAST_SESSION_KEY,JSON.stringify({...current,wasEditing:false}));
    emitSessionChange();
  }catch{}
}
export function clearLastSession(matchPath){
  try{
    if(matchPath){
      const current=readLastSession();
      if(!current||current.path!==matchPath)return;
    }
    localStorage.removeItem(LAST_SESSION_KEY);
    emitSessionChange();
  }catch{}
}
