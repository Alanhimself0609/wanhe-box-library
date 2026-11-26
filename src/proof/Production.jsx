import React,{useState} from 'react';

export function Production({p,edit,layer,modify}){
  const [icc,setIcc]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  async function run(action){
    setBusy(true);setNotice('');
    try{await action();}catch(e){setNotice(e.message);}finally{setBusy(false);}
  }
  function output(plate){return run(async()=>{const {pressPdf}=await import('./pressPdf.js');await pressPdf(p,icc,plate);setNotice('PDF 已生成。');});}
  return <details className="save-work"><summary>刀版与印前输出</summary><fieldset className="editor-controls" disabled={busy}>
    <label>工厂刀版 SVG（同盒型、毫米）<input type="file" accept=".svg" onChange={e=>{
      const file=e.target.files[0];if(!file)return;e.target.value='';
      run(async()=>{if(file.size>2e6)throw Error('请使用 2 MB 以内的刀版。');const {factoryDie}=await import('./factoryDie.js');edit({...p,dieLines:factoryDie(await file.text(),p)});setNotice('刀线已载入，可在展开图核对。');});
    }}/></label>
    {p.dieLines?.map((line,i)=><label key={i}>{line.label}<select value={line.role} onChange={e=>edit({...p,dieLines:p.dieLines.map((row,j)=>i===j?{...row,role:e.target.value}:row)})}><option value="cut">裁切</option><option value="fold">压线</option><option value="ignore">忽略</option></select></label>)}
    {p.dieLines&&<button onClick={()=>edit({...p,dieLines:undefined})}>恢复模板刀线</button>}
    {layer&&<label>当前对象工艺<select value={layer.finish||''} onChange={e=>modify({finish:e.target.value})}><option value="">普通印刷</option><option value="Foil">烫金</option><option value="UV">局部 UV</option></select></label>}
    <label>印厂 CMYK 配置<input type="file" accept=".icc,.icm" onChange={e=>setIcc(e.target.files[0]||null)}/></label>
    <button disabled={!icc} onClick={()=>output(null)}>导出 CMYK 校核 PDF</button>
    {['Foil','UV'].filter(plate=>p.layers.some(l=>l.finish===plate&&!l.hidden&&!l.pending)).map(plate=><button key={plate} onClick={()=>output(plate)}>导出{plate==='Foil'?'烫金':'局部 UV'}专色版 PDF</button>)}
    <small>各版按相同毫米尺寸输出。图稿采用栅格分色，最长边 4000 px，页面四周各留 3 mm 空白。</small>
    {notice&&<p role="status">{notice}</p>}
  </fieldset></details>;
}
