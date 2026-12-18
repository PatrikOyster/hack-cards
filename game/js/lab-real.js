// Art lab, proposal C: figures. Bodies with a person's or an animal's proportions, turned
// and tapered instead of stacked from blocks, smooth shaded, in worn, natural colours.
import * as THREE from "three";
import { textures, surf } from "./surfaces.js";
import { vnoise } from "./lab-kit.js";

const UP = new THREE.Vector3(0, 1, 0);
const V2 = (r, y) => new THREE.Vector2(Math.max(r, 0.0001), y);
// A limb from a to b, as thick along the way as `radii` says, rounded at both ends.
function limb(parent, a, b, radii, material, seg = 12) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B), n = radii.length, r0 = radii[0], r1 = radii[n - 1];
  const pts = [V2(0, -r0 * 0.7), V2(r0 * 0.72, -r0 * 0.42)];
  radii.forEach((r, i) => pts.push(V2(r, (i / (n - 1)) * len)));
  pts.push(V2(r1 * 0.72, len + r1 * 0.42), V2(0, len + r1 * 0.7));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, seg), material);
  m.position.copy(A); m.quaternion.setFromUnitVectors(UP, B.sub(A).normalize()); parent.add(m);
  return m;
}
function orb(parent, r, material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
}
const turned = (parent, pts, material, seg = 20) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), seg), material); parent.add(m); return m; };
// Colour a shape vertex by vertex: fn(position, normal) gives a shade to multiply by.
function tone(mesh, fn) {
  const g = mesh.geometry, p = g.attributes.position, nrm = g.attributes.normal, col = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), q = mesh.quaternion;
  for (let i = 0; i < p.count; i++) { const k = fn(a.fromBufferAttribute(p, i).applyQuaternion(q).add(mesh.position), b.fromBufferAttribute(nrm, i).applyQuaternion(q)); col[i * 3] = k[0]; col[i * 3 + 1] = k[1]; col[i * 3 + 2] = k[2]; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return mesh;
}
const shadows = (root) => { root.traverse((o) => { if (o.isMesh && !o.userData.noShadow) o.castShadow = o.receiveShadow = true; }); return root; };
function setRepeats() { const t = textures(); t.weave.repeat.set(7, 7); t.grain.repeat.set(3, 3); t.streak.repeat.set(3, 1); }

const cloth = (c) => surf(c, { rough: 0.95, bump: "weave", depth: 0.004 });
const leather = (c) => surf(c, { rough: 0.6, bump: "grain", depth: 0.006 });
const hairy = (c, o = {}) => surf(c, { rough: 0.9, bump: "streak", depth: 0.012, ...o });
const steel = () => surf(0xb8bcc2, { rough: 0.28, metal: 1, shine: 1.6, flat: true });
const brass = () => surf(0x9a7a3a, { rough: 0.4, metal: 1, shine: 1.2 });

