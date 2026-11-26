import catalog from '../../proof-public/box-library/catalog.json';

// Vite/rollup imports just the precomputed geometries; the Python engine runs at build preparation time.
const datasets=import.meta.glob('./pacxio-data/px-*.json',{import:'default'});
export const pacxioBoxes=Object.fromEntries(catalog.filter(c=>c.specs).map(c=>[c.id,{
  ...c,size:c.specs[0],limits:c.specs[0].map((v,i)=>[v,c.specs[1][i]])
}]));
const loaded=new Map();
export async function loadStructure(id){
  const load=datasets['./pacxio-data/'+id+'.json'];
  if(load&&!loaded.has(id))loaded.set(id,await load());
}
export function pacxioGeometry(id,size){
  const variants=loaded.get(id);
  const model=variants.find(v=>v.size.every((n,i)=>n===size[i]));
  if(!model)throw Error('请选择此盒型的预设规格');
  const panels=[];
  for(const part of model.parts){
    for(const mesh of part.panels){
      const rings=mesh.rings.map(ring=>{
        const raw=[];
        for(let i=0;i<ring.length;i+=2)raw.push([part.dx+ring[i],part.top-ring[i+1]]);
        // Folding meshes split straight edges at hinge ends. The photo editor uses the actual corners.
        const points=raw.filter((b,i)=>{const a=raw[(i+raw.length-1)%raw.length];return Math.hypot(b[0]-a[0],b[1]-a[1])>0.00001;});
        const corners=points.filter((b,i)=>{
          const a=points[(i+points.length-1)%points.length], c=points[(i+1)%points.length];
          return Math.abs((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]))>1e-7;
        });
        return corners.length>=3?corners:raw;
      });
      const path=rings.map(points=>'M'+points.map(p=>p.join(' ')).join('L')+'Z').join(' ');
      panels.push({panelId:mesh.id,pts:rings[0],path,role:'design',surface:'outside'});
    }
  }
  const lines=type=>model.edges.filter(e=>e[0]===type).map(e=>e[1]).join(' ');
  return {pacxio:model,panels,sbb:[0,0,model.w,model.h],fills:panels.map(p=>p.pts),
    segs:model.edges.map(([t,,pts])=>({t,pts})),fillPath:panels.map(p=>p.path).join(' '),
    cutPath:lines('cut'),creasePath:lines('crease'),perfPath:lines('perf'),
    partialPath:lines('partial_cut'),reversePath:lines('reverse_crease')};
}
