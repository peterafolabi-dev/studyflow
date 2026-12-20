/* Naija Life: real-time 3D boxing bout. Rigged human model + animations from Quaternius Universal Animation Library (CC0). */
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { clone as cloneSkinned } from './vendor/SkeletonUtils.js';
import { addFace } from './face3d.js?v=3';
import { createRing } from './ring3d.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const MOVES = {
  jab: { clip: 'Punch_Jab', hit: .16, dur: .5, dmg: [5, 7, 9], cost: 8, reach: 2.05 },
  cross: { clip: 'Punch_Cross', hit: .28, dur: .75, dmg: [9, 12, 15], cost: 16, reach: 2.15 },
};
const ROUND_TIME = 40, REACH_MIN = 1.15;

export async function createFight(modelUrl) {
  const ring = createRing(); ring.hideProcedural();
  const { scene, cam, renderer } = ring;
  const fill = new THREE.PointLight('#ffe9d2', 22, 16, 1.6); scene.add(fill);
  const gltf = await new GLTFLoader().loadAsync(modelUrl);
  const clips = Object.fromEntries(gltf.animations.map(a => [a.name, a]));

  function makeFighter({ skin, trunks, glove, hair, beard, boots, suit, gloveScale = 1 }) {
    const root = new THREE.Group(), model = cloneSkinned(gltf.scene); root.add(model);
    model.scale.setScalar(1.28);
    const skinC = new THREE.Color(skin), trunkC = new THREE.Color(trunks), hairC = new THREE.Color(hair || skin), white = new THREE.Color('#f4f4f5'), bootC = new THREE.Color(boots || '#111111'), shirtC = new THREE.Color(suit ? suit.shirt : '#fff'), pantsC = new THREE.Color(suit ? suit.pants : '#000');
    model.traverse(o => {
      if (!o.isMesh) return; o.castShadow = true; o.frustumCulled = false;
      o.geometry = o.geometry.clone();
      const pos = o.geometry.attributes.position, col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i); let c = skinC;
        const ax = Math.abs(pos.getX(i));
        if (suit) { if (y < 1.03) c = pantsC; else if (y < 1.52 && ax < .74) c = shirtC; else if (y > 1.76 && hair) c = hairC; }
        else if (y < .15) c = bootC; else if (y < .3) c = white;
        else if (y > .62 && y < 1.03) c = y > .96 ? white : trunkC; else if (y > 1.76 && hair) c = hairC;
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      o.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const joints = /joint/i.test(o.material.name);
      o.material = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, metalness: .03, clearcoat: joints ? 0 : .16, clearcoatRoughness: .5, color: joints ? '#8a8a8a' : '#ffffff', emissive: '#000' });
    });
    { const hb = model.getObjectByName('Head'); if (hb) addFace(model, hb, { skin, hair, beard, bald: !hair }); }
    const gloveM = new THREE.MeshStandardMaterial({ color: glove, roughness: .22, metalness: .12, emissive: '#000' });
    const gloves = [];
    for (const n of ['hand_l', 'hand_r']) {
      const bone = model.getObjectByName(n); if (!bone) continue;
      const g = new THREE.Mesh(new THREE.SphereGeometry(.115, 48, 32), gloveM); g.scale.set(1.15 * gloveScale, gloveScale, 1.05 * gloveScale); g.castShadow = true; bone.add(g);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .09, 12), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: .5 })); cuff.position.set(0, .0, 0); cuff.rotation.z = Math.PI / 2; bone.add(cuff); gloves.push(g, cuff);
    }
    const mixer = new THREE.AnimationMixer(model), acts = {};
    for (const k in clips) acts[k] = mixer.clipAction(clips[k]);
    let cur = null;
    const f = {
      root, model, mixer, gloveM, bones: { ul: model.getObjectByName('upperarm_l'), ur: model.getObjectByName('upperarm_r'), ll: model.getObjectByName('lowerarm_l'), lr: model.getObjectByName('lowerarm_r'), spine: model.getObjectByName('spine_02'), head: model.getObjectByName('Head') },
      play(name, { once = false, speed = 1, fade = .1 } = {}) {
        const a = acts[name]; if (!a) return; if (cur === a && !once) return;
        a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.timeScale = speed; a.enabled = true;
        if (cur && cur !== a) a.crossFadeFrom(cur, fade, false); a.play(); cur = a;
      },
      get clipName() { return cur ? cur.getClip().name : ''; },
      glow(v) { gloveM.emissive.setRGB(v, v * .15, v * .1); },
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
    ${btn('JAB', 'jab', 'right:66px;bottom:8px;')}${btn('CROSS', 'cross', 'right:8px;bottom:8px;width:54px;height:54px;')}`;
  const $h = id => hud.querySelector('#' + id), qs = c => hud.querySelector('.' + c);

  let st = null, raf = 0, last = 0, T = 0, shake = 0, cheer = 0, resizeObs = null;
  const held = { block: false, back: false, fwd: false };
  function bind(el, key) { const on = e => { e.preventDefault(); held[key] = true; }, off = () => { held[key] = false; }; el.addEventListener('pointerdown', on); ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, off)); }
  bind(qs('block'), 'block'); bind(qs('back'), 'back'); bind(qs('fwd'), 'fwd');
  qs('jab').addEventListener('pointerdown', e => { e.preventDefault(); attack(st && st.you, st && st.opp, 'jab'); });
  qs('cross').addEventListener('pointerdown', e => { e.preventDefault(); attack(st && st.you, st && st.opp, 'cross'); });
  qs('pause').addEventListener('click', () => { if (st && st.phase === 'fight') { st.paused = !st.paused; say(st.paused ? 'PAUSED' : '', st.paused); } });
  window.addEventListener('keydown', e => { if (!st) return; if (e.code === 'KeyJ') attack(st.you, st.opp, 'jab'); if (e.code === 'KeyK') attack(st.you, st.opp, 'cross'); if (e.code === 'KeyS' || e.code === 'ShiftLeft') held.block = true; if (e.code === 'KeyA') held.back = true; if (e.code === 'KeyD') held.fwd = true; });
  window.addEventListener('keyup', e => { if (e.code === 'KeyS' || e.code === 'ShiftLeft') held.block = false; if (e.code === 'KeyA') held.back = false; if (e.code === 'KeyD') held.fwd = false; });

  function say(text, keep) { const m = $h('fh-msg'); m.textContent = text; m.style.opacity = text ? 1 : 0; if (text && !keep) setTimeout(() => { if (m.textContent === text) m.style.opacity = 0; }, 1400); }
  function fighterState(f, hp, x, face) { return { f, hp, x, face, act: '', actT: 0, hitDone: false, stam: 100, hurtT: 0, block: false, down: false, kb: 0 }; }

  function attack(a, d, kind) {
    if (!st || st.phase !== 'fight' || st.paused || !a || a.down || a.actT > 0 || a.hurtT > .15) return;
    const m = MOVES[kind]; if (a.stam < m.cost) return;
    a.stam -= m.cost; a.act = kind; a.actT = m.dur; a.hitDone = false; a.block = false;
    a.f.play(m.clip, { once: true, speed: 1.15, fade: .06 }); st.cheerHold = 0;
  }
  function resolveHit(a, d, kind, lvl, isPlayer) {
    const m = MOVES[kind], dist = Math.abs(d.x - a.x);
    if (dist > m.reach || d.down) return;
    const dmg = isPlayer ? m.dmg[1] * (kind === 'cross' ? 1 : 1) : m.dmg[lvl];
    if (d.block && !d.act) { d.hp = Math.max(0, d.hp - dmg * .12); d.kb = .12 * a.face; d.stam = Math.max(0, d.stam - 10); say('BLOCKED', false); return; }
    d.hp = Math.max(0, d.hp - dmg); d.hurtT = .38; d.act = ''; d.actT = 0; d.kb = .45 * a.face; shake = .35;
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
    if (ko) { const loser = youWin ? opp : you; loser.down = true; loser.f.play('Death01', { once: true, speed: 1, fade: .05 }); }
    if (youWin) you.f.play('Dance_Loop'); else opp.f.play('Dance_Loop');
    st.cheerHold = 2.4; say(ko ? (youWin ? 'K.O.!' : 'YOU WENT DOWN') : (youWin ? 'ROUND WON' : 'ROUND LOST'), true);
    st.after = ko ? 3 : 2.4;
  }
  function newRound() {
    const o = st.opp, y = st.you;
    Object.assign(y, { hp: 100, x: -1.15, act: '', actT: 0, hurtT: 0, down: false, stam: 100, block: false, kb: 0 });
    Object.assign(o, { hp: 100, x: 1.15, act: '', actT: 0, hurtT: 0, down: false, stam: 100, block: false, kb: 0, think: .9, move: 0 });
    y.f.play('Idle_Loop', { fade: .2 }); o.f.play('Idle_Loop', { fade: .2 });
    st.phase = 'fight'; st.t = ROUND_TIME; st.cheerHold = 0; say('ROUND ' + (st.round + 1), false);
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
    st.cheerHold = Math.max(0, (st.cheerHold || 0) - dt);
  }

  const blockQ = { l: new THREE.Quaternion(), r: new THREE.Quaternion() };
  function applyBlock(s, k) {   // raise both gloves in front of the face, blended by k
    if (k <= .01) return; const b = s.f.bones;
    const up = (bone, ax, ang) => { if (!bone) return; blockQ.l.setFromAxisAngle(ax, ang * k); bone.quaternion.premultiply(blockQ.l); };
    up(b.ul, new THREE.Vector3(1, 0, 0), -1.0); up(b.ur, new THREE.Vector3(1, 0, 0), -1.0);
    up(b.ll, new THREE.Vector3(1, 0, 0), -1.6); up(b.lr, new THREE.Vector3(1, 0, 0), -1.6);
    if (b.spine) { blockQ.r.setFromAxisAngle(new THREE.Vector3(1, 0, 0), .18 * k); b.spine.quaternion.premultiply(blockQ.r); }
  }
  function updateHud() {
    const y = st.you, o = st.opp;
    $h('fh-yb').style.width = clamp(y.hp, 0, 100) + '%'; $h('fh-ob').style.width = clamp(o.hp, 0, 100) + '%'; $h('fh-ys').style.width = clamp(y.stam, 0, 100) + '%';
    $h('fh-t').textContent = Math.max(0, Math.ceil(st.phase === 'fight' ? st.t : 0)); $h('fh-r').textContent = 'R' + Math.min(3, st.round + (st.phase === 'fight' ? 1 : 0)) + '/3';
    for (const c of ['jab', 'cross']) qs(c).style.opacity = y.stam >= MOVES[c].cost ? 1 : .4;
    qs('block').style.background = held.block ? 'rgba(37,99,235,.85)' : 'rgba(15,23,42,.72)';
  }

  function resize() {
    const w = Math.max(220, stage.clientWidth), h = Math.round(stage.clientHeight || w * .8);
    if (stage.dataset.sz !== w + 'x' + h) { renderer.setSize(w, h, false); stage.dataset.sz = w + 'x' + h; cam.aspect = w / h; cam.updateProjectionMatrix(); }
  }
  function loop(ts) {
    raf = requestAnimationFrame(loop); if (!stage.isConnected) return;
    const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
    resize(); update(dt);
    if (st) {
      for (const s of [st.you, st.opp]) {
        s.f.mixer.update(st.paused ? 0 : dt);
        s.f.root.position.set(s.x, 0, 0); s.f.root.rotation.y = s.face * Math.PI / 2;
        applyBlock(s, s.block ? 1 : 0);
        s.f.glow(s === st.opp && s.act ? .55 + .3 * Math.sin(T * 30) : 0);
      }
      if (fighters.ref) { fighters.ref.mixer.update(dt); fighters.ref.root.rotation.y = Math.atan2((st.you.x + st.opp.x) / 2 * .2, 1); fighters.ref.root.position.x = Math.sin(T * .6) * .3; }
      updateHud();
      ring.arenaTick(T, (st.cheerHold || 0) > 0);
      const mid = (st.you.x + st.opp.x) / 2;
      shake = Math.max(0, shake - dt * 1.4);
      cam.fov = 36; cam.updateProjectionMatrix();
      cam.position.set(mid * .45 + (Math.random() - .5) * shake * .3, 1.6 + (Math.random() - .5) * shake * .25, 6.1);
      cam.lookAt(mid * .6, 1.15, 0);
      fill.position.set(mid * .5, 2.2, 5.2);
      if (window.NL_CAMHOOK) window.NL_CAMHOOK(cam, st);
    }
    renderer.render(scene, cam);
  }

  function start({ youName, oppName, oppLook, level, onEnd }) {
    for (const k of ['you', 'opp', 'ref']) if (fighters[k]) { scene.remove(fighters[k].root); }
    fighters.you = makeFighter({ skin: '#a9713d', trunks: '#008751', glove: '#16a34a', hair: '#17120e', beard: false, boots: '#15803d' });
    fighters.opp = makeFighter({ skin: oppLook.skin, trunks: oppLook.trunks, glove: oppLook.trunks, boots: oppLook.trunks, hair: oppLook.name === 'Mighty Musa' ? '#120d09' : null, beard: !!oppLook.beard });
    fighters.opp.root.scale.setScalar(oppLook.bulk ? 1 + (oppLook.bulk - 1) * .45 : 1);
    fighters.ref = makeFighter({ skin: '#5a3519', hair: '#0b0b0b', glove: '#0a0a0a', gloveScale: .78, boots: '#0a0a0a', suit: { shirt: '#7aa7ee', pants: '#111114' } });
    fighters.ref.root.position.set(0, 0, -1.9); fighters.ref.root.rotation.y = 0; fighters.ref.play('Idle_Loop');
    scene.add(fighters.you.root, fighters.opp.root, fighters.ref.root);
    st = { phase: 'between', after: .6, round: 0, wins: 0, lvl: level, paused: false, onEnd, t: 0, you: fighterState(fighters.you, 100, -1.15, 1), opp: fighterState(fighters.opp, 100, 1.15, -1) };
    st.opp.think = .9; st.opp.move = 0; st.opp.wind = 0;
    fighters.you.play('Idle_Loop'); fighters.opp.play('Idle_Loop');
    $h('fh-yn').textContent = String(youName || 'YOU').toUpperCase().slice(0, 12); $h('fh-on').textContent = String(oppName || 'OPP').toUpperCase().slice(0, 14);
    say('FIGHT!', false); if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; st = null; }
  return { el: stage, start, stop, resize };
}
