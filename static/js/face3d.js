// Detailed head for the Quaternius mannequin: sculpted skull, eyes with iris/pupil/highlight, lids, brows,
// nose, lips, ears, hair and beard. Everything is built from code, so no extra files are needed.
import * as THREE from './vendor/three.module.min.js';

const CY = 1.725, RX = .088, RY = .122, RZ = .106;        // head centre height and half-sizes (mannequin metres)

function skullGeometry() {
  const g = new THREE.SphereGeometry(1, 96, 72), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const dx = v.x, dy = v.y, dz = v.z, front = Math.max(0, dz), low = Math.max(0, -dy);
    let x = dx * RX, y = dy * RY, z = dz * RZ;
    x *= 1 - .30 * Math.pow(low, 1.3);                                   // jaw narrows toward the chin
    z += front * Math.pow(low, 3) * .018;                                 // chin pushes forward
    y *= 1 + .02 * Math.pow(low, 2);
    const brow = Math.exp(-Math.pow((dy - .26) / .09, 2)) * front;        // brow ridge
    z += brow * .009;
    for (const s of [-1, 1]) {
      const cheek = Math.exp(-(Math.pow((dy + .08) / .14, 2) + Math.pow((Math.abs(dx) - .52) / .17, 2))) * front; z += cheek * .007;       // cheekbones
      const sock = Math.exp(-(Math.pow((dy - .08) / .11, 2) + Math.pow((dx * s - .36) / .1, 2))) * front; z -= sock * .006;                // eye sockets
    }
    z -= Math.exp(-Math.pow((dy + .42) / .045, 2)) * Math.exp(-Math.pow(dx / .3, 2)) * front * .005;                                        // mouth line
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); return g;
}
// A thin shell made from some of the skull's triangles, so hair and beard follow the sculpted shape.
function shell(src, pred, off) {
  const p = src.attributes.position, n = src.attributes.normal, idx = src.index.array, ok = new Uint8Array(p.count), out = [];
  for (let i = 0; i < p.count; i++) ok[i] = pred(p.getX(i) / RX, p.getY(i) / RY, p.getZ(i) / RZ) ? 1 : 0;
  const pos = [];
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (ok[a] && ok[b] && ok[c]) for (const k of [a, b, c]) pos.push(p.getX(k) + n.getX(k) * off, p.getY(k) + n.getY(k) * off, p.getZ(k) + n.getZ(k) * off); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
const surf = (x, y) => { const a = Math.max(0, 1 - (x / RX) ** 2 - (y / RY) ** 2); return RZ * Math.sqrt(a); };   // approx front surface z

export function addFace(model, headBone, o) {
  const skin = new THREE.Color(o.skin), skinM = new THREE.MeshPhysicalMaterial({ color: skin, roughness: .42, metalness: 0, clearcoat: .18, clearcoatRoughness: .45 });
  const darker = f => skin.clone().multiplyScalar(f), mat = (c, r = .5) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const face = new THREE.Group(); face.matrixAutoUpdate = false;
  model.updateMatrixWorld(true); headBone.updateWorldMatrix(true, false);
  face.matrix.copy(headBone.matrixWorld).invert().multiply(model.matrixWorld); headBone.add(face);
  const add = (geo, m, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.scale.set(sx, sy, sz); me.rotation.set(rx, ry, rz); me.castShadow = true; face.add(me); return me; };
  const sph = (w = 24, h = 16) => new THREE.SphereGeometry(1, w, h);

  // hide the mannequin's own blocky head by shrinking it inside the new skull
  model.traverse(m => {
    if (!m.isMesh || !m.geometry.attributes.position) return; const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 1.605 && Math.abs(p.getX(i)) < .13) p.setXYZ(i, p.getX(i) * .72, CY + (y - CY) * .72, p.getZ(i) * .72); }
    p.needsUpdate = true;
  });

  const skullG = skullGeometry(), skull = new THREE.Mesh(skullG, skinM); skull.position.set(0, CY, 0); skull.castShadow = true; face.add(skull);
  add(new THREE.CylinderGeometry(.045, .055, .07, 20), skinM, 0, 1.6, -.005);                                   // neck joint cover

  // eyes
  const white = mat('#f3eee4', .25), iris = mat(o.eye || '#4a2a14', .3), pupil = mat('#050505', .2), shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  for (const s of [-1, 1]) {
    const ex = s * .033, ey = CY + .014, ez = surf(ex, .014) - .0105;
    add(sph(24, 18), white, ex, ey, ez, .0135, .0125, .0125);
    const iz = ez + .0112; add(sph(20, 14), iris, ex + s * .0006, ey, iz, .0072, .0072, .0036);
    add(sph(16, 12), pupil, ex + s * .0006, ey, iz + .0027, .0036, .0036, .0016);
    add(sph(10, 8), shine, ex - .003, ey + .003, iz + .0046, .0013, .0013, .0008);
    add(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * .42), skinM, ex, ey + .0008, ez, .0146, .0138, .0146, 0, 0, 0);            // upper lid
    add(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, Math.PI * .8, Math.PI * .2), skinM, ex, ey - .0008, ez, .0143, .0135, .0143);                  // lower lid
    add(new THREE.CapsuleGeometry(.0033, .027, 4, 8), mat(o.hair || '#17120e', .8), ex + s * .002, ey + .026, surf(ex, ey + .026) + .0012, 1, 1, .8, 0, 0, Math.PI / 2 + s * -.12);   // eyebrow
    add(sph(14, 10), skinM, s * (RX - .001), CY - .004, -.004, .0065, .0215, .0155);                                                                       // ear
    add(sph(12, 8), darker(.8), s * (RX + .003), CY - .004, -.002, .0035, .013, .009);                                                                      // ear inside
  }
  // nose
  const nz = surf(0, CY - 1.725 + .0), ny = CY - .006;
  add(new THREE.CapsuleGeometry(.0085, .02, 6, 10), skinM, 0, ny - .012, nz + .0005, 1, 1, 1.1, -.25, 0, 0);
  add(sph(20, 14), skinM, 0, CY - .034, nz + .013, .0125, .0105, .0125);
  for (const s of [-1, 1]) { add(sph(14, 10), skinM, s * .0125, CY - .032, nz + .006, .0085, .0085, .0095); add(sph(8, 6), mat('#1a0f0a', .9), s * .006, CY - .0415, nz + .0185, .0027, .0017, .0021); }
  // lips
  const lipC = skin.clone().lerp(new THREE.Color('#7a2e2e'), .45), lips = mat(lipC, .35), mz = surf(0, -.057) + .002;
  add(sph(24, 12), lips, 0, CY - .059, mz, .026, .0055, .0085);
  add(sph(24, 12), lips, 0, CY - .0685, mz - .001, .024, .0072, .0095);
  add(sph(16, 8), darker(.35), 0, CY - .0635, mz + .0015, .0185, .0008, .004);
  // hair (follows the skull) and beard
  if (o.hair && !o.bald) {
    const hm = mat(o.hair, .85);
    const hair = new THREE.Mesh(shell(skullG, (x, y, z) => y > .5 || (z < .05 && y > -.12) || (Math.abs(x) > .86 && y > .05 && z < .5), .0045), hm); hair.position.set(0, CY, 0); hair.castShadow = true; face.add(hair);
    hm.side = THREE.DoubleSide;
  }
  if (o.beard) {
    const bm = mat(o.beardCol || '#14100c', .92); bm.side = THREE.DoubleSide;
    const mouth = (x, y, z) => Math.abs(x) < .3 && y > -.64 && y < -.36 && z > 0;
    const beard = new THREE.Mesh(shell(skullG, (x, y, z) => z > -.55 && !mouth(x, y, z) && ((y < -.22 && Math.abs(x) > .3) || y < -.64 || (y < -.22 && z < .3)), .004), bm);
    beard.position.set(0, CY, 0); beard.castShadow = true; face.add(beard);
    add(new THREE.CapsuleGeometry(.0042, .034, 4, 8), bm, 0, CY - .0475, mz - .0005, 1, 1, .9, 0, 0, Math.PI / 2);
  }
  return face;
}
