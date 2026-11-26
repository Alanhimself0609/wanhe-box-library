import {SVG} from '@svgdotjs/svg.js';

function position(layer,[x,y,w,h]){
  return [x+w*(.5+layer.x/100),y+h*(.5+layer.y/100)];
}

export function paintText(ctx,layer,box){
  ctx.save();
  ctx.translate(...position(layer,box));
  ctx.rotate(layer.angle*Math.PI/180);
  ctx.font=(layer.fontSize*layer.scale)+'px sans-serif';
  ctx.textAlign='center';
  ctx.fillStyle=layer.color;
  ctx.globalAlpha=layer.opacity;
  ctx.fillText(layer.text,0,0);
  ctx.restore();
}

export function vectorText(layer,box){
  const [x,y]=position(layer,box);
  const node=SVG().plain(layer.text);
  node.attr({x:0,y:0,'font-family':'sans-serif','font-size':layer.fontSize*layer.scale,'text-anchor':'middle',
    fill:layer.color,opacity:layer.opacity,transform:'translate('+x+' '+y+') rotate('+layer.angle+')'});
  return node.node.outerHTML;
}
