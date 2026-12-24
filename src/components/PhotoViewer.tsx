import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MapPin, Pause, Play, RotateCcw } from 'lucide-react';
import type { Photo } from '../data/photos';
import { config } from '../config/sceneConfig';
export function PhotoViewer({photos,index,setIndex,slideshow=false,showBack=false}:{photos:Photo[];index:number;setIndex:(index:number)=>void;slideshow?:boolean;showBack?:boolean}){
 const [playing,setPlaying]=useState(slideshow),[ended,setEnded]=useState(false),[flippedId,setFlippedId]=useState('');const touch=useRef({x:0,y:0}),autoFlip=useRef(showBack);
 const next=(step:number)=>{setEnded(false);setIndex((index+step+photos.length)%photos.length);};
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='ArrowRight'){e.preventDefault();next(1);}if(e.key==='ArrowLeft'){e.preventDefault();next(-1);}if(e.key===' '&&slideshow){e.preventDefault();setPlaying(p=>!p);}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[index,photos.length,slideshow]);
 const photo=photos[index],flipped=flippedId===photo.id,flip=()=>setFlippedId(flipped?'':photo.id);
 // 从树上点开的照片：飞出来的同时翻面，停下时就是背面。
 useEffect(()=>{setFlippedId('');if(!autoFlip.current)return;const timer=setTimeout(()=>{autoFlip.current=false;setFlippedId(photos[index].id);},130);return()=>clearTimeout(timer);},[index,photos]);
 // 看背面文字时自动相册会等着，翻回正面再继续。
 useEffect(()=>{if(!playing||ended||flipped)return;const timer=setTimeout(()=>{if(slideshow&&index===photos.length-1){setEnded(true);setPlaying(false);}else setIndex((index+1)%photos.length);},config.slideSeconds*1000);return()=>clearTimeout(timer);},[playing,index,ended,flipped,photos.length,setIndex,slideshow]);
 if(ended)return <div className="album-end"><span className="eyebrow">OUR MEMORIES · 2026</span><h2>Thank you for being<br/>part of my 2026.</h2><p>谢谢你出现在我的2026年。</p><span className="signature">With love, Lan ♡</span><button className="paper-action" onClick={()=>{setEnded(false);setIndex(0);setPlaying(true);}}><RotateCcw size={16}/> 再看一次</button></div>;
 return <div className={`photo-viewer ${slideshow?'slideshow':''}`} onPointerDown={e=>{touch.current={x:e.clientX,y:e.clientY};}} onPointerUp={e=>{const x=e.clientX-touch.current.x,y=e.clientY-touch.current.y;if(Math.abs(x)>55&&Math.abs(x)>Math.abs(y)*1.3)next(x>0?-1:1);}}>
  <span className="viewer-eyebrow">{slideshow?'OUR MEMORIES':'A MOMENT TO KEEP'} <span>·</span> 2026</span>
  <div className="flip-scene" key={photo.id}><div className={`flip-card ${flipped?'is-flipped':''}`} role="button" tabIndex={0} aria-pressed={flipped} aria-label={flipped?'翻回照片正面':'翻到照片背面'} onClick={e=>{if(Math.hypot(e.clientX-touch.current.x,e.clientY-touch.current.y)<10)flip();}} onKeyDown={e=>{if(e.key==='Enter'||(e.key===' '&&!slideshow)){e.preventDefault();flip();}}}>
   <div className="large-polaroid" aria-hidden={flipped}><img src={photo.src} alt={photo.demo?`原创冬日插画 ${index+1}（照片占位）`:photo.title||`我们的第 ${index+1} 张回忆照片`} draggable={false}/><div className="photo-caption">{photo.title&&<h2>{photo.title}</h2>}{(photo.date||photo.location)&&<p className="photo-meta">{[photo.date,photo.location].filter(Boolean).join(' · ')}</p>}{photo.caption&&<p>{photo.caption}</p>}</div></div>
   <div className="polaroid-back" aria-hidden={!flipped}><div className={`back-text ${(photo.back?.length??0)>70?'is-long':''}`}>{photo.back?<p>{photo.back}</p>:import.meta.env.DEV&&<p className="back-hint">第 {String(index+1).padStart(2,'0')} 张还没有写文字<br/>（只有你在本机能看到这句提示）</p>}{photo.place&&<span className="back-place"><MapPin size={13} strokeWidth={1.5} aria-hidden="true"/>{photo.place}</span>}<span className="signature">With love, Lan ♡</span></div></div>
  </div></div>
  <span className="flip-hint">{flipped?'点一下，看看照片':'点一下照片，看看背面'}</span>
  <div className="viewer-controls"><button className="icon-button" aria-label="上一张照片" onClick={()=>next(-1)}><ChevronLeft size={22}/></button><span>{String(index+1).padStart(2,'0')} <i>/</i> {String(photos.length).padStart(2,'0')}</span>{slideshow&&<button className="icon-button" aria-label={playing?'暂停回忆相册':'继续回忆相册'} onClick={()=>setPlaying(v=>!v)}>{playing?<Pause size={17}/>:<Play size={17}/>}</button>}<button className="icon-button" aria-label="下一张照片" onClick={()=>next(1)}><ChevronRight size={22}/></button></div>
  {slideshow&&<div className="slide-progress"><i key={`${index}-${playing}`} style={{animationDuration:`${config.slideSeconds}s`,animationPlayState:playing&&!flipped?'running':'paused'}}/></div>}
 </div>;
}
