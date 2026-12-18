// Figures: the hero and every monster. Bodies are turned, tapered and rounded shapes with a
// person's or an animal's build, smooth shaded, in worn and natural colours: fur that is darker
// along the back and paler under the belly, cloth with a weave, leather with a grain.
// Everything stands on y = 0 and faces +Z. The view moves `userData.legs`, `arms` and `wings`.
import * as THREE from "three";
import { textures } from "./surfaces.js";
import { stoneGeometry } from "./terrain.js";

const UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), WHITE = new THREE.Color(0xffffff), HSL = {};
const geos = new Map(), mats = new Map();
const cached = (key, make) => { let g = geos.get(key); if (!g) geos.set(key, g = make()); return g; };
const V2 = (r, y) => new THREE.Vector2(Math.max(r, 0.0001), y);
const ring = () => cached("ring", () => new THREE.TorusGeometry(1, 0.1, 5, 18));
function put(parent, geometry, material, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m); return m; }
function grp(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

// ---------------------------------------------------------------- shapes ----
// A limb from a to b, as thick along the way as `radii` says, rounded at both ends.
function limb(parent, a, b, radii, material, seg = 9) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = +A.distanceTo(B).toFixed(3);
  const g = cached(`l${len}|${radii}|${seg}`, () => {
    const n = radii.length, r0 = radii[0], r1 = radii[n - 1], pts = [V2(0, -r0 * 0.7), V2(r0 * 0.72, -r0 * 0.42)];
    radii.forEach((r, i) => pts.push(V2(r, (i / (n - 1)) * len)));
    pts.push(V2(r1 * 0.72, len + r1 * 0.42), V2(0, len + r1 * 0.7));
    return new THREE.LatheGeometry(pts, seg);
  });
  const m = put(parent, g, material, A.x, A.y, A.z); m.quaternion.setFromUnitVectors(UP, B.sub(A).normalize());
  return m;
}
function orb(parent, r, material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = put(parent, cached("orb", () => new THREE.SphereGeometry(1, 14, 10)), material, x, y, z); m.scale.set(r * sx, r * sy, r * sz); return m;
}
const turned = (parent, pts, material, seg = 14) => put(parent, cached(`t${pts}|${seg}`, () => new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), seg)), material);
// A spike standing on its base, point up.
function spike(parent, r, h, material, x = 0, y = 0, z = 0, seg = 8) {
  const m = put(parent, cached(`k${seg}`, () => new THREE.ConeGeometry(1, 1, seg).translate(0, 0.5, 0)), material, x, y, z); m.scale.set(r, h, r); return m;
}
// A bent, tapering tube through the points: tails, necks, snakes, tendrils.
function hose(parent, pts, radii, material, seg = 14, radial = 8) {
  const g = cached(`h${pts}|${radii}|${seg}|${radial}`, () => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), fr = curve.computeFrenetFrames(seg, false), n = radii.length;
    const pos = [], uv = [], idx = [], P = new THREE.Vector3();
    const rad = (t) => { const f = t * (n - 1), i = Math.min(n - 2, Math.floor(f)); return radii[i] + (radii[i + 1] - radii[i]) * (f - i); };
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, r = rad(t), N = fr.normals[i], B = fr.binormals[i]; curve.getPointAt(t, P);
      for (let j = 0; j <= radial; j++) { const a = (j / radial) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; pos.push(P.x + N.x * c + B.x * s, P.y + N.y * c + B.y * s, P.z + N.z * c + B.z * s); uv.push(j / radial, t * 4); }
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const out = new THREE.BufferGeometry(); out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(idx); out.computeVertexNormals();
    return out;
  });
  return put(parent, g, material);
}
// A box with its edges and corners worn round.
function rbox(parent, w, h, d, rad, material, x = 0, y = 0, z = 0) {
  const g = cached(`b${w},${h},${d},${rad}`, () => {
    const out = new THREE.SphereGeometry(1, 12, 8), p = out.attributes.position, nn = out.attributes.normal, sg = (v) => (Math.abs(v) < 0.02 ? 0 : Math.sign(v));
    for (let i = 0; i < p.count; i++) { const nx = nn.getX(i), ny = nn.getY(i), nz = nn.getZ(i); p.setXYZ(i, sg(nx) * (w / 2 - rad) + nx * rad, sg(ny) * (h / 2 - rad) + ny * rad, sg(nz) * (d / 2 - rad) + nz * rad); }
    return out;
  });
  return put(parent, g, material, x, y, z);
}
// A wing, flat in XY with its root at the origin and its tip at +x: skin stretched on fingers, or feathers.
function wing(parent, kind, material, span, chord, sx, flat) {
  const g = cached("wing" + kind, () => {
    const s = new THREE.Shape();
    if (kind === "feather") { s.moveTo(0, 0.1); s.quadraticCurveTo(0.5, 0.24, 1, 0.04); s.lineTo(0.86, -0.1); s.lineTo(0.7, -0.2); s.lineTo(0.5, -0.27); s.lineTo(0.25, -0.27); s.lineTo(0, -0.17); }
    else { s.moveTo(0, 0.12); s.lineTo(0.45, 0.22); s.lineTo(1, 0.1); s.quadraticCurveTo(0.8, -0.04, 0.74, -0.3); s.quadraticCurveTo(0.6, -0.1, 0.46, -0.36); s.quadraticCurveTo(0.34, -0.12, 0.2, -0.32); s.quadraticCurveTo(0.12, -0.12, 0, -0.15); }
    return new THREE.ShapeGeometry(s, 5);
  });
  const m = put(parent, g, material); m.scale.set(sx * span, chord, 1); if (flat) m.rotation.x = Math.PI / 2;
  return m;
}
// A cloak hanging from the shoulders down the back, gathered at the neck, with folds.
function cloak(parent, material) {
  const g = cached("cloak", () => {
    const out = new THREE.PlaneGeometry(1, 1, 18, 8), p = out.attributes.position, prof = [[0.14, 0.3], [0.4, 0.27], [0.62, 0.24], [0.78, 0.22], [0.84, 0.17], [0.885, 0.1]];
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, y = 0.14 + v * 0.745;
      let r = prof[prof.length - 1][1]; for (let k = 0; k + 1 < prof.length; k++) if (y >= prof[k][0] && y <= prof[k + 1][0]) r = prof[k][1] + (prof[k + 1][1] - prof[k][1]) * (y - prof[k][0]) / (prof[k + 1][0] - prof[k][0]);
      const th = (u - 0.5) * 2 * 1.15 * (0.75 + 0.25 * (1 - v)), fold = (Math.sin(th * 6.5 + 0.8) * 0.016 + Math.sin(th * 11 + y * 4) * 0.007) * (1 - v);
      p.setXYZ(i, Math.sin(th) * (r + fold) * 1.15, y, -Math.cos(th) * (r + fold) * 0.62 - 0.02);
    }
    out.computeVertexNormals();
    return out;
  });
  return put(parent, g, material);
}

// ------------------------------------------------------------- materials ----
const C2 = new THREE.Color();
function blend(a, b, t = 0.5) { return C.set(a).lerp(C2.set(b), t).getHex(); }
export function shade(hex, f) { C.set(hex); if (f < 1) C.multiplyScalar(f); else C.lerp(WHITE, f - 1); return C.getHex(); }
// The game's bright identifying colours, taken down towards what hide, cloth and scale really look like.
function nat(hex) { C.set(hex).getHSL(HSL); return C.setHSL(HSL.h, HSL.s * 0.72, Math.min(0.78, HSL.l * 0.95)).getHex(); }
let repeats = false;
// o: rough, metal, glow, glowI, opacity, both, bump, depth, map, coat: [top, underside] (shades by which way a surface faces)
function M(color, o = {}) {
  const key = color + JSON.stringify(o); let m = mats.get(key); if (m) return m;
  const t = textures();
  if (!repeats) { repeats = true; t.weave.repeat.set(7, 7); t.grain.repeat.set(3, 3); t.streak.repeat.set(3, 1); }
  m = new THREE.MeshStandardMaterial({
    color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, side: o.both ? THREE.DoubleSide : THREE.FrontSide,
    map: o.map ? (t[o.map].map || t[o.map]) : null, bumpMap: o.bump ? (t[o.bump].bump || t[o.bump]) : null, bumpScale: o.depth ?? 0.006,
    emissive: new THREE.Color(o.glow ?? 0), emissiveIntensity: o.glowI ?? 1, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, depthWrite: o.opacity === undefined,
  });
  if (o.coat) {
    const coat = new THREE.Vector2(o.coat[0], o.coat[1]);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.coat = { value: coat };
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec2 coat;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix( coat.y, coat.x, smoothstep( -0.4, 0.6, inverseTransformDirection( normalize( vNormal ), viewMatrix ).y ) );");
    };
    m.customProgramCacheKey = () => "coat";
  }
  mats.set(key, m);
  return m;
}
const skinM = (c) => M(c, { rough: 0.72, bump: "grain", depth: 0.002 });
const clothM = (c, both) => M(c, both ? { rough: 0.95, bump: "weave", depth: 0.004, both: true } : { rough: 0.95, bump: "weave", depth: 0.004 });
const leatherM = (c) => M(c, { rough: 0.6, bump: "grain", depth: 0.006 });
const furM = (c, top = 0.68, low = 1.28) => M(c, { rough: 0.92, bump: "streak", depth: 0.012, coat: [top, low] });
const hideM = (c, top = 0.75, low = 1.35) => M(c, { rough: 0.55, bump: "grain", depth: 0.012, coat: [top, low] });
const shellM = (c) => M(c, { rough: 0.32, coat: [1.15, 0.65] });
const boneM = () => M(0xd9d1bd, { rough: 0.6, bump: "grain", depth: 0.004 });
const ironM = (c = 0x9da2a8) => M(c, { rough: 0.38, metal: 0.65 });
const goldM = () => M(0xd2a63c, { rough: 0.35, metal: 0.7 });
const woodM = (c = 0x5a3c22) => M(c, { rough: 0.85, bump: "streak", depth: 0.01 });
const glowM = (c, i = 1.4) => M(c, { glow: c, glowI: i, rough: 0.5 });
const DARK = () => M(0x14100d, { rough: 0.3 });
// What a statue is cut from.
export const statueStone = () => M(0x9a9ca4, { rough: 0.92, bump: "rock", depth: 0.012 });
function eyes(parent, x, y, z, r = 0.016, material = DARK()) { for (const sx of [-1, 1]) orb(parent, r, material, sx * x, y, z); }
// A glow that always faces whoever looks: flames and lights.
function flare(parent, color, w, h, y, opacity = 0.9) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures().flame, color, blending: THREE.AdditiveBlending, depthWrite: false, opacity, toneMapped: false }));
  s.scale.set(w, h, 1); s.position.y = y; parent.add(s); return s;
}

