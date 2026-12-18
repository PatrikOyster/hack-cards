// Art lab: one small piece of dungeon (a lit room, a corridor through rock, a cave) built
// three ways: as the game draws it today, and in the two proposed looks.
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { mat } from "./models.js";
import { hash, vnoise, rbox } from "./lab-kit.js";

export const MAP = [
  "                  ",
  "  #######   ,,    ",
  "  #.....#  ,,,,   ",
  "  #.....+::,,,,,  ",
  "  #.....#  :,,,   ",
  "  #.....#  : ,,   ",
  "  ###+###  :      ",
  "     :     :      ",
  "     :::::::      ",
  "                  ",
];
export const ROOM = { x: 3, y: 2, w: 5, h: 4 };
const W = MAP[0].length, H = MAP.length;
const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? " " : MAP[y][x]);
const open = (x, y) => ".+:,".includes(at(x, y));
// walls with open ground just north of them are seen from behind: they stay low, as in the game
const cut = (x, y) => open(x, y - 1) || open(x - 1, y - 1) || open(x + 1, y - 1);
const DIR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const cells = (test) => { const out = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (test(at(x, y), x, y)) out.push([x, y]); return out; };
const MASONRY = cells((c) => c === "#"), ROCK = cells((c, x, y) => c === " " && DIR8.some(([dx, dy]) => open(x + dx, y + dy)));
const SLABS = cells((c) => c === "." || c === "+"), CORR = cells((c) => c === ":"), CAVE = cells((c) => c === ","), DOORS = cells((c) => c === "+");
const TORCHES = [[4, 1], [6, 1]];                       // on the room's north wall
const SHROOMS = [[12.3, 1.25], [14.45, 2.35], [13.6, 5.25]], CRYSTALS = [[15.3, 3.4], [11.2, 1.8]], SPIKES = [[11.25, 2.3], [14.55, 4.4], [12.25, 4.75], [13.4, 1.1], [15.2, 2.75]];

const tmpP = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpE = new THREE.Euler();
const M4 = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(tmpP.set(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz)), tmpS.set(sx, sy, sz));
const hsl = (h, s, l) => new THREE.Color().setHSL(h, s, l);
const hex = (c) => new THREE.Color(c);
function inst(geometry, material, entries) {
  if (!entries.length) return new THREE.Group();
  const m = new THREE.InstancedMesh(geometry, material, entries.length);
  entries.forEach((e, i) => { m.setMatrixAt(i, e.m); m.setColorAt(i, e.c); });
  return m;
}
const BOX = new THREE.BoxGeometry(1, 1, 1), white = (o = {}) => mat(0xffffff, { rough: 0.9, ...o });
function rockGeometry(seed, detail = 1) {
  let g = new THREE.IcosahedronGeometry(0.62, detail);
  g.deleteAttribute("normal"); g.deleteAttribute("uv");
  g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).multiplyScalar(0.78 + 0.4 * hash(i, seed, 7)); p.setXYZ(i, v.x, v.y, v.z); }
  g = g.toNonIndexed(); g.computeVertexNormals();
  return g;
}
const ROCKS = [0, 1, 2].map((s) => rockGeometry(s));
const runsAlongX = (x, y) => at(x - 1, y) === "#" || at(x + 1, y) === "#";
// A flame and its light, flickering; dust drifting in the light.
function flicker(group, flames, lights) {
  const motes = new THREE.BufferGeometry(), n = 70, pos = new Float32Array(n * 3), seed = [];
  for (let i = 0; i < n; i++) { const src = lights[i % lights.length]?.light.position || new THREE.Vector3(8, 1, 4); seed.push([src.x + (hash(i, 1) - 0.5) * 3.2, hash(i, 2) * 1.8, src.z + (hash(i, 3) - 0.2) * 2.4, hash(i, 4)]); }
  motes.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(motes, new THREE.PointsMaterial({ color: 0xffd8a0, size: 0.035, transparent: true, opacity: 0.5, depthWrite: false }));
  group.add(dust);
  group.userData.tick = (t) => {
    flames.forEach((f, i) => { const k = 0.85 + 0.3 * vnoise(t * 7 + i * 11, i); f.scale.set(f.userData.s[0] * (1.1 - k * 0.1), f.userData.s[1] * k, f.userData.s[2] * (1.1 - k * 0.1)); });
    lights.forEach((l, i) => { l.light.intensity = l.base * (0.8 + 0.4 * vnoise(t * 6 + i * 17, i + 3)); });
    for (let i = 0; i < n; i++) { const [x, y, z, ph] = seed[i]; pos[i * 3] = x + Math.sin(t * 0.3 + ph * 20) * 0.15; pos[i * 3 + 1] = (y + t * (0.03 + ph * 0.05)) % 1.8 + 0.1; pos[i * 3 + 2] = z + Math.cos(t * 0.25 + ph * 9) * 0.15; }
    motes.attributes.position.needsUpdate = true;
  };
}
const flame = (group, geo, material, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.userData.s = [sx, sy, sz]; group.add(m); return m; };
const lamp = (group, color, power, reach, x, y, z) => { const light = new THREE.PointLight(color, power, reach, 1.7); light.position.set(x, y, z); group.add(light); return { light, base: power }; };
const fire = () => mat(0xffa030, { glow: 0xff8020, glowI: 3 }), fireCore = () => mat(0xfff0a0, { glow: 0xffe070, glowI: 4 });
// Door frames, the same in every look: two posts, and a lintel where the wall is high.
function doorFrames(shape, wood) {
  const out = [];
  for (const [x, y] of DOORS) {
    const alongX = at(x, y - 1) === "." || at(x, y + 1) === ".", low = open(x, y - 1) && alongX, ph = low ? 0.34 : 1.2;
    for (const s of [-1, 1]) out.push({ m: M4(alongX ? x + s * 0.44 : x, ph / 2, alongX ? y : y + s * 0.44, 0.13, ph, 0.17), c: hex(wood) });
    if (!low) out.push({ m: M4(x, 1.25, y, alongX ? 1.04 : 0.2, 0.15, alongX ? 0.2 : 1.04), c: hex(wood) });
  }
  return inst(shape, white({ rough: 0.8 }), out);
}

