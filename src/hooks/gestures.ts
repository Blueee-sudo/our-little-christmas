import type { Mode } from '../config/sceneConfig';
type Options={mode:(m:Mode)=>void;rotate:(delta:number)=>void;point:(x:number,y:number,pinch:boolean)=>void;fireworks:()=>void;trail:(x:number,y:number)=>void;status:(s:string)=>void;signal:AbortSignal};
export async function startGestures(options:Options){
 if(!navigator.mediaDevices?.getUserMedia)throw new Error('此浏览器无法使用摄像头。请在 HTTPS 或本机 localhost 中打开。');
 const stream=await navigator.mediaDevices.getUserMedia({video:{width:640,height:480,facingMode:'user'},audio:false});
 const video=document.createElement('video');video.muted=true;video.playsInline=true;video.srcObject=stream;
 let landmarker:import('@mediapipe/tasks-vision').HandLandmarker|null=null,frame=0,stopped=false;
 const stop=()=>{stopped=true;cancelAnimationFrame(frame);stream.getTracks().forEach(t=>t.stop());video.pause();video.srcObject=null;landmarker?.close();};
 options.signal.addEventListener('abort',stop,{once:true});
 if(options.signal.aborted){stop();throw new DOMException('Cancelled','AbortError');}
 try {
  options.status('正在本地加载手势模型…');
  const {FilesetResolver,HandLandmarker}=await import('@mediapipe/tasks-vision');
  if(stopped)throw new DOMException('Cancelled','AbortError');
  const fileset=await FilesetResolver.forVisionTasks('/mediapipe/wasm');
  landmarker=await HandLandmarker.createFromOptions(fileset,{baseOptions:{modelAssetPath:'/mediapipe/hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.65,minTrackingConfidence:.65,minHandPresenceConfidence:.6});
  if(stopped){landmarker.close();throw new DOMException('Cancelled','AbortError');}
  await video.play();options.status('手势已开启 · 张手看星河，握拳回树，捏合选照片');
  let last=0,lastSwitch=0,stable=0,lastKind='',smoothX=.5,smoothY=.5,previousPalm=.5,pinchReady=true;
  const distance=(a:{x:number;y:number},b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y);
  const tick=(now:number)=>{
   if(stopped)return;frame=requestAnimationFrame(tick);if(now-last<80||video.readyState<2)return;last=now;
   const result=landmarker!.detectForVideo(video,now);const hands=result.landmarks;if(!hands.length){stable=0;return;}
   const hand=hands[0],palm=1-hand[9].x,x=1-hand[8].x,y=hand[8].y;
   smoothX+=(x-smoothX)*.28;smoothY+=(y-smoothY)*.28;options.trail(smoothX,smoothY);
   const scale=distance(hand[0],hand[9]);const pinch=distance(hand[4],hand[8])<scale*.28;
   options.point(smoothX,smoothY,pinch&&pinchReady&&now-lastSwitch>900);if(pinch&&pinchReady){pinchReady=false;lastSwitch=now;}if(!pinch)pinchReady=true;
   const opened=(h:typeof hand)=>[8,12,16,20].filter((tip)=>distance(h[tip],h[0])>distance(h[tip-2],h[0])*1.14).length;
   const open=opened(hand);let kind=open>=4?'galaxy':open===0&&!pinch?'tree':'';
   if(hands.length===2){const other=hands[1];if(distance(hand[8],other[8])<.13&&distance(hand[4],other[4])<.15)kind='together';else if(open>=4&&opened(other)>=4&&distance(hand[9],other[9])>.5)kind='fireworks';}
   if(kind===lastKind)stable++;else{stable=0;lastKind=kind;}
   if(stable>=9&&kind&&now-lastSwitch>3000){if(kind==='fireworks')options.fireworks();else options.mode(kind as Mode);lastSwitch=now;stable=0;}
   const move=palm-previousPalm;if(Math.abs(move)<.12&&Math.abs(move)>.004&&open>=3)options.rotate(move*1.7);previousPalm=palm;
  };frame=requestAnimationFrame(tick);
  return stop;
 }catch(error){stop();throw error;}
}
