import {vectorText} from './textObject.js';
import {atlas,imagePlacement,loadImage} from './atlas.js';
import {bounds,boxes,download,geometry} from './project.js';

export async function dielineSvg(p,scheme,includeLines=true,artwork=true){
  const g=geometry(p);
  const [x,y,right,bottom]=g.sbb;
  const w=right-x,h=bottom-y,margin=3;
  const layers=artwork?p.layers.filter(layer=>!layer.pending&&!layer.hidden&&layer.kind!=='mask'):[];
  const clips=['<clipPath id="box-outline"><path d="'+g.fillPath+'"/></clipPath>'];
  let art='';

  if(artwork&&p.sample){
    const {color}=await atlas(p,g,scheme,3000);
    art='<image x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" preserveAspectRatio="none" clip-path="url(#box-outline)" xlink:href="'+color.toDataURL()+'"/>';
  }else if(artwork){
    const images=await Promise.all(layers.map(async (layer,index)=>{
      const panel=g.panels.find(item=>item.panelId===layer.face);
      const box=panel?bounds(panel.pts):[x,y,w,h];
      const clip=panel?'face-'+index:'box-outline';
      if(panel)clips.push('<clipPath id="'+clip+'"><path clip-rule="evenodd" d="'+(panel.path||'M'+panel.pts.join('L')+'Z')+'"/></clipPath>');
      if(layer.kind==='text')return '<g clip-path="url(#'+clip+')">'+vectorText(layer,box)+'</g>';
      const asset=p.assets.find(item=>item.id===layer.asset);
      const bitmap=await loadImage(asset.src);
      const {cx,cy,width,height}=imagePlacement(bitmap,layer,box);
      return '<g clip-path="url(#'+clip+')"><image x="'+(-width/2)+'" y="'+(-height/2)+'" width="'+width+'" height="'+height+'" opacity="'+layer.opacity+'" transform="translate('+cx+' '+cy+') rotate('+layer.angle+')" xlink:href="'+asset.src+'"/></g>';
    }));
    art=images.join('\n');
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="'+(w+2*margin)+'mm" height="'+(h+2*margin)+'mm" viewBox="'+[x-margin,y-margin,w+2*margin,h+2*margin].join(' ')+'">',
    artwork&&'<defs>'+clips.join('\n')+'</defs>',
    art&&'<g id="Artwork">'+art+'</g>',
    includeLines&&'<g id="Cut-lines"><path d="'+g.cutPath+'" fill="none" stroke="#252d2c" stroke-width=".25"/></g>',
    includeLines&&'<g id="Fold-lines"><path d="'+g.creasePath+'" fill="none" stroke="#5B7186" stroke-width=".25" stroke-dasharray="3 2"/></g>',
    ...[['Perf-lines',g.perfPath],['Partial-cut',g.partialPath],['Reverse-crease',g.reversePath]].filter(([,d])=>includeLines&&d).map(([id,d])=>'<path id="'+id+'" d="'+d+'" fill="none" stroke="#905c35" stroke-width=".25"/>'),
    '</svg>'
  ].filter(Boolean).join('\n');
}
export async function exportDieline(p,scheme){
  const svg=await dielineSvg(p,scheme);
  download(new Blob([svg],{type:'image/svg+xml'}),'万盒开卷-'+boxes[p.tpl].name+'-展开图.svg');
}
