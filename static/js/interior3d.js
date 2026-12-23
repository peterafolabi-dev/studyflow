// Naija Life: walkable 3D interiors. A room is plain data (DEFS): its size, furniture models, people and "zones"
// (spots you press E at). To add a new building interior, add one entry to DEFS and one line in naija_game.js
// (INTERIOR_FOR); this module draws, moves and collides, and naija_game.js decides what each zone does.
// Furniture: KayKit Furniture Bits (CC0, Kay Lousberg). People: Quaternius Universal Animation Library (CC0).
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { clone as cloneSkinned } from './vendor/SkeletonUtils.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
const R = Math.PI / 2;

export const DEFS = {
  market: {
    title: 'Naija Market', view: 16, sign: '🛒 NAIJA MARKET', w: 22, d: 16, floor: ['#e7dcc0', '#d9ccaa'], wall: '#d4a85f', trim: '#7c4a03',
    door: { x: 11 }, spawn: { x: 11, z: 14 }, lights: [[6, 6], [16, 6], [6, 12], [16, 12]],
    props: [
      // back wall: tall shelves full of goods
      ...[3, 6.5, 10, 13.5, 17, 20.3].map(x => ({ m: 'shelf_B_large_decorated', x, z: 1.1, ry: 0, s: 1.5 })),
      // two aisles of shelves, browsable from both sides
      ...[4, 8, 12].map(x => ({ m: 'shelf_B_large_decorated', x, z: 5.6, ry: 0, s: 1.5 })),
      ...[4, 8, 12].map(x => ({ m: 'shelf_B_large_decorated', x, z: 8.6, ry: Math.PI, s: 1.5 })),
      // left wall chilled cabinets
      { m: 'cabinet_medium_decorated', x: 1.2, z: 4, ry: R, s: 1.5 }, { m: 'cabinet_medium_decorated', x: 1.2, z: 7, ry: R, s: 1.5 },
      // checkout counter (right side) with a stool
      { m: 'table_medium_long', x: 18, z: 7.5, ry: R, s: 1.6 }, { m: 'chair_stool', x: 19.6, z: 7.5, ry: 0, s: 1.3 },
      // market trader's table
      { m: 'table_medium', x: 18.2, z: 12.2, ry: 0, s: 1.6 }, { m: 'book_set', x: 18.2, z: 12.2, ry: 0, s: 1.4, y: 1.0, nosolid: 1 },
      { m: 'rug_rectangle_A', x: 11, z: 14.6, ry: 0, s: 1.6, nosolid: 1 }, { m: 'cactus_medium_A', x: 2, z: 14, ry: 0, s: 1.4 },
    ],
    zones: [
      { act: 'browse', x: 8, z: 7.1, r: 2.1, label: 'Pick up groceries', hint: 'Fill your basket from the shelves', color: '#a3e635' },
      { act: 'pay', x: 16.2, z: 7.5, r: 1.5, label: 'Checkout', hint: 'Pay for your basket with game cash', color: '#38bdf8' },
      { act: 'hustle', x: 16.4, z: 12.2, r: 1.5, label: 'Market hustle', hint: 'Trade at the stall (uses 1 move)', color: '#f5a524' },
      { act: 'exit', x: 11, z: 15.2, r: 1.5, label: 'Leave', hint: 'Back to the street', color: '#f87171' },
    ],
    people: [
      { role: 'cashier', x: 18.9, z: 6.4, face: Math.PI, look: { skin: '#8d5524', shirt: '#dc2626', pants: '#1f2937', hair: '#111111' } },
      { role: 'shopper', path: [[6, 7.1], [14, 7.1], [14, 10.6], [3, 10.6]], look: { skin: '#c68642', shirt: '#7c3aed', pants: '#374151', hair: '#1a1a1a' } },
      { role: 'shopper', path: [[15, 9.5], [15, 3.6], [5, 3.6], [5, 9.5]], look: { skin: '#a9713d', shirt: '#0d9488', pants: '#1f2937', hair: '#0a0a0a' } },
    ],
  },
  hostel: {
    title: 'Hostel room', view: 12, sign: '🛏️ YOUR HOSTEL ROOM', w: 14, d: 11, floor: ['#cbb892', '#bba781'], wall: '#9db7c9', trim: '#334155',
    door: { x: 7 }, spawn: { x: 7, z: 9.4 }, lights: [[4, 4], [10, 4], [7, 8]],
    props: [
      { m: 'bed_single_A', x: 2.4, z: 2.4, ry: 0, s: 1.7 }, { m: 'bed_single_B', x: 11.4, z: 2.4, ry: 0, s: 1.7 },
      { m: 'cabinet_medium', x: 6.4, z: 0.9, ry: 0, s: 1.5 }, { m: 'lamp_table', x: 6.4, z: 0.9, ry: 0, s: 1.2, y: 1.3, nosolid: 1 },
      { m: 'table_medium', x: 11.4, z: 7.2, ry: R, s: 1.5 }, { m: 'chair_A_wood', x: 10, z: 7.2, ry: R, s: 1.4 },
      { m: 'couch', x: 3.2, z: 7.6, ry: R, s: 1.6 }, { m: 'rug_rectangle_B', x: 4.6, z: 7.2, ry: 0, s: 1.7, nosolid: 1 },
      { m: 'pictureframe_large_A', x: 7, z: 0.35, ry: 0, s: 1.6, y: 2.0, nosolid: 1 }, { m: 'cactus_medium_A', x: 13, z: 9.6, ry: 0, s: 1.4 },
      { m: 'rug_rectangle_A', x: 7, z: 10.2, ry: 0, s: 1.4, nosolid: 1 },
    ],
    zones: [
      { act: 'sleep', bed: 1, x: 3.4, z: 4.0, r: 1.7, label: 'Sleep', hint: 'Rest on your bed (uses 1 move)', color: '#a78bfa' },
      { act: 'bag', x: 7.2, z: 2.2, r: 1.5, label: 'Open your bag', hint: 'See what you bought and eat food', color: '#a3e635' },
      { act: 'chat', x: 9.4, z: 5.0, r: 1.6, label: 'Talk to your roommate', hint: 'Make a friend', color: '#38bdf8' },
      { act: 'exit', x: 7, z: 10.2, r: 1.5, label: 'Leave', hint: 'Back to the street', color: '#f87171' },
    ],
    people: [
      { role: 'roommate', x: 10.2, z: 4.8, face: -R, look: { skin: '#6b3f1d', shirt: '#f59e0b', pants: '#1e3a8a', hair: '#0a0a0a' } },
    ],
  },
  // ---- Gidan Kwano places. Each is plain data, like the two above. 'gkact' zones run the building's own server action. ----
  supermarket: {
    title: 'Comedy Supermarket', view: 16, sign: '🛒 COMEDY SUPERMARKET', w: 22, d: 16, floor: ['#e8e4d8', '#d6d0bd'], wall: '#7fb6a4', trim: '#0f5132',
    door: { x: 11 }, spawn: { x: 11, z: 14 }, lights: [[6, 6], [16, 6], [6, 12], [16, 12]],
    props: [
      ...[3, 6.5, 10, 13.5, 17, 20.3].map(x => ({ m: 'shelf_B_large_decorated', x, z: 1.1, ry: 0, s: 1.5 })),
      ...[4, 8, 12].map(x => ({ m: 'shelf_B_large_decorated', x, z: 5.6, ry: 0, s: 1.5 })),
      ...[4, 8, 12].map(x => ({ m: 'shelf_B_large_decorated', x, z: 8.6, ry: Math.PI, s: 1.5 })),
      { m: 'cabinet_medium_decorated', x: 1.2, z: 4, ry: R, s: 1.5 }, { m: 'cabinet_medium_decorated', x: 1.2, z: 7, ry: R, s: 1.5 },
      { m: 'table_medium_long', x: 18, z: 7.5, ry: R, s: 1.6 }, { m: 'chair_stool', x: 19.6, z: 7.5, ry: 0, s: 1.3 },
      { m: 'table_low', x: 18.2, z: 12.4, ry: 0, s: 1.5 }, { m: 'chair_stool', x: 16.6, z: 12.4, ry: 0, s: 1.3 }, { m: 'chair_stool', x: 19.8, z: 12.4, ry: 0, s: 1.3 },
      { m: 'rug_rectangle_A', x: 11, z: 14.6, ry: 0, s: 1.6, nosolid: 1 }, { m: 'pictureframe_large_A', x: 11, z: 0.35, ry: 0, s: 1.8, y: 2.0, nosolid: 1 },
    ],
    zones: [
      { act: 'browse', x: 8, z: 7.1, r: 2.1, label: 'Pick up groceries', hint: 'Fill your basket from the shelves', color: '#a3e635' },
      { act: 'pay', x: 16.2, z: 7.5, r: 1.5, label: 'Checkout', hint: 'Pay for your basket with game cash', color: '#38bdf8' },
      { act: 'gkact', x: 16.4, z: 12.4, r: 1.6, label: 'Snack corner', hint: 'Buy a hot snack (₦2,500 and 1 move)', color: '#f5a524' },
      { act: 'exit', x: 11, z: 15.2, r: 1.5, label: 'Leave', hint: 'Back to the street', color: '#f87171' },
    ],
    people: [
      { role: 'cashier', x: 18.9, z: 6.4, face: Math.PI, look: { skin: '#6b3f1d', shirt: '#16a34a', pants: '#1f2937', hair: '#0a0a0a' } },
      { role: 'shopper', path: [[6, 7.1], [14, 7.1], [14, 10.6], [3, 10.6]], look: { skin: '#a9713d', shirt: '#2563eb', pants: '#374151', hair: '#111111' } },
      { role: 'shopper', path: [[15, 9.5], [15, 3.6], [5, 3.6], [5, 9.5]], look: { skin: '#c68642', shirt: '#db2777', pants: '#1f2937', hair: '#0a0a0a' } },
    ],
  },
  hostelblock: {
    title: 'Hostel room', view: 12, sign: '🛏️ HOSTEL ROOM', w: 14, d: 11, floor: ['#d8cdb4', '#c9bc9e'], wall: '#d9c9a3', trim: '#7a4b2a',
    door: { x: 7 }, spawn: { x: 7, z: 9.4 }, lights: [[4, 4], [10, 4], [7, 8]],
    props: [
      { m: 'bed_single_A', x: 2.4, z: 2.4, ry: 0, s: 1.7 }, { m: 'bed_single_B', x: 6.2, z: 2.4, ry: 0, s: 1.7 },
      { m: 'bed_single_A', x: 11.6, z: 2.4, ry: 0, s: 1.7 },
      { m: 'cabinet_small', x: 9, z: 0.9, ry: 0, s: 1.5 }, { m: 'lamp_table', x: 9, z: 0.9, ry: 0, s: 1.2, y: 1.0, nosolid: 1 },
      { m: 'table_medium', x: 11.6, z: 7.4, ry: R, s: 1.5 }, { m: 'chair_A', x: 10.2, z: 7.4, ry: R, s: 1.4 },
      { m: 'cabinet_medium', x: 1.2, z: 7.4, ry: R, s: 1.5 }, { m: 'shelf_B_small', x: 1.2, z: 9, ry: R, s: 1.4 },
      { m: 'rug_rectangle_B', x: 5.6, z: 7.2, ry: 0, s: 1.6, nosolid: 1 }, { m: 'pictureframe_medium', x: 4.4, z: 0.35, ry: 0, s: 1.5, y: 2.0, nosolid: 1 },
      { m: 'rug_rectangle_A', x: 7, z: 10.2, ry: 0, s: 1.4, nosolid: 1 },
    ],
    zones: [
      { act: 'gkact', bed: 1, x: 4.4, z: 4.2, r: 1.8, label: 'Rest on your bunk', hint: 'Free rest (uses 1 move)', color: '#a78bfa' },
      { act: 'bag', x: 9, z: 2.4, r: 1.5, label: 'Open your bag', hint: 'See what you bought and eat food', color: '#a3e635' },
      { act: 'chat', x: 8.6, z: 5.6, r: 1.6, label: 'Talk to a hostel mate', hint: 'Make a friend', color: '#38bdf8' },
      { act: 'exit', x: 7, z: 10.2, r: 1.5, label: 'Leave', hint: 'Back to the street', color: '#f87171' },
    ],
    people: [
      { role: 'mate', x: 9.4, z: 6.4, face: -R, look: { skin: '#8d5524', shirt: '#0ea5e9', pants: '#1e293b', hair: '#0a0a0a' } },
    ],
  },
  lodge: {
    title: 'MM Castle', view: 16, sign: '🏰 MM CASTLE LODGE', w: 20, d: 14, floor: ['#d6c7a1', '#c5b58c'], wall: '#b45f4b', trim: '#4a2a1a',
    door: { x: 10 }, spawn: { x: 10, z: 12.4 }, lights: [[5, 5], [15, 5], [10, 10]],
    props: [
      ...[2.6, 5.6, 14.6, 17.4].map(x => ({ m: 'cabinet_medium_decorated', x, z: 1.1, ry: 0, s: 1.5 })),
      { m: 'bed_single_A', x: 8.4, z: 2.4, ry: 0, s: 1.7 }, { m: 'bed_single_B', x: 11.8, z: 2.4, ry: 0, s: 1.7 },
      { m: 'couch', x: 3.2, z: 8.2, ry: R, s: 1.7 }, { m: 'couch_pillows', x: 16.2, z: 6.5, ry: -R, s: 1.7 }, { m: 'table_low', x: 10, z: 8.2, ry: 0, s: 1.7 },
      { m: 'armchair', x: 7, z: 10.6, ry: Math.PI, s: 1.5 }, { m: 'armchair', x: 13, z: 10.6, ry: Math.PI, s: 1.5 },
      { m: 'rug_oval_A', x: 10, z: 8.8, ry: 0, s: 2.2, nosolid: 1 }, { m: 'lamp_standing', x: 1.6, z: 3, ry: 0, s: 1.5 }, { m: 'lamp_standing', x: 18.4, z: 3, ry: 0, s: 1.5 },
    ],
    zones: [
      { act: 'gkact', bed: 1, x: 10.1, z: 5.8, r: 1.4, label: 'Stay a night', hint: 'Rent a room (₦3,000 and 1 move)', color: '#a78bfa' },
      { act: 'bag', x: 4.6, z: 4.4, r: 1.5, label: 'Open your bag', hint: 'See what you bought and eat food', color: '#a3e635' },
      { act: 'chat', x: 15.6, z: 4.4, r: 1.6, label: 'Gist with residents', hint: 'Make a friend', color: '#38bdf8' },
      { act: 'exit', x: 10, z: 13.2, r: 1.5, label: 'Leave', hint: 'Back to the street', color: '#f87171' },
    ],
    people: [
      { role: 'resident', x: 5.2, z: 6.6, face: -R, look: { skin: '#6b3f1d', shirt: '#f59e0b', pants: '#1e3a8a', hair: '#0a0a0a' } },
      { role: 'resident', x: 15, z: 6.6, face: R, look: { skin: '#a9713d', shirt: '#be123c', pants: '#1f2937', hair: '#111111' } },
      { role: 'resident', path: [[7, 11], [13, 11], [13, 4.2], [7, 4.2]], look: { skin: '#8d5524', shirt: '#0d9488', pants: '#374151', hair: '#0a0a0a' } },
    ],
  },
  lecture: {
    title: 'Lecture hall', view: 15, sign: '🎓 LECTURE HALL', w: 20, d: 14, floor: ['#cfd6dc', '#bcc5cc'], wall: '#e2e8f0', trim: '#1e3a8a',
    door: { x: 10 }, spawn: { x: 10, z: 12.4 }, lights: [[5, 5], [15, 5], [5, 10], [15, 10]],
    props: [
      { m: 'pictureframe_large_A', x: 10, z: 0.35, ry: 0, s: 3.2, y: 1.5, nosolid: 1 }, { m: 'table_medium_long', x: 10, z: 2.2, ry: 0, s: 1.6 },
      ...[3, 6, 9].flatMap(z => [4, 7, 13, 16].map(x => ({ m: 'table_small', x, z: z + 1.6, ry: 0, s: 1.3 }))),
      ...[3, 6, 9].flatMap(z => [4, 7, 13, 16].map(x => ({ m: 'chair_B', x, z: z + 2.5, ry: Math.PI, s: 1.2, nosolid: 1 }))),
      { m: 'shelf_A_small', x: 1.2, z: 5, ry: R, s: 1.4 }, { m: 'cactus_medium_A', x: 18.8, z: 2, ry: 0, s: 1.4 },
    ],
    zones: [
      { act: 'gkact', x: 10, z: 7.4, r: 2.4, label: 'Attend the lecture', hint: 'Sit in and earn a little cash (1 move)', color: '#fde047' },
      { act: 'bag', x: 2.8, z: 5, r: 1.5, label: 'Open your bag', hint: 'See what you bought and eat food', color: '#a3e635' },
      { act: 'exit', x: 10, z: 13.2, r: 1.5, label: 'Leave', hint: 'Back to the street', color: '#f87171' },
    ],
    people: [
      { role: 'lecturer', x: 10, z: 3.5, face: 0, look: { skin: '#6b3f1d', shirt: '#1e3a8a', pants: '#111827', hair: '#d1d5db' } },
      { role: 'student', x: 4, z: 6.2, face: Math.PI, look: { skin: '#8d5524', shirt: '#16a34a', pants: '#1f2937', hair: '#0a0a0a' } },
      { role: 'student', x: 16, z: 9.2, face: Math.PI, look: { skin: '#a9713d', shirt: '#db2777', pants: '#1f2937', hair: '#111111' } },
    ],
  },
  library: {
    title: 'Library', view: 15, sign: '📚 LIBRARY', w: 20, d: 14, floor: ['#dccfb4', '#cdbf9f'], wall: '#8b6b4a', trim: '#3a2616',
    door: { x: 10 }, spawn: { x: 10, z: 12.4 }, lights: [[5, 5], [15, 5], [5, 10], [15, 10]],
    props: [
      ...[2.5, 5.5, 8.5, 11.5, 14.5, 17.5].map(x => ({ m: 'shelf_B_large_decorated', x, z: 1.1, ry: 0, s: 1.5 })),
      ...[3, 7].map(x => ({ m: 'shelf_B_large', x, z: 5.2, ry: 0, s: 1.4 })),
      { m: 'table_medium_long', x: 14, z: 7.4, ry: 0, s: 1.7 }, { m: 'chair_A_wood', x: 12.4, z: 8.6, ry: Math.PI, s: 1.3 }, { m: 'chair_A_wood', x: 15.6, z: 8.6, ry: Math.PI, s: 1.3 },
      { m: 'book_set', x: 14, z: 7.4, ry: 0, s: 1.4, y: 1.0, nosolid: 1 }, { m: 'lamp_table', x: 12.8, z: 7.4, ry: 0, s: 1.2, y: 1.0, nosolid: 1 },
      { m: 'couch', x: 3.4, z: 10, ry: R, s: 1.6 }, { m: 'rug_rectangle_B', x: 6, z: 10, ry: 0, s: 1.7, nosolid: 1 },
    ],
    zones: [
      { act: 'gkact', x: 14, z: 9.8, r: 2, label: 'Study at the desk', hint: 'Quiet study earns a reward (1 move)', color: '#fde047' },
      { act: 'bag', x: 6, z: 7, r: 1.5, label: 'Open your bag', hint: 'See what you bought and eat food', color: '#a3e635' },
      { act: 'exit', x: 10, z: 13.2, r: 1.5, label: 'Leave', hint: 'Back to the street', color: '#f87171' },
    ],
    people: [
      { role: 'librarian', x: 18.6, z: 5.4, face: -R, look: { skin: '#6b3f1d', shirt: '#7c3aed', pants: '#1f2937', hair: '#0a0a0a' } },
      { role: 'reader', x: 12.4, z: 7.6, face: Math.PI / 2 * 0, look: { skin: '#8d5524', shirt: '#0ea5e9', pants: '#374151', hair: '#111111' } },
    ],
  },
};

