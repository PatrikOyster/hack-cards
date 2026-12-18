// Models of items, stairs, fixtures and traps, built with the same kit as the figures (shapes.js):
// turned wood and glass, forged blades with a ridge, leather with a grain, worn stone.
// Everything stands on y = 0 and faces +Z; a weapon lies along +Z with its grip at the origin.
import * as THREE from "three";
import { makeMonster, makeHero, wear } from "./figures.js";
import { UP, cached, put, grp, limb, orb, turned, spike, hose, rbox, hoop, stone, cloak, blend, shade, M, clothM, leatherM, boneM, ironM, goldM, woodM, glowM, statueStone } from "./shapes.js";
export { makeMonster, makeHero, shade };

// The old flat-shaded material, still used by the view for a few plain things.
const matCache = new Map();
export function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, flatShading: true, roughness: o.rough ?? 0.8, metalness: o.metal ?? 0.05,
      emissive: o.glow ? new THREE.Color(o.glow) : new THREE.Color(0), emissiveIntensity: o.glowI ?? 1,
      transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, depthWrite: o.opacity === undefined,
    });
    matCache.set(key, m);
  }
  return m;
}

// ----------------------------------------------------------------- parts ----
const Y = 0.03, V = new THREE.Vector3(), HSL = {};
const along = (g, z0, z1, radii, m, y = Y, seg = 8, x = 0) => limb(g, [x, y, z0], [x, y, z1], radii, m, seg);
const across = (g, x0, x1, radii, m, y = Y, z = 0, seg = 8) => limb(g, [x0, y, z], [x1, y, z], radii, m, seg);
const flat = (o) => { o.rotation.x = Math.PI / 2; return o; };          // lays a ring or a disc down
const dull = (hex) => new THREE.Color(hex).getHSL(HSL).s < 0.2;         // a grey thing is taken for metal
const stoneM = (c = 0x8f887e) => M(c, { rough: 0.95, map: "rock", bump: "rock", depth: 0.02 });
const glassM = () => M(0xdfeef2, { opacity: 0.3, rough: 0.05 });
const brassM = () => M(0xb8923a, { rough: 0.4, metal: 0.6 });
const parchment = () => M(0xd9c79c, { rough: 0.95, bump: "grain", depth: 0.004 });
// A spike pointing any way.
function thorn(g, at, dir, r, h, m, seg = 6) { const s = spike(g, r, h, m, at[0], at[1], at[2], seg); s.quaternion.setFromUnitVectors(UP, V.set(...dir).normalize()); return s; }
// A forged blade lying along +Z: a flat diamond in section, narrowing to its point. bend curves it to one side.
function blade(g, len, w, t, m, o = {}) {
  const tip = o.tip ?? Math.min(0.14, len * 0.3), bend = o.bend ?? 0;
  const geo = cached(`blade${len},${w},${t},${tip},${bend}`, () => {
    const n = 12, rows = [], pos = [];
    for (let i = 0; i <= n; i++) {
      const z = len * i / n, k = (z > len - tip ? Math.pow(Math.max(0, len - z) / tip, 0.75) : 1) * (1 - 0.12 * i / n), bx = bend * (i / n) ** 2, back = bend ? -w * 0.22 * k : 0;
      rows.push([[bx - w / 2 * k, 0, z], [bx + back, t / 2 * Math.sqrt(k), z], [bx + w / 2 * k, 0, z], [bx + back, -t / 2 * Math.sqrt(k), z]]);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = rows[i][j], b = rows[i][(j + 1) % 4], c = rows[i + 1][j], d = rows[i + 1][(j + 1) % 4]; pos.push(...a, ...c, ...b, ...b, ...c, ...d); }
    const out = new THREE.BufferGeometry(); out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); out.computeVertexNormals();
    return out;
  });
  return put(g, geo, m, 0, o.y ?? Y, o.z ?? 0);
}
// A shape cut from a sheet with its edges eased: pts are (x, z) on the floor, or (x, y) if it stands.
function plate(g, key, pts, depth, m, bevel = 0.008, upright = false) {
  const geo = cached(`plate${key},${depth},${bevel},${upright}`, () => {
    const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    const e = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
    e.translate(0, 0, -depth / 2); if (!upright) e.rotateX(Math.PI / 2);
    return e;
  });
  return put(g, geo, m);
}
const AXE = [[-0.03, -0.04], [-0.03, 0.04], [0.05, 0.045], [0.14, 0.1], [0.2, 0.15], [0.235, 0.075], [0.25, 0], [0.235, -0.075], [0.2, -0.15], [0.14, -0.1], [0.05, -0.045]];
const STAR = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, r = i % 2 ? 0.042 : 0.13; return [Math.sin(a) * r, Math.cos(a) * r]; });
const LEAF = [[0, -0.1], [0.035, -0.05], [0.045, 0.01], [0.03, 0.06], [0, 0.11], [-0.03, 0.06], [-0.045, 0.01], [-0.035, -0.05]];
const KITE = [[0, -0.36], [0.14, -0.2], [0.24, 0.02], [0.25, 0.2], [0.2, 0.28], [0, 0.31], [-0.2, 0.28], [-0.25, 0.2], [-0.24, 0.02], [-0.14, -0.2]];
// A cut stone: a table, a crown and a point, in facets.
function gem(g, r, hex, x = 0, y = 0, z = 0) {
  const m = put(g, cached("gem", () => new THREE.LatheGeometry([[0.001, -0.9], [0.78, 0.12], [0.5, 0.52], [0.001, 0.52]].map(([a, b]) => new THREE.Vector2(a, b)), 8)), M(hex, { rough: 0.1, metal: 0.2, flat: true, glow: shade(hex, 0.5), glowI: 0.25 }), x, y, z);
  m.scale.setScalar(r); return m;
}
// A candle flame: a small bright teardrop (a mesh, so that it also shows on an item's card).
function flame(g, x, y, z, s = 1) { const f = turned(g, [[0.001, 0], [0.016, 0.012], [0.02, 0.03], [0.011, 0.056], [0.001, 0.08]], glowM(0xffc060, 1.6), 8); f.position.set(x, y, z); f.scale.setScalar(s); return f; }
function candle(g, x, y, z, h = 0.2, r = 0.03) {
  const c = turned(g, [[0.001, 0], [r * 1.12, 0], [r, h * 0.12], [r * 0.94, h], [r * 0.5, h + 0.004], [0.001, h - 0.006]], M(0xe9e0c6, { rough: 0.55 }), 10); c.position.set(x, y, z);
  limb(g, [x, y + h - 0.006, z], [x, y + h + 0.012, z], [0.003, 0.003], M(0x1a1410), 4);
  return flame(g, x, y + h + 0.008, z, r / 0.03);
}

// Puts the visible equipment on the hero (weapon, shield, helm, cloak, armour).
// Where along a weapon the hand closes (from its middle, towards the point), how far its point is raised, how far it is turned out from the body
// and, for a blade, how far it is rolled from lying flat (so that it shows from above).
const HELD = { sword: [-0.085, 0.3, 0.4, 0.7], dagger: [-0.065, 0.2, 0.35, 0.7], axe: [-0.24, 0.55, 0.4, 0.9], mace: [-0.2, 0.55, 0.4], hammer: [-0.2, 0.55, 0.4], club: [-0.22, 0.45, 0.4], flail: [-0.22, 0.5, 0.35],
  spear: [-0.1, 1.42, 0], staff: [-0.08, 1.42, 0], polearm: [-0.15, 1.42, 0], trident: [-0.1, 1.42, 0], bow: [0, 1.45, 0], crossbow: [-0.1, 0.1, 0.25] };
export function dressHero(hero, gear, looks) {
  const ud = hero.userData;
  for (const k of ["weaponMesh", "shieldMesh", "helmMesh", "cloakMesh", "bodyMesh"]) {
    if (ud[k]) { for (const m of [].concat(ud[k])) m.removeFromParent(); ud[k] = null; }
  }
  if (gear.weapon) {
    // the hand closes on the grip: a blade is carried ahead and a little out, a spear or a bow upright
    const def = gear.weapon.def, [at, tilt, out, roll = Math.PI / 2] = HELD[def.shape] || [0, 0.3, 0.3], w = new THREE.Group(), m = makeItemModel(def, looks);
    m.position.set(0, -Y, -at * (def.two || def.big ? 1.35 : 1)); w.add(m);
    w.rotation.order = "YXZ"; w.rotation.set(-tilt, out, roll);
    w.position.set(0.008, -0.4, 0.05); w.scale.setScalar(0.85);
    ud.arms[1].add(w); ud.weaponMesh = w;
  }
  if (gear.shield) {
    const s = makeItemModel(gear.shield.def, looks);
    s.rotation.set(0, -Math.PI / 2, 0); s.position.set(-0.27, 0.5, 0.05); s.scale.setScalar(0.7);
    ud.body.add(s); ud.shieldMesh = s;
  }
  if (ud.gnomeHat) ud.gnomeHat.visible = !gear.head;
  if (gear.head) ud.helmMesh = wear.helm(hero, gear.head.def.tint, metallic(gear.head.def), gear.head.def.id === "dunce cap");
  if (gear.cloak) ud.cloakMesh = wear.cloak(hero, gear.cloak.def.tint);
  if (gear.body) ud.bodyMesh = wear.body(hero, gear.body.def.tint, gear.body.def.plate);
}
const metallic = (def) => !!(def.metal || def.plate || /brilliance/.test(def.id) || (def.shape !== "cloak" && dull(def.tint) && new THREE.Color(def.tint).getHSL(HSL).l > 0.45));

