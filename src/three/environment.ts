import * as THREE from 'three';
import { giftLayout, seeded } from './tree';

const NOISE = `float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.1+7.3)*.28+noise(p*4.3+1.7)*.17;}`;

/** 摄影棚式环境反射：左侧暖色柔光箱、右侧冷色轮廓光、下方烛光点。金属与玻璃靠它产生质感。 */
export function buildReflections(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene(), disposables: { dispose(): void }[] = [];
  const add = (geometry: THREE.BufferGeometry, color: string, power: number, p: [number, number, number]) => { const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }), mesh = new THREE.Mesh(geometry, material); mesh.position.set(...p); mesh.lookAt(0, 0, 0); scene.add(mesh); disposables.push(geometry, material); };
  add(new THREE.SphereGeometry(20, 24, 16), '#0a1426', 1, [0, 0, .001]);
  add(new THREE.PlaneGeometry(5, 8), '#ffdfb0', 7, [-8, 5, 6]);
  add(new THREE.PlaneGeometry(2, 10), '#7fa6dc', 6, [9, 3, -2]);
  add(new THREE.PlaneGeometry(9, 2), '#ffeccd', 3.4, [1, 10, 1]);
  add(new THREE.PlaneGeometry(14, 5), '#5c3a1c', 1, [0, -7, 5]);
  const random = seeded(8); for (let i = 0; i < 42; i++) { const a = random() * Math.PI * 2, y = random() * 9 - 4; add(new THREE.SphereGeometry(.16 + random() * .14, 8, 6), '#ffc06a', 22, [Math.cos(a) * 8, y, Math.sin(a) * 8]); }
  const generator = new THREE.PMREMGenerator(renderer), target = generator.fromScene(scene, .015); generator.dispose(); disposables.forEach(d => d.dispose()); return target;
}

