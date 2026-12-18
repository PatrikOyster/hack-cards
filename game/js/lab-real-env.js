// Art lab, proposal C: the same piece of dungeon as in lab-env.js, drawn to look like a place.
// Walls and floors are plain surfaces with painted stone on them; the rock is one unbroken
// skin that rises from the cave floor; light comes from the torches and throws shadows.
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { MAP } from "./lab-env.js";
import { textures, surf } from "./surfaces.js";
import { vnoise, hash } from "./lab-kit.js";
import { torch, flickerSprites } from "./lab-real.js";

const W = MAP[0].length, H = MAP.length;
const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? " " : MAP[y][x]);
const open = (x, y) => ".+:,".includes(at(x, y));
const cut = (x, y) => open(x, y - 1) || open(x - 1, y - 1) || open(x + 1, y - 1);
const cells = (test) => { const out = []; for (let y = -2; y < H + 2; y++) for (let x = -2; x < W + 2; x++) if (test(at(x, y), x, y)) out.push([x, y]); return out; };
const OPEN = cells((c, x, y) => open(x, y)), MASONRY = cells((c) => c === "#"), SLABS = cells((c) => c === "." || c === "+"), EARTH = cells((c) => c === ":" || c === ","), DOORS = cells((c) => c === "+");
const near = (x, y, r) => OPEN.some(([ox, oy]) => Math.max(Math.abs(ox - x), Math.abs(oy - y)) <= r);
const NATURAL = cells((c, x, y) => c === ":" || c === "," || (c === " " && near(x, y, 2)));
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const fb = (x, y, k) => vnoise(x, y, k) * 0.57 + vnoise(x * 2.1, y * 2.1, k + 1) * 0.29 + vnoise(x * 4.3, y * 4.3, k + 2) * 0.14;

// Flat faces, each with its own corners, wound to face the way `n` points.
class Faces {
  constructor() { this.p = []; this.u = []; this.i = []; }
  quad(c, uv, n) {
    const a = [c[1][0] - c[0][0], c[1][1] - c[0][1], c[1][2] - c[0][2]], b = [c[2][0] - c[0][0], c[2][1] - c[0][1], c[2][2] - c[0][2]];
    const flip = (a[1] * b[2] - a[2] * b[1]) * n[0] + (a[2] * b[0] - a[0] * b[2]) * n[1] + (a[0] * b[1] - a[1] * b[0]) * n[2] < 0, o = this.p.length / 3;
    for (let k = 0; k < 4; k++) { this.p.push(...c[k]); this.u.push(...uv[k]); }
    this.i.push(...(flip ? [o, o + 2, o + 1, o, o + 3, o + 2] : [o, o + 1, o + 2, o, o + 2, o + 3]));
  }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; return m;
  }
}

