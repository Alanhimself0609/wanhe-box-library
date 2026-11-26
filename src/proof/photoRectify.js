export function isRectangularFace(points) {
  if (points.length !== 4) return false;
  return points.every(([x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % 4];
    return (Math.abs(x - nextX) < 0.001) !== (Math.abs(y - nextY) < 0.001);
  });
}

// Inverse-map the output rectangle onto the source photo quadrilateral.
export function rectifyPhoto(image, corners, ratio) {
  if (!image?.naturalWidth || !image?.naturalHeight) {
    throw Error('图片正在加载，请稍后再试。');
  }
  const full =
    Math.abs(corners[0].x) < 1e-4 && Math.abs(corners[0].y) < 1e-4 &&
    Math.abs(corners[1].x - 1) < 1e-4 && Math.abs(corners[1].y) < 1e-4 &&
    Math.abs(corners[2].x - 1) < 1e-4 && Math.abs(corners[2].y - 1) < 1e-4 &&
    Math.abs(corners[3].x) < 1e-4 && Math.abs(corners[3].y - 1) < 1e-4;
  if (full) {
    const longEdge = Math.max(image.naturalWidth, image.naturalHeight);
    const scale = Math.min(1, 1800 / longEdge);
    const output = document.createElement('canvas');
    output.width = Math.max(1, Math.round(image.naturalWidth * scale));
    output.height = Math.max(1, Math.round(image.naturalHeight * scale));
    output.getContext('2d').drawImage(image, 0, 0, output.width, output.height);
    return output.toDataURL('image/png');
  }
  const cross = (a, b, c) => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  if (!corners.every((a, i) => cross(a, corners[(i+1)%4], corners[(i+2)%4]) > 0.0005)) {
    throw Error('请按左上、右上、右下、左下定位四角，并保留足够的盒面面积。');
  }
  const longEdge = Math.max(image.naturalWidth, image.naturalHeight);
  const source = document.createElement('canvas');
  source.width = Math.max(1, Math.round(image.naturalWidth * Math.min(1, 2400 / longEdge)));
  source.height = Math.max(1, Math.round(image.naturalHeight * Math.min(1, 2400 / longEdge)));
  const context = source.getContext('2d', {willReadFrequently:true});
  context.drawImage(image, 0, 0, source.width, source.height);
  const pixels = context.getImageData(0, 0, source.width, source.height).data;
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]] = corners.map(({x,y}) => [x*(source.width-1),y*(source.height-1)]);
  const dx1=x1-x2, dx2=x3-x2, dx3=x0-x1+x2-x3;
  const dy1=y1-y2, dy2=y3-y2, dy3=y0-y1+y2-y3;
  const determinant=dx1*dy2-dx2*dy1;
  const g=(dx3*dy2-dx2*dy3)/determinant, h=(dx1*dy3-dx3*dy1)/determinant;
  const a=x1-x0+g*x1, b=x3-x0+h*x3, d=y1-y0+g*y1, e=y3-y0+h*y3;
  const distance=(i,j)=>Math.hypot((corners[i].x-corners[j].x)*source.width,(corners[i].y-corners[j].y)*source.height);
  const edge=Math.min(1800,Math.max(distance(0,1),distance(1,2),distance(2,3),distance(3,0)));
  const output=document.createElement('canvas');
  output.width=Math.max(1,Math.round(edge*Math.min(1,ratio)));
  output.height=Math.max(1,Math.round(edge*Math.min(1,1/ratio)));
  const out=output.getContext('2d'), buffer=out.createImageData(output.width,output.height);
  const clamp=(n,max)=>Math.max(0,Math.min(max,n));
  for(let row=0;row<output.height;row++){
    const v=(row+.5)/output.height;
    for(let col=0;col<output.width;col++){
      const u=(col+.5)/output.width, z=g*u+h*v+1;
      const x=clamp((a*u+b*v+x0)/z,source.width-1), y=clamp((d*u+e*v+y0)/z,source.height-1);
      const left=Math.floor(x), top=Math.floor(y), right=Math.min(left+1,source.width-1), bottom=Math.min(top+1,source.height-1);
      const sx=x-left, sy=y-top, target=(row*output.width+col)*4;
      for(let channel=0;channel<4;channel++){
        const sample=(ix,iy)=>pixels[(iy*source.width+ix)*4+channel];
        buffer.data[target+channel]=(sample(left,top)*(1-sx)+sample(right,top)*sx)*(1-sy)+(sample(left,bottom)*(1-sx)+sample(right,bottom)*sx)*sy;
      }
    }
  }
  out.putImageData(buffer,0,0);
  return output.toDataURL('image/png');
}
