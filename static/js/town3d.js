// 3D renderer for the Naija Life town. The 2D game keeps all the rules and positions;
// this module only draws them. World pixels are turned into 3D units with K.
// Buildings, danfos, landmarks and street furniture are drawn in code: see naija_props.js.
// Models: KayKit City Builder Bits (CC0, Kay Lousberg) and Quaternius Universal Animation Library (CC0).
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { clone as cloneSkinned } from './vendor/SkeletonUtils.js';
import { townBuilding, streetSet, vehicleGeo, landmarkGeo, nepaPole, transformer, wires, signTexture, groundTexture, kitMaterial, dress, treeCrown, BILLBOARDS } from './naija_props.js?v=1';

export const K = 30;                   // game pixels per 3D unit
const ROAD_TILE = 3;                   // a road tile is 3 units wide
const CAR_FOR = { bolt: ['car_sedan', 3.8, null] };

const M4 = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));

// Time-of-day look, keyed on the hour (0-24). n = how night-like it is (lights, windows, lamps).
const C = h => new THREE.Color(h);
const NIGHT = { top: '#04071a', hor: '#121a40', sun: '#8fa6ff', sI: .5, hI: .4, hs: '#5f73c9', hg: '#151c2e', el: 50, n: 1 };
const PAL = [[0, NIGHT], [5, NIGHT],
  [6.3, { top: '#4d5f9c', hor: '#ffb27a', sun: '#ffc58a', sI: 1.3, hI: .7, hs: '#ffd9b8', hg: '#4a5a3a', el: 14, n: .35 }],
  [8, { top: '#3f9be6', hor: '#b9e0ff', sun: '#fff1d0', sI: 2.3, hI: 1, hs: '#cfe9ff', hg: '#5a7a44', el: 38, n: 0 }],
  [12.5, { top: '#2f8fe6', hor: '#c2e7ff', sun: '#fff6e0', sI: 2.5, hI: 1.05, hs: '#d6ecff', hg: '#5a7a44', el: 66, n: 0 }],
  [16.2, { top: '#3f9be6', hor: '#c9e3f5', sun: '#fff1d0', sI: 2.3, hI: 1, hs: '#cfe9ff', hg: '#5a7a44', el: 40, n: 0 }],
  [17.7, { top: '#3b5aa8', hor: '#ffa05a', sun: '#ffb070', sI: 1.9, hI: .78, hs: '#ffcf9e', hg: '#5a4a3a', el: 17, n: .2 }],
  [19, { top: '#1d2552', hor: '#ff7a5a', sun: '#ff9a6a', sI: .9, hI: .5, hs: '#a88ac0', hg: '#2a2a3a', el: 12, n: .65 }],
  [20.3, NIGHT], [24, NIGHT]];
function atHour(h) {
  h = ((h % 24) + 24) % 24; let i = 1; while (i < PAL.length - 1 && PAL[i][0] < h) i++;
  const [h0, a] = PAL[i - 1], [h1, b] = PAL[i], f = Math.max(0, Math.min(1, (h - h0) / (h1 - h0 || 1))), o = {};
  for (const k in a) o[k] = typeof a[k] === 'string' ? C(a[k]).lerp(C(b[k]), f) : a[k] + (b[k] - a[k]) * f;
  return o;
}
// Does the line from the camera to the player pass through this box (x/z plane) below the roof line?
function segHitsBox(cx, cz, cy, px, pz, py, bx) {
  let t0 = 0, t1 = 1; const dx = px - cx, dz = pz - cz;
  for (const [o, d, lo, hi] of [[cx, dx, bx.min.x - .15, bx.max.x + .15], [cz, dz, bx.min.z - .15, bx.max.z + .15]]) {
    if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return false; continue; }
    let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return false;
  }
  return cy + (py - cy) * t0 < bx.max.y;
}

/* ---------- interiors ---------- */
export const RW = 14, RD = 10;          // room size in units
// Furniture layout for a room. With mk (a builder) it also creates the meshes; without it, it only returns the spec.
function layout(theme, mk) {
  const sp = { theme, W: RW * K, H: RD * K, solids: [], items: [], clerk: null, spawn: { x: 7 * K, y: 8.0 * K }, exit: { x: 7 * K, y: 9.4 * K } };
  const B = (w, h, d, x, z, col, o = {}) => { if (mk) mk.box(w, h, d, x, z, col, o); if (!o.ns) sp.solids.push([x * K, z * K, w * K, d * K]); };
  const item = (x, z, label, icon, kind = 'act') => sp.items.push({ x: x * K, y: z * K, label, icon, kind });
  const wood = '#8a5a2b', dark = '#4b2e17';
  const stool = (x, z) => B(.7, .7, .7, x, z, '#b45309', { ns: true });
  if (theme === 'study') {
    for (const x of [2.8, 7, 11.2]) { B(3.6, 3.4, .9, x, .6, wood); if (mk) mk.books(x, 1.1, 3.3, 3.2); }
    for (const [x, z] of [[3.5, 5], [10.5, 5], [3.5, 7.2], [10.5, 7.2]]) { B(3, .9, 1.3, x, z, '#a16207'); stool(x, z + 1.1); }
    B(3.6, .95, 1.7, 7, 5.2, '#7c3f12'); if (mk) { mk.box(1.4, .1, .9, 7, 5.2, '#fffbeb', { y: 1.0, ns: true }); mk.box(.3, .6, .3, 8.3, 5.0, '#facc15', { y: 1.2, ns: true }); }
    item(7, 6.7, 'Read at the desk', '📚'); sp.clerk = { x: 12.3, y: 2.8 };
  } else if (theme === 'food') {
    B(8.4, 1.15, 1.3, 7, 2.1, '#92400e'); if (mk) { for (const x of [4.5, 6.2, 7.9, 9.6]) mk.cyl(.5, .6, x, 2.0, ['#be123c', '#b45309', '#15803d', '#1d4ed8'][Math.round(x) % 4], { y: 1.45 }); mk.menu(7, 0.08, 4.6, 2.4); }
    for (const [x, z] of [[3, 6], [7, 6.9], [11, 6]]) { B(1.8, .85, 1.8, x, z, '#fde68a'); stool(x - 1.4, z); stool(x + 1.4, z); }
    item(7, 3.7, 'Order food', '🍛'); sp.clerk = { x: 7, y: 1.0 };
  } else if (theme === 'rest') {
    for (const z of [2.6, 6.2]) { B(2.4, .8, 4.2, 1.6, z, '#1e3a8a'); if (mk) { mk.box(2.2, .25, 3.9, 1.6, z, '#e0f2fe', { y: .95, ns: true }); mk.box(1.4, .25, .9, 1.6, z - 1.5, '#ffffff', { y: 1.2, ns: true }); } }
    B(1.4, 3, 1, 12.6, 1.4, '#475569'); B(3, .9, 1.4, 11, 7, '#a16207'); stool(11, 8.2);
    item(3.7, 4.4, 'Sleep in bed', '🛏️'); sp.clerk = null;
  } else if (theme === 'lecture') {
    if (mk) mk.board(7, 0.08, 7, 2.6);
    B(3.2, .9, 1.2, 7, 2.6, '#7c3f12');
    for (const z of [5, 6.5, 8]) for (const x of [3.6, 10.4]) { B(4.6, .9, .9, x, z, '#a16207'); }
    item(7, 4.2, 'Attend the lecture', '🎓'); sp.clerk = { x: 7, y: 1.7 };
  } else {
    B(2.4, 3.2, .8, 2.5, .6, wood); B(2.4, 3.2, .8, 11.5, .6, wood); B(.8, 3.2, 3, .6, 4.4, wood); B(.8, 3.2, 3, 13.4, 4.4, wood);
    if (mk) { mk.books(2.5, 1.0, 2.3, 3.0); mk.books(11.5, 1.0, 2.3, 3.0); }
    B(5, 1.1, 1.3, 7, 3.2, '#92400e'); item(7, 4.8, 'Trade at the counter', '🛍️'); sp.clerk = { x: 7, y: 2.0 };
  }
  return sp;
}
export function roomSpec(theme) { return layout(theme, null); }
const ROOM_COL = { study: ['#e9d8b4', '#7c5a3a'], food: ['#fde0a8', '#8a5a2b'], rest: ['#c7d7f5', '#6b7280'], lecture: ['#d9e6d3', '#7a8b6e'], shop: ['#f3d9d0', '#8b5e5e'] };