// ---------------------------------------------------------------- items ----
// Three bottles; which one a potion comes in follows its look, never what it is.
const BOTTLES = [
  [[0.001, 0], [0.1, 0.005], [0.16, 0.06], [0.17, 0.15], [0.13, 0.25], [0.06, 0.31], [0.045, 0.36], [0.045, 0.42], [0.058, 0.435], [0.05, 0.45]],
  [[0.001, 0], [0.085, 0.005], [0.1, 0.03], [0.1, 0.26], [0.06, 0.33], [0.04, 0.37], [0.04, 0.44], [0.052, 0.455], [0.045, 0.47]],
  [[0.001, 0], [0.17, 0.005], [0.185, 0.03], [0.09, 0.24], [0.05, 0.3], [0.05, 0.38], [0.062, 0.395], [0.055, 0.41]],
];
function filled(pts, level) {          // the bottle's inside, up to where the drink stands
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const [r, y] = pts[i];
    if (y <= level) { out.push([Math.max(0.001, r * 0.86), y + 0.012]); continue; }
    const [r0, y0] = pts[i - 1], k = (level - y0) / (y - y0); out.push([(r0 + (r - r0) * k) * 0.86, level]); break;
  }
  out.push([0.001, level]);
  return out;
}

// looks: appearance map; models of unidentified things follow their look.
export function makeItemModel(def, looks) {
  const g = new THREE.Group();
  const look = looks?.[def.id];
  switch (def.cat) {
    case "weapon": weaponModel(g, def); break;
    case "armor": armorModel(g, def); break;
    case "potion": {
      const hex = look?.hex ?? 0x8090a0, pts = BOTTLES[hex % 3], top = pts[pts.length - 1][1];
      turned(g, filled(pts, top * 0.56), M(hex, { rough: 0.25, glow: shade(hex, 0.5), glowI: 0.28 }), 16);
      turned(g, pts, glassM(), 16);
      turned(g, [[0.001, -0.03], [0.036, -0.03], [0.042, 0.03], [0.001, 0.034]], M(0x9a7042, { rough: 0.9, bump: "grain", depth: 0.006 }), 10).position.y = top;
      break;
    }
    case "scroll": {
      const paper = parchment(), inner = M(0x8d7a50, { rough: 1 });
      across(g, -0.2, 0.2, [0.05, 0.052, 0.05], paper, 0.055, 0, 12);
      for (const sx of [-1, 1]) orb(g, 0.034, inner, sx * 0.232, 0.055, 0, 0.25, 1, 1);
      rbox(g, 0.37, 0.006, 0.25, 0.003, paper, 0, 0.006, 0.15);
      across(g, -0.185, 0.185, [0.016, 0.016], paper, 0.018, 0.285, 8);
      for (let i = 0; i < 4; i++) rbox(g, 0.27 - (i % 2) * 0.07, 0.003, 0.012, 0.0015, M(0x3f2c20, { rough: 1 }), -(i % 2) * 0.035, 0.011, 0.085 + i * 0.045);
      const band = hoop(g, 0.054, 0.006, clothM(0x8a1c1c), 0.06, 0.055, 0, 16); band.rotation.y = Math.PI / 2;
      orb(g, 0.03, M(0x9a1a1a, { rough: 0.4 }), 0.06, 0.1, 0.03, 1, 0.45, 1);
      break;
    }
    case "spellbook": {
      const hex = look?.hex ?? 0x7a4a2a, cover = M(hex, { rough: 0.6, bump: "grain", depth: 0.008 }), dark = M(shade(hex, 0.45), { rough: 0.6, bump: "grain", depth: 0.008 });
      rbox(g, 0.34, 0.03, 0.44, 0.012, cover, 0, 0.015, 0);
      rbox(g, 0.305, 0.075, 0.41, 0.008, M(0xe2d8bc, { rough: 0.95, bump: "streak", depth: 0.008 }), 0.012, 0.066, 0);
      rbox(g, 0.34, 0.03, 0.44, 0.012, cover, 0, 0.117, 0);
      along(g, -0.215, 0.215, [0.066, 0.066], dark, 0.066, 10, -0.166).scale.x = 0.36;
      for (const z of [-0.12, 0.12]) rbox(g, 0.345, 0.008, 0.02, 0.003, dark, 0, 0.133, z);
      for (const [sx, sz] of [[1, 1], [1, -1]]) rbox(g, 0.05, 0.036, 0.05, 0.01, brassM(), sx * 0.148, 0.117, sz * 0.198);
      flat(hoop(g, 0.045, 0.006, brassM(), 0.02, 0.134, 0, 16)); orb(g, 0.02, brassM(), 0.02, 0.134, 0, 1, 0.5, 1);
      break;
    }
    case "ring": {
      hoop(g, 0.11, 0.02, goldM(), 0, 0.132, 0, 28);
      turned(g, [[0.03, 0], [0.05, 0.02], [0.052, 0.045]], M(0xd2a63c, { rough: 0.35, metal: 0.7, both: true }), 10).position.y = 0.236;
      gem(g, 0.052, look?.hex ?? 0xffffff, 0, 0.292, 0);
      break;
    }
    case "amulet": {
      hoop(g, 0.15, 0.007, goldM(), 0, 0.27, 0, 28);
      hoop(g, 0.016, 0.005, goldM(), 0, 0.118, 0, 10).rotation.y = Math.PI / 2;
      const frame = turned(g, [[0.001, -0.01], [0.07, -0.01], [0.08, 0.004], [0.066, 0.016], [0.001, 0.012]], goldM(), 16); frame.rotation.x = Math.PI / 2; frame.position.set(0, 0.05, 0);
      const jewel = gem(g, 0.05, look?.hex ?? 0xffffff, 0, 0.05, 0.022); jewel.rotation.x = Math.PI / 2; jewel.scale.set(0.05, 0.03, 0.05);
      break;
    }
    case "wand": {
      const hex = look?.hex ?? 0x8a6a4a;
      across(g, -0.3, 0.29, [0.017, 0.018, 0.015, 0.012, 0.01], M(hex, { rough: 0.5, metal: 0.25 }), Y, 0, 8);
      for (const x of [-0.21, -0.13]) across(g, x - 0.012, x + 0.012, [0.021, 0.021], goldM(), Y, 0, 8);
      orb(g, 0.024, goldM(), -0.315, Y, 0);
      orb(g, 0.02, M(0xe8f0ff, { glow: 0x90b0ff, glowI: 1.1, rough: 0.2 }), 0.305, Y, 0);
      break;
    }
    case "food": if (def.corpse) corpseModel(g, def.corpse); else foodModel(g, def); break;
    case "box": {
      if (def.id === "chest") {                             // the mimic in figures.js copies this, plank for plank
        const wood = woodM(0x6a4426), band = ironM(0x7c7e84);
        rbox(g, 0.7, 0.4, 0.46, 0.03, wood, 0, 0.2, 0); rbox(g, 0.7, 0.16, 0.46, 0.06, wood, 0, 0.47, 0);
        for (const x of [-0.25, 0.25]) { rbox(g, 0.05, 0.42, 0.48, 0.01, band, x, 0.2, 0); rbox(g, 0.05, 0.18, 0.48, 0.02, band, x, 0.47, 0); }
        rbox(g, 0.09, 0.11, 0.02, 0.008, goldM(), 0, 0.33, 0.235);
        for (const sx of [-1, 1]) orb(g, 0.024, goldM(), sx * 0.16, 0.485, 0.225);
      } else {                                              // a crate of boards, battened at the corners
        const wood = woodM(0x8f7146), dark = woodM(0x5e452a);
        rbox(g, 0.7, 0.42, 0.5, 0.015, wood, 0, 0.21, 0);
        for (const y of [0.14, 0.28]) rbox(g, 0.708, 0.008, 0.508, 0.003, M(0x2a1e12, { rough: 1 }), 0, y, 0);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) rbox(g, 0.06, 0.43, 0.06, 0.012, dark, sx * 0.335, 0.215, sz * 0.235);
        rbox(g, 0.76, 0.04, 0.56, 0.012, wood, 0, 0.44, 0);
        for (const sx of [-1, 1]) rbox(g, 0.07, 0.046, 0.565, 0.012, dark, sx * 0.25, 0.44, 0);
      }
      break;
    }
    case "tool": toolModel(g, def, look); break;
    case "goal": {                                          // the Ember Crown
      const au = M(0xd9a030, { metal: 0.75, rough: 0.28, both: true, glow: 0xff5010, glowI: 0.18 });
      turned(g, [[0.19, 0.04], [0.2, 0.06], [0.2, 0.13], [0.205, 0.15]], au, 24);
      for (const y of [0.045, 0.145]) flat(hoop(g, 0.2, 0.012, au, 0, y, 0, 28));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
        const p = spike(g, 0.045, 0.15, au, x * 0.2, 0.15, z * 0.2, 4); p.scale.z = 0.012; p.rotation.y = a;
        orb(g, 0.022, M(0xff5a20, { glow: 0xff3a00, glowI: 1.6, rough: 0.2 }), x * 0.208, 0.095, z * 0.208);
      }
      break;
    }
  }
  return g;
}

