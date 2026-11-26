import * as T from 'three';

const smooth=t=>{const k=Math.max(0,Math.min(1,t));return k*k*(3-2*k);};
export function pacxioFold(g,material){
  const model=g.pacxio, root=new T.Group();
  root.rotation.x=-Math.PI/2;
  const updates=[];
  for(const part of model.parts){
    const group=new T.Group(), joints=[];
    root.add(group);
    updates.push(step=>{
      const poses=part.poses;
      const hi=poses.findIndex(p=>p.step>=step);
      const b=poses[hi<0?poses.length-1:hi],a=poses[Math.max(0,hi<0?poses.length-1:hi-1)];
      const t=smooth((step-a.step)/(b.step-a.step||1));
      group.position.fromArray(a.t).lerp(new T.Vector3(...b.t),t);
      group.quaternion.fromArray(a.q).slerp(new T.Quaternion(...b.q),t);
    });
    for(const panel of part.panels){
      const xyz=[],uv=[];
      for(let i=0;i<panel.vertices.length;i+=2){
        const x=panel.vertices[i],y=panel.vertices[i+1];
        xyz.push(x,y,0);uv.push((x+part.dx)/model.w,1-(part.top-y)/model.h);
      }
      const geom=new T.BufferGeometry();
      geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geom.setIndex(panel.triangles);geom.computeVertexNormals();
      const pivot=new T.Group(),mesh=new T.Mesh(geom,material);
      mesh.userData.panel={panelId:panel.id};pivot.add(mesh);
      (joints[panel.parent]||group).add(pivot);joints.push(pivot);
      if(panel.parent<0)continue;
      const origin=new T.Vector3(...panel.origin,0),axis=new T.Vector3(...panel.axis,0);
      updates.push(step=>{
        let angle=0;
        for(const [n,target] of panel.keys)angle+=(target-angle)*smooth(step-n+1);
        pivot.quaternion.setFromAxisAngle(axis,T.MathUtils.degToRad(angle));
        const dz=-part.caliper*panel.layer*angle/(panel.keys.at(-1)?.[1]||1);
        pivot.position.set(-origin.x,-origin.y,dz).applyQuaternion(pivot.quaternion).add(origin);
      });
    }
  }
  return {root,pose(value){
    const step=value<=100?model.steps*value/100:model.steps+(model.openStep-model.steps)*(value-100)/10;
    updates.forEach(update=>update(step));
  }};
}
