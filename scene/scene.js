import * as THREE from './lib/three.module.min.js';

const params = new URLSearchParams(location.search);
const RECORD = params.has('record');
const SRC = params.get('data') || (params.get('u') ? `https://raw.githubusercontent.com/${params.get('u')}/${params.get('u')}/main/open-source-tree/tree.json` : 'tree.json');
const D = await (await fetch(SRC, { cache: 'no-store' })).json();
D.user = D.user || params.get('u') || '';
const LOOP = 10;
const TAU = Math.PI * 2 / LOOP;
const W = RECORD ? 1200 : innerWidth, H = RECORD ? 460 : innerHeight;

function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rnd(seed) { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = rnd(hash(D.user));
const between = (a, b) => a + (b - a) * R();

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: RECORD });
renderer.setPixelRatio(RECORD ? 1 : Math.min(devicePixelRatio, 2));
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 400);

{
  const g = new THREE.SphereGeometry(200, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {},
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 p; void main(){
      float h = normalize(p).y;
      vec3 top = vec3(0.05,0.04,0.12), mid = vec3(0.20,0.10,0.22), low = vec3(0.48,0.21,0.15);
      vec3 c = h > 0.08 ? mix(mid, top, smoothstep(0.08, 0.55, h)) : mix(low, mid, smoothstep(-0.12, 0.08, h));
      gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(g, m));
}
scene.fog = new THREE.Fog(0x2a1630, 60, 160);

const sun = new THREE.DirectionalLight(0xffb070, 2.2);
sun.position.set(-18, 9, -14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
scene.add(sun);
scene.add(new THREE.HemisphereLight(0x8a7cc0, 0x2a140c, 0.9));
const rim = new THREE.DirectionalLight(0xbfd0ff, 0.6);
rim.position.set(14, 12, 10);
scene.add(rim);
const cutLight = new THREE.PointLight(0xffc89a, 60, 30, 1.6);
scene.add(cutLight);

{
  const n = 900, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = R() * Math.PI * 2, ph = Math.acos(between(0.12, 1));
    pos.set([180 * Math.sin(ph) * Math.cos(th), 180 * Math.cos(ph), 180 * Math.sin(ph) * Math.sin(th)], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.6, sizeAttenuation: true, transparent: true, opacity: 0.7, fog: false })));
}

