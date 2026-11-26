"""Generate the two catalog sizes using Pacxio 0.0.4 on PYTHONPATH."""
import json
import numpy as np
from PIL import Image, ImageDraw
from pacxio.mockup.folding import panel_matrices, closed_pose
from pacxio.mockup.scene import part_box
from pacxio.mockup.foldscene import _pose
from pathlib import Path
from pacxio.api import structure_params
from pacxio.styles import get_style
from pacxio.model.profile import load_profile, resolve_material
from pacxio.mockup.foldscene import build_part, plan_for, _part_data, _single_poses, _set_poses
from pacxio.export.svg import _path_d
from pacxio.geometry.primitives import Path as GeoPath

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'proof-public/box-library'
DATA = ROOT / 'src/proof/pacxio-data'
DATA.mkdir(exist_ok=True)
rows = """0217 屋顶手提盒 手提与展示 提手 食品礼赠 160 90 140
A20.21.01.01 挂孔彩盒 折叠插口 插口 挂架零售 90 45 140
0722 八角开窗盒 折叠插口 锁底 开窗零售 150 75 160
0801 斜口陈列盒 手提与展示 敞口 柜台陈列 220 140 160
0711 自动锁底运输箱 运输与周转 锁底 电商寄送 220 140 110
0425 四壁双层托盘 翻盖与托盘 敞口 食品托盘 240 160 45
A55.20.03.01 插盖扣底盒 折叠插口 插口 日化零售 100 60 140
A20.40.03.01 侧插盖盒 折叠插口 插口 侧开零售 120 65 150
0207 六格分隔箱 运输与周转 翻盖 瓶装分隔 300 180 150
0218 锁舌叠盖箱 运输与周转 锁舌 物流包装 220 140 100
0886 撕拉条电商盒 运输与周转 撕开 电商寄递 240 160 90
0222 平顶手提盒 手提与展示 提手 礼品提携 180 100 150
0435 可堆叠水果托 翻盖与托盘 敞口 生鲜周转 300 200 60
0476 八角翻盖盒 翻盖与托盘 翻盖 烘焙礼盒 180 180 60
0825 前开口取货盒 手提与展示 敞口 货架取用 210 150 140
0457 扣角托盘 翻盖与托盘 敞口 组合陈列 210 150 45
0446 开孔杯托 翻盖与托盘 敞口 饮品固定 200 140 55
0310 双端套盖盒 套盖与抽拉 套盖 两端取物 200 130 150
0322 切角天地盖 套盖与抽拉 套盖 礼赠陈列 200 150 65
tear_display_tray 撕开式展示托盒 手提与展示 撕开 零售陈列 240 150 120"""

