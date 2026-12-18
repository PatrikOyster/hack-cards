// Art lab: building blocks for two proposed looks.
//   A, "fine voxel": everything is sculpted from small cubes (about three times finer than
//      today's blocks), so shapes can be round and carry detail.
//   B, "soft low-poly": rounded, faceted shapes instead of boxes.
// Both can restyle the models the game already has: voxelize() and soften() take any model
// from models.js and return it in the new look, so monsters and items need no redrawing.
import * as THREE from "three";
import { mat, shade } from "./models.js";

export function hash(x, y, k = 0) { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// Smooth noise over the plane, 0..1.
export function vnoise(x, y, k = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, k), b = hash(x0 + 1, y0, k), c = hash(x0, y0 + 1, k), d = hash(x0 + 1, y0 + 1, k);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

// ------------------------------------------------------------ voxels ----
export const VOX = 1 / 30;     // the size of one cube: the hero is about 32 of them tall
const voxMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0.05 });
const colorOf = (() => { const cache = new Map(); return (hex) => { let c = cache.get(hex); if (!c) cache.set(hex, c = new THREE.Color(hex)); return c; }; })();
const FACES = [
  [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]], [[-1, 0, 0], [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
  [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]], [[0, -1, 0], [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]]],
  [[0, 0, 1], [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]], [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
];
export class Vox {
  constructor(s = VOX) { this.s = s; this.cells = new Map(); }
  key(x, y, z) { return (x + 512) + (y + 512) * 1024 + (z + 512) * 1048576; }
  set(x, y, z, c) { this.cells.set(this.key(x, y, z), { x, y, z, c: typeof c === "number" ? colorOf(c) : c }); return this; }
  has(x, y, z) { return this.cells.has(this.key(x, y, z)); }
  del(x, y, z) { this.cells.delete(this.key(x, y, z)); return this; }
  // every cube in a box (ends included); c may be a colour or (x, y, z) => colour | null
  fill(x0, y0, z0, x1, y1, z1, c) {
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const v = typeof c === "function" ? c(x, y, z) : c; if (v != null) this.set(x, y, z, v); }
    return this;
  }
  // an ellipsoid round (cx, cy, cz); `p` > 2 makes it boxier
  blob(cx, cy, cz, rx, ry, rz, c, p = 2) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (Math.abs((x - cx) / rx) ** p + Math.abs((y - cy) / ry) ** p + Math.abs((z - cz) / rz) ** p > 1) continue;
      const v = typeof c === "function" ? c(x, y, z) : c;
      if (v != null) this.set(x, y, z, v);
    }
    return this;
  }
  // One mesh of the cubes' outer faces. `origin` (in cubes) is the point that ends up at 0,0,0.
  build(material = null, origin = [0, 0, 0], grain = 0.12) {
    const pos = [], col = [], s = this.s, [ox, oy, oz] = origin;
    for (const { x, y, z, c } of this.cells.values()) {
      const n = 1 - grain / 2 + grain * hash(x * 7 + z * 13, y * 11 + z * 3, 5);
      for (const [[dx, dy, dz], q] of FACES) {
        if (this.has(x + dx, y + dy, z + dz)) continue;
        for (const i of [0, 1, 2, 0, 2, 3]) { pos.push((x + q[i][0] - ox) * s, (y + q[i][1] - oy) * s, (z + q[i][2] - oz) * s); col.push(c.r * n, c.g * n, c.b * n); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    if (!material) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, material || voxMat);
  }
}

// Is a point (in a mesh's own space) inside the shape its geometry was made as? With `round`,
// a box counts as one with its edges cut round, so creatures built of boxes come out softer.
function inside(geo, p, pad, round) {
  const q = geo.parameters || {};
  switch (geo.type) {
    case "BoxGeometry": {
      const r = round * Math.min(q.width, q.height, q.depth);
      const dx = Math.max(0, Math.abs(p.x) - (q.width / 2 - r)), dy = Math.max(0, Math.abs(p.y) - (q.height / 2 - r)), dz = Math.max(0, Math.abs(p.z) - (q.depth / 2 - r));
      return Math.hypot(dx, dy, dz) <= r + pad;
    }
    case "IcosahedronGeometry": case "SphereGeometry": case "OctahedronGeometry": case "DodecahedronGeometry": return p.length() <= q.radius + pad;
    case "CylinderGeometry": case "ConeGeometry": {
      const h = q.height, rt = geo.type === "ConeGeometry" ? 0 : q.radiusTop, rb = geo.type === "ConeGeometry" ? q.radius : q.radiusBottom;
      if (Math.abs(p.y) > h / 2 + pad) return false;
      const r = rb + (rt - rb) * Math.min(1, Math.max(0, p.y / h + 0.5));
      return Math.hypot(p.x, p.z) <= r + pad;
    }
    case "TorusGeometry": return Math.hypot(Math.hypot(p.x, p.y) - q.radius, p.z) <= q.tube + pad;
    default: { geo.boundingSphere || geo.computeBoundingSphere(); return p.distanceTo(geo.boundingSphere.center) <= geo.boundingSphere.radius * 0.8 + pad; }
  }
}
// Any model from models.js, rebuilt from cubes. Parts that glow or are see-through keep their
// material; the rest share one mesh. (In the game each moving limb would be done on its own.)
export function voxelize(obj, s = VOX, round = 0.38) {
  obj.updateMatrixWorld(true);
  const base = new THREE.Matrix4().copy(obj.matrixWorld).invert();   // into the model's own space
  const plain = new Vox(s), special = new Map();
  const p = new THREE.Vector3(), inv = new THREE.Matrix4(), toObj = new THREE.Matrix4(), box = new THREE.Box3(), sc = new THREE.Vector3();
  obj.traverse((m) => {
    if (!m.isMesh || !m.visible) return;
    toObj.multiplyMatrices(base, m.matrixWorld);
    inv.copy(toObj).invert();
    m.geometry.boundingBox || m.geometry.computeBoundingBox();
    box.copy(m.geometry.boundingBox).applyMatrix4(toObj);
    sc.setFromMatrixScale(toObj);
    const pad = (0.3 * s) / Math.max(0.05, Math.min(sc.x, sc.y, sc.z));   // so thin blades do not vanish
    const em = m.material.emissive, glows = em && em.r + em.g + em.b > 0, odd = glows || m.material.transparent;
    let vox = plain;
    if (odd) { vox = special.get(m.material); if (!vox) special.set(m.material, vox = new Vox(s)); }
    const lo = box.min.clone().divideScalar(s).floor().subScalar(1), hi = box.max.clone().divideScalar(s).ceil().addScalar(1);
    for (let y = lo.y; y <= hi.y; y++) for (let z = lo.z; z <= hi.z; z++) for (let x = lo.x; x <= hi.x; x++) {
      p.set((x + 0.5) * s, (y + 0.5) * s, (z + 0.5) * s).applyMatrix4(inv);
      if (inside(m.geometry, p, pad, round)) vox.set(x, y, z, m.material.color);
    }
  });
  const out = new THREE.Group();
  out.add(plain.build());
  for (const [material, vox] of special) out.add(vox.build(material));
  return out;
}

// ---------------------------------------------------- soft low-poly ----
const rboxCache = new Map();
// A box with its edges and corners cut round.
export function rbox(w, h, d, r = Math.min(w, h, d) * 0.28) {
  const key = [w, h, d, r].map((v) => v.toFixed(4)).join();
  let g = rboxCache.get(key);
  if (g) return g;
  const H = [w / 2, h / 2, d / 2];
  r = Math.min(r, H[0] * 0.95, H[1] * 0.95, H[2] * 0.95);
  g = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  const pos = g.attributes.position, v = [0, 0, 0], inner = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    v[0] = pos.getX(i); v[1] = pos.getY(i); v[2] = pos.getZ(i);
    let len = 0;
    for (let a = 0; a < 3; a++) {
      const sg = Math.sign(v[a]) || 1, outer = Math.abs(v[a]) > H[a] * 0.9;
      inner[a] = sg * (H[a] - r);
      v[a] = outer ? sg * H[a] : inner[a];
      len += (v[a] - inner[a]) ** 2;
    }
    len = Math.sqrt(len);
    if (len > 0) for (let a = 0; a < 3; a++) v[a] = inner[a] + ((v[a] - inner[a]) / len) * r;
    pos.setXYZ(i, v[0], v[1], v[2]);
  }
  g.computeVertexNormals();
  rboxCache.set(key, g);
  return g;
}
const softCache = new Map();
// Any model from models.js with its boxes rounded and its round parts made finer.
export function soften(obj) {
  obj.traverse((m) => {
    if (!m.isMesh) return;
    const q = m.geometry.parameters || {}, t = m.geometry.type;
    const key = t + JSON.stringify(q);
    let g = softCache.get(key);
    if (!g) {
      if (t === "BoxGeometry") g = rbox(q.width, q.height, q.depth);
      else if (t === "IcosahedronGeometry") g = new THREE.IcosahedronGeometry(q.radius, Math.max(1, (q.detail || 0) + 1));
      else if (t === "CylinderGeometry") g = new THREE.CylinderGeometry(q.radiusTop, q.radiusBottom, q.height, Math.max(10, q.radialSegments));
      else if (t === "ConeGeometry") g = new THREE.ConeGeometry(q.radius, q.height, Math.max(8, q.radialSegments));
      else g = m.geometry;
      softCache.set(key, g);
    }
    m.geometry = g;
  });
  return obj;
}

