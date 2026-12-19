/* Naija Life: 3D boxing ring (Three.js). Original low-poly models built from primitives; no outside assets. */
import * as THREE from './vendor/three.module.min.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .6, metalness: 0, ...o });

function floorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#1e3a8a'; x.fillRect(0, 0, 512, 512);
  x.strokeStyle = '#f8fafc'; x.lineWidth = 14; x.strokeRect(24, 24, 464, 464);
  x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '900 72px Rajdhani,Arial Black,sans-serif'; x.textAlign = 'center'; x.fillText('NAIJA', 256, 235); x.fillText('LIFE', 256, 310);
  x.fillStyle = '#008751'; x.fillRect(150, 332, 70, 12); x.fillStyle = '#fff'; x.fillRect(220, 332, 72, 12); x.fillStyle = '#008751'; x.fillRect(292, 332, 70, 12);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function stripeTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d');
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#111' : '#fff'; x.fillRect(0, i * 8, 64, 8); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeBoxer({ skin, trunks, glove, bulk = 1, beard = false, belt = false, hair = false }) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const skinM = mat(skin, { roughness: .5 }), trunkM = mat(trunks), gloveM = mat(glove, { roughness: .35 });
  const add = (g, m, x, y, z, p = body) => { const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.castShadow = true; p.add(me); return me; };
  // legs and boots
  for (const z of [-.2, .2]) { add(new THREE.CylinderGeometry(.13 * bulk, .11 * bulk, .85, 12), skinM, 0, .45, z * bulk, root); add(new THREE.BoxGeometry(.34, .14, .2), mat('#f8fafc'), .06, .07, z * bulk, root); }
  // trunks, torso, shoulders
  add(new THREE.CylinderGeometry(.36 * bulk, .4 * bulk, .38, 16), trunkM, 0, 1.0, 0);
  add(new THREE.CylinderGeometry(.4 * bulk, .4 * bulk, .06, 16), mat('#f8fafc'), 0, 1.2, 0);
  add(new THREE.CylinderGeometry(.5 * bulk, .34 * bulk, .78, 16), skinM, 0, 1.58, 0);
  for (const z of [-.5, .5]) add(new THREE.SphereGeometry(.2 * bulk, 14, 12), skinM, 0, 1.88, z * bulk);
  if (belt) { add(new THREE.CylinderGeometry(.42 * bulk, .42 * bulk, .12, 16), mat('#facc15', { metalness: .8, roughness: .25 }), 0, 1.22, 0); add(new THREE.BoxGeometry(.06, .2, .2), mat('#fff7ae', { metalness: .9, roughness: .2 }), .42 * bulk, 1.22, 0); }
  // head
  const head = new THREE.Group(); head.position.set(.02, 2.12, 0); body.add(head);
  add(new THREE.SphereGeometry(.24, 20, 16), skinM, 0, 0, 0, head);
  add(new THREE.CylinderGeometry(.1, .12, .12, 10), skinM, -.02, -.22, 0, head);
  if (beard) { const b = add(new THREE.SphereGeometry(.245, 18, 12, 0, Math.PI * 2, Math.PI * .5, Math.PI * .5), mat('#17120e', { roughness: .9 }), 0, -.02, 0, head); b.scale.set(1.02, .9, 1.02); }
  if (hair) add(new THREE.SphereGeometry(.25, 16, 10, 0, Math.PI * 2, 0, Math.PI * .5), mat('#17120e', { roughness: .9 }), 0, .03, 0, head);
  for (const z of [-.1, .1]) add(new THREE.SphereGeometry(.03, 8, 8), mat('#111'), .22, .04, z, head);
  // arms: pivot at shoulder, forearm stretches on punch
  const arms = [];
  for (const z of [-.5, .5]) {
    const piv = new THREE.Group(); piv.position.set(0, 1.88, z * bulk); body.add(piv);
    const arm = add(new THREE.CylinderGeometry(.09 * bulk, .08 * bulk, 1, 10), skinM, 0, 0, 0, piv); arm.rotation.z = Math.PI / 2;
    const gl = add(new THREE.SphereGeometry(.2 * bulk, 16, 14), gloveM, 0, 0, 0, piv);
    arms.push({ piv, arm, gl, z });
  }
  const setArm = (a, len, up, side) => { a.arm.scale.y = len; a.arm.position.x = len / 2; a.gl.position.x = len; a.piv.rotation.z = up; a.piv.rotation.y = side; };
  const api = {
    root, body, head, arms, setArm,
    pose(t, punch, hurt, win) {
      const bob = Math.sin(t * 5) * .035; body.position.y = bob; head.rotation.z = Math.sin(t * 2.3) * .05;
      const guardUp = .5 + Math.sin(t * 5) * .04;
      setArm(arms[0], lerp(.55, 1.45, punch), lerp(guardUp, .05, punch), lerp(.35, .05, punch));   // lead arm punches
      setArm(arms[1], .55, guardUp + .1, -.3 - punch * .2);
      if (win) { setArm(arms[1], .6, 2.6 + Math.sin(t * 9) * .15, -.2); }
      body.rotation.y = punch * -.35; body.rotation.z = -hurt * .35;
      root.position.y = 0; head.rotation.x = hurt * -.3;
    },
  };
  return api;
}