// ---------------------------------------------------------------- people ----
// Legs, trunk, arms and a neck. o: bulk, skin, top, sleeve, cuff, legs, shin, boot, hands (all materials),
// robe (a long skirt instead of legs), reach (arms held out in front). Returns the head, empty.
function person(g, ud, o) {
  const k = o.bulk ?? 1;
  if (o.robe) turned(g, [[0.25, 0], [0.235, 0.03], [0.19, 0.24], [0.15, 0.44], [0.125, 0.54]], o.robe, 16).scale.z = 0.9;
  else for (const sx of [-1, 1]) {
    const leg = grp(g, sx * 0.082 * k, 0.47, 0);
    limb(leg, [0, 0.02, 0], [0, -0.22, 0.012], [0.07 * k, 0.07 * k, 0.062 * k, 0.052 * k], o.legs);
    limb(leg, [0, -0.22, 0.012], [0, -0.42, 0], [0.052 * k, 0.054 * k, 0.046 * k, 0.04 * k], o.shin ?? o.legs);
    orb(leg, 0.05 * k, o.boot, 0, -0.435, 0.04, 0.95, 0.66, 1.75);
    ud.legs.push(leg);
  }
  turned(g, [[0, 0.4], [0.1, 0.41], [0.132, 0.47], [0.122, 0.55], [0.118, 0.62], [0.135, 0.7], [0.162, 0.77], [0.165, 0.815], [0.12, 0.86], [0.05, 0.875], [0, 0.88]], o.top).scale.set(k, 1, 0.7 * k);
  if (o.kilt) kilt(g, o.kilt, k, o.belt, o.buckle);
  for (const sx of [-1, 1]) {
    const arm = grp(g, sx * 0.178 * k, 0.8, 0);
    orb(arm, 0.055 * k, o.sleeve, 0, 0, 0, 1, 0.9, 1);
    limb(arm, [0, 0, 0], [sx * 0.01, -0.19, -0.005], [0.05 * k, 0.048 * k, 0.041 * k], o.sleeve);
    limb(arm, [sx * 0.01, -0.19, -0.005], [sx * 0.008, -0.36, 0.025], [0.041 * k, 0.039 * k, 0.032 * k], o.cuff ?? o.sleeve);
    orb(arm, 0.037 * k, o.hands ?? o.skin, sx * 0.008, -0.395, 0.03, 0.85, 1.1, 0.95);
    if (o.reach) arm.rotation.x = -1.3;
    ud.arms.push(arm);
  }
  const head = grp(g, 0, 0.875, 0);
  limb(head, [0, -0.02, 0], [0, 0.04, 0.004], [0.05 * k, 0.046, 0.046], o.skin);
  return head;
}
// A skirt of cloth or hide below the waist, and a belt to hold it.
function kilt(g, cloth, k = 1, belt = leatherM(0x4a2e16), buckle = true) {
  turned(g, [[0.166, 0.36], [0.15, 0.44], [0.136, 0.52], [0.119, 0.6]], cloth, 18).scale.set(k, 1, 0.82 * k);
  const b = put(g, ring(), belt, 0, 0.61, 0); b.rotation.x = Math.PI / 2; b.scale.set(0.124 * k, 0.09 * k, 0.16);
  if (buckle) rbox(g, 0.04, 0.04, 0.014, 0.005, goldM(), 0, 0.61, 0.094 * k);
}
// Skull, jaw, nose, ears and eyes: just enough of a face to read from where the game looks.
function face(head, skin, o = {}) {
  orb(head, 0.105, skin, 0, 0.125, 0, 0.94, 1.04, 1);
  orb(head, 0.078, skin, 0, 0.075, 0.022, o.gaunt ? 0.8 : 0.95, 0.95, 1);
  if (!o.noNose) orb(head, 0.02, skin, 0, 0.105, 0.1, 0.85, 1.3, 1).userData.noCast = true;
  if (o.gaunt) eyes(head, 0.04, 0.13, 0.076, 0.03, DARK());             // sockets
  eyes(head, 0.04, 0.132, o.gaunt ? 0.098 : 0.09, o.gaunt ? 0.011 : 0.0125, o.eye ?? DARK());
  if (!o.noEars) for (const sx of [-1, 1]) orb(head, 0.022, skin, sx * 0.1, 0.115, 0, 0.45, 1, 0.75);
}
function hair(head, c, long) {
  const m = M(c, { rough: 0.92 });
  const cap = put(head, cached("hair", () => new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.55)), m, 0, 0.125, -0.003); cap.scale.set(0.109, 0.119, 0.116); cap.rotation.x = -0.38;
  orb(head, 0.09, m, 0, 0.11, -0.032, 1.03, 1.08, 0.92);
  if (long) { orb(head, 0.085, m, 0, 0.01, -0.07, 1.1, 1.7, 0.6); for (const sx of [-1, 1]) orb(head, 0.04, m, sx * 0.09, 0.05, -0.01, 0.6, 2, 1.2); }
}
function beard(head, c) { const m = M(c, { rough: 0.9, bump: "streak", depth: 0.012 }); orb(head, 0.07, m, 0, 0.03, 0.055, 1.05, 1.5, 0.7); orb(head, 0.036, m, 0, 0.085, 0.085, 1.5, 0.5, 0.6); }
function pointedEars(head, skin, up) { for (const sx of [-1, 1]) { const e = spike(head, 0.028, 0.1, skin, sx * 0.092, 0.115, -0.005); e.scale.z = 0.012; e.rotation.z = -sx * up; } }
function tusks(head) { for (const sx of [-1, 1]) spike(head, 0.014, 0.055, boneM(), sx * 0.04, 0.05, 0.088, 6); }
function pointedHat(head, m) { const h = turned(head, [[0.17, 0], [0.165, 0.014], [0.1, 0.03], [0.085, 0.08], [0.055, 0.2], [0.02, 0.32], [0, 0.35]], m, 14); h.position.set(0, 0.19, -0.01); h.rotation.x = -0.14; return h; }
function helmet(head, m, plain) {
  const h = put(head, cached("helm", () => new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.56)), m, 0, 0.128, -0.004); h.scale.set(0.115, 0.122, 0.12);
  const rim = put(head, cached("rim", () => new THREE.TorusGeometry(1, 0.09, 5, 18)), m, 0, 0.108, -0.004); rim.rotation.x = Math.PI / 2; rim.scale.set(0.113, 0.118, 0.1);
  if (plain) return [h, rim];
  return [h, rim, rbox(head, 0.02, 0.07, 0.012, 0.005, m, 0, 0.09, 0.112)];
}
// A plain blade with a guard, held by its grip, point along +Y.
function blade(len = 0.4) {
  const g = new THREE.Group(), st = ironM(0xb4b8be);
  limb(g, [0, -0.05, 0], [0, 0.04, 0], [0.012, 0.014, 0.012], leatherM(0x2a1a10), 6);
  rbox(g, 0.13, 0.018, 0.022, 0.008, ironM(0x6a5a3a), 0, 0.05, 0);
  rbox(g, 0.046, len, 0.012, 0.005, st, 0, 0.06 + len / 2, 0);
  const tip = spike(g, 0.023, 0.07, st, 0, 0.06 + len, 0, 4); tip.scale.z = 0.005; tip.rotation.y = Math.PI / 4;
  return g;
}

