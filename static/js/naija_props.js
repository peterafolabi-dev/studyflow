// Nigerian street kit for the Naija Life town: buildings, vehicles, landmarks and street furniture, all drawn in code.
// Every object is merged into ONE geometry with vertex colours, so a whole building costs one draw call on a phone.
import * as THREE from './vendor/three.module.min.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

const UP = new THREE.Vector3(0, 1, 0);

/** Collects coloured shapes and merges them. y is always the BOTTOM of a shape, so things stack naturally. */
export class Kit {
  constructor() { this.parts = []; }
  _add(geo, x, y, z, color, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (o.flat) g.computeVertexNormals();
    g.deleteAttribute('uv');
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.parts.push(g); return this;
  }
  box(w, h, d, x, y, z, c, rx = 0, rz = 0, ry = 0) { return this._add(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, c, { rx, ry, rz }); }
  cyl(rt, rb, h, x, y, z, c, seg = 12, o = {}) { return this._add(new THREE.CylinderGeometry(rt, rb, h, seg), x, y + h / 2, z, c, o); }
  cone(r, h, x, y, z, c, seg = 10) { return this._add(new THREE.ConeGeometry(r, h, seg), x, y + h / 2, z, c, { flat: seg < 9 }); }
  ball(r, x, y, z, c, sx = 1, sy = 1, sz = 1, seg = 12) { const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4)); g.scale(sx, sy, sz); g.computeVertexNormals(); return this._add(g, x, y, z, c); }
  dome(r, x, y, z, c, sy = 1) { const g = new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, sy, 1); return this._add(g, x, y, z, c); }
  wheel(r, w, x, y, z, c = '#15181d') { const g = new THREE.CylinderGeometry(r, r, w, 14); g.rotateZ(Math.PI / 2); this._add(g, x, y, z, c); const h = new THREE.CylinderGeometry(r * .5, r * .5, w + .03, 8); h.rotateZ(Math.PI / 2); return this._add(h, x, y, z, '#c9ced6'); }
  /** Long-span aluminium roof: a hipped roof with an overhang. */
  hip(w, h, d, x, y, z, c, top = .35) { const g = new THREE.CylinderGeometry(Math.SQRT1_2 * top, Math.SQRT1_2, 1, 4); g.rotateY(Math.PI / 4); g.scale(w, h, d); return this._add(g, x, y + h / 2, z, c, { flat: true }); }
  /** Gable (zinc) roof, ridge along x. */
  gable(w, h, d, x, y, z, c) { const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.rotateY(Math.PI / 2); g.translate(-w / 2, 0, 0); return this._add(g, x, y, z, c, { flat: true }); }
  /** A lumpy rock: an icosahedron whose points are pushed in and out. */
  rock(r, x, y, z, c, sx, sy, sz, seed = 1, ry = 0) {
    const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), e = p.getZ(i), k = 1 + .1 * Math.sin(a * 5 + seed) * Math.cos(e * 4 - seed) + .07 * Math.sin(b * 7 + seed * 2); p.setXYZ(i, a * k * sx, b * k * sy, e * k * sz); }
    return this._add(g, x, y, z, c, { flat: true, ry });
  }
  geometry() { const g = mergeGeometries(this.parts, false); this.parts.forEach(p => p.dispose()); this.parts = []; g.computeBoundingBox(); g.computeBoundingSphere(); return g; }
}
export const kitMaterial = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: 0, ...o });

/* ---------- shared details ---------- */
const GLASS = '#2f4a5e', FRAME = '#f1ece0', DOOR = '#5a3a22', TANK = '#1d1f24', CONC = '#c9c3b4';
const win = (k, x, y, z, w = .6, h = .7, bars = true) => { k.box(w + .14, h + .14, .06, x, y - .07, z, FRAME); k.box(w, h, .06, x, y, z + .03, GLASS); if (bars) { for (const t of [-.25, 0, .25]) k.box(.03, h, .03, x + w * t, y, z + .08, '#8b929c'); k.box(w, .03, .03, x, y + h / 2, z + .08, '#8b929c'); } };
const tank = (k, x, y, z, stand = 1) => { if (stand) { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(.08, stand, .08, x + a * .38, y, z + b * .38, '#7b8189'); k.box(1, .06, 1, x, y + stand, z, '#7b8189'); } k.cyl(.46, .46, .8, x, y + stand + .06, z, TANK, 12); k.cyl(.2, .44, .18, x, y + stand + .86, z, TANK, 12); };
const dish = (k, x, y, z) => { k.box(.05, .5, .05, x, y, z, '#8b929c'); k.cyl(.36, .1, .12, x, y + .5, z, '#e8eaee', 12, { rx: 1.0 }); };
const genset = (k, x, z) => { k.box(.8, .5, .5, x, .08, z, '#c2410c'); k.box(.3, .2, .52, x + .2, .3, z, '#1f2937'); k.box(.06, .4, .06, x - .3, .5, z, '#374151'); };
const umbrella = (k, x, z, c, h = 1.9, r = .95) => { k.cyl(.035, .035, h, x, 0, z, '#e5e7eb', 6); k.cone(r, .42, x, h - .05, z, c, 8); k.cyl(r * .98, r, .07, x, h - .1, z, '#fff7e6', 8, { flat: true }); };
const chair = (k, x, z, c) => { k.box(.42, .06, .42, x, .42, z, c); k.box(.42, .46, .05, x, .46, z - .2, c); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(.05, .42, .05, x + a * .17, 0, z + b * .17, c); };
const table = (k, x, z, c = '#f8fafc') => { k.cyl(.5, .5, .06, x, .68, z, c, 12); k.cyl(.05, .16, .68, x, 0, z, '#94a3b8', 6); };
const blocks = (k, w, x, y, z, c) => { const n = Math.round(w / .42); for (let i = 0; i < n; i++) for (let r = 0; r < 2; r++) { const cx = x - w / 2 + (i + .5) * w / n; k.box(w / n - .06, .06, .1, cx, y + r * .3, z, c); k.box(.06, .3, .1, cx, y + r * .3, z, c); } k.box(w, .07, .16, x, y + .62, z, FRAME); };
const steps = (k, w, z, c = CONC) => { k.box(w, .12, .9, 0, 0, z + .4, c); k.box(w, .24, .5, 0, 0, z + .2, c); };
const shutter = (k, x, y, z, w, c) => { k.box(w, 1.35, .08, x, y, z, c); for (let i = 1; i < 5; i++) k.box(w, .025, .03, x, y + i * .26, z + .05, 'rgb(40,44,52)'); };