function makeRef() {
  const g = new THREE.Group();
  const m = (geo, mt, x, y, z) => { const me = new THREE.Mesh(geo, mt); me.position.set(x, y, z); me.castShadow = true; g.add(me); return me; };
  m(new THREE.CylinderGeometry(.14, .12, .85, 10), mat('#111827'), 0, .43, -.1); m(new THREE.CylinderGeometry(.14, .12, .85, 10), mat('#111827'), 0, .43, .1);
  const st = stripeTexture(); st.wrapS = st.wrapT = THREE.RepeatWrapping; st.repeat.set(1, 1.5);
  m(new THREE.CylinderGeometry(.3, .26, .8, 14), new THREE.MeshStandardMaterial({ map: st, roughness: .7 }), 0, 1.25, 0);
  const skin = mat('#a9713d'); m(new THREE.SphereGeometry(.2, 16, 14), skin, 0, 1.85, 0);
  const hair = m(new THREE.SphereGeometry(.205, 14, 10, 0, Math.PI * 2, 0, Math.PI * .5), mat('#17120e'), 0, 1.87, 0);
  m(new THREE.BoxGeometry(.1, .05, .16), mat('#111'), .18, 1.62, 0);   // bow tie
  const armL = new THREE.Group(); armL.position.set(0, 1.55, -.34); g.add(armL); const aL = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .6, 8), skin); aL.position.y = -.3; armL.add(aL);
  const armR = new THREE.Group(); armR.position.set(0, 1.55, .34); g.add(armR); const aR = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .6, 8), skin); aR.position.y = -.3; armR.add(aR);
  return { g, armL, armR };
}