// How far a point is from open ground, and how high the rock stands there.
function fromOpen(wx, wz) { let d = 9; for (const [x, y] of OPEN) { const dx = Math.max(Math.abs(wx - x) - 0.5, 0), dz = Math.max(Math.abs(wz - y) - 0.5, 0); d = Math.min(d, Math.hypot(dx, dz)); } return d; }
const tallCache = new Map();
function tall(x, y) {            // rock in front of open ground stays low, so it never hides the hero
  const key = x + "," + y; let v = tallCache.get(key);
  if (v === undefined) {
    v = 1.15 + hash(x, y, 5) * 0.55;
    scan: for (let j = 1; j <= 3; j++) for (let k = -1; k <= 1; k++) if (open(x + k, y - j)) { v = [0.36, 0.52, 0.82][j - 1]; break scan; }
    tallCache.set(key, v);
  }
  return v;
}
function ground(wx, wz) {
  const d0 = fromOpen(wx, wz), d = Math.max(0, d0 - 0.02 - smooth(0.3, 0.75, fb(wx * 1.5, wz * 1.5, 1)) * 0.42), rise = smooth(0, 0.5, d);
  const x0 = Math.floor(wx), z0 = Math.floor(wz), fx = wx - x0, fz = wz - z0;
  const T = (tall(x0, z0) * (1 - fx) + tall(x0 + 1, z0) * fx) * (1 - fz) + (tall(x0, z0 + 1) * (1 - fx) + tall(x0 + 1, z0 + 1) * fx) * fz;
  let y = T * Math.pow(rise, 0.75) * (0.3 + 1.4 * fb(wx * 1.7 + 9, wz * 1.7, 2)) + rise * ((fb(wx * 5, wz * 5, 3) - 0.5) * 0.22 + (fb(wx * 2.9, wz * 2.9, 20) - 0.5) * 0.3);
  // rock breaks along its beds: pull the surface toward ledges with steep faces between them
  const o = (fb(wx * 1.3, wz * 1.3, 14) - 0.5) * 1.6, q = y / 0.2 + o, fl = Math.floor(q), ledge = (fl + smooth(0.3, 0.7, q - fl) - o) * 0.2;
  y += (ledge - y) * 0.75 * rise * smooth(0.4, 1.0, T);
  y = Math.max(y, rise * 0.06);
  y -= (1 - rise) * 0.04;
  return { y, d0, rise };
}
function rockSkin() {
  const R = 12, ids = new Map(), pos = [], col = [], uv = [], idx = [];
  const vert = (ix, iz) => {
    const key = ix * 4096 + iz; let id = ids.get(key);
    if (id === undefined) {
      const wx = ix / R - 0.5, wz = iz / R - 0.5, g = ground(wx, wz), push = g.rise * 0.26;
      id = pos.length / 3; ids.set(key, id);
      pos.push(wx + (fb(wx * 2.3, wz * 2.3, 6) - 0.5) * push, g.y, wz + (fb(wx * 2.3, wz * 2.3, 8) - 0.5) * push);
      uv.push((wx + g.y * 0.55) / 1.15, (wz + g.y * 0.55) / 1.15);
      const strata = 0.93 + 0.1 * Math.sin(g.y * 13 + fb(wx, wz, 10) * 5), foot = 0.55 + 0.45 * smooth(0.0, 0.4, g.rise), fade = 1 - smooth(0.95, 1.9, g.d0), l = (0.42 + 0.3 * (fb(wx * 1.1, wz * 1.1, 12) - 0.5)) * strata * foot * fade;
      col.push(l * 1.0, l * 0.95, l * 0.89);
    }
    return id;
  };
  for (const [x, y] of NATURAL) for (let i = 0; i < R; i++) for (let j = 0; j < R; j++) {
    const a = vert(x * R + i, y * R + j), b = vert(x * R + i + 1, y * R + j), c = vert(x * R + i + 1, y * R + j + 1), d = vert(x * R + i, y * R + j + 1);
    idx.push(a, d, c, a, c, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, surf(0xffffff, { map: "rock", bump: "rock", depth: 0.09, vc: true, rough: 0.95 })); m.castShadow = m.receiveShadow = true;
  return m;
}
function looseStone(seed) {
  let g = new THREE.IcosahedronGeometry(1, 2); g.deleteAttribute("normal"); g.deleteAttribute("uv"); g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(0.72 + 0.5 * fb(v.x * 1.3 + seed * 7, v.y * 1.3 + v.z * 1.9, seed)); p.setXYZ(i, v.x, v.y * 0.7, v.z); }
  g.computeVertexNormals();
  const uvs = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uvs[i * 2] = p.getX(i) * 0.5 + p.getY(i) * 0.3; uvs[i * 2 + 1] = p.getZ(i) * 0.5 + p.getY(i) * 0.3; }
  g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return g;
}