function newFigure() { const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const ud = { body, wings: [], legs: [], arms: [], base: 0 }; root.userData = ud; return { root, body, ud }; }

// ------------------------------------------------------------- monsters ----
export function makeMonster(def) {
  const { root, body, ud } = newFigure(); ud.fly = !!def.fx?.fly;
  (BUILDERS[def.b] || BUILDERS.blob)(body, def, ud, def.fx || {});
  body.scale.setScalar(def.s);
  if (ud.fly) ud.base = 0.35;
  return root;
}

// A four-legged animal. o: coat, feet (materials), girth, leg (length), thick (legs), neck: [rise, reach, girth], hoof
function beast(g, ud, o) {
  const G = o.girth ?? 1, LL = o.leg ?? 1, T = o.thick ?? 1, hy = 0.42 * LL, coat = o.coat, [rise, reach, ng] = o.neck ?? [0.17, 0.18, 1];
  const trunk = limb(g, [0, hy + 0.05, -0.3], [0, hy + 0.08, 0.26], [0.09 * G, 0.14 * G, 0.15 * G, 0.155 * G, 0.17 * G, 0.16 * G, 0.11 * G], coat, 12); trunk.scale.x = 0.85;
  limb(g, [0, hy + 0.1, 0.2], [0, hy + 0.1 + rise, 0.2 + reach], [0.125 * G * ng, 0.1 * G * ng, 0.085 * G * ng], coat);
  for (const [sx, front] of [[-1, true], [1, true], [1, false], [-1, false]]) {
    const leg = grp(g, sx * 0.09 * G, hy, front ? 0.2 : -0.24); leg.scale.y = LL;
    limb(leg, [0, 0.05, 0], [0, -0.2, front ? 0.01 : 0.035], [0.075 * T, 0.06 * T, 0.042 * T], coat, 8);
    limb(leg, [0, -0.2, front ? 0.01 : 0.035], [0, -0.385, 0], [0.04 * T, 0.033 * T, 0.03 * T], coat, 8);
    orb(leg, 0.036 * T, o.feet ?? coat, 0, -0.4, o.hoof ? 0.004 : 0.016, 1, 0.7, o.hoof ? 1.05 : 1.35);
    ud.legs.push(leg);
  }
  return grp(g, 0, hy + 0.12 + rise, 0.22 + reach);
}

// Which of the two-legged are creatures in their own hide (the rest are people: human skin, clothes in their colour).
const CREATURE = /gremlin|gargoyle|bugbear|mind flayer|manes|homunculus|imp|quasit|tengu|kobold|goblin|orc|uruk|zruty|djinni|minotaur|ogre|troll|olog|umber hulk|monkey|ape|owlbear|yeti|sasquatch|devil|succubus|incubus|erinys|demon|hezrou|nalfeshnee|pit fiend|sandestin|balrog|Orcus|Baalzebub|Asmodeus|ghoul|Medusa/;
const HAIRY = /monkey|ape|owlbear|yeti|sasquatch|umber hulk|minotaur|bugbear|zruty/;
const JERKIN = /kobold|goblin|orc|uruk|gremlin|ogre|troll|olog/;
const LONGHAIR = /nymph|Mother|maiden|mistress|Abbess|succubus|erinys|Oracle|elf|elven/i;
const HAIRS = [0x2a1c12, 0x3a2412, 0x15110f, 0x6a4a2a, 0x8a6a3a, 0x5a3a20];
function golemM(n, c) {
  if (/gold/.test(n)) return M(c, { rough: 0.35, metal: 0.7 });
  if (/iron/.test(n)) return ironM(c);
  if (/glass/.test(n)) return M(c, { opacity: 0.55, rough: 0.1 });
  if (/stone|clay|gargoyle/.test(n)) return M(c, { rough: 0.95, map: "rock", bump: "rock", depth: 0.02 });
  if (/wood/.test(n)) return woodM(c);
  if (/flesh/.test(n)) return skinM(c);
  if (/leather/.test(n)) return leatherM(c);
  return clothM(c);                                        // straw, paper, rope
}