export async function createInteriors(furnitureUrl, personUrl) {
  const loader = new GLTFLoader();
  const [fG, pG] = await Promise.all([loader.loadAsync(furnitureUrl), loader.loadAsync(personUrl)]);
  const M = {}; fG.scene.children.forEach(c => { M[c.name] = c; });
  const clips = Object.fromEntries(pG.animations.map(a => [a.name, a]));

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement; canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;z-index:3';

  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0b1220');
  scene.add(new THREE.HemisphereLight('#fff4de', '#6b5a43', 1.15));
  const sun = new THREE.DirectionalLight('#fff1d0', 1.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = .04;
  scene.add(sun, sun.target);
  const camera = new THREE.PerspectiveCamera(40, 1, .5, 120);

  const api = { canvas, active: false, def: null, near: null, slow: false };
  let world = null, def = null, solids = [], zones = [], people = [], player = null, W3 = 0, H3 = 0, T = 0, ring = null, key = '';
  const pos = { x: 0, z: 0 };

  function setSize(w, h) { if (w === W3 && h === H3) return; W3 = w; H3 = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }

  function tex(draw, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

  function makePerson({ skin, shirt, pants, hair }, scale = .83) {
    const root = new THREE.Group(), model = cloneSkinned(pG.scene); root.add(model); model.scale.setScalar(scale);
    const C = { skin: new THREE.Color(skin), shirt: new THREE.Color(shirt), pants: new THREE.Color(pants || '#1f2937'), hair: new THREE.Color(hair || '#111'), shoe: new THREE.Color('#e5e7eb') };
    model.traverse(o => {
      if (!o.isMesh) return; o.castShadow = true; o.frustumCulled = false; o.geometry = o.geometry.clone();
      const p = o.geometry.attributes.position, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), ax = Math.abs(p.getX(i)); let c = C.skin;
        if (y < .09) c = C.shoe; else if (y < .92) c = C.pants; else if (y < 1.5 && ax < .66) c = C.shirt; else if (y > 1.72) c = C.hair;
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      o.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
      o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: 0 });
    });
    const mixer = new THREE.AnimationMixer(model), acts = {}; for (const k in clips) acts[k] = mixer.clipAction(clips[k]);
    const p = { root, mixer, acts, cur: '', ry: 0, x: null, z: null };
    p.play = (n, ts = 1) => { const a = acts[n]; if (!a) return; a.timeScale = ts; if (p.cur === n) return; const prev = acts[p.cur]; a.reset().fadeIn(.18).play(); if (prev) prev.fadeOut(.18); p.cur = n; };
    p.play('Idle_Loop'); mixer.update(Math.random() * 2);
    return p;
  }
  function drivePerson(p, x, z, dt, jog) {
    if (p.x === null) { p.x = x; p.z = z; }
    const dx = x - p.x, dz = z - p.z, v = Math.hypot(dx, dz) / Math.max(dt, 1e-3); p.x = x; p.z = z; p.root.position.set(x, 0, z);
    if (v > .4) { p.ry = lerpAngle(p.ry, Math.atan2(dx, dz), Math.min(1, dt * 12)); p.root.rotation.y = p.ry; }
    if (v < .4) p.play('Idle_Loop', 1); else if (v < 4.2) p.play('Walk_Loop', Math.max(.6, v / 1.1)); else p.play('Jog_Fwd_Loop', Math.min(2.2, v / 3.2));
    p.mixer.update(dt);
  }

  // ---- Sleeping: hop onto the nearest bed, lie down, and later climb back off ----
  function nearestBed() {
    let best = null, bd = 1e9; for (const b of solids) if (b.m && b.m.startsWith('bed')) { const d = Math.hypot(pos.x - (b.x0 + b.x1) / 2, pos.z - (b.z0 + b.z1) / 2); if (d < bd) { bd = d; best = b; } } return best;
  }
  function stepLie(dt) {
    const L = player.lie; L.t = Math.min(1, L.t + dt / L.dur); const e = L.dir > 0 ? L.t : 1 - L.t, k = e * e * (3 - 2 * e);
    const x = L.from.x + (L.to.x - L.from.x) * k, z = L.from.z + (L.to.z - L.from.z) * k, hop = Math.sin(Math.PI * k) * .55;
    player.root.position.set(x, L.to.y * k + hop, z);
    player.root.rotation.order = 'YXZ'; player.root.rotation.set(-R * k, Math.PI * (1 - k), 0);
    player.play('Idle_Loop', 1); player.mixer.update(0);
    if (L.t >= 1 && L.done) { const d = L.done; L.done = null; d(); }
  }
  function sleepOnBed() {
    const bed = nearestBed(); if (!bed || player.lie) return Promise.resolve(false);
    const cx = (bed.x0 + bed.x1) / 2, mat = Math.min(.62, bed.h * .5), feet = bed.z1 - .35;
    return new Promise(res => { player.lie = { t: 0, dur: .9, dir: 1, from: { x: pos.x, z: pos.z }, to: { x: cx, y: mat, z: feet }, bed, done: () => setTimeout(() => res(true), 650) }; });
  }
  function wakeUp() {
    const L = player.lie; if (!L) return Promise.resolve();
    return new Promise(res => { const f = L.to, front = { x: f.x, z: Math.min(def.d - 1.2, L.bed.z1 + .9) }; player.lie = { t: 0, dur: .7, dir: -1, from: front, to: f, bed: L.bed, done: () => { player.lie = null; pos.x = front.x; pos.z = front.z; player.root.rotation.order = 'XYZ'; player.root.rotation.set(0, Math.PI, 0); player.ry = Math.PI; player.x = null; res(); } }; });
  }

  function clear() {
    if (world) { scene.remove(world); world.traverse(o => { if (o.geometry && !o.userData.shared) o.geometry.dispose?.(); }); }
    world = null; solids = []; zones = []; people = []; player = null; ring = null;
  }

  function enter(k, look) {
    clear(); key = k; def = DEFS[k]; api.def = def; api.active = true; api.near = null; T = 0;
    world = new THREE.Group(); scene.add(world);
    const { w, d } = def;
    // floor: warm checker tiles
    const ft = tex((c, W, H) => { c.fillStyle = def.floor[0]; c.fillRect(0, 0, W, H); c.fillStyle = def.floor[1]; c.fillRect(0, 0, W / 2, H / 2); c.fillRect(W / 2, H / 2, W / 2, H / 2); }, 64, 64);
    ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(w / 2, d / 2); ft.magFilter = THREE.NearestFilter;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: ft, roughness: .85 }));
    floor.rotation.x = -R; floor.position.set(w / 2, 0, d / 2); floor.receiveShadow = true; world.add(floor);
    // walls: back, left, right are full height; the front wall is cut low (with a door gap) so the camera can see in
    const wallM = new THREE.MeshStandardMaterial({ color: def.wall, roughness: .9 }), trimM = new THREE.MeshStandardMaterial({ color: def.trim, roughness: .7 });
    const box = (x, y, z, sx, sy, sz, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; world.add(b); return b; };
    const H = 3.4, t = .3;
    box(w / 2, H / 2, -t / 2, w + t * 2, H, t, wallM); box(-t / 2, H / 2, d / 2, t, H, d, wallM); box(w + t / 2, H / 2, d / 2, t, H, d, wallM);
    box(w / 2, .22, .02, w, .44, .08, trimM);                                     // skirting board on the back wall
    const gap = 1.7, fw = d + t / 2;
    box((def.door.x - gap) / 2, .3, fw - t / 2, def.door.x - gap, .6, t, wallM); box((w + def.door.x + gap) / 2, .3, fw - t / 2, w - def.door.x - gap, .6, t, wallM);
    // shop sign
    const sg = tex((c, W, H) => { c.fillStyle = def.trim; c.fillRect(0, 0, W, H); c.strokeStyle = '#ffd36b'; c.lineWidth = 6; c.strokeRect(6, 6, W - 12, H - 12); c.fillStyle = '#fff'; c.font = '800 54px Rajdhani,Arial Narrow,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(def.sign, W / 2, H / 2 + 3); }, 768, 128);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.03), new THREE.MeshBasicMaterial({ map: sg })); sign.position.set(w / 2, 2.75, .05); world.add(sign);
    const stripe = (c, i) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(w / 3, .12), new THREE.MeshBasicMaterial({ color: c })); s.position.set(w / 6 + i * w / 3, 3.2, .06); world.add(s); };
    stripe('#008751', 0); stripe('#ffffff', 1); stripe('#008751', 2);

    // furniture (real models); solid ones become collision boxes from their real bounds
    for (const p of def.props) {
      const src = M[p.m]; if (!src) { console.warn('missing model', p.m); continue; }
      const o = src.clone(true); o.position.set(p.x, p.y || 0, p.z); o.rotation.y = p.ry || 0; o.scale.setScalar(p.s || 1);
      o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); world.add(o);
      if (!p.nosolid) { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); solids.push({ x0: b.min.x + .06, x1: b.max.x - .06, z0: b.min.z + .06, z1: b.max.z - .06, h: +(b.max.y - b.min.y).toFixed(2), m: p.m }); }
    }

    // lights
    for (const [lx, lz] of def.lights) { const l = new THREE.PointLight('#ffc27a', 9, 12, 1.6); l.position.set(lx, 3.0, lz); world.add(l); }
    sun.position.set(w * .35, 16, d * .2); sun.target.position.set(w / 2, 0, d / 2); sun.target.updateMatrixWorld();
    const sc = sun.shadow.camera, ex = Math.max(w, d) * .75; sc.left = -ex; sc.right = ex; sc.top = ex; sc.bottom = -ex; sc.near = 1; sc.far = 50; sc.updateProjectionMatrix();

    // zone floor markers
    zones = def.zones.map(z => {
      const m = new THREE.Mesh(new THREE.RingGeometry(z.r * .62, z.r * .72, 40), new THREE.MeshBasicMaterial({ color: z.color, transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -R; m.position.set(z.x, .03, z.z); world.add(m); return { ...z, mesh: m };
    });

    // people: the player and the room's NPCs
    player = makePerson(look || { skin: '#c68642', shirt: '#2563eb', pants: '#1f2937', hair: '#111' }); world.add(player.root);
    pos.x = def.spawn.x; pos.z = def.spawn.z; player.root.rotation.y = Math.PI; player.ry = Math.PI; player.x = null;
    people = (def.people || []).map(n => {
      const p = makePerson(n.look); p.n = n; p.seg = 0; p.wait = 0;
      const sx = n.path ? n.path[0][0] : n.x, sz = n.path ? n.path[0][1] : n.z; p.px = sx; p.pz = sz; p.root.rotation.y = p.ry = n.face || 0; world.add(p.root); drivePerson(p, sx, sz, .016); return p;
    });
    api.pos = pos; api.auto = null; return api;
  }

  function blocked(x, z) {
    const r = .32;
    if (x < .7 || x > def.w - .7 || z < .8 || z > def.d + .1) return true;
    // the doorway: allowed down to the street edge only through the gap
    if (z > def.d - .55 && Math.abs(x - def.door.x) > .8) return true;
    for (const s of solids) if (x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r) return true;
    return false;
  }

  function frame(s) {
    if (!api.active) return null;
    const dt = Math.min(.05, s.dt || .016); T += dt; setSize(s.w, s.h); perf();
    let len = Math.hypot(s.mx, s.my), moving = len > .15;
    // auto-walk (used by the welcome menu): walk to a spot, give up after a few seconds
    if (api.auto) {
      const a = api.auto, ax = a.x - pos.x, az = a.z - pos.z, ad = Math.hypot(ax, az); a.t += dt;
      if (moving) api.auto = null;                                   // the player took over
      else if (ad < .35 || a.t > 6 || stalled(a, ad, dt)) { api.auto = null; if (ad >= .35) { pos.x = a.x; pos.z = a.z; } a.cb && a.cb(); }
      else { const sp = 3.4 * dt, dx = ax / ad, dz = az / ad; let mv = false;
        if (!blocked(pos.x + dx * sp, pos.z)) { pos.x += dx * sp; mv = true; } if (!blocked(pos.x, pos.z + dz * sp)) { pos.z += dz * sp; mv = true; }
        if (!mv) a.t += dt * 3; }
      len = 0; moving = false;
    }
    if (player.lie) { len = 0; moving = false; s = { ...s, mx: 0, my: 0 }; }
    if (moving) {
      const sp = (s.run ? 5.2 : 3.4) * dt, dx = s.mx / Math.max(1, len), dz = s.my / Math.max(1, len);
      if (!blocked(pos.x + dx * sp, pos.z)) pos.x += dx * sp;
      if (!blocked(pos.x, pos.z + dz * sp)) pos.z += dz * sp;
    }
    if (player.lie) stepLie(dt); else drivePerson(player, pos.x, pos.z, dt, s.run);
    for (const p of people) {
      const n = p.n;
      if (n.path) {
        const [tx, tz] = n.path[p.seg], dx = tx - p.px, dz = tz - p.pz, dd = Math.hypot(dx, dz);
        if (p.wait > 0) p.wait -= dt;
        else if (dd < .1) { p.seg = (p.seg + 1) % n.path.length; p.wait = 1.2 + Math.random() * 2; }
        else { const v = Math.min(dd, 1.3 * dt); p.px += dx / dd * v; p.pz += dz / dd * v; }
        drivePerson(p, p.px, p.pz, dt);
      } else { p.mixer.update(dt); }
    }
    // camera follows the player, kept inside the room so the view never shows the void
    const aspect = s.w / s.h, hv = Math.min(aspect < 1 ? (def.view || 11) * 1.25 / aspect : (def.view || 11), Math.max(def.w, def.d) * 1.1), el = 54 * Math.PI / 180, D = hv / (2 * Math.tan(20 * Math.PI / 180));
    const vis = hv * aspect, tx = def.w <= vis ? def.w / 2 : clamp(pos.x, vis / 2, def.w - vis / 2), tz = clamp(pos.z - .6, hv * .38, Math.max(hv * .38, def.d - hv * .3));
    camera.position.set(tx, Math.sin(el) * D, tz + Math.cos(el) * D); camera.lookAt(tx, .4, tz); camera.updateMatrixWorld();
    // nearest zone
    let best = null, bd = 1e9;
    for (const z of zones) { const d = Math.hypot(pos.x - z.x, pos.z - z.z); const hit = d < z.r; z.mesh.material.opacity = hit ? .95 : .45 + .12 * Math.sin(T * 3); if (hit && d < bd) { bd = d; best = z; } }
    api.near = best; renderer.render(scene, camera); return best;
  }

  // Speed guard: drop quality once, then flag the game to leave 3D if it is still slow.
  let lastT = 0, acc = 0, nf = 0, level = 0;
  function perf() {
    const now = performance.now(), d = now - lastT; lastT = now; if (d > 250 || d <= 0) return;
    acc += d; if (++nf < 90) return; const avg = acc / nf; acc = 0; nf = 0; if (avg <= 48 || api.noGuard) return;
    if (level === 0) { level = 1; renderer.setPixelRatio(1); const w = W3, h = H3; W3 = 0; setSize(w, h); renderer.shadowMap.enabled = false; sun.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } else api.slow = true;
  }

  function exit() { api.active = false; api.near = null; clear(); }
  return Object.assign(api, { sleepOnBed, wakeUp, goTo: (x, z, cb) => { api.auto = { x, z, t: 0, cb }; }, enter, exit, frame, solids: () => solids, zonesList: () => zones, renderer, DEFS });
}

function stalled(a, ad, dt) {
  const prog = a.lastD === undefined ? 9 : a.lastD - ad; a.lastD = ad;
  a.stall = prog < 1.0 * dt ? (a.stall || 0) + dt : 0;
  return a.stall > .7;
}
