import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import gsap from 'gsap';
import { buildTree, buildGifts, treeRadius } from './tree';
import { buildEnvironment, buildReflections } from './environment';
import { buildParticles, buildSnow, buildFireworks } from './particles';
import { config } from '../config/sceneConfig';
import type { Mode, Theme } from '../config/sceneConfig';
import type { Photo } from '../data/photos';

type Callbacks={onPhoto:(index:number,origin?:{x:number;y:number})=>void;onGift:(index:number)=>void;onReady:()=>void;onFireworks:()=>void;onError:(message:string)=>void};
type PhotoObject={group:THREE.Group;tree:THREE.Vector3;galaxy:THREE.Vector3;heart:THREE.Vector3;angle:number;index:number};
export class SceneEngine {
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(40,1,.1,110);
  renderer:THREE.WebGLRenderer;controls:OrbitControls;composer:EffectComposer;bloom:UnrealBloomPass;
  root=new THREE.Group();environment:ReturnType<typeof buildEnvironment>;tree:ReturnType<typeof buildTree>;gifts=buildGifts();
  particles:ReturnType<typeof buildParticles>;snow:ReturnType<typeof buildSnow>;fireworks=buildFireworks();
  photos:PhotoObject[]=[];clickable:THREE.Object3D[]=[];
  state={galaxy:0,heart:0,intro:0,pink:0,firework:100,selected:-1,celebration:0};
  mode:Mode='tree';theme:Theme='classic';paused=false;started=false;disposed=false;
  reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  mobile=window.innerWidth<700 || navigator.hardwareConcurrency<=4;
  private ray=new THREE.Raycaster();private pointer=new THREE.Vector2();private localPointer=new THREE.Vector3();private plane=new THREE.Plane(new THREE.Vector3(0,0,1),0);
  private frame=0;private lastTime=0;private elapsed=0;private lastInteraction=0;private down={x:0,y:0,time:0};private hold=0;private pointerCount=0;private moved=false;
  private resizeObserver:ResizeObserver;private callbacks:Callbacks;private cleanups:(()=>void)[]=[];private tweens=new Set<gsap.core.Tween>();
  private materials:THREE.Material[]=[];private lowFrames=0;private samples=0;private fpsSum=0;private stats={fps:0,drawCalls:0,triangles:0,quality:'high'};
  private spread=1;private lightRig=new THREE.Group();private warm=new THREE.PointLight('#ffc673',6,9,2);private photoQuaternion=new THREE.Quaternion();private rawDelta=.016;
  private light:THREE.DirectionalLight;private ambient:THREE.HemisphereLight;private reflections:THREE.WebGLRenderTarget;
  private spin=0;private home=new THREE.Vector3();private homeRadius=1;private prepared=false;private photoLoads:Promise<void>[]=[];private lowered=false;private flying=false;private level=0;private spherical=new THREE.Spherical();private offset=new THREE.Vector3();private facing=new THREE.Quaternion();private cardNormal=new THREE.Vector3();
  constructor(private host:HTMLElement, photos:Photo[],callbacks:Callbacks){
    this.callbacks=callbacks;
    this.renderer=new THREE.WebGLRenderer({antialias:!this.mobile,alpha:false,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,this.mobile?config.pixelRatio.mobile:config.pixelRatio.desktop));
    this.renderer.setClearColor('#050812');this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.15;
    this.renderer.domElement.setAttribute('aria-label','可旋转的三维圣诞树。拖动旋转，滚轮或双指缩放。');this.renderer.domElement.setAttribute('role','img');host.appendChild(this.renderer.domElement);
    this.scene.fog=new THREE.FogExp2('#081322',.012);this.scene.add(this.root);
    this.reflections=buildReflections(this.renderer);this.scene.environment=this.reflections.texture;this.scene.environmentIntensity=.85;
    this.ambient=new THREE.HemisphereLight('#9db9e0','#4a2f18',.42);this.scene.add(this.ambient);
    this.light=new THREE.DirectionalLight('#ffe3b4',2.0);this.light.position.set(-4,6.5,6);this.lightRig.add(this.light);this.scene.add(this.lightRig);
    const rim=new THREE.DirectionalLight('#7fa8e6',3.0);rim.position.set(5,5.5,-5);this.lightRig.add(rim);
    const warm=this.warm;warm.position.set(-1,3,3);this.root.add(warm);
    const fill=new THREE.DirectionalLight('#ffd9a8',.45);fill.position.set(3,1.5,8);this.lightRig.add(fill);
    this.tree=buildTree(this.mobile,this.layoutPhotos(photos.length).map(({target})=>target.clone().setY(target.y+.42)));this.root.add(this.tree.group);this.clickable.push(this.tree.star);
    this.gifts.forEach(g=>{this.root.add(g.group);this.clickable.push(g.group);});
    this.particles=buildParticles(this.mobile?config.particleCount.mobile:config.particleCount.desktop);this.root.add(this.particles.points);
    this.snow=buildSnow(this.mobile?config.snowCount.mobile:config.snowCount.desktop);this.scene.add(this.snow.points,this.fireworks.points);
    this.environment=buildEnvironment(this.mobile);this.scene.add(this.environment.group);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.target.set(0,2.1,0);this.controls.enableDamping=true;this.controls.dampingFactor=.055;this.controls.enablePan=false;this.controls.minPolarAngle=Math.PI*.30;this.controls.maxPolarAngle=Math.PI*.59;this.controls.minDistance=8.5;this.controls.maxDistance=27;
    this.controls.addEventListener('start',this.onControlStart);this.controls.addEventListener('end',this.onControlEnd);
    const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:this.mobile?0:2});
    this.composer=new EffectComposer(this.renderer,target);this.composer.addPass(new RenderPass(this.scene,this.camera));
    this.bloom=new UnrealBloomPass(new THREE.Vector2(500,500),.24,.68,1.3);this.composer.addPass(this.bloom);this.composer.addPass(new OutputPass());
    this.renderer.info.autoReset=false;
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(host);this.resize();
    this.loadPhotoObjects(photos);
    const el=this.renderer.domElement;el.addEventListener('pointerdown',this.onDown);el.addEventListener('pointermove',this.onMove);el.addEventListener('pointerup',this.onUp);el.addEventListener('pointercancel',this.onCancel);el.addEventListener('webglcontextlost',this.onContextLost);
    document.addEventListener('visibilitychange',this.visibility);
    this.cleanups.push(()=>{el.removeEventListener('pointerdown',this.onDown);el.removeEventListener('pointermove',this.onMove);el.removeEventListener('pointerup',this.onUp);el.removeEventListener('pointercancel',this.onCancel);el.removeEventListener('webglcontextlost',this.onContextLost);document.removeEventListener('visibilitychange',this.visibility);});
    this.frame=requestAnimationFrame(this.animate);void this.prepare();
  }
  /** 信封页期间把所有材质、照片和模型提前送进显卡，开场中途就不会再停下来编译。 */
  private async prepare(){
    const pause=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
    try{
      await Promise.race([Promise.all(this.photoLoads),pause(8000)]);if(this.disposed)return;
      // 编译结果与渲染目标有关，必须用正式渲染时的同一个目标。
      this.renderer.setRenderTarget(this.composer.renderTarget1);const waiting=this.renderer.compile(this.scene,this.camera);this.renderer.setRenderTarget(null);
      for(const until=performance.now()+12000;waiting.size&&performance.now()<until;){
        await pause(30);if(this.disposed)return;
        waiting.forEach(m=>{const program=(this.renderer.properties.get(m) as {currentProgram?:{isReady():boolean}}).currentProgram;if(!program||program.isReady())waiting.delete(m);});
      }
      for(const p of this.photos){const map=(p.group.children[1] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>).material.map;if(map)this.renderer.initTexture(map);await pause(0);if(this.disposed)return;}
      // 全部显示着画一帧，画面此时被信封页遮住。
      const hidden:THREE.Object3D[]=[],culled:THREE.Object3D[]=[];
      this.scene.traverse(o=>{if(!o.visible){hidden.push(o);o.visible=true;}if(o.frustumCulled){culled.push(o);o.frustumCulled=false;}});
      this.composer.render();hidden.forEach(o=>{o.visible=false;});culled.forEach(o=>{o.frustumCulled=true;});
    }catch(e){console.warn('场景预热未完成，将在播放时准备。',e);}
    if(this.disposed)return;this.prepared=true;this.lastTime=0;this.callbacks.onReady();
  }
  private tween(target:object,vars:gsap.TweenVars){const complete=vars.onComplete;const t=gsap.to(target,{...vars,onComplete:()=>{this.tweens.delete(t);complete?.();}});this.tweens.add(t);return t;}
  /** 照片在树冠表面的位置：分层错开，始终贴着枝梢。 */
  private layoutPhotos(n:number){
    const tiers=Math.max(3,Math.ceil(n/6));
    return Array.from({length:n},(_,i)=>{const tier=i%tiers,slot=Math.floor(i/tiers),slots=Math.ceil((n-tier)/tiers),h=.2+tier/(tiers-1)*.55,angle=Math.PI/2+slot/slots*Math.PI*2+(tier%2?.50:0),y=.62+h*5.7+((i*37)%5-2)*.045,r=treeRadius(y)+.13;return {angle,target:new THREE.Vector3(Math.cos(angle)*r,y,Math.sin(angle)*r)};});
  }
  private loadPhotoObjects(photos:Photo[]){
    const loader=new THREE.TextureLoader();
    const n=photos.length,layout=this.layoutPhotos(n),paper=new THREE.MeshStandardMaterial({color:'#f6eedd',roughness:.82,metalness:0,envMapIntensity:.9});
    const wood=new THREE.MeshStandardMaterial({color:'#a9804c',roughness:.7}),thin=new THREE.LineBasicMaterial({color:'#8d6c37'});
    photos.forEach((photo,i)=>{
      const {angle,target}=layout[i];
      const group=new THREE.Group();group.position.copy(target);group.rotation.set(0,Math.PI/2-angle,(i%3-1)*.065);
      const w=.56,hCard=.67;
      const frame=new THREE.Mesh(new THREE.BoxGeometry(w,hCard,.024),paper);group.add(frame);
      const back=new THREE.Mesh(new THREE.PlaneGeometry(w-.065,hCard-.15),new THREE.MeshBasicMaterial({color:'#566b6a'}));back.position.set(0,.035,.014);group.add(back);
      let loaded=()=>{};this.photoLoads.push(new Promise<void>(resolve=>{loaded=resolve;}));
      loader.load(photo.thumb,texture=>{
        loaded();if(this.disposed){texture.dispose();return;}
        texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy());
        // 相框跟随照片比例，竖图不再留出过宽的侧边。
        const ratio=texture.image.width/texture.image.height,imageW=Math.min(.6,.62*ratio),imageH=imageW/ratio,cardH=imageH+.15;
        frame.geometry.dispose();frame.geometry=new THREE.BoxGeometry(imageW+.065,cardH,.024);clip.position.y=cardH/2+.017;thread.position.y=(cardH-hCard)/2;
        back.geometry.dispose();back.geometry=new THREE.PlaneGeometry(imageW,imageH);
        (back.material as THREE.Material).dispose();back.material=new THREE.MeshBasicMaterial({map:texture,color:new THREE.Color().setScalar(1.18)});
      },undefined,()=>{loaded();back.material=new THREE.MeshBasicMaterial({color:'#536259'});});
      const clip=new THREE.Mesh(new THREE.BoxGeometry(.036,.11,.05),wood);clip.position.set(0,hCard/2+.017,.02);group.add(clip);
      const thread=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,hCard/2,0),new THREE.Vector3(0,hCard/2+.18,-.07)]),thin);group.add(thread);
      group.traverse(o=>{o.userData={kind:'photo',index:i};});this.clickable.push(group);
      const ga=i/n*Math.PI*2,gr=2.4+(i%3)*.75;
      const obj={group,tree:target,galaxy:new THREE.Vector3(Math.cos(ga)*gr,3.2+Math.sin(ga*2)*1.05,Math.sin(ga)*gr*.8),heart:new THREE.Vector3(Math.cos(ga)*3.75,3.25+Math.sin(ga)*2.8,Math.sin(ga*2)*.45),angle,index:i};this.photos.push(obj);this.root.add(group);
    });
  }
  /** 开场镜头：从雪地低处贴近，环绕上升，再缓缓拉开到完整构图。整段是一条连续曲线。 */
  start(skip=false){
    if(this.started&&!skip)return;this.started=true;gsap.killTweensOf(this.state);
    if(skip||this.reduced){if(this.flying){this.flying=false;this.resize();}this.camera.position.copy(this.home);this.tween(this.state,{intro:1,duration:skip&&!this.reduced?.9:.1,ease:'power2.out'});this.controls.enabled=!this.paused;return;}
    this.tween(this.state,{intro:1,duration:6.7,delay:.25,ease:'sine.inOut'});
    this.flying=true;this.controls.enabled=false;this.setRatio(Math.min(this.renderer.getPixelRatio(),this.mobile?1.75:1)); // 镜头运动时略降精度，停稳后恢复
const shot={t:0};
    this.tween(shot,{t:1,duration:7.4,ease:'sine.inOut',onUpdate:()=>{
      if(!this.flying)return;const t=shot.t,rest=1-t,swell=Math.sin(Math.PI*Math.min(1,t*1.15));
      this.offset.copy(this.home).sub(this.controls.target);this.spherical.setFromVector3(this.offset);
      this.spherical.radius*=1-.30*swell*rest**.35;this.spherical.theta+=-.62*rest*rest*Math.min(1,t*8);this.spherical.phi+=.17*rest*Math.min(1,t*5);
      this.camera.position.setFromSpherical(this.spherical).add(this.controls.target);
    },onComplete:()=>{this.flying=false;this.controls.enabled=!this.paused;this.resize();}});
  }
  setMode(mode:Mode){this.mode=mode;
    // 进入爱心时转到最近的正面，避免从侧面看成一条线。
    if(mode==='together'){const y=this.root.rotation.y,turn=this.controls.getAzimuthalAngle()-y;this.tween(this.root.rotation,{y:y+turn-Math.PI*Math.round(turn/Math.PI),duration:this.reduced?.1:config.transitionSeconds,ease:'power2.inOut'});}
    this.tween(this.state,{galaxy:mode==='galaxy'?1:0,heart:mode==='together'?1:0,duration:this.reduced?.1:config.transitionSeconds,ease:'power2.inOut',overwrite:'auto'});this.lastInteraction=performance.now();}
  setTheme(theme:Theme){this.theme=theme;this.tween(this.state,{pink:theme==='pink'?1:0,duration:this.reduced?.1:1.8,ease:'sine.inOut'});}
  setPaused(value:boolean){this.paused=value;this.controls.enabled=!value&&!this.flying;this.lastInteraction=performance.now();}
  select(index:number){this.state.selected=index;this.setPaused(index>=0);}
  rotate(delta:number){this.root.rotation.y+=delta;this.lastInteraction=performance.now();}
  pointAt(x:number,y:number,pinch=false){this.pointer.set(x*2-1,1-y*2);this.ray.setFromCamera(this.pointer,this.camera);const hit=this.ray.intersectObjects(this.clickable,true).find(x=>x.object.userData.kind==='photo');if(pinch&&hit)this.callbacks.onPhoto(hit.object.userData.index);}
  openGift(index:number){const gift=this.gifts[index];this.tween(gift.lid.position,{y:gift.baseY+.9,z:-.2,duration:.65,ease:'power2.out'});this.tween(gift.lid.rotation,{x:-.8,z:.2,duration:.65});this.tween(gift.lid.position,{y:gift.baseY,z:0,duration:.8,delay:2.5});this.tween(gift.lid.rotation,{x:0,z:0,duration:.8,delay:2.5});}
  celebrate(){this.state.firework=0;this.fireworks.points.visible=true;this.tween(this.state,{firework:8,duration:this.reduced?2:8,ease:'none'});if(!this.reduced){this.tween(this.state,{celebration:.55,duration:2,ease:'sine.inOut',overwrite:'auto'});this.tween(this.state,{celebration:0,duration:2,delay:5.5,ease:'sine.inOut'});}}
  private resize(){
    const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;
    this.camera.aspect=w/h;this.camera.fov=w<700?43:40;
    const distance=Math.max(16.4,7.85/this.camera.aspect),halfFov=Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2));let target=w<700?2.75:2.1;
    // 让整棵树（星星顶 7.05 到底座前沿 -0.58）落在顶部文字与底部标题之间；矮屏自动缩小。
    this.camera.zoom=1;
    if(h>550||w<h){
      const top=w<=700?(h<=740?112:126):w<=1000?56:h<=800?86:100,bottom=w<=700?232:h<=800?222:248;
      const unit=h/(2*halfFov*distance);this.camera.zoom=THREE.MathUtils.clamp((h-top-bottom)/(7.63*unit),.45,1);
      const scaled=unit*this.camera.zoom,low=7.05-(h/2-top)/scaled,high=-.58+(h/2-bottom)/scaled;
      target=low>high?(low+high)/2:THREE.MathUtils.clamp(target,low,high);
    }
    // 竖屏时收拢星河与爱心，保证旋转到任何角度照片都不会超出屏幕（3.95 为照片最大环绕半径）。
    const halfWidth=halfFov/this.camera.zoom*this.camera.aspect*.94-.34/distance;
    this.spread=Math.min(1,distance*halfWidth/Math.hypot(1,halfWidth)/3.95);
    // 窗口变化（例如手机地址栏收起）时保留用户当前的视角。
    const before=this.home.lengthSq()?this.spherical.setFromVector3(this.offset.copy(this.camera.position).sub(this.controls.target)).clone():null,previous=this.homeRadius;
    this.controls.target.set(0,target,0);this.home.set(0,target+1,distance);this.homeRadius=Math.hypot(1,distance);
    if(before&&!this.flying){before.radius*=this.homeRadius/previous;this.camera.position.setFromSpherical(before).add(this.controls.target);}else if(!before)this.camera.position.copy(this.home);
    this.camera.lookAt(0,target,0);this.camera.updateProjectionMatrix();this.controls.update();
    // 大屏按总像素量限制渲染分辨率，兼顾清晰度与流畅度。
    if(!this.lowered&&!this.flying){const limit=this.mobile?config.pixelRatio.mobile:config.pixelRatio.desktop,ratio=Math.min(devicePixelRatio,limit,Math.max(1,Math.sqrt(2.2e6/(w*h))));this.renderer.setPixelRatio(ratio);this.composer.setPixelRatio(ratio);}
    this.renderer.setSize(w,h);this.composer?.setSize(w,h);
    this.syncPointScale();
  }
  private onControlStart=()=>{this.lastInteraction=performance.now();};
  private onControlEnd=()=>{this.lastInteraction=performance.now();};
  private getHit=(e:PointerEvent)=>{const rect=this.renderer.domElement.getBoundingClientRect();this.pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);this.ray.setFromCamera(this.pointer,this.camera);return this.ray.intersectObjects(this.clickable,true).find(hit=>{let p:THREE.Object3D|null=hit.object;while(p){if(!p.visible)return false;p=p.parent;}return true;});};
  private onDown=(e:PointerEvent)=>{if(this.paused)return;this.pointerCount++;this.down={x:e.clientX,y:e.clientY,time:performance.now()};this.moved=this.pointerCount>1;this.lastInteraction=performance.now();const hit=this.getHit(e);if(hit?.object.userData.kind==='star')this.hold=window.setTimeout(()=>{this.moved=true;this.callbacks.onFireworks();},650);};
  private onMove=(e:PointerEvent)=>{if(Math.hypot(e.clientX-this.down.x,e.clientY-this.down.y)>7){clearTimeout(this.hold);this.moved=true;}if(this.paused)return;const hit=this.getHit(e);this.renderer.domElement.style.cursor=hit?'pointer':this.pointerCount?'grabbing':'grab';this.ray.ray.intersectPlane(this.plane,this.localPointer);this.root.worldToLocal(this.localPointer);this.particles.uniforms.uPointer.value.copy(this.localPointer);};
  private onUp=(e:PointerEvent)=>{clearTimeout(this.hold);this.pointerCount=Math.max(0,this.pointerCount-1);if(this.paused||this.moved||performance.now()-this.down.time>600)return;const hit=this.getHit(e);if(!hit)return;const {kind,index}=hit.object.userData;if(kind==='photo')this.callbacks.onPhoto(index,{x:e.clientX,y:e.clientY});else if(kind==='gift'&&this.mode==='tree'){this.openGift(index);this.callbacks.onGift(index);}else if(kind==='star')this.callbacks.onFireworks();};
  private onCancel=()=>{clearTimeout(this.hold);this.pointerCount=0;this.moved=true;};
  private onContextLost=(e:Event)=>{e.preventDefault();this.callbacks.onError('三维画面暂时中断。你仍然可以打开相册、信件和祝福；刷新页面可重新加载场景。');};
  private visibility=()=>{if(document.hidden){cancelAnimationFrame(this.frame);}else{this.lastTime=0;this.frame=requestAnimationFrame(this.animate);}};
  private colorA=new THREE.Color();private colorB=new THREE.Color();
  private mixColor(target:THREE.Color,a:string,b:string){this.colorA.set(a);this.colorB.set(b);target.copy(this.colorA).lerp(this.colorB,this.state.pink);}
  private animate=(now:number)=>{
    if(this.disposed)return;this.frame=requestAnimationFrame(this.animate);if(!this.prepared||(!this.started&&this.lastTime&&now-this.lastTime<48))return; // 信封页遮着场景，降到约 20 帧
    this.rawDelta=this.lastTime?(now-this.lastTime)/1000:.016;const delta=Math.min(this.rawDelta,.1);this.lastTime=now;if(!this.reduced)this.elapsed+=delta;
    const {intro,galaxy,heart,pink}=this.state,t=this.elapsed,modeMix=galaxy+heart;
    // 自动旋转带惯性：起停都是渐变，不会突然开始或停住。
    const turning=this.started&&!this.paused&&!this.reduced&&!this.flying&&now-this.lastInteraction>config.resumeDelay;
    this.spin+=((turning?config.autoRotateSpeed:0)-this.spin)*(1-Math.exp(-delta*1.1));this.root.rotation.y+=delta*this.spin;
    this.controls.update();this.lightRig.rotation.y=this.controls.getAzimuthalAngle(); // 灯光跟随镜头，背面同样明亮
    const spread=1-(1-this.spread)*Math.min(1,modeMix);this.root.scale.setScalar(spread);this.root.position.y=3.2*(1-spread);
    const S=THREE.MathUtils.smoothstep,calm=1-S(modeMix,0,.8),lit=S(intro,.42,.95)*calm;
    this.warm.intensity=5*lit; // 树下暖光只照圣诞树，避免星河中的照片过曝
    // 开场自下而上生长；切换场景时自上而下化作星光。
    const fall=-.6+8.6*(1-S(modeMix,.02,.72));
    this.tree.reveal.value=Math.min(fall,-.6+8.6*S(intro,.14,.72));this.tree.decorReveal.value=Math.min(fall,-.6+8.6*S(intro,.36,.93));
    this.tree.foliage.visible=this.tree.reveal.value>-.4;this.tree.decorations.visible=this.tree.decorReveal.value>-.4;
    const starScale=S(intro,.80,.96)*(1-S(modeMix,0,.45)),starPop=starScale*(1+.22*Math.sin(Math.PI*starScale));this.tree.star.scale.setScalar(Math.max(.001,starPop));this.tree.star.rotation.y=Math.sin(t*.35)*.38;this.tree.starMat.emissiveIntensity=.30+Math.sin(t*1.4)*.07;
    this.tree.flareUniforms.uAlpha.value=starScale*(1+1.5*Math.sin(Math.PI*S(intro,.84,1)));this.tree.flareUniforms.uPink.value=this.tree.glowUniforms.uPink.value=pink;this.tree.starGlow.intensity=1.6*starScale;
    this.tree.time.value=t;
    const giftScale=S(intro,.62,.88)*(1-S(modeMix,0,.55));this.gifts.forEach((g,i)=>{const k=S(intro,.60+i*.06,.80+i*.06)*(1-S(modeMix,0,.55));g.group.scale.setScalar(Math.max(.001,k*(1+.14*Math.sin(Math.PI*k))));g.group.visible=k>.01;});
    const env=this.environment;env.shared.uTime.value=t;env.shared.uPink.value=pink;env.shared.uScene.value=1-S(modeMix,0,.9);env.groundUniforms.uSpin.value=this.root.rotation.y;env.groundUniforms.uGift.value=giftScale;env.groundUniforms.uLight.value=lit;env.groundUniforms.uFade.value=1-S(modeMix,0,.9);env.ground.visible=modeMix<.99;
    env.auraUniforms.uPower.value=(.25+.75*S(intro,.4,1))*(1-.45*Math.min(1,modeMix));
    this.particles.uniforms.uIntro.value=intro;this.particles.uniforms.uTime.value=t;this.particles.uniforms.uGalaxy.value=galaxy;this.particles.uniforms.uHeart.value=heart;this.particles.uniforms.uPink.value=pink;
    this.snow.uniforms.uTime.value=t;this.snow.uniforms.uPink.value=pink;this.fireworks.uniforms.uTime.value=this.state.firework;this.fireworks.points.visible=this.state.firework<8;
    this.photoQuaternion.copy(this.root.quaternion).invert().multiply(this.camera.quaternion);
    const sway=this.reduced?0:1;
    for(const p of this.photos){
      const pos=p.group.position;pos.copy(p.tree).multiplyScalar(1-modeMix).addScaledVector(p.galaxy,galaxy).addScaledVector(p.heart,heart);pos.lerp(p.heart,this.state.celebration*this.spread);
      const float=Math.max(modeMix,this.state.celebration);pos.y+=Math.sin(t*.8+p.index)*.035*float;
      // 依次沿弧线飞到枝头。
      const lag=(p.index%7)*.022,fly=S(intro,.50+lag,.80+lag),away=1-fly,ca=Math.cos(away*2.1),sa=Math.sin(away*2.1),wide=1+away*1.7,x=pos.x*wide,z=pos.z*wide;
      pos.x=ca*x-sa*z;pos.z=sa*x+ca*z;pos.y+=away*1.6;p.group.scale.setScalar(Math.max(.001,fly));p.group.visible=p.index!==this.state.selected&&fly>.01;
      p.group.rotation.set(0,Math.PI/2-p.angle,(p.index%3-1)*.055+Math.sin(t*.9+p.index*1.7)*.022*sway);
      // 朝向镜头一侧的照片略微转向观众，减少只看到相框侧边的情况。
      this.cardNormal.set(0,0,1).applyQuaternion(p.group.quaternion);this.facing.copy(this.photoQuaternion);const toward=this.cardNormal.dot(this.offset.set(0,0,1).applyQuaternion(this.facing));
      p.group.quaternion.slerp(this.photoQuaternion,Math.max(float,.42*S(toward,-.25,.55)));
    }
    this.mixColor(this.tree.matNeedles.color,'#3f7d57','#e2bccb');this.mixColor(this.tree.ornamentMaterials[0].color,'#8b1026','#c0668b');this.mixColor(this.tree.ribbonMat.color,'#caa04f','#d8a6ac');
    this.mixColor(this.tree.bowMaterial.color,'#4f0715','#c0668b');
    this.mixColor(this.light.color,'#ffe3b4','#ffd0d6');this.mixColor(this.ambient.color,'#9db9e0','#d9b7cf');
    this.colorA.set('#050812').lerp(this.colorB.set('#150e1c'),pink);this.renderer.setClearColor(this.colorA);this.mixColor((this.scene.fog as THREE.FogExp2).color,'#081322','#291a2b');
    this.level+=((this.state.firework<6?1:0)-this.level)*(1-Math.exp(-delta*2.2));this.renderer.toneMappingExposure=1.15-.26*this.level;
    this.renderer.info.reset();this.composer.render();
    if(this.started&&intro>.99&&!this.paused){this.samples++;this.fpsSum+=this.rawDelta;if(this.rawDelta>.043)this.lowFrames++;if(this.samples>=150){this.stats={fps:Math.round(this.samples/this.fpsSum),drawCalls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,quality:this.bloom.enabled?'high':'adaptive'};if(this.lowFrames>100&&this.bloom.enabled)this.reduceQuality();this.samples=this.lowFrames=this.fpsSum=0;}}
  };
  /** 分两级降低画质：先降分辨率，仍然吃力才关闭 Bloom；镜头位置保持不变。 */
  private reduceQuality(){
    this.lowered=true;
    const ratio=this.renderer.getPixelRatio();
    if(ratio>1.01){const next=ratio>1.3?Math.max(1,ratio*.72):1;this.renderer.setPixelRatio(next);this.composer.setPixelRatio(next);this.syncPointScale();}
    else{this.particles.points.geometry.setDrawRange(0,this.mobile?6000:16000);this.bloom.enabled=false;}
  }
  private setRatio(ratio:number){if(Math.abs(ratio-this.renderer.getPixelRatio())<.01)return;this.renderer.setPixelRatio(ratio);this.composer.setPixelRatio(ratio);this.syncPointScale();}
  private syncPointScale(){
    const ratio=this.renderer.getPixelRatio(),h=this.host.clientHeight;for(const u of [this.particles.uniforms,this.snow.uniforms,this.fireworks.uniforms,this.environment.shared])u.uRatio.value=ratio;
    this.tree.glowUniforms.uScale.value=h*ratio*this.camera.zoom/(2*Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2)));
  }
  getStats(){return {...this.stats,particles:this.particles.points.geometry.drawRange.count===Infinity?this.particles.points.geometry.getAttribute('position').count:this.particles.points.geometry.drawRange.count,photos:this.photos.length,pixelRatio:this.renderer.getPixelRatio()};}
  dispose(){this.disposed=true;cancelAnimationFrame(this.frame);clearTimeout(this.hold);this.resizeObserver.disconnect();this.cleanups.forEach(fn=>fn());this.tweens.forEach(t=>t.kill());this.controls.dispose();const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();this.scene.traverse(o=>{const mesh=o as THREE.Mesh;if(mesh.geometry)geometries.add(mesh.geometry);if(mesh.material)(Array.isArray(mesh.material)?mesh.material:[mesh.material]).forEach(m=>materials.add(m));});materials.forEach(m=>{Object.values(m).forEach(v=>{if(v instanceof THREE.Texture)textures.add(v);});m.dispose();});geometries.forEach(g=>g.dispose());textures.forEach(t=>t.dispose());this.materials.forEach(m=>m.dispose());this.reflections.dispose();this.composer.dispose();this.bloom.dispose();this.renderer.dispose();this.renderer.domElement.remove();}
}