export function envReal() {
  const g = new THREE.Group(), t = textures();
  // the room: flagstones, and walls of coursed stone with a damp foot
  const floor = new Faces(), sides = new Faces(), tops = new Faces(), dirt = new Faces();
  for (const [x, y] of SLABS) floor.quad([[x - 0.5, 0, y - 0.5], [x + 0.5, 0, y - 0.5], [x + 0.5, 0, y + 0.5], [x - 0.5, 0, y + 0.5]].map((c) => c), [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([a, b]) => [a / 2, b / 2]), [0, 1, 0]);
  const high = (x, y) => (cut(x, y) ? 0.32 : 1.28);
  for (const [x, y] of MASONRY) {
    const h = high(x, y);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nh = at(x + dx, y + dz) === "#" ? high(x + dx, y + dz) : 0;
      if (nh >= h) continue;
      const c = dx ? [[x + dx * 0.5, nh, y - 0.5], [x + dx * 0.5, nh, y + 0.5], [x + dx * 0.5, h, y + 0.5], [x + dx * 0.5, h, y - 0.5]] : [[x - 0.5, nh, y + dz * 0.5], [x + 0.5, nh, y + dz * 0.5], [x + 0.5, h, y + dz * 0.5], [x - 0.5, h, y + dz * 0.5]];
      sides.quad(c, c.map(([px, py, pz]) => [(dx ? pz : px) / 2 + (dx ? 0.37 : 0), py / 1.28]), [dx, 0, dz]);
    }
    tops.quad([[x - 0.5, h, y - 0.5], [x + 0.5, h, y - 0.5], [x + 0.5, h, y + 0.5], [x - 0.5, h, y + 0.5]], [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([a, b]) => [a / 2 + 0.5, b / 2]), [0, 1, 0]);
  }
  // trodden earth in the corridor and the cave, running a little way in under the rock
  for (const [x, y] of EARTH) {
    const x0 = x - 0.5 - (at(x - 1, y) === " " ? 0.5 : 0), x1 = x + 0.5 + (at(x + 1, y) === " " ? 0.5 : 0), z0 = y - 0.5 - (at(x, y - 1) === " " ? 0.5 : 0), z1 = y + 0.5 + (at(x, y + 1) === " " ? 0.5 : 0);
    dirt.quad([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([a, b]) => [a / 1.6, b / 1.6]), [0, 1, 0]);
  }
  g.add(floor.mesh(surf(0xffffff, { map: "flags", bump: "flags", depth: 0.03, rough: 0.86 })));
  g.add(sides.mesh(surf(0xffffff, { map: "masonry", bump: "masonry", depth: 0.045, rough: 0.92 })));
  g.add(tops.mesh(surf(0xb8b2a8, { map: "flags", bump: "flags", depth: 0.03, rough: 0.95 })));
  const earth = dirt.mesh(surf(0x7a6c5e, { map: "earth", bump: "earth", depth: 0.025, rough: 1 })); earth.material.polygonOffset = true; earth.material.polygonOffsetFactor = 1; earth.material.polygonOffsetUnits = 1; earth.castShadow = false; g.add(earth);
  g.add(rockSkin());
  // loose stones where the rock meets the floor, and a few stalagmites at the cave's edge
  const stones = [0, 1, 2].map((s) => ({ geo: looseStone(s + 1), list: [] })), dummy = new THREE.Object3D();
  for (let k = 0, n = 0; k < 2500 && n < 44; k++) {
    const wx = 8.5 + hash(k, 1, 40) * 8, wz = hash(k, 2, 41) * 9.5, gr = ground(wx, wz);
    if (gr.rise < 0.02 || gr.rise > 0.3 || fromOpen(wx, wz) < 0.06 || !NATURAL.some(([x, y]) => Math.abs(wx - x) <= 0.5 && Math.abs(wz - y) <= 0.5)) continue;
    const s = 0.035 + hash(k, 3, 42) ** 2 * 0.1;
    dummy.position.set(wx, Math.max(gr.y, 0) + s * 0.25, wz); dummy.rotation.set(hash(k, 4, 43) * 0.5, hash(k, 5, 44) * 6.3, hash(k, 6, 45) * 0.5); dummy.scale.setScalar(s); dummy.updateMatrix();
    stones[n++ % 3].list.push(dummy.matrix.clone());
  }
  for (const s of stones) { const m = new THREE.InstancedMesh(s.geo, surf(0x8c857a, { map: "rock", bump: "rock", depth: 0.02, rough: 0.95 }), s.list.length); s.list.forEach((mx, i) => m.setMatrixAt(i, mx)); m.castShadow = m.receiveShadow = true; g.add(m); }
  for (const [x, z, h] of [[13.35, 0.58, 0.62], [13.6, 0.7, 0.3], [15.44, 3.3, 0.5], [12.6, 5.3, 0.7], [12.78, 5.52, 0.28], [10.62, 2.1, 0.4]]) {
    const pts = []; for (let i = 0; i <= 10; i++) { const k = i / 10; pts.push(new THREE.Vector2(Math.max(0.0005, h * 0.2 * Math.pow(1 - k, 1.5) + 0.008 * (1 - k)), k * h)); }
    const geo = new THREE.LatheGeometry(pts, 10), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + (fb(p.getX(i) * 9 + x, p.getY(i) * 7 + p.getZ(i) * 9, 3) - 0.5) * 0.5; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, surf(0x857d70, { map: "rock", bump: "rock", depth: 0.03, rough: 0.8 })); m.position.set(x, Math.max(0, ground(x, z).y) - 0.03, z); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  // doorways: a timber frame, and in the east one a plank door standing open
  const timber = surf(0x4a3420, { rough: 0.85, bump: "streak", depth: 0.01 }), iron = surf(0x1c1b1a, { rough: 0.55, metal: 0.8, shine: 0.6 });
  const block = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
  for (const [x, y] of DOORS) {
    const alongX = at(x, y - 1) === "." || at(x, y + 1) === ".", low = open(x, y - 1) && alongX, ph = low ? 0.34 : 1.2;
    for (const s of [-1, 1]) block(alongX ? 0.12 : 0.16, ph, alongX ? 0.16 : 0.12, timber, alongX ? x + s * 0.44 : x, ph / 2, alongX ? y : y + s * 0.44);
    if (low) continue;
    block(alongX ? 1.02 : 0.2, 0.14, alongX ? 0.2 : 1.02, timber, x, 1.25, y);
    const leaf = new THREE.Group(); leaf.position.set(x + 0.1, 0, y - 0.4); leaf.rotation.y = 0.12; g.add(leaf);
    for (let k = 0; k < 4; k++) { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.12, 0.045), timber); pl.position.set(0.11 + k * 0.205, 0.58, 0); pl.castShadow = pl.receiveShadow = true; leaf.add(pl); }
    for (const by of [0.28, 0.9]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.045, 0.06), iron); band.position.set(0.42, by, 0); band.castShadow = true; leaf.add(band); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 5, 12), iron); ring.position.set(0.7, 0.6, 0.035); leaf.add(ring);
  }
  // torches on the room's north wall: each is a light of its own and leaves soot on the stone
  const flames = [], lights = [];
  for (const [x, y] of [[4, 1], [6, 1]]) {
    const tg = torch(flames); tg.position.set(x, 0.72, y + 0.62); tg.rotation.x = 0.22; g.add(tg);
    const hold = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.006, 5, 10), iron); hold.rotation.x = Math.PI / 2; hold.position.set(x, 0.86, y + 0.652); g.add(hold);
    block(0.02, 0.02, 0.16, iron, x, 0.86, y + 0.57);
    const smear = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), new THREE.MeshBasicMaterial({ map: t.soot, transparent: true, depthWrite: false })); smear.position.set(x, 1.0, y + 0.504); g.add(smear);
    const light = new THREE.PointLight(0xffb070, 6, 11, 1.6); light.position.set(x, 1.5, y + 0.95); light.castShadow = true; light.shadow.intensity = 0.85; light.shadow.mapSize.set(512, 512); light.shadow.bias = -0.003; light.shadow.normalBias = 0.03; light.shadow.camera.near = 0.05; g.add(light);
    lights.push({ light, base: 6 });
  }
  // what the stone throws back: a weak glow with no shadow, standing in for the light that bounces round a room
  const bounce = new THREE.PointLight(0xe8c8a8, 2.2, 11, 1.4); bounce.position.set(5, 3.4, 3.5); g.add(bounce);
  // a pool of standing water in the corridor
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24), surf(0x06090c, { rough: 0.05, shine: 2.2, opacity: 0.9 })); pool.rotation.x = -Math.PI / 2; pool.scale.set(1, 0.7, 1); pool.position.set(8, 0.006, 8.02); pool.receiveShadow = true; g.add(pool);
  g.userData.tick = (time) => {
    flickerSprites(flames, time);
    lights.forEach((l, i) => { l.light.intensity = l.base * (0.82 + 0.36 * vnoise(time * 6 + i * 17, i + 3)); });
  };
  return g;
}