/* ---------- town buildings (front faces +z, footprint about 6.8 x 4.4) ---------- */
const F = 2.2, D = 4.4;
const B = {
  // Faculty lecture hall: long two-floor block with fins, a portico and a green long-span roof.
  lecture(k) {
    const W = 6.8; k.box(W, 3.7, 3.6, 0, 0, -.3, '#efe3c2'); k.box(W + .06, .55, 3.66, 0, 0, -.3, '#8f4a2c'); k.box(W + .1, .16, 3.7, 0, 1.85, -.3, '#8f4a2c');
    for (let i = 0; i < 6; i++) { const x = -2.85 + i * 1.14; if (Math.abs(x) > .7) win(k, x, .85, 1.52, .66, .72); win(k, x, 2.35, 1.52, .66, .8); }
    for (let i = 0; i < 7; i++) k.box(.12, 3.6, .4, -3.42 + i * 1.14, .1, 1.62, '#faf3df');
    k.hip(W + 1, 1.1, 4.9, 0, 3.7, -.3, '#1f7a4d', .5);
    for (const x of [-1, 1]) k.cyl(.15, .17, 2.1, x, 0, 2.5, '#faf3df', 10); k.box(2.8, .24, 1.6, 0, 2.1, 2.05, '#1f7a4d'); k.box(1.2, 1.6, .08, 0, .1, 1.54, DOOR); steps(k, 2.4, 1.9);
    return 2.85;
  },
  library(k) {
    const W = 6.4; k.box(W, 4.6, 3.7, 0, 0, -.3, '#e4ddcf'); k.box(3.4, 3.6, .12, 0, .5, 1.6, '#3b6f8f'); for (let i = 0; i < 6; i++) k.box(.07, 3.6, .2, -1.7 + i * .68, .5, 1.64, FRAME); for (let i = 0; i < 4; i++) k.box(3.4, .07, .2, 0, .5 + i * 1.18, 1.64, FRAME);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.box(.18, 4.4, .55, s * (1.95 + i * .38), .1, 1.72, i % 2 ? '#c8633a' : '#f5efe2');
    k.box(W + .7, .3, 4.5, 0, 4.6, -.2, '#8f4a2c'); k.box(W - 1, .5, 2.8, 0, 4.9, -.4, '#d5cdbd'); tank(k, -2, 4.9, -1.2, .3);
    k.box(1.3, 1.7, .1, 0, 0, 1.7, DOOR); steps(k, 3.2, 1.9); return 4.05;
  },
  // Mama put: wooden buka with a rusty zinc roof, open counter, pots, benches and umbrellas.
  food(k) {
    k.box(6, .12, 4.2, 0, 0, 0, '#b98a5e'); k.box(5.4, 2.1, 2.2, 0, .1, -.9, '#2f9e8f'); k.box(5.44, .5, 2.24, 0, .1, -.9, '#e0a52e'); k.box(3.8, 1.0, .1, 0, 1.0, .22, '#33261c');
    k.box(4.1, .1, .7, 0, .98, .45, '#8a5a2b'); for (const [x, c] of [[-1.4, '#be3a1b'], [-.5, '#d9dde3'], [.4, '#d97706'], [1.3, '#d9dde3']]) { k.cyl(.27, .23, .34, x, 1.08, .5, c, 12); k.cyl(.29, .29, .05, x, 1.42, .5, '#9aa1ab', 12); }
    k.gable(6.4, .9, 3.6, 0, 2.2, -.5, '#a5532f'); for (let i = 0; i < 9; i++) k.box(.05, .04, 1.95, -2.9 + i * .72, 2.62, .42, '#7d3b1f', .46);
    for (const x of [-2.9, 2.9]) k.box(.1, 2.2, .1, x, 0, 1.15, '#7a4e28');
    for (const [x, c] of [[-2, '#dc2626'], [2, '#f5b80e']]) { umbrella(k, x, 1.75, c); table(k, x, 1.75, '#fef3c7'); chair(k, x - .75, 1.8, '#1d4ed8'); chair(k, x + .75, 1.8, '#1d4ed8'); }
    k.cyl(.3, .26, .55, -3.2, .1, .5, '#2563eb', 10); k.cyl(.3, .26, .55, -3.2, .65, .5, '#1d4ed8', 10); genset(k, 3.3, -.7); return 2.65;
  },
  // Hangout: open thatched bar with plastic chairs, speakers and string lights.
  linkup(k) {
    k.box(6.6, .1, 4.3, 0, 0, 0, '#c9b28a'); for (const x of [-2.6, 2.6]) for (const z of [-1.7, 1.2]) k.cyl(.1, .12, 2.4, x, .1, z, '#7a4e28', 8);
    k.hip(6.6, 1.7, 4.4, 0, 2.4, -.25, '#b9914f', .18); k.hip(6.9, .35, 4.7, 0, 2.28, -.25, '#94703a', .85); k.box(4.4, 1.05, .6, 0, .1, -1.4, '#7c2d5a'); k.box(4.6, .1, .8, 0, 1.15, -1.4, '#f5b80e');
    k.box(4, .08, .3, 0, 1.75, -1.75, '#5a3a22'); for (let i = 0; i < 11; i++) k.cyl(.06, .07, .3, -1.8 + i * .36, 1.83, -1.75, ['#15803d', '#b45309', '#e5e7eb'][i % 3], 6);
    for (const x of [-3, 3]) { k.box(.6, 1.3, .5, x, .1, .9, '#15181d'); k.cyl(.2, .2, .04, x, .55, 1.16, '#4b5563', 12, { rx: Math.PI / 2 }); k.cyl(.13, .13, .04, x, 1.05, 1.16, '#4b5563', 12, { rx: Math.PI / 2 }); }
    for (const [x, c] of [[-1.5, '#e11d48'], [1.5, '#0ea5e9']]) { table(k, x, 1.0); chair(k, x - .75, 1, c); chair(k, x + .75, 1, c); chair(k, x, .2, c); }
    for (let i = 0; i < 13; i++) k.ball(.07, -3 + i * .5, 2.16 - .16 * Math.sin((i % 4) / 4 * Math.PI), 1.95, ['#fde047', '#f472b6', '#4ade80', '#38bdf8'][i % 4], 1, 1, 1, 7);
    return 2.75;
  },
  rest(k) { return B.hostel(k, '#f0e2c4', '#2b7a5b', 3); },
  hostel(k, wall, band, floors) {
    const W = 6.6, fh = 1.42, H = floors * fh; k.box(W, H, 3.2, 0, 0, -.6, wall);
    for (let f = 0; f < floors; f++) { const y = f * fh; k.box(W + .1, .12, 1.2, 0, y + fh - .12, 1.4, CONC); if (f) blocks(k, W, 0, y, 1.92, band); for (let i = 0; i < 5; i++) { const x = -2.6 + i * 1.3; k.box(.5, 1.05, .06, x - .26, y + .02, 1.02, i % 2 ? '#1f5f8b' : DOOR); win(k, x + .34, y + .45, 1.0, .42, .5, false); } }
    for (let i = 0; i < 6; i++) k.box(.16, H, .16, -W / 2 + .08 + i * (W - .16) / 5, 0, 1.88, band);
    for (let i = 0; i < 7; i++) if (i % 3 !== 1) { k.box(.32, .5, .03, -2.7 + i * .88, fh + .28, 2.0, ['#dc2626', '#fef3c7', '#2563eb', '#f59e0b', '#16a34a'][i % 5]); }   // washing on the rail
    k.hip(W + .8, .9, 4.6, 0, H, -.1, '#9b3d22', .5); tank(k, 2.7, H + .1, -1.6, .5); dish(k, -2.8, H + .3, -1); return H + .45;
  },
  hustle(k) {
    const cs = ['#dc2626', '#16a34a', '#2563eb', '#f59e0b']; k.box(7, .05, D, 0, 0, 0, '#a98f6e');
    [-2.6, -.88, .84, 2.56].forEach((x, i) => {
      k.box(1.5, 1.9, 1.1, x, 0, -1.3, i % 2 ? '#d8c6a3' : '#b9c7c0'); k.box(1.62, .08, 2.2, x, 1.98, -.75, '#9aa1ab', .1); k.box(1.35, .75, .8, x, 0, .2, '#8a5a2b');
      const goods = [['#ef4444', '#f97316', '#65a30d'], ['#eab308', '#84cc16', '#f97316'], ['#a855f7', '#0ea5e9', '#f43f5e'], ['#f5efe2', '#d6a35c', '#9a5b2b']][i];
      for (let g = 0; g < 9; g++) k.ball(.14, x - .45 + (g % 3) * .45, .84 + (g > 5 ? .12 : 0), -.05 + Math.floor(g / 3) * .25, goods[g % 3], 1, .85, 1, 7);
      umbrella(k, x + .1, 1.3, cs[i], 2.05, .9); k.cyl(.3, .22, .3, x - .45, 0, 1.25, '#eab308', 10); k.ball(.24, x - .45, .32, 1.25, goods[0], 1, .6, 1, 8);
    }); return 2.7;
  },
  // Motor park: steel canopy, ticket booth and two waiting danfos.
  travel(k) {
    k.box(7, .06, D, 0, 0, 0, '#6b6f76'); for (const x of [-3.2, 0, 3.2]) for (const z of [-1.8, 1.0]) k.cyl(.09, .11, 3, x, 0, z, '#d1d5db', 8);
    k.box(7.2, .14, 3.6, 0, 3, -.4, '#f5b80e', .05); k.box(7.2, .34, .1, 0, 2.78, 1.42, '#15181d'); for (let i = 0; i < 8; i++) k.box(.42, .1, .12, -3.15 + i * .9, 2.9, 1.43, '#f5b80e');
    k.box(1.2, 1.9, 1.2, 0, .06, -.9, '#15803d'); k.box(.8, .5, .06, 0, 1.0, -.28, '#1f2937'); danfoInto(k, -2, .06, -.4, .82); danfoInto(k, 2, .06, -.4, .82);
    k.box(1.6, .1, .4, -1.5, .4, 1.8, '#8a5a2b'); k.box(1.6, .1, .4, 1.5, .4, 1.8, '#8a5a2b'); return 3.3;
  },
  contracts(k) {
    const W = 5.6; k.box(W, 2.2, 3, 0, 0, -.6, '#d9e4e8'); k.box(W + .05, .6, 3.05, 0, 0, -.6, '#14507a'); win(k, -1.8, .95, .92, .9, .8); win(k, 1.8, .95, .92, .9, .8); k.box(.95, 1.7, .08, 0, 0, .93, DOOR);
    k.hip(W + .9, .85, 4, 0, 2.2, -.5, '#14507a', .45); dish(k, 2.2, 2.7, -.6);
    for (const x of [-2.5, 2.5]) { k.box(1.7, 1.3, .1, x, .7, 1.75, '#6b4423'); k.box(1.55, 1.15, .06, x, .78, 1.8, '#c9a26b'); for (let i = 0; i < 6; i++) k.box(.36, .42, .03, x - .48 + (i % 3) * .48, .84 + Math.floor(i / 3) * .52, 1.85, ['#fff', '#fde68a', '#bfdbfe', '#fecaca', '#bbf7d0'][i % 5]); for (const s of [-.75, .75]) k.box(.09, .72, .09, x + s, 0, 1.75, '#6b4423'); }
    return 2.65;
  },
  gist(k) {
    k.box(6.6, .08, 4.2, 0, 0, 0, '#c08a5a'); k.cyl(.32, .6, 2.4, 0, 0, -1, '#5d4128', 8); for (const [x, y, z, r] of [[0, 3.6, -1, 1.7], [-1.4, 3.1, -.7, 1.15], [1.4, 3.2, -1.2, 1.25], [.2, 4.5, -1.1, 1.1]]) k.rock(r, x, y, z, y > 4 ? '#3f8f3a' : '#2f7a34', 1.15, .8, 1.05, x + 3);
    k.cyl(1.35, 1.35, .42, 0, .08, -1, '#e2d3b0', 14); k.cyl(1.4, 1.4, .08, 0, .5, -1, '#8f4a2c', 14);
    for (const s of [-1, 1]) { k.box(1.9, .1, .45, s * 2.2, .44, .3, '#1f7a4d', 0, 0, s * .35); k.box(.12, .44, .4, s * 2.8, 0, .3 - s * .2, '#6b7280'); k.box(.12, .44, .4, s * 1.6, 0, .3 + s * .2, '#6b7280'); umbrella(k, s * 2.6, 1.6, s < 0 ? '#f5b80e' : '#7c3aed', 2.0, 1); k.box(.8, .7, .5, s * 2.6, .08, 1.6, s < 0 ? '#f5b80e' : '#7c3aed'); }
    return 2.7;
  },
  // Shopping plaza: two floors of shops with coloured shutters, a balcony and a tank on the roof.
  empire(k) { return B.plaza(k, '#f3ead6', '#7c3aed', ['#dc2626', '#0e7490', '#f59e0b', '#15803d']); },
  plaza(k, wall, trim, cols) {
    const W = 6.8, H = 3.9; k.box(W, H, 3.5, 0, 0, -.45, wall); k.box(W + .3, .16, 4.5, 0, 1.95, .1, CONC); k.box(W + .3, .5, 3.9, 0, H - .1, -.4, trim); k.box(W - .3, .1, 3.4, 0, H + .4, -.4, '#b8b2a3');
    cols.forEach((c, i) => { const x = -2.52 + i * 1.68; if (i === 1) { k.box(1.35, 1.35, .06, x, .05, 1.32, '#1c222b'); for (let g = 0; g < 6; g++) k.box(.18, .3, .1, x - .45 + (g % 3) * .4, .2 + Math.floor(g / 3) * .55, 1.38, ['#f43f5e', '#facc15', '#38bdf8'][g % 3]); } else shutter(k, x, .05, 1.34, 1.35, c); k.box(1.5, .34, .12, x, 1.52, 1.42, c); k.box(1.1, .1, .04, x, 1.64, 1.5, '#fffbeb'); win(k, x, 2.55, 1.32, .8, .75); });
    blocks(k, W + .2, 0, 2.1, 2.28, trim); for (let i = 0; i < 5; i++) k.box(.14, 1.95, .14, -3.35 + i * 1.675, 0, 2.2, FRAME); tank(k, 2.3, H + .45, -1.2, .6); dish(k, -2.4, H + .5, -.6); genset(k, -3.0, 1.9); return H + .85;
  },
  // Lagos Story: Eko skyline towers in glass with a danfo stripe.
  lagos(k) {
    k.box(6.8, .8, 4, 0, 0, -.1, '#1f2937'); k.box(2.2, 8.4, 2.4, -.2, .8, -.7, '#2f6f95'); k.box(1.9, 5.6, 2.2, -2.3, .8, -.5, '#c9b48a'); k.box(1.9, 6.6, 2.2, 2.1, .8, -.6, '#8fa8b5');
    for (let y = 0; y < 13; y++) k.box(2.26, .06, 2.46, -.2, 1.3 + y * .6, -.7, '#dbe8ef'); for (let y = 0; y < 8; y++) { k.box(1.94, .24, 2.24, -2.3, 1.4 + y * .64, -.5, '#33566b'); } for (let y = 0; y < 9; y++) k.box(1.94, .3, 2.24, 2.1, 1.35 + y * .66, -.6, '#24455c');
    k.box(.1, 1.6, .1, -.2, 9.2, -.7, '#e5e7eb'); k.ball(.12, -.2, 10.85, -.7, '#ef4444', 1, 1, 1, 8); k.box(6.9, .5, .2, 0, .3, 1.95, '#f5b80e'); k.box(6.9, .1, .22, 0, .42, 1.96, '#15181d'); k.box(6.9, .1, .22, 0, .6, 1.96, '#15181d'); k.box(1.5, .3, .3, 0, 0, 2.0, '#0b1220'); return 1.35;
  },
  arcade(k) {
    const W = 6.4; k.box(W, 3.1, 3.4, 0, 0, -.4, '#3b1d6e'); k.box(W + .3, .35, 3.7, 0, 3.0, -.4, '#e11d74'); k.box(2.6, 1.5, .08, 0, .05, 1.32, '#0ea5e9'); k.box(.06, 1.5, .1, 0, .05, 1.35, '#e0f2fe');
    for (const s of [-1, 1]) { k.box(1.35, 1.7, .1, s * 2.2, .55, 1.32, '#0f172a'); for (let i = 0; i < 12; i++) k.box(.24, .24, .06, s * 2.2 - .42 + (i % 4) * .28, .75 + Math.floor(i / 4) * .42, 1.4, ['#f43f5e', '#facc15', '#22d3ee', '#4ade80'][(i * 7 + s) & 3]); }
    for (let i = 0; i < 14; i++) k.ball(.09, -3 + i * .46, 3.18, 1.5, i % 2 ? '#fde047' : '#f9a8d4', 1, 1, 1, 7); k.cyl(.12, .12, 1.0, 1.9, 3.35, -.2, '#15181d', 8); k.ball(.42, 1.9, 4.6, -.2, '#ef4444'); k.box(1.3, .35, 1, 1.9, 3.35, -.2, '#111827'); return 2.35;
  },
  // Residential and street shops used for local spots and the far streets.
  duplex(k, wall = '#f6e7c8', roof = '#23507a') {
    const W = 5.6; k.box(W, 3.6, 3, 0, 0, -.7, wall); k.box(2.2, 3.6, .8, -1.4, 0, 1.0, wall); k.hip(W + .9, 1.2, 4.4, 0, 3.6, -.5, roof, .3); k.box(3.0, .14, 1.1, 1.2, 1.8, 1.2, CONC); blocks(k, 3, 1.2, 1.94, 1.7, '#e5d3a8'); for (const x of [.1, 2.5]) k.cyl(.12, .12, 1.8, x, 0, 1.6, FRAME, 10);
    win(k, -1.4, .7, 1.42, .9, .8); win(k, -1.4, 2.4, 1.42, .9, .8); win(k, 1.9, 2.4, .82, .8, .8); win(k, .6, 2.4, .82, .6, .8); k.box(.9, 1.6, .08, 1.3, 0, .82, DOOR); dish(k, 2.4, 3.9, -.6);
    return 2.0;
  },
  bungalow(k, wall = '#e9c9a0', roof = '#9b3d22') { const W = 6.4; k.box(W, 1.9, 3.2, 0, 0, -.5, wall); k.box(W + .05, .45, 3.25, 0, 0, -.5, '#8a5a3c'); k.gable(W + .8, 1.15, 4.4, 0, 1.9, -.2, roof); for (const x of [-2.5, -1, 1, 2.5]) win(k, x, .75, 1.12, .6, .7); k.box(.85, 1.6, .08, 0, 0, 1.13, DOOR); for (const x of [-3, -1, 1, 3]) k.box(.13, 1.9, .13, x, 0, 1.8, FRAME); k.box(W, .1, .9, 0, 0, 1.55, CONC); return 2.1; },
  storey(k, wall = '#d6e3d0', trim = '#0e7490') { return B.plaza(k, wall, trim, ['#0e7490', '#b45309', '#be123c', '#1d4ed8']); },
  mosque(k) { k.box(5.2, 2.5, 3.4, 0, 0, -.4, '#f7f3e8'); k.box(5.4, .22, 3.6, 0, 2.5, -.4, '#1f7a4d'); k.cyl(1.15, 1.2, .5, 0, 2.7, -.4, '#f7f3e8', 16); k.dome(1.2, 0, 3.2, -.4, '#1f7a4d', 1.05); k.box(.05, .5, .05, 0, 4.4, -.4, '#eab308'); for (const s of [-1, 1]) { k.cyl(.28, .34, 5, s * 2.8, 0, .9, '#f7f3e8', 10); k.cyl(.42, .42, .14, s * 2.8, 3.9, .9, '#1f7a4d', 10); k.cone(.34, .9, s * 2.8, 5, .9, '#1f7a4d', 10); } for (const x of [-1.6, 0, 1.6]) { k.box(.8, 1.4, .08, x, .05, 1.32, '#14532d'); k.cyl(.4, .4, .08, x, 1.41, 1.32, '#14532d', 14, { rx: Math.PI / 2 }); } return 2.2; },
  church(k) { k.box(4, 2.7, 3.8, .3, 0, -.4, '#f3e6d2'); k.gable(4.4, 1.6, 4.4, .3, 2.7, -.4, '#23507a'); k.box(1.4, 5, 1.4, -2.1, 0, .6, '#f3e6d2'); k.cone(1.15, 1.7, -2.1, 5, .6, '#23507a', 4); k.box(.08, .8, .08, -2.1, 6.6, .6, '#fff'); k.box(.4, .08, .08, -2.1, 7.05, .6, '#fff'); for (const x of [-.5, .5, 1.5]) win(k, x, .9, 1.52, .4, 1.1, false); k.box(.8, 1.7, .08, -2.1, 0, 1.32, DOOR); return 2.2; },
  // Uncompleted building: bare blocks, open floors, iron rods pointing at the sky.
  uncompleted(k) { const g = '#a9a294'; k.box(6, .16, 3.8, 0, 0, -.2, g); for (const y of [0, 1.7]) { for (let i = 0; i < 4; i++) for (const z of [-1.9, 1.4]) k.box(.24, 1.7, .24, -2.8 + i * 1.87, y, z, '#8f887a'); k.box(6.2, .16, 3.8, 0, y + 1.6, -.2, g); } k.box(2.2, 1.5, .18, -1.8, .1, 1.4, '#b9b1a1'); k.box(1.6, .9, .18, 2, .1, 1.4, '#b9b1a1'); k.box(5.8, 1.2, .18, 0, 1.8, -1.9, '#b9b1a1'); for (let i = 0; i < 4; i++) for (const [a, b] of [[-.07, 0], [.07, .05]]) k.box(.03, .9, .03, -2.8 + i * 1.87 + a, 3.4, 1.4 + b, '#7c4a2d'); k.box(.08, 2.6, .08, 2.6, 0, 1.9, '#a67c4e', 0, .12); k.rock(.7, -2.6, .05, 2.1, '#d6b27a', 1.3, .5, .8, 4); return 2.4; },
  filling(k) { k.box(7, .06, 4.4, 0, 0, 0, '#83878d'); for (const x of [-2.4, 2.4]) k.box(.34, 2.9, .34, x, 0, .5, '#f8fafc'); k.box(6.8, .5, 3, 0, 2.9, .5, '#16803c'); k.box(6.84, .14, 3.04, 0, 3.08, .5, '#fbbf24'); for (const x of [-1.4, 1.4]) { k.box(.6, 1.3, .45, x, .1, .5, '#f8fafc'); k.box(.5, .3, .5, x, 1.0, .5, '#0f172a'); k.box(1.3, .12, .9, x, 0, .5, '#d6d3d1'); } k.box(4, 2, 1.3, 0, 0, -1.5, '#f1f5f9'); k.box(2.6, 1, .06, 0, .7, -.83, GLASS); return 3.35; },
};
const SPOT_STYLES = [k => B.storey(k), k => B.bungalow(k), k => B.plaza(k, '#f9dcc4', '#be123c', ['#15803d', '#7c3aed', '#0e7490', '#dc2626']), k => B.duplex(k, '#f3dfa6', '#1f7a4d')];
const GK_STYLE = {
  hostel_a: k => B.hostel(k, '#e7dfcc', '#a8532f', 4), girls_hostel: k => B.hostel(k, '#f1d9d3', '#a03a5a', 4), hostel_b: k => B.hostel(k, '#e3d3a8', '#b07a35', 4), new_boys: k => B.hostel(k, '#d9dfcf', '#2f6b4f', 4),
  old_boys: k => B.bungalow(k, '#efe6d2', '#3f8f5a'), bosso_hostel_1: k => B.bungalow(k, '#f0dcc0', '#9b3d22'), bosso_hostel_2: k => B.bungalow(k, '#dfe6e0', '#23507a'), seet: k => B.lecture(k), sict: k => B.library(k), auwal_lib: k => B.library(k), kfff_street: k => B.hustle(k),
  mm_castle: k => { // the Castle lodge: three gated floors with battlements and corner towers
    const W = 6.4, fh = 1.5, H = 3 * fh; k.box(W, H, D, 0, 0, 0, '#7a93a8'); k.box(W + .2, .2, D + .2, 0, H, 0, '#e5e7eb');
    for (let f = 0; f < 3; f++) { const y = f * fh; k.box(W, .1, 1, 0, y + .02, F + .5, CONC); k.box(W, .06, .05, 0, y + .62, F + 1, '#d1d5db'); for (let i = 0; i < 6; i++) { const x = -W / 2 + (i + .5) * W / 6; k.box(.56, 1, .05, x, y + .12, F + .04, '#273443'); for (let q = -2; q <= 2; q++) k.box(.03, 1, .03, x + q * .1, y + .12, F + .12, '#9aa3ad'); } }
    for (let q = -6; q <= 6; q++) k.box(.3, .28, .3, q * .5, H + .2, F + .05, '#e5e7eb');
    for (const x of [-W / 2, W / 2]) { k.box(.9, H + .9, .9, x, 0, F - .3, '#6a8196'); for (const dx of [-.3, 0, .3]) k.box(.22, .24, .22, x + dx, H + .9, F - .3, '#e5e7eb'); }
    return H + 1.4; },
  comedy_super: k => B.plaza(k, '#fff3df', '#dc2626', ['#dc2626', '#0e7490', '#f59e0b', '#15803d']), senate: k => B.library(k), search_fm: k => { const y = B.storey(k, '#e8eef4', '#7c3aed'); k.box(.12, 5, .12, 1.2, 4.2, -.8, '#dc2626'); for (let i = 0; i < 4; i++) k.box(.7 - i * .12, .06, .06, 1.2, 5 + i, -.8, '#f8fafc'); return y; },
};
// Local spots get a building that fits what you do there.
const BY_LABEL = [[/try |lunch|canteen|buka|suya|amala|fish|plate/i, 'food'], [/stud|read|lecture|past-q|lesson/i, 'library'], [/market|bargain|stall|trader|haggle/i, 'hustle'], [/night|gist|beach|football|ferry|rooftop/i, 'linkup']];