export function buildEnvironment(mobile: boolean) {
  const group = new THREE.Group(), random = seeded(99);
  const shared = { uTime: { value: 0 }, uPink: { value: 0 }, uRatio: { value: 1 }, uScene: { value: 1 } };

  // 天空：天顶近黑，地平线留一层冷蓝和极淡的暖光；加抖动避免色带。
  const sky = new THREE.Mesh(new THREE.SphereGeometry(48, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: shared,
    vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform float uPink;varying vec3 vD;${NOISE}
      void main(){vec3 d=normalize(vD);float h=d.y;float around=atan(d.x,d.z);
        vec3 zenith=mix(vec3(.0012,.0022,.0062),vec3(.0052,.0022,.0058),uPink),mid=mix(vec3(.0035,.0088,.0225),vec3(.021,.0095,.0195),uPink),low=mix(vec3(.0085,.0200,.0430),vec3(.058,.025,.042),uPink);
        vec3 c=mix(low,mid,smoothstep(-.04,.22,h));c=mix(c,zenith,smoothstep(.12,.62,h));
        float cloud=fbm(vec2(sin(around)*2.6+cos(around)*1.3,h*5.0+cos(around)*2.0));c*=.74+.62*cloud;
        c+=mix(vec3(.030,.0150,.0050),vec3(.036,.0140,.0140),uPink)*exp(-pow((h+.01)*9.0,2.0))*(.45+.55*cloud);
        c+=(hash(gl_FragCoord.xy)-.5)*.0016;gl_FragColor=vec4(max(c,0.0),1.0);}` }));
  sky.renderOrder = -10; group.add(sky);

  const points = (count: number, place: (i: number) => [number, number, number], size: (i: number) => number, fragment: string, vertex: string, blending: THREE.Blending = THREE.AdditiveBlending) => {
    const position = new Float32Array(count * 3), aSize = new Float32Array(count), aSeed = new Float32Array(count);
    for (let i = 0; i < count; i++) { position.set(place(i), i * 3); aSize[i] = size(i); aSeed[i] = random(); }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(position, 3)); geometry.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1)); geometry.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
    const mesh = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms: shared, transparent: true, depthWrite: false, blending, vertexShader: `attribute float aSize,aSeed;uniform float uTime,uRatio,uScene;varying float vA,vSeed;void main(){vSeed=aSeed;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;${vertex}}`, fragmentShader: `uniform float uPink;varying float vA,vSeed;void main(){float d=length(gl_PointCoord-.5)*2.0;if(d>1.0)discard;${fragment}}` }));
    mesh.frustumCulled = false; group.add(mesh); return mesh;
  };
  // 星空：多数极小，少数明亮。
  points(mobile ? 420 : 900, () => { const a = random() * Math.PI * 2, y = Math.pow(random(), .8) * .94 + .04, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r * 44, y * 44, Math.sin(a) * r * 44]; }, () => .7 + Math.pow(random(), 9) * 2.6,
    'gl_FragColor=vec4(mix(vec3(.62,.75,1.0),vec3(1.0,.86,.66),step(.72,vSeed))*exp(-d*d*4.0)*vA,1.0);', 'gl_PointSize=max(1.2,aSize*1.7*uRatio);vA=(.20+.22*aSize)*(.72+.28*sin(uTime*(.4+aSeed)+aSeed*90.0));').renderOrder = -9;

  // 远处松林：低分辨率绘制，放大后自然虚化，形成景深。
  const canvas = document.createElement('canvas'); canvas.width = 48; canvas.height = 96; const g = canvas.getContext('2d')!; g.fillStyle = '#fff';
  for (let i = 0; i < 13; i++) { const y = 5 + i * 6.6, w = 2 + i * 1.55; g.globalAlpha = .82; g.beginPath(); g.moveTo(24, y - 8); g.lineTo(24 + w + (i % 3), y + 6); g.lineTo(24, y + 3); g.lineTo(24 - w - ((i + 1) % 3), y + 6); g.fill(); }
  const fir = new THREE.CanvasTexture(canvas); const forest = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 2).translate(0, .95, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, uMap: { value: fir } },
    vertexShader: 'varying vec2 vUv;varying float vFar;void main(){vUv=uv;vec4 w=instanceMatrix*vec4(position,1.0);vFar=length(w.xz);gl_Position=projectionMatrix*modelViewMatrix*w;}',
    fragmentShader: 'uniform sampler2D uMap;uniform float uPink,uScene;varying vec2 vUv;varying float vFar;void main(){float a=texture2D(uMap,vUv).a;float f=smoothstep(15.0,30.0,vFar);vec3 c=mix(mix(vec3(.0016,.0042,.0085),vec3(.0062,.0135,.0270),f),mix(vec3(.010,.0045,.0085),vec3(.032,.0145,.0245),f),uPink);c+=vec3(.012,.016,.022)*smoothstep(.2,1.0,vUv.y)*(1.0-f)*.5;gl_FragColor=vec4(c,a*smoothstep(0.0,.12,vUv.y)*uScene);}' }), mobile ? 90 : 130);
  const o = new THREE.Object3D(), rows: { a: number; r: number; s: number }[] = []; for (let i = 0; i < forest.count; i++) rows.push({ a: random() * Math.PI * 2, r: 15.5 + random() * 15, s: 1.5 + random() * 2.1 });
  rows.sort((a, b) => b.r - a.r).forEach((t, i) => { o.position.set(Math.cos(t.a) * t.r, -.15, Math.sin(t.a) * t.r); o.rotation.set(0, Math.PI / 2 - t.a, 0); o.scale.set(t.s * (.8 + random() * .4), t.s, 1); o.updateMatrix(); forest.setMatrixAt(i, o.matrix); });
  forest.frustumCulled = false; forest.renderOrder = -8; group.add(forest);

  // 虚焦灯火：远处窗灯般的光斑，边缘略亮，像真实镜头散景。
  points(mobile ? 54 : 96, () => { const a = random() * Math.PI * 2, r = 13 + random() * 13; return [Math.cos(a) * r, .15 + Math.pow(random(), 1.9) * 3.6, Math.sin(a) * r]; }, () => .3 + Math.pow(random(), 2) * 1.15,
    'float a=smoothstep(1.0,.84,d)*(.55+.45*smoothstep(.35,.95,d));vec3 c=mix(mix(vec3(1.0,.50,.16),vec3(1.0,.74,.42),vSeed),vec3(1.0,.45,.50),uPink*.65);gl_FragColor=vec4(c*a*vA,1.0);', 'gl_PointSize=clamp(aSize*560.0*uRatio/-mv.z,3.0,64.0*uRatio);vA=(.035+.085*aSeed*aSeed)*(.75+.25*sin(uTime*(.2+aSeed*.4)+aSeed*40.0))*smoothstep(7.0,15.0,-mv.z)*(.25+.75*uScene);').renderOrder = -7;

  // 雪地：起伏、月光冷色、树下暖光、接触阴影与细碎闪光在同一材质里完成。
  const groundUniforms = { ...shared, uFade: { value: 1 }, uLight: { value: 0 }, uSpin: { value: 0 }, uGift: { value: 0 } };
  const ground = new THREE.Mesh(new THREE.CircleGeometry(30, mobile ? 72 : 110).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: groundUniforms,
    vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform float uTime,uPink,uFade,uLight,uSpin,uGift;varying vec3 vP;${NOISE}
      float relief(vec2 p){p=mat2(.80,.60,-.60,.80)*p;return noise(p*.23)*1.5+noise(p*.61+4.0)*.42+noise(p*1.9)*.050+noise(p*13.0)*.0035;}
      float gift(vec2 p,vec2 c,float r){vec2 q=p-c;return exp(-pow(length(q)/r,3.0)*1.1);}
      void main(){vec2 p=vP.xz;float r=length(p);float e=.06;
        float h=relief(p);vec3 n=normalize(vec3(relief(p-vec2(e,0))-relief(p+vec2(e,0)),e*2.6,relief(p-vec2(0,e))-relief(p+vec2(0,e))));
        vec3 view=normalize(cameraPosition-vP);
        float moon=max(0.0,dot(n,normalize(vec3(.55,.55,-.45))));
        vec3 snow=mix(vec3(.040,.066,.112),vec3(.118,.070,.096),uPink)*(.42+.92*moon);
        vec3 toTree=normalize(vec3(-p.x,1.25,-p.y));float warm=max(0.0,dot(n,toTree));
        float pool=exp(-pow(r/3.7,2.0))*.95+exp(-pow(r/7.5,2.0))*.16;
        snow+=mix(vec3(.62,.315,.105),vec3(.64,.31,.235),uPink)*pool*(.22+warm*.78)*uLight;
        float a=atan(p.y,p.x);float skirt=2.02+.11*sin(a*7.0+1.0)+.07*sin(a*13.0);
        float shade=1.0-.80*(1.0-smoothstep(skirt*.55,skirt*1.22,r))*max(uLight,.35);
        float s=sin(uSpin),c=cos(uSpin);vec2 q=vec2(c*p.x-s*p.y,s*p.x+c*p.y);
        ${giftLayout.map(g => `shade*=1.0-.78*uGift*gift(q,vec2(${g.x.toFixed(2)},${(g.z + .04).toFixed(2)}),${g.r.toFixed(2)});`).join('')}
        snow*=shade;
        vec2 cell=floor(p*34.0);float k=hash(cell);float spark=step(.985,k)*pow(max(0.0,sin(uTime*.6*(.4+k)+k*900.0+dot(view.xz,cell)*.35)),16.0)*smoothstep(.5,.1,length(fract(p*34.0)-.5));
        snow+=(vec3(.9,.72,.42)*pool*uLight*1.6+vec3(.10,.14,.22))*spark;
        snow+=(hash(gl_FragCoord.xy)-.5)*.002;
        float far=smoothstep(7.0,25.0,r);snow=mix(snow,mix(vec3(.0080,.0175,.0360),vec3(.050,.022,.036),uPink),far*.8);
        gl_FragColor=vec4(snow,(1.0-smoothstep(19.0,29.5,r))*uFade);}` }));
  ground.position.y = 0; ground.renderOrder = -6; group.add(ground);

  // 树后的柔和光晕，始终朝向镜头。
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(17, 15), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, uPower: { value: 0 } },
    vertexShader: 'varying vec2 vP;void main(){vP=uv*2.0-1.0;vec4 mv=viewMatrix*modelMatrix*vec4(0.0,0.0,0.0,1.0);mv.xy+=position.xy;mv.z-=4.5;gl_Position=projectionMatrix*mv;}',
    fragmentShader: `uniform float uPower,uPink;varying vec2 vP;${NOISE}void main(){float d=length(vP*vec2(1.12,1.0));float a=exp(-d*d*4.6)*(1.0-smoothstep(.7,1.0,d));vec3 c=mix(vec3(.052,.034,.021),vec3(.070,.030,.036),uPink);gl_FragColor=vec4(max(vec3(0.0),c*a+(hash(gl_FragCoord.xy)-.5)*.0014*a)*uPower,1.0);}` }));
  aura.position.set(0, 3.0, 0); aura.frustumCulled = false; aura.renderOrder = -5; group.add(aura);
  return { group, shared, ground, groundUniforms, auraUniforms: (aura.material as THREE.ShaderMaterial).uniforms };
}
