import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
export function Modal({children,onClose,label,className='',closing=false}:{children:ReactNode;onClose:()=>void;label:string;className?:string;closing?:boolean}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement;const node=ref.current!;
  const focusable=()=>Array.from(node.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input,textarea,[tabindex="0"]'));
  focusable()[0]?.focus({preventScroll:true});
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();onClose();}if(e.key==='Tab'){const list=focusable(),first=list[0],last=list[list.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}};
  document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);previous?.focus({preventScroll:true});};
 },[onClose]);
 return <div className={`modal-backdrop ${closing?'closing':''} ${className}`} onPointerDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div ref={ref} role="dialog" aria-modal="true" aria-label={label} className="modal-content"><button className="icon-button close-modal" aria-label="关闭" onClick={onClose}><X size={20}/></button>{children}</div>
 </div>;
}
