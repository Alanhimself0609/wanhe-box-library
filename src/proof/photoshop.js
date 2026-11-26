export function isPsd(file){
  return /\.psd$/i.test(file.name);
}

export async function readPhotoshopPreview(file){
  const header=new DataView(await file.slice(0,26).arrayBuffer());
  if(header.byteLength<26||header.getUint32(0)!==0x38425053||header.getUint16(4)!==1){
    throw Error('请选择有效的 Photoshop PSD 文件。');
  }
  const height=header.getUint32(14),width=header.getUint32(18);
  if(!width||!height||width>8192||height>8192||width*height>16000000){
    throw Error('PSD 预览限 1600 万像素，单边最长 8192 像素。');
  }
  if(header.getUint16(22)!==8||header.getUint16(24)!==3){
    throw Error('请选择 RGB、8 位的 PSD，或从 Photoshop 导出 PNG 后导入。');
  }

  const {readPsd}=await import('ag-psd');
  let preview;
  try{
    const psd=readPsd(await file.arrayBuffer(),{
      skipLayerImageData:true,
      skipThumbnail:true
    });
    preview=psd.canvas;
  }catch{
    throw Error('PSD 合成预览读取失败，请用 Photoshop 启用「最大兼容性」另存后重试。');
  }
  if(!preview)throw Error('此 PSD 没有合成预览，请用 Photoshop 启用「最大兼容性」另存后重试。');
  return preview.toDataURL('image/png');
}