/** Geometry for one named town building. Returns { geo, signY } */
export function townBuilding(b, index) {
  const k = new Kit(), fit = b.kind === 'spot' && BY_LABEL.find(([re]) => re.test(b.label || ''));
  const kind = b.kind === 'spot' ? (fit ? B[fit[1]] : SPOT_STYLES[index % SPOT_STYLES.length]) : GK_STYLE[b.key] || B[b.key] || SPOT_STYLES[index % SPOT_STYLES.length];
  const signY = kind(k); return { geo: k.geometry(), signY };
}
/** The far streets: eight ordinary Nigerian building types, drawn as instances. north adds the mosque, south the church. */
export function streetSet(north) {
  const list = [k => B.duplex(k), k => B.bungalow(k), k => B.storey(k), k => (north ? B.mosque(k) : B.church(k)), k => B.uncompleted(k), k => B.bungalow(k, '#d8e2ea', '#23507a'), k => B.filling(k), k => B.duplex(k, '#e8c7b0', '#7c2d12')];
  return list.map(f => { const k = new Kit(); f(k); return k.geometry(); });
}

/* ---------- vehicles (face +z) ---------- */
function danfoInto(k, x, y, z, s = 1) {
  const bx = (w, h, d, a, b, c, col) => k.box(w * s, h * s, d * s, x + a * s, y + b * s, z + c * s, col), Y = '#f5b80e', K0 = '#15181d';
  bx(1.75, 1.15, 4.1, 0, .42, 0, Y); bx(1.62, .75, 3.7, 0, 1.55, -.12, Y); bx(1.5, .1, 3.4, 0, 2.3, -.14, '#d99e06');
  for (const h of [.86, 1.1]) bx(1.79, .11, 4.14, 0, h, 0, K0);
  bx(1.4, .62, .06, 0, 1.6, 1.74, '#9cc7dc'); bx(1.3, .5, .06, 0, 1.65, -1.98, '#38505f');
  for (const sd of [-1, 1]) { for (let i = 0; i < 4; i++) bx(.05, .5, .68, sd * .82, 1.64, 1.2 - i * .86, i === 1 && sd > 0 ? '#1b2430' : '#4a6677'); bx(.28, .22, .06, sd * .6, .72, 2.07, '#fff7d6'); bx(.2, .26, .06, sd * .68, .72, -2.07, '#b91c1c'); }
  bx(1.8, .2, .14, 0, .4, 2.08, '#3f454d'); bx(1.8, .2, .14, 0, .4, -2.08, '#3f454d');
  for (const sd of [-1, 1]) bx(.05, .16, 2.4, sd * .66, 2.4, -.3, '#7b8189'); bx(.8, .35, .7, .1, 2.42, -.7, '#8a5a2b'); bx(.6, .3, .8, -.2, 2.42, .2, '#1d4ed8');
  for (const sd of [-1, 1]) for (const f of [-1, 1]) k.wheel(.36 * s, .24 * s, x + sd * .82 * s, y + .36 * s, z + f * 1.3 * s);
}
function kekeInto(k) {
  const Y = '#f5b80e', G = '#15803d'; k.box(1.25, .5, 1.5, 0, .35, -.5, Y); k.box(.95, .6, .7, 0, .35, .75, Y); k.box(1.27, .14, 1.52, 0, .5, -.5, G); k.box(1.2, .3, .5, 0, .85, -.7, '#7f1d1d'); k.box(1.2, .55, .12, 0, 1.1, -1.05, '#7f1d1d');
  for (const [x, z] of [[-.56, .75], [.56, .75], [-.56, -1.15], [.56, -1.15]]) k.box(.06, 1.15, .06, x, .9, z, '#3f454d'); k.box(1.35, .16, 2.3, 0, 1.98, -.2, Y); k.box(1.2, .1, 2.0, 0, 2.12, -.2, '#d99e06'); k.box(1.0, .55, .05, 0, 1.4, .92, '#9cc7dc'); k.ball(.12, 0, .8, 1.12, '#fff7d6', 1, 1, .5, 8);
  k.box(.4, .55, .26, 0, .95, .2, '#0e7490'); k.ball(.17, 0, 1.66, .2, '#6b3f1d', 1, 1.1, 1, 8); k.box(.8, .05, .05, 0, 1.08, .6, '#15181d'); k.wheel(.27, .14, 0, .27, 1.02); k.wheel(.27, .16, -.58, .27, -.85); k.wheel(.27, .16, .58, .27, -.85);
}
let VGEO = null;
export function vehicleGeo(kind) { if (!VGEO) { const d = new Kit(), q = new Kit(); danfoInto(d, 0, 0, 0, 1); kekeInto(q); VGEO = { danfo: d.geometry(), keke: q.geometry() }; } return VGEO[kind]; }

