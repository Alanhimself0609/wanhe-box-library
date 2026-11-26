import React,{useId,useRef} from 'react';

export function Sheet({label,title=label,className='',disabled=false,iconClose=false,children}){
  const dialog=useRef(null);
  const heading=useId();
  const close=()=>dialog.current?.close();
  return <div className={'sheet-trigger '+className}>
    <button type="button" disabled={disabled} aria-haspopup="dialog" onClick={()=>dialog.current.showModal()}>{label}</button>
    <dialog ref={dialog} className="utility-sheet" aria-labelledby={heading}>
      <div className="utility-sheet-head">
        <h2 id={heading}>{title}</h2>
        <button type="button" aria-label="关闭" onClick={close}>{iconClose?"×":"关闭"}</button>
      </div>
      <div className="utility-sheet-body">{typeof children==='function'?children(close):children}</div>
    </dialog>
  </div>;
}