// ------------------------------------------------------------ heroes ----
// The same adventurer three ways. Each returns a group with userData { body, legs, arms, head,
// flame }, as makeHero() does, so the game's walk animation moves any of them.
const LOOK = { skin: 0xe0b088, hair: 0x5a3418, tunic: 0x2d5a8a, pants: 0x4a3a2a, boot: 0x3a2414, belt: 0x6a4020, gold: 0xf0c040 };

// A: sculpted from cubes.
export function heroVoxel(look = {}) {
  const L = { ...LOOK, ...look }, s = VOX;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const ud = { body, legs: [], arms: [], wings: [], base: 0 };
  const part = (vox, origin, x, y, z, parent = body) => { const g = new THREE.Group(); g.position.set(x, y, z); g.add(vox.build(null, origin)); parent.add(g); return g; };
  const light = (c, f = 1.18) => shade(c, f), dark = (c, f = 0.75) => shade(c, f);
  // legs: round, with a boot that has a cuff and a toe
  for (const sx of [-1, 1]) {
    const v = new Vox(s);
    for (let y = -13; y <= -1; y++) {
      const boot = y <= -9, r = boot ? 2.3 : 2.05;
      v.fill(-3, y, -3, 3, y, 3, (x, _, z) => (x * x + z * z <= r * r ? (y === -9 ? light(L.boot, 1.25) : boot ? L.boot : y === -6 ? dark(L.pants, 0.85) : L.pants) : null));
    }
    v.fill(-2, -13, 3, 2, -12, 4, (x, y, z) => (Math.abs(x) + (z - 3) <= 3 - (y + 13) ? L.boot : null));   // toe
    v.fill(-2, -14, -2, 2, -14, 4, dark(L.boot, 0.6));                                                       // sole
    const leg = part(v, [0.5, 0, 0.5], sx * 0.1, 0.467, 0);
    ud.legs.push(leg);
  }
  // torso: hips, a waist, a chest, round shoulders; belt, buckle, lacing and a collar
  {
    const v = new Vox(s);
    for (let y = -2; y <= 12; y++) {
      const w = y < 0 ? 5.6 : y < 2 ? 5.2 : y < 5 ? 4.7 : y < 10 ? 5.5 : y === 10 ? 5.2 : y === 11 ? 4.4 : 3.2;
      const d = y < 0 ? 3.7 : y < 5 ? 3.2 : y < 10 ? 3.6 : y === 10 ? 3.3 : 2.8;
      v.fill(-6, y, -4, 6, y, 4, (x, _, z) => {
        if (Math.abs(x / w) ** 2.6 + Math.abs(z / d) ** 2.6 > 1) return null;
        if (y < 0) return (x + 60) % 3 === 0 ? dark(L.tunic, 0.72) : dark(L.tunic, 0.85);      // the skirt of the tunic, in folds
        if (y <= 1) return z >= 2 && Math.abs(x) <= 1 ? L.gold : L.belt;                         // belt and buckle
        if (y >= 11) return light(L.tunic, 1.3);                                                 // collar
        if (z >= 2 && x === 0 && y >= 6) return dark(L.tunic, 0.6);                              // lacing down the chest
        if (z >= 2 && Math.abs(x) === 1 && y >= 6 && y % 2 === 0) return light(L.tunic, 1.35);
        return y >= 9 && Math.abs(x) >= 4 ? light(L.tunic, 1.12) : L.tunic;
      });
    }
    part(v, [0.5, 0, 0.5], 0, 0.42, 0);
  }
  // arms: a round shoulder, a sleeve with a cuff, a hand
  for (const sx of [-1, 1]) {
    const v = new Vox(s);
    v.blob(0, -0.5, 0, 2.3, 2.2, 2.3, light(L.tunic, 1.12));
    for (let y = -11; y <= -2; y++) {
      const hand = y <= -10, skin = y <= -8;
      v.fill(-1, y, -1, 1, y, 1, (x, _, z) => (hand || Math.abs(x) + Math.abs(z) < 2 ? (skin ? L.skin : y === -7 ? light(L.tunic, 1.3) : L.tunic) : null));
    }
    const arm = part(v, [0.5, 0, 0.5], sx * 0.235, 0.8, 0);
    ud.arms.push(arm);
  }
  // head: round, with hair, a fringe, ears and a face
  {
    const v = new Vox(s), R = 4.6;
    v.fill(-1, -7, -1, 1, -4, 1, dark(L.skin, 0.88));                                           // neck
    v.blob(0, 0, 0, R, R, R - 0.3, (x, y, z) => L.skin, 2.3);
    v.blob(0, 0.4, -0.5, R + 0.9, R + 0.7, R + 0.6, (x, y, z) => (y >= 3 || (z <= -2 && y >= -3) || (y >= 1 && z <= 1 && Math.abs(x) >= 4) ? ((x + y + 40) % 4 === 0 ? light(L.hair, 1.25) : L.hair) : null), 2.3);
    for (const x of [-4, -2, 0, 1, 3]) v.set(x, 2, 4, L.hair);                                  // a ragged fringe
    for (const sx of [-1, 1]) { v.set(sx * 5, 0, 0, L.skin); v.set(sx * 5, -1, 0, dark(L.skin, 0.9)); }   // ears
    const front = (x, y) => { let z = 6; while (z > 0 && !v.has(x, y, z)) z--; return z; };
    for (const sx of [-1, 1]) {
      const z = front(sx * 2, 0);
      v.set(sx * 2, 0, z, 0x1a1a22); v.set(sx * 2, 1, z, 0x1a1a22); v.set(sx * 3, 1, z, 0xf4f0e8);  // eye and its white
      v.set(sx * 3, -2, front(sx * 3, -2), 0xe89a80);                                             // cheek
    }
    v.set(0, -1, front(0, -1) + 1, light(L.skin, 1.1));                                           // nose
    for (const x of [-1, 0, 1]) v.set(x, -3, front(x, -3), 0x9a4a3a);                             // mouth
    ud.head = part(v, [0.5, 0, 0.5], 0, 0.42 + 13 * s + 4.8 * s, 0);
  }
  body.scale.setScalar(0.93);
  // a torch in the left hand: wrapped wood and a flame of glowing cubes
  {
    const v = new Vox(s), f = new Vox(s);
    v.fill(0, 0, 0, 0, 9, 0, (x, y) => (y % 3 === 2 ? 0x8a6038 : 0x5a3418));
    v.fill(-1, 10, -1, 1, 11, 1, 0x2a2018);
    f.blob(0.5, 13.5, 0.5, 1.8, 2.6, 1.8, 0xffa030).set(0, 16, 0, 0xffa030).set(0, 17, 0, 0xffa030);
    const g = new THREE.Group(); g.position.set(0, -0.4, 0.06); g.rotation.x = 0.5;
    g.add(v.build(null, [0.5, 0, 0.5]));
    const flame = f.build(mat(0xffa030, { glow: 0xff8020, glowI: 3 }), [0.5, 0, 0.5]);
    const core = new Vox(s).fill(0, 12, 0, 0, 14, 0, 0xfff0a0).build(mat(0xfff0a0, { glow: 0xffe070, glowI: 4 }), [0.5, 0, 0.5]);
    g.add(flame, core);
    ud.arms[0].add(g); ud.flame = flame;
    ud.arms[0].rotation.x = -0.6; ud.arms[0].rotation.z = -0.4; ud.arms[0].userData.fixed = true;
  }
  root.userData = ud;
  return root;
}