/* ---------- landmarks: one real shape per kind of place, instead of the same pole everywhere ---------- */
const LM = [
  [/rock|hill|peak|plateau|paint/i, 'rock'], [/fall|spring/i, 'falls'], [/bridge|interchange/i, 'bridge'], [/lake|beach|lagoon|water|river|jetty|confluence|wetland|fishing/i, 'water'],
  [/market|mill|gadget/i, 'market'], [/benin|bronze|carnival|museum|freedom|arewa/i, 'mask'], [/minaret|palace|old city/i, 'minaret'], [/wildlife|reserve/i, 'elephant'], [/grove|canopy|conservation/i, 'tree'], [/stadium/i, 'ball'], [/tower|skyline|tech|park/i, 'tower'],
];
export const landmarkKind = name => (LM.find(([re]) => re.test(name || '')) || [0, name ? 'tower' : 'gate'])[1];
export function landmarkGeo(name) {
  const kind = landmarkKind(name), k = new Kit(), plinth = (r = 1.6, h = .35) => { k.cyl(r, r + .15, h, 0, 0, 0, '#8f4a2c', 24); k.cyl(r - .12, r - .12, .08, 0, h, 0, '#e2d3b0', 24); return h + .08; };
  if (kind === 'rock') { k.rock(1.9, 0, .9, -.4, '#7d766c', 1.05, 1.95, .9, 2); k.rock(1.05, 1.35, .4, .35, '#8d857a', 1, 1, .9, 5); k.rock(.9, -1.45, .35, .3, '#6f685f', 1.1, .8, .9, 8); for (let i = 0; i < 4; i++) k.box(.13, 2.0 - i * .25, .05, -.7 + i * .42, .9 + i * .1, 1.18 - Math.abs(i - 1.5) * .12, '#d3cabb', -.18); k.rock(.5, .6, .2, 1.3, '#4d8a3a', 1.4, .6, .8, 3); }
  else if (kind === 'falls') { k.rock(1.9, 0, .8, -.7, '#6f6a5f', 1.25, 1.25, .7, 3); k.rock(1.1, -1.5, .8, 0, '#7d776b', .8, 1.5, .8, 6); k.rock(1.1, 1.5, .8, 0, '#7d776b', .8, 1.35, .8, 9); k.box(1.7, 2.7, .3, 0, .1, .55, '#bfe6f5', -.12); k.box(.3, 2.7, .1, -.45, .1, .75, '#ffffff', -.12); k.box(.24, 2.6, .1, .4, .1, .74, '#ffffff', -.12); k.cyl(1.8, 1.9, .16, 0, 0, 1.1, '#4aa3c7', 20); for (let i = 0; i < 6; i++) k.ball(.24, -1 + i * .4, .18, 1.0 + (i % 2) * .22, '#f4fbff', 1.2, .6, 1, 7); }
  else if (kind === 'bridge') { k.cyl(2.6, 2.6, .1, 0, 0, 0, '#3f86ab', 28); for (const s of [-1, 1]) { k.box(.28, 4.4, .28, s * 1.1, 0, -.45, '#e8e2d4'); k.box(.28, 4.4, .28, s * 1.1, 0, .45, '#e8e2d4'); k.box(.3, .24, 1.2, s * 1.1, 3.9, 0, '#e8e2d4'); for (let i = 1; i < 5; i++) for (const z of [-.45, .45]) { const L = Math.hypot(i * .5, 3.1 - i * .35); k.box(.035, L, .035, s * (1.1 + i * .25), 1.1, z, '#f8fafc', 0, s * Math.atan2(i * .5, 3.1 - i * .35)); } } k.box(5.2, .2, 1.1, 0, 1.0, 0, '#4b5563'); k.box(5.2, .16, .06, 0, 1.2, .52, '#f5b80e'); k.box(5.2, .16, .06, 0, 1.2, -.52, '#f5b80e'); for (const x of [-2.4, 2.4]) k.box(.35, 1, .9, x, 0, 0, '#c9c3b4'); }
  else if (kind === 'water') { k.cyl(2.7, 2.8, .1, 0, 0, 0, '#d9c08a', 30); k.cyl(2.35, 2.35, .1, 0, .03, 0, '#3f93b8', 30); k.cyl(1.4, 1.4, .1, -.3, .05, -.3, '#5fb0d0', 24); for (const [x, z, c, r] of [[-.4, .5, '#8a4b23', .3], [.7, -.7, '#1f7a4d', -.5]]) { k.ball(.5, x, .28, z, c, 2.3, .45, .62, 10); k.box(1.4, .06, .34, x, .36, z, '#3a2414', 0, 0, r * .2); k.box(.32, .5, .22, x + .2, .4, z, '#f5b80e'); k.ball(.15, x + .2, 1.05, z, '#6b3f1d', 1, 1.1, 1, 8); k.cone(.32, .16, x + .2, 1.16, z, '#e3c27a', 10); k.box(.04, 1.7, .04, x - .1, .3, z + .2, '#6b4423', .2, .5); } k.cyl(.1, .16, 2.6, 1.8, .1, 1.0, '#8a6a43', 7); for (let i = 0; i < 7; i++) k.box(1.3, .05, .3, 1.8 + Math.cos(i * .9) * .6, 2.6, 1 + Math.sin(i * .9) * .6, '#2f8a3a', 0, -.35 * 0, -i * .9); }
  else if (kind === 'market') { plinth(1.9, .2); const cs = ['#dc2626', '#f5b80e', '#1f7a4d', '#1d4ed8', '#be185d']; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; k.cyl(.05, .05, 2.6, Math.cos(a) * 1.2, .2, Math.sin(a) * 1.2, '#e5e7eb', 6); k.cone(1.0, .5, Math.cos(a) * 1.2, 2.6, Math.sin(a) * 1.2, cs[i], 8); k.cyl(.36, .26, .4, Math.cos(a + .6) * 1.1, .28, Math.sin(a + .6) * 1.1, '#c08a3e', 10); k.ball(.3, Math.cos(a + .6) * 1.1, .72, Math.sin(a + .6) * 1.1, cs[(i + 2) % 5], 1, .7, 1, 9); } k.cyl(.07, .07, 3.9, 0, .2, 0, '#e5e7eb', 6); k.cone(1.3, .7, 0, 3.8, 0, '#f5b80e', 8); }
  else if (kind === 'minaret') { plinth(1.9, .3); const m = '#b9835a'; k.cyl(1.2, 1.55, 1.7, 0, .3, 0, m, 4, { flat: true, ry: Math.PI / 4 }); k.cyl(.9, 1.15, 1.6, 0, 2, 0, '#c48f65', 4, { flat: true, ry: Math.PI / 4 }); k.cyl(.6, .82, 1.4, 0, 3.6, 0, m, 4, { flat: true, ry: Math.PI / 4 }); for (const [y, r] of [[2, .88], [3.6, .64], [5, .42]]) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cone(.16, .55, a * r, y, b * r, '#d6a47b', 6); for (let i = 0; i < 5; i++) for (const s of [-.35, .35]) k.box(.09, .09, .3, s, .7 + i * .75, 1.05 - i * .14, '#5a3a22'); k.box(.55, .95, .1, 0, .35, 1.06, '#4a2e1c', -.13); }
  else if (kind === 'mask') { const y = plinth(1.5, .8), c = '#9a6a2f', d = '#6f4a1e'; k.cyl(.62, .8, .9, 0, y, 0, c, 14); for (let i = 0; i < 5; i++) k.cyl(.68 - i * .012, .7 - i * .012, .09, 0, y + .12 + i * .17, 0, '#c2413a', 14); k.ball(.78, 0, y + 1.65, 0, c, .92, 1.15, .95, 16); k.cyl(.8, .74, .7, 0, y + 2.1, 0, '#c2413a', 14); for (let i = 0; i < 12; i++) k.ball(.09, Math.cos(i * .524) * .8, y + 2.25, Math.sin(i * .524) * .8, '#e8b45a', 1, 1, 1, 6); for (const s of [-1, 1]) { k.ball(.15, s * .28, y + 1.8, .66, '#f0e2c0', 1.3, .7, .6, 8); k.ball(.08, s * .28, y + 1.8, .75, '#1c1410', 1, 1, .6, 6); k.box(.1, 1.1, .1, s * .82, y + .9, .1, '#e8b45a'); } k.box(.18, .5, .24, 0, y + 1.35, .7, d); k.box(.42, .13, .12, 0, y + 1.12, .66, '#5a3215'); k.cone(.16, .6, 0, y + 2.8, 0, '#e8b45a', 8); }
  else if (kind === 'elephant') { const y = plinth(1.8, .45), c = '#7f868e'; k.ball(.95, 0, y + 1.5, -.25, c, .9, .85, 1.3, 14); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl(.24, .27, 1.1, a * .45, y, -.25 + b * .7, c, 9); k.ball(.6, 0, y + 2.0, 1.1, c, 1, 1.05, .95, 12); for (const s of [-1, 1]) { k.ball(.55, s * .72, y + 2.05, .85, '#727981', .35, 1.05, .85, 10); k.cone(.09, .6, s * .28, y + 1.35, 1.6, '#f5efe2', 7); k.ball(.06, s * .34, y + 2.2, 1.6, '#111', 1, 1, 1, 6); } for (let i = 0; i < 6; i++) k.ball(.2 - i * .018, 0, y + 1.75 - i * .27, 1.68 + Math.sin(i * .6) * .14, c, 1, 1, 1, 8); }
  else if (kind === 'tree') { k.cyl(.55, .95, 3, 0, 0, 0, '#6b4a2e', 10); for (let i = 0; i < 6; i++) k.box(.22, .9, .75, Math.cos(i * 1.05) * .8, 0, Math.sin(i * 1.05) * .8, '#5d4128', 0, 0, -i * 1.05 + 1.57); for (const [x, y, z, r] of [[0, 4.6, 0, 2.0], [-1.7, 3.8, .3, 1.3], [1.7, 3.9, -.3, 1.4], [.3, 3.9, 1.5, 1.2], [-.2, 4, -1.6, 1.2]]) k.rock(r, x, y, z, y > 4.3 ? '#4a9a3f' : '#357f35', 1.15, .75, 1.1, x + 5); }
  else if (kind === 'ball') { const y = plinth(1.5, .8); k.cyl(.35, .7, .5, 0, y, 0, '#eab308', 12); k.ball(1.05, 0, y + 1.45, 0, '#f8fafc', 1, 1, 1, 18); for (const [a, b] of [[0, .2], [1.25, -.1], [2.5, .3], [3.8, -.2], [5, .15]]) k.cyl(.3, .3, .08, Math.sin(a) * 1.0, y + 1.41 + b, Math.cos(a) * 1.0, '#15803d', 5, { rx: Math.PI / 2 * Math.cos(a), rz: -Math.PI / 2 * Math.sin(a) }); }
  else if (kind === 'tower') { const y = plinth(1.6, .5); k.cyl(.55, .95, 3.6, 0, y, 0, '#efe3c2', 8, { flat: true }); for (let i = 0; i < 4; i++) k.box(.3, .5, 1.75 - i * .2, 0, y + .45 + i * .85, 0, '#2f4a5e'); k.cyl(1.1, .75, .4, 0, y + 3.6, 0, '#8f4a2c', 12); k.cyl(.7, .7, .6, 0, y + 4, 0, '#2f6f95', 12); k.cone(.95, .8, 0, y + 4.6, 0, '#1f7a4d', 12); k.box(.05, .8, .05, 0, y + 5.4, 0, '#e5e7eb'); }
  else { // home campus gate: twin pillars, arch and the open book of learning on top
    for (const s of [-1, 1]) { k.box(.75, 3.2, .75, s * 1.55, 0, 0, '#efe3c2'); k.box(.95, .3, .95, s * 1.55, 0, 0, '#8f4a2c'); k.box(.95, .22, .95, s * 1.55, 3.2, 0, '#8f4a2c'); k.box(.4, 2, .04, s * 1.55, .7, .39, '#1f7a4d'); }
    k.box(4.4, .75, .55, 0, 3.42, 0, '#1f7a4d'); k.box(4.5, .1, .62, 0, 4.17, 0, '#f5b80e'); k.box(4.5, .1, .62, 0, 3.36, 0, '#f5b80e'); for (const s of [-1, 1]) k.box(.95, .1, .75, s * .45, 4.5, 0, '#fffdf5', 0, s * .28); k.box(.1, .45, .4, 0, 4.2, 0, '#8f4a2c'); }
  return { geo: k.geometry(), kind };
}