function weaponModel(g, def) {
  const s = def.shape, tint = def.tint ?? 0xc2c7cf, glow = def.glow ? { glow: def.glow, glowI: 0.6 } : {};
  const edge = M(tint, { metal: 0.65, rough: 0.3, both: true, flat: true, ...glow }), iron = M(def.tint ?? 0xa4a9b1, { metal: 0.65, rough: 0.36, both: true, ...glow });
  const wood = woodM(0x6a4a2a), grip = leatherM(0x3a2414);
  if (s === "sword" || s === "dagger") {
    const len = s === "dagger" ? 0.36 : def.len, w = s === "dagger" ? 0.055 : def.two ? 0.085 : 0.07, hilt = (s === "dagger" ? 0.13 : 0.17) * (def.two ? 1.45 : 1);
    blade(g, len, w, 0.02, edge, { z: 0.025, bend: def.curved ? 0.08 * len : 0 });
    if (def.curved) rbox(g, 0.11, 0.036, 0.022, 0.01, M(0x2c2824, { metal: 0.5, rough: 0.5 }), 0, Y, 0.012);
    else across(g, -(w + 0.05), w + 0.05, [0.013, 0.018, 0.013], goldM(), Y, 0.012, 7);
    along(g, -hilt, 0, [0.016, 0.02, 0.017], grip, Y, 8);
    orb(g, 0.027, def.curved ? iron : goldM(), 0, Y, -hilt - 0.022);
  } else if (s === "axe") {
    const big = def.big ? 1.3 : 1;
    along(g, -0.4 * big, 0.4 * big, [0.02, 0.022, 0.019, 0.022], wood);
    for (const sx of def.big ? [1, -1] : [1]) { const h = plate(g, "axe", AXE, 0.022, iron, 0.011); h.position.set(0, Y, 0.31 * big); h.scale.set(sx * big, 1, big); }
    along(g, 0.25 * big, 0.37 * big, [0.028, 0.028], iron);
  } else if (s === "mace") {
    const y = 0.08;
    along(g, -0.3, 0.27, [0.018, 0.02, 0.018], wood, y);
    along(g, -0.3, -0.14, [0.022, 0.023, 0.021], grip, y);
    if (def.spiky) {
      orb(g, 0.075, iron, 0, y, 0.33);
      for (let i = 0; i < 12; i++) { const u = 1 - (i + 0.5) / 6, r = Math.sqrt(1 - u * u), a = i * 2.4, d = [Math.cos(a) * r, u, Math.sin(a) * r]; thorn(g, [d[0] * 0.065, y + d[1] * 0.065, 0.33 + d[2] * 0.065], d, 0.016, 0.055, iron, 5); }
    } else {
      orb(g, 0.055, iron, 0, y, 0.33);
      for (let i = 0; i < 3; i++) rbox(g, 0.014, 0.2, 0.11, 0.006, iron, 0, y, 0.33).rotation.z = i * Math.PI / 3;
    }
  } else if (s === "hammer") {
    along(g, -0.3, 0.3, [0.019, 0.021, 0.019], wood, 0.05);
    along(g, -0.3, -0.12, [0.023, 0.024, 0.022], grip, 0.05);
    rbox(g, 0.24, 0.1, 0.11, 0.02, iron, 0, 0.05, 0.3);
    for (const sx of [-1, 1]) rbox(g, 0.025, 0.108, 0.118, 0.008, iron, sx * 0.1, 0.05, 0.3);
  } else if (s === "spear") {
    along(g, -0.6, 0.56, [0.015, 0.018, 0.017, 0.015], wood);
    blade(g, 0.2, 0.07, 0.02, edge, { z: 0.57, tip: 0.15 });
    along(g, 0.52, 0.59, [0.02, 0.019], iron);
  } else if (s === "bow") {
    const stave = woodM(def.tint ?? 0x7a5630);
    hose(g, [[-0.07, Y, -0.45], [-0.1, Y, -0.4], [0.06, Y, -0.22], [0.14, Y, 0], [0.06, Y, 0.22], [-0.1, Y, 0.4], [-0.07, Y, 0.45]], [0.007, 0.012, 0.018, 0.022, 0.018, 0.012, 0.007], stave, 28, 7);
    limb(g, [-0.083, Y, -0.43], [-0.083, Y, 0.43], [0.003, 0.003], M(0xddd3b8, { rough: 0.9 }), 4);
    limb(g, [0.137, Y, -0.055], [0.137, Y, 0.055], [0.025, 0.026, 0.025], grip, 8);
  } else if (s === "arrow" || s === "bolt" || s === "dart") {
    const L = s === "arrow" ? 0.3 : s === "bolt" ? 0.17 : 0.1, r = s === "bolt" ? 0.009 : 0.0065;
    along(g, -L, L, [r, r], woodM(s === "arrow" ? 0xb99668 : 0x7a5c38), Y, 6);
    if (s === "dart") thorn(g, [0, Y, L - 0.005], [0, 0, 1], 0.012, 0.07, edge, 6); else blade(g, s === "arrow" ? 0.085 : 0.06, s === "arrow" ? 0.04 : 0.03, 0.012, edge, { z: L - 0.005, tip: 0.07 });
    const vane = M(s === "arrow" ? 0xb5342a : s === "bolt" ? 0x6a5a40 : 0xd8d4c8, { rough: 0.95, both: true });
    for (const rz of [0, Math.PI / 2]) { const f = plate(g, "vane", [[0, -0.06], [0.03, -0.05], [0.03, 0.03], [0, 0.06], [-0.03, 0.03], [-0.03, -0.05]], 0.002, vane, 0); f.position.set(0, Y, -L + 0.055); f.rotation.z = rz; f.scale.setScalar(s === "arrow" ? 1 : 0.7); }
  } else if (s === "club") {
    along(g, -0.3, 0.34, [0.022, 0.025, 0.034, 0.05, 0.062, 0.058, 0.04], wood, 0.062, 9);
    for (const [x, z] of [[0.035, 0.2], [-0.04, 0.27], [0.01, 0.12]]) orb(g, 0.022, woodM(0x553a20), x, 0.1, z, 1, 0.6, 1);
  } else if (s === "flail") {
    along(g, -0.32, 0.16, [0.019, 0.021, 0.019], wood, 0.04);
    along(g, 0.13, 0.18, [0.024, 0.024], iron, 0.04);
    for (let i = 0; i < 5; i++) { const l = hoop(g, 0.016, 0.005, iron, 0.022 * i, 0.04, 0.2 + i * 0.026, 10); l.rotation.set(i % 2 ? 0 : Math.PI / 2, i % 2 ? Math.PI / 2 : 0, 0); }
    orb(g, 0.062, iron, 0.12, 0.066, 0.37);
    for (let i = 0; i < 10; i++) { const y = 1 - (i + 0.5) / 5, r = Math.sqrt(1 - y * y), a = i * 2.4, d = [Math.cos(a) * r, y, Math.sin(a) * r]; thorn(g, [0.12 + d[0] * 0.054, 0.066 + d[1] * 0.054, 0.37 + d[2] * 0.054], d, 0.014, 0.045, iron, 5); }
  } else if (s === "trident") {
    along(g, -0.55, 0.5, [0.016, 0.018, 0.016], wood);
    hose(g, [[-0.09, Y, 0.62], [-0.09, Y, 0.54], [0, Y, 0.5], [0.09, Y, 0.54], [0.09, Y, 0.62]], [0.011, 0.014, 0.017, 0.014, 0.011], iron, 14, 6);
    for (const [x, z, h] of [[-0.09, 0.61, 0.13], [0.09, 0.61, 0.13], [0, 0.5, 0.26]]) thorn(g, [x, Y, z], [0, 0, 1], 0.016, h, iron, 6);
  } else if (s === "polearm") {
    along(g, -0.8, 0.56, [0.016, 0.019, 0.018, 0.016], wood);
    const h = plate(g, "axe", AXE, 0.022, iron, 0.011); h.position.set(0, Y, 0.45); h.scale.setScalar(0.85);
    thorn(g, [-0.02, Y, 0.45], [-1, 0, 0.2], 0.022, 0.11, iron, 5);
    blade(g, 0.22, 0.05, 0.018, edge, { z: 0.56 });
    along(g, 0.4, 0.57, [0.023, 0.022], iron);
  } else if (s === "crossbow") {
    rbox(g, 0.055, 0.05, 0.56, 0.016, wood, 0, 0.04, -0.04);
    rbox(g, 0.065, 0.075, 0.16, 0.02, wood, 0, 0.045, -0.3);
    hose(g, [[-0.31, 0.055, 0.12], [-0.18, 0.055, 0.2], [0, 0.055, 0.235], [0.18, 0.055, 0.2], [0.31, 0.055, 0.12]], [0.008, 0.013, 0.017, 0.013, 0.008], iron, 18, 6);
    for (const sx of [-1, 1]) limb(g, [sx * 0.305, 0.058, 0.122], [0, 0.07, -0.02], [0.003, 0.003], M(0xddd3b8, { rough: 0.9 }), 4);
    flat(hoop(g, 0.035, 0.006, iron, 0, 0.04, 0.275, 12));
  } else if (s === "shuriken") {
    plate(g, "star", STAR, 0.008, edge, 0.006).position.y = 0.014;
    orb(g, 0.012, M(0x1a1a1e, { rough: 0.5 }), 0, 0.016, 0, 1, 0.9, 1);
  } else if (s === "staff") {
    along(g, -0.55, 0.55, [0.02, 0.023, 0.021, 0.024, 0.021, 0.02], woodM(0x5e4226));
    for (const z of [-0.55, 0.55]) along(g, z - 0.03, z + 0.03, [0.025, 0.025], iron);
    if (def.glow) hose(g, Array.from({ length: 9 }, (_, i) => [Math.sin(i * 1.5) * 0.03, Y + Math.cos(i * 1.5) * 0.03, 0.1 + i * 0.05]), [0.008, 0.011, 0.011, 0.007], iron, 30, 5);
  }
}

