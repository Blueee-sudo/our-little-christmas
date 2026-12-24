import * as THREE from 'three';
import { seeded, treeRadius } from './tree';

/** 立体爱心的隐式曲面；从中心沿射线二分求出表面，体积均匀、没有中缝。 */
const heartField = (x: number, y: number, z: number) => { const a = x * x + 2.25 * z * z + y * y - 1; return a * a * a - x * x * y * y * y - .1125 * z * z * y * y * y; };

export function buildParticles(count: number) {
  const random = seeded(71), tree = new Float32Array(count * 3), galaxy = new Float32Array(count * 3), heart = new Float32Array(count * 3), seed = new Float32Array(count), size = new Float32Array(count), core = new Float32Array(count);
  const normal = () => (random() + random() + random() - 1.5) / 1.5;
  for (let i = 0; i < count; i++) {
    const h = 1 - Math.sqrt(random()), a = random() * Math.PI * 2, y = .5 + h * 5.9, r = treeRadius(y) * (.92 + Math.pow(random(), 1.6) * .62) + .05;
    tree.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    // 星河：明亮核心、三条旋臂，外围逐渐稀薄。
    const bulge = random() < .20, gr = bulge ? Math.abs(normal()) * 1.35 : .5 + Math.pow(random(), .72) * 4.5, arm = (i % 3) * Math.PI * 2 / 3, ga = bulge ? random() * Math.PI * 2 : Math.log(gr + .55) * 2.75 + arm + normal() * (.52 - gr * .035) * (random() < .25 ? 2.3 : 1);
    const thick = bulge ? normal() * .48 * Math.exp(-gr * .8) : normal() * (.12 + gr * .03);
    galaxy.set([Math.cos(ga) * gr, thick + 3.4 + Math.sin(ga) * gr * .30, Math.sin(ga) * gr * .74], i * 3); core[i] = Math.exp(-gr * .62);
    const u = random() * 2 - 1, phi = random() * Math.PI * 2, q = Math.sqrt(1 - u * u), dx = Math.cos(phi) * q, dy = u, dz = Math.sin(phi) * q;
    let low = 0, high = 1.7; for (let k = 0; k < 12; k++) { const m = (low + high) / 2; if (heartField(dx * m, dy * m, dz * m) < 0) low = m; else high = m; }
    const shell = low * (random() < .68 ? .90 + random() * .11 : Math.cbrt(random()) * .92);
    const hx = dx * shell, hy = dy * shell, notch = hy > 0 ? 1 - .30 * Math.exp(-((hx / .27) ** 2)) * Math.min(1, hy * 1.4) : 1;
    heart.set([hx * 2.46, 3.12 + hy * notch * 2.36, dz * shell * 1.55], i * 3);
    seed[i] = random(); const k = random(); size[i] = k < .80 ? .45 + random() * .55 : k < .994 ? 1.1 + random() * 1.0 : 2.6 + random() * 2.0;
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, data, n] of [['position', tree, 3], ['aGalaxy', galaxy, 3], ['aHeart', heart, 3], ['aSeed', seed, 1], ['aSize', size, 1], ['aCore', core, 1]] as const) geometry.setAttribute(name, new THREE.BufferAttribute(data, n));
  const uniforms = { uTime: { value: 0 }, uGalaxy: { value: 0 }, uHeart: { value: 0 }, uIntro: { value: 0 }, uPink: { value: 0 }, uRatio: { value: 1 }, uPointer: { value: new THREE.Vector3(100, 100, 100) } };
  const material = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 aGalaxy,aHeart;attribute float aSeed,aSize,aCore;uniform float uTime,uGalaxy,uHeart,uIntro,uRatio;uniform vec3 uPointer;varying float vSeed,vAlpha,vCore,vBig;
      vec2 turn(vec2 p,float a){float s=sin(a),c=cos(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
      void main(){vSeed=aSeed;vBig=smoothstep(2.4,3.6,aSize);
        // 每颗粒子错开出发，切换时像一阵风，而不是整体平移。
        float delay=fract(aSeed*7.31)*.34;float g=smoothstep(delay,delay+.66,uGalaxy),t=smoothstep(delay,delay+.66,uHeart);float m=min(1.0,g+t);
        vec3 gal=aGalaxy;vec3 hrt=aHeart;
        float phase=fract(uTime*.92);float beat=1.0+.030*(exp(-phase*9.0)*sin(phase*22.0)+.6*exp(-fract(phase+.72)*10.0)*sin(fract(phase+.72)*20.0));hrt=(hrt-vec3(0.0,3.18,0.0))*beat+vec3(0.0,3.18,0.0);
        vec3 home=position;home.y=mix(home.y,.3+mod(home.y+uTime*(.05+.09*aSeed),6.6),1.0);home.xz=turn(home.xz,uTime*(.02+.05*aSeed));
        vec3 p=home*(1.0-m)+(gal*g+hrt*t)*(m/max(.0001,g+t));
        float mid=sin(3.14159*m);p.xz=turn(p.xz,mid*(.9+.5*aSeed));p.xz*=1.0+mid*.22*aSeed;p.y+=mid*(aSeed-.5)*1.3;
        p+=vec3(sin(uTime*.7+aSeed*99.0),cos(uTime*.6+aSeed*70.0),sin(uTime*.3+aSeed*50.0))*.035;
        // 开场：从雪地螺旋升起，由下往上落到各自的位置。
        float level=clamp(position.y/6.4+(fract(aSeed*61.7)-.5)*.34,0.0,1.0);float b=smoothstep(level*.50,level*.50+.42,uIntro);float s=(1.0-b);
        float around=fract(aSeed*47.7)*6.283,far=2.2+4.2*fract(aSeed*91.3);vec3 rise=vec3(cos(around)*far,.05+.9*pow(fract(aSeed*23.1),3.0),sin(around)*far);vec3 start=mix(rise,p,b);start.xz=turn(start.xz,s*s*5.5);p=start;
        vec3 delta=p-uPointer;p+=normalize(delta+.001)*exp(-dot(delta,delta)*2.0)*.18;
        vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(aSize*(1.0+vBig*1.2)*38.0*uRatio/-mv.z,1.1,30.0*uRatio);
        float twinkle=.55+.45*sin(uTime*(.5+aSeed*1.9)+aSeed*177.0);float opening=smoothstep(.01,.10,uIntro)*(1.0-smoothstep(.72,1.0,uIntro));
        float dust=step(.955,fract(aSeed*13.7))*smoothstep(.75,1.0,uIntro)*(1.0-m)*smoothstep(0.0,.5,home.y)*smoothstep(6.8,5.6,home.y);
        float modes=max(uGalaxy,uHeart);vCore=aCore*g;
        vAlpha=(modes*(.34+.55*pow(aSeed,3.0)+-aCore*g*.20)+opening*(.12+.42*pow(aSeed,4.0))+dust*.62)*twinkle*mix(1.0,.20,vBig);
      }`,
    fragmentShader: `uniform float uPink,uHeart,uGalaxy;varying float vSeed,vAlpha,vCore,vBig;void main(){float d=length(gl_PointCoord-.5)*2.0;if(d>1.0)discard;
      float grain=exp(-d*d*5.5)+.55*exp(-d*d*34.0);float disc=smoothstep(1.0,.78,d)*(.55+.45*d);float a=mix(grain,disc,vBig)*vAlpha;
      vec3 gold=mix(vec3(1.0,.43,.095),vec3(1.0,.70,.34),vSeed),pearl=vec3(1.0,.90,.76),rose=vec3(1.0,.36,.38);
      vec3 c=mix(gold,pearl,step(.80,fract(vSeed*5.3)));c=mix(c,pearl,vCore*.75);c=mix(c,vec3(.55,.68,1.0),uGalaxy*step(.90,fract(vSeed*9.1))*(1.0-vCore)*.8);
      c=mix(c,rose,max(uPink*.7,uHeart)*step(.46,fract(vSeed*3.7))*.85);gl_FragColor=vec4(c*a,1.0);}` });
  const points = new THREE.Points(geometry, material); points.frustumCulled = false; return { points, uniforms };
}

export function buildSnow(count:number) {
  const random=seeded(36),positions=new Float32Array(count*3),seeds=new Float32Array(count);
  for(let i=0;i<count;i++){positions.set([(random()-.5)*32,random()*17,(random()-.5)*22],i*3);seeds[i]=random();}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('aSeed',new THREE.BufferAttribute(seeds,1));
  const uniforms={uTime:{value:0},uRatio:{value:1},uPink:{value:0}};
  const material=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
    vertexShader:`attribute float aSeed;uniform float uTime,uRatio;varying float vAlpha;void main(){vec3 p=position;p.y=mod(p.y-uTime*(.16+aSeed*.32)+34.0,17.0)-4.0;p.x+=sin(uTime*(.18+.2*aSeed)+aSeed*50.0)*.7;p.z+=cos(uTime*.23+aSeed*31.0)*.35;vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;float big=pow(aSeed,6.0);gl_PointSize=clamp((14.0+aSeed*26.0+big*70.0)*uRatio/-mv.z,1.0,17.0*uRatio);float near=smoothstep(3.0,8.0,-mv.z);vAlpha=(.14+aSeed*.42)*mix(1.0,.42,big)*near;}`,
    fragmentShader:`uniform float uPink;varying float vAlpha;void main(){float d=length(gl_PointCoord-.5)*2.0;if(d>1.0)discard;gl_FragColor=vec4(mix(vec3(.85,.91,1.0),vec3(1.0,.8,.87),uPink),exp(-d*d*3.0)*vAlpha);}`});
  return {points:new THREE.Points(geometry,material),uniforms};
}

export function buildFireworks() {
  const count=5600,random=seeded(2525),positions=new Float32Array(count*3),velocity=new Float32Array(count*3),delay=new Float32Array(count),life=new Float32Array(count);
  for(let i=0;i<count;i++){
    const burst=Math.floor(i/700),theta=random()*Math.PI*2,z=random()*2-1,speed=1.0+random()*1.8;
    const centers=[[-3.4,5.8,-1],[2.9,6.6,-2],[-1.4,8,-3],[3.7,4,-1],[-3.5,3.5,-1],[.6,7.2,-2],[2,5,-1],[-2.5,6.5,-2]];
    positions.set(centers[burst],i*3);velocity.set([Math.cos(theta)*Math.sqrt(1-z*z)*speed,Math.sin(theta)*Math.sqrt(1-z*z)*speed,z*speed*.6],i*3);delay[i]=burst*.55+random()*.04;life[i]=random();
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('aVelocity',new THREE.BufferAttribute(velocity,3));geometry.setAttribute('aDelay',new THREE.BufferAttribute(delay,1));geometry.setAttribute('aLife',new THREE.BufferAttribute(life,1));
  const uniforms={uTime:{value:100},uRatio:{value:1}};
  const mat=new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`attribute vec3 aVelocity;attribute float aDelay,aLife;uniform float uTime,uRatio;varying float vAlpha,vLife;void main(){float t=uTime-aDelay;float tail=mod(aLife*30.0,1.0)*.15;t-=tail;vec3 p=position+aVelocity*(1.0-exp(-max(t,0.0)*.7))*1.65;p.y-=.43*t*t;vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=(2.0+aLife*2.0)*uRatio;vAlpha=step(0.0,t)*(1.0-smoothstep(.5,2.7,t));vLife=aLife;}`,
    fragmentShader:`varying float vAlpha,vLife;void main(){float d=length(gl_PointCoord-.5)*2.0;if(d>1.0)discard;gl_FragColor=vec4(mix(vec3(1.0,.51,.13),vec3(1.0,.93,.65),vLife)*2.0,exp(-d*d*4.0)*vAlpha);}`});
  const points=new THREE.Points(geometry,mat);points.frustumCulled=false;return {points,uniforms};
}
