const tags=new Set('svg g path rect circle ellipse line polygon polyline title desc'.split(' '));
const attributes=new Set('xmlns viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points fill stroke stroke-width fill-rule stroke-linecap stroke-linejoin opacity transform version id'.split(' '));

export async function logoAsset(file){
  if(file.size>2*1024*1024)throw Error('请使用 2 MB 以内的矢量 Logo。');
  const doc=new DOMParser().parseFromString(await file.text(),'image/svg+xml');
  if(doc.documentElement.localName!=='svg')throw Error('SVG 文件无效。');
  for(const el of doc.querySelectorAll('*')){
    if(!tags.has(el.localName)||el.namespaceURI!=='http://www.w3.org/2000/svg')throw Error('请将 Logo 转曲并导出为纯色 SVG 路径。');
    for(const attr of [...el.attributes]){
      if(!attributes.has(attr.name))el.removeAttribute(attr.name);
      else if(['stroke','fill'].includes(attr.name)&&!/^(none|#[a-f\d]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\))$/i.test(attr.value))throw Error('请使用纯色填充的 SVG。');
    }
  }
  const xml=new XMLSerializer().serializeToString(doc);
  const bytes=new TextEncoder().encode(xml);
  let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {id:crypto.randomUUID(),name:file.name,src:'data:image/svg+xml;base64,'+btoa(binary)};
}