// ------------------------------------------------------------- today ----
export function envNow() {
  const g = new THREE.Group();
  g.add(inst(new THREE.BoxGeometry(0.94, 0.3, 0.94), white({ rough: 0.95 }), SLABS.map(([x, y]) => {
    const h = hash(x, y), moss = hash(x, y, 3) < 0.06;
    return { m: M4(x, -0.15 - h * 0.03, y, 1, 1, 1, (hash(x, y, 1) - 0.5) * 0.04, (hash(x, y, 7) - 0.5) * 0.08, (hash(x, y, 2) - 0.5) * 0.04), c: hsl(moss ? 0.22 : 0.08 + h * 0.02, moss ? 0.2 : 0.08, 0.15 + h * 0.06) };
  })));
  g.add(inst(new THREE.BoxGeometry(1, 0.3, 1), white({ rough: 1 }), SLABS.map(([x, y]) => ({ m: M4(x, -0.19, y), c: hex(0x15110e) }))));
  g.add(inst(new THREE.BoxGeometry(1, 0.3, 1), white({ rough: 1 }), [...CORR, ...CAVE].map(([x, y]) => { const h = hash(x, y); return { m: M4(x, -0.2 - h * 0.04, y), c: hsl(0.07, 0.1, 0.12 + h * 0.05) }; })));
  const pebbles = [];
  for (const [x, y] of [...SLABS, ...CORR, ...CAVE]) for (let k = 0, n = at(x, y) === ":" ? 3 : hash(x, y, 9) < 0.15 ? 1 : 0; k < n; k++) {
    const s = 0.5 + hash(x, y, 10 + k) * 1.2;
    pebbles.push({ m: M4(x + (hash(x, y, 11 + k) - 0.5) * 0.8, 0, y + (hash(x, y, 12 + k) - 0.5) * 0.8, s, s * 0.6, s), c: hex(0xffffff) });
  }
  g.add(inst(new THREE.IcosahedronGeometry(0.07, 0), mat(0x5a5048), pebbles));
  const blocks = [], rocks = [[], [], []];
  for (const [x, y] of MASONRY) {
    const low = cut(x, y), courses = low ? 1 : 3, ch = low ? 0.32 : 0.42;
    for (let c = 0; c < courses; c++) for (let b = 0; b < 2; b++) {
      const alongX = (c + x + y) % 2 === 0, j = hash(x * 3 + b, y * 5 + c, 33), w = 0.47 + (j - 0.5) * 0.04;
      blocks.push({ m: M4((alongX ? x - 0.25 + b * 0.5 : x) + (j - 0.5) * 0.03, c * ch + ch / 2, (alongX ? y : y - 0.25 + b * 0.5) + (hash(x, y, c + b) - 0.5) * 0.03, alongX ? w : 0.98, ch - 0.04, alongX ? 0.98 : w, 0, (j - 0.5) * 0.06, 0),
        c: hsl(0.07 + j * 0.03, 0.06 + j * 0.04, (c === courses - 1 ? 0.24 : 0.18) + j * 0.06) });
    }
  }
  for (const [x, y] of ROCK) for (let k = 0, low = cut(x, y); k < (low ? 1 : 2); k++) {
    const h = hash(x, y, 20 + k), sy = low ? 0.35 + h * 0.2 : k ? 0.8 + h * 0.6 : 1.0 + h * 0.6;
    rocks[Math.floor(hash(x, y, 4 + k) * 3)].push({ m: M4(x + (hash(x, y, 70 + k) - 0.5) * 0.3, low ? 0.05 : k ? 0.2 : sy * 0.3, y + (hash(x, y, 80 + k) - 0.5) * 0.3, 0.9 + h * 0.5, sy, 0.9 + hash(x, y, 30 + k) * 0.5, hash(x, y, 40 + k) * 0.6, hash(x, y, 50 + k) * 6.28, hash(x, y, 60 + k) * 0.4),
      c: hsl(0.06 + h * 0.04, 0.1 + h * 0.06, 0.18 + hash(x, y, 90 + k) * 0.08) });
  }
  g.add(inst(BOX, white(), blocks));
  rocks.forEach((list, i) => g.add(inst(ROCKS[i], white(), list)));
  g.add(doorFrames(BOX, 0x5a3a1e));
  // one torch on the north wall: a stick and a flame, and one light for the whole room
  const flames = [];
  g.add(inst(BOX, mat(0xffffff), [{ m: M4(4, 0.95, 1.55, 0.08, 0.3, 0.08), c: hex(0x3a2a1a) }]));
  flames.push(flame(g, new THREE.ConeGeometry(0.07, 0.2, 5), fire(), 4, 1.18, 1.57));
  const room = lamp(g, 0xffd0a0, 9, Math.max(ROOM.w, ROOM.h) * 1.1 + 5, ROOM.x + (ROOM.w - 1) / 2, 3.2 + Math.max(ROOM.w, ROOM.h) * 0.15, ROOM.y + (ROOM.h - 1) / 2);
  g.userData.tick = (t) => { flames[0].scale.y = 0.9 + 0.2 * vnoise(t * 7, 1); room.light.intensity = 9; };
  return g;
}

