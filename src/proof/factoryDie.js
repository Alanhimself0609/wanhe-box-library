import paper from 'paper/dist/paper-core';
import {geometry} from './project.js';

// Accept only geometric paths. Imported SVG markup never enters the page.
export function factoryDie(source,p){
  const xml=new DOMParser().parseFromString(source,'image/svg+xml');
  const svg=xml.documentElement;
  const mm=name=>{
    const match=/^([\d.]+)\s*mm$/.exec(svg.getAttribute(name)||'');
    return match?Number(match[1]):NaN;
  };
  const [vx,vy,vw,vh]=(svg.getAttribute('viewBox')||'').trim().split(/[ ,]+/).map(Number);
  const scale=mm('width')/vw;
  if(svg.localName!=='svg'||![vx,vy,vw,vh,scale].every(Number.isFinite)||!(scale>0)||Math.abs(mm('height')/vh-scale)>1e-5||!Number.isFinite(mm('height')))throw Error('请导出带毫米宽高与等比例 viewBox 的 SVG。');
  const scope=new paper.PaperScope();
  scope.setup(new scope.Size(1,1));
  try{
    const lines=[];
    for(const node of svg.querySelectorAll('path')){
      if(node.closest('defs,clipPath,mask,#Artwork'))continue;
      if(node.closest('[transform]'))throw Error('请先在原文件中应用对象变换，再导出刀线。');
      const path=new scope.CompoundPath(node.getAttribute('d'));
      path.scale(scale,new scope.Point(0,0));
      const label=[node.id,node.parentElement?.id,node.getAttribute('stroke')].filter(Boolean).join(' · ');
      lines.push({d:path.pathData,label:label||'路径 '+(lines.length+1),role:/fold|crease|折|压/i.test(label)?'fold':'cut',bounds:[path.bounds.left,path.bounds.top,path.bounds.right,path.bounds.bottom]});
    }
    if(!lines.length)throw Error('未找到刀线路径，请先将线条转换为路径。');
    const [left,top,right,bottom]=geometry(p).sbb;
    const x=Math.min(...lines.map(l=>l.bounds[0])),y=Math.min(...lines.map(l=>l.bounds[1]));
    if(Math.abs(Math.max(...lines.map(l=>l.bounds[2]))-x-(right-left))>1||Math.abs(Math.max(...lines.map(l=>l.bounds[3]))-y-(bottom-top))>1)throw Error('刀版外框与当前模板不符，请先选相同结构并调整尺寸（允许 1 mm 误差）。');
    return lines.map(line=>{
      const path=new scope.CompoundPath(line.d);
      path.translate(new scope.Point(left-x,top-y));
      return {d:path.pathData,role:line.role,label:line.label};
    });
  }finally{scope.project.remove();}
}
