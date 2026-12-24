import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type Uniform<T> = { value: T };
export function seeded(seed = 2026) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const GOLD = '#d8a951';
const UP = new THREE.Vector3(0, 1, 0);
const BASE = .62, HEIGHT = 5.8;
/** 树冠在某一高度的外轮廓半径；所有装饰都以它为准，避免悬空。 */
export const treeRadius = (y: number) => 2.24 * Math.pow(THREE.MathUtils.clamp(1 - (y - BASE) / HEIGHT, 0, 1), .9) + .05;

/** 把同一材质的静态网格合批。带贴图的材质保留 uv。 */
function batchStaticMeshes(group: THREE.Group) {
  group.updateWorldMatrix(true, true);
  const inverse = group.matrixWorld.clone().invert(), batches = new Map<THREE.Material, { geometries: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }>();
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh || Array.isArray(object.material)) return;
    const batch = batches.get(object.material) ?? { geometries: [], meshes: [] };
    const geometry = object.geometry.clone().applyMatrix4(inverse.clone().multiply(object.matrixWorld));
    const keep = ['position', 'normal', ...((object.material as THREE.MeshStandardMaterial).map ? ['uv'] : [])];
    for (const key of Object.keys(geometry.attributes)) if (!keep.includes(key)) geometry.deleteAttribute(key);
    batch.geometries.push(geometry.index ? geometry.toNonIndexed() : geometry); if (geometry.index) geometry.dispose();
    batch.meshes.push(object); batches.set(object.material, batch);
  });
  for (const [material, batch] of batches) {
    const merged = mergeGeometries(batch.geometries, false); batch.geometries.forEach(g => g.dispose()); if (!merged) continue;
    const originals = new Set<THREE.BufferGeometry>(); batch.meshes.forEach(mesh => { originals.add(mesh.geometry); mesh.removeFromParent(); });
    originals.forEach(g => g.dispose()); group.add(new THREE.Mesh(merged, material));
  }
}

/** 从下到上的显现效果：带噪声的边缘与一圈金色余烬，开场与场景切换共用。 */
function applyReveal(material: THREE.Material, reveal: Uniform<number>, extra?: (shader: THREE.WebGLProgramParametersWithUniforms) => void, ember = .9) {
  // 着色器内容随参数变化，必须区分缓存，否则不同材质会误用同一份程序。
  material.customProgramCacheKey = () => `reveal|${ember}|${extra?.toString() ?? ''}`;
  material.onBeforeCompile = shader => {
    shader.uniforms.uReveal = reveal;
    shader.vertexShader = 'varying vec3 vReveal;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 revealPosition=vec4(position,1.0);
      #ifdef USE_INSTANCING
        revealPosition=instanceMatrix*revealPosition;
      #endif
      vReveal=(modelMatrix*revealPosition).xyz;`);
    shader.fragmentShader = 'uniform float uReveal;varying vec3 vReveal;\n' + shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      float revealEdge=uReveal-vReveal.y-.22*sin(vReveal.x*7.0+vReveal.z*5.0)*sin(vReveal.z*9.0-vReveal.x*3.0);
      if(revealEdge<0.0)discard;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance+=vec3(1.0,.52,.14)*${ember.toFixed(2)}*smoothstep(.42,0.0,revealEdge);`);
    extra?.(shader);
  };
}

/** 双面切割的立体五角星。 */
export function starGeometry(radius: number, depth = .09) {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? radius * .43 : radius; points.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); }
  const vertices: number[] = [];
  for (let i = 0; i < 10; i++) { const p = points[i], q = points[(i + 1) % 10]; vertices.push(0, 0, depth, p.x, p.y, 0, q.x, q.y, 0, 0, 0, -depth, q.x, q.y, 0, p.x, p.y, 0); }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); geometry.computeVertexNormals(); return geometry;
}

/** 由横截面推出的缎带曲面。 */
function strip(rows: number, columns: number, at: (t: number, v: number) => [number, number, number]) {
  const position: number[] = [], index: number[] = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) position.push(...at(i / rows, j / columns * 2 - 1));
  for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) { const a = i * (columns + 1) + j, b = a + columns + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setIndex(index); geometry.computeVertexNormals(); return geometry;
}

const velvet = (color: string) => new THREE.MeshPhysicalMaterial({ color, roughness: .82, metalness: 0, sheen: 1, sheenRoughness: .38, sheenColor: new THREE.Color('#7d1c2c'), side: THREE.DoubleSide, envMapIntensity: .5 });

