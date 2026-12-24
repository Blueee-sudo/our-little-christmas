import { useCallback, useEffect, useRef, useState } from 'react';
import { config } from '../config/sceneConfig';
export function readPreference(key:string,fallback:string){try{return localStorage.getItem(key)??fallback;}catch{return fallback;}}
export function savePreference(key:string,value:string){try{localStorage.setItem(key,value);}catch{/* 浏览器隐私模式仍可使用 */}}
export function useAudio(notify:(message:string)=>void){
 const [playing,setPlaying]=useState(false),[missing,setMissing]=useState(false),[settled,setSettled]=useState(false),[volume,setVolumeState]=useState(Number(readPreference('christmas-volume','.35')));
 const audio=useRef<HTMLAudioElement|null>(null),frame=useRef(0),timer=useRef(0),busy=useRef(false);
 // 整首下载后再播放：部分静态托管不支持分段传输，iPhone 直接播放网址会没有声音。
 useEffect(()=>{
  const a=new Audio(),abort=new AbortController();let url='';a.loop=true;audio.current=a;const slow=window.setTimeout(()=>setSettled(true),5000);
  fetch(config.audioPath,{signal:abort.signal}).then(async r=>{
   if(!r.ok||(r.headers.get('content-type')??'').includes('text/html'))throw new Error('missing');
   const data=await r.arrayBuffer();if(abort.signal.aborted)return;url=URL.createObjectURL(new Blob([data],{type:'audio/mp4'}));a.src=url;
  }).catch(()=>{if(!abort.signal.aborted)setMissing(true);}).finally(()=>{clearTimeout(slow);if(!abort.signal.aborted)setSettled(true);});
  return()=>{abort.abort();clearTimeout(slow);cancelAnimationFrame(frame.current);clearTimeout(timer.current);a.pause();a.removeAttribute('src');a.load();if(url)URL.revokeObjectURL(url);};
 },[]);
 const fade=useCallback((target:number,ms=750)=>{cancelAnimationFrame(frame.current);const a=audio.current;if(!a)return;const from=a.volume,start=performance.now();const step=(t:number)=>{const progress=Math.min(1,Math.max(0,(t-start)/ms));a.volume=Math.min(1,Math.max(0,from+(target-from)*progress));if(progress<1)frame.current=requestAnimationFrame(step);};frame.current=requestAnimationFrame(step);},[]);
 // 必须在点击事件里直接调用 play()，中间不能等待网络，否则手机浏览器会拦截。
 const begin=async(ms=750,quiet=false)=>{
  const a=audio.current;if(!a||busy.current||playing)return;busy.current=true;
  try{clearTimeout(timer.current);if(!a.src)throw new Error('not loaded');a.volume=0;await a.play();fade(volume,ms);setPlaying(true);savePreference('christmas-audio','on');}
  catch{if(!quiet)notify('音乐暂时无法播放。请稍等几秒再试。');}finally{busy.current=false;}
 };
 const toggle=async()=>{
  const a=audio.current;if(!a||busy.current)return;
  if(playing){fade(0);timer.current=window.setTimeout(()=>a.pause(),760);setPlaying(false);savePreference('christmas-audio','off');return;}
  await begin();
 };
 const setVolume=(v:number)=>{setVolumeState(v);savePreference('christmas-volume',String(v));if(playing)fade(v);};
 return {playing,missing,settled,volume,setVolume,toggle,begin,preferred:readPreference('christmas-audio','off')==='on'};
}