def generate(code, size):
    arg = 'ecma_code' if code.startswith('A') else 'fefco_code'
    kind, raw = structure_params(**{arg:code}, L=size[0], W=size[1], H=size[2], basis='outer')
    if code=='0217':
        raw['tuning']={'roof_deg':24}
    if kind=='structure_set':
        next(iter(raw['parts'].values()))['dim_basis']='outer'
    style = get_style(kind)
    args = (style.param_schema()(**raw), resolve_material('sbs_350' if code.startswith('A') else 'flute_e'), load_profile('default'))
    dies = style.generate_parts(*args) if kind=='structure_set' else {'main':style.generate(*args)}
    if code=='0310':
        dies['lower_cap']=dies['cap']
    folded = {k:build_part(dl,plan_for(dl)) for k,dl in dies.items()}
    steps = max(f.plan.steps for f in folded.values()) + (1 if len(dies)>1 else 0)
    poses = _set_poses(kind,folded,steps) if len(dies)>1 else {}
    parts, edges, cover_meshes = [], [], []
    body_bounds = None
    cursor = height = 0
    for key,f in folded.items():
        dl = f.dl
        x0,y0,x1,y1 = dl.bbox
        dx = cursor-x0
        item = _part_data(f,0)
        matrices=panel_matrices(f,f.plan.steps)
        fit=closed_pose(f,part_box(dl))
        if key in ('lid','cap'):
            fit=np.diag([1,-1,-1,1]) @ fit
        def surface(panel):
            xy=np.array(panel['vertices']).reshape(-1,2)
            verts=np.column_stack([xy,np.zeros(len(xy)),np.ones(len(xy))])
            return (fit @ matrices[panel['id']] @ verts.T).T[:,:3]
        xyz=np.vstack([surface(panel) for panel in item['panels']])
        lo,hi=xyz.min(axis=0),xyz.max(axis=0)
        if body_bounds is None:
            body_bounds=(lo,hi)
        elif len(dies)>1:
            a,b=body_bounds
            shift=(a+b-lo-hi)/2
            shift[2]=(a[2]-lo[2]) if key=='lower_cap' else b[2]-hi[2]+dl.caliper_mm
            fit[:3,3]+=shift
        if len(dies)>1:
            opened=fit.copy()
            if key in ('lid','cap'): opened[2,3]+=size[2]*0.7
            if key=='lower_cap': opened[2,3]-=size[2]*0.25
            flat=np.eye(4);flat[:2,3]=[dx,-y0]
            poses[key]=[_pose(0,flat),_pose(steps-1,opened),_pose(steps,fit)]
        for panel in item['panels']:
            xyz=surface(panel)
            for tri in np.array(panel['triangles']).reshape(-1,3):
                cover_meshes.append(xyz[tri])
        item.update(id=key, dx=dx, top=y1, poses=poses.get(key) or _single_poses(f))
        for panel in item['panels']:
            panel['id'] = key+':'+panel['id']
        parts.append(item)
        for edge in dl.edges:
            segs=GeoPath(edge.segments,False).translated(dx,0).segments
            edges.append([edge.type.value,_path_d(segs,y1),[[round(v.x,4),round(y1-v.y,4)] for v in GeoPath(segs,False).to_points()]])
        cursor += x1-x0+12
        height=max(height,y1-y0)
    return cover_meshes, dict(size=size, parts=parts, edges=edges,w=cursor-12,h=height,steps=steps,openStep=steps-1 if len(dies)>1 else f.plan.open_step)

def cover(path, meshes):
    view=np.array([.72,-1,.66]);view/=np.linalg.norm(view)
    right=np.cross([0,0,1],view);right/=np.linalg.norm(right)
    up=np.cross(view,right)
    basis=np.stack([right,-up,view]).T
    projected=np.array(meshes) @ basis
    low=projected.min(axis=(0,1));high=projected.max(axis=(0,1))
    scale=min(790/(high[0]-low[0]),510/(high[1]-low[1]))
    im=Image.new('RGB',(1000,670),(234,238,238));draw=ImageDraw.Draw(im)
    for i in np.argsort(projected[:,:,2].mean(axis=1)):
        xyz=meshes[i]
        normal=np.cross(xyz[1]-xyz[0],xyz[2]-xyz[0])
        normal/=max(np.linalg.norm(normal),1e-8)
        if normal @ view < 0: normal=-normal
        light=.76+.24*(normal @ [-.4,-.38,.82])
        color=tuple(int(c*light) for c in (213,196,163))
        points=(projected[i,:,:2]-(low[:2]+high[:2])/2)*scale+[500,335]
        draw.polygon([tuple(point) for point in points],fill=color)
    path.parent.mkdir(parents=True,exist_ok=True)
    im.resize((600,402),Image.Resampling.LANCZOS).save(path,quality=91)

def write(path, data):
    path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')

def main():
    catalog=[c for c in json.loads((PUBLIC/'catalog.json').read_text()) if not c['id'].startswith('px-')]
    for line in rows.splitlines():
        code,name,category,opening,use,*dims=line.split()
        size=list(map(int,dims))
        tpl='px-'+code.lower().replace('.','-').replace('_','-')
        specs=[size,[round(n*1.25) for n in size]]
        models=[generate(code,s) for s in specs]
        cover(PUBLIC/'covers'/(tpl+'.jpg'),models[0][0])
        variants=[model[1] for model in models]
        write(DATA/(tpl+'.json'),variants)
        faces=variants[0]['parts'][0]['panels']
        hero=next((f for f in faces if f['id'].endswith(':front')),faces[0])['id']
        catalog.append(dict(id=tpl,name=name,category=category,opening=opening,action=opening,templates=[tpl],aliases=[code,use],code=code,use=use,hero=hero,openOnly=variants[0]['openStep']==variants[0]['steps'],specs=specs,cover='box-library/covers/'+tpl+'.jpg',coverSource='Pacxio 0.0.4 · '+code))
        print(code,[p['id'] for p in variants[0]['parts']],len(faces),flush=True)
    (PUBLIC/'catalog.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n')

if __name__=='__main__':
    main()