/** 立体蝴蝶结：鼓起的双环、中心结与燕尾飘带。 */
export function makeBow(scale: number, material: THREE.Material) {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    group.add(new THREE.Mesh(strip(18, 4, (t, v) => {
      const s = Math.sin(Math.PI * t), w = .05 + .17 * Math.pow(s, .8);
      return [side * .52 * s, .07 * s + v * w, .13 * Math.sin(Math.PI * 2 * t) + .045 * (1 - v * v) * s];
    }), material));
    group.add(new THREE.Mesh(strip(10, 2, (t, v) => [
      side * (.05 + .25 * t + .04 * Math.sin(t * 5)) + v * (.045 + .055 * t),
      -.56 * t - (t > .95 ? Math.abs(v) * .09 : 0),
      -.02 + .06 * Math.sin(t * 6 + side),
    ]), material));
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 9), material); knot.scale.set(.85, 1.05, .75); knot.position.z = .05; group.add(knot);
  group.scale.setScalar(scale); return group;
}

/** 一小枝松针，沿 +Y 生长，法线朝外，受光柔和不闪烁。 */
function sprigGeometry(count: number, wide: number) {
  const position: number[] = [], normal: number[] = [], tip: number[] = [];
  const radial = new THREE.Vector3(), direction = new THREE.Vector3(), width = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1), a = i * 2.39996, spread = THREE.MathUtils.lerp(1.02, .35, t * t);
    radial.set(Math.cos(a), 0, Math.sin(a) * .8).normalize();
    direction.copy(radial).multiplyScalar(Math.sin(spread)).addScaledVector(UP, Math.cos(spread)).normalize();
    width.crossVectors(direction, radial).normalize(); if (width.lengthSq() < .1) width.set(0, 0, 1);
    const length = .34 * (1 - t * .42) * (.85 + .3 * ((i * 7) % 5) / 5), y = t * .93;
    const base = radial.clone().multiplyScalar(.012).add(new THREE.Vector3(0, y, 0)), end = base.clone().addScaledVector(direction, length);
    for (const p of [base.clone().addScaledVector(width, wide), base.clone().addScaledVector(width, -wide), end]) position.push(p.x, p.y, p.z);
    n.copy(radial).multiplyScalar(.8).addScaledVector(direction, .5).normalize();
    for (let k = 0; k < 3; k++) normal.push(n.x, n.y, n.z);
    tip.push(.12, .12, 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); geometry.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1));
  return geometry;
}

