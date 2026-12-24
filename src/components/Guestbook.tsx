import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Send, Trash2 } from 'lucide-react';
type Message={id:number;name:string;text:string;createdAt:number};
const NAME_MAX=20,TEXT_MAX=300,managing=()=>location.hash==='#manage';
async function call(method:string,options:{query?:string;body?:unknown;key?:string}={}){
 const headers:Record<string,string>={};if(options.body)headers['Content-Type']='application/json';if(options.key)headers['X-Admin-Key']=encodeURIComponent(options.key);
 let r:Response;try{r=await fetch(`/api/messages${options.query??''}`,{method,headers,body:options.body?JSON.stringify(options.body):undefined,cache:'no-store'});}catch{throw new Error('网络好像断了，请稍后再试。');}
 if(!(r.headers.get('content-type')??'').includes('application/json'))throw new Error('留言功能还没有开通。');
 const data=await r.json();if(!r.ok)throw new Error(data.error||'留言暂时出了点问题，请稍后再试。');return data;
}
const when=(t:number)=>new Date(t).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
export function Guestbook(){
 const [messages,setMessages]=useState<Message[]|null>(null),[loadError,setLoadError]=useState(''),[name,setName]=useState(''),[text,setText]=useState(''),[website,setWebsite]=useState('');
 const [busy,setBusy]=useState(false),[status,setStatus]=useState<{ok:boolean;text:string}|null>(null),[key,setKey]=useState(''),[admin,setAdmin]=useState(false),[confirmId,setConfirmId]=useState(0);const alive=useRef(true);
 const load=useCallback(async(adminKey?:string)=>{try{const d=await call('GET',{key:adminKey});if(!alive.current)return false;setMessages(d.messages);setLoadError('');return !!d.admin;}catch(e){if(alive.current)setLoadError((e as Error).message);return false;}},[]);
 useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;};},[load]);
 const send=async(e:FormEvent)=>{e.preventDefault();if(busy)return;if(!name.trim()||!text.trim()){setStatus({ok:false,text:'名字和留言都要写哦。'});return;}setBusy(true);setStatus(null);
  try{const d=await call('POST',{body:{name,text,website}});if(!alive.current)return;setMessages(m=>[d.message,...(m??[])]);setLoadError('');setText('');setStatus({ok:true,text:'收到啦，谢谢你的留言。'});}catch(e){if(alive.current)setStatus({ok:false,text:(e as Error).message});}finally{if(alive.current)setBusy(false);}};
 const unlock=async(e:FormEvent)=>{e.preventDefault();const ok=await load(key);if(!alive.current)return;setAdmin(ok);setStatus(ok?null:{ok:false,text:'口令不对。'});};
 const remove=async(id:number)=>{if(confirmId!==id){setConfirmId(id);return;}try{await call('DELETE',{query:`?id=${id}`,key});if(alive.current)setMessages(m=>(m??[]).filter(x=>x.id!==id));}catch(e){if(alive.current)setStatus({ok:false,text:(e as Error).message});}if(alive.current)setConfirmId(0);};
 return <div className="guestbook"><span className="eyebrow">LEAVE A LITTLE NOTE</span><h2>写句话给我吧</h2>
  <form onSubmit={send}><input aria-label="你的名字" placeholder="你的名字" value={name} maxLength={NAME_MAX} autoComplete="off" onChange={e=>setName(e.target.value)}/>
   <textarea aria-label="留言内容" placeholder="想说的话" rows={3} value={text} maxLength={TEXT_MAX} onChange={e=>setText(e.target.value)}/>
   <input className="guestbook-trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={e=>setWebsite(e.target.value)}/>
   <div className="guestbook-send"><small>打开这个网站的人都能看到留言 · {text.length}/{TEXT_MAX}</small><button className="paper-action" type="submit" disabled={busy}><Send size={15}/> {busy?'正在发送':'留言'}</button></div></form>
  {managing()&&!admin&&<form className="guestbook-manage" onSubmit={unlock}><input type="password" aria-label="管理口令" placeholder="管理口令" value={key} autoComplete="off" onChange={e=>setKey(e.target.value)}/><button className="paper-action" type="submit">管理留言</button></form>}
  <p className={`guestbook-status ${status?.ok?'is-ok':''}`} role="status">{status?.text}</p>
  <div className="guestbook-list">{loadError?<p className="guestbook-empty">{loadError}</p>:!messages?<p className="guestbook-empty">正在取留言…</p>:!messages.length?<p className="guestbook-empty">还没有留言，来写第一句吧。</p>:messages.map(m=><article key={m.id}><p>{m.text}</p><footer><span>{m.name}</span><time dateTime={new Date(m.createdAt).toISOString()}>{when(m.createdAt)}</time>{admin&&<button onClick={()=>void remove(m.id)} aria-label={`删除 ${m.name} 的留言`}><Trash2 size={13}/> {confirmId===m.id?'确认删除':'删除'}</button>}</footer></article>)}</div>
 </div>;
}