// A burning torch: a stick, a wrapped head, and a flame of two glows that the caller can flicker.
export function torch(flames) {
  const g = new THREE.Group(), t = textures();
  limb(g, [0, -0.08, 0], [0, 0.29, 0], [0.011, 0.012, 0.013], hairy(0x4a3018), 8);
  limb(g, [0, 0.27, 0], [0, 0.35, 0], [0.017, 0.025, 0.027, 0.02], surf(0x17110c, { rough: 1, bump: "grain", depth: 0.01 }), 8);
  for (const [w, h, y, op] of [[0.2, 0.34, 0.47, 0.9], [0.1, 0.19, 0.44, 1]]) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t.flame, blending: THREE.AdditiveBlending, depthWrite: false, opacity: op, toneMapped: false }));
    s.scale.set(w, h, 1); s.position.y = y; s.userData.s = [w, h]; g.add(s); flames.push(s);
  }
  return g;
}
export function flickerSprites(flames, t) {
  flames.forEach((s, i) => { const k = 0.85 + 0.3 * vnoise(t * 9 + i * 13, i), w = 0.9 + 0.2 * vnoise(t * 7 + i * 5, i + 9); s.scale.set(s.userData.s[0] * w, s.userData.s[1] * k, 1); s.material.rotation = (vnoise(t * 5, i + 20) - 0.5) * 0.25; });
}
// An arming sword, built along +Y from the grip.
function sword(len = 0.5) {
  const g = new THREE.Group(), st = steel();
  limb(g, [0, -0.045, 0], [0, 0.045, 0], [0.0095, 0.0115, 0.0095], leather(0x2a1a10), 8);
  orb(g, 0.016, brass(), 0, -0.062, 0, 1, 0.85, 0.6);
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.125, 6), brass()); guard.rotation.z = Math.PI / 2; guard.position.y = 0.054; g.add(guard);
  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0185, len - 0.08, 4, 1), st); blade.scale.z = 0.24; blade.position.y = 0.06 + (len - 0.08) / 2; g.add(blade);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0004, 0.0125, 0.08, 4, 1), st); tip.scale.z = 0.24; tip.position.y = 0.06 + len - 0.04; g.add(tip);
  return g;
}
// A cloak hanging from the shoulders down the back, gathered at the neck, with folds.
function cloakGeometry(spread) {
  const g = new THREE.PlaneGeometry(1, 1, 28, 12), p = g.attributes.position, prof = [[0.2, 0.24], [0.42, 0.215], [0.62, 0.19], [0.8, 0.165], [0.845, 0.12], [0.875, 0.06]];
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, y = 0.2 + v * 0.675;
    let r = prof[prof.length - 1][1]; for (let k = 0; k + 1 < prof.length; k++) if (y >= prof[k][0] && y <= prof[k + 1][0]) r = prof[k][1] + (prof[k + 1][1] - prof[k][1]) * (y - prof[k][0]) / (prof[k + 1][0] - prof[k][0]);
    const th = (u - 0.5) * 2 * spread * (0.75 + 0.25 * (1 - v)), hang = 1 - v, fold = (Math.sin(th * 6.5 + 0.8) * 0.014 + Math.sin(th * 11 + y * 4) * 0.006) * hang;
    p.setXYZ(i, Math.sin(th) * (r + fold), y, -Math.cos(th) * (r + fold) * 0.74 - 0.012);
  }
  g.computeVertexNormals();
  return g;
}

