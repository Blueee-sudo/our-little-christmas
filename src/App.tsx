import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioLines, VolumeX, Hand, Mail, Palette, CircleHelp, Maximize, Minimize, Eye, EyeOff, Snowflake, Sparkles, Heart, Gift, Images, MessageCircle, ArrowUpRight, Pause, Play, X } from 'lucide-react';
import { SceneEngine } from './three/SceneEngine';
import { loadPhotos } from './data/photos';
import type { Photo } from './data/photos';
import type { Mode, Theme } from './config/sceneConfig';
import { useAudio, readPreference, savePreference } from './hooks/useAudio';
import { IntroEnvelope } from './components/IntroEnvelope';
import { Modal } from './components/Modal';
import { PhotoViewer } from './components/PhotoViewer';
import { ChristmasLetter } from './components/ChristmasLetter';
import { WishCard } from './components/WishCard';
import { Guestbook } from './components/Guestbook';
type ModalKind='photo'|'slideshow'|'wish'|'letter'|'help'|'gallery'|'guestbook'|null;
declare global {interface Window { __christmas?:{stats:()=>ReturnType<SceneEngine['getStats']>} }}

export default function App(){
 const host=useRef<HTMLDivElement>(null),engine=useRef<SceneEngine|null>(null),timers=useRef<number[]>([]);
 const [photos,setPhotos]=useState<Photo[]>([]),[stage,setStage]=useState<'envelope'|'opening'|'ready'>('envelope'),[ready,setReady]=useState(false),[error,setError]=useState('');
 const [mode,setModeState]=useState<Mode>('tree'),[theme,setTheme]=useState<Theme>(()=>readPreference('christmas-theme','classic')==='pink'?'pink':'classic');
 const [modal,setModal]=useState<ModalKind>(null),[closing,setClosing]=useState(false),[index,setIndex]=useState(0),[fromTree,setFromTree]=useState(false),[origin,setOrigin]=useState({x:0,y:0});
 const [toast,setToast]=useState(''),[clean,setClean]=useState(false),[awake,setAwake]=useState(true),[giftsOpen,setGiftsOpen]=useState(false),[paused,setPaused]=useState(false),[surprise,setSurprise]=useState(false),[full,setFull]=useState(false);
 const [gesture,setGesture]=useState(false),[gestureBusy,setGestureBusy]=useState(false),[trail,setTrail]=useState<{x:number;y:number}[]>([]);
 const gestureStop=useRef<(()=>void)|null>(null),gestureGeneration=useRef(0),gestureAbort=useRef<AbortController|null>(null),toastTimer=useRef(0),idleTimer=useRef(0),closingRef=useRef(false);
 const notify=useCallback((message:string)=>{setToast(message);clearTimeout(toastTimer.current);toastTimer.current=window.setTimeout(()=>setToast(''),6500);},[]);
 const audio=useAudio(notify);
 const later=(fn:()=>void,ms:number)=>{const t=window.setTimeout(fn,ms);timers.current.push(t);return t;};
 const celebrate=useCallback(()=>{engine.current?.celebrate();setSurprise(true);timers.current.push(window.setTimeout(()=>setSurprise(false),8500));},[]);
 const openPhoto=useCallback((n:number,pos?:{x:number;y:number})=>{setIndex(n);setFromTree(!!pos);setOrigin(pos??{x:innerWidth/2,y:innerHeight/2});setModal('photo');},[]);
 const openGift=useCallback((n:number)=>{engine.current?.openGift(n);setGiftsOpen(false);timers.current.push(window.setTimeout(()=>{if(n===0){setIndex(0);setModal('slideshow');}else if(n===1)setModal('wish');else celebrate();},650));},[celebrate]);
 const closeModal=useCallback(()=>{if(closingRef.current)return;closingRef.current=true;setClosing(true);timers.current.push(window.setTimeout(()=>{setModal(null);setClosing(false);closingRef.current=false;},230));},[]);
 const setMode=useCallback((m:Mode)=>{setModeState(m);engine.current?.setMode(m);setGiftsOpen(false);},[]);
 useEffect(()=>{let mounted=true;loadPhotos().then(p=>{if(mounted)setPhotos(p);});return()=>{mounted=false;};},[]);
 useEffect(()=>{
  if(!host.current||!photos.length)return;
  try {const scene=new SceneEngine(host.current,photos,{onPhoto:openPhoto,onGift:openGift,onReady:()=>setReady(true),onFireworks:celebrate,onError:setError});engine.current=scene;scene.setTheme(theme);if(import.meta.env.DEV)window.__christmas={stats:()=>scene.getStats()};return()=>{scene.dispose();engine.current=null;delete window.__christmas;};}
  catch(e){console.error(e);setError('此设备无法开启 WebGL。你仍然可以浏览照片、阅读信件和抽取祝福。');setReady(true);}
 },[photos,openPhoto,openGift,celebrate]);
 useEffect(()=>{const viewing=modal==='photo'||modal==='slideshow';engine.current?.select(viewing?index:-1);engine.current?.setPaused(!!modal||paused);},[modal,index,paused]);
 useEffect(()=>{engine.current?.setTheme(theme);savePreference('christmas-theme',theme);},[theme]);
 useEffect(()=>{const handler=()=>setFull(!!document.fullscreenElement);document.addEventListener('fullscreenchange',handler);return()=>document.removeEventListener('fullscreenchange',handler);},[]);
 useEffect(()=>{
  if(stage!=='ready')return;
  const check=()=>{const date=new Date();if(date.getFullYear()===2026&&date.getMonth()===11&&date.getDate()===25&&readPreference('christmas-2026-celebrated','no')!=='yes'){celebrate();savePreference('christmas-2026-celebrated','yes');}};check();const interval=setInterval(check,15000);return()=>clearInterval(interval);
 },[stage,celebrate]);
 useEffect(()=>()=>{timers.current.forEach(clearTimeout);clearTimeout(toastTimer.current);clearTimeout(idleTimer.current);gestureGeneration.current++;gestureAbort.current?.abort();gestureStop.current?.();},[]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!modal){setClean(false);setGiftsOpen(false);if(mode!=='tree')setMode('tree');}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[modal,mode,setMode]);
 const wake=()=>{setAwake(true);clearTimeout(idleTimer.current);idleTimer.current=window.setTimeout(()=>setAwake(false),10000);};
 const start=()=>{if(!ready)return;void audio.begin(3000,true);if(matchMedia('(prefers-reduced-motion: reduce)').matches){engine.current?.start(true);setStage('ready');return;}setStage('opening');engine.current?.start();later(()=>setStage('ready'),7200);};
 const skip=()=>{timers.current.forEach(clearTimeout);engine.current?.start(true);setStage('ready');};
 const fullscreen=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else notify('此浏览器不支持网页全屏，可以使用纯净观赏模式。');}catch{notify('当前浏览器无法切换全屏。');}};
 const toggleGestures=async()=>{
  if(gesture||gestureBusy){gestureGeneration.current++;gestureAbort.current?.abort();gestureStop.current?.();gestureStop.current=null;setGesture(false);setGestureBusy(false);setTrail([]);return;}
  const generation=++gestureGeneration.current;gestureAbort.current=new AbortController();setGestureBusy(true);
  try{const {startGestures}=await import('./hooks/gestures');const stop=await startGestures({signal:gestureAbort.current.signal,mode:setMode,rotate:d=>engine.current?.rotate(d),point:(x,y,p)=>engine.current?.pointAt(x,y,p),fireworks:celebrate,trail:(x,y)=>setTrail(prev=>[...prev.slice(-9),{x,y}]),status:notify});if(generation!==gestureGeneration.current){stop();return;}gestureStop.current=stop;setGesture(true);}
  catch(e){if(generation===gestureGeneration.current)notify(e instanceof DOMException&&e.name==='NotAllowedError'?'摄像头权限未开启。鼠标和触屏玩法仍可正常使用。':'手势暂时不可用，请检查摄像头及本地模型文件。其他玩法不受影响。');}
  finally{if(generation===gestureGeneration.current)setGestureBusy(false);}
 };
 return <main className={`christmas-app theme-${theme} ${stage==='ready'?'is-ready':''} ${clean?'clean-view':''} ${awake?'':'ui-asleep'} ${modal?'has-modal':''} ${surprise?'is-celebrating':''}`} onPointerMove={wake} onPointerDown={wake}>
  <div className="scene-host" ref={host}/><div className="scene-vignette" aria-hidden="true"/><div className="frame-corners" aria-hidden="true"><i/><i/><i/><i/></div>
  {error&&stage==='ready'&&<div className="fallback-message"><Snowflake size={36}/><h2>Our Little Christmas</h2><p>{error}</p><button className="paper-action" onClick={()=>setModal('gallery')}>打开回忆相册</button></div>}
  <IntroEnvelope stage={stage} onOpen={start} onSkip={skip} ready={ready&&audio.settled}/>
  {stage==='ready'&&<><header className="scene-header ui-layer"><button className="wordmark" aria-label="阅读给朋友们的信" onClick={()=>setModal('letter')}><Snowflake size={33} strokeWidth={.8}/><span>Our Little<br/><b>Christmas</b></span></button><div className="edition"><span>2026</span><i/>OUR MEMORIES</div><div className="toolbar" aria-label="场景工具">
   {!audio.missing&&<div className="audio-control"><button className={`icon-button ${audio.playing?'active':''}`} aria-label={audio.playing?'暂停音乐':'播放音乐'} title={audio.playing?'暂停音乐':'播放音乐'} onClick={audio.toggle}>{audio.playing?<AudioLines size={18}/>:<VolumeX size={18}/>}</button><div className="volume-popover"><label>音量<input type="range" min="0" max="1" step=".05" value={audio.volume} onChange={e=>audio.setVolume(Number(e.target.value))}/></label></div></div>}
   <button className={`icon-button ${gesture?'active':''} ${gestureBusy?'loading-icon':''}`} aria-label={gesture||gestureBusy?'关闭手势模式':'开启手势模式'} title="手势模式" onClick={toggleGestures}><Hand size={18}/></button>
   <button className="icon-button letter-button" aria-label="阅读圣诞信件" title="给朋友们的信" onClick={()=>setModal('letter')}><Mail size={18}/></button>
   <button className="icon-button" aria-label={theme==='classic'?'切换粉色主题':'切换经典主题'} title="切换主题" onClick={()=>setTheme(t=>t==='classic'?'pink':'classic')}><Palette size={18}/></button>
   <span className="tool-divider"/>
   <button className="icon-button desktop-tool" aria-label={full?'退出全屏':'全屏观看'} title="全屏" onClick={fullscreen}>{full?<Minimize size={17}/>:<Maximize size={17}/>}</button>
   <button className="icon-button" aria-label="纯净观赏模式" title="纯净观赏" onClick={()=>setClean(true)}><Eye size={18}/></button>
  </div></header>
  <aside className="scene-note ui-layer"><span className="tiny-star">✧</span><span>A YEAR OF<br/>LITTLE MOMENTS</span><i/><span className="vertical-note">把我们的这一年，挂在圣诞树上</span></aside>
  <div className="memory-shortcut ui-layer"><button onClick={()=>setModal('gallery')}><Images size={16}/><span>{String(photos.length).padStart(2,'0')} memories</span><ArrowUpRight size={13}/></button><small>{photos.every(p=>p.demo)?'冬日插画 · 等待我们的照片':'每一张，都是我们。'}</small></div>
  <section className={`scene-caption ui-layer mode-${mode}`} aria-live="polite"><span className="caption-kicker">{mode==='tree'?'A LITTLE MAGIC, JUST FOR US':mode==='galaxy'?'EVERY MEMORY, A LITTLE STAR':'YOU MAKE THE ORDINARY SPECIAL'}</span><h1>{mode==='tree'?'Merry Christmas':mode==='galaxy'?'Our little universe':'So glad we met.'}</h1><p>{mode==='tree'?'把我们的这一年，挂在圣诞树上':mode==='galaxy'?'散落的星光，都是一起走过的时光。':'很高兴我们相遇。'}</p><nav className="mode-switch" aria-label="场景模式">{([['tree',Snowflake,'Tree'],['galaxy',Sparkles,'Galaxy'],['together',Heart,'Together']] as const).map(([m,Icon,label])=><button key={m} aria-pressed={mode===m} className={mode===m?'selected':''} onClick={()=>setMode(m)}><Icon size={14} strokeWidth={1.4}/>{label}</button>)}</nav></section>
  <footer className="scene-footer ui-layer"><span className="signature">With love, Lan ♡</span><div className="interaction-hint"><span className="drag-indicator"/>拖动旋转 <i>·</i> 点击照片，重温瞬间</div><div className="footer-actions"><button aria-label="给我留言" onClick={()=>{setGiftsOpen(false);setModal('guestbook');}}><MessageCircle size={17}/><span>留言</span></button><button className={giftsOpen?'active':''} aria-label="打开礼物菜单" aria-expanded={giftsOpen} onClick={()=>setGiftsOpen(v=>!v)}><Gift size={17}/><span>For you</span><span className="gift-count">3</span></button><button className="icon-button" aria-label="查看玩法帮助" onClick={()=>setModal('help')}><CircleHelp size={17}/></button></div></footer>
  {giftsOpen&&<div className="gift-menu ui-layer"><span className="eyebrow">THREE LITTLE SURPRISES</span>{['Our Memories','Christmas Wishes','A Little Surprise'].map((label,i)=><button key={label} onClick={()=>openGift(i)}><span className={`gift-swatch swatch-${i}`}><Gift size={20}/></span><span>{label}<small>{['把这一年，再看一遍','拆开一份好心情','还有一点小惊喜'][i]}</small></span><ArrowUpRight size={15}/></button>)}</div>}
  {clean&&<button className="exit-clean icon-button" aria-label="显示界面" onClick={()=>setClean(false)}><EyeOff size={18}/></button>}
  {surprise&&<div className="surprise-message"><span className="eyebrow">MORE MOMENTS TO COME</span><h2>See you in 2027!</h2><p>明年也要一起拍很多很多照片。</p></div>}
  </>}
  {gesture&&<div className="gesture-trail" aria-hidden="true">{trail.map((p,i)=><i key={i} style={{left:`${p.x*100}%`,top:`${p.y*100}%`,opacity:(i+1)/12,transform:`scale(${.25+i*.09})`}}/>)}</div>}
  {toast&&<div role="status" className="toast">{toast}<button aria-label="关闭提示" onClick={()=>setToast('')}><X size={15}/></button></div>}
  {modal&&<Modal label={{photo:'照片回忆',slideshow:'自动回忆相册',wish:'圣诞祝福卡',letter:'给朋友们的圣诞信',help:'玩法帮助',gallery:'所有回忆',guestbook:'留言'}[modal]} onClose={closeModal} closing={closing} className={`modal-${modal}`}>
   {(modal==='photo'||modal==='slideshow')&&<div style={{'--origin-x':`${origin.x-innerWidth/2}px`,'--origin-y':`${origin.y-innerHeight/2}px`} as React.CSSProperties}><PhotoViewer photos={photos} index={index} setIndex={setIndex} slideshow={modal==='slideshow'} showBack={modal==='photo'&&fromTree}/></div>}
   {modal==='guestbook'&&<Guestbook/>}{modal==='wish'&&<WishCard/>}{modal==='letter'&&<ChristmasLetter/>}
   {modal==='gallery'&&<div className="gallery"><span className="eyebrow">2026 · OUR MEMORIES</span><h2>Little moments, kept forever.</h2><p>{photos.every(p=>p.demo)?'这些原创冬日插画，正在等待我们的照片。':'选一张照片，回到那一刻。'}</p><div className="gallery-grid">{photos.map((p,i)=><button key={p.id} aria-label={`查看第 ${i+1} 张照片`} onClick={()=>openPhoto(i)}><img src={p.thumb} alt={p.title||`回忆 ${i+1}`} loading="lazy"/><span>{String(i+1).padStart(2,'0')}</span></button>)}</div></div>}
   {modal==='help'&&<div className="help-panel"><Snowflake size={32} strokeWidth={1}/><span className="eyebrow">A FEW LITTLE SECRETS</span><h2>Make yourself at home.</h2><dl><div><dt>看看四周</dt><dd>拖动旋转；滚轮或双指缩放。</dd></div><div><dt>重温瞬间</dt><dd>轻触照片放大，左右滑动或按方向键浏览。</dd></div><div><dt>拆开惊喜</dt><dd>点击树下的礼物，或右下角 For you。</dd></div><div><dt>许一个愿</dt><dd>点击或长按树顶星星，点亮金色烟花。</dd></div><div><dt>留住这一刻</dt><dd>眼睛图标开启纯净观赏；ESC 退出弹窗。</dd></div></dl><div className="help-options"><button className="paper-action" onClick={()=>setPaused(v=>!v)}>{paused?<Play size={15}/>:<Pause size={15}/>} {paused?'恢复自动旋转':'暂停自动旋转'}</button><button className="paper-action" onClick={fullscreen}><Maximize size={15}/> 全屏观看</button></div><details><summary>摄像头隐藏玩法</summary><p>点击手掌图标后才会请求摄像头。握拳回到圣诞树，张手进入星河，拇指食指捏合选照片。手掌左右移动可旋转；双手指尖相接比心进入 Together，双手张开触发烟花。指尖会留下金色轨迹。</p><p>画面仅在你的设备上处理；关闭后立即释放摄像头。需要允许摄像头及支持 WebAssembly 的浏览器。</p></details></div>}
  </Modal>}
 </main>;
}