const BUILDERS = {
  humanoid(g, def, ud, fx) {
    const n = def.n, undead = fx.skull || fx.zombie || fx.wrapped;
    const creature = undead || fx.golem || CREATURE.test(n), hairy = !undead && !fx.golem && HAIRY.test(n), folk = !creature;
    // people wear their colour; a creature's hide is its colour, weathered; a mummy's is old linen
    const base = fx.wrapped ? blend(nat(def.c), 0xcfc4a4, 0.55) : creature && !fx.golem ? blend(nat(def.c), 0x7d6e5c, 0.3) : nat(def.c);
    const fair = /elf|elven|nymph/i.test(n), pale = /vampire|Impaler/.test(n), old = /Old|Oracle|Archmage|Curator|Warden|Abbess|Mother|priest/.test(n);
    const skin = fx.skull ? boneM() : fx.wrapped ? clothM(base) : fx.golem ? golemM(n, base) : hairy ? furM(base, 0.8, 1.15)
      : skinM(creature ? base : fair ? 0xdcc0a2 : pale ? 0xd6cfd2 : /dwarf|gnom|hobbit/.test(n) ? 0xc08e6c : 0xc69a76);
    const robe = fx.robe ? clothM(nat(fx.robe)) : null, naked = fx.skull || fx.golem || fx.wrapped || hairy;
    const jerkin = fx.zombie ? clothM(0x4a443c) : JERKIN.test(n) ? leatherM(blend(base, 0x3d2e22, 0.75)) : null;
    const top = robe ?? (folk ? clothM(base) : jerkin ?? skin);
    const head = person(g, ud, {
      bulk: fx.golem ? 1.35 : /giant|ettin|titan|ogre|troll|olog|minotaur|umber|owlbear|sasquatch|yeti/.test(n) ? 1.14 : 1, skin, top, sleeve: robe ?? (folk ? top : skin),
      legs: folk ? clothM(0x3f362c) : fx.zombie ? clothM(0x3a342e) : skin, boot: folk || fx.zombie ? leatherM(0x2e2014) : skin, robe, reach: fx.zombie || fx.wrapped,
      kilt: robe || naked ? null : folk ? clothM(base, true) : fx.zombie ? clothM(0x4a443c, true) : M(blend(base, 0x3d2e22, 0.8), { rough: 0.65, bump: "grain", depth: 0.006, both: true }),
      belt: leatherM(folk ? 0x4a2e16 : 0x2a1c12), buckle: folk,
    });
    const glow = fx.skull || fx.zombie || fx.golem ? 0xff3a20 : fx.horns ? 0xffa020 : 0;
    const hairC = pale ? 0x15110f : fair ? 0xc9b876 : old ? 0xa8a8ac : fx.beard || HAIRS[(n.length * 7 + n.charCodeAt(0)) % HAIRS.length];
    const dress = (head) => {
      face(head, skin, { eye: glow ? glowM(glow, 1.6) : DARK(), noNose: naked && !hairy, gaunt: fx.skull, noEars: naked || fx.ears || fair });
      if (fx.wrapped) for (const y of [0.09, 0.16]) { const b = put(head, ring(), clothM(shade(base, 1.18)), 0, y, 0); b.rotation.x = Math.PI / 2 - 0.15; b.scale.set(0.103, 0.105, 0.14); }
      if (folk && !fx.hat && !fx.helm && !(fx.robe && !fx.crown)) hair(head, hairC, LONGHAIR.test(n));
      if (fx.ears || (fair && folk)) pointedEars(head, skin, fair ? 1.0 : 1.15);
      if (fx.tusks) tusks(head);
      if (fx.horns) for (const sx of [-1, 1]) { const h = spike(head, 0.03, 0.17, boneM(), sx * 0.062, 0.2, -0.01); h.rotation.set(-0.25, 0, -sx * 0.5); }
      if (fx.beard) beard(head, fx.beard);
      if (fx.hat) {
        const m = clothM(nat(fx.hat));
        if (/kop/i.test(n)) { helmet(head, m, true); orb(head, 0.02, goldM(), 0, 0.17, 0.11); }
        else if (/leprechaun/.test(n)) turned(head, [[0.16, 0], [0.16, 0.012], [0.09, 0.02], [0.084, 0.15], [0.09, 0.16], [0, 0.16]], m, 14).position.y = 0.19;
        else pointedHat(head, m);
      }
      if (fx.helm) helmet(head, ironM());
      if (fx.crown) {
        turned(head, [[0.1, 0], [0.108, 0.05]], M(0xd2a63c, { rough: 0.35, metal: 0.7, both: true }), 14).position.y = 0.195;
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; spike(head, 0.022, 0.06, goldM(), Math.sin(a) * 0.104, 0.24, Math.cos(a) * 0.104, 4); }
      }
      if (fx.robe && !fx.crown) { orb(head, 0.126, robe, 0, 0.132, -0.032, 1, 1.07, 1); const tip = spike(head, 0.07, 0.16, robe, 0, 0.2, -0.09); tip.rotation.x = -1.0; }
      if (/mind flayer/.test(n)) for (const x of [-0.045, -0.015, 0.015, 0.045]) hose(head, [[x, 0.08, 0.085], [x * 1.3, 0.0, 0.11], [x * 1.1, -0.09, 0.095]], [0.02, 0.016, 0.006], skin, 6, 6);
    };
    dress(head);
    if (/ettin/.test(n)) { head.position.x = -0.085; const two = grp(g, 0.085, 0.875, 0); limb(two, [0, -0.02, 0], [0, 0.04, 0.004], [0.05, 0.046, 0.046], skin); dress(two); head.rotation.z = 0.12; two.rotation.z = -0.12; }
    if (fx.wrapped) for (const [y, r] of [[0.48, 0.135], [0.58, 0.122], [0.68, 0.134], [0.78, 0.158]]) { const b = put(g, ring(), clothM(shade(base, 1.18)), 0, y, 0); b.rotation.x = Math.PI / 2 + 0.12; b.scale.set(r, r * 0.7, 0.14); }
    if (fx.zombie) head.rotation.z = 0.25;
    if (fx.cape) cloak(g, clothM(nat(fx.cape), true));
    if (fx.wings) for (const sx of [-1, 1]) {
      const w = grp(g, sx * 0.08, 0.72, -0.12), holy = /angel|aleax|archon|tengu/.test(n);
      wing(w, holy ? "feather" : "membrane", M(holy ? shade(base, 1.25) : shade(base, 0.7), { rough: 0.8, both: true }), holy ? 0.6 : 0.5, holy ? 0.8 : 0.62, sx, false).position.y = 0.06;
      w.rotation.y = sx * 0.5; ud.wings.push(w);
    }
    if (fx.tail) hose(g, [[0, 0.46, -0.08], [0, 0.34, -0.26], [0, 0.3, -0.4], [0, 0.36, -0.5]], [0.036, 0.028, 0.018, 0.006], skin, 10, 6);
    if (fx.weapon) { const b = blade(); b.position.set(0.008, -0.395, 0.04); b.rotation.x = 1.2; ud.arms[1].add(b); }
    if (fx.caster) orb(ud.arms[0], 0.05, M(0x8a66d8, { glow: 0x6a44e0, glowI: 1.6, rough: 0.3 }), -0.008, -0.46, 0.06);
  },

  quad(g, def, ud, fx) {
    const n = def.n, c = nat(def.c), horse = !!fx.mane || /unicorn|ki-rin/.test(n), heavy = /mumak|mastodon|titanothere|baluchitherium|wumpus|rothe/.test(n), cat = /cat|kitten|jaguar|lynx|panther|tiger/.test(n);
    const coat = horse ? furM(c, 0.8, 1.12) : heavy ? hideM(c, 0.8, 1.15) : furM(c), dark = M(shade(c, 0.4), { rough: 0.7 });
    const head = beast(g, ud, horse ? { coat, feet: dark, hoof: true, leg: 1.28, girth: 1.05, neck: [0.3, 0.16, 0.85] }
      : heavy ? { coat, feet: dark, hoof: true, girth: 1.4, thick: 1.75, neck: [0.06, 0.2, 1.1] } : cat ? { coat, girth: 0.9, neck: [0.12, 0.16, 0.95] } : { coat });
    const hy = 0.42 * (horse ? 1.28 : 1);
    if (horse) {
      orb(head, 0.085, coat, 0, 0, 0, 0.9, 1, 1.05); limb(head, [0, -0.02, 0.04], [0, -0.14, 0.24], [0.07, 0.06, 0.048, 0.044], coat);
      for (const sx of [-1, 1]) { const e = spike(head, 0.026, 0.09, coat, sx * 0.045, 0.06, -0.03); e.scale.z = 0.012; }
      eyes(head, 0.07, 0.0, 0.05, 0.014);
      if (fx.mane) { const mm = M(fx.mane, { rough: 0.95, bump: "streak", depth: 0.015 }); limb(g, [0, hy + 0.2, 0.2], [0, hy + 0.5, 0.36], [0.03, 0.05, 0.045, 0.03], mm).scale.x = 0.45; orb(head, 0.04, mm, 0, 0.07, 0.03, 0.6, 0.8, 1.3); }
      if (fx.horn || /unicorn/.test(n)) { const h = spike(head, 0.022, 0.32, M(0xe8dfc2, { rough: 0.35, metal: 0.2 }), 0, 0.07, 0.06); h.rotation.x = 0.45; }
      hose(g, [[0, hy + 0.12, -0.3], [0, hy + 0.1, -0.42], [0, hy - 0.2, -0.5], [0, hy - 0.4, -0.48]], [0.035, 0.05, 0.045, 0.012], M(fx.mane || shade(c, 0.5), { rough: 0.95, bump: "streak", depth: 0.015 }), 10, 7);
    } else if (heavy) {
      orb(head, 0.15, coat, 0, -0.04, 0, 1, 1, 1.1); limb(head, [0, -0.07, 0.08], [0, -0.14, 0.28], [0.11, 0.095, 0.08], coat);
      for (const sx of [-1, 1]) orb(head, 0.07, coat, sx * 0.14, 0.0, -0.04, 0.3, 1, 0.9);
      eyes(head, 0.1, 0.0, 0.11, 0.016);
      if (fx.tusks) {
        hose(head, [[0, -0.12, 0.3], [0, -0.3, 0.36], [0, -0.45, 0.32], [0, -0.5, 0.4]], [0.07, 0.055, 0.04, 0.03], coat, 10, 7);
        for (const sx of [-1, 1]) hose(head, [[sx * 0.07, -0.14, 0.2], [sx * 0.12, -0.26, 0.36], [sx * 0.13, -0.24, 0.52]], [0.03, 0.024, 0.006], boneM(), 8, 6);
      }
      if (fx.horn) { const h = spike(head, 0.045, 0.2, boneM(), 0, -0.07, 0.27); h.rotation.x = 0.5; }
      hose(g, [[0, hy + 0.12, -0.3], [0, hy + 0.02, -0.4], [0, hy - 0.16, -0.4]], [0.03, 0.02, 0.012], coat, 8, 6);
    } else {
      orb(head, 0.095, coat, 0, 0, 0, 0.95, 0.9, 1.08);
      limb(head, [0, -0.02, 0.05], [0, -0.045, cat ? 0.13 : 0.2], cat ? [0.062, 0.055, 0.046] : [0.058, 0.048, 0.036], coat);
      orb(head, 0.018, DARK(), 0, -0.035, cat ? 0.165 : 0.23);
      for (const sx of [-1, 1]) { const e = spike(head, cat ? 0.036 : 0.04, cat ? 0.07 : 0.11, coat, sx * 0.055, 0.055, -0.025); e.scale.z = 0.014; e.rotation.z = -sx * 0.25; }
      eyes(head, 0.048, 0.022, 0.07, 0.014, /hell hound|winter wolf|were/.test(n) ? glowM(/winter/.test(n) ? 0x9adcf0 : 0xff5a20, 1.3) : M(0x3a2208, { rough: 0.25 }));
      if (cat || fx.tail) hose(g, [[0, hy + 0.1, -0.3], [0, hy + 0.02, -0.46], [0, hy - 0.1, -0.6], [0, hy + 0.02, -0.72]], [0.03, 0.026, 0.022, 0.018], coat, 10, 6);
      else limb(g, [0, hy + 0.1, -0.3], [0, hy - 0.1, -0.5], [0.03, 0.046, 0.042, 0.016], coat, 8);
    }
  },

  bird(g, def, ud) {
    const n = def.n, c = nat(def.c), cock = /cockatrice|chickatrice|pyrolisk/.test(n), plume = furM(c, 0.75, 1.2), beak = M(0xb8922e, { rough: 0.45 });
    orb(g, 0.17, plume, 0, 0.4, 0, 0.9, 0.95, 1.35).rotation.x = -0.25;
    limb(g, [0, 0.46, 0.12], [0, 0.6, 0.18], [0.09, 0.075], plume);
    orb(g, 0.095, plume, 0, 0.63, 0.19);
    spike(g, 0.035, 0.13, beak, 0, 0.62, 0.26, 6).rotation.x = Math.PI / 2 + 0.15;
    eyes(g, 0.06, 0.655, 0.245, 0.013, cock ? glowM(0xff3a30, 1.4) : DARK());
    for (const sx of [-1, 1]) {
      const w = grp(g, sx * 0.13, 0.46, 0); wing(w, "feather", M(shade(c, 0.7), { rough: 0.9, bump: "streak", depth: 0.01, both: true }), 0.42, 0.75, sx, true); ud.wings.push(w);
      const leg = grp(g, sx * 0.07, 0.26, 0); limb(leg, [0, 0, 0], [0, -0.24, 0.01], [0.016, 0.012, 0.011], beak, 6); orb(leg, 0.03, beak, 0, -0.25, 0.025, 1.1, 0.35, 1.6); ud.legs.push(leg);
    }
    if (cock) { orb(g, 0.05, M(0xa82a22, { rough: 0.6 }), 0, 0.73, 0.17, 0.3, 0.9, 1.5); hose(g, [[0, 0.36, -0.2], [0.06, 0.22, -0.42], [-0.05, 0.1, -0.6], [0.02, 0.06, -0.78]], [0.06, 0.045, 0.03, 0.008], hideM(shade(c, 0.55)), 12, 7); }
    else { const t = wing(g, "feather", M(shade(c, 0.7), { rough: 0.9, bump: "streak", depth: 0.01, both: true }), 0.3, 0.6, 1, true); t.rotation.set(Math.PI / 2, 0, -Math.PI / 2); t.position.set(0, 0.42, -0.18); }
  },

  elemental(g, def, ud) {
    const n = def.n, c = nat(def.c);
    if (/earth|xorn/.test(n)) {
      const rock = M(shade(c, 1.25), { rough: 0.95, map: "rock", bump: "rock", depth: 0.03 }), st = [0, 1, 2].map((i) => cached("stone" + i, () => stoneGeometry(i + 1)));
      const lump = (i, s, x, y, z, sy = 1) => { const m = put(g, st[i % 3], rock, x, y, z); m.scale.set(s, s * sy, s); m.rotation.set(i * 1.3, i * 2.1, i * 0.7); return m; };
      lump(0, 0.17, -0.13, 0.13, 0); lump(1, 0.17, 0.13, 0.13, 0.02); lump(2, 0.3, 0, 0.52, 0, 1.1); lump(3, 0.22, 0, 0.9, 0.03);
      for (const sx of [-1, 1]) { const arm = grp(g, sx * 0.3, 0.78, 0); const a = put(arm, st[1], rock, 0, -0.06, 0); a.scale.setScalar(0.15); const b = put(arm, st[2], rock, sx * 0.04, -0.34, 0.04); b.scale.set(0.13, 0.2, 0.13); ud.arms.push(arm); }
      eyes(g, 0.07, 0.95, 0.2, 0.02, glowM(0xffc060, 1.3));
      if (/xorn/.test(n)) for (let i = 0; i < 3; i++) { const a = i * 2.1; lump(i, 0.1, Math.sin(a) * 0.3, 0.1, Math.cos(a) * 0.3, 1.6); }
      return;
    }
    const wob = (key, pts, k) => cached(key, () => { const out = new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), 16), p = out.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), s = 1 + Math.sin(a * 3 + y * 7) * k + Math.sin(a * 5 - y * 11) * k * 0.5; p.setXYZ(i, x * s, y, z * s); } out.computeVertexNormals(); return out; });
    if (/fire/.test(n)) {
      const flame = wob("flame", [[0.16, 0.02], [0.3, 0.16], [0.3, 0.4], [0.2, 0.7], [0.09, 0.98], [0, 1.16]], 0.1);
      put(g, flame, M(0xd8601c, { glow: 0xd8501c, glowI: 0.9, rough: 0.6, opacity: 0.85 })); const core = put(g, flame, glowM(0xffd070, 1.6), 0, 0.04, 0); core.scale.set(0.55, 0.8, 0.55); core.rotation.y = 1;
      flare(g, 0xffa040, 0.7, 0.9, 0.95, 0.5);
      eyes(g, 0.08, 0.66, 0.17, 0.022, glowM(0xfff2b0, 2));
      return;
    }
    const spin = grp(g); ud.spin = spin;
    if (/water/.test(n)) {
      const col = wob("wave", [[0.34, 0], [0.27, 0.1], [0.2, 0.36], [0.25, 0.6], [0.22, 0.84], [0.1, 1.0], [0, 1.05]], 0.07);
      put(spin, col, M(c, { rough: 0.08, opacity: 0.72 })); const inner = put(spin, col, M(shade(c, 0.55), { rough: 0.2 })); inner.scale.set(0.6, 0.9, 0.6);
    } else {
      const fun = wob("funnel", [[0.05, 0.02], [0.09, 0.2], [0.16, 0.45], [0.26, 0.72], [0.4, 1.0], [0.44, 1.1]], 0.09), air = M(c, { rough: 0.7, opacity: 0.34, both: true, bump: "streak", depth: 0.02 });
      for (let i = 0; i < 3; i++) { const f = put(spin, fun, air); f.scale.set(1 - i * 0.22, 1 - i * 0.05, 1 - i * 0.22); f.rotation.y = i * 2.1; }
    }
    eyes(g, 0.08, 0.86, /water/.test(n) ? 0.2 : 0.26, 0.022, M(0xf2f2f2, { glow: 0xffffff, glowI: 0.6 }));
  },

  light(g, def, ud) {
    const c = def.c;
    orb(g, 0.2, M(c, { glow: c, glowI: 2.2, rough: 0.4 }), 0, 0.6, 0);
    if (/black/.test(def.n)) orb(g, 0.34, M(0x180828, { opacity: 0.35, rough: 1 }), 0, 0.6, 0);
    else flare(g, c, 1.1, 1.1, 0.6, 0.55);
    if (/sphere/.test(def.n)) eyes(g, 0.075, 0.65, 0.185, 0.02);
    ud.fly = true;
  },

  vortex(g, def, ud) {
    const c = nat(def.c), hot = /fire|energy/.test(def.n);
    const fun = cached("vortex", () => { const out = new THREE.LatheGeometry([[0.05, 0.02], [0.08, 0.2], [0.15, 0.45], [0.26, 0.72], [0.42, 1.0], [0.47, 1.12]].map(([r, y]) => V2(r, y)), 18), p = out.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x) + y * 2.2, s = 1 + Math.sin(a * 3) * 0.1 + Math.sin(a * 7) * 0.04; p.setXYZ(i, x * s + Math.sin(y * 5) * 0.03, y, z * s); } out.computeVertexNormals(); return out; });
    const m = M(c, { rough: 0.8, opacity: 0.36, both: true, bump: "streak", depth: 0.03, ...(hot ? { glow: c, glowI: 0.5 } : {}) });
    const spin = grp(g); ud.spin = spin;
    for (let i = 0; i < 3; i++) { const f = put(spin, fun, m); f.scale.set(1 - i * 0.24, 1 - i * 0.06, 1 - i * 0.24); f.rotation.y = i * 2.1; }
    if (/fog|steam/.test(def.n)) for (let i = 0; i < 5; i++) orb(spin, 0.2 + (i % 2) * 0.06, M(c, { rough: 1, opacity: 0.3 }), Math.sin(i * 2.3) * 0.2, 0.3 + i * 0.16, Math.cos(i * 2.3) * 0.2);
  },

  mimic(g, def, ud) {
    // a treasure chest... with teeth
    const wood = woodM(0x6a4426), band = ironM(0x7c7e84), tooth = boneM();
    rbox(g, 0.7, 0.4, 0.46, 0.03, wood, 0, 0.2, 0);
    const lid = grp(g, 0, 0.4, -0.23); rbox(lid, 0.7, 0.16, 0.46, 0.06, wood, 0, 0.07, 0.23); lid.rotation.x = -0.35;
    for (const x of [-0.25, 0.25]) { rbox(g, 0.05, 0.42, 0.48, 0.01, band, x, 0.2, 0); rbox(lid, 0.05, 0.18, 0.48, 0.02, band, x, 0.07, 0.23); }
    for (let i = 0; i < 7; i++) { spike(g, 0.026, 0.07, tooth, -0.27 + i * 0.09, 0.4, 0.19, 5); const t = spike(lid, 0.026, 0.07, tooth, -0.225 + i * 0.09, 0.0, 0.43, 5); t.rotation.x = Math.PI; }
    orb(g, 0.16, M(0x9a2a2a, { rough: 0.35 }), 0, 0.4, 0.05, 1.3, 0.25, 1);
    eyes(lid, 0.16, 0.12, 0.45, 0.03, glowM(0xffc040, 1.2));
    ud.legs.push(lid);
  },

  rodent(g, def, ud) {
    const c = nat(def.c), fur = furM(c), pink = skinM(0xb88484);
    orb(g, 0.2, fur, 0, 0.2, 0, 0.85, 0.82, 1.45);
    orb(g, 0.11, fur, 0, 0.24, 0.3, 0.95, 0.9, 1.1); limb(g, [0, 0.23, 0.34], [0, 0.2, 0.46], [0.07, 0.045, 0.025], fur, 8); orb(g, 0.02, pink, 0, 0.2, 0.48);
    for (const sx of [-1, 1]) orb(g, 0.05, pink, sx * 0.08, 0.34, 0.26, 1, 1, 0.3);
    eyes(g, 0.06, 0.28, 0.375, 0.014, /rabid|were/.test(def.n) ? glowM(0xff3a30, 1.3) : DARK());
    for (const [x, z] of [[-0.11, 0.15], [0.11, 0.15], [0.11, -0.16], [-0.11, -0.16]]) { const l = grp(g, x, 0.1, z); limb(l, [0, 0.02, 0], [0, -0.075, 0.02], [0.035, 0.026], fur, 6); orb(l, 0.028, pink, 0, -0.085, 0.035, 1, 0.5, 1.5); ud.legs.push(l); }
    hose(g, [[0, 0.16, -0.26], [0.06, 0.08, -0.45], [-0.06, 0.04, -0.64], [0.03, 0.03, -0.82]], [0.03, 0.02, 0.013, 0.005], pink, 12, 6);
  },

  lizard(g, def, ud) {
    const n = def.n, c = nat(def.c), hide = hideM(c), fish = /shark|piranha/.test(n), sway = grp(g); ud.sway = sway;
    if (fish) {
      const b = limb(sway, [0, 0.3, -0.4], [0, 0.3, 0.42], [0.03, 0.1, 0.15, 0.16, 0.13, 0.07], hide, 12); b.scale.x = 0.7;
      const fin = M(shade(c, 0.7), { rough: 0.6, both: true }), d = wing(sway, "membrane", fin, 0.26, 0.5, 1, false); d.rotation.set(0, Math.PI / 2, 0.9); d.position.set(0, 0.42, 0.05);
      for (const sy of [-1, 1]) { const t = wing(sway, "feather", fin, 0.24, 0.5, 1, false); t.rotation.set(0, Math.PI / 2, sy * 0.9); t.position.set(0, 0.3, -0.42); }
      eyes(sway, 0.085, 0.33, 0.33, 0.016);
      return;
    }
    const b = limb(sway, [0, 0.15, -0.26], [0, 0.16, 0.22], [0.06, 0.11, 0.125, 0.11, 0.08], hide, 12); b.scale.z = 0.72;
    orb(sway, 0.09, hide, 0, 0.18, 0.3, 1, 0.7, 1.15); limb(sway, [0, 0.17, 0.33], [0, 0.15, 0.5], [0.075, 0.06, 0.04], hide, 8).scale.z = 0.7;
    eyes(sway, 0.065, 0.225, 0.36, 0.016, M(0xc9a030, { rough: 0.25 }));
    hose(sway, [[0, 0.15, -0.24], [0.08, 0.1, -0.5], [-0.08, 0.06, -0.78], [0.04, 0.04, -1.0]], [0.09, 0.06, 0.03, 0.006], hide, 14, 8);
    for (const [sx, z] of [[-1, 0.17], [1, 0.17], [1, -0.17], [-1, -0.17]]) { const l = grp(g, sx * 0.09, 0.13, z); limb(l, [0, 0, 0], [sx * 0.13, 0.02, 0.02], [0.04, 0.03], hide, 6); limb(l, [sx * 0.13, 0.02, 0.02], [sx * 0.18, -0.11, 0.05], [0.03, 0.022], hide, 6); orb(l, 0.03, hide, sx * 0.19, -0.115, 0.07, 1.2, 0.4, 1.6); ud.legs.push(l); }
    if (/salamander/.test(n)) flare(sway, 0xff7a30, 0.9, 0.6, 0.3, 0.35);
  },

  dragon(g, def, ud) {
    const c = nat(def.c), hide = hideM(c, 0.72, 1.4), dark = hideM(shade(c, 0.6), 0.85, 1.1), horn = boneM();
    limb(g, [0, 0.5, -0.36], [0, 0.54, 0.3], [0.12, 0.2, 0.23, 0.24, 0.22, 0.17, 0.13], hide, 12).scale.x = 0.9;
    hose(g, [[0, 0.56, 0.24], [0, 0.72, 0.42], [0, 0.9, 0.52], [0, 0.98, 0.66]], [0.14, 0.11, 0.09, 0.085], hide, 10, 8);
    const head = grp(g, 0, 1.0, 0.7);
    orb(head, 0.11, hide, 0, 0, 0, 1, 0.85, 1.15);
    limb(head, [0, -0.02, 0.06], [0, -0.05, 0.3], [0.085, 0.07, 0.055], hide, 8);
    limb(head, [0, -0.075, 0.04], [0, -0.09, 0.26], [0.05, 0.045, 0.035], dark, 8);
    eyes(head, 0.078, 0.035, 0.075, 0.02, glowM(0xffa000, 1.3));
    for (const sx of [-1, 1]) { const h = spike(head, 0.03, 0.22, horn, sx * 0.06, 0.05, -0.06); h.rotation.set(-1.05, 0, -sx * 0.3); }
    for (let i = 0; i < 6; i++) { const s = spike(g, 0.045, 0.13 - i * 0.008, dark, 0, 0.74 - Math.abs(i - 1.5) * 0.012, 0.2 - i * 0.12, 6); s.scale.x = 0.014; s.rotation.x = -0.3; }
    hose(g, [[0, 0.5, -0.3], [0.06, 0.38, -0.65], [-0.08, 0.2, -1.0], [0.05, 0.08, -1.35]], [0.16, 0.11, 0.06, 0.012], hide, 14, 8);
    for (const [sx, front] of [[-1, true], [1, true], [1, false], [-1, false]]) {
      const leg = grp(g, sx * 0.2, 0.44, front ? 0.24 : -0.24);
      limb(leg, [0, 0.05, 0], [sx * 0.02, -0.2, 0.03], [0.1, 0.085, 0.06], hide, 8); limb(leg, [sx * 0.02, -0.2, 0.03], [0, -0.4, 0], [0.06, 0.05, 0.045], hide, 8);
      orb(leg, 0.06, dark, 0, -0.41, 0.04, 1.1, 0.55, 1.5);
      for (const cx of [-0.04, 0, 0.04]) { const k = spike(leg, 0.014, 0.06, horn, cx, -0.425, 0.11, 5); k.rotation.x = Math.PI / 2; }
      ud.legs.push(leg);
    }
    const skinW = M(shade(c, 0.75), { rough: 0.7, both: true });
    for (const sx of [-1, 1]) {
      const w = grp(g, sx * 0.16, 0.74, 0.06); wing(w, "membrane", skinW, 1.0, 0.95, sx, true);
      limb(w, [0, 0.012, 0.1], [sx * 0.46, 0.012, 0.2], [0.04, 0.03], dark, 6); limb(w, [sx * 0.46, 0.012, 0.2], [sx * 0.98, 0.012, 0.1], [0.03, 0.012], dark, 6);
      w.rotation.z = sx * 0.35; ud.wings.push(w);
    }
  },

  snake(g, def, ud, fx) {
    const c = nat(def.c), hide = hideM(c, 0.8, 1.3), sway = grp(g); ud.sway = sway;
    hose(sway, [[0.1, 0.03, -0.78], [-0.15, 0.05, -0.52], [0.15, 0.06, -0.26], [-0.1, 0.07, 0.0], [0.02, 0.12, 0.2], [0, 0.3, 0.3], [0, 0.35, 0.42]], [0.01, 0.045, 0.068, 0.075, 0.072, 0.062, 0.055], hide, 26, 9);
    orb(sway, 0.07, hide, 0, 0.355, 0.47, 0.95, 0.62, 1.35);
    eyes(sway, 0.045, 0.385, 0.5, 0.013, M(0xd8b020, { rough: 0.2, glow: 0x6a5000, glowI: 0.6 }));
    if (fx.hood) orb(sway, 0.15, hideM(shade(c, 0.75), 1, 1), 0, 0.3, 0.33, 1, 1.05, 0.22).rotation.x = 0.5;
    if (fx.wings) for (const sx of [-1, 1]) { const w = grp(sway, sx * 0.05, 0.16, 0.05); wing(w, "feather", M(shade(c, 1.2), { rough: 0.9, both: true }), 0.5, 0.7, sx, true); ud.wings.push(w); }
  },

  insect(g, def, ud, fx) {
    const c = nat(def.c), shell = shellM(c), dark = shellM(shade(c, 0.4));
    orb(g, 0.11, shell, 0, 0.25, 0.26, 1, 0.9, 1); orb(g, 0.1, dark, 0, 0.26, 0.07, 1, 0.95, 1.15); orb(g, 0.17, shell, 0, 0.28, -0.24, 0.95, 0.85, 1.35);
    eyes(g, 0.07, 0.28, 0.32, 0.035, M(0x2a0a08, { rough: 0.15 }));
    for (const sx of [-1, 1]) {
      limb(g, [sx * 0.04, 0.32, 0.32], [sx * 0.12, 0.44, 0.46], [0.008, 0.005], dark, 5);
      for (let i = 0; i < 3; i++) {
        const l = grp(g, sx * 0.07, 0.22, 0.14 - i * 0.11); l.rotation.y = sx * (0.45 - i * 0.45);
        limb(l, [0, 0, 0], [sx * 0.14, 0.07, 0], [0.02, 0.015], dark, 5); limb(l, [sx * 0.14, 0.07, 0], [sx * 0.25, -0.21, 0], [0.015, 0.008], dark, 5);
        ud.legs.push(l);
      }
    }
    if (fx.fly) for (const sx of [-1, 1]) { const w = grp(g, sx * 0.04, 0.37, 0.04); orb(w, 0.17, M(0xd6e2ea, { opacity: 0.4, rough: 0.2 }), sx * 0.17, 0, -0.05, 1, 0.04, 0.45); ud.wings.push(w); }
    if (/bee/.test(def.n)) for (const z of [-0.16, -0.3]) { const r = put(g, ring(), dark, 0, 0.28, z); r.scale.set(0.155, 0.14, 0.3); }
  },

  spider(g, def, ud, fx) {
    const n = def.n, c = nat(def.c), m = /spider/.test(n) ? furM(c, 0.8, 1.1) : shellM(c), dark = shellM(shade(c, 0.5)), long = /centipede/.test(n);
    if (long) hose(g, [[0, 0.13, 0.3], [0.08, 0.12, 0.05], [-0.08, 0.12, -0.25], [0.05, 0.1, -0.55], [0, 0.08, -0.75]], [0.07, 0.085, 0.08, 0.085, 0.07, 0.08, 0.06, 0.03], m, 22, 8);
    else { orb(g, 0.13, m, 0, 0.22, 0.12); orb(g, 0.22, m, 0, 0.3, -0.18, 1, 0.85, 1.15); }
    for (let i = 0; i < 3; i++) eyes(g, 0.025 + i * 0.022, (long ? 0.17 : 0.27) + (i % 2) * 0.025, long ? 0.35 : 0.235, 0.014, M(0x200808, { rough: 0.1, glow: 0x5a0a08, glowI: 0.8 }));
    const pairs = long ? 7 : 4;
    for (let i = 0; i < pairs; i++) for (const sx of [-1, 1]) {
      const leg = long ? grp(g, sx * 0.06, 0.12, 0.2 - i * 0.14) : grp(g, sx * 0.1, 0.24, 0.18 - i * 0.09), k = long ? 0.42 : 1;
      if (!long) leg.rotation.y = sx * (0.5 - i * 0.33);
      limb(leg, [0, 0, 0], [sx * 0.2 * k, 0.14 * k, 0], [0.022, 0.016], dark, 5); limb(leg, [sx * 0.2 * k, 0.14 * k, 0], [sx * 0.36 * k, long ? -0.12 : -0.24, 0], [0.016, 0.008], dark, 5);
      ud.legs.push(leg);
    }
    if (fx.tail) {                                           // a scorpion: claws in front, a sting over its back
      hose(g, [[0, 0.3, -0.36], [0, 0.5, -0.56], [0, 0.72, -0.4], [0, 0.72, -0.16], [0, 0.62, -0.06]], [0.07, 0.055, 0.045, 0.035, 0.004], m, 14, 7);
      for (const sx of [-1, 1]) { limb(g, [sx * 0.08, 0.2, 0.2], [sx * 0.22, 0.18, 0.4], [0.03, 0.025], dark, 6); orb(g, 0.06, m, sx * 0.24, 0.18, 0.46, 0.7, 0.5, 1.3); }
    }
  },

  blob(g, def) {
    const n = def.n, c = nat(def.c);
    if (/jellyfish|kraken/.test(n)) {
      turned(g, [[0.24, 0.32], [0.3, 0.38], [0.28, 0.5], [0.16, 0.6], [0, 0.62]], M(c, { opacity: 0.8, rough: 0.15, both: true }), 16);
      for (let i = 0; i < 7; i++) { const a = i * 0.9; hose(g, [[Math.sin(a) * 0.14, 0.36, Math.cos(a) * 0.14], [Math.sin(a + 0.4) * 0.2, 0.2, Math.cos(a + 0.4) * 0.2], [Math.sin(a) * 0.24, 0.04, Math.cos(a) * 0.24]], [0.035, 0.025, 0.006], M(shade(c, 0.8), { rough: 0.3 }), 8, 5); }
      return;
    }
    const dome = cached("slime", () => { const out = new THREE.LatheGeometry([[0.37, 0], [0.41, 0.04], [0.39, 0.13], [0.34, 0.26], [0.25, 0.37], [0.12, 0.43], [0, 0.44]].map(([r, y]) => V2(r, y)), 18), p = out.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), s = 1 + Math.sin(a * 2 + 1) * 0.08 + Math.sin(a * 5) * 0.04; p.setXYZ(i, x * s, y * (1 + Math.sin(a * 3) * 0.06), z * s); } out.computeVertexNormals(); return out; });
    put(g, dome, M(c, { opacity: 0.84, rough: 0.14 }));
    orb(g, 0.15, M(shade(c, 0.45), { rough: 0.4 }), 0.03, 0.17, -0.02, 1.2, 0.75, 1);
    for (let i = 0; i < 4; i++) orb(g, 0.03 + (i % 2) * 0.015, M(shade(c, 1.5), { opacity: 0.5, rough: 0.1 }), Math.sin(i * 1.9) * 0.2, 0.12 + i * 0.05, Math.cos(i * 1.9) * 0.18);
  },

  cube(g, def) {
    const c = nat(def.c), bone = boneM();
    rbox(g, 0.9, 0.9, 0.9, 0.09, M(c, { opacity: 0.5, rough: 0.1 }), 0, 0.45, 0);
    orb(g, 0.08, bone, 0.15, 0.3, 0.1, 0.9, 1, 1.05); limb(g, [-0.24, 0.5, -0.2], [0.02, 0.5, -0.02], [0.03, 0.018, 0.018, 0.03], bone, 6);
    orb(g, 0.05, goldM(), 0.2, 0.15, -0.2, 1, 0.2, 1);
  },

  eye(g, def, ud) {
    const c = nat(def.c), e = grp(g, 0, 0.55, 0), big = cached("eyeball", () => new THREE.SphereGeometry(1, 24, 16));
    if (/spore/.test(def.n)) {
      put(e, big, M(c, { rough: 0.8, bump: "grain", depth: 0.03 })).scale.setScalar(0.31);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, y = Math.cos(i * 1.3) * 0.2; orb(e, 0.04, M(shade(c, 0.7), { rough: 0.9 }), Math.sin(a) * 0.27, y, Math.cos(a) * 0.27, 1, 1, 1); }
      return;
    }
    put(e, big, M(0xffffff, { map: "sclera", rough: 0.22 })).scale.setScalar(0.3);
    const iris = put(e, cached("iris", () => new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, 0.66)), M(shade(c, 1.1), { map: "iris", rough: 0.18 })); iris.scale.setScalar(0.303); iris.rotation.x = Math.PI / 2;
    const flesh = M(0x7a4038, { rough: 0.5, bump: "grain", depth: 0.01 });
    orb(e, 0.26, flesh, 0, -0.03, -0.08, 1, 0.95, 0.9);
    for (let i = 0; i < 5; i++) {
      const a = 2.2 + i * 0.75, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.09 - 0.1, t = grp(e, x, -0.22, z);
      hose(t, [[0, 0, 0], [x * 0.3, -0.16, -0.03], [x * 0.2, -0.3 - (i % 3) * 0.05, 0.02]], [0.024, 0.016, 0.004], flesh, 8, 6); ud.legs.push(t);
    }
  },

  bat(g, def, ud) {
    const c = nat(def.c), fur = furM(c), skinW = M(shade(c, 0.6), { rough: 0.75, both: true });
    orb(g, 0.13, fur, 0, 0.4, 0, 0.9, 1, 1.15); orb(g, 0.085, fur, 0, 0.5, 0.1); orb(g, 0.02, DARK(), 0, 0.485, 0.18);
    eyes(g, 0.035, 0.52, 0.165, 0.011, /vampire/.test(def.n) ? glowM(0xff3a30, 1.3) : DARK());
    for (const sx of [-1, 1]) {
      const e = spike(g, 0.035, 0.11, fur, sx * 0.05, 0.56, 0.08, 6); e.scale.z = 0.012; e.rotation.z = -sx * 0.2;
      const w = grp(g, sx * 0.09, 0.42, 0); wing(w, "membrane", skinW, 0.56, 0.62, sx, true); limb(w, [0, 0.006, 0.07], [sx * 0.54, 0.006, 0.06], [0.014, 0.006], fur, 5); ud.wings.push(w);
    }
  },

  ghost(g, def, ud) {
    const c = nat(def.c), veil = M(c, { opacity: 0.78, rough: 1, both: true }), shroud = cached("shroud", () => { const out = new THREE.LatheGeometry([[0.33, 0], [0.27, 0.2], [0.2, 0.5], [0.165, 0.76], [0.13, 0.92], [0.09, 0.98]].map(([r, y]) => V2(r, y)), 18), p = out.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), h = 1 - y, s = 1 + Math.sin(a * 6) * 0.1 * h; p.setXYZ(i, x * s, y + Math.sin(a * 4 + 1) * 0.05 * h * h, z * s); } out.computeVertexNormals(); return out; });
    put(g, shroud, veil);
    orb(g, 0.13, veil, 0, 1.03, 0, 1, 1.1, 1.05); orb(g, 0.1, M(0x0c0a0c, { rough: 1 }), 0, 1.02, 0.045, 0.8, 1, 0.8);
    eyes(g, 0.04, 1.04, 0.118, 0.012, M(0xbfd6e2, { glow: 0x9ac4dc, glowI: 0.9 }));
    for (const sx of [-1, 1]) { const arm = grp(g, sx * 0.16, 0.8, 0.02); hose(arm, [[0, 0, 0], [sx * 0.06, -0.06, 0.16], [sx * 0.04, -0.02, 0.34]], [0.06, 0.05, 0.02], veil, 8, 7); ud.arms.push(arm); }
  },

  fungus(g, def, ud, fx) {
    const n = def.n, c = nat(def.c);
    if (/piercer/.test(n)) {                                // a stone fang that drops from the roof
      const m = /glass/.test(n) ? M(c, { opacity: 0.6, rough: 0.1 }) : /iron/.test(n) ? ironM(c) : M(c, { rough: 0.95, map: "rock", bump: "rock", depth: 0.02 });
      turned(g, [[0.24, 0], [0.2, 0.06], [0.14, 0.25], [0.08, 0.5], [0.03, 0.72], [0, 0.82]], m, 12); eyes(g, 0.06, 0.24, 0.13, 0.016);
      return;
    }
    if (/mold|lichen/.test(n)) {                            // a low crust; molds bristle
      const m = M(c, { rough: 1, bump: "grain", depth: 0.03 }), flat = /lichen/.test(n) ? 0.3 : 0.6;
      for (let i = 0; i < 8; i++) { const a = i * 2.4, r = i ? 0.1 + (i % 3) * 0.08 : 0; orb(g, 0.13 + (i % 2) * 0.05, m, Math.sin(a) * r, 0.03, Math.cos(a) * r, 1, flat, 1); if (fx.passive && i % 2) spike(g, 0.012, 0.11, M(shade(c, 0.6), { rough: 1 }), Math.sin(a) * r, 0.08, Math.cos(a) * r, 4); }
      return;
    }
    const cap = M(c, { rough: 0.6, coat: [1, 0.55] }), stem = M(0xcfc6ae, { rough: 0.9, bump: "streak", depth: 0.01 });
    for (let i = 0; i < 5; i++) {
      const a = i * 1.9, r = i ? 0.2 : 0, s = i ? 0.55 + (i % 3) * 0.15 : 1.15, x = Math.sin(a) * r, z = Math.cos(a) * r, h = 0.3 * s;
      limb(g, [x, 0, z], [x + Math.sin(a) * 0.03, h, z], [0.05 * s, 0.036 * s, 0.03 * s], stem, 7);
      const t = turned(g, [[0.05, 0], [0.17, -0.015], [0.19, 0], [0.15, 0.05], [0.07, 0.09], [0, 0.1]], cap, 12); t.position.set(x + Math.sin(a) * 0.03, h, z); t.scale.setScalar(s); t.rotation.z = Math.sin(a) * 0.15;
    }
    if (/violet/.test(n)) for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.4; hose(g, [[Math.sin(a) * 0.1, 0.1, Math.cos(a) * 0.1], [Math.sin(a) * 0.3, 0.26, Math.cos(a) * 0.3], [Math.sin(a) * 0.42, 0.14, Math.cos(a) * 0.42]], [0.03, 0.022, 0.006], M(shade(c, 0.7), { rough: 0.6 }), 8, 5); }
  },

  worm(g, def, ud) {
    const c = nat(def.c), hide = hideM(c, 0.85, 1.25), sway = grp(g); ud.sway = sway;
    const radii = []; for (let i = 0; i < 22; i++) { const t = i / 21; radii.push((0.02 + 0.26 * Math.sin(Math.min(1, t * 1.5) * Math.PI / 2)) * (1 + 0.09 * Math.sin(i * 2.4))); }
    hose(sway, [[0.2, 0.2, -1.3], [-0.2, 0.22, -0.9], [0.2, 0.25, -0.5], [-0.05, 0.28, -0.1], [0, 0.42, 0.25], [0, 0.52, 0.45]], radii, hide, 40, 10);
    const maw = grp(sway, 0, 0.52, 0.45); maw.quaternion.setFromUnitVectors(UP, new THREE.Vector3(0, 0.45, 0.9).normalize());
    turned(maw, [[0.27, -0.04], [0.29, 0.02], [0.22, 0.06], [0.13, 0.02]], hide, 14);
    orb(maw, 0.2, M(0x2a0a12, { rough: 0.4 }), 0, 0.0, 0, 1, 0.3, 1);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, t = spike(maw, 0.03, 0.11, boneM(), Math.sin(a) * 0.19, 0.03, Math.cos(a) * 0.19, 5); t.rotation.set(-Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5); }
  },
};