function armorModel(g, def) {
  const tint = def.tint, metal = metallic(def);
  const m = /crystal/.test(def.id) ? M(tint, { opacity: 0.72, rough: 0.08, both: true })
    : def.plate ? M(tint, { metal: 0.6, rough: 0.38, both: true })
    : def.scales ? M(shade(tint, 0.8), { metal: 0.2, rough: 0.45, both: true })
    : metal ? M(tint, { metal: 0.5, rough: 0.5, bump: def.shape === "body" ? "weave" : undefined, depth: 0.014, both: true })
    : M(tint, { rough: 0.62, bump: "grain", depth: 0.008, both: true });
  const trim = def.plate ? goldM() : ironM(0xb0b4bc);
  switch (def.shape) {
    case "body": {
      const S = 1.15, prof = [[0.15, 0.43], [0.128, 0.5], [0.124, 0.56], [0.123, 0.62], [0.14, 0.7], [0.164, 0.77], [0.157, 0.825], [0.105, 0.866], [0.058, 0.879]];
      const rad = (y) => { for (let i = 1; i < prof.length; i++) if (y <= prof[i][1]) return prof[i - 1][0] + (prof[i][0] - prof[i - 1][0]) * (y - prof[i - 1][1]) / (prof[i][1] - prof[i - 1][1]); return 0.06; };
      const at = (a, y, out = 1) => [Math.sin(a) * rad(y) * S * out, (y - 0.43) * S, Math.cos(a) * rad(y) * S * 0.74 * out];
      const shell = turned(g, prof, m, 18); shell.scale.set(S, S, S * 0.74); shell.position.y = -0.43 * S;
      for (const sx of [-1, 1]) limb(g, [sx * 0.14 * S, 0.37 * S, 0], [sx * 0.22 * S, 0.3 * S, 0], [0.06 * S, 0.052 * S], m, 10);   // short sleeves
      if (def.studs) for (const y of [0.56, 0.66, 0.76]) for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) orb(g, 0.011, ironM(0xc0c4cc), ...at(a, y, 1.02));
      if (def.scales) { const sc = M(tint, { metal: 0.25, rough: 0.4 }); for (let r = 0; r < 5; r++) for (let i = -3; i <= 3; i++) { const p = at((i + (r % 2) * 0.5) * 0.36, 0.5 + r * 0.07, 1.01), o = orb(g, 0.034, sc, ...p, 1, 1, 0.3); o.rotation.y = (i + (r % 2) * 0.5) * 0.36; } }
      if (def.plate) { for (const y of [0.5, 0.7]) { const h = flat(hoop(g, rad(y) * S * 1.01, 0.008, trim, 0, (y - 0.43) * S, 0, 24)); h.scale.y = 0.74; } rbox(g, 0.014, 0.26, 0.014, 0.006, trim, 0, 0.26, rad(0.66) * S * 0.74 + 0.004); }
      break;
    }
    case "helm": {
      if (def.id === "dunce cap") { turned(g, [[0.12, 0], [0.115, 0.012], [0.07, 0.16], [0.03, 0.31], [0.001, 0.38]], clothM(tint, true), 14); break; }
      const h = grp(g, 0, 0.05, 0), pot = /pot/.test(def.id);
      put(h, cached("dome", () => new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.56)), m, 0, 0.045, 0).scale.set(0.16, 0.17, 0.168);
      flat(hoop(h, 0.158, 0.011, metal ? trim : m, 0, 0.022, 0, 24));
      if (pot) across(h, 0.15, 0.3, [0.012, 0.014], m, 0.03, 0, 6);
      else if (metal) { rbox(h, 0.026, 0.1, 0.016, 0.006, m, 0, 0.01, 0.158); rbox(h, 0.02, 0.012, 0.3, 0.005, trim, 0, 0.212, 0); }
      else for (const sx of [-1, 1]) orb(h, 0.05, m, sx * 0.145, 0, 0.01, 0.35, 1.1, 0.9);
      break;
    }
    case "shield": {
      if (def.big) {
        const s = plate(g, "kite", KITE, 0.03, m, 0.012, true); s.position.set(0, 0.39, 0);
        const rim = plate(g, "kite", KITE, 0.012, trim, 0.004, true); rim.position.set(0, 0.39, 0.012); rim.scale.set(0.2, 0.86, 1);
        orb(g, 0.055, trim, 0, 0.47, 0.03, 1, 1, 0.6);
      } else {
        const r = 0.22, face = metal ? m : M(tint, { rough: 0.8, bump: "streak", depth: 0.012 });
        const d = turned(g, [[0.001, -0.012], [r, -0.012], [r, 0.004], [r * 0.9, 0.016], [r * 0.5, 0.034], [0.001, 0.04]], face, 22); d.rotation.x = Math.PI / 2; d.position.y = r;
        hoop(g, r, 0.012, trim, 0, r, 0.004, 28);
        orb(g, 0.05, trim, 0, r, 0.04, 1, 1, 0.7);
        if (!metal) for (const a of [0.6, 2.2, 3.8, 5.4]) orb(g, 0.012, trim, Math.sin(a) * r * 0.72, r + Math.cos(a) * r * 0.72, 0.024);
      }
      break;
    }
    case "cloak": {
      const c = cloak(g, /leather/.test(def.id) ? M(tint, { rough: 0.7, bump: "grain", depth: 0.008, both: true }) : clothM(tint, true)); c.position.y = -0.14; c.scale.setScalar(0.85);
      for (const sx of [-1, 1]) orb(g, 0.022, goldM(), sx * 0.075, 0.605, 0.1);
      limb(g, [-0.075, 0.605, 0.1], [0.075, 0.605, 0.1], [0.006, 0.006], goldM(), 5);
      break;
    }
    case "boots": {
      const tall = /high|speed|levitation|kicking/.test(def.id) ? 0.3 : 0.2, sole = M(0x1c1612, { rough: 0.9 });
      for (const sx of [-1, 1]) {
        const b = grp(g, sx * 0.085, 0, 0); b.rotation.y = sx * 0.12;
        orb(b, 0.062, m, 0, 0.05, 0.035, 0.95, 0.72, 1.75);
        limb(b, [0, 0.06, -0.03], [0, tall, -0.035], [0.058, 0.052, 0.056, 0.062], m, 10);
        rbox(b, 0.11, 0.016, 0.215, 0.007, sole, 0, 0.008, 0.033);
        flat(hoop(b, 0.061, 0.007, metal ? trim : sole, 0, tall, -0.035, 14));
      }
      break;
    }
    case "gloves":
      for (const sx of [-1, 1]) {
        const h = grp(g, sx * 0.1, 0, 0); h.rotation.y = sx * 0.25;
        orb(h, 0.05, m, 0, 0.03, 0.03, 0.95, 0.5, 1.15);
        along(h, -0.12, -0.02, [0.06, 0.05, 0.042], m, 0.03, 10).scale.z = 0.5;
        for (let i = 0; i < 4; i++) along(h, 0.07, 0.13 - Math.abs(i - 1.5) * 0.012, [0.012, 0.011], m, 0.028, 6, (i - 1.5) * 0.023);
        limb(h, [sx * 0.04, 0.028, 0.02], [sx * 0.075, 0.028, 0.07], [0.014, 0.012], m, 6);
        if (metal) hoop(h, 0.058, 0.006, trim, 0, 0.03, -0.11, 14).scale.y = 0.5;
      }
      break;
  }
}

// The pale, lifeless look of a corpse: colours drained towards grey, no glow.
const deadCache = new Map();
function deadMat(src) {
  let d = deadCache.get(src);
  if (!d) {
    d = src.clone();
    d.color.lerp(new THREE.Color(0x8c8a80), 0.7).multiplyScalar(0.8);
    d.emissive.set(0); d.roughness = 1; d.metalness = 0;
    deadCache.set(src, d);
  }
  return d;
}
// A dead monster in a small pool of blood: grey and lifeless, lying on its side
// (or belly up, for crawling things that look the same on their side).
function corpseModel(g, mdef) {
  const m = makeMonster(mdef);
  m.traverse((o) => { if (o.isMesh) o.material = deadMat(o.material); else if (o.isSprite) o.visible = false; });   // no flame left in it
  const lie = new THREE.Group(); lie.add(m);
  if (m.userData.fly) m.position.y = 0;
  if (["snake", "worm", "lizard", "blob", "fungus", "spider", "insect"].includes(mdef.b)) lie.rotation.x = Math.PI;
  else lie.rotation.z = Math.PI / 2;
  // rest it on the floor whatever its shape
  const box = new THREE.Box3().setFromObject(lie);
  lie.position.y = 0.012 - box.min.y;
  g.add(lie);
  const r = 0.3 * mdef.s + 0.12, pool = put(g, cached("pool", () => { const c = new THREE.CircleGeometry(1, 20), p = c.attributes.position; for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), k = 1 + Math.sin(a * 3 + 1) * 0.14 + Math.sin(a * 7) * 0.07; p.setXY(i, p.getX(i) * k, p.getY(i) * k); } c.rotateX(-Math.PI / 2); return c; }), M(0x4a0808, { rough: 0.25 }), 0.1, 0.006, 0);
  pool.scale.setScalar(r);
}