// ------------------------------------------------- A: fine voxel ----
const PX = 1 / 6;
const LAYOUTS = [[[0, 0, 6, 6]], [[0, 0, 3, 6], [3, 0, 3, 6]], [[0, 0, 6, 3], [0, 3, 3, 3], [3, 3, 3, 3]], [[0, 0, 4, 4], [4, 0, 2, 4], [0, 4, 6, 2]], [[0, 0, 2, 2], [2, 0, 4, 2], [0, 2, 4, 4], [4, 2, 2, 4]]];
export function envVoxel() {
  const g = new THREE.Group(), flat = [], bricks = [], cols = [], bits = [];
  // room floor: flagstones of several sizes, laid in patterns, with chips of colour like pixels
  for (const [x, y] of SLABS) {
    for (const [sx, sz, w, d] of LAYOUTS[Math.floor(hash(x, y, 51) * LAYOUTS.length)]) {
      const h = hash(x * 6 + sx, y * 6 + sz, 52), moss = hash(x * 6 + sx, y * 6 + sz, 53) < 0.07;
      flat.push({ m: M4(x - 0.5 + (sx + w / 2) * PX, -0.15 - h * 0.03, y - 0.5 + (sz + d / 2) * PX, w * PX - 0.028, 0.3, d * PX - 0.028), c: moss ? hsl(0.25, 0.22, 0.13 + h * 0.04) : hsl(0.075 + h * 0.03, 0.07 + h * 0.05, 0.14 + hash(x + sx, y + sz, 54) * 0.08) });
    }
    for (let k = 0; k < 2; k++) { const i = Math.floor(hash(x, y, 55 + k) * 6), j = Math.floor(hash(x, y, 60 + k) * 6), l = hash(x, y, 65 + k); bits.push({ m: M4(x - 0.5 + (i + 0.5) * PX, 0.0, y - 0.5 + (j + 0.5) * PX, PX * 0.7, 0.02, PX * 0.7), c: hsl(0.08, 0.06, l < 0.5 ? 0.12 : 0.22) }); }
    flat.push({ m: M4(x, -0.2, y, 1, 0.3, 1), c: hex(0x0f0c0a) });
  }
  // corridor and cave floor: a field of small squares at slightly different heights
  for (const [x, y] of [...CORR, ...CAVE]) for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    const wx = x - 0.5 + (i + 0.5) * PX, wz = y - 0.5 + (j + 0.5) * PX, cave = at(x, y) === ",", n = vnoise(wx * 2.6, wz * 2.6, 6), h = hash(x * 6 + i, y * 6 + j, 57);
    const step = Math.floor(n * 4) * 0.018 + (h < 0.05 ? 0.03 : 0), moss = cave && hash(x * 6 + i, y * 6 + j, 58) < 0.05;
    flat.push({ m: M4(wx, -0.2 + step, wz, PX, 0.3, PX), c: moss ? hsl(0.27, 0.3, 0.13) : cave ? hsl(0.085 + n * 0.03, 0.14, 0.1 + h * 0.07) : hsl(0.07, 0.09, 0.09 + h * 0.06) });
  }
  // masonry: small bricks in a running bond, a few pushed out, a few missing, moss at the foot
  for (const [x, y] of MASONRY) {
    const low = cut(x, y), courses = low ? 1 : 5, ch = low ? 0.3 : 0.26, ax = runsAlongX(x, y);
    flat.push({ m: M4(x, courses * ch / 2 - 0.01, y, 0.95, courses * ch - 0.02, 0.95), c: hex(0x0e0b09) });
    for (let c = 0; c < courses; c++) {
      const cuts = (c + (ax ? y : x)) % 2 ? [-0.5, -1 / 3, 0, 1 / 3, 0.5] : [-0.5, -1 / 6, 1 / 6, 0.5];
      for (let i = 0; i + 1 < cuts.length; i++) for (const side of [-1, 1]) {
        const key = [Math.round((ax ? x : y) * 6 + cuts[i] * 6), (ax ? y : x) * 2 + side, c], j = hash(key[0], key[1], 70 + c), j2 = hash(key[0], key[1], 80 + c);
        if (c > 0 && c < courses - 1 && j2 < 0.035) continue;                                 // a brick has fallen out
        const top = c === courses - 1, len = cuts[i + 1] - cuts[i], mid = (cuts[i] + cuts[i + 1]) / 2, out = (j2 > 0.9 ? 0.03 : 0) + (j - 0.5) * 0.012;
        const moss = c === 0 && !low && j2 > 0.55 && j2 < 0.68;
        const px = ax ? x + mid : x + side * (0.25 + out), pz = ax ? y + side * (0.25 + out) : y + mid;
        bricks.push({ m: M4(px, c * ch + ch / 2 + (top && j2 < 0.12 ? 0.04 : 0), pz, ax ? len - 0.024 : 0.48, ch - 0.024, ax ? 0.48 : len - 0.024),
          c: moss ? hsl(0.26, 0.25, 0.14 + j * 0.04) : hsl(0.06 + j * 0.035, 0.08 + j * 0.06, (top ? 0.23 : c === 0 ? 0.14 : 0.17) + j2 * 0.08) });
      }
    }
  }
  // rock: columns of four to a square, rising in steps away from the open ground, in bands
  const CS = 0.25;
  for (const [x, y] of ROCK) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const wx = x - 0.5 + (i + 0.5) * CS, wz = y - 0.5 + (j + 0.5) * CS, low = cut(x, y);
    let dOpen = 9;
    for (const [dx, dy] of DIR8) if (open(x + dx, y + dy)) dOpen = Math.min(dOpen, Math.max(Math.abs(wx - (x + dx)), Math.abs(wz - (y + dy))) - 0.5);
    const n = vnoise(wx * 0.9, wz * 0.9, 3) * 0.65 + vnoise(wx * 2.3, wz * 2.3, 4) * 0.35;
    const h = Math.max(0.125, Math.round((low ? 0.16 + n * 0.24 : (0.75 + n * 1.0) * Math.min(1, 0.72 + dOpen * 0.5)) / 0.125) * 0.125), band = Math.round(h / 0.125);
    cols.push({ m: M4(wx, (h - 0.3) / 2, wz, CS, h + 0.3, CS), c: hsl(0.065 + (band % 3) * 0.01, 0.09 + 0.04 * (band % 2), 0.15 + (band % 4) * 0.026 + hash(x * 4 + i, y * 4 + j, 59) * 0.035) });
  }
  g.add(inst(BOX, white({ rough: 0.95 }), flat), inst(BOX, white(), bricks), inst(BOX, white(), cols), inst(BOX, white({ rough: 1 }), bits));
  g.add(doorFrames(BOX, 0x5a3a1e));
  // things that give the place life: wall torches that light the room themselves, glowing
  // fungus and crystals in the cave, stalagmites, a puddle, rubble
  const flames = [], lights = [], props = [];
  for (const [x, y] of TORCHES) {
    props.push({ m: M4(x, 0.84, y + 0.57, 0.12, 0.06, 0.16), c: hex(0x22201e) }, { m: M4(x, 0.97, y + 0.62, 0.07, 0.24, 0.07), c: hex(0x5a3418) }, { m: M4(x, 1.09, y + 0.62, 0.13, 0.05, 0.13), c: hex(0x22201e) });
    flames.push(flame(g, BOX, fire(), x, 1.18, y + 0.62, 0.11, 0.13, 0.11), flame(g, BOX, fireCore(), x, 1.27, y + 0.62, 0.06, 0.09, 0.06));
    lights.push(lamp(g, 0xff9a50, 7, 7, x, 1.3, y + 0.85));
  }
  const glowA = mat(0x1fb894, { glow: 0x18b890, glowI: 1.1 }), glowC = mat(0x8a60e0, { glow: 0x7040e0, glowI: 1.3 });
  SHROOMS.forEach(([x, z], k) => {
    for (const [ox, oz, s] of [[0, 0, 1], [0.2, 0.1, 0.7], [-0.12, 0.19, 0.55]]) {
      props.push({ m: M4(x + ox, 0.07 * s, z + oz, 0.06 * s, 0.16 * s, 0.06 * s), c: hex(0xd8d0c0) });
      const cap = new THREE.Mesh(BOX, glowA); cap.position.set(x + ox, 0.17 * s, z + oz); cap.scale.set(0.2 * s, 0.06 * s, 0.2 * s); g.add(cap);
      const tip = new THREE.Mesh(BOX, glowA); tip.position.set(x + ox, 0.215 * s, z + oz); tip.scale.set(0.11 * s, 0.04 * s, 0.11 * s); g.add(tip);
    }
    lights.push(lamp(g, 0x50ffd0, 0.7, 2.6, x, 0.4, z));
  });
  CRYSTALS.forEach(([x, z]) => {
    for (const [ox, oz, h] of [[0, 0, 0.42], [0.13, 0.06, 0.26], [-0.1, 0.1, 0.2]]) { const c = new THREE.Mesh(BOX, glowC); c.position.set(x + ox, h / 2, z + oz); c.scale.set(0.09, h, 0.09); g.add(c); }
    lights.push(lamp(g, 0xa070ff, 0.9, 2.8, x, 0.5, z));
  });
  for (const [x, z] of SPIKES) for (let k = 0, w = 0.24; k < 4; k++, w *= 0.68) props.push({ m: M4(x, 0.07 + k * 0.13, z, w, 0.14, w), c: hsl(0.07, 0.1, 0.16 + k * 0.025) });
  for (let k = 0; k < 26; k++) { const [x, y] = [...SLABS, ...CORR][Math.floor(hash(k, 3, 90) * (SLABS.length + CORR.length))], s = 0.04 + hash(k, 5, 91) * 0.06; props.push({ m: M4(x + (hash(k, 7, 92) - 0.5) * 0.9, s / 2, y + (hash(k, 9, 93) - 0.5) * 0.9, s, s, s), c: hsl(0.07, 0.08, 0.2 + hash(k, 1, 94) * 0.1) }); }
  g.add(inst(BOX, white({ rough: 0.9 }), props));
  const puddle = new THREE.Mesh(BOX, mat(0x0a1826, { rough: 0.05, metal: 0.4 })); puddle.position.set(8, 0.005, 8); puddle.scale.set(0.66, 0.02, 0.5); g.add(puddle);
  lights.push(lamp(g, 0xffd0a0, 2.5, 12, ROOM.x + (ROOM.w - 1) / 2, 3.6, ROOM.y + (ROOM.h - 1) / 2));
  flicker(g, flames, lights);
  return g;
}

