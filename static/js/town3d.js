// 3D renderer for the Naija Life town. The 2D game keeps all the rules and positions;
// this module only draws them. World pixels are turned into 3D units with K.
// Models: KayKit City Builder Bits (CC0, Kay Lousberg) and Quaternius Universal Animation Library (CC0).
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { clone as cloneSkinned } from './vendor/SkeletonUtils.js';

export const K = 30;                   // game pixels per 3D unit
const ROAD_TILE = 3;                   // a road tile is 3 units wide
const BLD_MODELS = { lecture: 'building_H', library: 'building_D', food: 'building_B', linkup: 'building_E', rest: 'building_C', hustle: 'building_A', travel: 'building_G', contracts: 'building_F' };
const BLD_ORDER = ['building_A', 'building_B', 'building_C', 'building_D', 'building_E', 'building_F', 'building_G', 'building_H'];
const CAR_FOR = { danfo: ['car_taxi', 4.4, '#facc15'], keke: ['car_hatchback', 3.0, '#16a34a'], bolt: ['car_sedan', 3.8, null] };

const M4 = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));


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

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement; canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';

  const scene = new THREE.Scene();
  const sky = new THREE.Color('#9bd3f5'); scene.background = sky.clone(); scene.fog = new THREE.Fog(sky.clone(), 70, 150);
  const hemi = new THREE.HemisphereLight('#cfe9ff', '#5a7a44', 1.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1d0', 2.4); sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536); const sc = sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 120; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const glow = new THREE.PointLight('#ffb347', 0, 18, 1.4); scene.add(glow);
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 260);

  let world = null, chars = [], vehs = [], decals = [], player = null, W3 = 0, H3 = 0, info = null;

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
  const place = (name, x, z, ry = 0, s = 1) => { const o = M[name].clone(true); o.position.set(x, 0, z); o.rotation.y = ry; o.scale.setScalar(s); o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };

  /* ---------- people ---------- */
  function makePerson({ skin, shirt, pants, hair, scale = .83 }) {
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
    if (world) { scene.remove(world); world.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
    world = new THREE.Group(); scene.add(world); chars = []; vehs = []; decals = []; player = null;
    const Wu = i.W / K, Hu = i.H / K;

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(Wu + 160, Hu + 160), new THREE.MeshStandardMaterial({ color: i.ground[0], roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(Wu / 2, -.02, Hu / 2); ground.receiveShadow = true; world.add(ground);
    // lighter grass mottling
    const patch = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 160; n++) patch.push(M4(rnd() * Wu, 0, rnd() * Hu, rnd() * 6, 2 + rnd() * 5, 1, 1.4 + rnd() * 3));
    { const g = new THREE.CircleGeometry(1, 10); g.rotateX(-Math.PI / 2); const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: i.ground[1], roughness: 1 }), patch.length); patch.forEach((m, k) => im.setMatrixAt(k, m)); im.position.y = 0.0; im.receiveShadow = true; world.add(im); }

    // roads
    const RY = i.roadY.map(v => v / K), RX = i.roadX.map(v => v / K), straight = [], junc = [], lights = [], cross = [];
    const runs = (len, cuts) => { const segs = []; let a = 0; for (const c of cuts) { segs.push([a, c - ROAD_TILE / 2]); a = c + ROAD_TILE / 2; } segs.push([a, len]); return segs; };
    for (const ry of RY) for (const [a, b] of runs(Wu, RX)) { const L = b - a, n = Math.max(1, Math.ceil(L / ROAD_TILE)); for (let k = 0; k < n; k++) straight.push(M4(a + (k + .5) * L / n, 0, ry, Math.PI / 2, 1.5, 1.5, L / n / 2)); }
    for (const rx of RX) for (const [a, b] of runs(Hu, RY)) { const L = b - a, n = Math.max(1, Math.ceil(L / ROAD_TILE)); for (let k = 0; k < n; k++) straight.push(M4(rx, 0, a + (k + .5) * L / n, 0, 1.5, 1.5, L / n / 2)); }
    for (const ry of RY) for (const rx of RX) junc.push(M4(rx, 0, ry, 0, ROAD_TILE / 2, 1.5, ROAD_TILE / 2));
    instances(world, 'road_straight', straight, false, true);
    instances(world, 'road_junction', junc, false, true);
    // street lights along the roads
    for (const ry of RY) for (let x = 6; x < Wu - 3; x += 14) { if (RX.some(rx => Math.abs(rx - x) < 4)) continue; lights.push(M4(x, 0, ry - 1.85, Math.PI, 3.2)); lights.push(M4(x + 7, 0, ry + 1.85, 0, 3.2)); }
    instances(world, 'streetlight', lights);

    // plaza + monument
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(i.plaza.r / K, i.plaza.r / K + .15, .16, 40), new THREE.MeshStandardMaterial({ color: '#d9cfae', roughness: .9 }));
    plaza.position.set(i.plaza.x / K, .07, i.plaza.y / K); plaza.receiveShadow = true; world.add(plaza);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, .5, 24), new THREE.MeshStandardMaterial({ color: '#8b7a56', roughness: .8 }));
    plinth.position.set(i.plaza.x / K, .4, i.plaza.y / K); plinth.castShadow = plinth.receiveShadow = true; world.add(plinth);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(.4, .6, 3.4, 20), new THREE.MeshStandardMaterial({ color: '#f3ecd9', roughness: .5 }));
    col.position.set(i.plaza.x / K, 2.4, i.plaza.y / K); col.castShadow = true; world.add(col);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.55, 20, 14), new THREE.MeshStandardMaterial({ color: '#008751', roughness: .4 })); cap.position.set(i.plaza.x / K, 4.4, i.plaza.y / K); cap.castShadow = true; world.add(cap);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 4, 8), new THREE.MeshStandardMaterial({ color: '#d1d5db' })); pole.position.set(i.plaza.x / K + 2.6, 2.1, i.plaza.y / K - 1.2); world.add(pole);
    const flagM = (c, dy) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(.55, .5), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); f.position.set(i.plaza.x / K + 2.9, 3.7 + dy, i.plaza.y / K - 1.2); return f; };
    world.add(flagM('#008751', 0), flagM('#ffffff', 0), flagM('#008751', 0)); world.children.slice(-3).forEach((f, k) => { f.position.x += (k - 1) * .55; });

    // buildings
    const byModel = {}, decalGeo = new THREE.PlaneGeometry(3.6, 1.8); decalGeo.rotateX(-Math.PI / 2);
    i.blds.forEach((b, k) => {
      const name = BLD_MODELS[b.kind] || BLD_ORDER[k % BLD_ORDER.length];
      (byModel[name] = byModel[name] || []).push(M4(b.x / K, 0, b.y / K, 0, 3.4, 3.0, 2.5));
      const sign = new THREE.Mesh(new THREE.BoxGeometry(3.0, .55, .18), new THREE.MeshStandardMaterial({ color: b.col, roughness: .5 }));
      sign.position.set(b.x / K, 2.7, (b.y + b.h / 2) / K + .12); sign.castShadow = true; world.add(sign);
      const d = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ color: '#f5a524', transparent: true, opacity: .3, depthWrite: false }));
      d.position.set(b.x / K, .2, (b.y + b.h / 2 + 29) / K); world.add(d); decals.push(d);
    });
    for (const n in byModel) instances(world, n, byModel[n]);


    // scenery outside the old town: border buildings, market, motor park, pond, stadium
    {
      const sc = i.scen || [], byM = {}, stallsM = [], stallCols = [], canopyM = [];
      const cols = ['#dc2626', '#16a34a', '#2563eb', '#f59e0b', '#9333ea', '#0d9488'];
      for (const q of sc) {
        if (q.k === 'bld') (byM[BLD_ORDER[q.m % 8]] = byM[BLD_ORDER[q.m % 8]] || []).push(M4(q.x / K, 0, q.y / K, q.rot, 3.0, 2.7, 2.7));
        else if (q.k === 'stall') { stallsM.push(M4(q.x / K, .5, q.y / K + .5)); canopyM.push(M4(q.x / K, 2.3, q.y / K, 0, 1, 1, 1)); stallCols.push(new THREE.Color(cols[q.c % 6])); }
        else if (q.k === 'bus') { const o = place('car_stationwagon', q.x / K, q.y / K, Math.PI / 2, 5.0); world.add(o); }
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
      for (const n in byM) instances(world, n, byM[n]);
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
    const crownG = new THREE.IcosahedronGeometry(1, 1); crownG.translate(0, 2.3, 0); crownG.scale(1.25, 1, 1.25);
    const palmG = new THREE.CylinderGeometry(.1, .16, 3.4, 6); palmG.translate(0, 1.7, 0);
    const frondG = new THREE.ConeGeometry(.35, 2.0, 4); frondG.rotateZ(Math.PI / 2); frondG.translate(1.0, 0, 0); frondG.scale(1, .12, 1);
    const addInst = (geo, color, mats, rough = .9) => { const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: rough }), mats.length); mats.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; world.add(im); return im; };
    if (round.length) { addInst(trunkG, '#6b4a2b', round.map(t => M4(t.x / K, 0, t.y / K, 0, t.s))); addInst(crownG, '#3f8f3a', round.map(t => M4(t.x / K, 0, t.y / K, t.x, t.s))); }
    if (palm.length) {
      addInst(palmG, '#8a6a43', palm.map(t => M4(t.x / K, 0, t.y / K, 0, t.s)));
      const fr = []; palm.forEach(t => { for (let f = 0; f < 7; f++) { const m = new THREE.Matrix4().compose(new THREE.Vector3(t.x / K, 3.35 * t.s, t.y / K), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, f / 7 * Math.PI * 2 + t.x, -.35)), new THREE.Vector3(t.s * 1.2, t.s, t.s * 1.2)); fr.push(m); } });
      addInst(frondG, '#2f8a3a', fr);
    }
    // street props around the plaza and roads
    const props = { bench: [], firehydrant: [], dumpster: [], bush: [], box_A: [] };
    for (let a = 0; a < 6; a++) { const ang = a / 6 * Math.PI * 2 + .3, r = i.plaza.r / K + 1.3; props.bench.push(M4(i.plaza.x / K + Math.cos(ang) * r, 0, i.plaza.y / K + Math.sin(ang) * r, -ang + Math.PI / 2, 3)); }
    i.blds.forEach((b, k) => { props.bush.push(M4((b.x - 105) / K, 0, (b.y + b.h / 2 + 8) / K, 0, 3.5), M4((b.x + 108) / K, 0, (b.y + b.h / 2 + 8) / K, 0, 3.2)); if (k % 3 === 0) props.firehydrant.push(M4((b.x + 72) / K, 0, (b.y + b.h / 2 + 22) / K, 0, 3)); if (k % 5 === 2) props.dumpster.push(M4((b.x + 120) / K, 0, (b.y - b.h / 2) / K, Math.PI / 2, 3)); });
    for (const n in props) instances(world, n, props[n]);

    // traffic
    for (const v of i.veh) {
      const [mn, sc2] = CAR_FOR[v.kind] || CAR_FOR.bolt, o = place(mn, 0, 0, 0, sc2 * .98);
      world.add(o); vehs.push({ o, v });
    }
    // people
    player = makePerson({ skin: '#a9713d', shirt: '#008751', pants: '#1e293b', hair: '#0b0b0b' }); player.isPlayer = true; world.add(player.root);
    chars = i.npcs.map((n, k) => { const p = makePerson({ skin: n.skin, shirt: n.shirtCol, pants: ['#1f2937', '#374151', '#3f3f46', '#1e3a5f'][k % 4], hair: ['#0b0b0b', '#1c1410', '#2a1a10'][k % 3] }); p.n = n; world.add(p.root); return p; });
  }


  function buildRoom(i) {
    info = i;
    if (world) { scene.remove(world); world.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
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
    player = makePerson({ skin: '#a9713d', shirt: '#008751', pants: '#1e293b', hair: '#0b0b0b' }); player.isPlayer = true; world.add(player.root);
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
  let lastT = 0, acc = 0, nf = 0, level = 0; const api = { slow: false };
  function perf() {
    const now = performance.now(), d = now - lastT; lastT = now; if (d > 250 || d <= 0) return;
    acc += d; if (++nf < 90) return; const avg = acc / nf; acc = 0; nf = 0;
    if (avg <= 48 || api.noGuard) return;
    if (level === 0) { level = 1; renderer.setPixelRatio(1); setSizeForce(); renderer.shadowMap.enabled = false; sun.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } else api.slow = true;
  }
  function setSizeForce() { const w = W3, h = H3; W3 = 0; setSize(w, h); }
  function frame(s) {
    perf(); setSize(s.w, s.h);
    const aspect = s.w / s.h, hv = s.room ? (aspect < 1 ? 12 / aspect : 11) : (aspect < 1 ? 11 / aspect : 13), el = 56 * Math.PI / 180, D = hv / (2 * Math.tan(20 * Math.PI / 180));
    let tx = s.cam.x / K, tz = s.cam.y / K;
    if (s.room) { const hw = hv * aspect / 2; tx = hw * 2 >= RW ? RW / 2 : Math.max(hw, Math.min(RW - hw, tx)); tz = Math.max(2.4, Math.min(RD - 1.8, tz)); }
    camera.position.set(tx, Math.sin(el) * D, tz + Math.cos(el) * D); camera.lookAt(tx, .5, tz);
    camera.updateMatrixWorld();
    // light follows the view; night darkens it
    const d = s.dark * 2;                                   // 0 day .. 1 night
    sun.position.set(tx - 18, 34, tz + 14); sun.target.position.set(tx, 0, tz); sun.target.updateMatrixWorld();
    sun.intensity = (s.room ? 1.1 : 2.4) * (1 - .85 * d); sun.color.set(d > .1 ? '#8fa6ff' : '#fff1d0');
    hemi.intensity = (s.room ? 1.4 : 1.0) - .55 * d;
    const bg = new THREE.Color(s.room ? '#1a1410' : '#9bd3f5').lerp(new THREE.Color('#0b1230'), Math.min(1, d)); scene.background.copy(bg); scene.fog.color.copy(bg);
    const px = s.P.x / K, pz = s.P.y / K; glow.position.set(s.room ? RW / 2 : px, 4, s.room ? RD / 2 : pz + 1); glow.intensity = s.room ? 55 : d * 60;
    for (const dc of decals) { dc.material.color.set('#f5a524'); dc.material.opacity = .3; }
    if (s.nearB >= 0 && decals[s.nearB]) { const a = decals[s.nearB]; a.material.color.set('#bef264'); a.material.opacity = .55 + .25 * Math.sin(s.T * 6); }
    drivePerson(player, px, pz, s.dt, s.shift);
    for (const p of chars) { drivePerson(p, p.n.x / K, p.n.y / K, s.dt); if (p.still) { p.ry = 0; p.root.rotation.y = 0; } }
    for (const { o, v } of vehs) {
      const x = (v.axis === 'x' ? v.pos : v.lane) / K, z = (v.axis === 'x' ? v.lane : v.pos) / K, f = v.speed >= 0 ? 1 : -1;
      o.position.set(x, 0, z); o.rotation.y = v.axis === 'x' ? (f > 0 ? Math.PI / 2 : -Math.PI / 2) : (f > 0 ? 0 : Math.PI);
    }
    renderer.render(scene, camera);
  }
  const _v = new THREE.Vector3();
  // world px (x,y) and height in units -> CSS pixels inside the stage
  function project(x, y, h = 0) { _v.set(x / K, h, y / K).project(camera); return { x: (_v.x + 1) / 2 * W3, y: (1 - _v.y) / 2 * H3, z: _v.z }; }

  return Object.assign(api, { canvas, build, frame, project, roomSpec, renderer, dispose() { renderer.dispose(); } });
}