export async function createTown(townUrl, personUrl) {
  const loader = new GLTFLoader();
  const [townG, personG] = await Promise.all([loader.loadAsync(townUrl), loader.loadAsync(personUrl)]);
  const M = {}; townG.scene.children.forEach(c => { M[c.name] = c; });
  const clips = Object.fromEntries(personG.animations.map(a => [a.name, a]));

  // Lite mode: phones and weak devices skip shadows and antialiasing, render at a lower resolution and cut the view distance.
  // ?lite=1 forces it on, ?lite=0 forces it off; otherwise it is picked from the device.
  const liteQ = new URLSearchParams(location.search).get('lite');
  const small = Math.min(screen.width || 9999, screen.height || 9999) <= 820, coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const LITE = liteQ === '1' ? true : liteQ === '0' ? false : ((coarse && small) || (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));
  const renderer = new THREE.WebGLRenderer({ antialias: !LITE, powerPreference: 'high-performance' });
  renderer.setPixelRatio(LITE ? Math.min(1.25, window.devicePixelRatio || 1) : Math.min(1.75, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !LITE; renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement; canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';

  const scene = new THREE.Scene();
  const sky = new THREE.Color('#9bd3f5'); scene.background = sky.clone(); scene.fog = new THREE.Fog(sky.clone(), LITE ? 40 : 55, LITE ? 100 : 140);
  // sky dome: horizon-to-zenith gradient with a glow where the sun is
  const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() } };
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(190, 24, 14), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vP; void main(){ float h = clamp(vP.y, 0.0, 1.0); vec3 c = mix(hor, top, pow(h, 0.5)); float g = pow(max(dot(vP, normalize(sunDir)), 0.0), 40.0); c += sunCol * g * 0.55; gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}' }));
  skyMesh.renderOrder = -10; skyMesh.frustumCulled = false; scene.add(skyMesh);
  const hemi = new THREE.HemisphereLight('#cfe9ff', '#5a7a44', 1.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1d0', 2.4); sun.castShadow = !LITE;
  sun.shadow.mapSize.set(1536, 1536); const sc = sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 120; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const glow = new THREE.PointLight('#ffb347', 0, 18, 1.4); scene.add(glow);
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 260);

  let world = null, chars = [], vehs = [], decals = [], player = null, W3 = 0, H3 = 0, info = null;
  let bldFx = [], lamps = [], winMesh = null, halos = [], trash = [], weather = null;
  const own = x => { trash.push(x); return x; };          // things made for one place, freed when the player travels
  // Trees, poles and boards that come between the camera and the player dissolve instead of filling the screen.
  const nearU = { value: 0 };
  const nearFade = mat => { mat.onBeforeCompile = sh => { sh.uniforms.nearU = nearU; sh.fragmentShader = 'uniform float nearU;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float nd = length(vViewPosition); if (nd < nearU && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) > smoothstep(nearU * 0.68, nearU, nd) * 0.98) discard; }`); }; mat.customProgramCacheKey = () => 'nearFade'; return mat; };
  const clearWorld = () => { if (world) { scene.remove(world); world.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); } trash.forEach(x => x.dispose()); trash = []; weather = null; };
  const lampLights = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight('#ffc477', 0, 13, 2); scene.add(l); return l; });
  const haloTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,214,140,1)'); r.addColorStop(.25, 'rgba(255,190,100,.55)'); r.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();

  function instances(group, name, mats, cast = true, receive = true) {
    const src = M[name]; if (!src || !mats.length) return;
    src.updateMatrixWorld(true);
    src.traverse(o => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, mats.length);
      mats.forEach((m, i) => im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(m, o.matrixWorld)));
      im.castShadow = cast; im.receiveShadow = receive; im.frustumCulled = false; group.add(im);
    });
  }
  // Okada (motorbike taxi): no free model, so it is built from simple shapes. Faces +z like the car models.
  function makeOkada(n) {
    const g = new THREE.Group(), std = (c, r = .6) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const add = (geo, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; g.add(m); return m; };
    const wheelG = new THREE.CylinderGeometry(.36, .36, .14, 14); wheelG.rotateZ(Math.PI / 2);
    add(wheelG, std('#1f2937', .9), 0, .36, .78); add(wheelG, std('#1f2937', .9), 0, .36, -.78);
    const body = ['#dc2626', '#2563eb', '#16a34a', '#f59e0b'][n % 4], shirt = ['#0e7490', '#7c3aed', '#be123c', '#15803d', '#ca8a04'][n % 5];
    add(new THREE.BoxGeometry(.3, .28, 1.5), std(body, .4), 0, .66, 0); add(new THREE.BoxGeometry(.32, .26, .5), std(body, .4), 0, .92, .28);
    add(new THREE.BoxGeometry(.32, .1, .62), std('#111827', .8), 0, .86, -.36); add(new THREE.BoxGeometry(.08, .75, .08), std('#9ca3af', .4), 0, .74, .7, -.3);
    add(new THREE.BoxGeometry(.78, .06, .06), std('#111827', .5), 0, 1.12, .58);
    add(new THREE.BoxGeometry(.2, .45, .2), std('#1f2937'), -.2, .95, -.1); add(new THREE.BoxGeometry(.2, .45, .2), std('#1f2937'), .2, .95, -.1);   // legs
    add(new THREE.BoxGeometry(.44, .62, .3), std(shirt, .7), 0, 1.38, -.3, -.25);                                                             // rider
    add(new THREE.SphereGeometry(.2, 10, 8), std(['#8d5524', '#6b3f1d', '#a9713d'][n % 3], .8), 0, 1.86, -.2);
    add(new THREE.SphereGeometry(.22, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), std('#f8fafc', .4), 0, 1.9, -.2);                                  // helmet
    g.scale.setScalar(1.0); return g;
  }
  const place = (name, x, z, ry = 0, s = 1) => { const o = M[name].clone(true); o.position.set(x, 0, z); o.rotation.y = ry; o.scale.setScalar(s); o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };

  /* ---------- people ---------- */
  const LOOKS = ['gele', 'cap', 'fila', 'afro', 'hijab', 'backpack', 'gele', 'fila'], CLOTH = [['#c026d3', '#fde047'], ['#1d4ed8', '#f97316'], ['#7f1d1d', '#eab308'], ['#0e7490', '#fef3c7'], ['#0f766e', '#c68642'], ['#334155', '#dc2626'], ['#ea580c', '#1e3a8a'], ['#166534', '#fef9c3']];
  function makePerson({ skin, shirt, pants, hair, look, scale = .83 }) {
    const root = new THREE.Group(), model = cloneSkinned(personG.scene); root.add(model); model.scale.setScalar(scale);
    const C = { skin: new THREE.Color(skin), shirt: new THREE.Color(shirt), pants: new THREE.Color(pants || '#1f2937'), hair: new THREE.Color(hair || '#111111'), shoe: new THREE.Color('#e5e7eb') };
    model.traverse(o => {
      if (!o.isMesh) return; o.castShadow = true; o.frustumCulled = false; o.geometry = o.geometry.clone();
      const pos = o.geometry.attributes.position, col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i), ax = Math.abs(pos.getX(i)); let c = C.skin;
        if (y < .09) c = C.shoe; else if (y < .92) c = C.pants; else if (y < 1.5 && ax < .66) c = C.shirt; else if (y > 1.72) c = C.hair;
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      o.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
      o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: 0 });
    });
    if (look != null) { const [c1, c2] = CLOTH[look % 8]; dress(model, LOOKS[look % 8], c1, LOOKS[look % 8] === 'hijab' ? skin : c2); }
    const mixer = new THREE.AnimationMixer(model), acts = {}; for (const k in clips) acts[k] = mixer.clipAction(clips[k]);
    const p = { root, mixer, acts, cur: '', x: null, z: null, ry: 0 };
    p.play = (name, ts = 1) => { const a = acts[name]; if (!a) return; a.timeScale = ts; if (p.cur === name) return; const prev = acts[p.cur]; a.reset().fadeIn(.18).play(); if (prev) prev.fadeOut(.18); p.cur = name; };
    p.play('Idle_Loop'); mixer.update(Math.random() * 2);
    return p;
  }

  /* ---------- build a place ---------- */
  function build(i) {
    if (i.room) return buildRoom(i);
    info = i;
    clearWorld();
    world = new THREE.Group(); scene.add(world); chars = []; vehs = []; decals = []; player = null;
    const Wu = i.W / K, Hu = i.H / K;

    const gTex = own(groundTexture(i.ground[0], i.ground[1], '#a9683c')); gTex.repeat.set((Wu + 160) / 16, (Hu + 160) / 16);
    const ground = new THREE.Mesh(own(new THREE.PlaneGeometry(Wu + 160, Hu + 160)), own(new THREE.MeshStandardMaterial({ map: gTex, roughness: 1 })));
    ground.rotation.x = -Math.PI / 2; ground.position.set(Wu / 2, -.02, Hu / 2); ground.receiveShadow = true; world.add(ground);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    // roads
    const RY = i.roadY.map(v => v / K), RX = i.roadX.map(v => v / K), straight = [], junc = [], lights = [], cross = [];
    const runs = (len, cuts) => { const segs = []; let a = 0; for (const c of cuts) { segs.push([a, c - ROAD_TILE / 2]); a = c + ROAD_TILE / 2; } segs.push([a, len]); return segs; };
    for (const ry of RY) for (const [a, b] of runs(Wu, RX)) { const L = b - a, n = Math.max(1, Math.ceil(L / ROAD_TILE)); for (let k = 0; k < n; k++) straight.push(M4(a + (k + .5) * L / n, 0, ry, Math.PI / 2, 1.5, 1.5, L / n / 2)); }
    for (const rx of RX) for (const [a, b] of runs(Hu, RY)) { const L = b - a, n = Math.max(1, Math.ceil(L / ROAD_TILE)); for (let k = 0; k < n; k++) straight.push(M4(rx, 0, a + (k + .5) * L / n, 0, 1.5, 1.5, L / n / 2)); }
    for (const ry of RY) for (const rx of RX) junc.push(M4(rx, 0, ry, 0, ROAD_TILE / 2, 1.5, ROAD_TILE / 2));
    instances(world, 'road_straight', straight, false, true);
    instances(world, 'road_junction', junc, false, true);
    // red laterite shoulders beside every road, and a trodden path from each door to the road
    { const g = own(new THREE.PlaneGeometry(1, 1)); g.rotateX(-Math.PI / 2); const ms = [], paths = [], sh = ROAD_TILE + 2.3;
      for (const ry of RY) ms.push(M4(Wu / 2, .002, ry, 0, Wu, 1, sh)); for (const rx of RX) ms.push(M4(rx, .004, Hu / 2, 0, sh, 1, Hu));
      for (const b of i.blds) { const x = b.x / K, z0 = b.y / K + 2, z1 = Math.min(...RY.filter(v => v > b.y / K)) - ROAD_TILE / 2; if (z1 < z0 + 12) paths.push(M4(x, .012, (z0 + z1) / 2, 0, 2.3, 1, z1 - z0)); }
      for (const [list, col] of [[ms, '#a8693f'], [paths, '#c3a683']]) { if (!list.length) continue; const im = new THREE.InstancedMesh(g, own(new THREE.MeshStandardMaterial({ color: col, roughness: 1 })), list.length); list.forEach((m, k) => im.setMatrixAt(k, m)); im.receiveShadow = true; im.frustumCulled = false; world.add(im); } }
    // NEPA poles with sagging wires, and a transformer on each street
    { const poles = [], tf = [], wp = [], inner = RY.slice(0, 5), wm = own(new THREE.LineBasicMaterial({ color: '#1b1d22', transparent: true, opacity: .75 }));
      for (const [n, ry] of inner.entries()) { const line = []; for (let x = 4; x < Wu; x += 15) { if (RX.some(rx => Math.abs(rx - x) < 2.4)) x += 4; const z = ry - 2.75; poles.push(M4(x, 0, z, Math.PI / 2)); line.push({ x, z, dir: 'x' }); } wp.push(line); tf.push(M4(line[3 + n % 3].x + 5, 0, ry - 2.9)); }
      const mat = own(nearFade(kitMaterial())); for (const [geo, list] of [[own(nepaPole()), poles], [own(transformer()), tf]]) { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = true; im.frustumCulled = false; world.add(im); }
      for (const line of wp) { const l = new THREE.LineSegments(own(wires(line)), wm); l.frustumCulled = false; world.add(l); } }
    // billboards by the plaza roads
    BILLBOARDS.forEach(([t, col, sub], n) => { const x = i.plaza.x / K + [-13, 13, -13, 13][n], z = i.plaza.y / K + [-3.4, -3.4, 36, -43][n], g = new THREE.Group(), steel = own(nearFade(new THREE.MeshStandardMaterial({ color: '#5b616a', roughness: .6 }))); g.position.set(x, 0, z);
      const part = (w, h, d, px, py) => { const m = new THREE.Mesh(own(new THREE.BoxGeometry(w, h, d)), steel); m.position.set(px, py, 0); m.castShadow = true; g.add(m); }; part(.16, 3.4, .16, -1.5, 1.7); part(.16, 3.4, .16, 1.5, 1.7); part(4.7, 2.5, .12, 0, 4.4);
      for (const s of [0, 1]) { const f = new THREE.Mesh(own(new THREE.PlaneGeometry(4.5, 2.25)), own(nearFade(new THREE.MeshStandardMaterial({ map: own(signTexture(t, col, 'billboard', sub)), roughness: .7 })))); f.position.set(0, 4.4, s ? -.075 : .075); f.rotation.y = s * Math.PI; g.add(f); } world.add(g); });
    // street lights along the roads
    for (const ry of RY) for (let x = 6; x < Wu - 3; x += 14) { if (RX.some(rx => Math.abs(rx - x) < 4)) continue; lights.push(M4(x, 0, ry - 1.85, Math.PI, 3.2)); lights.push(M4(x + 7, 0, ry + 1.85, 0, 3.2)); }
    instances(world, 'streetlight', lights);
    // lamp heads: a glowing halo on each street light (visible at dusk and night)
    lamps = []; halos.forEach(h => h.removeFromParent()); halos = [];
    { const lb = new THREE.Box3().setFromObject(M.streetlight), lampY = lb.max.y * 3.2 * .96;
      for (const m of lights) { const p = new THREE.Vector3().setFromMatrixPosition(m); p.y = lampY; lamps.push(p);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false })); sp.position.copy(p); sp.scale.setScalar(2.6); sp.visible = false; world.add(sp); halos.push(sp); } }

    // plaza + monument
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(i.plaza.r / K, i.plaza.r / K + .15, .16, 40), new THREE.MeshStandardMaterial({ color: '#d9cfae', roughness: .9 }));
    plaza.position.set(i.plaza.x / K, .07, i.plaza.y / K); plaza.receiveShadow = true; world.add(plaza);
    const ringM = new THREE.Mesh(own(new THREE.RingGeometry(i.plaza.r / K - .55, i.plaza.r / K - .25, 40)), own(new THREE.MeshStandardMaterial({ color: '#8f4a2c', roughness: .9 }))); ringM.rotation.x = -Math.PI / 2; ringM.position.set(i.plaza.x / K, .155, i.plaza.y / K); ringM.receiveShadow = true; world.add(ringM);
    { const { geo } = landmarkGeo(i.lm), m = new THREE.Mesh(own(geo), own(kitMaterial())); m.position.set(i.plaza.x / K, .14, i.plaza.y / K); m.castShadow = m.receiveShadow = true; world.add(m); }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 4, 8), new THREE.MeshStandardMaterial({ color: '#d1d5db' })); pole.position.set(i.plaza.x / K + 2.6, 2.1, i.plaza.y / K - 1.2); world.add(pole);
    const flagM = (c, dy) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(.55, .5), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); f.position.set(i.plaza.x / K + 2.9, 3.7 + dy, i.plaza.y / K - 1.2); return f; };
    world.add(flagM('#008751', 0), flagM('#ffffff', 0), flagM('#008751', 0)); world.children.slice(-3).forEach((f, k) => { f.position.x += (k - 1) * .55; });

    // buildings
    const signBox = own(new THREE.BoxGeometry(3.0, .55, .18)), signGeo = own(new THREE.PlaneGeometry(2.9, .5)), decalGeo = own(new THREE.PlaneGeometry(3.6, 1.8)); decalGeo.rotateX(-Math.PI / 2);
    bldFx = []; const winMats = [], winGeo = new THREE.PlaneGeometry(.42, .62); let wseed = 11; const wr = () => (wseed = (wseed * 16807) % 2147483647) / 2147483647;
    i.blds.forEach((b, k) => {
      // each building is one merged mesh with its own material, so it can fade out when it stands between the camera and the player
      const { geo, signY: sy } = townBuilding(b, k), mat = own(kitMaterial()), fx = { mats: [mat], box: new THREE.Box3(), op: 1 };
      {
        const mesh = new THREE.Mesh(own(geo), mat); mesh.position.set(b.x / K, 0, b.y / K); mesh.castShadow = mesh.receiveShadow = true; world.add(mesh); mesh.updateMatrixWorld(true); fx.box.copy(geo.boundingBox).applyMatrix4(mesh.matrixWorld);
        fx.box.max.y = Math.max(fx.box.max.y, sy + .4); fx.box.max.z = Math.max(fx.box.max.z, (b.y + b.h / 2) / K + .3);   // the sign board counts as part of the building
        bldFx.push(fx);
        // lit windows on the front, shown at dusk and night
        const w = fx.box.max.x - fx.box.min.x, cols = Math.max(2, Math.round(w / 1.15));
        for (let y = 1.1; y < fx.box.max.y - .6; y += 1.35) { if (Math.abs(y - sy) < .6) continue;
          for (let c = 0; c < cols; c++) if (wr() < .66) winMats.push(M4(fx.box.min.x + (c + .5) * w / cols, y, b.y / K + 1.42, 0, 1)); }
      }
      const signM = own(new THREE.MeshStandardMaterial({ color: b.col, roughness: .6 })), faceM = own(new THREE.MeshStandardMaterial({ map: own(signTexture((b.name || '').toUpperCase(), b.col)), roughness: .6 })); fx.mats.push(signM, faceM);
      const sign = new THREE.Mesh(signBox, signM), face = new THREE.Mesh(signGeo, faceM); face.position.set(b.x / K, sy, (b.y + b.h / 2) / K + .215); world.add(face);
      sign.position.set(b.x / K, sy, (b.y + b.h / 2) / K + .12); sign.castShadow = true; world.add(sign);
      const d = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ color: '#f5a524', transparent: true, opacity: .3, depthWrite: false }));
      d.position.set(b.x / K, .2, (b.y + b.h / 2 + 29) / K); world.add(d); decals.push(d);
    });
    winMesh = null;
    if (winMats.length) { winMesh = new THREE.InstancedMesh(winGeo, new THREE.MeshBasicMaterial({ color: '#ffc861', transparent: true, opacity: 0, fog: true, toneMapped: false }), winMats.length); winMats.forEach((m, k) => winMesh.setMatrixAt(k, m)); winMesh.frustumCulled = false; winMesh.visible = false; world.add(winMesh); }


    // scenery outside the old town: border buildings, market, motor park, pond, stadium
    {
      const sc = i.scen || [], byM = {}, buses = [], stallsM = [], stallCols = [], canopyM = [];
      const cols = ['#dc2626', '#16a34a', '#2563eb', '#f59e0b', '#9333ea', '#0d9488'];
      for (const q of sc) {
        if (q.k === 'bld') (byM[q.m % 8] = byM[q.m % 8] || []).push(M4(q.x / K, 0, q.y / K, q.rot, 1));
        else if (q.k === 'stall') { stallsM.push(M4(q.x / K, .5, q.y / K + .5)); canopyM.push(M4(q.x / K, 2.3, q.y / K, 0, 1, 1, 1)); stallCols.push(new THREE.Color(cols[q.c % 6])); }
        else if (q.k === 'bus') { buses.push(M4(q.x / K, 0, q.y / K, Math.PI / 2, 1.12)); }
        else if (q.k === 'pond') { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .1, 40), new THREE.MeshStandardMaterial({ color: '#3b82c4', roughness: .1, metalness: .25 })); m.scale.set(q.w / 2 / K, 1, q.h / 2 / K); m.position.set(q.x / K, .04, q.y / K); m.receiveShadow = true; world.add(m); const rim = new THREE.Mesh(new THREE.TorusGeometry(1, .07, 6, 40), new THREE.MeshStandardMaterial({ color: '#78716c', roughness: .9 })); rim.rotation.x = Math.PI / 2; rim.scale.set(q.w / 2 / K, q.h / 2 / K, 1); rim.position.set(q.x / K, .1, q.y / K); world.add(rim); }
        else if (q.k === 'pitch') {
          const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
          for (let r = 0; r < 8; r++) { g.fillStyle = r % 2 ? '#2f9e44' : '#37b24d'; g.fillRect(0, r * 64, 256, 64); }
          g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(12, 12, 232, 488); g.beginPath(); g.moveTo(12, 256); g.lineTo(244, 256); g.stroke(); g.beginPath(); g.arc(128, 256, 36, 0, 7); g.stroke(); g.strokeRect(70, 12, 116, 60); g.strokeRect(70, 440, 116, 60);
          const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
          const m = new THREE.Mesh(new THREE.PlaneGeometry(q.w / K, q.h / K), new THREE.MeshStandardMaterial({ map: t, roughness: 1 })); m.rotation.x = -Math.PI / 2; m.position.set(q.x / K, .05, q.y / K); m.receiveShadow = true; world.add(m);
          for (const dz of [-1, 1]) { const gx = q.x / K, gz = q.y / K + dz * (q.h / K / 2 - .7); for (const dx of [-1.3, 1.3]) { const p1 = new THREE.Mesh(new THREE.BoxGeometry(.12, 2.2, .12), new THREE.MeshStandardMaterial({ color: '#f8fafc' })); p1.position.set(gx + dx, 1.1, gz); p1.castShadow = true; world.add(p1); } const bar = new THREE.Mesh(new THREE.BoxGeometry(2.8, .12, .12), new THREE.MeshStandardMaterial({ color: '#f8fafc' })); bar.position.set(gx, 2.2, gz); world.add(bar); }
        } else if (q.k === 'stand') {
          const len = Math.max(q.w, q.h) / K, dep = Math.min(q.w, q.h) / K, grp = new THREE.Group(); grp.position.set(q.x / K, 0, q.y / K); grp.rotation.y = q.rot;
          const seatCols = ['#dc2626', '#f8fafc', '#16a34a', '#2563eb'];
          for (let t = 0; t < 4; t++) { const b = new THREE.Mesh(new THREE.BoxGeometry(len, .9 + t * .9, dep / 4), new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: .9 })); b.position.set(0, (.9 + t * .9) / 2, -dep / 2 + dep / 8 + t * dep / 4); b.castShadow = b.receiveShadow = true; grp.add(b); }
          const seats = new THREE.InstancedMesh(new THREE.BoxGeometry(.5, .4, .45), new THREE.MeshStandardMaterial({ roughness: .7 }), Math.floor(len / .8) * 4); let n = 0;
          for (let t = 0; t < 4; t++) for (let k = 0; k < Math.floor(len / .8); k++) { seats.setMatrixAt(n, M4(-len / 2 + .4 + k * .8, .9 + t * .9 + .2, -dep / 2 + dep / 8 + t * dep / 4 + .1)); seats.setColorAt(n, new THREE.Color(seatCols[(k * 3 + t) % 4])); n++; }
          grp.add(seats); world.add(grp);
        }
      }
      const setMat = own(nearFade(kitMaterial())), set = streetSet(i.north), many = (geo, list) => { if (!list || !list.length) return; const im = new THREE.InstancedMesh(own(geo), setMat, list.length); list.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; world.add(im); };
      set.forEach((geo, n) => { if (byM[n]) many(geo, byM[n]); else geo.dispose(); }); many(vehicleGeo('danfo').clone(), buses);
      if (stallsM.length) {
        const cg = new THREE.BoxGeometry(3.2, 1.0, 1.0), pg = new THREE.BoxGeometry(3.5, .12, 2.4);
        const a = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: .9 }), stallsM.length), b = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ roughness: .8 }), stallsM.length);
        stallsM.forEach((m, k) => { a.setMatrixAt(k, m); b.setMatrixAt(k, canopyM[k]); b.setColorAt(k, stallCols[k]); }); a.castShadow = b.castShadow = true; a.receiveShadow = true; a.frustumCulled = b.frustumCulled = false; world.add(a, b);
      }
    }
    // dense tree line outside the map edge so the camera never sees empty grass
    const extra = []; for (let n = 0; n < 700; n++) { const t = rnd(), side = Math.floor(rnd() * 4), d = 1 + rnd() * 18, a = rnd();
      const x = side < 2 ? a * Wu : (side === 2 ? -d : Wu + d), z = side < 2 ? (side === 0 ? -d : Hu + d) : a * Hu; extra.push({ x: x * K, y: z * K, s: .9 + t * .7 }); }
    i = { ...i, trees: i.trees.concat(extra) };

    // trees (round and palm), as instances
    const round = i.trees.filter((_, k) => k % 2), palm = i.trees.filter((_, k) => !(k % 2));
    const trunkG = new THREE.CylinderGeometry(.14, .2, 1.4, 6); trunkG.translate(0, .7, 0);
    const crownG = treeCrown(LITE);
    const palmG = new THREE.CylinderGeometry(.1, .16, 3.4, 6); palmG.translate(0, 1.7, 0);
    const frondG = new THREE.PlaneGeometry(2.3, .7, LITE ? 3 : 5, 2); frondG.rotateX(-Math.PI / 2); frondG.translate(1.15, 0, 0);
    { const p = frondG.attributes.position; for (let v = 0; v < p.count; v++) { const x = p.getX(v), t = x / 2.3, z = p.getZ(v); p.setXYZ(v, x * (1 - .16 * t), .42 * t - 1.25 * t * t - Math.abs(z) * .5, z * (.25 + Math.sin(Math.PI * Math.min(1, t * .92 + .08)) * .85)); } frondG.computeVertexNormals(); }
    const addInst = (geo, color, mats, rough = .9) => { const im = new THREE.InstancedMesh(own(geo), own(nearFade(new THREE.MeshStandardMaterial(color ? { color, roughness: rough } : { vertexColors: true, roughness: rough }))), mats.length); mats.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; world.add(im); return im; };
    if (round.length) { addInst(trunkG, '#6b4a2b', round.map(t => M4(t.x / K, 0, t.y / K, 0, t.s))); addInst(crownG, null, round.map(t => M4(t.x / K, 0, t.y / K, t.x, t.s))); }
    if (palm.length) {
      addInst(palmG, '#8a6a43', palm.map(t => M4(t.x / K, 0, t.y / K, 0, t.s)));
      const fr = [], FR = LITE ? 6 : 8; palm.forEach(t => { for (let f = 0; f < FR; f++) { const m = new THREE.Matrix4().compose(new THREE.Vector3(t.x / K, 3.35 * t.s, t.y / K), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, f / FR * Math.PI * 2 + t.x, (f % 3) * .16 - .05, 'YXZ')), new THREE.Vector3(t.s * 1.2, t.s, t.s * 1.2)); fr.push(m); } });
      addInst(frondG, '#3a8f3c', fr).material.side = THREE.DoubleSide;
    }
    // street props around the plaza and roads
    const props = { bench: [], firehydrant: [], dumpster: [], bush: [], box_A: [] };
    for (let a = 0; a < 6; a++) { const ang = a / 6 * Math.PI * 2 + .3, r = i.plaza.r / K + 1.3; props.bench.push(M4(i.plaza.x / K + Math.cos(ang) * r, 0, i.plaza.y / K + Math.sin(ang) * r, -ang + Math.PI / 2, 3)); }
    i.blds.forEach((b, k) => { props.bush.push(M4((b.x - 105) / K, 0, (b.y + b.h / 2 + 8) / K, 0, 3.5), M4((b.x + 108) / K, 0, (b.y + b.h / 2 + 8) / K, 0, 3.2)); if (k % 3 === 0) props.firehydrant.push(M4((b.x + 72) / K, 0, (b.y + b.h / 2 + 22) / K, 0, 3)); if (k % 5 === 2) props.dumpster.push(M4((b.x + 120) / K, 0, (b.y - b.h / 2) / K, Math.PI / 2, 3)); });
    for (const n in props) instances(world, n, props[n]);

    const vMat = own(kitMaterial({ roughness: .5 })), kitVehicle = kind => { const m = new THREE.Mesh(vehicleGeo(kind), vMat); m.castShadow = m.receiveShadow = true; return m; };
    // traffic
    for (const v of i.veh) {
      const [mn, sc2] = CAR_FOR[v.kind] || CAR_FOR.bolt, o = v.kind === 'okada' ? makeOkada(vehs.length) : v.kind === 'danfo' || v.kind === 'keke' ? kitVehicle(v.kind) : place(mn, 0, 0, 0, sc2 * .98);
      world.add(o); vehs.push({ o, v });
    }
    // people
    player = makePerson({ skin: '#a9713d', shirt: '#008751', pants: '#1e293b', hair: '#0b0b0b', look: 1 }); player.isPlayer = true; world.add(player.root);
    chars = i.npcs.map((n, k) => { const p = makePerson({ skin: n.skin, shirt: n.shirtCol, pants: ['#1f2937', '#374151', '#3f3f46', '#1e3a5f'][k % 4], hair: ['#0b0b0b', '#1c1410', '#2a1a10'][k % 3], look: i.north && k % 3 === 0 ? 4 : k }); p.n = n; world.add(p.root); return p; });
    makeWeather(i);
    // Let the renderer skip everything outside the camera view (most of the town at any moment).
    world.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) o.frustumCulled = true; });
  }


  /* ---------- weather and mood from today's city event ---------- */
  function makeWeather(i) {
    const ev = i.event, kind = ev === 'rain' ? 'rain' : ev === 'harmattan' ? 'dust' : (ev === 'detty' || ev === 'owambe') ? 'party' : '';
    weather = { ev, kind, mesh: null };
    if (kind === 'party') {   // bunting strung around the plaza
      const cols = ['#dc2626', '#f5b80e', '#15803d', '#1d4ed8', '#db2777'], g = own(new THREE.ConeGeometry(.2, .42, 3)); g.rotateX(Math.PI); g.scale(1, 1, .15); const ms = [], R = i.plaza.r / K + 2.2, px = i.plaza.x / K, pz = i.plaza.y / K, N = 8, pts = [];
      for (let a = 0; a < N; a++) for (let t = 0; t < 12; t++) { const A = a / N * Math.PI * 2, C2 = (a + 1) / N * Math.PI * 2, f = t / 12, x = px + (Math.cos(A) * (1 - f) + Math.cos(C2) * f) * R, z = pz + (Math.sin(A) * (1 - f) + Math.sin(C2) * f) * R, y = 4.6 - 1.4 * f * (1 - f) * 2; ms.push(M4(x, y - .22, z, -(A + C2) / 2 + Math.PI / 2)); pts.push(new THREE.Vector3(x, y, z)); }
      pts.push(pts[0].clone()); const im = new THREE.InstancedMesh(g, own(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8 })), ms.length); ms.forEach((m, k) => { im.setMatrixAt(k, m); im.setColorAt(k, new THREE.Color(cols[k % 5])); }); im.frustumCulled = false; world.add(im);
      world.add(new THREE.Line(own(new THREE.BufferGeometry().setFromPoints(pts)), own(new THREE.LineBasicMaterial({ color: '#f8fafc' }))));
      const pm = own(new THREE.CylinderGeometry(.06, .06, 4.6, 6)), pi = new THREE.InstancedMesh(pm, own(new THREE.MeshStandardMaterial({ color: '#f8fafc' })), N); for (let a = 0; a < N; a++) pi.setMatrixAt(a, M4(px + Math.cos(a / N * Math.PI * 2) * R, 2.3, pz + Math.sin(a / N * Math.PI * 2) * R)); pi.frustumCulled = false; world.add(pi);
    }
    if (!kind) return;
    const n = Math.round({ rain: 1700, dust: 260, party: 220 }[kind] * (LITE ? .5 : 1)), pos = [], col = [], end = [], cs = kind === 'party' ? ['#f43f5e', '#fde047', '#4ade80', '#38bdf8'] : [kind === 'rain' ? '#cfe3f5' : '#e8d2a6'];
    for (let k = 0; k < n; k++) { const x = Math.random() * 36 - 18, y = Math.random() * 14, z = Math.random() * 36 - 18, c = new THREE.Color(cs[k % cs.length]); for (const e of kind === 'rain' ? [0, 1] : [0]) { pos.push(x, y, z); end.push(e); col.push(c.r, c.g, c.b); } }
    const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('end', new THREE.Float32BufferAttribute(end, 1));
    const m = own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, sp: { value: { rain: 19, dust: .5, party: 1.5 }[kind] }, dr: { value: { rain: .08, dust: 2.2, party: .6 }[kind] }, op: { value: { rain: .8, dust: .55, party: .95 }[kind] } },
      vertexShader: 'uniform float t; uniform float sp; uniform float dr; attribute float end; attribute vec3 color; varying vec3 vC; void main(){ vC = color; vec3 p = position; p.y = mod(p.y - t * sp, 14.0) + end * 0.8; p.x = mod(p.x + 18.0 + t * dr + sin(t + position.z) * dr * 0.3, 36.0) - 18.0; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp(46.0 / -mv.z, 1.5, 7.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float op; varying vec3 vC; void main(){ gl_FragColor = vec4(vC, op); }' }));
    weather.mesh = kind === 'rain' ? new THREE.LineSegments(g, m) : new THREE.Points(g, m); weather.mesh.frustumCulled = false; world.add(weather.mesh);
  }
  // clouds sit low around the horizon and drift slowly with the player
  const clouds = (() => { const g = new THREE.SphereGeometry(1, 10, 7), m = new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .9, fog: false, depthWrite: false }), ms = []; let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let c = 0; c < 15; c++) { const a = c / 15 * Math.PI * 2 + r() * .3, R = 135 + r() * 30, y = 26 + r() * 34, w = 6 + r() * 6; for (let k = 0; k < 6; k++) { const o = (k - 2.5) * w * .42; ms.push(M4(Math.cos(a) * R - Math.sin(a) * o, y + r() * 1.6, Math.sin(a) * R + Math.cos(a) * o, -a, w * .4, w * (.2 + r() * .16), w * (.5 + r() * .25))); } }
    const im = new THREE.InstancedMesh(g, m, ms.length); ms.forEach((q, k) => im.setMatrixAt(k, q)); im.frustumCulled = false; im.renderOrder = -9; scene.add(im); return im; })();

  function buildRoom(i) {
    info = i;
    clearWorld();
    world = new THREE.Group(); scene.add(world); chars = []; vehs = []; decals = []; player = null;
    const [wallC, floorC] = ROOM_COL[i.room.theme] || ROOM_COL.shop, std = (c, r = .8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const box = (w, h, d, x, z, col, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(col)); m.position.set(x, (o.y ?? h / 2), z); m.castShadow = true; m.receiveShadow = true; world.add(m); return m; };
    // floor with tiles
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = floorC; g.fillRect(0, 0, 128, 128); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(RW / 2, RD / 2);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), new THREE.MeshStandardMaterial({ map: tex, roughness: .7 })); floor.rotation.x = -Math.PI / 2; floor.position.set(RW / 2, 0, RD / 2); floor.receiveShadow = true; world.add(floor);
    const out = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), std('#1a1410', 1)); out.rotation.x = -Math.PI / 2; out.position.set(RW / 2, -.05, RD / 2); world.add(out);
    // walls: back and sides (the front is open toward the camera)
    box(RW + .6, 4.4, .4, RW / 2, -.2, wallC); box(.4, 4.4, RD + .4, -.2, RD / 2, wallC); box(.4, 4.4, RD + .4, RW + .2, RD / 2, wallC);
    box(RW, .35, .1, RW / 2, .05, '#4b3a2a', { y: .17 });
    // windows on the back wall
    for (const x of [2.6, 11.4]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.5), new THREE.MeshBasicMaterial({ color: '#bfe3ff' })); w.position.set(x, 2.6, .02); world.add(w); box(2.5, .12, .12, x, .03, '#f8fafc', { y: 3.4 }); box(2.5, .12, .12, x, .03, '#f8fafc', { y: 1.8 }); }
    // door mat + frame at the front edge
    box(2.8, .06, 1.2, 7, RD - .7, '#7f1d1d', { y: .04 });
    // lamps
    for (const x of [3.5, 10.5]) { const l = new THREE.Mesh(new THREE.SphereGeometry(.28, 12, 10), new THREE.MeshBasicMaterial({ color: '#fff1c2' })); l.position.set(x, 4.0, 3.5); world.add(l); }
    const mk = {
      box: (w, h, d, x, z, col, o) => box(w, h, d, x, z, col, o),
      cyl: (r, h, x, z, col, o = {}) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .9, h, 16), std(col, .5)); m.position.set(x, o.y ?? h / 2, z); m.castShadow = true; world.add(m); },
      books: (cx, y0, w, h) => {
        const cols = ['#b91c1c', '#1d4ed8', '#15803d', '#a16207', '#7c3aed', '#0f766e', '#be185d', '#334155'], g2 = new THREE.BoxGeometry(.14, .5, .5); const mats = [], rows = 4, per = Math.floor(w / .17);
        const im = new THREE.InstancedMesh(g2, new THREE.MeshStandardMaterial({ roughness: .8 }), rows * per); let n = 0, r = 1;
        for (let a = 0; a < rows; a++) for (let b = 0; b < per; b++) { const m = M4(cx - w / 2 + .1 + b * .17, y0 + .35 + a * (h / rows) * .78 - .1, 1.15, 0, 1, .7 + ((b * 7 + a * 3) % 5) * .1, 1); im.setMatrixAt(n, m); im.setColorAt(n, new THREE.Color(cols[(a * 5 + b * 3) % cols.length])); n++; }
        im.castShadow = false; world.add(im);
      },
      menu: (x, z, w, h) => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const q = c.getContext('2d'); q.fillStyle = '#1f2a1d'; q.fillRect(0, 0, 512, 256); q.strokeStyle = '#8a5a2b'; q.lineWidth = 12; q.strokeRect(0, 0, 512, 256); q.fillStyle = '#fef3c7'; q.font = 'bold 42px sans-serif'; q.textAlign = 'center'; q.fillText('MAMA PUT', 256, 64); q.font = '28px sans-serif'; q.textAlign = 'left'; ['Jollof rice', 'Pounded yam + egusi', 'Fried plantain', 'Zobo / Chapman'].forEach((t, k) => q.fillText(t, 70, 112 + k * 38)); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })); m.position.set(x, 2.9, .03); world.add(m); },
      board: (x, z, w, h) => { const c = document.createElement('canvas'); c.width = 512; c.height = 160; const q = c.getContext('2d'); q.fillStyle = '#25422d'; q.fillRect(0, 0, 512, 160); q.strokeStyle = '#6b4423'; q.lineWidth = 10; q.strokeRect(0, 0, 512, 160); q.fillStyle = 'rgba(255,255,255,.85)'; q.font = '30px sans-serif'; q.fillText('Today: Study skills 101', 40, 60); q.fillText('E = mc²    f(x) = 2x + 1', 40, 110); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w * .8, h * .8), new THREE.MeshBasicMaterial({ map: t })); m.position.set(x, 2.6, .03); world.add(m); },
    };
    layout(i.room.theme, mk);
    player = makePerson({ skin: '#a9713d', shirt: '#008751', pants: '#1e293b', hair: '#0b0b0b', look: 1 }); player.isPlayer = true; world.add(player.root);
    chars = i.npcs.map(n => { const p = makePerson({ skin: n.skin, shirt: n.shirtCol, pants: '#1f2937', hair: '#0b0b0b' }); p.n = n; p.still = true; world.add(p.root); return p; });
  }

  /* ---------- per frame ---------- */
  function setSize(w, h) { if (w === W3 && h === H3) return; W3 = w; H3 = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function lerpAngle(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; }
  function drivePerson(p, x, z, dt, jog) {
    if (p.x === null) { p.x = x; p.z = z; }
    const dx = x - p.x, dz = z - p.z, v = Math.hypot(dx, dz) / Math.max(dt, 1e-3); p.x = x; p.z = z;
    p.root.position.set(x, 0, z);
    if (v > .4) { p.ry = lerpAngle(p.ry, Math.atan2(dx, dz), Math.min(1, dt * 12)); p.root.rotation.y = p.ry; }
    if (v < .4) p.play('Idle_Loop', 1); else if (v < 4.2) p.play('Walk_Loop', Math.max(.6, v / 1.1)); else p.play('Jog_Fwd_Loop', Math.min(2.2, v / 3.2));
    p.mixer.update(dt);
  }
  // Speed guard: drop quality once, then ask the game to go back to the flat town if it is still slow.
  let lastT = 0, acc = 0, nf = 0, level = 0; const api = { slow: false, lite: LITE };
  function perf() {
    const now = performance.now(), d = now - lastT; lastT = now; if (d > 250 || d <= 0) return;
    acc += d; if (++nf < 90) return; const avg = acc / nf; acc = 0; nf = 0;
    if (avg <= 48 || api.noGuard) return;
    if (level === 0) { level = 1; renderer.setPixelRatio(1); setSizeForce(); renderer.shadowMap.enabled = false; sun.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } else api.slow = true;
  }
  function setSizeForce() { const w = W3, h = H3; W3 = 0; setSize(w, h); }
  function frame(s) {
    perf(); setSize(s.w, s.h);
    const aspect = s.w / s.h, px = s.P.x / K, pz = s.P.y / K, street = !s.room && api.view !== 'top';
    let tx = s.cam.x / K, tz = s.cam.y / K;
    if (s.room) {
      // inside a room: fixed high camera and warm interior light
      const hv = aspect < 1 ? 12 / aspect : 11, el = 56 * Math.PI / 180, D = hv / (2 * Math.tan(20 * Math.PI / 180)), hw = hv * aspect / 2;
      tx = hw * 2 >= RW ? RW / 2 : Math.max(hw, Math.min(RW - hw, tx)); tz = Math.max(2.4, Math.min(RD - 1.8, tz));
      if (camera.fov !== 40) { camera.fov = 40; camera.updateProjectionMatrix(); }
      camera.position.set(tx, Math.sin(el) * D, tz + Math.cos(el) * D); camera.lookAt(tx, .5, tz); camera.updateMatrixWorld();
      const d = s.dark * 2;
      sun.position.set(tx - 18, 34, tz + 14); sun.target.position.set(tx, 0, tz); sun.target.updateMatrixWorld();
      sun.intensity = 1.1 * (1 - .85 * d); sun.color.set(d > .1 ? '#8fa6ff' : '#fff1d0'); hemi.color.set('#cfe9ff'); hemi.groundColor.set('#5a7a44'); hemi.intensity = 1.4 - .55 * d;
      const bg = new THREE.Color('#1a1410').lerp(new THREE.Color('#0b1230'), Math.min(1, d)); scene.background.copy(bg); scene.fog.color.copy(bg);
      skyMesh.visible = clouds.visible = false; glow.position.set(RW / 2, 4, RD / 2); glow.intensity = 55; renderer.toneMappingExposure = 1.05;
      lampLights.forEach(l => { l.intensity = 0; });
    } else {
    skyMesh.visible = clouds.visible = true; nearU.value = street ? (aspect < 1 ? 8.2 : 6.2) : 0;
    api.yaw += (api.yawTarget - api.yaw) * Math.min(1, s.dt * 7);
    if (street) {
      // over-the-shoulder: behind and a little above the player, slightly to the right so he sits left of centre
      const y = api.yaw, bx = Math.sin(y), bz = Math.cos(y), rx = Math.cos(y), rz = -Math.sin(y), D = aspect < 1 ? 8.2 : 6.4, Hh = aspect < 1 ? 4.4 : 3.3, side = aspect < 1 ? .5 : .9;
      const fov = aspect < 1 ? 64 : 50; if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
      camera.position.set(tx + bx * D + rx * side, Hh, tz + bz * D + rz * side); camera.lookAt(tx + rx * side - bx * 1.2, 1.35, tz + rz * side - bz * 1.2);
    } else {
      const hv = aspect < 1 ? 11 / aspect : 13, el = 56 * Math.PI / 180, D = hv / (2 * Math.tan(20 * Math.PI / 180));
      if (camera.fov !== 40) { camera.fov = 40; camera.updateProjectionMatrix(); }
      camera.position.set(tx, Math.sin(el) * D, tz + Math.cos(el) * D); camera.lookAt(tx, .5, tz);
    }
    camera.updateMatrixWorld();
    // sky, sun and light colour from the hour of the day
    const L = atHour(s.hour != null ? s.hour : 12), n = L.n;
    scene.background.copy(L.hor); scene.fog.color.copy(L.hor); skyU.top.value.copy(L.top); skyU.hor.value.copy(L.hor); skyU.sunCol.value.copy(L.sun);
    sun.color.copy(L.sun); sun.intensity = L.sI; hemi.color.copy(L.hs); hemi.groundColor.copy(L.hg); hemi.intensity = L.hI;
    const el2 = Math.max(12, L.el) * Math.PI / 180, ce = Math.cos(el2), se = Math.sin(el2);
    sun.position.set(tx - .79 * ce * 46, se * 46, tz + .61 * ce * 46); sun.target.position.set(tx, 0, tz); sun.target.updateMatrixWorld();
    skyU.sunDir.value.set(-.79 * Math.cos(L.el * Math.PI / 180), Math.sin(L.el * Math.PI / 180), .61 * Math.cos(L.el * Math.PI / 180)); skyMesh.position.copy(camera.position);
    renderer.toneMappingExposure = 1.05 + n * .1;
    glow.position.set(px, 4, pz + 1); glow.intensity = n * 22;
    clouds.position.set(camera.position.x, 0, camera.position.z); clouds.rotation.y += s.dt * .0012; clouds.material.color.set('#ffffff').lerp(L.hor, .25 + n * .6); clouds.material.opacity = .85 - n * .55;
    // today's event changes the air: rain greys the sky, harmattan closes the view with dust
    let near3 = LITE ? 40 : 55, far3 = LITE ? 100 : 140;
    if (weather && weather.kind === 'rain') { const g = C('#8795a3').lerp(C('#10162c'), n); for (const c of [skyU.top.value, skyU.hor.value, scene.background, scene.fog.color]) c.lerp(g, .88); sun.intensity *= .45; clouds.material.color.lerp(g, .7); near3 *= .45; far3 *= .7; }
    if (weather && weather.kind === 'dust') { const g = C('#e3cda4').lerp(C('#2a2433'), n); for (const [c, a] of [[skyU.top.value, .5], [skyU.hor.value, .85], [scene.background, .85], [scene.fog.color, .85]]) c.lerp(g, a); sun.intensity *= .8; clouds.material.opacity *= .3; near3 *= .28; far3 *= .72; }
    scene.fog.near = near3; scene.fog.far = far3;
    if (weather && weather.mesh) { weather.mesh.position.set(tx, 0, tz); weather.mesh.material.uniforms.t.value = s.T; }
    // lit windows and lamps (when NEPA takes light the whole street goes dark)
    const lit = Math.min(1, n * 1.8) * (weather && weather.ev === 'nepa' ? .1 : 1);
    if (winMesh) { winMesh.visible = lit > .05; winMesh.material.opacity = lit; }
    halos.forEach(h => { h.visible = lit > .05; h.material.opacity = lit; });
    if (lit > .05 && lamps.length) {
      const order = lamps.map((p, k) => [(p.x - px) ** 2 + (p.z - pz) ** 2, k]).sort((a, b) => a[0] - b[0]);
      lampLights.forEach((l, k) => { const p = lamps[order[k] ? order[k][1] : 0]; if (p) l.position.copy(p); l.intensity = lit * 20; });
    } else lampLights.forEach(l => { l.intensity = 0; });
    // buildings between the camera and the player fade out so he is never hidden
    for (const f of bldFx) {
      const tgt = street && segHitsBox(camera.position.x, camera.position.z, camera.position.y, px, pz, 1.4, f.box) ? .22 : 1;
      f.op += (tgt - f.op) * Math.min(1, s.dt * 9);
      const tr = f.op < .985; for (const m of f.mats) { if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = f.op; m.depthWrite = f.op > .6; }
    }
    }
    for (const dc of decals) { dc.material.color.set('#f5a524'); dc.material.opacity = .3; }
    if (s.nearB >= 0 && decals[s.nearB]) { const a = decals[s.nearB]; a.material.color.set('#bef264'); a.material.opacity = .55 + .25 * Math.sin(s.T * 6); }
    drivePerson(player, px, pz, s.dt, s.shift);
    // people far from the player are hidden and not animated (cheaper on phones)
    const far2 = (LITE ? 55 : 110) ** 2;
    for (const p of chars) { const nx = p.n.x / K, nz = p.n.y / K, show = (nx - px) ** 2 + (nz - pz) ** 2 < far2; p.root.visible = show; if (!show) continue; drivePerson(p, nx, nz, s.dt); if (p.still) { p.ry = 0; p.root.rotation.y = 0; } }
    for (const { o, v } of vehs) {
      const x = (v.axis === 'x' ? v.pos : v.lane) / K, z = (v.axis === 'x' ? v.lane : v.pos) / K, f = v.speed >= 0 ? 1 : -1;
      o.position.set(x, 0, z); o.rotation.y = v.axis === 'x' ? (f > 0 ? Math.PI / 2 : -Math.PI / 2) : (f > 0 ? 0 : Math.PI);
    }
    renderer.render(scene, camera);
  }
  const _v = new THREE.Vector3(), _w = new THREE.Vector3();
  // world px (x,y) and height in units -> CSS pixels inside the stage; behind = the point is behind the camera
  function project(x, y, h = 0) { _v.set(x / K, h, y / K); _w.copy(_v).applyMatrix4(camera.matrixWorldInverse); const behind = _w.z > 0; _v.project(camera); return { x: (_v.x + 1) / 2 * W3, y: (1 - _v.y) / 2 * H3, z: _v.z, behind }; }

  return Object.assign(api, { scene, canvas, build, frame, project, roomSpec, renderer, view: 'street', yaw: 0, yawTarget: 0, dispose() { renderer.dispose(); } });
}