// ---------------------------------------------- B: soft low-poly ----
export function envSoft() {
  const g = new THREE.Group(), stone = rbox(1, 1, 1, 0.12), flag = rbox(1, 1, 1, 0.07);
  const flags = [], base = [], lumps = [[], [], []], stones = [], caps = [], layers = [[], [], []];
  // room floor: worn flagstones with rounded edges, some split in two
  for (const [x, y] of SLABS) {
    const split = hash(x, y, 51) < 0.3, alongX = hash(x, y, 52) < 0.5;
    for (let k = 0; k < (split ? 2 : 1); k++) {
      const h = hash(x * 2 + k, y, 53), o = split ? (k - 0.5) * 0.48 : 0;
      flags.push({ m: M4(x + (alongX ? o : 0), -0.12 - h * 0.03, y + (alongX ? 0 : o), split && alongX ? 0.45 : 0.93, 0.26, split && !alongX ? 0.45 : 0.93, (hash(x, y, 1 + k) - 0.5) * 0.05, (hash(x, y, 7 + k) - 0.5) * 0.06, (hash(x, y, 2 + k) - 0.5) * 0.05),
        c: hash(x * 2 + k, y, 54) < 0.07 ? hsl(0.24, 0.2, 0.15) : hsl(0.085 + h * 0.025, 0.09, 0.15 + hash(x + k, y, 55) * 0.08) });
    }
    base.push({ m: M4(x, -0.21, y, 1, 0.3, 1), c: hex(0x100d0b) });
  }
  // corridor and cave floor: trodden earth with flat stones bedded in it
  for (const [x, y] of [...CORR, ...CAVE]) {
    const cave = at(x, y) === ",";
    base.push({ m: M4(x, -0.2, y, 1, 0.3, 1), c: cave ? hsl(0.08, 0.16, 0.085) : hsl(0.07, 0.1, 0.075) });
    for (let k = 0, n = cave ? 7 : 5; k < n; k++) {
      const h = hash(x, y, 60 + k), s = (cave ? 0.34 : 0.28) + h * 0.3;
      lumps[k % 3].push({ m: M4(x + (hash(x, y, 70 + k) - 0.5) * 0.85, -0.06 + h * 0.025, y + (hash(x, y, 80 + k) - 0.5) * 0.85, s, 0.1 + h * 0.05, s * (0.8 + hash(x, y, 85 + k) * 0.4), 0, h * 6.28, 0),
        c: cave ? hsl(0.085 + h * 0.03, 0.15, 0.12 + hash(x, y, 90 + k) * 0.07) : hsl(0.07, 0.09, 0.11 + hash(x, y, 90 + k) * 0.06) });
    }
  }
  // masonry: rounded stones of uneven length, a cap stone on top, a taller post at each corner
  for (const [x, y] of MASONRY) {
    const low = cut(x, y), courses = low ? 1 : 3, ch = low ? 0.3 : 0.4, ax = runsAlongX(x, y), corner = !low && runsAlongX(x, y) && (at(x, y - 1) === "#" || at(x, y + 1) === "#");
    base.push({ m: M4(x, courses * ch / 2, y, 0.9, courses * ch - 0.03, 0.9), c: hex(0x0e0b09) });
    for (let c = 0; c < courses; c++) {
      const split = (c % 2 ? 0.15 : -0.15) + (hash(x, y, 30 + c) - 0.5) * 0.22;
      for (const [a, b] of [[-0.5, split], [split, 0.5]]) {
        const j = hash(Math.round(x * 3 + a * 3), y * 5 + c, 33), len = b - a, mid = (a + b) / 2, moss = c === 0 && !low && hash(x + a, y, 34) < 0.2;
        stones.push({ m: M4(ax ? x + mid : x, c * ch + ch / 2, ax ? y : y + mid, ax ? len - 0.02 : 0.97 + j * 0.04, ch - 0.02, ax ? 0.97 + j * 0.04 : len - 0.02, 0, (j - 0.5) * 0.05, 0),
          c: moss ? hsl(0.24, 0.22, 0.16) : hsl(0.075 + j * 0.03, 0.07 + j * 0.04, (c === courses - 1 ? 0.22 : 0.165) + j * 0.06) });
      }
    }
    if (!low) caps.push({ m: M4(x, courses * ch + 0.045, y, 1.06, 0.1, 1.06), c: hsl(0.08, 0.07, 0.27 + hash(x, y, 36) * 0.04) });
    if (corner) { caps.push({ m: M4(x, courses * ch + 0.2, y, 0.86, 0.22, 0.86), c: hsl(0.08, 0.07, 0.24) }, { m: M4(x, courses * ch + 0.36, y, 1.0, 0.1, 1.0), c: hsl(0.08, 0.07, 0.29) }); }
  }
  // rock: flat layers lying on each other, so the cave walls show their strata
  for (const [x, y] of ROCK) for (let k = 0, low = cut(x, y), n = low ? 1 : 3; k < n; k++) {
    const h = hash(x, y, 20 + k), w = 1.3 - k * 0.24 + h * 0.25;
    layers[Math.floor(hash(x, y, 4 + k) * 3)].push({ m: M4(x + (hash(x, y, 70 + k) - 0.5) * 0.25, low ? 0.06 : 0.16 + k * 0.4, y + (hash(x, y, 80 + k) - 0.5) * 0.25, w, low ? 0.4 : 0.56, 1.3 - k * 0.24 + hash(x, y, 30 + k) * 0.25, (hash(x, y, 40 + k) - 0.5) * 0.12, h * 6.28, (hash(x, y, 60 + k) - 0.5) * 0.12),
      c: k % 2 ? hsl(0.055, 0.09, 0.225 + h * 0.04) : hsl(0.07, 0.13, 0.15 + h * 0.04) });
  }
  g.add(inst(flag, white({ rough: 0.95 }), flags), inst(BOX, white({ rough: 1 }), base), inst(stone, white(), stones), inst(flag, white(), caps));
  lumps.forEach((list, i) => g.add(inst(ROCKS[i], white({ rough: 1 }), list)));
  layers.forEach((list, i) => g.add(inst(ROCKS[i], white(), list)));
  g.add(doorFrames(rbox(1, 1, 1, 0.1), 0x5a3a1e));
  // life: torches in iron rings, crystals and fungus that glow, stalagmites, moss, a puddle
  const flames = [], lights = [], iron = mat(0x24221f, { metal: 0.6, rough: 0.5 });
  for (const [x, y] of TORCHES) {
    const hold = new THREE.Group(); hold.position.set(x, 0.92, y + 0.56); hold.rotation.x = 0.38; g.add(hold);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, 5, 10), iron); ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; hold.add(ring);
    hold.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.34, 8), mat(0x5a3418)));
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.035, 0.07, 8), iron); cup.position.y = 0.19; hold.add(cup);
    flames.push(flame(g, new THREE.IcosahedronGeometry(0.08, 1), fire(), x, 1.23, y + 0.66, 0.85, 1.5, 0.85), flame(g, new THREE.IcosahedronGeometry(0.04, 1), fireCore(), x, 1.21, y + 0.66, 0.85, 1.4, 0.85));
    lights.push(lamp(g, 0xff9a50, 7, 7, x, 1.3, y + 0.85));
  }
  const glowA = mat(0x1fb894, { glow: 0x18b890, glowI: 1.1 }), glowC = mat(0x6080e0, { glow: 0x4060e0, glowI: 1.3, rough: 0.3 });
  SHROOMS.forEach(([x, z]) => {
    for (const [ox, oz, s] of [[0, 0, 1], [0.2, 0.1, 0.7], [-0.12, 0.19, 0.55]]) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * s, 0.035 * s, 0.16 * s, 7), mat(0xd8d0c0)); stem.position.set(x + ox, 0.08 * s, z + oz); stem.rotation.z = (ox - 0.05) * 1.2; g.add(stem);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.12 * s, 9, 4, 0, Math.PI * 2, 0, Math.PI * 0.5), glowA); cap.position.set(x + ox, 0.15 * s, z + oz); cap.scale.y = 0.7; g.add(cap);
    }
    lights.push(lamp(g, 0x50ffd0, 0.7, 2.6, x, 0.4, z));
  });
  CRYSTALS.forEach(([x, z]) => {
    for (const [ox, oz, h, tilt] of [[0, 0, 0.5, 0.1], [0.13, 0.05, 0.32, 0.45], [-0.11, 0.09, 0.26, -0.5], [0.03, -0.1, 0.2, 0.2]]) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), glowC); c.position.set(x + ox, h * 0.42, z + oz); c.scale.set(1, h / 0.18, 1); c.rotation.z = tilt; c.rotation.y = ox * 9; g.add(c); }
    lights.push(lamp(g, 0x7090ff, 0.9, 2.8, x, 0.5, z));
  });
  const spikes = [], moss = [];
  SPIKES.forEach(([x, z], k) => { for (const [ox, oz, s] of [[0, 0, 1], [0.17, 0.08, 0.55]]) spikes.push({ m: M4(x + ox, 0.32 * s, z + oz, s, s, s, (hash(k, 1, 95) - 0.5) * 0.2, k, (hash(k, 2, 96) - 0.5) * 0.2), c: hsl(0.07, 0.11, 0.2 + hash(k, 3, 97) * 0.05) }); });
  g.add(inst(new THREE.ConeGeometry(0.15, 0.64, 6), white(), spikes));
  for (const [x, z] of [[3.1, 2.05], [5.3, 1.95], [7.2, 4.6], [2.95, 5.2], [9.4, 2.6], [11.5, 6.2], [6.7, 7.6], [12.4, 0.75], [15.4, 4.4]]) for (let k = 0; k < 3; k++) { const s = 0.07 + hash(x * 9, z * 9, k) * 0.07; moss.push({ m: M4(x + (hash(x * 7, z, k) - 0.5) * 0.3, s * 0.4, z + (hash(x, z * 7, k) - 0.5) * 0.24, s * 1.4, s * 0.8, s * 1.4, 0, k * 2, 0), c: hsl(0.26 + hash(k, x * 3, 98) * 0.05, 0.38, 0.13 + hash(k, z * 3, 99) * 0.05) }); }
  g.add(inst(new THREE.IcosahedronGeometry(1, 0), white({ rough: 1 }), moss));
  const puddle = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.02, 14), mat(0x0a1826, { rough: 0.05, metal: 0.4 })); puddle.position.set(8, -0.005, 8); puddle.scale.set(1, 1, 0.68); g.add(puddle);
  lights.push(lamp(g, 0xffd0a0, 2.5, 12, ROOM.x + (ROOM.w - 1) / 2, 3.6, ROOM.y + (ROOM.h - 1) / 2));
  flicker(g, flames, lights);
  return g;
}
