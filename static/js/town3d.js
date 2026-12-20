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
    const aspect = s.w / s.h, hv = aspect < 1 ? 11 / aspect : 13, el = 56 * Math.PI / 180, D = hv / (2 * Math.tan(20 * Math.PI / 180));
    const tx = s.cam.x / K, tz = s.cam.y / K;
    camera.position.set(tx, Math.sin(el) * D, tz + Math.cos(el) * D); camera.lookAt(tx, .5, tz);
    camera.updateMatrixWorld();
    // light follows the view; night darkens it
    const d = s.dark * 2;                                   // 0 day .. 1 night
    sun.position.set(tx - 18, 34, tz + 14); sun.target.position.set(tx, 0, tz); sun.target.updateMatrixWorld();
    sun.intensity = 2.4 * (1 - .85 * d); sun.color.set(d > .1 ? '#8fa6ff' : '#fff1d0');
    hemi.intensity = 1.0 - .55 * d;
    const bg = new THREE.Color('#9bd3f5').lerp(new THREE.Color('#0b1230'), Math.min(1, d)); scene.background.copy(bg); scene.fog.color.copy(bg);
    const px = s.P.x / K, pz = s.P.y / K; glow.position.set(px, 4, pz + 1); glow.intensity = d * 60;
    for (const dc of decals) { dc.material.color.set('#f5a524'); dc.material.opacity = .3; }
    if (s.nearB >= 0 && decals[s.nearB]) { const a = decals[s.nearB]; a.material.color.set('#bef264'); a.material.opacity = .55 + .25 * Math.sin(s.T * 6); }
    drivePerson(player, px, pz, s.dt, s.shift);
    for (const p of chars) drivePerson(p, p.n.x / K, p.n.y / K, s.dt);
    for (const { o, v } of vehs) {
      const x = (v.axis === 'x' ? v.pos : v.lane) / K, z = (v.axis === 'x' ? v.lane : v.pos) / K, f = v.speed >= 0 ? 1 : -1;
      o.position.set(x, 0, z); o.rotation.y = v.axis === 'x' ? (f > 0 ? Math.PI / 2 : -Math.PI / 2) : (f > 0 ? 0 : Math.PI);
    }
    renderer.render(scene, camera);
  }
  const _v = new THREE.Vector3();
  // world px (x,y) and height in units -> CSS pixels inside the stage
  function project(x, y, h = 0) { _v.set(x / K, h, y / K).project(camera); return { x: (_v.x + 1) / 2 * W3, y: (1 - _v.y) / 2 * H3, z: _v.z }; }

  return Object.assign(api, { canvas, build, frame, project, renderer, dispose() { renderer.dispose(); } });
}