function textSprite(big, small, opt = {}) {
  const c = document.createElement('canvas'); const s = 2; c.width = 640 * s; c.height = 150 * s;
  const x = c.getContext('2d'); x.scale(s, s);
  const align = opt.align || 'left'; const X = align === 'left' ? 8 : align === 'right' ? 632 : 320;
  x.textAlign = align; x.fillStyle = '#F6EBD9';
  x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 10;
  x.font = `${opt.size || 64}px Georgia, serif`; x.fillText(big, X, 70);
  x.font = '600 21px Segoe UI, Arial, sans-serif'; x.fillStyle = '#E2D2BE';
  if (x.letterSpacing !== undefined) x.letterSpacing = '2px';
  x.fillText(small, X, 104);
  if (opt.note) { x.font = '19px Segoe UI, Arial, sans-serif'; x.fillStyle = opt.noteColor || '#C9B9A6'; x.fillText(opt.note, X, 132); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
  const k = opt.scale || 4.6; sp.scale.set(k, k * 150 / 640, 1);
  sp.center.set(align === 'left' ? 0 : align === 'right' ? 1 : 0.5, 0.5);
  return sp;
}
const fmt = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' billion' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' million' : n.toLocaleString('en-US');

const island = new THREE.Group(); scene.add(island);
const TOP = 0, RAD = 9;
{
  const cut = Math.PI * 0.42, start = Math.PI / 2 - cut / 2 + Math.PI;
  const soil = new THREE.MeshStandardMaterial({ color: 0x3a2417, roughness: 0.95 });
  const rock = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 1, flatShading: true });
  const topGeo = new THREE.CylinderGeometry(RAD, RAD * 0.96, 0.7, 72, 1, false, start + cut, Math.PI * 2 - cut);
  const top = new THREE.Mesh(topGeo, new THREE.MeshStandardMaterial({ color: 0x5e3d27, roughness: 0.9 }));
  top.position.y = TOP - 0.35; top.receiveShadow = true; island.add(top);
  const bodyGeo = new THREE.CylinderGeometry(RAD * 0.96, 1.2, 7.5, 72, 10, false, start + cut, Math.PI * 2 - cut);
  const p = bodyGeo.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 3.6) { const k = 1 + (R() - 0.5) * 0.14; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } }
  bodyGeo.computeVertexNormals();
  const body = new THREE.Mesh(bodyGeo, rock); body.position.y = TOP - 0.7 - 3.75; body.castShadow = true; island.add(body);
  const faceTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d');
    const bands = ['#7a5236', '#6a4630', '#5c3c28', '#4e3221', '#41291b', '#352116'];
    bands.forEach((b, i) => { x.fillStyle = b; x.fillRect(0, i * 85, 256, 90); });
    for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(${120 + R() * 60},${90 + R() * 40},${60 + R() * 30},${R() * 0.25})`; x.beginPath(); x.arc(R() * 256, R() * 512, R() * 3, 0, 7); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  for (const a of [start, start + cut]) {
    const g = new THREE.BufferGeometry();
    const ox = Math.sin(a), oz = Math.cos(a);
    const v = [0, TOP, 0, RAD * ox, TOP, RAD * oz, 1.2 * ox, TOP - 8.2, 1.2 * oz, 0, TOP - 8.2, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0.15, 0, 0, 0], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: faceTex, side: THREE.DoubleSide, roughness: 1 }));
    island.add(m);
  }
  island.userData.cutMid = start + cut / 2;
}

const tree = new THREE.Group(); island.add(tree);
const bark = new THREE.MeshStandardMaterial({ color: 0x4b2e1e, roughness: 0.9 });
const tips = [], perches = [];
function branch(from, dir, len, rad, depth) {
  const to = from.clone().add(dir.clone().multiplyScalar(len));
  const g = new THREE.CylinderGeometry(rad * 0.68, rad, len, 7);
  const m = new THREE.Mesh(g, bark);
  m.position.copy(from).add(to).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  m.castShadow = true; tree.add(m);
  if (rad < 0.12) perches.push([from, to]);
  if (depth === 0) { tips.push(to); return; }
  const n = depth > 2 ? 2 + (R() < 0.35 ? 1 : 0) : 3;
  for (let i = 0; i < n; i++) {
    const d = dir.clone();
    const axis = new THREE.Vector3(R() - 0.5, 0, R() - 0.5).normalize();
    d.applyAxisAngle(axis, between(0.55, 0.95));
    d.applyAxisAngle(new THREE.Vector3(0, 1, 0), (i / n) * Math.PI * 2 + R());
    d.y = Math.max(d.y, 0.25); d.normalize();
    branch(to, d, len * between(0.8, 0.9), rad * 0.64, depth - 1);
    if (depth < 4) tips.push(to.clone());
  }
}
branch(new THREE.Vector3(0, TOP, 0), new THREE.Vector3(0, 1, 0), 2.6, 0.66, 6);

const owners = {}; D.seeds.forEach(([, r]) => { const o = r.split('/')[0]; owners[o] = (owners[o] || 0) + 1; });
const top = Object.entries(owners).sort((a, b) => b[1] - a[1]).map(e => e[0]);
const LEAF = ['#E8890C', '#C2410C', '#EAB308', '#7C9A2D'], REST = '#8A6A4A';
const colorOf = o => { const i = top.indexOf(o); return i >= 0 && i < 4 ? LEAF[i] : REST; };
const leafShape = new THREE.Shape(); leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(0.25, 0.2, 0.55, 0); leafShape.quadraticCurveTo(0.25, -0.2, 0, 0);
const leafGeo = new THREE.ShapeGeometry(leafShape, 6);
const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), Math.max(1, D.seeds.length));
leaves.castShadow = true;
const leafBase = [];
{
  const o = new THREE.Object3D(), c = new THREE.Color();
  D.seeds.forEach(([, repo], i) => {
    const t = tips[Math.floor(R() * tips.length)];
    o.position.set(t.x + between(-0.75, 0.75), t.y + between(-0.45, 0.5), t.z + between(-0.75, 0.75));
    o.rotation.set(R() * 6.3, R() * 6.3, R() * 6.3); o.updateMatrix();
    leaves.setMatrixAt(i, o.matrix); leafBase.push(o.matrix.clone());
    leaves.setColorAt(i, c.set(colorOf(repo.split('/')[0])));
  });
  if (!D.seeds.length) leaves.count = 0;
}
tree.add(leaves);

{
  const n = Math.min(D.contributors, 24);
  const shape = new THREE.Shape(); shape.moveTo(-0.22, 0.08); shape.lineTo(0, 0); shape.lineTo(0.22, 0.08); shape.lineTo(0, 0.04); shape.closePath();
  const g = new THREE.ShapeGeometry(shape);
  const mat = new THREE.MeshBasicMaterial({ color: 0xF6EBD9, side: THREE.DoubleSide });
  for (let i = 0; i < n && perches.length; i++) {
    const [a, b] = perches[Math.floor(R() * perches.length)];
    const m = new THREE.Mesh(g, mat); m.position.copy(a).lerp(b, 0.5); m.position.y += 0.12; m.rotation.y = R() * 6.3;
    tree.add(m);
  }
}

{
  const mid = island.userData.cutMid; const fx = Math.sin(mid), fz = Math.cos(mid);
  const along = new THREE.Vector3(Math.cos(mid), 0, -Math.sin(mid));
  const rootMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.8, emissive: 0x2a1408 });
  const face = (d, y) => new THREE.Vector3(fx * 0.05 + along.x * d, y, fz * 0.05 + along.z * d);
  const tube = (pts, r) => { const c = new THREE.CatmullRomCurve3(pts); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 30, r, 6), rootMat); island.add(m); };
  const names = top.slice(0, 4); const rest = top.length - names.length;
  if (rest > 0) names.push('…');
  const maxc = Math.max(1, ...Object.values(owners));
  tube([face(0, TOP), face(0, TOP - 1.5), face(0, TOP - 3.2), face(0, TOP - 1.2 - 1.15 * names.length)], 0.16);
  names.forEach((o, i) => {
    const cnt = o === '…' ? top.slice(4).reduce((s, k) => s + owners[k], 0) : owners[o];
    const side = i % 2 ? 1 : -1, y = TOP - 1.0 - 1.15 * i;
    const len = 1.6 + 4.2 * Math.sqrt(cnt / maxc);
    const fa = mid + side * (Math.PI * 0.21);
    const dir = new THREE.Vector3(Math.sin(fa), 0, Math.cos(fa));
    const p = k => new THREE.Vector3(dir.x * k, 0, dir.z * k);
    tube([face(0, y + 0.3), p(0.6).setY(y), p(len * 0.6).setY(y - 0.1), p(len).setY(y - 0.05)], 0.04 + 0.1 * Math.sqrt(cnt / maxc));
    const tip = p(len + 0.25).setY(y);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshBasicMaterial({ color: o === '…' ? REST : colorOf(o) }));
    dot.position.copy(tip); island.add(dot);
    const lab = textSprite(String(cnt), o === '…' ? `${rest} MORE PROJECTS` : o.toUpperCase(), { size: 46, scale: 7.5, align: side < 0 ? 'right' : 'left' });
    lab.material.depthTest = false; lab.renderOrder = 10;
    lab.position.copy(tip).add(p(0.35)).add(new THREE.Vector3(fx, 0, fz).multiplyScalar(1.2)).setY(y); island.add(lab);
  });
}

{
  const n = Math.min(D.dependents + D.used_by, 400);
  const g = new THREE.ConeGeometry(0.05, 0.4, 5); g.translate(0, 0.2, 0);
  const seed = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x7C9A2D, roughness: 0.6 }), Math.max(1, n));
  const o = new THREE.Object3D();
  const cut0 = island.userData.cutMid - Math.PI * 0.21, cut1 = island.userData.cutMid + Math.PI * 0.21;
  let k = 0;
  while (k < n) {
    const a = R() * Math.PI * 2, r = between(2.2, RAD - 0.4);
    const inCut = ((a - cut0 + Math.PI * 4) % (Math.PI * 2)) < (cut1 - cut0);
    if (inCut) continue;
    o.position.set(Math.sin(a) * r, TOP, Math.cos(a) * r); o.scale.setScalar(between(0.6, 1.4)); o.rotation.set(between(-0.2, 0.2), R() * 6, between(-0.2, 0.2)); o.updateMatrix();
    seed.setMatrixAt(k++, o.matrix);
  }
  if (!n) seed.count = 0;
  island.add(seed);
}

const flies = [];
{
  const n = Math.round(Math.log10(D.downloads + 1) * 18);
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,245,180,1)'); gr.addColorStop(0.3, 'rgba(245,197,66,.8)'); gr.addColorStop(1, 'rgba(245,197,66,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const mat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(mat.clone()); const a = R() * Math.PI * 2, r = between(2, 13);
    s.userData = { a, r, y: between(1.2, 9), sp: between(0.05, 0.2), ph: R() * 10, k: 1 + Math.floor(R() * 3) };
    s.scale.setScalar(0.32); scene.add(s); flies.push(s);
  }
}

const CM = island.userData.cutMid;
const F = new THREE.Vector3(Math.sin(CM), 0, Math.cos(CM)), RT = new THREE.Vector3(Math.cos(CM), 0, -Math.sin(CM));
const at = (x, y, z = 0) => RT.clone().multiplyScalar(x).add(new THREE.Vector3(0, y, 0)).add(F.clone().multiplyScalar(z));

const moonState = {};
{
  const crit = Math.max(0, Math.min(1, D.criticality));
  const moonMat = new THREE.ShaderMaterial({
    uniforms: { L: { value: new THREE.Vector3(0, 0, 1) } }, fog: false,
    vertexShader: 'varying vec3 n; void main(){ n = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform vec3 L; varying vec3 n; void main(){
      float d = smoothstep(-0.04, 0.12, dot(normalize(n), L));
      vec3 lit = vec3(0.965, 0.92, 0.85), dark = vec3(0.10, 0.08, 0.16);
      gl_FragColor = vec4(mix(dark, lit, d), 1.0); }`,
  });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.4, 48, 32), moonMat);
  moon.position.copy(at(19, 9.5, -14));
  scene.add(moon);
  moonState.moon = moon; moonState.moonMat = moonMat; moonState.crit = crit;
  const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(246,235,217,.35)'); g.addColorStop(1, 'rgba(246,235,217,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, fog: false })); gs.scale.setScalar(7 * (0.5 + crit)); gs.position.copy(moon.position); scene.add(gs);
  const lab = textSprite(D.criticality.toFixed(2), 'OPENSSF CRITICALITY', { note: D.criticality_repo || '', scale: 10, align: 'right' });
  lab.position.copy(moon.position).add(RT.clone().multiplyScalar(-2.2)); scene.add(lab);
  (D.foundations || []).slice(0, 6).forEach((f, i) => {
    const st = textSprite('✦', f.toUpperCase(), { size: 40, scale: 8 }); st.position.copy(at(-6 + i * 6, 13 + (i % 2) * 1.5, -14)); scene.add(st);
  });
}

