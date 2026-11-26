import * as T from 'three';

// PackBox hinge conventions use local Y up. The atlas uses the normalized flat layout.
export function packFold(g,material){
  const hinges=[];
  const flat=new Map(g.layout.panels.map(panel=>[panel.id,panel]));
  const {width,height}=g.layout.bounds;
  function build(node,parent){
    const group=new T.Group();
    const edge=node.parentEdge, offset=node.parentOffset||0;
    if(edge==='right')group.position.set(parent.w,offset,0);
    if(edge==='left')group.position.set(-node.w,offset,0);
    if(edge==='top')group.position.set(offset,parent.h,0);
    if(edge==='bottom')group.position.set(offset,0,0);
    const points=node.outline||[[0,0],[node.w,0],[node.w,node.h],[0,node.h]];
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
    if(node.holes)for(const hole of node.holes)shape.holes.push(new T.Path(hole.map(([x,y])=>new T.Vector2(x,y))));
    const geom=new T.ShapeGeometry(shape);
    const pos=geom.attributes.position,uv=geom.attributes.uv,p=flat.get(node.id);
    for(let i=0;i<pos.count;i++)uv.setXY(i,(p.origin[0]+pos.getX(i))/width,(p.origin[1]+pos.getY(i)*(p.mirrored?-1:1))/height);
    const mesh=new T.Mesh(geom,material);
    // A left-attached panel hinges on the parent's edge (group-local x = node.w),
    // not on its own far edge where the group origin sits.
    let frame=group;
    if(edge==='left'){
      frame=new T.Group();frame.position.x=node.w;group.add(frame);
      mesh.position.x=-node.w;
    }
    mesh.userData.panel={panelId:node.id};frame.add(mesh);
    if(edge)hinges.push({node,group:frame,axis:['left','right'].includes(edge)?'y':'x',base:edge==='bottom'?Math.PI:0});
    for(const child of node.children)group.add(build(child,node));
    return group;
  }
  const root=build(g.tree,null);
  function pose(value){
    for(const {node,group,axis,base} of hinges){
      const amount=value>100&&node.parentEdge==='top'?1-(value-100)*.065:Math.min(1,value/100);
      const start=node.foldStart??0,end=node.foldEnd??1;
      group.rotation[axis]=base+node.foldAngle*Math.max(0,Math.min(1,(amount-start)/(end-start||1)));
    }
  }
  return {root,pose};
}