/* ---------- street furniture ---------- */
export function nepaPole() { const k = new Kit(); k.cyl(.09, .13, 5.6, 0, 0, 0, '#8b8578', 7); k.box(1.7, .1, .1, 0, 5.1, 0, '#6b4a2e'); for (const x of [-.75, 0, .75]) k.cyl(.05, .06, .18, x, 5.2, 0, '#e5e7eb', 6); return k.geometry(); }
export function transformer() { const k = new Kit(); for (const x of [-.7, .7]) k.cyl(.1, .13, 4.2, x, 0, 0, '#8b8578', 7); k.box(1.8, .12, .8, 0, 2.3, 0, '#6b7280'); k.box(1.05, 1.0, .7, 0, 2.42, 0, '#5f7a6c'); for (let i = 0; i < 5; i++) k.box(.06, .8, .86, -.4 + i * .2, 2.5, 0, '#4b6357'); for (const x of [-.3, 0, .3]) k.cyl(.05, .07, .3, x, 3.42, 0, '#a8502e', 6); return k.geometry(); }

/** Catenary wires between poles along one straight road. */
export function wires(points, y = 5.35) {
  const pos = []; for (let i = 0; i + 1 < points.length; i++) for (const off of [-.75, 0, .75]) { const a = points[i], b = points[i + 1], n = 6, ax = a.dir === 'x'; for (let s = 0; s < n; s++) for (const t of [s / n, (s + 1) / n]) pos.push(a.x + (b.x - a.x) * t + (ax ? 0 : off), y - .55 * 4 * t * (1 - t) - (off ? 0 : .06), a.z + (b.z - a.z) * t + (ax ? off : 0)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}

/** Board text drawn on a canvas. style: 'shop' (painted signboard) or 'billboard'. */
export function signTexture(text, color, style = 'shop', sub = '') {
  const c = document.createElement('canvas'); c.width = 512; c.height = style === 'shop' ? 96 : 256; const g = c.getContext('2d'), H = c.height;
  g.fillStyle = color; g.fillRect(0, 0, 512, H);
  if (style === 'shop') { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, H - 14, 512, 14); g.strokeStyle = '#fffbeb'; g.lineWidth = 6; g.strokeRect(5, 5, 502, H - 10); }
  else { g.fillStyle = '#15181d'; g.fillRect(0, H - 46, 512, 14); g.fillRect(0, H - 22, 512, 10); }
  let size = style === 'shop' ? 56 : 82; const lines = style === 'shop' ? [text] : text.split('\n'); g.textAlign = 'center'; g.textBaseline = 'middle';
  const font = s => `900 ${s}px "Arial Black","Bricolage Grotesque",Impact,system-ui,sans-serif`;
  do { g.font = font(size); size -= 3; } while (Math.max(...lines.map(l => g.measureText(l).width)) > 460 && size > 20);
  const light = new THREE.Color(color).getHSL({}).l > .6; g.fillStyle = light ? '#15181d' : '#fffbeb'; const lh = size + 14, y0 = (style === 'shop' ? H / 2 - 2 : (H - 50) / 2 - (sub ? 14 : 0)) - (lines.length - 1) * lh / 2;
  lines.forEach((l, i) => g.fillText(l, 256, y0 + i * lh)); if (sub) { g.font = '700 26px system-ui,sans-serif'; g.fillText(sub, 256, H - 70); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export const BILLBOARDS = [['READ SMALL,\nPASS BIG', '#f5b80e', ''], ['NO GREE\nFOR CARRYOVER', '#15803d', ''], ['LIGHT DEY?\nCHARGE & READ', '#be123c', ''], ['PAST QUESTIONS\nNO DEY LIE', '#1d4ed8', '']];

/** Soft speckled ground so grass and laterite do not look like flat paint. */
export function groundTexture(base, dark, laterite) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  const blob = (x, y, rad, col, al) => { for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { const X = x + ox, Y = y + oy; if (X < -rad || Y < -rad || X > 512 + rad || Y > 512 + rad) continue; const q = g.createRadialGradient(X, Y, 0, X, Y, rad); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = al; g.fillStyle = q; g.fillRect(X - rad, Y - rad, rad * 2, rad * 2); } g.globalAlpha = 1; };
  for (let i = 0; i < 26; i++) blob(r() * 512, r() * 512, 40 + r() * 80, dark, .55); for (let i = 0; i < 9; i++) blob(r() * 512, r() * 512, 26 + r() * 46, laterite, .6);
  for (let i = 0; i < 5200; i++) { g.globalAlpha = .1 + r() * .2; g.fillStyle = r() < .5 ? '#1e2a12' : '#e9e6a8'; g.fillRect(r() * 512, r() * 512, 1.4, 2 + r() * 4); } g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

/* ---------- what people wear: attached to the skeleton so it moves with them ---------- */
export function dress(model, style, color, accent) {
  model.updateMatrixWorld(true); let head = null, hips = null, back = null; model.traverse(o => { if (o.name === 'Head') head = o; if (o.name === 'pelvis') hips = o; if (o.name === 'spine_03') back = o; });
  const put = (bone, k, cast = true) => { if (!bone) return; const m = new THREE.Mesh(k.geometry(), kitMaterial({ side: THREE.DoubleSide })); m.castShadow = cast; m.frustumCulled = false; const inv = new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(model.matrixWorld); m.applyMatrix4(inv); bone.add(m); };
  const h = new THREE.Vector3(), root = new THREE.Matrix4().copy(model.matrixWorld).invert(); if (head) h.setFromMatrixPosition(head.matrixWorld).applyMatrix4(root); const p = new THREE.Vector3(); if (hips) p.setFromMatrixPosition(hips.matrixWorld).applyMatrix4(root);
  const top = h.y + .2, k = new Kit();
  if (style === 'gele') { k.cyl(.27, .15, .22, h.x, top - .1, h.z, color, 12, { rx: -.2 }); k.ball(.24, h.x, top + .12, h.z - .04, color, 1.25, .5, 1, 10); k.ball(.13, h.x + .2, top + .16, h.z, accent, 1.2, .8, .7, 8); put(head, k); }
  else if (style === 'fila') { k.cyl(.125, .14, .15, h.x, top - .07, h.z, color, 12); k.ball(.13, h.x + .05, top + .08, h.z, color, 1.1, .45, 1, 9); k.cyl(.143, .145, .035, h.x, top - .07, h.z, accent, 12); put(head, k); }
  else if (style === 'hijab') { k.ball(.2, h.x, h.y + .1, h.z - .04, color, 1, 1.15, .95, 12); k.cyl(.17, .36, .42, h.x, h.y - .36, h.z - .03, color, 12); put(head, k); const f = new Kit(); f.ball(.13, h.x, h.y + .1, h.z + .085, accent, .85, 1.05, .6, 10); put(head, f, false); }
  else if (style === 'cap') { k.dome(.145, h.x, top - .08, h.z, color, .95); k.box(.2, .025, .17, h.x, top - .075, h.z + .18, color); put(head, k); }
  else if (style === 'afro') { k.ball(.2, h.x, top - .02, h.z - .03, '#15100c', 1, .95, 1, 11); put(head, k); }
  if (style === 'gele' || style === 'hijab') { const s = new Kit(); s.cyl(.2, .34, .78, p.x, p.y - .72, p.z, style === 'gele' ? color : accent === '#8d5524' ? '#334155' : '#334155', 12); if (style === 'gele') for (let i = 0; i < 3; i++) s.cyl(.262 + (2 - i) * .036, .27 + (2 - i) * .036, .05, p.x, p.y - .6 + i * .2, p.z, accent, 12); put(hips, s); }
  if (style === 'backpack' || style === 'cap') { const b = new Kit(), q = new THREE.Vector3(); if (back) { q.setFromMatrixPosition(back.matrixWorld).applyMatrix4(root); b.box(.34, .46, .19, q.x, q.y - .24, q.z - .24, accent); b.box(.26, .2, .07, q.x, q.y - .2, q.z - .36, color); for (const s of [-1, 1]) b.box(.05, .42, .03, q.x + s * .13, q.y - .16, q.z + .15, accent); put(back, b); } }
}

// A fuller tree crown: overlapping clumps, darker underneath and lighter where the sun lands.
export function treeCrown(lite) {
  const k = new Kit(), clumps = lite ? [[0, 2.1, 0, 1.3, '#3f8f3a'], [.15, 2.85, .1, .8, '#57ab49']] : [[0, 2.15, 0, 1.15, '#3f8f3a'], [.75, 1.95, .3, .75, '#37822f'], [-.72, 2, -.25, .8, '#347a30'], [.1, 1.9, .8, .7, '#4a9c40'], [-.15, 1.95, -.8, .72, '#2f722b'], [.2, 2.85, .05, .72, '#57ab49']];
  for (const [x, y, z, rad, c] of clumps) k.ball(rad, x, y, z, c, 1, .82, 1, lite ? 7 : 8);
  return k.geometry();
}