function foodModel(g, def) {
  const tint = def.tint;
  switch (def.shape) {
    case "ration": {
      rbox(g, 0.3, 0.11, 0.2, 0.035, clothM(def.id === "cram ration" ? 0x8a8468 : 0x9c8a5c), 0, 0.055, 0);
      const cord = M(0x4a3a26, { rough: 1 });
      rbox(g, 0.306, 0.116, 0.012, 0.005, cord, 0, 0.055, 0); rbox(g, 0.012, 0.116, 0.206, 0.005, cord, 0, 0.055, 0);
      orb(g, 0.016, cord, 0, 0.116, 0);
      break;
    }
    case "apple": {
      turned(g, [[0.001, 0.022], [0.05, 0.002], [0.1, 0.04], [0.12, 0.11], [0.106, 0.18], [0.06, 0.214], [0.02, 0.2], [0.001, 0.188]], M(0xb02a22, { rough: 0.35 }), 16);
      limb(g, [0, 0.19, 0], [0.012, 0.25, 0], [0.006, 0.005], woodM(0x4a3018), 5);
      const l = plate(g, "leaf", LEAF, 0.003, M(0x4f8a34, { rough: 0.8, both: true }), 0); l.position.set(0.045, 0.235, 0); l.rotation.set(0.3, 0.5, 0.5); l.scale.setScalar(0.5);
      break;
    }
    case "carrot": {
      across(g, -0.15, 0.17, [0.045, 0.04, 0.03, 0.018, 0.006], M(0xd4711f, { rough: 0.75, bump: "streak", depth: 0.006 }), 0.045, 0, 9);
      for (const z of [-0.035, 0, 0.035]) limb(g, [-0.15, 0.045, 0], [-0.29, 0.06 + Math.abs(z), z * 1.6], [0.008, 0.012, 0.004], M(0x4f8a34, { rough: 0.9 }), 5);
      break;
    }
    case "cookie": {
      const c = put(g, cached("cookie", () => new THREE.TorusGeometry(0.07, 0.042, 8, 14, Math.PI)), M(0xcfa65c, { rough: 0.8, bump: "grain", depth: 0.006 }), 0, 0.03, -0.03); c.rotation.x = -Math.PI / 2; c.scale.set(1, 1, 0.7);
      rbox(g, 0.1, 0.003, 0.02, 0.001, M(0xf0ead8, { rough: 1 }), 0.09, 0.012, 0.0).rotation.y = 0.4;
      break;
    }
    case "meat": {
      across(g, -0.15, 0.15, [0.026, 0.036, 0.04, 0.036, 0.026], M(0x7c3226, { rough: 0.6, bump: "grain", depth: 0.008 }), 0.04, 0, 9);
      for (const sx of [-1, 1]) orb(g, 0.012, M(0xd8cdb0, { rough: 0.9 }), sx * 0.168, 0.04, 0);
      break;
    }
    case "bread": {
      const l = plate(g, "leaf", LEAF, 0.004, M(0x4f8a34, { rough: 0.85, both: true }), 0); l.position.y = 0.006; l.scale.set(3.4, 1, 1.5);
      rbox(g, 0.2, 0.035, 0.15, 0.014, M(0xcfa565, { rough: 0.85, bump: "grain", depth: 0.006 }), 0, 0.03, 0);
      break;
    }
    case "ball": { const r = def.r || 0.1, t = def.tall || 1; orb(g, r, M(tint, { rough: 0.5 }), 0, r * t, 0, 1, t, 1); if (t > 1) limb(g, [0, r * t * 1.9, 0], [0.008, r * t * 2.2, 0], [0.005, 0.004], woodM(0x4a3018), 5); break; }
    case "blob": {
      const m = M(tint, { rough: 0.3 });
      orb(g, 0.11, m, 0, 0.045, 0, 1.3, 0.5, 1); orb(g, 0.07, m, 0.07, 0.04, 0.05, 1.2, 0.6, 1); orb(g, 0.06, m, -0.08, 0.035, -0.04, 1.2, 0.6, 1);
      break;
    }
    case "disc": turned(g, [[0.001, 0], [0.13, 0], [0.15, 0.02], [0.15, 0.042], [0.13, 0.05], [0.115, 0.04], [0.001, 0.046]], M(tint, { rough: 0.8, bump: "grain", depth: 0.006 }), 20); break;
    case "bar": rbox(g, 0.22, 0.045, 0.1, 0.014, M(tint, { rough: 0.6 }), 0, 0.023, 0); rbox(g, 0.08, 0.048, 0.103, 0.014, M(shade(tint, 1.5), { rough: 0.7 }), 0, 0.023, 0); break;
    case "leaf": {
      const m = M(tint, { rough: 0.8, both: true });
      for (const [x, z, a] of [[0, 0, 0.5], [0.07, 0.03, -0.4], [-0.06, 0.04, 1.4]]) { const l = plate(g, "leaf", LEAF, 0.003, m, 0); l.position.set(x, 0.008, z); l.rotation.y = a; l.scale.setScalar(0.8); }
      limb(g, [0.02, 0.008, -0.02], [0.1, 0.01, -0.13], [0.005, 0.004], woodM(0x4a5a2a), 5);
      break;
    }
    case "banana": {
      hose(g, [[-0.13, 0.03, 0.035], [-0.05, 0.036, -0.02], [0.05, 0.036, -0.02], [0.13, 0.03, 0.035]], [0.01, 0.03, 0.032, 0.03, 0.011], M(0xdcc23a, { rough: 0.6 }), 16, 7);
      for (const sx of [-1, 1]) orb(g, 0.011, M(0x3a2c18, { rough: 0.9 }), sx * 0.132, 0.03, 0.037);
      break;
    }
  }
}

export function makeGold() {
  const g = new THREE.Group(), m = goldM();
  for (let i = 0; i < 8; i++) {
    const r = (i % 3) * 0.07, c = turned(g, [[0.001, 0], [0.052, 0], [0.056, 0.004], [0.056, 0.012], [0.052, 0.016], [0.04, 0.013], [0.001, 0.013]], m, 14);
    c.position.set(Math.sin(i * 2.4) * r, 0.002 + (i % 3 === 0 ? i * 0.006 : (i % 2) * 0.014), Math.cos(i * 2.4) * r);
    c.rotation.set((i % 3) * 0.16, i, (i % 2) * 0.2);
  }
  return g;
}

// Stairs down: a well in the floor with a kerb of stones, its steps sinking into the dark.
export function makeStairs() {
  const g = new THREE.Group(), kerb = stoneM(0xa39a8c);
  rbox(g, 0.66, 0.012, 0.8, 0.005, M(0x050404, { rough: 1 }), 0, 0.008, 0.02);
  for (let i = 0; i < 5; i++) rbox(g, 0.6, 0.014, 0.13, 0.006, M(blend(0xa39a8c, 0x060505, Math.pow(i / 4.2, 0.8)), { rough: 0.95, bump: "rock", depth: 0.01 }), 0, 0.016 - i * 0.001, 0.33 - i * 0.14);
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const s = put(g, stone(i + (sx > 0 ? 1 : 0)), kerb, sx * 0.39, 0.05, -0.27 + i * 0.29); s.scale.set(0.085, 0.1, 0.15); s.rotation.y = i * 1.3; }
  for (let i = 0; i < 3; i++) { const s = put(g, stone(i + 2), kerb, -0.25 + i * 0.25, 0.055, -0.42); s.scale.set(0.14, 0.11, 0.08); s.rotation.y = i * 2.1; }
  return g;
}

