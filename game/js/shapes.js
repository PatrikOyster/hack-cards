// The modelling kit the figures and the items are built with: turned, tapered and rounded shapes
// (their geometry cached, so a thousand limbs share a few buffers) and smooth, worn materials.
import * as THREE from "three";
import { textures } from "./surfaces.js";
import { stoneGeometry } from "./terrain.js";

export const UP = new THREE.Vector3(0, 1, 0);
const C = new THREE.Color(), WHITE = new THREE.Color(0xffffff), HSL = {};
const geos = new Map(), mats = new Map();
export const cached = (key, make) => { let g = geos.get(key); if (!g) geos.set(key, g = make()); return g; };
export const V2 = (r, y) => new THREE.Vector2(Math.max(r, 0.0001), y);
export const ring = () => cached("ring", () => new THREE.TorusGeometry(1, 0.1, 5, 18));
export function put(parent, geometry, material, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m); return m; }
export function grp(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

// ---------------------------------------------------------------- shapes ----
// A limb from a to b, as thick along the way as `radii` says, rounded at both ends.
export function limb(parent, a, b, radii, material, seg = 9) {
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
export function orb(parent, r, material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = put(parent, cached("orb", () => new THREE.SphereGeometry(1, 14, 10)), material, x, y, z); m.scale.set(r * sx, r * sy, r * sz); return m;
}
export const turned = (parent, pts, material, seg = 14) => put(parent, cached(`t${pts}|${seg}`, () => new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), seg)), material);
// A spike standing on its base, point up.
export function spike(parent, r, h, material, x = 0, y = 0, z = 0, seg = 8) {
  const m = put(parent, cached(`k${seg}`, () => new THREE.ConeGeometry(1, 1, seg).translate(0, 0.5, 0)), material, x, y, z); m.scale.set(r, h, r); return m;
}
// A bent, tapering tube through the points: tails, necks, snakes, tendrils.
export function hose(parent, pts, radii, material, seg = 14, radial = 8) {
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
export function rbox(parent, w, h, d, rad, material, x = 0, y = 0, z = 0) {
  const g = cached(`b${w},${h},${d},${rad}`, () => {
    const out = new THREE.SphereGeometry(1, 12, 8), p = out.attributes.position, nn = out.attributes.normal, sg = (v) => (Math.abs(v) < 0.02 ? 0 : Math.sign(v));
    for (let i = 0; i < p.count; i++) { const nx = nn.getX(i), ny = nn.getY(i), nz = nn.getZ(i); p.setXYZ(i, sg(nx) * (w / 2 - rad) + nx * rad, sg(ny) * (h / 2 - rad) + ny * rad, sg(nz) * (d / 2 - rad) + nz * rad); }
    return out;
  });
  return put(parent, g, material, x, y, z);
}
// A wing, flat in XY with its root at the origin and its tip at +x: skin stretched on fingers, or feathers.
export function wing(parent, kind, material, span, chord, sx, flat) {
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
export function cloak(parent, material) {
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
export function blend(a, b, t = 0.5) { return C.set(a).lerp(C2.set(b), t).getHex(); }
export function shade(hex, f) { C.set(hex); if (f < 1) C.multiplyScalar(f); else C.lerp(WHITE, f - 1); return C.getHex(); }
// The game's bright identifying colours, taken down towards what hide, cloth and scale really look like.
export function nat(hex) { C.set(hex).getHSL(HSL); return C.setHSL(HSL.h, HSL.s * 0.72, Math.min(0.78, HSL.l * 0.95)).getHex(); }
let repeats = false;
// o: rough, metal, glow, glowI, opacity, both, flat (facets), bump, depth, map, coat: [top, underside] (shades by which way a surface faces)
export function M(color, o = {}) {
  const key = color + JSON.stringify(o); let m = mats.get(key); if (m) return m;
  const t = textures();
  if (!repeats) { repeats = true; t.weave.repeat.set(7, 7); t.grain.repeat.set(3, 3); t.streak.repeat.set(3, 1); }
  m = new THREE.MeshStandardMaterial({
    color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, flatShading: !!o.flat, side: o.both ? THREE.DoubleSide : THREE.FrontSide,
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
export const skinM = (c) => M(c, { rough: 0.72, bump: "grain", depth: 0.002 });
export const clothM = (c, both) => M(c, both ? { rough: 0.95, bump: "weave", depth: 0.004, both: true } : { rough: 0.95, bump: "weave", depth: 0.004 });
export const leatherM = (c) => M(c, { rough: 0.6, bump: "grain", depth: 0.006 });
export const furM = (c, top = 0.68, low = 1.28) => M(c, { rough: 0.92, bump: "streak", depth: 0.012, coat: [top, low] });
export const hideM = (c, top = 0.75, low = 1.35) => M(c, { rough: 0.55, bump: "grain", depth: 0.012, coat: [top, low] });
export const shellM = (c) => M(c, { rough: 0.32, coat: [1.15, 0.65] });
export const boneM = () => M(0xd9d1bd, { rough: 0.6, bump: "grain", depth: 0.004 });
export const ironM = (c = 0x9da2a8) => M(c, { rough: 0.38, metal: 0.65 });
export const goldM = () => M(0xd2a63c, { rough: 0.35, metal: 0.7 });
export const woodM = (c = 0x5a3c22) => M(c, { rough: 0.85, bump: "streak", depth: 0.01 });
export const glowM = (c, i = 1.4) => M(c, { glow: c, glowI: i, rough: 0.5 });
export const DARK = () => M(0x14100d, { rough: 0.3 });
// What a statue is cut from.
export const statueStone = () => M(0x9a9ca4, { rough: 0.92, bump: "rock", depth: 0.012 });
export function eyes(parent, x, y, z, r = 0.016, material = DARK()) { for (const sx of [-1, 1]) orb(parent, r, material, sx * x, y, z); }
// A glow that always faces whoever looks: flames and lights.
export function flare(parent, color, w, h, y, opacity = 0.9) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures().flame, color, blending: THREE.AdditiveBlending, depthWrite: false, opacity, toneMapped: false }));
  s.scale.set(w, h, 1); s.position.y = y; parent.add(s); return s;
}

// One of three rough stones, about a unit across.
export const stone = (i) => cached("stone" + (i % 3), () => stoneGeometry((i % 3) + 1));
// A smooth ring of radius R and thickness t, lying in the XY plane.
export function hoop(parent, R, t, material, x = 0, y = 0, z = 0, seg = 24) { return put(parent, cached(`hoop${R},${t},${seg}`, () => new THREE.TorusGeometry(R, t, 8, seg)), material, x, y, z); }