// A person. Options scale the build (short legs and a big head make a gnome) and pick the gear.
export function human(o = {}) {
  setRepeats();
  const c = { skin: 0xc49672, hair: 0x1c120a, tunic: 0x33506f, pants: 0x4c3f30, boot: 0x2a1b10, belt: 0x4a2e16, cloak: 0x363b2a, bracer: 0x4a3018, ...o.colors };
  const legF = o.leg ?? 1, headF = o.head ?? 1, wide = o.wide ?? 1;
  const root = new THREE.Group(), body = new THREE.Group(), upper = new THREE.Group(); root.add(body); body.add(upper); upper.position.y = -(1 - legF) * 0.55;
  const ud = { body, legs: [], arms: [], wings: [], flames: [], base: 0 };
  // legs: thigh, a boot to the knee with its top turned down, a foot
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(sx * 0.066 * wide, 0.55 * legF, 0); leg.scale.y = legF;
    limb(leg, [0, 0, 0], [sx * 0.004, -0.245, 0.014], [0.058, 0.064, 0.058, 0.05, 0.044], cloth(c.pants));
    limb(leg, [sx * 0.004, -0.245, 0.014], [0, -0.5, -0.006], [0.046, 0.052, 0.05, 0.042, 0.034, 0.032], leather(c.boot));
    turned(leg, [[0.05, 0], [0.058, 0.012], [0.057, 0.04], [0.05, 0.046]], leather(c.bracer), 14).position.set(sx * 0.004, -0.285, 0.012);
    orb(leg, 0.04, leather(c.boot), 0, -0.52, 0.04, 0.92, 0.62, 1.85);
    body.add(leg); ud.legs.push(leg);
  }
  // trunk: hips, waist, chest and shoulders in one turned shape, flatter front to back
  const trunk = turned(upper, [[0, 0.47], [0.085, 0.48], [0.108, 0.54], [0.104, 0.58], [0.09, 0.635], [0.098, 0.69], [0.116, 0.75], [0.122, 0.79], [0.114, 0.83], [0.07, 0.858], [0.04, 0.87], [0, 0.875]], cloth(c.tunic)); trunk.scale.set(wide, 1, 0.64);
  const skirt = turned(upper, [[0.138, 0.425], [0.126, 0.48], [0.112, 0.54], [0.093, 0.63]], surf(c.tunic, { rough: 0.95, bump: "weave", depth: 0.004, both: true }), 28); skirt.scale.set(wide, 1, 0.86);
  { const p = skirt.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + Math.sin(Math.atan2(z, x) * 9) * 0.05 * (0.63 - y) / 0.2; p.setXYZ(i, x * k, y, z * k); } skirt.geometry.computeVertexNormals(); }
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.013, 8, 24), leather(c.belt)); belt.rotation.x = Math.PI / 2; belt.scale.set(wide, 0.66, 1.7); belt.position.y = 0.632; upper.add(belt);
  const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 5, 10), brass()); buckle.position.set(0, 0.632, 0.066); upper.add(buckle);
  orb(upper, 0.024, leather(c.belt), 0.07 * wide, 0.6, 0.052, 1, 1.2, 0.6);
  // arms: shoulder, sleeve, a leather bracer, a fist
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(sx * 0.14 * wide, 0.812, 0);
    orb(arm, 0.046, cloth(c.tunic), -sx * 0.006, -0.002, 0, 1, 0.9, 0.95);
    limb(arm, [0, 0, 0], [sx * 0.012, -0.2, -0.012], [0.043, 0.044, 0.039, 0.035], cloth(c.tunic));
    limb(arm, [sx * 0.012, -0.2, -0.012], [sx * 0.01, -0.385, 0.03], [0.036, 0.039, 0.034, 0.028, 0.025], leather(c.bracer));
    orb(arm, 0.026, surf(c.skin, { rough: 0.7 }), sx * 0.01, -0.418, 0.036, 0.78, 1.12, 0.95);
    upper.add(arm); ud.arms.push(arm);
  }
  // head: neck, skull, jaw, and just enough of a face to read at a distance
  {
    const head = new THREE.Group(), skin = surf(c.skin, { rough: 0.7, bump: "grain", depth: 0.002 }); head.position.set(0, 0.868, 0); head.scale.setScalar(headF); upper.add(head);
    limb(head, [0, -0.012, -0.004], [0, 0.045, 0.006], [0.036, 0.034, 0.034], skin);
    orb(head, 0.07, skin, 0, 0.107, -0.004, 0.93, 1.06, 1.06);
    orb(head, 0.05, skin, 0, 0.068, 0.016, 0.92, 1, 1);
    orb(head, 0.013, skin, 0, 0.09, 0.07, 0.85, 1.5, 1.1);
    for (const sx of [-1, 1]) {
      orb(head, 0.0075, surf(0x16110d, { rough: 0.3 }), sx * 0.026, 0.107, 0.0625);
      orb(head, 0.016, skin, sx * 0.066, 0.098, -0.004, 0.45, 1, 0.75);
      limb(head, [sx * 0.012, 0.12, 0.066], [sx * 0.042, 0.119, 0.058], [0.004, 0.0045, 0.003], hairy(c.hair), 6);
    }
    if (o.beard) { orb(head, 0.05, hairy(o.beard), 0, 0.04, 0.036, 1.02, 1.55, 0.75); orb(head, 0.03, hairy(o.beard), 0, 0.072, 0.06, 1.3, 0.5, 0.6); }
    if (o.cap) {
      const cap = turned(head, [[0.082, -0.012], [0.08, 0.012], [0.068, 0.04], [0.05, 0.09], [0.03, 0.145], [0.012, 0.19], [0, 0.205]], cloth(o.cap), 18); cap.position.set(0, 0.125, -0.006); cap.rotation.x = -0.12;
      const p = cap.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = Math.max(0, p.getY(i)); p.setZ(i, p.getZ(i) - y * y * 1.6); p.setX(i, p.getX(i) + y * y * 0.7); } cap.geometry.computeVertexNormals();
    } else {
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.0745, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.56), hairy(c.hair)); hair.position.set(0, 0.107, -0.006); hair.scale.set(0.95, 1.08, 1.08); hair.rotation.x = -0.42; head.add(hair);
      orb(head, 0.06, hairy(c.hair), 0, 0.088, -0.028, 1.02, 1.08, 0.9);
    }
    ud.head = head;
  }
  if (o.cloak !== false) {
    const wool = surf(c.cloak, { rough: 1, bump: "weave", depth: 0.005, both: true });
    upper.add(new THREE.Mesh(cloakGeometry(1.45), wool));
    const roll = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.03, 8, 20), wool); roll.rotation.x = Math.PI / 2 - 0.2; roll.scale.set(1.3, 1.0, 0.8); roll.position.set(0, 0.86, -0.012); upper.add(roll);
    orb(upper, 0.062, wool, 0, 0.795, -0.105, 1.15, 1.25, 0.55);
    orb(upper, 0.012, brass(), 0.03, 0.845, 0.07, 1, 1, 0.5);
  }
  if (o.strap !== false) {
    const tilt = new THREE.Group(); tilt.position.set(0, 0.725, 0); tilt.rotation.z = 0.62; upper.add(tilt);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.119, 0.007, 5, 28), leather(c.belt)); strap.rotation.x = Math.PI / 2; strap.scale.set(wide, 0.66, 2.2); tilt.add(strap);
  }
  if (o.sword) {
    limb(upper, [-0.1 * wide, 0.61, 0.012], [-0.175, 0.3, -0.2], [0.017, 0.016, 0.012, 0.008], leather(0x21150c), 8);
    const s = sword(); s.position.set(0.01, -0.418, 0.04); s.rotation.x = 1.78; ud.arms[1].add(s);
  }
  if (o.torch) {
    const t = torch(ud.flames); t.position.set(-0.01, -0.415, 0.04); t.rotation.x = 1.15; t.traverse((m) => { m.userData.noShadow = true; });
    ud.arms[0].add(t); ud.arms[0].rotation.set(-0.9, 0, -0.6); ud.arms[0].userData.fixed = true; ud.torch = t;
  }
  ud.tick = (t) => flickerSprites(ud.flames, t);
  root.scale.setScalar(o.scale ?? 1); root.userData = ud;
  return shadows(root);
}
export const heroReal = () => human({ sword: true, torch: true });
export const gnomeReal = () => human({ scale: 0.6, leg: 0.72, head: 1.4, wide: 1.12, cloak: false, strap: false, cap: 0x3a4466, beard: 0xa8a294,
  colors: { tunic: 0x4a4638, pants: 0x3a3226, boot: 0x241810, skin: 0xb88a6c, bracer: 0x3a2814 } });