const labels = new THREE.Group(); scene.add(labels);
{
  const prs = textSprite(D.prs.toLocaleString('en-US'), 'PULL REQUESTS MERGED · ONE LEAF EACH', { note: `in ${top.length} projects`, size: 80, scale: 13 });
  prs.position.set(-21, 5.4, 0); labels.add(prs);
  const birds = textSprite(String(D.contributors), `OUTSIDE CONTRIBUTOR${D.contributors === 1 ? '' : 'S'} · THE BIRDS`, { note: D.contributors_repo ? `landed on ${D.contributors_repo}` : '', scale: 11 });
  birds.position.set(-21, 0.4, 0); labels.add(birds);
  const dl = textSprite(fmt(D.downloads), 'DOWNLOADS LAST MONTH · THE FIREFLIES', { scale: 12 });
  dl.position.set(10, 5.4, 0); labels.add(dl);
  const dep = textSprite(fmt(D.dependents), 'PACKAGES DEPEND ON YOURS · THE SEEDLINGS', { note: D.dependents + D.used_by ? `used by ${fmt(D.used_by)} repositories` : 'the field is still empty', scale: 12 });
  dep.position.set(10, 0.4, 0); labels.add(dep);
  const who = textSprite(D.user, 'OPEN SOURCE · LAST 12 MONTHS', { size: 56, scale: 11 });
  who.position.set(-21, 9.2, 0); labels.add(who);
}