// Stairs up: worn stone steps between two cheeks, rising into a pale light from above.
export function makeUpStairs() {
  const g = new THREE.Group(), step = stoneM(0xa39a8c), cheek = stoneM(0x857c70);
  for (let i = 0; i < 4; i++) { const h = 0.09 + i * 0.09; rbox(g, 0.62, h, 0.21, 0.018, step, 0, h / 2, 0.3 - i * 0.2); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const h = 0.17 + i * 0.09; rbox(g, 0.09, h, 0.215, 0.02, cheek, s * 0.355, h / 2, 0.3 - i * 0.2); }   // a stepped parapet
  const glow = new THREE.MeshBasicMaterial({ color: 0xbfe0f4, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beam = put(g, cached("beam", () => new THREE.CylinderGeometry(0.2, 0.34, 1.2, 16, 1, true)), glow, 0, 0.95, -0.3);
  g.userData.beam = beam;
  return g;
}

// Tools: one small model per shape.
function toolModel(g, def, look) {
  const metal = ironM(0xb4b9c2), wood = woodM(0x6e4a2a), brass = brassM();
  switch (def.shape) {
    case "bag": {
      const hex = look?.hex ?? 0x8a6a40, sack = M(hex, { rough: 0.95, bump: "weave", depth: 0.01 });
      turned(g, [[0.001, 0], [0.1, 0.004], [0.16, 0.05], [0.175, 0.14], [0.14, 0.24], [0.062, 0.3], [0.05, 0.325], [0.085, 0.37], [0.07, 0.38], [0.02, 0.345], [0.001, 0.34]], sack, 14).scale.z = 0.9;
      flat(hoop(g, 0.056, 0.01, M(0x4a3a26, { rough: 1 }), 0, 0.318, 0, 14));
      limb(g, [0.055, 0.318, 0.01], [0.1, 0.24, 0.04], [0.006, 0.005], M(0x4a3a26, { rough: 1 }), 5);
      break;
    }
    case "key": {
      flat(hoop(g, 0.06, 0.014, brass, 0, 0.018, -0.13, 18));
      along(g, -0.075, 0.19, [0.013, 0.012, 0.012], brass, 0.018);
      for (const [z, w] of [[0.17, 0.06], [0.125, 0.045]]) rbox(g, w, 0.016, 0.024, 0.006, brass, w / 2, 0.018, z);
      along(g, -0.085, -0.065, [0.019, 0.019], brass, 0.018);
      break;
    }
    case "lockpick": along(g, -0.02, 0.17, [0.006, 0.005, 0.004], metal, 0.014, 5); limb(g, [0, 0.014, 0.17], [0.022, 0.014, 0.185], [0.004, 0.003], metal, 5); along(g, -0.16, -0.02, [0.014, 0.016, 0.013], wood, 0.016); break;
    case "card": rbox(g, 0.27, 0.008, 0.17, 0.004, M(0x2f5aa8, { rough: 0.4 }), 0, 0.005, 0); rbox(g, 0.27, 0.0085, 0.028, 0.004, M(0x1a1a1e, { rough: 0.5 }), 0, 0.005, -0.045); rbox(g, 0.05, 0.009, 0.04, 0.004, goldM(), -0.075, 0.005, 0.03); break;
    case "lamp": {
      const m = M(look?.hex ?? 0xb8923a, { metal: 0.6, rough: 0.35 });
      turned(g, [[0.001, 0], [0.07, 0], [0.075, 0.012], [0.05, 0.03], [0.1, 0.06], [0.125, 0.1], [0.1, 0.14], [0.045, 0.16], [0.05, 0.175], [0.001, 0.17]], m, 16).scale.set(1.25, 1, 0.9);
      hose(g, [[0.1, 0.09, 0], [0.19, 0.1, 0], [0.26, 0.15, 0]], [0.04, 0.026, 0.018], m, 10, 8);
      hoop(g, 0.052, 0.011, m, -0.175, 0.105, 0, 14);
      orb(g, 0.012, M(0xffd070, { glow: 0xffa020, glowI: 1.4 }), 0.268, 0.16, 0);
      break;
    }
    case "lantern": {
      turned(g, [[0.001, 0], [0.1, 0], [0.105, 0.015], [0.085, 0.035], [0.001, 0.035]], brass, 14);
      turned(g, [[0.07, 0.035], [0.075, 0.22]], M(0xfff0c8, { glow: 0xffc060, glowI: 0.9, opacity: 0.6, rough: 0.1, both: true }), 14);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; limb(g, [Math.sin(a) * 0.08, 0.035, Math.cos(a) * 0.08], [Math.sin(a) * 0.08, 0.22, Math.cos(a) * 0.08], [0.007, 0.007], brass, 5); }
      turned(g, [[0.095, 0.22], [0.1, 0.232], [0.05, 0.28], [0.03, 0.31], [0.001, 0.312]], brass, 14);
      hoop(g, 0.045, 0.007, brass, 0, 0.345, 0, 14);
      break;
    }
    case "mirror": {
      turned(g, [[0.001, 0], [0.13, 0], [0.14, 0.012], [0.13, 0.026], [0.112, 0.022], [0.001, 0.022]], woodM(0x7a5630), 22);
      turned(g, [[0.001, 0.02], [0.112, 0.02], [0.11, 0.027], [0.001, 0.029]], M(0xcfdde6, { metal: 0.3, rough: 0.12 }), 22);
      along(g, 0.13, 0.31, [0.018, 0.022, 0.019], woodM(0x7a5630), 0.014);
      break;
    }
    case "lenses": {
      for (const s of [-1, 1]) { hoop(g, 0.055, 0.007, metal, s * 0.066, 0.064, 0, 18); const l = turned(g, [[0.001, -0.004], [0.052, -0.002], [0.052, 0.002], [0.001, 0.004]], M(0xc6e2f4, { opacity: 0.45, rough: 0.05 }), 16); l.rotation.x = Math.PI / 2; l.position.set(s * 0.066, 0.064, 0); limb(g, [s * 0.12, 0.07, 0], [s * 0.14, 0.02, -0.16], [0.005, 0.005], metal, 5); }
      hose(g, [[-0.015, 0.075, 0], [0, 0.088, 0], [0.015, 0.075, 0]], [0.005, 0.005], metal, 6, 5);
      break;
    }
    case "blindfold": {
      const c = clothM(0x24222a);
      rbox(g, 0.34, 0.012, 0.085, 0.006, c, 0, 0.008, 0);
      for (const s of [-1, 1]) hose(g, [[s * 0.16, 0.008, 0], [s * 0.24, 0.01, 0.05], [s * 0.2, 0.01, 0.12], [s * 0.26, 0.008, 0.17]], [0.016, 0.012, 0.01, 0.006], c, 10, 5).scale.y = 0.5;
      break;
    }
    case "towel": {
      const t = M(0xe4dccb, { rough: 1, bump: "weave", depth: 0.012 });
      rbox(g, 0.3, 0.03, 0.2, 0.014, t, 0, 0.015, 0); rbox(g, 0.3, 0.03, 0.19, 0.014, t, 0.004, 0.043, 0.004);
      for (const z of [-0.06, 0.06]) rbox(g, 0.302, 0.031, 0.018, 0.008, clothM(0x3d6fa8), 0.004, 0.043, z);
      break;
    }
    case "stethoscope": {
      const tube = M(0x1e1e22, { rough: 0.5 });
      hose(g, [[-0.08, 0.012, -0.14], [-0.05, 0.012, -0.02], [0, 0.012, 0.03], [0.05, 0.012, -0.02], [0.08, 0.012, -0.14]], [0.008, 0.008], metal, 18, 6);
      hose(g, [[0, 0.012, 0.03], [0.02, 0.012, 0.12], [0.12, 0.012, 0.16], [0.15, 0.014, 0.08]], [0.009, 0.009], tube, 18, 6);
      turned(g, [[0.001, 0], [0.045, 0], [0.05, 0.01], [0.03, 0.022], [0.001, 0.024]], metal, 14).position.set(0.15, 0.004, 0.06);
      for (const s of [-1, 1]) orb(g, 0.012, tube, s * 0.08, 0.012, -0.145);
      break;
    }
    case "marker": across(g, -0.14, 0.1, [0.02, 0.022, 0.022], M(0x23232e, { rough: 0.4 }), 0.024, 0, 10); across(g, 0.1, 0.17, [0.024, 0.024], M(0xa82238, { rough: 0.4 }), 0.024, 0, 10); thorn(g, [-0.15, 0.024, 0], [-1, 0, 0], 0.012, 0.03, M(0x101014, { rough: 0.6 }), 6); break;
    case "whistle": {
      const m = M(look?.hex ?? 0xb4b9c2, { metal: 0.65, rough: 0.32 });
      across(g, -0.11, 0.05, [0.016, 0.022, 0.026], m, 0.036, 0, 10); orb(g, 0.045, m, 0.08, 0.045, 0);
      rbox(g, 0.03, 0.01, 0.03, 0.004, M(0x0c0c0e, { rough: 1 }), 0.03, 0.062, 0); hoop(g, 0.014, 0.004, m, 0.13, 0.05, 0, 10);
      break;
    }
    case "saddle": {
      const l = leatherM(0x6a3a1a), d = leatherM(0x4a2812);
      orb(g, 0.15, l, 0, 0.11, 0, 1.05, 0.34, 0.8);
      orb(g, 0.05, l, -0.13, 0.17, 0, 0.7, 1, 1.5); orb(g, 0.04, l, 0.14, 0.15, 0, 0.6, 1, 1.2);
      for (const z of [-1, 1]) { rbox(g, 0.2, 0.15, 0.016, 0.008, d, 0, 0.055, z * 0.115).rotation.x = -z * 0.2; hoop(g, 0.03, 0.006, metal, 0.02, 0.03, z * 0.155, 12); }
      break;
    }
    case "pickaxe": {
      along(g, -0.3, 0.24, [0.019, 0.021, 0.019], wood);
      hose(g, [[-0.22, Y, 0.16], [-0.1, Y, 0.235], [0, Y, 0.25], [0.1, Y, 0.235], [0.22, Y, 0.16]], [0.004, 0.02, 0.028, 0.02, 0.004], metal, 18, 7);
      break;
    }
    case "gem": gem(g, 0.075, look?.hex ?? 0xffffff, 0, 0.07, 0).rotation.set(0.5, 0.5, 0.3); break;
    case "statue": {
      // the monster itself, in grey stone, on a low plinth
      const rock = statueStone();
      const fig = makeMonster({ ...def.statue, fx: { ...(def.statue.fx || {}), fly: false } });
      fig.traverse((o) => { if (o.isMesh) o.material = rock; else if (o.isSprite) o.visible = false; });
      fig.position.y = 0.06;
      rbox(g, 0.52, 0.06, 0.52, 0.015, rock, 0, 0.03, 0);
      g.add(fig);
      break;
    }
    case "stone": { const s = put(g, stone(def.id === "rock" ? 1 : 2), def.id === "rock" ? stoneM() : M(0x8f96a2, { rough: 0.5, bump: "rock", depth: 0.01 }), 0, 0.045, 0); s.scale.set(0.1, 0.085, 0.085); break; }
    case "horn": {
      const ivory = M(0xe9e2cc, { rough: 0.4 });
      across(g, -0.2, 0.22, [0.045, 0.036, 0.024, 0.012, 0.003], ivory, 0.045, 0, 10);
      for (let i = 0; i < 6; i++) hoop(g, 0.04 - i * 0.0062, 0.0045, M(0xb9ae90, { rough: 0.5 }), -0.16 + i * 0.06, 0.045, 0, 12).rotation.set(0, Math.PI / 2, 0.35);
      break;
    }
    // the things of the rite
    case "candle": candle(g, 0, 0, 0, 0.24, 0.034); break;
    case "bell": {
      const silver = M(0xdfe6f0, { metal: 0.8, rough: 0.22, both: true });
      turned(g, [[0.17, 0.03], [0.165, 0.04], [0.13, 0.07], [0.1, 0.14], [0.085, 0.2], [0.06, 0.245], [0.02, 0.26], [0.001, 0.262]], silver, 20);
      orb(g, 0.03, silver, 0, 0.045, 0);
      limb(g, [0, 0.26, 0], [0, 0.36, 0], [0.016, 0.02, 0.022, 0.016], wood, 8);
      break;
    }
    case "candelabrum": {
      const au = goldM();
      turned(g, [[0.001, 0], [0.13, 0], [0.14, 0.014], [0.08, 0.03], [0.03, 0.05], [0.022, 0.12], [0.034, 0.15], [0.022, 0.18], [0.022, 0.3], [0.001, 0.3]], au, 16);
      for (let i = 0; i < 7; i++) {
        const x = (i - 3) * 0.08, top = 0.3 + Math.abs(i - 3) * 0.012;
        if (i !== 3) hose(g, [[0, 0.2, 0], [x * 0.7, 0.19, 0], [x, 0.24, 0], [x, top, 0]], [0.011, 0.01, 0.009, 0.009], au, 14, 6);
        turned(g, [[0.001, 0], [0.012, 0], [0.026, 0.012], [0.024, 0.018], [0.001, 0.014]], au, 10).position.set(x, top, 0);
        candle(g, x, top + 0.012, 0, 0.09, 0.014);
      }
      break;
    }
    case "tome": {
      const cover = M(0x1c1622, { rough: 0.55, bump: "grain", depth: 0.01 });
      rbox(g, 0.36, 0.035, 0.46, 0.014, cover, 0, 0.018, 0);
      rbox(g, 0.32, 0.09, 0.425, 0.008, M(0xcfc6a6, { rough: 0.95, bump: "streak", depth: 0.008 }), 0.012, 0.08, 0);
      rbox(g, 0.36, 0.035, 0.46, 0.014, cover, 0, 0.142, 0);
      along(g, -0.225, 0.225, [0.08, 0.08], M(0x0e0a12, { rough: 0.6 }), 0.08, 10, -0.176).scale.x = 0.36;
      orb(g, 0.045, boneM(), 0.01, 0.17, 0.02, 0.9, 0.55, 1); orb(g, 0.03, boneM(), 0.01, 0.166, 0.062, 0.85, 0.5, 0.9);
      for (const sx of [-1, 1]) orb(g, 0.011, M(0x0a0808, { rough: 1 }), 0.01 + sx * 0.017, 0.188, 0.036, 1, 0.5, 1);
      for (const [sx, sz] of [[1, 1], [1, -1]]) rbox(g, 0.05, 0.042, 0.05, 0.01, ironM(0x6a6a72), sx * 0.158, 0.142, sz * 0.208);
      break;
    }
    default: rbox(g, 0.2, 0.1, 0.2, 0.02, metal, 0, 0.05, 0);
  }
}

// A boulder: a big rough stone that fills its square.
export function makeBoulder(seed = 0) {
  const g = new THREE.Group(), i = Math.abs(Math.floor(seed)) || 0, rock = M(0xb0a898, { rough: 0.95, map: "rock", bump: "rock", depth: 0.04 });
  const s = put(g, stone(i), rock, 0, 0.36, 0); s.scale.set(0.4, 0.52, 0.4); s.rotation.y = i * 2.3;
  const chip = put(g, stone(i + 1), rock, 0.3, 0.05, 0.27); chip.scale.setScalar(0.09);
  return g;
}

// A magic portal: a ring of light standing on the floor.
export function makePortal(color = 0x9a7cff) {
  const g = new THREE.Group(), glow = M(color, { glow: color, glowI: 2.2, rough: 0.3 });
  hoop(g, 0.34, 0.04, glow, 0, 0.5, 0, 32);
  const film = turned(g, [[0.001, 0], [0.3, 0]], M(color, { glow: color, glowI: 1.1, opacity: 0.32, both: true }), 28); film.rotation.x = Math.PI / 2; film.position.y = 0.5;
  turned(g, [[0.001, 0], [0.4, 0], [0.38, 0.03], [0.34, 0.045], [0.001, 0.045]], stoneM(0x6a6078), 18);
  g.userData.turn = true;
  return g;
}

// The place where the ground trembles: a faint ring on the floor.
export function makeSigil() {
  const g = new THREE.Group(), glow = M(0xff5020, { glow: 0xff3000, glowI: 1.5 });
  flat(hoop(g, 0.36, 0.02, glow, 0, 0.018, 0, 36)); flat(hoop(g, 0.2, 0.015, glow, 0, 0.018, 0, 24));
  return g;
}

// An altar: a block of dressed stone under a heavy slab, a cloth in its god's colour, a candle burning.
export function makeAltar(align) {
  const g = new THREE.Group();
  rbox(g, 0.78, 0.07, 0.58, 0.02, stoneM(0x8a8490), 0, 0.035, 0);
  rbox(g, 0.68, 0.36, 0.48, 0.025, stoneM(0x9a94a0), 0, 0.24, 0);
  rbox(g, 0.84, 0.08, 0.62, 0.025, stoneM(0xb2acb8), 0, 0.455, 0);
  const c = { lawful: 0xfff0b0, neutral: 0xc0c8d8, chaotic: 0xff4020 }[align] || 0xffffff;
  const cloth = rbox(g, 0.3, 0.012, 0.66, 0.006, M(blend(c, 0x6a5a5a, 0.35), { rough: 0.9, bump: "weave", depth: 0.008, glow: c, glowI: 0.28 }), 0.06, 0.498, 0);
  for (const s of [-1, 1]) rbox(g, 0.3, 0.14, 0.012, 0.006, cloth.material, 0.06, 0.435, s * 0.322);
  turned(g, [[0.001, 0], [0.05, 0], [0.055, 0.008], [0.02, 0.02], [0.001, 0.02]], brassM(), 12).position.set(-0.27, 0.495, 0);
  candle(g, -0.27, 0.512, 0, 0.12, 0.022);
  g.userData.glow = cloth;
  return g;
}

// An opulent throne: a gilded frame, red cushions, a high arched back with two finials.
export function makeThrone() {
  const g = new THREE.Group(), au = M(0xc99a2e, { metal: 0.7, rough: 0.32 }), red = M(0x8a1626, { rough: 0.9, bump: "weave", depth: 0.01 });
  rbox(g, 0.64, 0.1, 0.6, 0.02, stoneM(0x7a6e66), 0, 0.05, 0);
  rbox(g, 0.5, 0.3, 0.46, 0.03, au, 0, 0.27, 0);
  rbox(g, 0.42, 0.08, 0.38, 0.035, red, 0, 0.45, 0.02);
  rbox(g, 0.5, 0.56, 0.08, 0.03, au, 0, 0.7, -0.2);
  const arch = turned(g, [[0.001, -0.04], [0.25, -0.04], [0.25, 0.04], [0.001, 0.04]], au, 24); arch.rotation.x = Math.PI / 2; arch.position.set(0, 0.96, -0.2);
  rbox(g, 0.38, 0.46, 0.04, 0.02, red, 0, 0.74, -0.165);
  for (const s of [-1, 1]) {
    rbox(g, 0.07, 0.07, 0.42, 0.025, au, s * 0.25, 0.56, 0.01); limb(g, [s * 0.25, 0.4, 0.19], [s * 0.25, 0.55, 0.19], [0.026, 0.02, 0.026], au, 8);
    orb(g, 0.04, au, s * 0.25, 0.6, 0.22); orb(g, 0.045, au, s * 0.23, 1.02, -0.2); spike(g, 0.03, 0.09, au, s * 0.23, 1.05, -0.2, 8);
  }
  gem(g, 0.045, 0x3aa0d8, 0, 1.1, -0.165).rotation.x = Math.PI / 2;
  return g;
}
// A kitchen sink: a white basin on a cupboard, with a bent tap.
export function makeSink() {
  const g = new THREE.Group(), wood = woodM(0x7a5a3a), enamel = M(0xe6eaee, { rough: 0.3 }), steel = ironM(0xaab0b8);
  rbox(g, 0.62, 0.34, 0.46, 0.015, wood, 0, 0.17, 0);
  for (const sx of [-1, 1]) { rbox(g, 0.27, 0.26, 0.012, 0.006, woodM(0x6a4c30), sx * 0.15, 0.17, 0.232); orb(g, 0.014, steel, sx * 0.04, 0.2, 0.245); }
  rbox(g, 0.7, 0.07, 0.54, 0.025, enamel, 0, 0.375, 0);
  rbox(g, 0.46, 0.02, 0.3, 0.01, M(0x4f5c68, { rough: 0.2 }), 0, 0.404, 0.03);
  hose(g, [[0, 0.4, -0.2], [0, 0.56, -0.2], [0, 0.6, -0.15], [0, 0.56, -0.08]], [0.016, 0.016, 0.014, 0.013], steel, 16, 8);
  for (const sx of [-1, 1]) { limb(g, [sx * 0.09, 0.4, -0.2], [sx * 0.09, 0.44, -0.2], [0.012, 0.012], steel, 6); across(g, sx * 0.09 - 0.025, sx * 0.09 + 0.025, [0.008, 0.008], steel, 0.45, -0.2, 6); }
  return g;
}
// A grave: a mound of earth and a rounded headstone.
export function makeGrave() {
  const g = new THREE.Group(), slab = stoneM(0x9c98a2);
  orb(g, 0.3, M(0x6a543a, { rough: 1, map: "earth", bump: "earth", depth: 0.03 }), 0, 0, 0.08, 0.95, 0.3, 1.35);
  rbox(g, 0.36, 0.36, 0.09, 0.02, slab, 0, 0.18, -0.33);
  const top = turned(g, [[0.001, -0.045], [0.165, -0.045], [0.18, -0.03], [0.18, 0.03], [0.165, 0.045], [0.001, 0.045]], slab, 22); top.rotation.x = Math.PI / 2; top.position.set(0, 0.35, -0.33);
  for (const y of [0.3, 0.23, 0.16]) rbox(g, y === 0.3 ? 0.16 : 0.22, 0.012, 0.01, 0.004, M(0x4a4750, { rough: 1 }), 0, y, -0.284);
  return g;
}

// A stone fountain: a round basin of still water, a baluster and a bowl that spills.
export function makeFountain() {
  const g = new THREE.Group(), rock = stoneM(0x9a94a0), pale = stoneM(0xb4aeba);
  turned(g, [[0.001, 0], [0.47, 0], [0.48, 0.03], [0.45, 0.06], [0.46, 0.15], [0.48, 0.19], [0.45, 0.21], [0.4, 0.2], [0.39, 0.1], [0.001, 0.1]], rock, 28);
  const water = turned(g, [[0.4, 0.165], [0.001, 0.165]], M(0x1a3f66, { glow: 0x123c78, glowI: 0.16, rough: 0.12, metal: 0.2 }), 28);
  turned(g, [[0.001, 0.1], [0.11, 0.1], [0.12, 0.13], [0.07, 0.17], [0.055, 0.27], [0.085, 0.33], [0.06, 0.4], [0.05, 0.5], [0.075, 0.53], [0.17, 0.57], [0.19, 0.6], [0.165, 0.61], [0.06, 0.585], [0.001, 0.585]], pale, 18);
  const jet = grp(g, 0, 0.66, 0); orb(jet, 0.07, M(0xbfe4ff, { glow: 0x7ac0ff, glowI: 0.9, opacity: 0.7, rough: 0.1 }));   // the view bobs and swells it
  g.userData.jet = jet; g.userData.water = water;
  return g;
}

// ----------------------------------------------------------------- traps --
export function makeTrap(kind) {
  const g = new THREE.Group();
  const metal = ironM(0x8e949c), wood = woodM(0x6a4424), dark = M(0x0a0706, { rough: 1 });
  const disc = (r, m, y = 0.008, seg = 20) => { const d = turned(g, [[r, 0], [0.001, 0]], m, seg); d.position.y = y; return d; };   // rim inwards, so that it faces up
  switch (kind) {
    case "arrow trap": case "dart trap": {
      rbox(g, 0.34, 0.02, 0.34, 0.008, stoneM(0x7d766c), 0, 0.01, 0);
      for (const [x, z] of [[-0.08, -0.08], [0.08, -0.08], [0, 0.07]]) {
        disc(0.035, dark, 0.022, 10).position.set(x, 0.022, z);
        limb(g, [x, 0.02, z], [x + x * 0.5, 0.2, z + z * 0.5], [0.008, 0.007], wood, 5);
        thorn(g, [x + x * 0.5, 0.2, z + z * 0.5], [x * 0.5, 0.18, z * 0.5], 0.016, 0.06, kind === "dart trap" ? M(0x6aa844, { rough: 0.4, metal: 0.3 }) : metal, 5);
      }
      break;
    }
    case "squeaky board": {
      const b = rbox(g, 0.7, 0.035, 0.2, 0.01, woodM(0x9a7a4e), 0, 0.022, 0); b.rotation.set(0, 0.4, 0.05);
      for (const s of [-1, 1]) orb(g, 0.012, metal, Math.cos(0.4) * s * 0.3, 0.045, -Math.sin(0.4) * s * 0.3, 1, 0.5, 1);
      break;
    }
    case "bear trap": {
      disc(0.09, metal, 0.01, 14); rbox(g, 0.5, 0.014, 0.05, 0.006, metal, 0, 0.012, 0);
      for (const s of [-1, 1]) {
        const jaw = grp(g, 0, 0.02, 0); jaw.rotation.x = s * 0.6;
        const arc = put(jaw, cached("jaw", () => new THREE.TorusGeometry(0.24, 0.02, 6, 18, Math.PI)), metal); arc.rotation.x = -Math.PI / 2; arc.scale.y = 0.62; arc.rotation.z = s > 0 ? 0 : Math.PI;
        for (let i = 1; i < 8; i++) { const a = (i / 8) * Math.PI; spike(jaw, 0.02, 0.085, metal, Math.cos(a) * 0.24, 0.006, s * Math.sin(a) * 0.24 * 0.62, 5); }
      }
      break;
    }
    case "pit": {
      disc(0.4, dark, 0.012, 24); disc(0.3, M(0x000000, { rough: 1 }), 0.014, 20);
      for (let i = 0; i < 9; i++) { const a = i * 0.7, s = put(g, stone(i), stoneM(0x8a7f70), Math.sin(a) * 0.41, 0.02, Math.cos(a) * 0.41); s.scale.set(0.075, 0.05, 0.06); s.rotation.y = a; }
      break;
    }
    case "land mine": {
      turned(g, [[0.001, 0], [0.14, 0], [0.15, 0.02], [0.13, 0.05], [0.05, 0.06], [0.001, 0.06]], M(0x55584a, { metal: 0.55, rough: 0.5 }), 18);
      turned(g, [[0.001, 0.058], [0.035, 0.058], [0.03, 0.075], [0.001, 0.077]], M(0x8a2a22, { rough: 0.5, glow: 0xff2010, glowI: 0.5 }), 12);
      break;
    }
    case "sleeping gas trap": {
      disc(0.19, metal, 0.01, 18);
      for (let i = -2; i <= 2; i++) rbox(g, 0.34 - Math.abs(i) * 0.06, 0.012, 0.022, 0.005, dark, 0, 0.016, i * 0.06);
      for (let i = 0; i < 3; i++) orb(g, 0.06 + i * 0.022, M(0xb9a2e6, { opacity: 0.3 - i * 0.06, rough: 1 }), (i - 1) * 0.05, 0.12 + i * 0.1, (i % 2) * 0.04);
      break;
    }
    case "teleport trap": case "magic trap": {
      const c = kind === "teleport trap" ? 0xd060ff : 0x60c0ff, glow = M(c, { glow: c, glowI: 2.2 });
      flat(hoop(g, 0.32, 0.02, glow, 0, 0.02, 0, 36));
      for (let i = 0; i < 5; i++) { const a = i * 1.257, r = plate(g, "rune", [[0, 0.04], [0.03, 0], [0, -0.04], [-0.03, 0]], 0.004, glow, 0); r.position.set(Math.sin(a) * 0.2, 0.014, Math.cos(a) * 0.2); r.rotation.y = a; }
      g.userData.turn = true;
      break;
    }
    case "hole": {
      disc(0.46, M(0x020102, { rough: 1 }), 0.012, 28);
      for (let i = 0; i < 12; i++) { const a = i * 0.524, s = put(g, stone(i), stoneM(0x6e665c), Math.sin(a) * 0.46, 0.012, Math.cos(a) * 0.46); s.scale.set(0.085, 0.035, 0.055); s.rotation.y = a; }
      break;
    }
    case "trap door": {
      for (let i = -2; i <= 2; i++) rbox(g, 0.135, 0.03, 0.7, 0.008, i % 2 ? woodM(0x6a4424) : woodM(0x5c3a1e), i * 0.14, 0.016, 0);
      for (const z of [-0.22, 0.22]) rbox(g, 0.72, 0.014, 0.05, 0.006, metal, 0, 0.034, z);
      flat(hoop(g, 0.04, 0.008, metal, 0.21, 0.04, 0, 14));
      break;
    }
    case "fire trap": {
      disc(0.3, M(0x1c120c, { rough: 1 }), 0.008, 22);
      for (let i = 0; i < 6; i++) { const a = i * 1.047, e = rbox(g, 0.045, 0.01, 0.15, 0.005, M(0xff6a20, { glow: 0xff4000, glowI: 1.8 }), Math.sin(a) * 0.18, 0.014, Math.cos(a) * 0.18); e.rotation.y = a; }
      break;
    }
  }
  return g;
}
