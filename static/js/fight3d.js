/* Naija Life: real-time 3D boxing bout. Moves: Quaternius Universal Animation Library (CC0). Bodies: Microsoft Rocketbox (MIT). */
import * as snd from './streets/sound.js';
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { clone as cloneSkinned } from './vendor/SkeletonUtils.js';
import { createRing } from './ring3d.js?v=5';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const MOVES = {
  jab: { clip: 'Punch_Jab', hit: .16, dur: .5, dmg: [5, 7, 9], cost: 8, reach: 2.05 },
  cross: { clip: 'Punch_Cross', hit: .28, dur: .75, dmg: [9, 12, 15], cost: 16, reach: 2.15 },
  power: { clip: 'Punch_Cross', hit: .34, dur: .95, dmg: [20, 24, 28], cost: 0, reach: 2.3 },
};
const ROUND_TIME = 40, REACH_MIN = 1.15;

export async function createFight(modelUrl) {
  const ring = createRing(); ring.hideProcedural();
  const { scene, cam, renderer } = ring;
  /* the crowd: pictures of real 3D people, two poses each */
  const fans = []; new THREE.TextureLoader().load(modelUrl.replace(/boxer\.glb.*/, 'crowd.webp?v=1'), t => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const M = ['#7f86a8', '#565c7c', '#3c4160'].map(c => new THREE.MeshBasicMaterial({ map: t, color: c, alphaTest: .35, side: THREE.DoubleSide })), G2 = {};
    const geo = (i, row) => G2[i + '_' + row] || (G2[i + '_' + row] = (() => { const g = new THREE.PlaneGeometry(1.35, 2.7), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, (i + u.getX(k)) / 8, (1 - row + u.getY(k)) / 2); return g; })());
    ring.crowd.forEach(g => { g.visible = false; }); for (let r = 0; r < 4; r++) for (let k = 0; k < 15; k++) { const i = (k * 3 + r * 5) % 8, m = new THREE.Mesh(geo(i, 0), M[Math.min(2, r)]); m.position.set(-9.8 + k * 1.4 + (r % 2) * .7, .95 + r * .85, -4.9 - r * 1.35); scene.add(m); fans.push({ m, a: geo(i, 0), b: geo(i, 1), y: m.position.y, s: k * 1.7 + r }); }
  });
  const fanTick = (t, cheer) => { for (const f of fans) { const p = t * (cheer ? 7 : 1.3) + f.s; f.m.geometry = Math.sin(p * (cheer ? .5 : .35)) > (cheer ? 0 : .8) ? f.b : f.a; f.m.position.y = f.y + (cheer ? Math.abs(Math.sin(p)) * .16 : Math.sin(p) * .015); } };
  const gltf = await new GLTFLoader().loadAsync(modelUrl);
  const clips = Object.fromEntries(gltf.animations.map(a => [a.name, a]));

  /* Real bodies (Microsoft Rocketbox, MIT) copy the moves of the animated figure, bone by bone. */
  const look = await new GLTFLoader().loadAsync(modelUrl.replace(/boxer\.glb.*/, 'fighters.glb?v=1')), GI = '_glove';
  const MAP = [['pelvis', 'Pelvis'], ['spine_01', 'Spine'], ['spine_02', 'Spine1'], ['spine_03', 'Spine2'], ['neck_01', 'Neck'], ['Head', 'Head']];
  for (const [a, b] of [['l', 'L'], ['r', 'R']]) MAP.push(['clavicle_' + a, b + '_Clavicle'], ['upperarm_' + a, b + '_UpperArm', 'lowerarm_' + a, b + '_Forearm'], ['lowerarm_' + a, b + '_Forearm', 'hand_' + a, b + '_Hand'], ['hand_' + a, b + '_Hand'], ['thigh_' + a, b + '_Thigh', 'calf_' + a, b + '_Calf'], ['calf_' + a, b + '_Calf', 'foot_' + a, b + '_Foot'], ['foot_' + a, b + '_Foot'], ['ball_' + a, b + '_Toe0']);
  const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), pos = o => o.getWorldPosition(V()), rot = o => o.getWorldQuaternion(Q());
  function makeGlove(col) {   // points along +x, thumb up
    const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: col, roughness: .28, metalness: .05, emissive: '#000' }), w = new THREE.MeshStandardMaterial({ color: '#f4f4ef', roughness: .6 }), add = (geo, mt, x, y, z, sx, sy, sz) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; g.add(o); return o; };
    const ball = new THREE.SphereGeometry(1, 20, 14); add(ball, m, .115, 0, 0, .105, .082, .078); add(ball, m, .06, -.005, 0, .1, .07, .068); add(ball, m, .085, .062, .025, .058, .03, .032); const c = add(new THREE.CylinderGeometry(.052, .058, .1, 18), m, -.045, 0, 0, 1, 1, 1); c.rotation.z = Math.PI / 2; const b = add(new THREE.CylinderGeometry(.0595, .0605, .045, 18), w, -.06, 0, 0, 1, 1, 1); b.rotation.z = Math.PI / 2; return { g, m };
  }
  function makeFighter({ head, tone, trunks, glove, band = '#f4f4ef', boots = '#f4f4ef', scale = 1.13 }) {
    const root = new THREE.Group(), model = cloneSkinned(look.scene), src = cloneSkinned(gltf.scene), stage3 = new THREE.Group(); stage3.add(src); root.add(model); model.scale.setScalar(scale);
    const flat = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r, side: THREE.DoubleSide });
    const mats = { shorts: flat(trunks, .55), band: flat(band, .5), boots: flat(boots, .5) };
    model.traverse(o => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; const n = o.name; if (/^head_/.test(n)) { o.visible = n === 'head_' + head; o.material = new THREE.MeshStandardMaterial({ map: o.material.map, roughness: .5 }); } else if (mats[n]) o.material = mats[n]; else o.material = new THREE.MeshStandardMaterial({ map: o.material.map, color: tone, roughness: .4 }); });
    model.updateMatrixWorld(true); stage3.updateMatrixWorld(true); const mi = model.matrixWorld.clone().invert();
    const T3 = n => model.getObjectByName('Bip01_' + n), S3 = n => src.getObjectByName(n), links = [];
    for (const [s, t, sc, tc] of MAP) { const a = S3(s), b = T3(t); if (!a || !b) continue; let w = rot(b); if (sc) { const ds = pos(S3(sc)).sub(pos(a)).normalize(), dt = pos(T3(tc)).sub(pos(b)).normalize(); w = Q().setFromUnitVectors(dt, ds).multiply(w); } links.push({ a, b, k: rot(a).invert().multiply(w) }); }
    const hipS = S3('pelvis'), hipS0 = pos(hipS), hipT = model.getObjectByName('Bip01'), hipT0 = hipT.position.clone(), ratio = pos(T3('Pelvis')).y / scale / hipS0.y, gm = [];
    for (const s of ['L', 'R']) { const h = T3(s + '_Hand'), d = pos(h).sub(pos(T3(s + '_Forearm'))).normalize(), { g, m } = makeGlove(glove); h.scale.setScalar(.45); h.updateMatrixWorld(true); g.position.copy(pos(h)).addScaledVector(d, .035); g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d); g.scale.setScalar(scale * 1.12); g.updateMatrix(); g.applyMatrix4(h.matrixWorld.clone().invert()); h.add(g); gm.push(m); }
    const mixer = new THREE.AnimationMixer(src), acts = {}; for (const k in clips) acts[k] = mixer.clipAction(clips[k]);
    let cur = null; const q = Q(), r = Q(), p = V(), d = V(), X = V();
    const aim = (b, dir, w) => { b.updateWorldMatrix(true, false); b.getWorldQuaternion(q); X.set(1, 0, 0).applyQuaternion(q); const t = Q().setFromUnitVectors(X, dir).multiply(q); b.quaternion.slerp(b.parent.getWorldQuaternion(q).invert().multiply(t), w); b.updateMatrixWorld(false); };
    const f = {
      root, model, mixer, bones: { ul: S3('upperarm_l'), ur: S3('upperarm_r'), ll: S3('lowerarm_l'), lr: S3('lowerarm_r'), spine: S3('spine_02') },
      pose() { stage3.updateMatrixWorld(true); root.updateMatrixWorld(true); root.getWorldQuaternion(r); p.copy(hipS.getWorldPosition(p)).sub(hipS0).multiplyScalar(ratio); hipT.position.set(hipT0.x + p.x, hipT0.y + p.y, hipT0.z + p.z); hipT.updateMatrixWorld(true); for (const l of links) { l.a.getWorldQuaternion(q).multiply(l.k).premultiply(r); l.b.parent.updateWorldMatrix(true, false); const w = l.b.parent.getWorldQuaternion(Q()).invert(); l.b.quaternion.copy(w.multiply(q)); l.b.updateMatrixWorld(false); } },
      guard(face, w, tight) { if (w < .01) return; for (const [s, k, lead] of [[1, 'L', 1], [-1, 'R', 0]]) { const z = -s * face, up = d.set(face * (tight ? .5 : lead ? .62 : .34), -.8, z * (tight ? .1 : .3)).normalize(); aim(T3(k + '_UpperArm'), up, w); d.set(face * (tight ? .3 : lead ? .72 : .5), tight ? .95 : .78, -z * (tight ? .2 : .26)).normalize(); aim(T3(k + '_Forearm'), d, w); aim(T3(k + '_Hand'), d, w); } },
      play(name, { once = false, speed = 1, fade = .1 } = {}) { const a = acts[name]; if (!a) return; if (cur === a && !once) return; a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.timeScale = speed; a.enabled = true; if (cur && cur !== a) a.crossFadeFrom(cur, fade, false); a.play(); cur = a; },
      get clipName() { return cur ? cur.getClip().name : ''; },
      glow(v) { gm.forEach(m => m.emissive.setRGB(v, v * .35, 0)); },
    };
    return f;
  }

  const fighters = { you: null, opp: null };
  const stage = document.createElement('div');
  stage.style.cssText = 'position:relative;width:100%;aspect-ratio:5/4;background:#070b16;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none';
  ring.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
  stage.appendChild(ring.canvas);
  const hud = document.createElement('div'); hud.style.cssText = 'position:absolute;inset:0;pointer-events:none;font-family:Rajdhani,system-ui,sans-serif;color:#fff'; stage.appendChild(hud);

  const btn = (label, cls, extra = '') => `<button class="fb ${cls}" style="pointer-events:auto;position:absolute;${extra}width:50px;height:50px;border-radius:50%;border:2px solid rgba(255,255,255,.75);background:rgba(15,23,42,.62);color:#fff;font:800 11px Rajdhani,system-ui,sans-serif;line-height:1.05;display:flex;align-items:center;justify-content:center;padding:0;-webkit-tap-highlight-color:transparent;touch-action:none">${label}</button>`;
  hud.innerHTML = `
    <div style="position:absolute;top:6px;left:6px;right:6px;display:flex;align-items:center;gap:6px">
      <div id="fh-yp" style="width:30px;height:30px;border-radius:50%;border:2px solid #fff;background:#166534;display:flex;align-items:center;justify-content:center;font-size:16px;flex:none">🥊</div>
      <div style="flex:1;min-width:0"><div id="fh-yn" style="font-weight:800;font-size:11px;text-shadow:0 1px 2px #000;letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">YOU</div><div style="height:11px;border:1.5px solid #fff;border-radius:6px;background:rgba(0,0,0,.55);overflow:hidden"><i id="fh-yb" style="display:block;height:100%;width:100%;background:linear-gradient(#86efac,#16a34a)"></i></div><div style="height:4px;margin-top:2px;background:rgba(0,0,0,.5);border-radius:3px;overflow:hidden"><i id="fh-ys" style="display:block;height:100%;width:100%;background:#facc15"></i></div></div>
      <div style="text-align:center;flex:none;width:44px"><div id="fh-t" style="font:900 17px Rajdhani,system-ui,sans-serif;text-shadow:0 1px 3px #000">40</div><div id="fh-r" style="font-size:10px;opacity:.9;white-space:nowrap">ROUND 1/3</div></div>
      <div style="flex:1;min-width:0;text-align:right"><div id="fh-on" style="font-weight:800;font-size:11px;text-shadow:0 1px 2px #000;letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">OPP</div><div style="height:11px;border:1.5px solid #fff;border-radius:6px;background:rgba(0,0,0,.55);overflow:hidden;direction:rtl"><i id="fh-ob" style="display:block;height:100%;width:100%;background:linear-gradient(#fca5a5,#dc2626)"></i></div></div>
      <div id="fh-op" style="width:30px;height:30px;border-radius:50%;border:2px solid #fff;background:#7f1d1d;display:flex;align-items:center;justify-content:center;font-size:16px;flex:none">😠</div>
      <button class="fb pause" style="pointer-events:auto;width:28px;height:28px;border-radius:50%;border:2px solid #fff;background:rgba(15,23,42,.72);color:#fff;font-size:10px;flex:none;padding:0">❚❚</button>
    </div>
    <div id="fh-msg" style="position:absolute;left:0;right:0;top:34%;text-align:center;font:900 34px Rajdhani,system-ui,sans-serif;letter-spacing:.06em;text-shadow:0 2px 6px #000;opacity:0;transition:opacity .25s"></div>
    ${btn('BLOCK', 'block', 'left:8px;bottom:62px;')}${btn('◀', 'back', 'left:8px;bottom:8px;')}${btn('▶', 'fwd', 'left:66px;bottom:8px;')}
    ${btn('JAB', 'jab', 'right:66px;bottom:8px;')}${btn('CROSS', 'cross', 'right:8px;bottom:8px;width:54px;height:54px;')}${btn('POWER', 'power', 'right:30px;bottom:70px;width:58px;height:58px;')}
    <div id="fh-combo" style="position:absolute;left:10px;top:58px;font:900 26px Rajdhani,system-ui,sans-serif;color:#ffd000;text-shadow:0 2px 5px #000;opacity:0;transition:opacity .2s"></div>
    <div id="fh-red" style="position:absolute;inset:0;opacity:0;background:radial-gradient(transparent 45%,rgba(200,20,10,.7));transition:opacity .22s"></div>`;
  const $h = id => hud.querySelector('#' + id), qs = c => hud.querySelector('.' + c);

  let st = null, raf = 0, last = 0, T = 0, shake = 0, cheer = 0, resizeObs = null;
  const held = { block: false, back: false, fwd: false };
  function bind(el, key) { const on = e => { e.preventDefault(); held[key] = true; }, off = () => { held[key] = false; }; el.addEventListener('pointerdown', on); ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, off)); }
  bind(qs('block'), 'block'); bind(qs('back'), 'back'); bind(qs('fwd'), 'fwd');
  qs('jab').addEventListener('pointerdown', e => { e.preventDefault(); attack(st && st.you, st && st.opp, 'jab'); });
  qs('cross').addEventListener('pointerdown', e => { e.preventDefault(); attack(st && st.you, st && st.opp, 'cross'); });
  qs('power').addEventListener('pointerdown', e => { e.preventDefault(); attack(st && st.you, st && st.opp, 'power'); });
  qs('pause').addEventListener('click', () => { if (st && st.phase === 'fight') { st.paused = !st.paused; say(st.paused ? 'PAUSED' : '', st.paused); } });
  window.addEventListener('keydown', e => { if (!st) return; if (e.code === 'KeyJ') attack(st.you, st.opp, 'jab'); if (e.code === 'KeyK') attack(st.you, st.opp, 'cross'); if (e.code === 'KeyL') attack(st.you, st.opp, 'power'); if (e.code === 'KeyS' || e.code === 'ShiftLeft') held.block = true; if (e.code === 'KeyA') held.back = true; if (e.code === 'KeyD') held.fwd = true; });
  window.addEventListener('keyup', e => { if (e.code === 'KeyS' || e.code === 'ShiftLeft') held.block = false; if (e.code === 'KeyA') held.back = false; if (e.code === 'KeyD') held.fwd = false; });

  function say(text, keep) { const m = $h('fh-msg'); m.textContent = text; m.style.opacity = text ? 1 : 0; if (text && !keep) setTimeout(() => { if (m.textContent === text) m.style.opacity = 0; }, 1400); }
  function fighterState(f, hp, x, face) { return { f, hp, x, face, act: '', actT: 0, hitDone: false, stam: 100, hurtT: 0, block: false, down: false, kb: 0, meter: 0 }; }

  function attack(a, d, kind) {
    if (!st || st.phase !== 'fight' || st.paused || !a || a.down || a.actT > 0 || a.hurtT > .15) return;
    const m = MOVES[kind]; if (a.stam < m.cost) return; if (kind === 'power') { if (a.meter < 100) return; a.meter = 0; }
    a.stam -= m.cost; a.act = kind; a.actT = m.dur; a.hitDone = false; a.block = false;
    a.f.play(m.clip, { once: true, speed: kind === 'power' ? .92 : 1.15, fade: .06 }); st.cheerHold = 0; snd.step(false);
  }
  function resolveHit(a, d, kind, lvl, isPlayer) {
    const m = MOVES[kind], dist = Math.abs(d.x - a.x);
    if (dist > m.reach || d.down) { if (isPlayer) st.combo = 0; return; }
    const counter = isPlayer && d.act && !d.hitDone, dmg = (isPlayer ? m.dmg[1] : m.dmg[lvl]) * (counter ? 1.5 : 1);
    if (d.block && !d.act) { d.hp = Math.max(0, d.hp - dmg * .12); d.kb = .12 * a.face; d.stam = Math.max(0, d.stam - 10); say('BLOCKED', false); snd.step(true); a.meter = Math.min(100, a.meter + 4); if (d === st.you) d.meter = Math.min(100, d.meter + 9); return; }
    d.hp = Math.max(0, d.hp - dmg); d.hurtT = .38; d.act = ''; d.actT = 0; d.kb = (kind === 'power' ? .95 : .45) * a.face; shake = kind === 'power' ? .8 : .35; snd.crash(kind === 'power' ? 1 : kind === 'cross' ? .55 : .3); burst(d.x - a.face * .12, 1.78, kind === 'power' ? 26 : 12); if (kind === 'power') slow = .55;
    if (isPlayer) { a.meter = Math.min(100, a.meter + (kind === 'jab' ? 11 : kind === 'cross' ? 17 : 0)); st.combo++; st.comboT = 1.7; const c = $h('fh-combo'); c.textContent = counter ? 'COUNTER!' : st.combo > 1 ? st.combo + ' HITS' : ''; c.style.opacity = c.textContent ? 1 : 0; } else { st.combo = 0; const r = $h('fh-red'); r.style.opacity = .9; setTimeout(() => (r.style.opacity = 0), 130); try { navigator.vibrate && navigator.vibrate(30); } catch (e) { /* not allowed */ } }
    d.f.play(Math.random() < .35 ? 'Hit_Head' : 'Hit_Chest', { once: true, speed: 1.3, fade: .04 });
    if (isPlayer) st.cheerHold = 1.6;
  }

  function aiThink(o, y, dt) {
    const lvl = st.lvl, dist = Math.abs(o.x - y.x);
    o.think -= dt; if (o.think > 0 || o.actT > 0 || o.hurtT > 0 || o.down) return;
    o.think = [.85, .6, .42][lvl] * (.7 + Math.random() * .6);
    o.block = false;
    if (dist > 2.1) { o.move = -1; return; }
    o.move = 0;
    const r = Math.random();
    if (y.actT > 0 && r < .22 + lvl * .12) { o.block = true; o.think = .55; return; }
    if (dist < MOVES.jab.reach && r < .75) attack2(o, y, r < .45 ? 'jab' : 'cross');
    else if (r > .9) o.move = 1;
  }
  function attack2(o, y, kind) {
    const m = MOVES[kind]; o.act = kind; o.actT = m.dur * 1.2; o.hitDone = false; o.f.play(m.clip, { once: true, speed: .85 + st.lvl * .1, fade: .06 }); o.wind = m.hit * 1.2;
  }

  function endRound(winner) {
    st.phase = 'between'; st.t = 0;
    const you = st.you, opp = st.opp, ko = you.hp <= 0 || opp.hp <= 0;
    const youWin = winner === 'you'; if (youWin) st.wins++;
    st.round++;
    snd[youWin ? 'win' : 'lose'](); if (ko) slow = 1.1; if (ko) { const loser = youWin ? opp : you; loser.down = true; loser.f.play('Death01', { once: true, speed: 1, fade: .05 }); }
    if (youWin) you.f.play('Dance_Loop'); else opp.f.play('Dance_Loop');
    st.cheerHold = 2.4; say(ko ? (youWin ? 'K.O.!' : 'YOU WENT DOWN') : (youWin ? 'ROUND WON' : 'ROUND LOST'), true);
    st.after = ko ? 3 : 2.4;
  }
  function newRound() {
    const o = st.opp, y = st.you;
    Object.assign(y, { hp: 100, x: -1.15, act: '', actT: 0, hurtT: 0, down: false, stam: 100, block: false, kb: 0 });
    Object.assign(o, { hp: 100, x: 1.15, act: '', actT: 0, hurtT: 0, down: false, stam: 100, block: false, kb: 0, think: .9, move: 0 });
    y.f.play('Idle_Loop', { fade: .2 }); o.f.play('Idle_Loop', { fade: .2 });
    st.phase = 'fight'; st.t = ROUND_TIME; st.cheerHold = 0; st.combo = 0; say('ROUND ' + (st.round + 1), false); bell();
  }
  function finish() {
    st.phase = 'done'; const cb = st.onEnd; if (cb) cb(st.wins);
  }

  function update(dt) {
    T += dt; if (!st) return;
    const y = st.you, o = st.opp;
    if (st.paused) return;
    if (st.phase === 'fight') {
      st.t -= dt; if (st.t <= 0) { endRound(y.hp > o.hp ? 'you' : 'opp'); return; }
      // player input
      y.block = held.block && !y.act && y.hurtT <= 0 && y.stam > 0;
      if (y.block) y.stam = Math.max(0, y.stam - 9 * dt); else y.stam = Math.min(100, y.stam + (y.act ? 2 : 16) * dt);
      if (!y.act && y.hurtT <= 0) { const mv = (held.fwd ? 1 : 0) - (held.back ? 1 : 0); y.x = clamp(y.x + mv * 2.3 * dt, -3.2, o.x - REACH_MIN); }
      // opponent
      o.stam = Math.min(100, o.stam + 12 * dt); aiThink(o, y, dt);
      if (!o.act && o.hurtT <= 0 && !o.down) { const mv = o.move || 0; const nx = o.x + mv * 1.9 * dt; o.x = clamp(nx, y.x + REACH_MIN, 3.2); }
      for (const [a, d, ply] of [[y, o, true], [o, y, false]]) {
        if (a.actT > 0) { a.actT -= dt; const m = MOVES[a.act]; if (m && !a.hitDone && (m.dur * (ply ? 1 : 1.2) - a.actT) >= m.hit * (ply ? 1 : 1.2)) { a.hitDone = true; resolveHit(a, d, a.act, st.lvl, ply); } if (a.actT <= 0) { a.act = ''; if (!a.down) a.f.play('Idle_Loop', { fade: .12 }); } }
        if (a.hurtT > 0) { a.hurtT -= dt; if (a.hurtT <= 0 && !a.down) a.f.play('Idle_Loop', { fade: .15 }); }
      }
      if (st.phase === 'fight' && (y.hp <= 0 || o.hp <= 0)) endRound(y.hp > 0 ? 'you' : 'opp');
    } else if (st.phase === 'between') {
      st.t += dt; if (st.t > st.after) { if (st.round >= 3) finish(); else { say(''); newRound(); } }
    }
    for (const a of [y, o]) {
      a.kb *= Math.pow(.02, dt); a.x += a.kb * dt * 5;
      if (a === y && st.phase === 'fight') a.x = Math.min(a.x, o.x - REACH_MIN);
      a.x = clamp(a.x, -3.4, 3.4);
    }
    st.cheerHold = Math.max(0, (st.cheerHold || 0) - dt); if (st.comboT > 0 && (st.comboT -= dt) <= 0) { st.combo = 0; $h('fh-combo').style.opacity = 0; }
  }

  /* sweat and sparks from a clean hit */
  let slow = 0, foc = 0; const bits = [], bitG = new THREE.SphereGeometry(.022, 6, 5), bitM = [new THREE.MeshBasicMaterial({ color: '#fff6d8' }), new THREE.MeshBasicMaterial({ color: '#cfe9ff' })];
  function burst(x, y, n) { for (let i = 0; i < n && bits.length < 70; i++) { const m = new THREE.Mesh(bitG, bitM[i % 2]); m.position.set(x, y + (Math.random() - .5) * .2, (Math.random() - .5) * .2); scene.add(m); bits.push({ m, vx: (Math.random() - .5) * 5, vy: 1 + Math.random() * 3.4, vz: (Math.random() - .3) * 4, t: .55 + Math.random() * .3 }); } }
  function stepBits(dt) { for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t -= dt; b.vy -= 9 * dt; b.m.position.x += b.vx * dt; b.m.position.y += b.vy * dt; b.m.position.z += b.vz * dt; if (b.t <= 0 || b.m.position.y < 0) { b.m.removeFromParent(); bits.splice(i, 1); } } }
  const bell = () => { snd.ding(); setTimeout(snd.ding, 230); };

  /* stand in a guard, step into the punch, keep the body on the canvas */
  function place(s, dt) {
    const o = s === st.you ? st.opp : st.you, free = !s.act && s.hurtT <= 0 && !s.down && st.phase === 'fight', want = free ? 1 : 0; s.gw = lerp(s.gw || 0, want, Math.min(1, dt * (want ? 11 : 26))); s.bk = lerp(s.bk || 0, s.block ? 1 : 0, Math.min(1, dt * 16));
    let step = 0; if (s.act) { const m = MOVES[s.act], k = s === st.you ? 1 : 1.2, t = (m.dur * k - s.actT) / (m.hit * k), gap = Math.max(0, Math.abs(o.x - s.x) - 1.02); step = Math.min(.95, gap) * (t < 1 ? t * t : Math.max(0, 1 - (t - 1) * .75)); }
    s.f.root.position.set(s.x + step * s.face, free ? -.02 + Math.sin(T * 5.5 + s.face) * .014 : 0, 0); s.f.pose(); s.f.guard(s.face, s.gw, s.bk > .5);
  }
  function updateHud() {
    const y = st.you, o = st.opp;
    $h('fh-yb').style.width = clamp(y.hp, 0, 100) + '%'; $h('fh-ob').style.width = clamp(o.hp, 0, 100) + '%'; $h('fh-ys').style.width = clamp(y.stam, 0, 100) + '%';
    $h('fh-t').textContent = Math.max(0, Math.ceil(st.phase === 'fight' ? st.t : 0)); $h('fh-r').textContent = 'R' + Math.min(3, st.round + (st.phase === 'fight' ? 1 : 0)) + '/3';
    { const p = qs('power'), full = y.meter >= 100; p.style.background = `conic-gradient(#ffb000 ${y.meter * 3.6}deg, rgba(15,23,42,.8) 0)`; p.style.color = full ? '#111' : '#fff'; p.style.boxShadow = full ? '0 0 18px #ffb000' : 'none'; p.style.opacity = full ? 1 : .75; }
    for (const c of ['jab', 'cross']) qs(c).style.opacity = y.stam >= MOVES[c].cost ? 1 : .4;
    qs('block').style.background = held.block ? 'rgba(37,99,235,.85)' : 'rgba(15,23,42,.72)';
  }

  function resize() {
    const w = Math.max(220, stage.clientWidth), h = Math.round(stage.clientHeight || w * .8);
    if (stage.dataset.sz !== w + 'x' + h) { renderer.setSize(w, h, false); stage.dataset.sz = w + 'x' + h; cam.aspect = w / h; cam.updateProjectionMatrix(); }
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop); if (!stage.isConnected) return;
    let dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts; if (slow > 0) { slow -= dt; dt *= .32; }
    resize(); update(dt);
    if (st) {
      for (const s of [st.you, st.opp]) {
        s.f.mixer.update(st.paused ? 0 : dt);
        s.f.root.rotation.y = s.face * Math.PI / 2;
        place(s, dt);
        s.f.glow(s === st.opp && s.act ? .55 + .3 * Math.sin(T * 30) : 0);
      }
      updateHud(); stepBits(dt);
      ring.arenaTick(T, (st.cheerHold || 0) > 0); fanTick(T, (st.cheerHold || 0) > 0);
      const fall = st.you.down ? -1 : st.opp.down ? 1 : 0; foc = lerp(foc, fall, .05); const mid = (st.you.x + st.opp.x) / 2 + foc * .7;
      shake = Math.max(0, shake - dt * 1.4);
      const near = Math.abs(st.opp.x - st.you.x), z = lerp(cam.position.z || 5, 3.5 + near * .62 + Math.abs(foc) * 1.5 - (slow > 0 ? .7 : 0), .08), tall = cam.aspect < 1.1 ? .5 : 0; cam.fov = 36; cam.updateProjectionMatrix();
      cam.position.set(mid * .6 + (Math.random() - .5) * shake * .3, 1.62 + (Math.random() - .5) * shake * .25, z + tall);
      cam.lookAt(mid * .85, 1.2 - Math.abs(foc) * .35, 0);
    }
    renderer.render(scene, cam);
  }

  function start({ youName, oppName, oppLook, level, onEnd }) {
    for (const k of ['you', 'opp']) if (fighters[k]) { scene.remove(fighters[k].root); }
    snd.start(); $h('fh-combo').style.opacity = 0; foc = 0; fighters.you = makeFighter({ head: 'tunde', tone: '#c9b5a8', trunks: '#008751', glove: '#0f9d58' });
    const O = [['uche', '#fff0e2', '#1d3fae'], ['oga', '#ffece0', '#7a1020'], ['tunde', '#a08d82', '#16181d']][level % 3]; fighters.opp = makeFighter({ head: O[0], tone: O[1], trunks: O[2], band: '#e0a800', boots: '#16181d', glove: '#d01f1f' });
    fighters.opp.root.scale.setScalar(oppLook.bulk ? 1 + (oppLook.bulk - 1) * .3 : 1); if (level % 3 === 2) fighters.opp.model.getObjectByName('Bip01_Head').scale.setScalar(1.02);
    scene.add(fighters.you.root, fighters.opp.root);
    st = { phase: 'between', after: .6, round: 0, wins: 0, lvl: level, paused: false, onEnd, t: 0, you: fighterState(fighters.you, 100, -1.15, 1), opp: fighterState(fighters.opp, 100, 1.15, -1) };
    st.opp.think = .9; st.opp.move = 0; st.opp.wind = 0;
    fighters.you.play('Idle_Loop'); fighters.opp.play('Idle_Loop');
    $h('fh-yn').textContent = String(youName || 'YOU').toUpperCase().slice(0, 12); $h('fh-on').textContent = String(oppName || 'OPP').toUpperCase().slice(0, 14);
    say('FIGHT!', false); if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; st = null; }
  const test = { get: () => st, step(dt) { update(dt); if (!st) return; for (const s of [st.you, st.opp]) { s.f.mixer.update(dt); s.f.root.rotation.y = s.face * Math.PI / 2; place(s, dt); } stepBits(dt); }, attack: k => attack(st.you, st.opp, k), held, draw() { last = performance.now(); const t = slow; loop(last); cancelAnimationFrame(raf); slow = t; } };
  return { el: stage, start, stop, resize, test };
}
