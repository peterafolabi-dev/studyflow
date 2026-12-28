// Carry Go: loads people, moves and vehicles. People: Microsoft Rocketbox (MIT). Cars: Gazebo model database (CC BY 3.0)
// and Khronos Car Concept (CC BY 4.0). The danfo, keke and okada are built here from shapes.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { clone as cloneSkinned } from '../vendor/SkeletonUtils.js';

export const rnd = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
const loader = new GLTFLoader(), texL = new THREE.TextureLoader();
let BASE = '', LITE = false;
const G = {}, T = {}, pend = {};
export function setup(base, lite) { BASE = base; LITE = lite; }
const glb = n => pend[n] || (pend[n] = loader.loadAsync(BASE + n + '.glb?v=4').then(g => (G[n] = g)));
const tex = n => pend['t' + n] || (pend['t' + n] = texL.loadAsync(BASE + n + '.webp?v=4').then(t => { t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return (T[n] = t); }));

/* ---------- moves ---------- */
let CLIPS = {}; export const SPEED = {};
async function moves() {
  const buf = await (await fetch(BASE + 'moves.bin?v=4')).arrayBuffer(), n = new DataView(buf).getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), I = new Int16Array(buf, 4 + n), B = h.bones.map(b => b.replace(/ /g, '_'));
  for (const k in h.clips) {
    const c = h.clips[k], N = c.n, times = Float32Array.from({ length: N }, (_, i) => i * c.dt), tr = [];
    B.forEach((b, bi) => { const v = new Float32Array(N * 4); for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) v[i * 4 + j] = I[c.off + (i * B.length + bi) * 4 + j] / 32767; tr.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', times, v)); });
    const p = new Float32Array(N * 3), o = c.off + N * B.length * 4; for (let i = 0; i < N; i++) p[i * 3 + 1] = I[o + i] / 32767 * 2; tr.push(new THREE.VectorKeyframeTrack('Bip01.position', times, p));
    CLIPS[k] = new THREE.AnimationClip(k, -1, tr); SPEED[k] = c.speed;
  }
}
/* ---------- people ---------- */
export const HEROES = [['tunde', 'Tunde', '300 level, Computer Science'], ['ada', 'Ada', '400 level, Law'], ['femi', 'Femi', '200 level, Fine Art'], ['kabir', 'Kabir', '300 level, Geology']];
const FEMALE = { ada: 1, ngozi: 1, aisha: 1, zee: 1, bisi: 1 };
export const CROWD = ['ngozi', 'aisha', 'oga']; const MORE = ['zee', 'tobi', 'bisi', 'uche', 'dayo', 'emeka', 'sani']; export const ready = n => !!G[n];
export const moreCrowd = async () => { for (const n of MORE) try { await glb(n); CROWD.push(n, n); } catch { /* carry on with fewer faces */ } };
export function loadPerson(n) { return glb(n); }
const TINTS = ['#ffffff', '#ffd9a8', '#b8d8ff', '#ffc2c2', '#c9f2c7', '#e8d0ff', '#fff2a8'];
export function person(name, tint) {
  const g = G[name], root = new THREE.Group(), m = cloneSkinned(g.scene); root.add(m);
  m.traverse(o => {
    if (!o.isMesh) return; o.castShadow = true; o.frustumCulled = false;
    const s = o.material, op = s.name === 'opacity', body = s.name === 'body';
    o.material = new THREE.MeshStandardMaterial({ map: s.map, roughness: .82, metalness: 0, envMapIntensity: .55, alphaTest: op ? .45 : 0, alphaToCoverage: op, side: op ? THREE.DoubleSide : THREE.FrontSide });
    if (s.map) s.map.anisotropy = 8; if (body && tint === undefined) shirtShader(o.material);
    if (body && tint) o.material.color.set(tint === true ? pick(TINTS) : tint);
  });
  const mixer = new THREE.AnimationMixer(m), acts = {}, p = { root, model: m, mixer, name, cur: '', female: !!FEMALE[name] };
  p.play = (k, ts = 1, fade = .2, once = false) => {
    if (k === 'walk' && p.female) k = 'fwalk';
    let a = acts[k]; if (!a) { a = acts[k] = mixer.clipAction(CLIPS[k]); }
    a.timeScale = ts; if (p.cur === k) return; const o = acts[p.cur];
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (o) { if (fade) a.crossFadeFrom(o, fade, false); else o.stop(); } p.cur = k;
  };
  p.play('idle', rnd(.85, 1.1), 0); mixer.update(Math.random() * 6);
  return p;
}
/* hero shirts: only cloth above the waist changes colour, never skin */
function shirtShader(m) {
  const u = { value: new THREE.Color('#fff') }, on = { value: 0 }; m.userData.shirt = c => { on.value = c ? 1 : 0; if (c) u.value.set(c); };
  m.onBeforeCompile = s => { s.uniforms.uSh = u; s.uniforms.uOn = on; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSh; uniform float uOn; varying vec3 vRest;').replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 k = diffuseColor.rgb; float mx = max(k.r, max(k.g, k.b)), mn = min(k.r, min(k.g, k.b)), skin = smoothstep(.34, .5, (mx - mn) / (mx + .001)) * step(k.b, k.g) * step(k.g, k.r), cloth = smoothstep(.93, .96, vRest.y) * (1. - skin); float l = dot(k, vec3(.3, .59, .11)); diffuseColor.rgb = mix(k, uSh * (.28 + 1.5 * sqrt(l)), uOn * cloth); }`); };
  m.customProgramCacheKey = () => 'shirt';
}
export const shirt = (p, c) => p.model.traverse(o => { if (o.isMesh && o.material.userData.shirt) o.material.userData.shirt(c); });
export function dropPerson(p) { p.mixer.stopAllAction(); p.mixer.uncacheRoot(p.model); p.root.removeFromParent(); p.model.traverse(o => { if (o.isMesh) { o.material.dispose(); if (o.skeleton) o.skeleton.dispose(); } }); }

/* point a bone (its length runs along local x) towards a world direction, by weight w */
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3();
export function aim(p, bone, dir, w) { const b = p.bones || (p.bones = {}), o = b[bone] || (b[bone] = p.model.getObjectByName('Bip01_' + bone)); if (!o) return; o.updateWorldMatrix(true, false); o.getWorldQuaternion(q1); v1.set(1, 0, 0).applyQuaternion(q1); q2.setFromUnitVectors(v1, dir); q2.multiply(q1); o.parent.getWorldQuaternion(q1).invert(); q1.multiply(q2); o.quaternion.slerp(q1, w); }
function onBone(p, bone, build) { const o = p.model.getObjectByName('Bip01_' + bone), g = new THREE.Group(); p.model.updateMatrixWorld(true); build(g); const m = new THREE.Matrix4().copy(o.matrixWorld).invert().multiply(p.model.matrixWorld); g.updateMatrix(); g.applyMatrix4(m); o.add(g); return g; }
/* backpack and helmet are placed in the standing pose, then follow the bone */
function restPose(p) { p.mixer.stopAllAction(); const src = {}; G[p.name].scene.traverse(o => { src[o.name] = o; }); p.model.traverse(o => { const s = o.isBone && src[o.name]; if (s) { o.position.copy(s.position); o.quaternion.copy(s.quaternion); o.scale.copy(s.scale); } }); p.cur = ''; }
export function backpack(p, color = '#17181b') {
  shared(); restPose(p); const cloth = std(color, .85), dark = std('#0b0c0e', .7); const at = new THREE.Vector3(); p.model.updateMatrixWorld(true); p.model.getObjectByName('Bip01_Spine2').getWorldPosition(at); p.model.worldToLocal(at);
  onBone(p, 'Spine2', g => { const rb = (w, h, d, r) => { const s = new THREE.Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r * 1.6); s.quadraticCurveTo(a, b, a - r * 1.6, b); s.lineTo(-a + r * 1.6, b); s.quadraticCurveTo(-a, b, -a, b - r * 1.6); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); const e = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .02, bevelThickness: .03, bevelSegments: 3, curveSegments: 5 }); e.translate(0, 0, -d); return e; };
    const y = at.y - .02, z = at.z - .13; const m = (geo, mt, x, yy, zz) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, yy, zz); o.castShadow = true; g.add(o); return o; }; m(rb(.3, .44, .12, .06), cloth, at.x, y, z); m(rb(.24, .2, .05, .04), cloth, at.x, y - .09, z - .145); m(new THREE.BoxGeometry(.24, .008, .01), dark, at.x, y + .06, z - .155); m(new THREE.BoxGeometry(.2, .008, .01), dark, at.x, y - .02, z - .23); const t = textPlane('StudyFlow', .15, .035, { fg: '#ffc400' }); t.position.set(at.x, y - .1, z - .232); t.rotation.y = Math.PI; g.add(t); const h = new THREE.Mesh(new THREE.TorusGeometry(.035, .009, 6, 12, Math.PI), dark); h.position.set(at.x, y + .23, z - .04); g.add(h);
    for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([[.1, .2, -.03], [.115, .235, .05], [.12, .17, .185], [.125, .02, .2], [.14, -.13, .1], [.13, -.17, -.02]].map(([a, b, d]) => new THREE.Vector3(at.x + a * s, y + b, at.z + d - .02))), st = new THREE.Mesh(new THREE.TubeGeometry(c, 20, .017, 5), dark); st.castShadow = true; g.add(st); } });
  p.play('idle', 1, 0);
}
export function helmet(p, color) { shared(); restPose(p); const at = new THREE.Vector3(); p.model.updateMatrixWorld(true); p.model.getObjectByName('Bip01_Head').getWorldPosition(at); p.model.worldToLocal(at); onBone(p, 'Head', g => { const o = new THREE.Mesh(new THREE.SphereGeometry(.155, 18, 12, 0, TAU2, 0, 1.9), glossy(color)); o.position.set(at.x, at.y + .1, at.z + .02); o.scale.set(.92, 1, 1.12); g.add(o); const v = new THREE.Mesh(new THREE.SphereGeometry(.157, 14, 8, .5, 2.15, 1.15, .62), S.glass); v.position.copy(o.position); v.scale.copy(o.scale); g.add(v); }); p.play('idle', 1, 0); }
const TAU2 = Math.PI * 2;
/* ---------- vehicles ---------- */
// L length, W width, top speed m/s, a pull, seat = where the driver sits, door side offset
export const CARS = {
  sedan: { name: 'Family sedan', L: 4.55, W: 1.85, top: 38, a: 8, wb: 2.8, wheel: 'w_alloy', cam: 6.6, price: 150000 },
  hatch: { name: 'Small hatchback', L: 4.25, W: 1.85, top: 35, a: 8.4, wb: 2.65, wheel: 'w_alloy', cam: 6.4, price: 90000 },
  suv: { name: 'Big man SUV', L: 4.75, W: 2.1, top: 37, a: 7.2, wb: 3.1, wheel: 'w_suv', flip: 1, cam: 7.6, price: 450000, mass: 1.6 },
  pickup: { name: 'Pickup', L: 5.35, W: 2.05, top: 40, a: 8.6, wb: 3.35, wheel: 'w_pickup', flip: 1, cam: 7.8, mass: 1.5 },
  bus: { name: 'Campus shuttle', L: 10.5, W: 2.5, top: 26, a: 4.6, wb: 5, wheel: 'w_suv', cam: 13, mass: 3 },
  danfo: { name: 'Danfo', L: 4.9, W: 1.95, top: 31, a: 6.4, wb: 2.9, wheel: 'w_pickup', cam: 7.8, mass: 1.4 },
  keke: { name: 'Keke', L: 2.9, W: 1.4, top: 20, a: 5.5, wb: 2, cam: 5.8, open: [0, .52, .28], mass: .6 },
  okada: { name: 'Okada', L: 2.1, W: .75, top: 36, a: 9.5, wb: 1.35, cam: 5, open: [0, .74, -.18], mass: .4, bike: 1 },
  dream: { name: 'Dream machine', L: 4.4, W: 2.05, top: 56, a: 14, wb: 2.8, cam: 6.4, price: 1500000, flip: 0, seat: [.42, .1, -.02] },
};
const PAINT = { sedan: ['#1d5fa8', '#a01722', '#d9dcdf', '#2b2f36', '#6d7278', '#0f3b2e', '#8a6b3d'], hatch: ['#c2410c', '#e5e7eb', '#1f6feb', '#374151', '#b91c1c'], suv: ['#111418', '#f1f1ee', '#3b4a3a', '#5a1020'], pickup: ['#d8d9d5', '#5b1a1a', '#26323f'], bus: ['#0f7a4a', '#1f4fa3'], danfo: ['#f5b400'], keke: ['#f2b705', '#1c7c3f'], okada: ['#c1121f', '#1d4ed8', '#111827'], dream: ['#e0a800', '#c1121f', '#e0a800', '#e8e8e6'] };
const std = (c, r = .6, m = 0, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
const S = {};   // shared materials
const shared = () => S.black || Object.assign(S, { black: std('#0c0e10', .55), glass: std('#0d1319', .07, .2, { envMapIntensity: 1.5 }), chrome: std('#d5d9dd', .22, .9), tyre: std('#131313', .9), rim: std('#a9afb5', .35, .7), seat: std('#2a2320', .8), white: std('#f3f3ee', .5), head: std('#ffffff', .2, 0, { emissive: '#fff1cf', emissiveIntensity: .35 }), tail: std('#7a0d0d', .3, 0, { emissive: '#ff1a10', emissiveIntensity: .25 }) });
function paintMat(map, color) {
  const o = { map, color, roughness: .3, metalness: .15, envMapIntensity: 1.25 };
  const m = LITE ? new THREE.MeshStandardMaterial(o) : new THREE.MeshPhysicalMaterial({ ...o, clearcoat: 1, clearcoatRoughness: .06 });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 bt = texture2D(map, vMapUv); float pm = bt.a; diffuseColor.rgb = bt.rgb * mix(vec3(1.0), diffuse, pm); diffuseColor.a = 1.0;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(max(bt.r, bt.b) < 0.02 ? 0.06 : 0.45, roughness, pm);');
  }; m.customProgramCacheKey = () => 'carpaint' + (LITE ? 1 : 0); return m;
}
const glossy = c => LITE ? std(c, .28, .15, { envMapIntensity: 1.25 }) : new THREE.MeshPhysicalMaterial({ color: c, roughness: .3, metalness: .15, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.25 });
export function textPlane(txt, w, h, { bg = null, fg = '#fff', font = '900 90px Gabarito, Arial', stroke } = {}) {
  const key = 'txt' + [txt, w, h, bg, fg, font].join('|'); let t = T[key];
  if (!t) { const c = document.createElement('canvas'); c.height = 128; c.width = Math.max(64, Math.min(1024, Math.round(128 * w / h))); const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); } g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; if (stroke) { g.lineWidth = 12; g.strokeStyle = stroke; g.strokeText(txt, c.width / 2, 68, c.width - 16); } g.fillText(txt, c.width / 2, 68, c.width - 16); t = T[key] = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; }
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: !bg, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 }));
}
const put = (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m; };
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), cyl = (r, h, m, n = 16, r2 = r) => new THREE.Mesh(new THREE.CylinderGeometry(r, r2, h, n), m);
function simpleWheel(r, w) { const g = new THREE.Group(), t = cyl(r, w, S.tyre, 20), k = cyl(r * .62, w + .02, S.rim, 14); t.rotation.z = k.rotation.z = Math.PI / 2; g.add(t, k); for (let i = 0; i < 5; i++) { const s = box(w + .03, r * 1.05, .05, S.black); s.rotation.x = i * Math.PI / 5; g.add(s); } return g; }
function extrude(pts, w, bev = .08) { const s = new THREE.Shape(); pts.forEach(([a, b], i) => i ? s.lineTo(a, b) : s.moveTo(a, b)); const e = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 6 }); e.translate(0, 0, -(w - bev * 2) / 2); e.rotateY(-Math.PI / 2); return e; }   // side profile (z forward, y up) pushed out sideways
const SAY = ['NO SHAKING', 'CARRY GO', 'E GO BETTER', 'MAMA PRAYED', 'SLOW & STEADY', 'NO CONDITION'];
function buildDanfo(col) {
  const g = new THREE.Group(), body = glossy(col);
  g.add(new THREE.Mesh(extrude([[-2.36, .48], [2.2, .48], [2.34, .62], [2.34, 1.12], [1.86, 1.95], [1.62, 2.12], [-2.22, 2.12], [-2.36, 1.98]], 1.92, .09), body)); g.children[0].castShadow = true;
  const win = (z0, z1, ztop0 = z0, ztop1 = z1) => extrude([[z0, 1.28], [z1, 1.28], [ztop1, 1.84], [ztop0, 1.84]], 1.97, .012);
  for (const w of [[1.02, 1.98, 1.02, 1.62], [.12, .9], [-.84, .0], [-2.1, -.96]]) g.add(new THREE.Mesh(win(...w), S.glass));
  const ws = box(1.66, .92, .02, S.glass); put(g, ws, 0, 1.55, 2.19, -.53); const rw = box(1.5, .6, .02, S.glass); put(g, rw, 0, 1.6, -2.46);
  for (const y of [.82, 1.1]) { g.add(new THREE.Mesh(extrude([[-2.38, y], [2.36, y], [2.36, y + .13], [-2.38, y + .13]], 1.965, .006), S.black)); }
  put(g, box(1.98, .2, .16, S.black), 0, .55, 2.42); put(g, box(1.98, .2, .16, S.black), 0, .55, -2.44);
  for (const x of [-.72, .72]) { put(g, cyl(.14, .05, S.head), x, .98, 2.44, Math.PI / 2); put(g, box(.14, .34, .05, S.tail), x * 1.12, 1.15, -2.46); }
  for (const z of [-1.6, -.4, .8]) put(g, box(1.7, .05, .06, S.chrome), 0, 2.3, z); for (const x of [-.8, .8]) put(g, box(.05, .05, 2.9, S.chrome), x, 2.3, -.4);
  put(g, box(.7, .32, .9, std('#7a4a22', .9)), -.3, 2.48, -.9); put(g, cyl(.3, .42, std('#1d4ed8', .7), 14), .4, 2.52, .1); put(g, box(.6, .26, .6, std('#9a3412', .9)), .3, 2.45, -1.2);
  const t = textPlane(pick(SAY), 1.5, .2, { fg: '#111' }); put(g, t, 0, 1.98, -2.462, 0, Math.PI); const t2 = textPlane('MARKET / SCHOOL GATE', 1.5, .17, { fg: '#111' }); put(g, t2, 0, .74, 2.436);
  for (const s of [-1, 1]) put(g, box(.05, 1.35, .025, S.black), s * .985, 1.35, 1.0);
  for (const s of [-1, 1]) put(g, box(.16, .22, .08, S.black), s * 1.12, 1.45, 1.95);
  return g;
}
function buildKeke(col) {
  const g = new THREE.Group(), b = glossy(col), dark = S.black, can = std(col === '#1c7c3f' ? '#0f2f1c' : '#15181b', .75);
  g.add(new THREE.Mesh(extrude([[-1.3, .34], [.72, .34], [1.05, .5], [1.28, .86], [1.12, .98], [.86, .52], [-.18, .5], [-.22, .92], [-1.3, .92]], 1.24, .07), b)); g.children[0].castShadow = true;
  g.add(new THREE.Mesh(extrude([[-1.32, 1.7], [.72, 1.76], [.86, 1.66], [.86, 1.72], [.74, 1.88], [-1.3, 1.86]], 1.34, .05), can));
  put(g, box(1.24, .78, .05, can), 0, 1.34, -1.3); put(g, box(.6, .3, .02, S.glass), 0, 1.45, -1.33);
  const w = box(1.14, .74, .02, new THREE.MeshStandardMaterial({ color: '#b9d4e0', transparent: true, opacity: .28, roughness: .05 })); put(g, w, 0, 1.35, .99, -.3);
  for (const x of [-.6, .6]) { put(g, box(.05, .86, .05, dark), x, 1.34, .99, -.3); put(g, box(.05, .9, .05, dark), x, 1.32, -.28); }
  put(g, box(1.12, .16, .46, S.seat), 0, .72, -.8); put(g, box(1.12, .5, .12, S.seat), 0, 1.0, -1.08, -.12); put(g, box(.62, .14, .4, S.seat), 0, .62, .2);
  put(g, box(.72, .04, .04, dark), 0, 1.0, .72); put(g, cyl(.03, .5, dark, 8), 0, .8, .82, -.4); put(g, cyl(.13, .06, S.head), 0, .8, 1.28, Math.PI / 2 - .2);
  for (const x of [-.52, .52]) { put(g, box(.12, .16, .04, S.tail), x, .72, -1.38); }
  const t = textPlane(pick(SAY), 1, .16, { fg: '#ffd400' }); put(g, t, 0, 1.79, -1.39, 0, Math.PI);
  g.userData.wheels = [[0, .24, .95, .24, .14], [-.56, .24, -.85, .24, .15], [.56, .24, -.85, .24, .15]]; return g;
}
function buildOkada(col) {
  const g = new THREE.Group(), b = glossy(col), tube = (x0, y0, z0, x1, y1, z1, r = .025, m = S.black) => { const a = new THREE.Vector3(x0, y0, z0), c = new THREE.Vector3(x1, y1, z1), d = c.clone().sub(a), k = cyl(r, d.length(), m, 8); k.position.copy(a).add(c).multiplyScalar(.5); k.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); k.castShadow = true; g.add(k); };
  const tank = new THREE.Mesh(new THREE.SphereGeometry(.5, 18, 12), b); tank.scale.set(.32, .28, .56); put(g, tank, 0, .84, .22);
  const seat = new THREE.Mesh(extrude([[-.78, .74], [.02, .74], [.06, .8], [-.3, .86], [-.76, .88]], .3, .04), S.seat); g.add(seat);
  const side = new THREE.Mesh(extrude([[-.7, .6], [-.1, .52], [-.06, .72], [-.74, .78]], .2, .03), b); g.add(side);
  put(g, box(.24, .32, .34, S.rim), 0, .46, .08); for (let i = 0; i < 4; i++) put(g, box(.28, .02, .3, S.black), 0, .5 + i * .05, .1);
  tube(-.08, .3, .68, -.08, .98, .44, .028, S.chrome); tube(.08, .3, .68, .08, .98, .44, .028, S.chrome); tube(-.36, 1.06, .34, .36, 1.06, .34, .018, S.chrome); tube(.3, 1.06, .34, .4, 1.04, .22, .025); tube(-.3, 1.06, .34, -.4, 1.04, .22, .025);
  tube(0, .8, .4, 0, .34, .1); tube(-.09, .3, -.66, -.1, .62, -.2); tube(.09, .3, -.66, .1, .62, -.2); tube(.15, .32, .12, .17, .36, -.8, .042, S.chrome); tube(-.12, .3, -.66, -.12, .74, -.58, .03, S.chrome); tube(.12, .3, -.66, .12, .74, -.58, .03, S.chrome);
  put(g, cyl(.1, .08, S.head), 0, .9, .56, Math.PI / 2); put(g, box(.12, .08, .04, S.tail), 0, .8, -.84); put(g, box(.14, .02, .5, b), 0, .64, .68, .1); put(g, box(.15, .02, .5, S.black), 0, .66, -.68, -.12);
  g.userData.wheels = [[0, .3, .68, .3, .09], [0, .3, -.66, .3, .1]]; return g;
}
let blobTex; const blob = () => { if (!blobTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 6, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(.6, 'rgba(0,0,0,.5)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); blobTex = new THREE.CanvasTexture(c); } return new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }); };
export const hasCar = k => ({ keke: 1, okada: 1 })[k] || (k === 'danfo' ? !!T.w_pickup && !!G.pickup : !!G[k]);
export async function loadCar(k) { shared(); const C = CARS[k]; if (k === 'keke' || k === 'okada') return; if (k === 'danfo') return Promise.all([glb('pickup'), tex('w_pickup')]); if (k === 'dream') return glb('dream'); await Promise.all([glb(k), tex(k), tex(C.wheel)]); }
const DREAM = c => ({ c_paint: glossy(c), 'Paint 1 Carmine': glossy(c), c_paint2: glossy('#15171b'), c_glass: new THREE.MeshStandardMaterial({ color: '#0b1116', roughness: .04, metalness: .2, transparent: true, opacity: .62, envMapIntensity: 1.6 }), c_headlight: S.head, c_taillight: S.tail, c_seat: std('#8a1b1b', .6), c_metal: S.chrome, c_tyre: S.tyre, c_black: S.black });
export function vehicle(kind, color) {
  shared(); const C = CARS[kind], root = new THREE.Group(), body = new THREE.Group(), wheels = []; root.add(body); color = color || pick(PAINT[kind]);
  const wheelNode = (o, front) => { const st = new THREE.Group(); st.position.copy(o.position); o.position.set(0, 0, 0); st.add(o); root.add(st); wheels.push({ st, spin: o, front, r: o.userData.r || C.r || .33 }); };
  if (kind === 'danfo' || kind === 'keke' || kind === 'okada') {
    const g = kind === 'danfo' ? buildDanfo(color) : kind === 'keke' ? buildKeke(color) : buildOkada(color); body.add(g);
    if (kind === 'danfo') { const src = []; G.pickup.scene.traverse(o => { if (/^wheel_/.test(o.name) && o.isMesh) src.push(o); }); src.forEach(o => { const w = new THREE.Mesh(o.geometry, wheelMat('w_pickup')); w.scale.setScalar(.82); w.position.set(Math.sign(o.position.x) * .84, .33, o.position.z > 0 ? 1.45 : -1.45); w.userData.r = .33; w.castShadow = true; wheelNode(w, w.position.z > 0); }); }
    else g.userData.wheels.forEach(([x, y, z, r, w]) => { const m = simpleWheel(r, w); m.position.set(x, y, z); m.userData.r = r; wheelNode(m, z > 0); });
  } else if (kind === 'dream') {
    const M = DREAM(color), src = G.dream.scene; src.updateMatrixWorld(true); const by = {};
    src.traverse(o => { if (!o.isMesh) return; let a = o; while (a && !/^(wheel_|body)/.test(a.name)) a = a.parent; const m = new THREE.Mesh(o.geometry, M[o.material.name] || S.black); m.castShadow = o.material.name !== 'c_glass'; o.matrixWorld.decompose(m.position, m.quaternion, m.scale); if (a && /^wheel_/.test(a.name)) (by[a.name] = by[a.name] || []).push(m); else body.add(m); });
    for (const n in by) { const c = new THREE.Box3(); by[n].forEach(m => { m.updateMatrixWorld(true); c.expandByObject(m); }); const p = c.getCenter(new THREE.Vector3()), g = new THREE.Group(); by[n].forEach(m => { m.position.sub(p); g.add(m); }); g.position.copy(p); g.userData.r = .38; wheelNode(g, p.z > 0); }
  } else {
    const src = G[kind].scene, f = C.flip ? -1 : 1, pm = paintMat(T[kind], color); src.traverse(o => {
      if (!o.isMesh) return; let a = o; while (a && !/^(wheel_|body)/.test(a.name)) a = a.parent;
      if (a && /^wheel_/.test(a.name)) { const m = new THREE.Mesh(o.geometry, wheelMat(C.wheel)); m.position.set(a.position.x * f, a.position.y, a.position.z * f); if (f < 0) m.rotation.y = Math.PI; m.castShadow = true; const g = new THREE.Group(); g.position.copy(m.position); m.position.set(0, 0, 0); g.add(m); g.userData.r = a.position.y; wheelNode(g, g.position.z > 0); }
      else { const m = new THREE.Mesh(o.geometry, o.material.name === 'Windows' ? S.glass : o.material.name === 'Hybrid_Interior' ? S.black : pm); if (f < 0) m.rotation.y = Math.PI; m.castShadow = true; m.receiveShadow = !LITE; body.add(m); }
    });
  }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(C.W * 1.35, C.L * 1.16), blob()); sh.rotation.x = -Math.PI / 2; sh.position.y = .03; sh.renderOrder = 1; root.add(sh);
  const gl = new THREE.Mesh(glowGeo(C, kind), glowMat()); gl.renderOrder = 3; gl.visible = false; root.add(gl);
  return { root, body, wheels, kind, color, glow: gl };
}
let gTex; const glowMat = () => { if (!gTex) { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.18, 'rgba(255,255,255,.65)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const l = g.createLinearGradient(64, 0, 128, 0); l.addColorStop(0, 'rgba(255,255,255,.55)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.beginPath(); g.moveTo(64, 26); g.lineTo(128, 4); g.lineTo(128, 60); g.lineTo(64, 38); g.fill(); gTex = new THREE.CanvasTexture(c); } return glowMat.m || (glowMat.m = new THREE.MeshBasicMaterial({ map: gTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); };
const GG = {}; function glowGeo(C, k) {   // two headlights, two tail lights and their light on the road, as one mesh
  if (GG[k]) return GG[k]; const p = [], u = [], c = [], ix = [], q = (v, uv, col) => { const o = p.length / 3; v.forEach(a => { p.push(...a); c.push(...col); }); u.push(...uv); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }, L = C.L / 2 + .04, y = k === 'bus' ? .9 : k === 'suv' ? 1 : k === 'okada' ? .9 : .74, xs = C.bike ? [0] : [-1, 1], X = C.W / 2 - .3;
  for (const s of xs) { const x = s * X, r = .34; q([[x - r, y - r, L], [x + r, y - r, L], [x + r, y + r, L], [x - r, y + r, L]], [0, 0, .5, 0, .5, 1, 0, 1], [1, .93, .75]); q([[x - .28, y + .02, -L], [x + .28, y + .02, -L], [x + .28, y + .5, -L], [x - .28, y + .5, -L]], [0, 0, .5, 0, .5, 1, 0, 1], [1, .08, .05]); }
  q([[-2.6, .06, L], [2.6, .06, L], [2.6, .06, L + 13], [-2.6, .06, L + 13]], [.51, 0, .51, 1, 1, 1, 1, 0], [.5, .45, .33]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); return (GG[k] = g); }
const WM = {}; const wheelMat = n => WM[n] || (WM[n] = new THREE.MeshStandardMaterial({ map: T[n], roughness: .5, metalness: .25 }));
export function policeKit(v) {   // white doors, POLICE lettering, light bar
  const C = CARS[v.kind], g = v.body;
  for (const s of [-1, 1]) { const t = textPlane('POLICE', 1.7, .38, { bg: '#f4f4f0', fg: '#0b2a6b' }); put(g, t, s * (C.W / 2 - .02), .98, .12, 0, s * Math.PI / 2); }
  put(g, textPlane('POLICE', 1.2, .24, { fg: '#ffd400' }), 0, .9, -C.L / 2 - .02, 0, Math.PI);
  put(g, box(1.25, .07, .26, S.black), 0, 1.87, .1);
  const r = new THREE.MeshStandardMaterial({ color: '#500', emissive: '#ff1010', emissiveIntensity: 0 }), b = new THREE.MeshStandardMaterial({ color: '#005', emissive: '#1040ff', emissiveIntensity: 0 });
  put(g, box(.5, .15, .22, r), -.33, 1.97, .1); put(g, box(.5, .15, .22, b), .33, 1.97, .1);
  const l = new THREE.PointLight('#ff2020', 0, 16, 1.6); l.position.set(0, 2.6, .1); if (!LITE) g.add(l);
  v.flash = (t, on) => { const k = on ? Math.sin(t * 16) > 0 : null; r.emissiveIntensity = k === true ? 6 : 0; b.emissiveIntensity = k === false ? 6 : 0; if (!LITE) { l.intensity = on ? 26 : 0; l.color.set(k ? '#ff2020' : '#2050ff'); } };
}
export const lights = n => { shared(); S.head.emissiveIntensity = .35 + n * 5; S.tail.emissiveIntensity = .25 + n * 1.6; };
export async function loadCore(hero, tick) {
  const jobs = [moves(), loadPerson(hero), loadPerson('police'), loadPerson('ngozi'), loadPerson('oga'), loadPerson('aisha'), ...['sedan', 'hatch', 'pickup', 'danfo', 'keke', 'okada', 'suv'].map(loadCar)]; let d = 0;
  await Promise.all(jobs.map(j => j.then(() => tick(++d / jobs.length)))); loadCar('bus').catch(() => 0);
}