// A jackal: deep chest, tucked belly, long thin legs with a hock, a pointed muzzle, a brush of a tail.
export function jackalReal() {
  setRepeats();
  const root = new THREE.Group(), frame = new THREE.Group(), body = new THREE.Group(); root.add(frame); frame.add(body); body.position.y = -0.065;
  const ud = { body: frame, legs: [], arms: [], wings: [], base: 0 };
  const fur = hairy(0xffffff, { vc: true }), sand = [0.17, 0.125, 0.08], dark = [0.03, 0.026, 0.022], pale = [0.28, 0.23, 0.17];      // linear light, not screen values
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * Math.max(0, Math.min(1, t)));
  const coat = (m) => tone(m, (p, n) => n.y > 0.25 ? mix(sand, dark, (n.y - 0.25) * 1.5) : mix(sand, pale, -n.y * 1.3));
  const trunk = coat(limb(body, [0, 0.36, -0.21], [0, 0.375, 0.2], [0.05, 0.078, 0.08, 0.086, 0.098, 0.1, 0.085, 0.06], fur, 16)); trunk.scale.set(0.82, 1, 1.1);
  coat(limb(body, [0, 0.4, 0.17], [0, 0.5, 0.3], [0.07, 0.058, 0.048], fur));
  tone(limb(body, [0, 0.38, -0.2], [0, 0.2, -0.37], [0.02, 0.034, 0.038, 0.03, 0.012], fur), (p) => mix(sand, dark, (0.32 - p.y) * 6));
  const head = new THREE.Group(); head.position.set(0, 0.525, 0.315); head.rotation.x = 0.12; body.add(head);
  coat(orb(head, 0.054, fur, 0, 0, 0, 0.95, 0.9, 1.1));
  tone(limb(head, [0, -0.012, 0.03], [0, -0.03, 0.15], [0.036, 0.03, 0.022, 0.017], fur), (p, n) => n.y > 0 ? sand : pale);
  orb(head, 0.011, surf(0x0c0a09, { rough: 0.35 }), 0, -0.026, 0.165);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.085, 10), fur); ear.position.set(sx * 0.034, 0.07, -0.012); ear.scale.z = 0.45; ear.rotation.z = -sx * 0.22; tone(ear, () => mix(sand, dark, 0.35)); head.add(ear);
    orb(head, 0.0075, surf(0x1a0f06, { rough: 0.25 }), sx * 0.03, 0.014, 0.042);
  }
  // front legs, then hind legs with the knee forward and the hock back
  for (const [sx, front] of [[-1, true], [1, true], [1, false], [-1, false]]) {
    const leg = new THREE.Group(), pawM = fur;
    if (front) {
      leg.position.set(sx * 0.05, 0.28, 0.15);
      tone(limb(leg, [0, 0.03, 0], [0, -0.15, 0.012], [0.042, 0.036, 0.026], fur, 8), () => sand);
      tone(limb(leg, [0, -0.15, 0.012], [0, -0.315, 0], [0.026, 0.02, 0.017], fur, 8), () => sand);
    } else {
      leg.position.set(sx * 0.05, 0.295, -0.16);
      tone(limb(leg, [0, 0.03, 0], [0, -0.13, 0.05], [0.058, 0.05, 0.03], fur, 8), () => sand);
      tone(limb(leg, [0, -0.13, 0.05], [0, -0.235, -0.03], [0.027, 0.022, 0.018], fur, 8), () => sand);
      tone(limb(leg, [0, -0.235, -0.03], [0, -0.335, -0.005], [0.018, 0.016, 0.016], fur, 8), () => sand);
    }
    tone(orb(leg, 0.022, pawM, 0, front ? -0.325 : -0.342, front ? 0.012 : 0.008, 1, 0.75, 1.45), () => mix(sand, dark, 0.3));
    leg.scale.y = 0.82; frame.add(leg); ud.legs.push(leg);
  }
  root.scale.setScalar(0.8); root.userData = ud;
  return shadows(root);
}