export function createRing() {
  const canvas = document.createElement('canvas'); canvas.style.cssText = 'width:100%;height:100%;display:block;touch-action:manipulation';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'default' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#070b16'); scene.fog = new THREE.Fog('#070b16', 12, 30);
  const cam = new THREE.PerspectiveCamera(42, 480 / 260, .1, 60); const camBase = new THREE.Vector3(0, 2.5, 6.4);

  scene.add(new THREE.HemisphereLight('#9db4ff', '#1b1630', .75));
  const key = new THREE.SpotLight('#fff3d6', 260, 30, .6, .5, 1.4); key.position.set(0, 10, 3); key.target.position.set(0, 0, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0004; scene.add(key, key.target);
  const rim = new THREE.PointLight('#60a5fa', 40, 18); rim.position.set(-6, 4, -4); scene.add(rim);
  const rim2 = new THREE.PointLight('#f97316', 36, 18); rim2.position.set(6, 4, -4); scene.add(rim2);

  // ring
  const apron = new THREE.Mesh(new THREE.BoxGeometry(9.2, .5, 9.2), mat('#7f1d1d')); apron.position.y = -.25; apron.receiveShadow = true; scene.add(apron);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(8.6, .1, 8.6), [mat('#1e3a8a'), mat('#1e3a8a'), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: .8 }), mat('#1e3a8a'), mat('#1e3a8a'), mat('#1e3a8a')]); floor.position.y = .02; floor.receiveShadow = true; scene.add(floor);
  const ropeCols = ['#ef4444', '#f8fafc', '#3b82f6'];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, 2.1, 12), mat('#334155', { metalness: .5 })); post.position.set(sx * 4.2, 1.05, sz * 4.2); post.castShadow = true; scene.add(post);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, .35, 12), mat('#dc2626')); pad.position.set(sx * 4.2, 1.7, sz * 4.2); scene.add(pad);
  }
  const rope = (x1, z1, x2, z2, y, col) => { const len = Math.hypot(x2 - x1, z2 - z1), m = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, len, 8), mat(col, { roughness: .4 })); m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2); m.rotation.z = Math.PI / 2; m.rotation.y = -Math.atan2(z2 - z1, x2 - x1); m.rotation.order = 'YZX'; scene.add(m); return m; };
  [.75, 1.2, 1.65].forEach((y, i) => { rope(-4.2, -4.2, 4.2, -4.2, y, ropeCols[i]); rope(4.2, -4.2, 4.2, 4.2, y, ropeCols[i]); rope(4.2, 4.2, -4.2, 4.2, y, ropeCols[i]); rope(-4.2, 4.2, -4.2, -4.2, y, ropeCols[i]); });

  // crowd on three tiers behind and either side
  const crowd = [], cols = ['#ef4444', '#22c55e', '#3b82f6', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6'], skins = ['#8d5524', '#a9713d', '#6b3f1d', '#c68642'];
  const seatMat = mat('#0f172a'); for (let r = 0; r < 3; r++) { const st = new THREE.Mesh(new THREE.BoxGeometry(24, .5, 2), seatMat); st.position.set(0, .2 + r * .7, -6.4 - r * 1.8); st.receiveShadow = true; scene.add(st); }
  for (let r = 0; r < 3; r++) for (let i = 0; i < 13; i++) {
    const g = new THREE.Group(), s = r * 13 + i, bm = mat(cols[s % cols.length]), sk = mat(skins[s % skins.length]);
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(.28, .45, 4, 8), bm); b.position.y = .7; b.castShadow = true; g.add(b);
    const h = new THREE.Mesh(new THREE.SphereGeometry(.22, 12, 10), sk); h.position.y = 1.4; g.add(h);
    const hr = new THREE.Mesh(new THREE.SphereGeometry(.225, 10, 8, 0, Math.PI * 2, 0, Math.PI * .5), mat('#17120e')); hr.position.y = 1.43; g.add(hr);
    const aL = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .6, 6), sk), aR = aL.clone(); aL.position.set(-.34, .95, 0); aR.position.set(.34, .95, 0); g.add(aL, aR);
    g.position.set(-11 + i * 1.85 + (r % 2) * .9, .45 + r * .7, -6.4 - r * 1.8); g.userData = { s, aL, aR }; scene.add(g); crowd.push(g);
  }
  // ring-side banner
  const bc = document.createElement('canvas'); bc.width = 512; bc.height = 96; const bx = bc.getContext('2d'); bx.fillStyle = '#008751'; bx.fillRect(0, 0, 512, 96); bx.fillStyle = '#fff'; bx.fillRect(0, 76, 512, 20); bx.font = '900 46px Rajdhani,Arial Black,sans-serif'; bx.textAlign = 'center'; bx.fillText('NAIJA LIFE BOXING', 256, 62); const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace;
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.9), new THREE.MeshBasicMaterial({ map: bt })); banner.position.set(0, 4.7, -11.6); scene.add(banner);

  const you = makeBoxer({ skin: '#a9713d', trunks: '#008751', glove: '#16a34a', hair: true }); you.root.position.set(-1.7, 0, 0); scene.add(you.root);
  let opp = null, oppKey = '';
  const ref = makeRef(); ref.g.position.set(0, 0, -2.3); ref.g.scale.setScalar(.95); scene.add(ref.g);
  const youMark = { x: -1.7 }, oppMark = { x: 1.7 };
  let shake = 0, lastKind = '', lastT = 99;

  function setOpp(o) {
    if (oppKey === o.name) return; oppKey = o.name; if (opp) scene.remove(opp.root);
    opp = makeBoxer({ skin: o.skin, trunks: o.trunks, glove: '#dc2626', bulk: o.bulk, beard: !!o.beard, belt: !!o.belt }); opp.root.position.set(1.7, 0, 0); opp.root.rotation.y = Math.PI; scene.add(opp.root);
  }
  function resize() {
    const p = canvas.parentElement; if (!p) return; const w = Math.max(200, p.clientWidth), h = Math.round(w * 260 / 480);
    if (canvas.dataset.w !== w + 'x' + h) { renderer.setSize(w, h, false); canvas.dataset.w = w + 'x' + h; cam.aspect = w / h; cam.updateProjectionMatrix(); }
  }
  let ct = 0;
  function frame(dt, t, fx, sp, o) {
    resize(); setOpp(o); ct += dt;
    const kind = fx.kind, k = kind && fx.t < 1.2 ? fx.t : 99;
    if (kind !== lastKind || (kind && fx.t < lastT)) { if (kind === 'hit') shake = .35; lastKind = kind; }
    lastT = fx.t;
    const swing = k < .4 ? Math.sin(clamp(k / .4, 0, 1) * Math.PI) : 0;
    const hit = kind === 'hit' ? swing : 0, ctr = kind === 'miss' ? Math.sin(clamp((k - .3) / .4, 0, 1) * Math.PI) : 0;
    const win = sp.round >= 3 && sp.hits >= 2;
    you.pose(t, kind ? swing : 0, ctr, false);
    opp.pose(t + 1.3, ctr, hit, false);
    you.root.position.x = youMark.x - ctr * .6 + swing * .5;
    opp.root.position.x = oppMark.x + hit * .9 - ctr * .5 + (kind === 'miss' ? 0 : 0);
    opp.body.traverse(m => { if (m.isMesh && m.material.emissive) m.material.emissive.setRGB(hit * .6, hit * .05, hit * .05); });
    // referee
    ref.g.rotation.y = Math.sin(t * .8) * .25; ref.g.position.x = Math.sin(t * .5) * .4;
    ref.armL.rotation.z = win ? 2.8 : .1; ref.armR.rotation.z = -.1 + Math.sin(t * 2) * .05;
    if (win) ref.armL.rotation.z = 2.8 + Math.sin(t * 8) * .15;
    // crowd
    const cheer = (kind === 'hit' && fx.t < 1.6) || win;
    for (const g of crowd) { const u = g.userData, ph = t * (cheer ? 10 : 2.2) + u.s; g.position.y = (g.userData.base ??= g.position.y) + (cheer ? Math.abs(Math.sin(ph)) * .3 : Math.sin(ph) * .03); u.aL.rotation.z = cheer ? 2.7 + Math.sin(ph) * .3 : .1; u.aR.rotation.z = cheer ? -2.7 - Math.sin(ph) * .3 : -.1; u.aL.position.y = cheer ? 1.4 : .95; u.aR.position.y = cheer ? 1.4 : .95; }
    // camera: gentle sway + hit shake
    shake = Math.max(0, shake - dt * 1.2);
    cam.position.set(camBase.x + Math.sin(ct * .4) * .5 + (Math.random() - .5) * shake * .5, camBase.y + (Math.random() - .5) * shake * .4, camBase.z + (sp.run ? -.4 : 0));
    cam.lookAt(0, 1.35, 0);
    renderer.render(scene, cam);
  }
  return { canvas, frame, resize, renderer, dispose() { renderer.dispose(); } };
}