export function buildTree(mobile: boolean, photoAnchors: THREE.Vector3[] = []) {
  const random = seeded(), between = (a: number, b: number) => a + random() * (b - a);
  const group = new THREE.Group(), foliage = new THREE.Group(), decorations = new THREE.Group(); group.add(foliage, decorations);
  const reveal = { value: -1 }, decorReveal = { value: -1 }, time = { value: 0 };
  const dummy = new THREE.Object3D();

  // 照片前方留空：松针、灯泡和丝带都不能挡住人脸。
  const cards = photoAnchors.map(a => { const r = Math.hypot(a.x, a.z); return { y: a.y - .42, r, x: a.x / r, z: a.z / r }; });
  const blocks = (p: THREE.Vector3, half = .36, tall = .40, behind = .07) => cards.some(c => Math.abs(p.y - c.y) < tall && Math.abs(p.z * c.x - p.x * c.z) < half && p.x * c.x + p.z * c.z > c.r - behind);

  // ---------- 灯串：先定位置，再把暖光烘焙到附近的松针 ----------
  const bulbCount = mobile ? 300 : 440, bulbs: THREE.Vector3[] = [], wire: THREE.Vector3[] = [];
  const strung = Math.floor(bulbCount * .72);
  for (let i = 0; i < strung; i++) {
    // 越往下线越长：按弧长近似均匀分布。
    const h = 1 - Math.sqrt(1 - i / strung * .985), angle = h * Math.PI * 2 * 7.2 + .4;
    const y = BASE + .16 + h * (HEIGHT - .35) + Math.sin(angle * 5.3) * .055 + between(-.03, .03);
    const r = treeRadius(y) * (1 + Math.sin(angle * 8.1) * .035) + between(-.05, .035);
    const p = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r); if (blocks(p, .40, .46, .14)) p.multiply(new THREE.Vector3(1 - .3 / r, 1, 1 - .3 / r)); bulbs.push(p); wire.push(p.clone().multiply(new THREE.Vector3(.985, 1, .985)));
  }
  while (bulbs.length < bulbCount) { const h = 1 - Math.sqrt(random()), a = random() * Math.PI * 2, y = BASE + .2 + h * 5.2, r = treeRadius(y) * between(.62, .93); bulbs.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }

  // ---------- 松枝 ----------
  type Sprig = { p: THREE.Vector3; d: THREE.Vector3; length: number; shade: number };
  const sprigs: Sprig[] = [], wood: THREE.Matrix4[] = [], tips: THREE.Vector3[] = [];
  const addWood = (from: THREE.Vector3, to: THREE.Vector3, thickness: number) => { const d = to.clone().sub(from), length = d.length(); dummy.position.copy(from).addScaledVector(d, .5); dummy.quaternion.setFromUnitVectors(UP, d.normalize()); dummy.scale.set(thickness, length, thickness); dummy.updateMatrix(); wood.push(dummy.matrix.clone()); };
  function bough(angle: number, y0: number, r: number, h: number, steps: number) {
    const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)), lateral = new THREE.Vector3(-out.z, 0, out.x);
    const droop = .56 * (1 - h) - .16 + between(-.05, .05);
    // 先外伸下垂、末端微微上翘的真实枝条曲线。
    const at = (t: number) => out.clone().multiplyScalar(.05 + (r - .05) * t).add(new THREE.Vector3(0, y0 + .10 * t - droop * Math.pow(t, 1.5) + .12 * Math.pow(t, 5), 0));
    addWood(at(0), at(.5), .026 * (1 - h) + .009); addWood(at(.5), at(.92), .015 * (1 - h) + .006);
    const size = .27 + .27 * (1 - h);
    for (let k = 0; k <= steps; k++) {
      const t = .30 + .66 * k / steps, p = at(t), forward = at(Math.min(1, t + .06)).sub(p).normalize(), shade = .20 + .80 * Math.pow(t, 1.7);
      for (const side of [-1, 1]) sprigs.push({ p, d: forward.clone().multiplyScalar(.78).addScaledVector(lateral, side * between(.55, .95)).addScaledVector(UP, between(-.06, .24)).normalize(), length: size * (1.12 - t * .38) * between(.82, 1.18), shade: shade * between(.82, 1.1) });
      if (k % 2 === 0) sprigs.push({ p, d: forward.clone().multiplyScalar(.7).addScaledVector(UP, between(.4, .8)).addScaledVector(lateral, between(-.3, .3)).normalize(), length: size * .72, shade: shade * 1.08 });
    }
    const end = at(.94), ahead = at(1).sub(end).normalize(); sprigs.push({ p: end, d: ahead, length: size * .8, shade: 1.08 }); return at(1.02);
  }
  const rings = mobile ? 19 : 23;
  for (let ring = 0; ring < rings; ring++) {
    const h = ring / rings, y0 = .84 + h * 5.42, count = Math.round(5 + 10.5 * (1 - h)), tier = 1 + .055 * Math.sin(ring * 2.1);
    for (let j = 0; j < count; j++) {
      const angle = (j + between(-.22, .22)) / count * Math.PI * 2 + ring * 2.39996;
      tips.push(bough(angle, y0 + between(-.07, .07), treeRadius(y0 - .22) * tier * between(.84, 1.1), h, Math.max(2, Math.round((mobile ? 4 : 5.4) * (1 - h * .55)))));
    }
  }
  // 每张照片上方都有一根真实的枝条托住它。
  for (const anchor of photoAnchors) { const angle = Math.atan2(anchor.z, anchor.x), h = THREE.MathUtils.clamp((anchor.y - .98) / 5.28, 0, .95); bough(angle, anchor.y + .50 * (1 - h) - .36, Math.hypot(anchor.x, anchor.z), h, 4); }
  // 树尖：逐渐收细的顶芽，让星星自然落在上面。
  for (let i = 0; i < 26; i++) { const t = i / 26, a = i * 2.39996; sprigs.push({ p: new THREE.Vector3(0, 5.95 + t * .5, 0), d: new THREE.Vector3(Math.cos(a), 1.0 + t * 2.4, Math.sin(a)).normalize(), length: .33 * (1 - t * .55), shade: .7 + t * .35 }); }

  const probe = new THREE.Vector3();
  for (let i = sprigs.length - 1; i >= 0; i--) { const s = sprigs[i]; if ([.35, .75, 1.15].some(t => blocks(probe.copy(s.p).addScaledVector(s.d, s.length * t)))) sprigs.splice(i, 1); }

  const matNeedles = new THREE.MeshStandardMaterial({ color: '#3f7d57', roughness: .78, metalness: 0, side: THREE.DoubleSide, envMapIntensity: .55 });
  const sprig = sprigGeometry(mobile ? 34 : 52, mobile ? .021 : .0165);
  const needles = new THREE.InstancedMesh(sprig, matNeedles, sprigs.length), warm = new Float32Array(sprigs.length), frost = new Float32Array(sprigs.length), tint = new THREE.Color(), middle = new THREE.Vector3();
  sprigs.forEach((s, i) => {
    dummy.position.copy(s.p); dummy.quaternion.setFromUnitVectors(UP, s.d); dummy.scale.setScalar(s.length); dummy.updateMatrix(); needles.setMatrixAt(i, dummy.matrix);
    middle.copy(s.p).addScaledVector(s.d, s.length * .6); let glow = 0; for (const b of bulbs) { const d = b.distanceToSquared(middle); if (d < .2) glow += Math.exp(-d * 34); }
    warm[i] = Math.min(1.5, glow); frost[i] = Math.pow(random(), 3) * THREE.MathUtils.clamp(s.shade, 0, 1);
    tint.setRGB(between(.80, 1.12), 1, between(.78, 1.12)).multiplyScalar(s.shade); needles.setColorAt(i, tint);
  });
  sprig.setAttribute('aWarm', new THREE.InstancedBufferAttribute(warm, 1)); sprig.setAttribute('aFrost', new THREE.InstancedBufferAttribute(frost, 1));
  applyReveal(matNeedles, reveal, shader => {
    shader.vertexShader = 'attribute float aTip,aWarm,aFrost;varying float vTip,vWarm,vFrost;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTip=aTip;vWarm=aWarm;vFrost=aFrost;');
    shader.fragmentShader = 'varying float vTip,vWarm,vFrost;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=mix(.42,1.3,vTip);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.74,.78),vFrost*vTip*.5);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.0,.50,.15)*vWarm*(.03+.15*vTip);');
  });
  needles.frustumCulled = false; foliage.add(needles);

  const barkMat = new THREE.MeshStandardMaterial({ color: '#2c2118', roughness: 1, envMapIntensity: .3 }); applyReveal(barkMat, reveal);
  const branches = new THREE.InstancedMesh(new THREE.CylinderGeometry(.7, 1, 1, 5, 1, true), barkMat, wood.length); wood.forEach((m, i) => branches.setMatrixAt(i, m)); foliage.add(branches);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.05, .19, 6.1, 12), barkMat); trunk.position.y = 3.05; foliage.add(trunk);
  // 深色内芯只在枝叶缝隙里可见，保证树体厚实、不透光。
  const coreMat = new THREE.MeshStandardMaterial({ color: '#06150f', roughness: 1, envMapIntensity: 0 }); applyReveal(coreMat, reveal, undefined, 0);
  const profile: THREE.Vector2[] = []; for (let i = 0; i <= 34; i++) { const y = .95 + i / 34 * 5.0; profile.push(new THREE.Vector2(Math.max(.015, treeRadius(y) * (i === 0 ? .08 : .50 + .08 * (i % 2))), y)); }
  foliage.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 20), coreMat));

  // ---------- 灯泡与柔光 ----------
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffc063', emissiveIntensity: 2.5, roughness: .25 }); applyReveal(bulbMat, decorReveal);
  const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.019, 6, 5), bulbMat, bulbs.length), glowSeed = new Float32Array(bulbs.length);
  bulbs.forEach((p, i) => { dummy.position.copy(p); dummy.quaternion.identity(); dummy.scale.set(1, 1.35, 1).multiplyScalar(between(.75, 1.3)); dummy.updateMatrix(); bulbMesh.setMatrixAt(i, dummy.matrix); glowSeed[i] = random(); });
  bulbMesh.frustumCulled = false; decorations.add(bulbMesh);
  const glowGeometry = new THREE.BufferGeometry().setFromPoints(bulbs); glowGeometry.setAttribute('aSeed', new THREE.BufferAttribute(glowSeed, 1));
  const glowUniforms = { uTime: time, uReveal: decorReveal, uScale: { value: 1 }, uPink: { value: 0 } };
  const glow = new THREE.Points(glowGeometry, new THREE.ShaderMaterial({ uniforms: glowUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSeed;uniform float uTime,uReveal,uScale;varying float vA;void main(){vec4 world=modelMatrix*vec4(position,1.0);vec4 mv=viewMatrix*world;mv.xyz*=.985;gl_Position=projectionMatrix*mv;
      float slow=.5+.5*sin(uTime*(.5+aSeed*1.1)+aSeed*60.0);float rare=pow(.5+.5*sin(uTime*(.8+aSeed)+aSeed*200.0),18.0);
      vA=(.17+.16*slow+.5*rare*step(.6,aSeed))*smoothstep(0.0,.35,uReveal-world.y);gl_PointSize=uScale*(.20+.17*aSeed+.12*rare)/-mv.z;}`,
    fragmentShader: `uniform float uPink;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.0;if(d>1.0)discard;float a=(exp(-d*d*16.0)*1.1+exp(-d*d*4.2)*.34)*(1.0-d);gl_FragColor=vec4(mix(vec3(1.0,.60,.23),vec3(1.0,.62,.50),uPink)*a*vA,1.0);}` }));
  glow.frustumCulled = false; decorations.add(glow);
  const wireMat = new THREE.MeshStandardMaterial({ color: '#14291d', roughness: .8 }); applyReveal(wireMat, decorReveal);
  decorations.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), mobile ? 500 : 800, .005, 3, false), wireMat));

  // ---------- 挂饰：挂在枝梢，成组错落 ----------
  const ornamentMaterials = [
    new THREE.MeshPhysicalMaterial({ color: '#8b1026', metalness: .55, roughness: .10, clearcoat: 1, clearcoatRoughness: .04 }),
    new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: .17 }),
    new THREE.MeshPhysicalMaterial({ color: '#f1e6d3', metalness: .05, roughness: .34, clearcoat: .7, clearcoatRoughness: .25, sheen: .6, sheenColor: new THREE.Color('#ffd8cf'), envMapIntensity: .8 }),
    new THREE.MeshStandardMaterial({ color: '#c99a5b', metalness: .9, roughness: .48 }),
  ];
  const capMat = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: .28 });
  [...ornamentMaterials, capMat].forEach(m => applyReveal(m, decorReveal));
  const occupied: { p: THREE.Vector3; r: number }[] = photoAnchors.map(a => ({ p: a.clone().add(new THREE.Vector3(0, -.42, 0)), r: .43 }));
  const free = (p: THREE.Vector3, r: number) => occupied.every(o => o.p.distanceToSquared(p) > (o.r + r) ** 2);
  const shuffled = tips.map(p => ({ p, k: random() })).sort((a, b) => a.k - b.k).map(x => x.p);
  const spots: THREE.Vector3[] = [];
  const claim = (radius: number, minY = .7, maxY = 6) => { for (let i = 0; i < shuffled.length; i++) { const p = shuffled[i]; if (p.y > minY && p.y < maxY && free(p, radius)) { shuffled.splice(i, 1); occupied.push({ p, r: radius }); return p; } } return null; };

  const bowMaterial = velvet('#7a0d20'); applyReveal(bowMaterial, decorReveal); const bows: THREE.Group[] = [];
  const face = (o: THREE.Object3D, p: THREE.Vector3, lift = .03) => { const a = Math.atan2(p.z, p.x); o.position.set(p.x + Math.cos(a) * lift, p.y, p.z + Math.sin(a) * lift); o.rotation.y = Math.PI / 2 - a; decorations.add(o); };
  for (let i = 0; i < 12; i++) { const p = claim(.2, .9, 5.4); if (!p) break; const bow = makeBow(.40 - p.y * .022, bowMaterial); face(bow, p, .06); bow.rotation.z = between(-.12, .12); bows.push(bow); }
  for (let i = 0; i < 20; i++) {
    const p = claim(.14, .9, 5.3); if (!p) break; const ornament = new THREE.Group();
    if (i % 4 === 0) {
      const outline = [[0, .1], [.03, .098], [.052, .075], [.062, .02], [.078, -.05], [.118, -.092], [.124, -.108], [.112, -.112]].map(([x, y]) => new THREE.Vector2(x, y));
      ornament.add(new THREE.Mesh(new THREE.LatheGeometry(outline, 18), ornamentMaterials[1])); const clapper = new THREE.Mesh(new THREE.SphereGeometry(.03, 8, 8), capMat); clapper.position.y = -.12; ornament.add(clapper);
    } else if (i % 4 === 1) {
      const curve = new THREE.CatmullRomCurve3([[0, -.2], [0, .12], [.05, .205], [.12, .175], [.135, .09]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
      ornament.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 26, .024, 8, false), ornamentMaterials[2]));
      // 红色斜纹贴着糖棍螺旋而上。
      const stripe = new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, k) => { const t = k / 59, q = curve.getPoint(t), tangent = curve.getTangent(t), n = new THREE.Vector3(-tangent.y, tangent.x, 0), a = t * Math.PI * 13; return q.addScaledVector(n, Math.cos(a) * .0205).add(new THREE.Vector3(0, 0, Math.sin(a) * .0205)); }));
      ornament.add(new THREE.Mesh(new THREE.TubeGeometry(stripe, 90, .0085, 4, false), ornamentMaterials[0])); ornament.rotation.z = between(-.15, .15);
    } else if (i % 4 === 2) ornament.add(new THREE.Mesh(starGeometry(.125, .035), ornamentMaterials[1]));
    else for (let j = 0; j < 3; j++) {
      const arm = new THREE.Group(); arm.rotation.z = j * Math.PI / 3; arm.add(new THREE.Mesh(new THREE.BoxGeometry(.012, .29, .012), ornamentMaterials[2]));
      for (const end of [-1, 1]) for (const side of [-1, 1]) for (const at of [.07, .11]) { const twig = new THREE.Mesh(new THREE.BoxGeometry(.009, .058, .010), ornamentMaterials[2]); twig.position.set(side * .018, end * at, 0); twig.rotation.z = -side * end * .8; arm.add(twig); }
      ornament.add(arm);
    }
    const holder = new THREE.Group(); holder.add(ornament); const tilt = ornament.rotation.z; face(holder, p.clone().add(new THREE.Vector3(0, -.14, 0)), .04); ornament.rotation.z = tilt;
  }
  while (spots.length < (mobile ? 84 : 112)) { const p = claim(.082); if (!p) break; spots.push(p); }
  type Ball = { p: THREE.Vector3; s: number }; const balls: Ball[][] = [[], [], [], []], caps: THREE.Matrix4[] = [];
  spots.forEach((p, i) => {
    const k = 1.06 - p.y * .085, a = Math.atan2(p.z, p.x), type = [0, 1, 2, 0, 3, 1, 0, 2][i % 8], s = between(.095, .155) * k;
    balls[type].push({ p: new THREE.Vector3(p.x, p.y - s - .035, p.z), s });
    if (i % 2 === 0) { const s2 = s * between(.48, .66), o = (s + s2) * .95 * (i % 4 ? 1 : -1); balls[(type + 1 + i % 3) % 4].push({ p: new THREE.Vector3(p.x - Math.sin(a) * o, p.y - s2 + .01, p.z + Math.cos(a) * o), s: s2 }); }
  });
  const ballGeometry = new THREE.SphereGeometry(1, mobile ? 16 : 22, mobile ? 11 : 15);
  balls.forEach((list, type) => {
    const mesh = new THREE.InstancedMesh(ballGeometry, ornamentMaterials[type], list.length);
    list.forEach(({ p, s }, i) => { dummy.quaternion.identity(); dummy.position.copy(p); dummy.scale.setScalar(s); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); dummy.position.y += s * 1.03; dummy.scale.setScalar(s * 7.5); dummy.updateMatrix(); caps.push(dummy.matrix.clone()); });
    mesh.frustumCulled = false; decorations.add(mesh);
  });
  const capMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(.026, .034, .034, 8), capMat, caps.length); caps.forEach((m, i) => capMesh.setMatrixAt(i, m)); decorations.add(capMesh);

  // ---------- 香槟金缎带：时而隐入枝叶，时而鼓起 ----------
  const ribbonPos: number[] = [], ribbonColor: number[] = [], ribbonIndex: number[] = [], steps = mobile ? 360 : 560, across = 6;
  const c = new THREE.Vector3(), slope = new THREE.Vector3(), outward = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const q = i / steps, h = 1 - Math.pow(1 - q, .72), angle = -h * Math.PI * 2 * 3.35 + 1.9, wave = Math.sin(angle * 6.0 + Math.sin(angle * 1.7));
    const y = .92 + h * 5.05 + .045 * Math.sin(angle * 3.1) - .03 * wave, taper = Math.min(1, q * 22, (1 - q) * 22), width = (.108 - .045 * h) * (.35 + .65 * taper);
    outward.set(Math.cos(angle), 0, Math.sin(angle)); c.copy(outward).multiplyScalar(treeRadius(y) + .075 + .050 * wave).setY(y); if (blocks(c, .5, .52, .3)) { let near = 0; for (const k of cards) near = Math.max(near, (1 - THREE.MathUtils.smoothstep(Math.abs(c.z * k.x - c.x * k.z), .30, .5)) * (1 - THREE.MathUtils.smoothstep(Math.abs(y - k.y), .36, .52)) * (c.x * k.x + c.z * k.z > 0 ? 1 : 0)); c.addScaledVector(outward, -.30 * near); }
    slope.copy(outward).multiplyScalar(-.36 + .13 * Math.cos(angle * 6)).add(UP).normalize();
    for (let j = 0; j <= across; j++) { const v = j / across * 2 - 1, bulge = .028 * (1 - v * v); ribbonPos.push(c.x + slope.x * v * width + outward.x * bulge, c.y + slope.y * v * width, c.z + slope.z * v * width + outward.z * bulge); const edge = Math.abs(v) > .8 ? 1.35 : .82; ribbonColor.push(edge, edge, edge); }
    if (i < steps) for (let j = 0; j < across; j++) { const a = i * (across + 1) + j, b = a + across + 1; ribbonIndex.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const ribbonGeo = new THREE.BufferGeometry(); ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribbonPos, 3)); ribbonGeo.setAttribute('color', new THREE.Float32BufferAttribute(ribbonColor, 3)); ribbonGeo.setIndex(ribbonIndex); ribbonGeo.computeVertexNormals();
  const ribbonMat = new THREE.MeshPhysicalMaterial({ color: '#d3a654', metalness: .8, roughness: .3, sheen: .5, sheenColor: new THREE.Color('#ffe2a8'), vertexColors: true, side: THREE.DoubleSide });
  applyReveal(ribbonMat, decorReveal, shader => {
    shader.uniforms.uTime = time; shader.fragmentShader = 'uniform float uTime;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float flow=atan(vReveal.z,vReveal.x)*2.0+vReveal.y*2.2-uTime*.7;totalEmissiveRadiance+=vec3(.42,.24,.07)*pow(.5+.5*sin(flow),14.0);');
  });
  decorations.add(new THREE.Mesh(ribbonGeo, ribbonMat));
  batchStaticMeshes(decorations);

  // ---------- 树顶星 ----------
  const star = new THREE.Group();
  const starMat = new THREE.MeshStandardMaterial({ color: '#f0c670', metalness: 1, roughness: .2, emissive: '#ffb84a', emissiveIntensity: .3, flatShading: true });
  const starMesh = new THREE.Mesh(starGeometry(.33, .115), starMat); star.add(starMesh);
  const inner = new THREE.Mesh(starGeometry(.165, .15), starMat); inner.rotation.z = Math.PI; star.add(inner);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(.018, .05, .2, 10), capMat); collar.position.y = -.24; star.add(collar);
  star.position.y = 6.74; star.traverse(o => { o.userData = { kind: 'star' }; }); group.add(star);
  const flareUniforms = { uTime: time, uAlpha: { value: 0 }, uPink: { value: 0 } };
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.ShaderMaterial({ uniforms: flareUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vP;void main(){vP=uv*2.0-1.0;vec4 mv=modelViewMatrix*vec4(0.0,0.0,0.0,1.0);mv.xy+=position.xy*length(modelMatrix[1].xyz);mv.z+=.25;gl_Position=projectionMatrix*mv;}',
    fragmentShader: `uniform float uTime,uAlpha,uPink;varying vec2 vP;void main(){float d=length(vP);float soft=exp(-d*d*13.0)*.30+exp(-d*4.2)*.12;
      float ray=exp(-abs(vP.x)*70.0)*exp(-abs(vP.y)*4.6)+exp(-abs(vP.y)*70.0)*exp(-abs(vP.x)*5.4);vec2 r=vec2(vP.x+vP.y,vP.x-vP.y)*.7071;ray+=.4*(exp(-abs(r.x)*80.0)*exp(-abs(r.y)*9.0)+exp(-abs(r.y)*80.0)*exp(-abs(r.x)*9.0));
      gl_FragColor=vec4(mix(vec3(1.0,.70,.32),vec3(1.0,.70,.66),uPink)*(soft*.62+ray*.34)*uAlpha*(.9+.1*sin(uTime*1.3))*smoothstep(1.0,.6,d),1.0);}` }));
  flare.position.copy(star.position); flare.frustumCulled = false; group.add(flare);
  const starGlow = new THREE.PointLight('#ffce85', 1.6, 2.4, 2); starGlow.position.set(0, 6.6, .3); group.add(starGlow);
  return { group, foliage, decorations, matNeedles, ornamentMaterials, bows, bowMaterial, star, starMat, starGlow, flareUniforms, glowUniforms, bulbMat, ribbonMat, time, reveal, decorReveal };
}

/** 原创包装纸纹样，程序绘制。 */
function wrappingPaper(kind: number) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256; const g = canvas.getContext('2d')!;
  g.fillStyle = ['#64091a', '#c6a566', '#e9e0d0'][kind]; g.fillRect(0, 0, 256, 256);
  if (kind === 1) for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? 'rgba(255,240,206,.26)' : 'rgba(110,78,34,.07)'; g.fillRect(i * 16, 0, i % 2 ? 5 : 8, 256); }
  else for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.save(); g.translate(x * 64 + (y % 2 ? 48 : 16), y * 64 + 32); g.strokeStyle = g.fillStyle = kind ? 'rgba(171,130,66,.75)' : 'rgba(226,178,98,.8)'; g.lineWidth = 2;
    if (kind) for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, -10); g.lineTo(0, 10); g.moveTo(-3, -8); g.lineTo(0, -5); g.lineTo(3, -8); g.moveTo(-3, 8); g.lineTo(0, 5); g.lineTo(3, 8); g.stroke(); }
    else { g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 2.5 : 8, a = i * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); }
    g.restore();
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; return texture;
}

export const giftLayout = [{ x: -1.2, z: 2.02, r: .52 }, { x: .02, z: 2.38, r: .47 }, { x: 1.12, z: 1.98, r: .42 }];
export function buildGifts() {
  return giftLayout.map((spot, i) => {
    const group = new THREE.Group(), size = [.8, .66, .6][i], height = [.6, .8, .5][i], depth = size * .84;
    const paper = new THREE.MeshStandardMaterial({ map: wrappingPaper(i), roughness: [.5, .42, .62][i], metalness: [.08, .35, 0][i] });
    const satin = new THREE.MeshPhysicalMaterial({ color: ['#dcb262', '#5f0c1f', '#c79a4e'][i], roughness: .34, metalness: i === 1 ? .1 : .5, sheen: .7, sheenColor: new THREE.Color(i === 1 ? '#b8374d' : '#ffe5b0'), side: THREE.DoubleSide });
    const body = new THREE.Mesh(new RoundedBoxGeometry(size, height, depth, 2, .022), paper); body.position.y = height / 2; group.add(body);
    const lid = new THREE.Group(); lid.position.y = height; lid.add(new THREE.Mesh(new RoundedBoxGeometry(size + .05, .13, depth + .05, 2, .022), paper));
    for (const axis of [0, 1]) {
      lid.add(new THREE.Mesh(new THREE.BoxGeometry(axis ? size + .062 : .1, .142, axis ? .1 : depth + .062), satin));
      const band = new THREE.Mesh(new THREE.BoxGeometry(axis ? size + .012 : .1, height, axis ? .1 : depth + .012), satin); band.position.y = height / 2; group.add(band);
    }
    const bow = makeBow(.62, satin); bow.rotation.x = -.95; bow.position.set(0, .15, .02); lid.add(bow);
    batchStaticMeshes(group); batchStaticMeshes(lid); group.add(lid);
    group.position.set(spot.x, .02, spot.z); group.rotation.y = [-.3, .14, -.26][i];
    group.traverse(o => { o.userData = { kind: 'gift', index: i }; }); return { group, lid, baseY: height };
  });
}