// B: rounded, faceted shapes.
export function heroSoft(look = {}) {
  const L = { ...LOOK, ...look };
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const ud = { body, legs: [], arms: [], wings: [], base: 0 };
  const M = (c, o) => mat(c, o);
  const add = (parent, geo, material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m; };
  const cap = (r, len, seg = 8) => new THREE.CapsuleGeometry(r, len, 3, seg), ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
  // legs
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(sx * 0.085, 0.44, 0);
    add(leg, cap(0.066, 0.2), M(L.pants), 0, -0.15, 0);
    add(leg, cap(0.07, 0.1), M(L.boot), 0, -0.33, 0);
    add(leg, new THREE.CylinderGeometry(0.082, 0.076, 0.045, 9), M(shade(L.boot, 1.3)), 0, -0.25, 0);         // cuff
    const foot = add(leg, cap(0.058, 0.09), M(L.boot), 0, -0.382, 0.045, 1, 1, 0.8); foot.rotation.x = Math.PI / 2;
    body.add(leg); ud.legs.push(leg);
  }
  // torso: one turned shape, flattened front to back, with the tunic's skirt below the belt
  {
    const pts = [[0.001, 0.38], [0.15, 0.38], [0.165, 0.43], [0.145, 0.52], [0.14, 0.6], [0.17, 0.7], [0.176, 0.78], [0.14, 0.85], [0.075, 0.89], [0.001, 0.9]].map(([r, y]) => new THREE.Vector2(r, y));
    add(body, new THREE.LatheGeometry(pts, 12), M(L.tunic), 0, 0, 0, 1, 1, 0.68);
    add(body, new THREE.CylinderGeometry(0.155, 0.205, 0.13, 12, 1, true), M(shade(L.tunic, 0.78)), 0, 0.38, 0, 1, 1, 0.7).material.side = THREE.DoubleSide;
    const belt = add(body, new THREE.TorusGeometry(0.152, 0.026, 6, 14), M(L.belt), 0, 0.455, 0, 1, 0.7, 1); belt.rotation.x = Math.PI / 2;
    add(body, rbox(0.07, 0.07, 0.03, 0.012), M(L.gold, { metal: 0.8, rough: 0.3 }), 0, 0.455, 0.118);
    const collar = add(body, new THREE.TorusGeometry(0.075, 0.03, 6, 12), M(shade(L.tunic, 1.35)), 0, 0.885, 0.005, 1, 0.85, 1); collar.rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) add(body, rbox(0.05, 0.012, 0.02, 0.005), M(shade(L.tunic, 1.4)), 0, 0.66 + i * 0.055, 0.118 - i * 0.004);   // lacing
  }
  // arms: a shoulder, a sleeve with a cuff, a hand
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(sx * 0.225, 0.8, 0);
    add(arm, ico(0.078), M(shade(L.tunic, 1.14)), 0, 0, 0, 1, 0.85, 1);
    add(arm, cap(0.052, 0.16), M(L.tunic), 0, -0.14, 0);
    add(arm, new THREE.CylinderGeometry(0.058, 0.058, 0.035, 9), M(shade(L.tunic, 1.35)), 0, -0.25, 0);
    add(arm, cap(0.04, 0.06), M(L.skin), 0, -0.31, 0);
    add(arm, ico(0.052), M(L.skin), 0, -0.385, 0);
    body.add(arm); ud.arms.push(arm);
  }
  // head: round, with hair in tufts, ears and a face
  {
    const head = new THREE.Group(); head.position.set(0, 1.0, 0); body.add(head);
    add(head, new THREE.CylinderGeometry(0.05, 0.055, 0.08, 8), M(shade(L.skin, 0.88)), 0, -0.13, 0);
    add(head, ico(0.15, 2), M(L.skin), 0, 0, 0, 1, 1.03, 0.97);
    const hair = M(L.hair), hl = M(shade(L.hair, 1.25));
    add(head, new THREE.SphereGeometry(0.162, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, 0, 0.012, -0.012).rotation.x = -0.28;
    add(head, ico(0.13), hair, 0, -0.02, -0.05, 1.1, 1.05, 0.8);
    for (const [x, y, z, r, m] of [[-0.085, 0.085, 0.1, 0.05, hair], [-0.02, 0.1, 0.115, 0.055, hl], [0.05, 0.095, 0.11, 0.05, hair], [0.105, 0.07, 0.085, 0.045, hair], [-0.1, 0.12, -0.03, 0.05, hl], [0.07, 0.14, -0.05, 0.05, hair]]) add(head, ico(r, 0), m, x, y, z);
    for (const sx of [-1, 1]) {
      add(head, ico(0.032, 0), M(L.skin), sx * 0.148, -0.01, 0, 0.6, 1, 0.8);
      add(head, ico(0.03), M(0xf6f2ea), sx * 0.055, 0.005, 0.128, 1, 1.15, 0.5);
      add(head, ico(0.017), M(0x1a1a22), sx * 0.055, 0.003, 0.143, 1, 1.2, 0.5);
      const brow = add(head, rbox(0.05, 0.014, 0.015, 0.005), hair, sx * 0.055, 0.052, 0.135); brow.rotation.z = sx * 0.1;
      add(head, ico(0.026, 0), M(0xe89a80), sx * 0.095, -0.045, 0.108, 1, 0.7, 0.4);
    }
    add(head, ico(0.024, 0), M(shade(L.skin, 1.08)), 0, -0.03, 0.148);
    add(head, rbox(0.05, 0.014, 0.012, 0.005), M(0x9a4a3a), 0, -0.078, 0.134);
    ud.head = head;
  }
  body.scale.setScalar(0.93);
  // a torch in the left hand
  {
    const g = new THREE.Group(); g.position.set(0, -0.4, 0.06); g.rotation.x = 0.5;
    add(g, new THREE.CylinderGeometry(0.022, 0.028, 0.4, 8), M(0x5a3418), 0, 0.12, 0);
    add(g, new THREE.CylinderGeometry(0.04, 0.03, 0.07, 8), M(0x2a2018), 0, 0.33, 0);
    const flame = add(g, ico(0.075), M(0xffa030, { glow: 0xff8020, glowI: 3 }), 0, 0.43, 0, 0.8, 1.5, 0.8);
    add(g, ico(0.04), M(0xfff0a0, { glow: 0xffe070, glowI: 4 }), 0, 0.41, 0, 0.8, 1.4, 0.8);
    ud.arms[0].add(g); ud.flame = flame;
    ud.arms[0].rotation.x = -0.6; ud.arms[0].rotation.z = -0.4; ud.arms[0].userData.fixed = true;
  }
  root.userData = ud;
  return root;
}