// ---------------------------------------------------------------- hero ----
// look: { race, gender, tunic } — race changes size, skin, hair and face; gender the hair and beard.
const RACE_LOOK = {
  human: { skin: 0xc69a76, hair: 0x3a2412, sx: 1, sy: 1 },
  elf: { skin: 0xdcc0a2, hair: 0xc9b876, sx: 0.9, sy: 1.08 },
  dwarf: { skin: 0xc08e6c, hair: 0x7c3416, sx: 1.12, sy: 0.8 },
  gnome: { skin: 0xcfa382, hair: 0xa8a8ac, sx: 0.85, sy: 0.7 },
  orc: { skin: 0x6f8a4c, hair: 0x15130f, sx: 1.08, sy: 1.02 },
};
export function makeHero(look = {}) {
  const rl = RACE_LOOK[look.race] || RACE_LOOK.human, fem = look.gender === "f", { root, body, ud } = newFigure();
  body.scale.set(rl.sx * (fem ? 0.95 : 1), rl.sy, rl.sx * (fem ? 0.95 : 1));
  const skin = skinM(rl.skin), tunicC = nat(look.tunic ?? 0x2d5a8a), tunic = clothM(tunicC), boot = leatherM(0x2a1b10);
  const head = person(body, ud, { skin, top: tunic, sleeve: tunic, cuff: leatherM(0x4a3018), legs: clothM(0x4c3f30), shin: boot, boot, kilt: clothM(tunicC, true) });
  face(head, skin, { noEars: look.race === "elf" || look.race === "orc" });
  hair(head, rl.hair, fem);
  if (!fem && (look.race === "dwarf" || look.race === "gnome")) beard(head, rl.hair);
  if (look.race === "elf" || look.race === "orc") pointedEars(head, skin, look.race === "elf" ? 1.0 : 1.35);
  if (look.race === "orc") tusks(head);
  if (look.race === "gnome") ud.gnomeHat = pointedHat(head, clothM(0x8a2a26));
  // a torch in the left hand: a stick, a wrapped head, a flame of two glows
  const torch = grp(ud.arms[0], -0.008, -0.4, 0.05); torch.rotation.x = 0.5;
  limb(torch, [0, -0.08, 0], [0, 0.3, 0], [0.014, 0.016, 0.017], woodM(0x4a3018), 6);
  limb(torch, [0, 0.28, 0], [0, 0.37, 0], [0.022, 0.032, 0.034, 0.026], M(0x17110c, { rough: 1, bump: "grain", depth: 0.01 }), 7);
  const flame = grp(torch, 0, 0.4, 0); flare(flame, 0xffffff, 0.17, 0.3, 0.09, 0.85); flare(flame, 0xffffff, 0.085, 0.17, 0.05, 1);
  ud.flame = flame; ud.arms[0].rotation.x = -0.6; ud.head = head;
  return root;
}
// What the hero wears, for models.js to hang on: each returns the meshes it added.
export const wear = {
  helm(hero, tint) { return helmet(hero.userData.head, M(tint, { rough: 0.45, metal: 0.55 })); },
  cloak(hero, tint) { return [cloak(hero.userData.body, clothM(nat(tint), true))]; },
  body(hero, tint, plate) {
    const m = M(tint, { rough: plate ? 0.4 : 0.6, metal: plate ? 0.6 : 0.15, bump: plate ? undefined : "grain", depth: 0.008 }), ud = hero.userData;
    const shell = turned(ud.body, [[0.128, 0.5], [0.124, 0.56], [0.123, 0.62], [0.14, 0.7], [0.164, 0.77], [0.157, 0.825], [0.105, 0.866], [0.058, 0.879]], m, 14); shell.scale.set(1.04, 1, 0.75);
    const out = [shell];
    if (plate) for (const sx of [-1, 1]) out.push(orb(ud.body, 0.072, m, sx * 0.19, 0.815, 0, 1, 0.8, 1));
    return out;
  },
};