// A floating eye: a wet eyeball with a veined white and a fibrous iris, trailing a few tendrils.
export function eyeReal() {
  setRepeats();
  const t = textures(), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 32, 20), new THREE.MeshStandardMaterial({ map: t.sclera, roughness: 0.22, envMap: surf(0, { shine: 1 }).envMap, envMapIntensity: 1.2 })); body.add(ball);
  const iris = new THREE.Mesh(new THREE.SphereGeometry(0.1715, 32, 10, 0, Math.PI * 2, 0, 0.66), new THREE.MeshStandardMaterial({ map: t.iris, roughness: 0.18, envMap: ball.material.envMap, envMapIntensity: 1.5 })); iris.rotation.x = Math.PI / 2; body.add(iris);
  const flesh = surf(0x7a4038, { rough: 0.5, bump: "grain", depth: 0.01 });
  orb(body, 0.15, flesh, 0, -0.02, -0.045, 1, 0.95, 0.9);
  for (let i = 0; i < 6; i++) {
    const a = 2.2 + i * 0.75, x = Math.cos(a) * 0.07, z = Math.sin(a) * 0.05 - 0.06, len = 0.16 + (i % 3) * 0.05;
    limb(body, [x, -0.13, z], [x * 1.3, -0.13 - len, z - 0.03], [0.014, 0.011, 0.007, 0.003], flesh, 7);
  }
  root.userData = { body, legs: [], arms: [], wings: [], still: true, fly: true };
  return shadows(root);
}