const target = new THREE.Vector3(0, 0.9, 0);
let yaw = 0, zoom = 1, drag = null;
if (!RECORD) {
  addEventListener('pointerdown', e => { drag = e.clientX; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointermove', e => { if (drag !== null) { yaw -= (e.clientX - drag) * 0.006; drag = e.clientX; } });
  addEventListener('wheel', e => { zoom = Math.min(1.6, Math.max(0.55, zoom * (1 + e.deltaY * 0.001))); }, { passive: true });
}
function frame(t) {
  const a = island.userData.cutMid + Math.sin(t * TAU) * 0.32 + yaw;
  const fit = Math.min(1, camera.aspect / (1200 / 460));
  const dist = 37 * zoom / Math.sqrt(fit);
  for (const c of labels.children) { if (c.userData.x === undefined) c.userData.x = c.position.x; c.position.x = c.userData.x * Math.sqrt(fit); }
  camera.position.set(Math.sin(a) * dist, 6.5 + Math.sin(t * TAU + 1) * 0.5, Math.cos(a) * dist);
  cutLight.position.set(Math.sin(island.userData.cutMid) * 12, 0, Math.cos(island.userData.cutMid) * 12);
  camera.lookAt(target);
  labels.quaternion.copy(camera.quaternion);
  island.position.y = Math.sin(t * TAU) * 0.25;
  const m = new THREE.Matrix4(), r = new THREE.Matrix4();
  for (let i = 0; i < leafBase.length; i++) { r.makeRotationZ(Math.sin(t * TAU * 3 + i) * 0.12); m.multiplyMatrices(leafBase[i], r); leaves.setMatrixAt(i, m); }
  leaves.instanceMatrix.needsUpdate = true;
  tree.rotation.z = Math.sin(t * TAU) * 0.012;
  for (const f of flies) {
    const u = f.userData; const aa = u.a + Math.sin(t * TAU + u.ph) * u.sp * 4;
    f.position.set(Math.sin(aa) * u.r, u.y + Math.sin(t * TAU + u.ph) * 0.6 + island.position.y, Math.cos(aa) * u.r);
    f.material.opacity = 0.25 + 0.75 * Math.max(0, Math.sin(t * TAU * u.k + u.ph));
  }
  {
    const { moon, moonMat, crit } = moonState;
    const toCam = camera.position.clone().sub(moon.position).normalize();
    const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), toCam).normalize();
    const ph = Math.PI * (1 - crit);
    moonMat.uniforms.L.value.copy(toCam.multiplyScalar(Math.cos(ph)).add(side.multiplyScalar(Math.sin(ph)))).normalize();
  }
  renderer.render(scene, camera);
}

if (RECORD) {
  window.renderFrame = (t) => { frame(t); return true; };
  window.sceneReady = true;
} else {
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => frame(clock.getElapsedTime()));
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
}
