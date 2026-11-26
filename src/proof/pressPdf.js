import {PDFDocument,PDFName,PDFString} from 'pdf-lib';
import {instantiate,TYPE_RGB_8,TYPE_CMYK_8} from 'lcms-wasm';
import wasm from 'lcms-wasm/dist/lcms.wasm?url';
import {dielineSvg} from './dielineExport.js';
import {geometry,download} from './project.js';

let engine;
async function pixels(project,width,height){
  const svg=await dielineSvg(project,{...project.schemes[1],foil:false},false);
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  try{
    const image=new Image();image.src=url;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,width,height);
    return ctx.getImageData(0,0,width,height).data;
  }finally{URL.revokeObjectURL(url);}
}

export async function pressPdf(p,profile,plate){
  const [x,y,right,bottom]=geometry(p).sbb;
  const mmW=right-x+6,mmH=bottom-y+6;
  const factor=Math.min(300/25.4,4000/Math.max(mmW,mmH));
  const w=Math.round(mmW*factor),h=Math.round(mmH*factor);
  const pdf=await PDFDocument.create(),ctx=pdf.context;
  const register=object=>ctx.register(object);
  let bytes,space;
  if(plate){
    const layers=p.layers.filter(l=>l.finish===plate&&!l.pending&&!l.hidden);
    if(!layers.length)throw Error('请先为图层指定此工艺。');
    const rgba=await pixels({...p,sample:false,layers},w,h);
    bytes=new Uint8Array(w*h);
    for(let i=0;i<bytes.length;i++)bytes[i]=rgba[4*i+3];
    space=ctx.obj(['Separation',plate,'DeviceCMYK',register(ctx.obj({FunctionType:2,Domain:[0,1],C0:[0,0,0,0],C1:[0,0,0,1],N:1}))]);
  }else{
    if(!profile||profile.size>16*1024*1024)throw Error('请选择 16 MB 以内的 CMYK ICC。');
    const data=new Uint8Array(await profile.arrayBuffer());
    const cms=await (engine??=instantiate({locateFile:()=>wasm}));
    const dst=cms.cmsOpenProfileFromMem(data,data.length);
    if(!dst)throw Error('无法读取 ICC 文件。');
    let src,transform;
    try{
      if(cms.cmsGetColorSpaceASCII(dst).trim()!=='CMYK')throw Error('输出配置须为 CMYK。');
      src=cms.cmsCreate_sRGBProfile();
      transform=cms.cmsCreateTransform(src,TYPE_RGB_8,dst,TYPE_CMYK_8,1,0);
      if(!transform)throw Error('ICC 转换建立失败。');
      const rgba=await pixels(p,w,h);
      bytes=new Uint8Array(w*h*4);
      for(let start=0;start<w*h;start+=32768){
        const count=Math.min(32768,w*h-start);
        const rgb=new Uint8Array(count*3);
        for(let i=0;i<count;i++){
          const offset=(start+i)*4,alpha=rgba[offset+3]/255;
          for(let c=0;c<3;c++)rgb[i*3+c]=Math.round(rgba[offset+c]*alpha+255*(1-alpha));
        }
        bytes.set(cms.cmsDoTransform(transform,rgb,count),start*4);
      }
      const icc=register(ctx.flateStream(data,{N:4,Alternate:'DeviceCMYK'}));
      space=ctx.obj(['ICCBased',icc]);
      pdf.catalog.set(PDFName.of('OutputIntents'),ctx.obj([register(ctx.obj({Type:'OutputIntent',S:'GTS_PDFX',DestOutputProfile:icc,OutputConditionIdentifier:PDFString.of('User CMYK profile')}))]));
    }finally{if(transform)cms.cmsDeleteTransform(transform);if(src)cms.cmsCloseProfile(src);cms.cmsCloseProfile(dst);}
  }
  const image=register(ctx.flateStream(bytes,{Type:'XObject',Subtype:'Image',Width:w,Height:h,BitsPerComponent:8,ColorSpace:space}));
  const page=pdf.addPage([mmW*72/25.4,mmH*72/25.4]);
  page.node.setXObject(PDFName.of('Artwork'),image);
  page.node.addContentStream(register(ctx.flateStream('q '+page.getWidth()+' 0 0 '+page.getHeight()+' 0 0 cm /Artwork Do Q')));
  download(new Blob([await pdf.save()],{type:'application/pdf'}),p.title+'-'+(plate||'CMYK')+'.pdf');
}
