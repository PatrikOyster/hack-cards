// Procedural low-poly models for monsters, the hero and items.
// Everything stands on y = 0 and faces +Z, like the jam's asset library.
import * as THREE from "three";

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
const geoCache = new Map();
function geo(key, make) { let g = geoCache.get(key); if (!g) { g = make(); geoCache.set(key, g); } return g; }

function mesh(g, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; }
const box = (w, h, d, m, x, y, z) => mesh(geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), m, x, y, z);
const ball = (r, m, x, y, z, det = 0) => mesh(geo(`s${r},${det}`, () => new THREE.IcosahedronGeometry(r, det)), m, x, y, z);
const cyl = (rt, rb, h, m, x, y, z, seg = 7) => mesh(geo(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), m, x, y, z);
const cone = (r, h, m, x, y, z, seg = 5) => mesh(geo(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg)), m, x, y, z);
const torus = (r, t, m, x, y, z, seg = 10) => mesh(geo(`t${r},${t},${seg}`, () => new THREE.TorusGeometry(r, t, 5, seg)), m, x, y, z);

export function shade(hex, f) {
  const c = new THREE.Color(hex);
  if (f < 1) c.multiplyScalar(f); else c.lerp(new THREE.Color(0xffffff), f - 1);
  return c.getHex();
}

// ------------------------------------------------------------- monsters ----
export function makeMonster(def) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const ud = { body, wings: [], legs: [], arms: [], fly: !!def.fx?.fly, base: 0 };
  const build = BUILDERS[def.b] || BUILDERS.blob;
  build(body, def, ud, def.fx || {});
  body.scale.setScalar(def.s);
  if (ud.fly) ud.base = 0.35;
  root.userData = ud;
  return root;
}

const eyeMat = (c = 0x111111) => mat(c, c === 0x111111 ? {} : { glow: c, glowI: 1.6 });

const BUILDERS = {
  humanoid(g, def, ud, fx) {
    const pale = fx.cape ? 0xe8e0e8 : 0xe0b088;
    const dressed = fx.beard || fx.hat || fx.cape || (fx.crown && !fx.skull);
    const skin = fx.skull ? 0xe0dcc8 : fx.wrapped ? def.c : dressed ? pale : def.c;
    const cloth = fx.wrapped ? shade(def.c, 0.85) : dressed ? def.c : shade(def.c, 0.55);
    const mSkin = mat(skin), mCloth = mat(cloth), mDark = mat(shade(cloth, 0.6));
    const golem = fx.golem;
    const bulk = golem ? 1.35 : 1;

    if (fx.robe) {
      const robe = cone(0.3, 0.85, mat(fx.robe), 0, 0.42, 0, 7);
      g.add(robe);
    } else {
      for (const sx of [-1, 1]) {
        const leg = new THREE.Group();
        leg.position.set(sx * 0.09 * bulk, 0.42, 0);
        leg.add(box(0.13 * bulk, 0.42, 0.14 * bulk, mDark, 0, -0.21, 0));
        leg.add(box(0.14 * bulk, 0.06, 0.2 * bulk, mat(0x3a2a1a), 0, -0.39, 0.03));
        g.add(leg); ud.legs.push(leg);
      }
    }
    g.add(box(0.36 * bulk, 0.38, 0.22 * bulk, fx.robe ? mat(fx.robe) : mCloth, 0, 0.6, 0));
    if (fx.wrapped) for (let i = 0; i < 4; i++) g.add(box(0.38, 0.03, 0.24, mat(shade(def.c, 1.15)), 0, 0.45 + i * 0.1, 0));
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(sx * 0.24 * bulk, 0.77, 0);
      arm.add(box(0.11 * bulk, 0.36, 0.11 * bulk, fx.robe ? mat(fx.robe) : mCloth, 0, -0.17, 0));
      arm.add(box(0.1 * bulk, 0.09, 0.1 * bulk, mSkin, 0, -0.38, 0));
      if (fx.zombie || fx.wrapped) arm.rotation.x = -1.3;
      g.add(arm); ud.arms.push(arm);
    }
    const head = new THREE.Group();
    head.position.set(0, 0.92, 0);
    g.add(head);
    head.add(box(0.24, 0.24, 0.24, mSkin, 0, 0.0, 0));
    const glow = fx.skull || fx.zombie || fx.golem ? 0xff3020 : fx.horns ? 0xffa020 : 0x111111;
    head.add(box(0.05, 0.04, 0.02, eyeMat(glow), -0.06, 0.02, 0.125));
    head.add(box(0.05, 0.04, 0.02, eyeMat(glow), 0.06, 0.02, 0.125));
    if (fx.ears) for (const sx of [-1, 1]) { const e = cone(0.05, 0.18, mSkin, sx * 0.16, 0.04, 0); e.rotation.z = -sx * 1.2; head.add(e); }
    if (fx.tusks) for (const sx of [-1, 1]) head.add(cone(0.025, 0.08, mat(0xf0e8d0), sx * 0.06, -0.08, 0.13));
    if (fx.horns) for (const sx of [-1, 1]) { const h = cone(0.04, 0.18, mat(0xe8dcc0), sx * 0.09, 0.18, 0); h.rotation.z = -sx * 0.4; head.add(h); }
    if (fx.beard) head.add(box(0.22, 0.2, 0.08, mat(fx.beard), 0, -0.14, 0.1));
    if (fx.hat) head.add(cone(0.16, 0.34, mat(fx.hat), 0, 0.28, 0, 6));
    if (fx.helm) head.add(ball(0.15, mat(0x9aa0a8, { metal: 0.6, rough: 0.4 }), 0, 0.08, 0));
    if (fx.crown) {
      const gold = mat(0xf0c040, { metal: 0.8, rough: 0.3, glow: 0x403000 });
      head.add(cyl(0.15, 0.15, 0.06, gold, 0, 0.15, 0, 8));
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; head.add(cone(0.03, 0.09, gold, Math.sin(a) * 0.13, 0.22, Math.cos(a) * 0.13, 4)); }
    }
    if (fx.robe && !fx.crown) head.add(cone(0.19, 0.3, mat(fx.robe), 0, 0.12, -0.02, 6));
    if (fx.zombie) head.rotation.z = 0.25;
    if (fx.cape) { const c = box(0.42, 0.7, 0.03, mat(fx.cape), 0, 0.45, -0.13); c.rotation.x = 0.12; g.add(c); }
    if (fx.wings) for (const sx of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(sx * 0.1, 0.72, -0.12);
      w.add(box(0.36, 0.22, 0.02, mat(shade(def.c, 0.7)), sx * 0.18, 0.04, 0));
      w.rotation.y = sx * 0.5; g.add(w); ud.wings.push(w);
    }
    if (fx.tail) { const t = cyl(0.02, 0.04, 0.4, mSkin, 0, 0.35, -0.2); t.rotation.x = -0.9; g.add(t); }
    if (fx.weapon) {
      const blade = new THREE.Group();
      blade.add(box(0.04, 0.5, 0.02, mat(0xc8ccd4, { metal: 0.7, rough: 0.3 }), 0, 0.3, 0));
      blade.add(box(0.14, 0.03, 0.04, mat(0x6a4a2a), 0, 0.05, 0));
      blade.position.set(0, -0.38, 0.05); blade.rotation.x = 1.2;
      ud.arms[1].add(blade);
    }
    if (fx.caster) {
      const orb = ball(0.07, mat(0x9a60ff, { glow: 0x7040ff, glowI: 2 }), 0, -0.45, 0.08);
      ud.arms[0].add(orb);
    }
  },

  quad(g, def, ud) {
    const m = mat(def.c), md = mat(shade(def.c, 0.7));
    g.add(box(0.28, 0.28, 0.72, m, 0, 0.45, 0));
    for (const [x, z] of [[-0.1, 0.27], [0.1, 0.27], [-0.1, -0.27], [0.1, -0.27]]) {
      const leg = new THREE.Group(); leg.position.set(x, 0.38, z);
      leg.add(box(0.08, 0.38, 0.08, md, 0, -0.19, 0)); g.add(leg); ud.legs.push(leg);
    }
    const head = new THREE.Group(); head.position.set(0, 0.62, 0.4); g.add(head);
    head.add(box(0.22, 0.2, 0.22, m, 0, 0, 0));
    head.add(box(0.12, 0.1, 0.16, md, 0, -0.04, 0.16));
    head.add(box(0.04, 0.04, 0.02, eyeMat(0xffd040), -0.07, 0.04, 0.11));
    head.add(box(0.04, 0.04, 0.02, eyeMat(0xffd040), 0.07, 0.04, 0.11));
    for (const sx of [-1, 1]) head.add(cone(0.05, 0.12, m, sx * 0.07, 0.15, -0.04, 4));
    const tail = cyl(0.02, 0.05, 0.35, m, 0, 0.55, -0.48); tail.rotation.x = -0.8; g.add(tail);
    if (def.fx?.horn) head.add(cone(0.035, 0.3, mat(0xf0e8b0, { metal: 0.3 }), 0, 0.2, 0.1, 6).rotateX(0.5));
    if (def.fx?.mane) { const mm = mat(def.fx.mane); head.add(box(0.06, 0.22, 0.3, mm, 0, 0.1, -0.12)); g.add(box(0.06, 0.12, 0.4, mm, 0, 0.62, 0.12)); }
  },

  bird(g, def, ud) {
    const m = mat(def.c), md = mat(shade(def.c, 0.7)), beak = mat(0xe0b030);
    const b = ball(0.18, m, 0, 0.4, 0); b.scale.set(0.9, 0.9, 1.3); g.add(b);
    g.add(ball(0.11, m, 0, 0.6, 0.18));
    g.add(cone(0.04, 0.14, beak, 0, 0.58, 0.32, 4).rotateX(Math.PI / 2));
    for (const sx of [-1, 1]) {
      g.add(box(0.03, 0.03, 0.02, eyeMat(def.n.includes("cockatrice") ? 0xff3030 : 0x111111), sx * 0.06, 0.63, 0.27));
      const w = new THREE.Group(); w.position.set(sx * 0.15, 0.45, 0);
      w.add(box(0.36, 0.03, 0.24, md, sx * 0.18, 0, -0.04));
      g.add(w); ud.wings.push(w);
      const leg = box(0.03, 0.22, 0.03, beak, sx * 0.07, 0.11, 0); g.add(leg); ud.legs.push(leg);
    }
    g.add(box(0.16, 0.03, 0.2, md, 0, 0.42, -0.26).rotateX(-0.4));
    if (def.n.includes("cockatrice") || def.n.includes("chickatrice")) { g.add(box(0.03, 0.08, 0.1, mat(0xd02020), 0, 0.73, 0.18)); const t = cyl(0.02, 0.05, 0.4, mat(shade(def.c, 0.5)), 0, 0.35, -0.4); t.rotation.x = -1.2; g.add(t); }
  },

  elemental(g, def, ud) {
    const n = def.n, glow = /fire/.test(n);
    const m = mat(def.c, glow ? { glow: def.c, glowI: 1.2 } : /air/.test(n) ? { opacity: 0.45 } : /water/.test(n) ? { opacity: 0.7 } : {});
    const spin = new THREE.Group(); g.add(spin); ud.spin = spin;
    for (let i = 0; i < 7; i++) {
      const y = 0.15 + i * 0.16, r = 0.35 - Math.abs(i - 3.5) * 0.05;
      const chunk = /earth|xorn/.test(n) ? box(r * 1.2, 0.18, r * 1.1, m, Math.sin(i) * 0.05, y, Math.cos(i) * 0.05) : ball(r * 0.8, m, Math.sin(i * 2) * 0.08, y, Math.cos(i * 2) * 0.08, 1);
      chunk.rotation.y = i * 0.7; spin.add(chunk);
    }
    for (const sx of [-1, 1]) g.add(box(0.05, 0.05, 0.02, eyeMat(glow ? 0xffffa0 : 0xffffff), sx * 0.1, 0.95, 0.27));
    if (/xorn/.test(n)) for (let i = 0; i < 3; i++) { const a = i * 2.1; g.add(box(0.08, 0.3, 0.08, mat(shade(def.c, 0.7)), Math.sin(a) * 0.25, 0.15, Math.cos(a) * 0.25)); }
  },

  light(g, def, ud) {
    const m = mat(def.c, { glow: def.c, glowI: 2.2 });
    g.add(ball(0.24, m, 0, 0.6, 0, 2));
    const halo = mat(def.c, { glow: def.c, glowI: 0.8, opacity: 0.3 });
    g.add(ball(0.38, halo, 0, 0.6, 0, 1));
    if (/sphere/.test(def.n)) for (const sx of [-1, 1]) g.add(box(0.05, 0.05, 0.02, eyeMat(0x111111), sx * 0.08, 0.66, 0.22));
    ud.fly = true;
  },

  vortex(g, def, ud) {
    const m = mat(def.c, { opacity: 0.55, glow: /fire|energy/.test(def.n) ? def.c : undefined, glowI: 0.8 });
    const spin = new THREE.Group(); g.add(spin); ud.spin = spin;
    for (let i = 0; i < 6; i++) {
      const t = torus(0.12 + i * 0.07, 0.035, m, 0, 0.1 + i * 0.17, 0, 10);
      t.rotation.x = Math.PI / 2; t.rotation.y = i * 0.25; t.position.x = Math.sin(i) * 0.04; spin.add(t);
    }
  },

  mimic(g, def, ud) {
    // a treasure chest... with teeth
    const wood = mat(0x7a4a26, { rough: 0.9 }), band = mat(0x8a8a90, { metal: 0.7, rough: 0.4 });
    g.add(box(0.7, 0.4, 0.46, wood, 0, 0.2, 0));
    const lid = new THREE.Group(); lid.position.set(0, 0.4, -0.23); g.add(lid);
    lid.add(box(0.7, 0.14, 0.46, wood, 0, 0.07, 0.23)); lid.rotation.x = -0.35;
    for (const x of [-0.25, 0.25]) g.add(box(0.05, 0.42, 0.48, band, x, 0.21, 0));
    for (let i = 0; i < 6; i++) g.add(cone(0.03, 0.08, mat(0xf0f0e0), -0.25 + i * 0.1, 0.42, 0.2, 3).rotateX(Math.PI));
    g.add(box(0.5, 0.05, 0.2, mat(0xc03030), 0, 0.41, 0.05));
    ud.legs.push(lid);
  },

  rodent(g, def, ud) {
    const m = mat(def.c);
    const b = ball(0.22, m, 0, 0.22, 0); b.scale.set(0.9, 0.8, 1.4); g.add(b);
    g.add(ball(0.13, m, 0, 0.27, 0.3));
    g.add(cone(0.06, 0.12, mat(0xe0a0a0), 0, 0.25, 0.44).rotateX(Math.PI / 2));
    for (const sx of [-1, 1]) { g.add(ball(0.06, mat(0xd09090), sx * 0.08, 0.4, 0.27)); g.add(box(0.03, 0.03, 0.02, eyeMat(0xff3030), sx * 0.06, 0.3, 0.41)); }
    for (const [x, z] of [[-0.12, 0.15], [0.12, 0.15], [-0.12, -0.15], [0.12, -0.15]]) { const l = box(0.06, 0.1, 0.06, m, x, 0.05, z); g.add(l); ud.legs.push(l); }
    const t = cyl(0.01, 0.025, 0.5, mat(0xd09090), 0, 0.12, -0.5); t.rotation.x = -1.4; g.add(t);
  },

  lizard(g, def, ud) {
    const m = mat(def.c), md = mat(shade(def.c, 0.65));
    g.add(box(0.3, 0.16, 0.6, m, 0, 0.16, 0));
    g.add(box(0.22, 0.13, 0.26, m, 0, 0.18, 0.4));
    g.add(box(0.2, 0.05, 0.2, md, 0, 0.11, 0.45));
    for (const sx of [-1, 1]) g.add(box(0.04, 0.04, 0.02, eyeMat(0xffe040), sx * 0.08, 0.25, 0.53));
    const tail = cone(0.1, 0.7, m, 0, 0.13, -0.6); tail.rotation.x = -Math.PI / 2; g.add(tail);
    for (const [x, z] of [[-0.2, 0.2], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2]]) {
      const l = box(0.18, 0.06, 0.07, md, x, 0.07, z); l.rotation.z = Math.sign(x) * -0.4; g.add(l); ud.legs.push(l);
    }
  },

  dragon(g, def, ud) {
    const m = mat(def.c, { rough: 0.6 }), md = mat(shade(def.c, 0.6)), belly = mat(shade(def.c, 1.4));
    g.add(box(0.42, 0.34, 0.8, m, 0, 0.5, 0));
    g.add(box(0.34, 0.08, 0.7, belly, 0, 0.32, 0));
    for (const [x, z] of [[-0.2, 0.26], [0.2, 0.26], [-0.2, -0.26], [0.2, -0.26]]) {
      const leg = new THREE.Group(); leg.position.set(x, 0.42, z);
      leg.add(box(0.13, 0.42, 0.13, md, 0, -0.21, 0)); g.add(leg); ud.legs.push(leg);
    }
    const neck = box(0.18, 0.18, 0.4, m, 0, 0.75, 0.48); neck.rotation.x = -0.7; g.add(neck);
    const head = new THREE.Group(); head.position.set(0, 0.95, 0.68); g.add(head);
    head.add(box(0.26, 0.2, 0.36, m, 0, 0, 0.05));
    head.add(box(0.2, 0.08, 0.2, md, 0, -0.08, 0.2));
    for (const sx of [-1, 1]) {
      head.add(box(0.05, 0.04, 0.02, eyeMat(0xffa000), sx * 0.09, 0.05, 0.23));
      const h = cone(0.04, 0.22, mat(0xe8dcc0), sx * 0.08, 0.14, -0.1); h.rotation.x = -0.8; head.add(h);
    }
    for (let i = 0; i < 5; i++) g.add(cone(0.05, 0.14, md, 0, 0.72, 0.3 - i * 0.16, 4));
    const tail = cone(0.16, 1.0, m, 0, 0.45, -0.85); tail.rotation.x = -Math.PI / 2 - 0.15; g.add(tail);
    for (const sx of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(sx * 0.18, 0.7, 0.1);
      const memb = box(0.9, 0.03, 0.55, mat(shade(def.c, 0.8), { opacity: 0.92 }), sx * 0.45, 0, -0.1);
      w.add(memb); w.add(box(0.9, 0.06, 0.06, md, sx * 0.45, 0.02, 0.17));
      w.rotation.z = sx * 0.35; g.add(w); ud.wings.push(w);
    }
  },

  snake(g, def, ud, fx) {
    const m = mat(def.c), md = mat(shade(def.c, 0.7));
    for (let i = 0; i < 7; i++) {
      const s = ball(0.1 - i * 0.008, i % 2 ? md : m, Math.sin(i * 1.1) * 0.15, 0.09, 0.2 - i * 0.14);
      g.add(s); ud.legs.push(s);
    }
    const head = new THREE.Group(); head.position.set(0, 0.3, 0.32); g.add(head);
    head.add(box(0.16, 0.1, 0.2, m, 0, 0, 0));
    for (const sx of [-1, 1]) head.add(box(0.03, 0.03, 0.02, eyeMat(0xffe020), sx * 0.05, 0.04, 0.1));
    head.add(box(0.02, 0.01, 0.1, mat(0xd02020), 0, -0.02, 0.14));
    g.add(cyl(0.07, 0.09, 0.25, m, 0, 0.16, 0.28));
    if (fx.hood) { const h = cyl(0.18, 0.18, 0.02, md, 0, 0.26, 0.26, 8); h.rotation.x = Math.PI / 2 - 0.2; h.scale.set(1, 1, 1.3); g.add(h); }
  },

  insect(g, def, ud, fx) {
    const m = mat(def.c, { rough: 0.4 }), dark = mat(shade(def.c, 0.35), { rough: 0.4 });
    g.add(ball(0.12, m, 0, 0.25, 0.25));
    g.add(ball(0.11, dark, 0, 0.25, 0.05));
    const abd = ball(0.17, m, 0, 0.27, -0.24); abd.scale.set(1, 0.9, 1.3); g.add(abd);
    if (fx.fly) for (let i = 0; i < 2; i++) g.add(box(0.36, 0.03, 0.05, dark, 0, 0.28, -0.18 - i * 0.12));
    for (const sx of [-1, 1]) {
      g.add(box(0.04, 0.04, 0.02, eyeMat(0xff2020), sx * 0.06, 0.29, 0.36));
      const ant = cyl(0.008, 0.008, 0.2, dark, sx * 0.05, 0.4, 0.33); ant.rotation.x = 0.7; ant.rotation.z = -sx * 0.4; g.add(ant);
      for (let i = 0; i < 3; i++) {
        const l = box(0.3, 0.025, 0.025, dark, sx * 0.15, 0.13, 0.15 - i * 0.12);
        l.rotation.z = sx * 0.5; g.add(l); ud.legs.push(l);
      }
    }
    if (fx.fly) for (const sx of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(sx * 0.05, 0.38, 0.05);
      w.add(box(0.3, 0.01, 0.16, mat(0xe0f0ff, { opacity: 0.45 }), sx * 0.15, 0, 0));
      g.add(w); ud.wings.push(w);
    }
  },

  spider(g, def, ud) {
    const m = mat(def.c), dark = mat(shade(def.c, 0.5));
    g.add(ball(0.13, m, 0, 0.22, 0.12));
    const abd = ball(0.22, m, 0, 0.3, -0.18); abd.scale.set(1, 0.85, 1.15); g.add(abd);
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) g.add(box(0.025, 0.025, 0.02, eyeMat(0xff2020), sx * (0.03 + i * 0.015), 0.27 + (i % 2) * 0.03, 0.24));
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(sx * 0.1, 0.24, 0.18 - i * 0.09);
      leg.rotation.y = sx * (0.5 - i * 0.33);
      const up = box(0.28, 0.03, 0.03, dark, sx * 0.13, 0.08, 0); up.rotation.z = sx * 0.6; leg.add(up);
      const lo = box(0.03, 0.3, 0.03, dark, sx * 0.27, -0.06, 0); leg.add(lo);
      g.add(leg); ud.legs.push(leg);
    }
  },

  blob(g, def) {
    const b = ball(0.35, mat(def.c, { opacity: 0.8, rough: 0.2, glow: shade(def.c, 0.25) }), 0, 0.3, 0, 1);
    b.scale.set(1, 0.8, 1); g.add(b);
    for (const sx of [-1, 1]) g.add(box(0.06, 0.06, 0.02, eyeMat(), sx * 0.1, 0.38, 0.3));
  },

  cube(g, def) {
    g.add(box(0.9, 0.9, 0.9, mat(def.c, { opacity: 0.5, rough: 0.1, glow: shade(def.c, 0.2) }), 0, 0.45, 0));
    const bone = mat(0xe8e0c8);
    g.add(ball(0.08, bone, 0.15, 0.3, 0.1)); g.add(box(0.3, 0.04, 0.04, bone, -0.1, 0.5, -0.1).rotateY(0.6));
    g.add(cyl(0.05, 0.05, 0.02, mat(0xf0c040, { metal: 0.8 }), 0.2, 0.15, -0.2));
  },

  eye(g, def, ud) {
    const e = new THREE.Group(); e.position.y = 0.55; g.add(e);
    e.add(ball(0.32, mat(0xf0ece0, { rough: 0.3 }), 0, 0, 0, 1));
    const iris = cyl(0.17, 0.17, 0.04, mat(def.c, { glow: shade(def.c, 0.4) }), 0, 0, 0.3, 10); iris.rotation.x = Math.PI / 2; e.add(iris);
    const pupil = cyl(0.08, 0.08, 0.05, mat(0x050505), 0, 0, 0.32, 8); pupil.rotation.x = Math.PI / 2; e.add(pupil);
    for (let i = 0; i < 4; i++) { const t = cone(0.04, 0.3, mat(0xc0a0a0), Math.sin(i * 1.6) * 0.12, -0.35, Math.cos(i * 1.6) * 0.12); t.rotation.x = Math.PI; e.add(t); ud.legs.push(t); }
  },

  bat(g, def, ud) {
    const m = mat(def.c), dark = mat(shade(def.c, 0.6));
    const b = ball(0.14, m, 0, 0.4, 0); b.scale.set(0.9, 1, 1.1); g.add(b);
    g.add(ball(0.09, m, 0, 0.5, 0.1));
    for (const sx of [-1, 1]) {
      g.add(cone(0.035, 0.1, m, sx * 0.05, 0.6, 0.1, 4));
      g.add(box(0.03, 0.03, 0.02, eyeMat(0xff3030), sx * 0.035, 0.52, 0.18));
      const w = new THREE.Group(); w.position.set(sx * 0.1, 0.42, 0);
      w.add(box(0.5, 0.02, 0.3, dark, sx * 0.25, 0, -0.04));
      g.add(w); ud.wings.push(w);
    }
  },

  ghost(g, def, ud) {
    const robe = mat(def.c, { opacity: 0.85 });
    g.add(cone(0.32, 1.0, robe, 0, 0.5, 0, 7));
    g.add(cone(0.2, 0.36, robe, 0, 1.05, -0.02, 6));
    for (const sx of [-1, 1]) {
      g.add(box(0.05, 0.03, 0.02, eyeMat(0x60c0ff), sx * 0.06, 0.95, 0.17));
      const arm = cone(0.07, 0.4, robe, sx * 0.26, 0.65, 0.1, 5); arm.rotation.x = -1.2; g.add(arm); ud.arms.push(arm);
    }
  },

  fungus(g, def, ud, fx) {
    const m = mat(def.c, { glow: shade(def.c, 0.15) });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05, r = 0.12 + (i % 3) * 0.08;
      const s = ball(0.12 + (i % 2) * 0.05, m, Math.sin(a) * r, 0.08, Math.cos(a) * r);
      s.scale.y = 0.7; g.add(s);
      if (fx.passive) g.add(cone(0.02, 0.12, mat(shade(def.c, 0.6)), Math.sin(a) * r, 0.2, Math.cos(a) * r, 3));
    }
    g.add(ball(0.16, m, 0, 0.16, 0));
  },

  worm(g, def, ud) {
    const m = mat(def.c), md = mat(shade(def.c, 0.75));
    for (let i = 0; i < 7; i++) {
      const s = ball(0.3 - i * 0.025, i % 2 ? md : m, Math.sin(i * 0.9) * 0.2, 0.28 - i * 0.02, 0.1 - i * 0.28, 1);
      g.add(s); ud.legs.push(s);
    }
    const head = cyl(0.3, 0.3, 0.3, m, 0, 0.45, 0.35, 8); head.rotation.x = Math.PI / 2 - 0.4; g.add(head);
    const mouth = cyl(0.2, 0.2, 0.05, mat(0x300010), 0, 0.51, 0.5, 8); mouth.rotation.x = Math.PI / 2 - 0.4; g.add(mouth);
    for (let i = 0; i < 6; i++) { const a = i * 1.05; const t = cone(0.03, 0.1, mat(0xf0e8d0), Math.sin(a) * 0.17, 0.51 + Math.cos(a) * 0.17 * 0.9, 0.52, 3); t.rotation.x = Math.PI / 2; g.add(t); }
  },
};

// ---------------------------------------------------------------- hero ----
// look: { race, gender, tunic } — race changes size, skin, hair and face; gender the hair and beard.
const RACE_LOOK = {
  human: { skin: 0xe0b088, hair: 0x5a3418, sx: 1, sy: 1 },
  elf: { skin: 0xf2d6b8, hair: 0xe8d890, sx: 0.9, sy: 1.08 },
  dwarf: { skin: 0xd8a078, hair: 0x9a3a14, sx: 1.12, sy: 0.8 },
  gnome: { skin: 0xe8b890, hair: 0xb8b8c0, sx: 0.85, sy: 0.7 },
  orc: { skin: 0x7a9a50, hair: 0x1a1a1a, sx: 1.08, sy: 1.02 },
};
export function makeHero(look = {}) {
  const rl = RACE_LOOK[look.race] || RACE_LOOK.human, fem = look.gender === "f";
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  body.scale.set(rl.sx * (fem ? 0.95 : 1), rl.sy, rl.sx * (fem ? 0.95 : 1));
  const ud = { body, legs: [], arms: [], wings: [], base: 0 };
  const skin = mat(rl.skin), tunic = mat(look.tunic ?? 0x2d5a8a), pants = mat(0x4a3a2a), boot = mat(0x3a2414), hair = mat(rl.hair);
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(sx * 0.09, 0.42, 0);
    leg.add(box(0.13, 0.42, 0.14, pants, 0, -0.21, 0));
    leg.add(box(0.15, 0.08, 0.2, boot, 0, -0.38, 0.03));
    body.add(leg); ud.legs.push(leg);
  }
  body.add(box(0.36, 0.4, 0.22, tunic, 0, 0.61, 0));
  body.add(box(0.38, 0.06, 0.24, mat(0x6a4020), 0, 0.44, 0));
  body.add(box(0.06, 0.06, 0.02, mat(0xf0c040, { metal: 0.8 }), 0, 0.44, 0.125));
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(sx * 0.24, 0.78, 0);
    arm.add(box(0.11, 0.36, 0.11, tunic, 0, -0.17, 0));
    arm.add(box(0.1, 0.09, 0.1, skin, 0, -0.38, 0));
    body.add(arm); ud.arms.push(arm);
  }
  const head = new THREE.Group(); head.position.set(0, 0.94, 0); body.add(head);
  head.add(box(0.24, 0.24, 0.24, skin));
  head.add(box(0.26, 0.08, 0.26, hair, 0, 0.12, -0.01));
  if (fem) {
    head.add(box(0.27, 0.3, 0.07, hair, 0, -0.04, -0.12));              // long hair down the back
    head.add(box(0.05, 0.22, 0.2, hair, -0.13, -0.02, -0.02));
    head.add(box(0.05, 0.22, 0.2, hair, 0.13, -0.02, -0.02));
  }
  if (!fem && (look.race === "dwarf" || look.race === "gnome")) {
    head.add(box(0.22, 0.16, 0.06, hair, 0, -0.12, 0.12));             // beard
    head.add(box(0.14, 0.1, 0.05, hair, 0, -0.22, 0.12));
  }
  if (look.race === "elf" || look.race === "orc") {
    for (const sx of [-1, 1]) {                                         // pointed ears
      const ear = cone(0.04, 0.14, skin, sx * 0.15, 0.03, 0, 4);
      ear.rotation.z = -sx * (look.race === "elf" ? 1.0 : 1.4); head.add(ear);
    }
  }
  if (look.race === "orc") for (const sx of [-1, 1]) head.add(box(0.03, 0.06, 0.03, mat(0xf0ead8), sx * 0.06, -0.09, 0.13)); // tusks
  if (look.race === "gnome") { const hat = cone(0.15, 0.3, mat(0xb02a2a), 0, 0.3, 0, 6); head.add(hat); ud.gnomeHat = hat; }
  head.add(box(0.05, 0.04, 0.02, mat(0x202020), -0.06, 0.02, 0.125));
  head.add(box(0.05, 0.04, 0.02, mat(0x202020), 0.06, 0.02, 0.125));
  // torch in the left hand
  const torch = new THREE.Group(); torch.position.set(0, -0.4, 0.06); torch.rotation.x = 0.5;
  torch.add(cyl(0.025, 0.03, 0.4, mat(0x5a3418), 0, 0.12, 0));
  const flame = cone(0.06, 0.16, mat(0xffa030, { glow: 0xff8020, glowI: 3 }), 0, 0.38, 0, 5);
  torch.add(flame);
  ud.arms[0].add(torch); ud.flame = flame;
  ud.arms[0].rotation.x = -0.6;
  ud.head = head;
  root.userData = ud;
  return root;
}

// Puts the visible equipment on the hero (weapon, shield, helm, cloak).
export function dressHero(hero, gear, looks) {
  const ud = hero.userData;
  for (const k of ["weaponMesh", "shieldMesh", "helmMesh", "cloakMesh", "bodyMesh"]) {
    if (ud[k]) { ud[k].removeFromParent(); ud[k] = null; }
  }
  if (gear.weapon) {
    const w = makeItemModel(gear.weapon.def, looks);
    w.rotation.set(Math.PI / 2 + 0.3, 0, Math.PI / 2);
    w.position.set(0, -0.42, 0.05); w.scale.setScalar(0.85);
    ud.arms[1].add(w); ud.weaponMesh = w;
  }
  if (gear.shield) {
    const s = makeItemModel(gear.shield.def, looks);
    s.rotation.set(0, -Math.PI / 2, 0); s.position.set(-0.3, 0.6, 0.05); s.scale.setScalar(0.7);
    ud.body.add(s); ud.shieldMesh = s;
  }
  if (ud.gnomeHat) ud.gnomeHat.visible = !gear.head;
  if (gear.head) {
    const h = ball(0.15, mat(gear.head.def.tint, { metal: 0.5, rough: 0.5 }), 0, 0.08, 0);
    ud.head.add(h); ud.helmMesh = h;
  }
  if (gear.cloak) {
    const c = box(0.42, 0.7, 0.03, mat(gear.cloak.def.tint), 0, 0.48, -0.13);
    c.rotation.x = 0.1; ud.body.add(c); ud.cloakMesh = c;
  }
  if (gear.body) {
    const b = box(0.38, 0.34, 0.24, mat(gear.body.def.tint, { metal: gear.body.def.plate ? 0.6 : 0.2, rough: 0.5 }), 0, 0.64, 0);
    ud.body.add(b); ud.bodyMesh = b;
  }
}

// ---------------------------------------------------------------- items ----
const steel = () => mat(0xc8ccd4, { metal: 0.7, rough: 0.3 });
const steelMat = steel;
const wood = () => mat(0x6a4626);
const gold = () => mat(0xf0c040, { metal: 0.85, rough: 0.3 });

// looks: appearance map; models of unidentified things follow their look.
export function makeItemModel(def, looks) {
  const g = new THREE.Group();
  const look = looks?.[def.id];
  switch (def.cat) {
    case "weapon": weaponModel(g, def); break;
    case "armor": armorModel(g, def); break;
    case "potion": {
      const liquid = mat(look.hex, { glow: shade(look.hex, 0.35), rough: 0.2 });
      g.add(ball(0.17, mat(0xddeeff, { opacity: 0.35, rough: 0.1 }), 0, 0.17, 0, 1));
      const l = ball(0.14, liquid, 0, 0.15, 0, 1); l.scale.y = 0.85; g.add(l);
      g.add(cyl(0.05, 0.06, 0.14, mat(0xddeeff, { opacity: 0.45, rough: 0.1 }), 0, 0.36, 0));
      g.add(cyl(0.045, 0.04, 0.07, mat(0x9a6a3a), 0, 0.45, 0));
      break;
    }
    case "scroll": {
      const paper = mat(0xe8d8b0);
      const r = cyl(0.07, 0.07, 0.42, paper, 0, 0.07, 0, 8); r.rotation.z = Math.PI / 2; g.add(r);
      g.add(box(0.38, 0.01, 0.3, paper, 0, 0.01, 0.18));
      for (let i = 0; i < 3; i++) g.add(box(0.26 - i * 0.05, 0.012, 0.02, mat(0x5a3a2a), 0, 0.02, 0.12 + i * 0.07));
      const seal = cyl(0.05, 0.05, 0.03, mat(0xb02020), 0, 0.07, 0.07, 8); seal.rotation.x = Math.PI / 2; g.add(seal);
      break;
    }
    case "spellbook": {
      const hex = look?.hex ?? 0x7a4a2a, cover = mat(hex, { rough: 0.7 });
      g.add(box(0.34, 0.05, 0.44, cover, 0, 0.025, 0));
      g.add(box(0.3, 0.07, 0.4, mat(0xf0e8d0), 0.01, 0.085, 0));
      g.add(box(0.34, 0.05, 0.44, cover, 0, 0.145, 0));
      g.add(box(0.03, 0.17, 0.44, mat(shade(hex, -0.3)), -0.17, 0.085, 0));
      g.add(box(0.12, 0.012, 0.12, mat(0xd8b040, { metal: 0.6, rough: 0.3 }), 0.02, 0.172, 0));
      break;
    }
    case "ring": {
      const band = torus(0.12, 0.03, gold(), 0, 0.14, 0, 12); g.add(band);
      g.add(ball(0.06, mat(look.hex, { glow: shade(look.hex, 0.3), rough: 0.2, metal: 0.3 }), 0, 0.28, 0));
      break;
    }
    case "amulet": {
      const chain = torus(0.16, 0.012, gold(), 0, 0.24, 0, 14); g.add(chain);
      const p = ball(0.08, mat(look.hex, { glow: shade(look.hex, 0.3), metal: 0.5, rough: 0.3 }), 0, 0.07, 0);
      p.scale.z = 0.5; g.add(p);
      break;
    }
    case "wand": {
      const w = cyl(0.025, 0.03, 0.6, mat(look.hex, { metal: 0.3 }), 0, 0.03, 0, 6); w.rotation.z = Math.PI / 2; g.add(w);
      g.add(ball(0.04, mat(0xffffff, { glow: 0x90b0ff, glowI: 2 }), 0.31, 0.03, 0));
      for (const x of [-0.2, -0.12]) { const b = cyl(0.033, 0.033, 0.02, gold(), x, 0.03, 0, 6); b.rotation.z = Math.PI / 2; g.add(b); }
      break;
    }
    case "food": if (def.corpse) corpseModel(g, def.corpse); else foodModel(g, def); break;
    case "box": {
      const chest = def.id === "chest", wood = mat(chest ? 0x7a4a26 : 0x9a7a4a, { rough: 0.9 }), band = mat(0x8a8a90, { metal: 0.7, rough: 0.4 });
      const w = chest ? 0.62 : 0.7, d = chest ? 0.42 : 0.5, h = chest ? 0.34 : 0.42;
      g.add(box(w, h, d, wood, 0, h / 2, 0));
      if (chest) {
        const lid = cyl(d / 2, d / 2, w, wood, 0, h, 0, 8); lid.rotation.z = Math.PI / 2; lid.scale.set(1, 1, 0.6); g.add(lid);
        for (const x of [-w * 0.35, w * 0.35]) { g.add(box(0.05, h + 0.02, d + 0.02, band, x, h / 2, 0)); const t = torus(d / 2 + 0.005, 0.02, band, x, h, 0, 10); t.rotation.y = Math.PI / 2; g.add(t); }
        g.add(box(0.1, 0.12, 0.03, mat(0xd0a040, { metal: 0.8 }), 0, h - 0.02, d / 2 + 0.01));
      } else {
        for (const y of [0.04, h - 0.04]) g.add(box(w + 0.01, 0.05, d + 0.01, mat(0x6a4a2a), 0, y, 0));
        g.add(box(w + 0.02, 0.04, d + 0.02, wood, 0, h + 0.02, 0));
        g.add(box(0.05, h * 0.9, 0.02, mat(0x6a4a2a), 0, h / 2, d / 2 + 0.01).rotateZ(0.9));
      }
      break;
    }
    case "tool": toolModel(g, def, look); break;
    case "goal": {
      const gm = mat(0xffb030, { metal: 0.9, rough: 0.25, glow: 0xff5010, glowI: 0.8 });
      g.add(cyl(0.2, 0.2, 0.1, gm, 0, 0.1, 0, 10));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.add(cone(0.05, 0.16, gm, Math.sin(a) * 0.19, 0.22, Math.cos(a) * 0.19, 4));
        g.add(ball(0.03, mat(0xff2020, { glow: 0xff2000, glowI: 2 }), Math.sin(a) * 0.2, 0.1, Math.cos(a) * 0.2));
      }
      break;
    }
  }
  return g;
}

function weaponModel(g, def) {
  const s = def.shape;
  const steel = () => def.glow ? mat(def.tint, { metal: 0.7, rough: 0.3, glow: def.glow, glowI: 0.9 }) : def.tint ? mat(def.tint, { metal: 0.7, rough: 0.35 }) : steelMat();
  if (s === "sword" || s === "dagger") {
    const len = s === "dagger" ? 0.4 : def.len;
    const blade = box(0.07, 0.015, len, steel(), 0, 0.03, len / 2 + 0.03);
    if (def.curved) blade.rotation.y = 0.05;
    g.add(blade);
    g.add(cone(0.05, 0.08, steel(), 0, 0.03, len + 0.07, 4).rotateX(Math.PI / 2));
    g.add(box(0.24, 0.03, 0.04, def.curved ? mat(0x202020) : gold(), 0, 0.03, 0));
    g.add(box(0.04, 0.035, 0.18, mat(0x3a2414), 0, 0.03, -0.1));
    g.add(ball(0.035, gold(), 0, 0.03, -0.21));
  } else if (s === "axe") {
    const big = def.big ? 1.3 : 1;
    g.add(box(0.04, 0.04, 0.8 * big, wood(), 0, 0.03, 0));
    g.add(box(0.03, 0.22 * big, 0.14 * big, steel(), 0, 0.03, 0.34 * big).rotateZ(Math.PI / 2));
    if (def.big) g.add(box(0.03, 0.22 * big, 0.14 * big, steel(), 0, 0.03, 0.34 * big).rotateZ(-Math.PI / 2).translateX(-0.1));
  } else if (s === "mace") {
    g.add(box(0.04, 0.04, 0.6, wood(), 0, 0.04, 0));
    g.add(ball(0.09, steel(), 0, 0.04, 0.32));
    if (def.spiky) for (let i = 0; i < 6; i++) { const a = i * 1.05; g.add(cone(0.02, 0.08, steel(), Math.sin(a) * 0.1, 0.04 + Math.cos(a) * 0.1, 0.32, 3)); }
  } else if (s === "hammer") {
    g.add(box(0.04, 0.04, 0.6, wood(), 0, 0.04, 0));
    g.add(box(0.22, 0.1, 0.1, steel(), 0, 0.04, 0.3));
  } else if (s === "spear") {
    g.add(box(0.035, 0.035, 1.2, wood(), 0, 0.03, 0));
    g.add(cone(0.05, 0.2, steel(), 0, 0.03, 0.7, 4).rotateX(Math.PI / 2));
  } else if (s === "bow") {
    const curve = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.022, 5, 14, Math.PI * 0.9), wood());
    curve.rotation.set(Math.PI / 2, 0, Math.PI * 0.55); curve.position.set(0.12, 0.03, 0); g.add(curve);
    g.add(box(0.006, 0.006, 0.82, mat(0xe8e0c8), -0.13, 0.03, 0));
    g.add(box(0.05, 0.05, 0.12, mat(0x3a2414), 0.3, 0.03, 0));
  } else if (s === "arrow") {
    g.add(box(0.016, 0.016, 0.62, mat(0xc8a070), 0, 0.03, 0));
    g.add(cone(0.03, 0.09, steel(), 0, 0.03, 0.35, 4).rotateX(Math.PI / 2));
    for (const r of [0, Math.PI / 2]) { const f = box(0.08, 0.004, 0.12, mat(0xd04030), 0, 0.03, -0.26); f.rotation.z = r; g.add(f); }
  } else if (s === "club") {
    const c = cyl(0.03, 0.07, 0.65, wood(), 0, 0.05, 0.05, 6); c.rotation.x = Math.PI / 2; g.add(c);
  } else if (s === "flail") {
    g.add(box(0.04, 0.04, 0.5, wood(), 0, 0.04, -0.05));
    for (let i = 0; i < 3; i++) g.add(ball(0.018, steel(), 0.03 * i, 0.04, 0.22 + i * 0.04));
    g.add(ball(0.08, steel(), 0.12, 0.05, 0.36));
  } else if (s === "trident") {
    g.add(box(0.035, 0.035, 1.1, wood(), 0, 0.03, 0));
    g.add(box(0.2, 0.025, 0.025, steel(), 0, 0.03, 0.55));
    for (const x of [-0.09, 0, 0.09]) g.add(cone(0.025, 0.2, steel(), x, 0.03, 0.65, 4).rotateX(Math.PI / 2));
  } else if (s === "polearm") {
    g.add(box(0.035, 0.035, 1.4, wood(), 0, 0.03, -0.1));
    g.add(box(0.03, 0.22, 0.16, steel(), 0, 0.03, 0.5).rotateZ(Math.PI / 2));
    g.add(cone(0.04, 0.22, steel(), 0, 0.03, 0.68, 4).rotateX(Math.PI / 2));
  } else if (s === "crossbow") {
    g.add(box(0.06, 0.05, 0.6, wood(), 0, 0.04, 0));
    g.add(box(0.6, 0.03, 0.04, wood(), 0, 0.04, 0.22));
    g.add(box(0.58, 0.006, 0.006, mat(0xe8e0c8), 0, 0.05, 0.12));
  } else if (s === "bolt") {
    g.add(box(0.02, 0.02, 0.38, mat(0x8a6a40), 0, 0.03, 0));
    g.add(cone(0.03, 0.07, steel(), 0, 0.03, 0.22, 4).rotateX(Math.PI / 2));
  } else if (s === "dart") {
    g.add(box(0.012, 0.012, 0.22, mat(0x6a5a4a), 0, 0.03, 0));
    g.add(cone(0.02, 0.06, steel(), 0, 0.03, 0.13, 4).rotateX(Math.PI / 2));
    for (const r of [0, Math.PI / 2]) { const f = box(0.06, 0.003, 0.06, mat(0xe0e0e0), 0, 0.03, -0.1); f.rotation.z = r; g.add(f); }
  } else if (s === "shuriken") {
    for (let i = 0; i < 4; i++) { const b = box(0.05, 0.012, 0.24, steel(), 0, 0.03, 0); b.rotation.y = i * Math.PI / 4; g.add(b); }
  } else if (s === "staff") {
    g.add(box(0.05, 0.05, 1.1, wood(), 0, 0.03, 0));
    for (const z of [-0.5, 0.5]) g.add(box(0.06, 0.06, 0.06, mat(0x8a8a8a, { metal: 0.6 }), 0, 0.03, z));
  }
}

function armorModel(g, def) {
  const m = mat(def.tint, { metal: def.plate || def.tint > 0x808080 ? 0.6 : 0.1, rough: 0.5 });
  switch (def.shape) {
    case "body":
      g.add(box(0.36, 0.38, 0.12, m, 0, 0.2, 0));
      for (const sx of [-1, 1]) g.add(box(0.12, 0.08, 0.14, m, sx * 0.22, 0.36, 0));
      if (def.studs) for (let i = 0; i < 6; i++) g.add(ball(0.02, mat(0xc0c0c0, { metal: 0.8 }), -0.1 + (i % 3) * 0.1, 0.12 + Math.floor(i / 3) * 0.14, 0.065));
      if (def.plate) g.add(box(0.3, 0.06, 0.13, mat(0xf0c040, { metal: 0.8 }), 0, 0.3, 0.01));
      if (def.scales) for (let i = 0; i < 9; i++) g.add(cone(0.035, 0.05, mat(shade(def.tint, 0.75), { metal: 0.4 }), -0.1 + (i % 3) * 0.1, 0.1 + Math.floor(i / 3) * 0.1, 0.07, 3).rotateX(Math.PI / 2));
      break;
    case "helm":
      g.add(ball(0.16, m, 0, 0.08, 0)); g.add(cyl(0.17, 0.17, 0.03, m, 0, 0.04, 0, 8));
      break;
    case "shield": {
      const r = def.big ? 0.3 : 0.22;
      const s = cyl(r, r, 0.04, m, 0, r, 0, 8); s.rotation.x = Math.PI / 2; g.add(s);
      const boss = ball(0.06, mat(0xd0d0d0, { metal: 0.8 }), 0, r, 0.03); g.add(boss);
      break;
    }
    case "cloak": {
      const c = cone(0.28, 0.5, m, 0, 0.25, 0, 6); c.scale.z = 0.4; g.add(c);
      g.add(box(0.2, 0.04, 0.06, mat(0xf0c040, { metal: 0.8 }), 0, 0.48, 0.04));
      break;
    }
    case "boots":
      for (const sx of [-1, 1]) { g.add(box(0.1, 0.22, 0.1, m, sx * 0.08, 0.11, -0.03)); g.add(box(0.1, 0.07, 0.2, m, sx * 0.08, 0.035, 0.03)); }
      break;
    case "gloves":
      for (const sx of [-1, 1]) { g.add(box(0.12, 0.05, 0.16, m, sx * 0.1, 0.03, 0)); g.add(box(0.04, 0.04, 0.07, m, sx * 0.1 + sx * 0.07, 0.03, 0.04)); }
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
  m.traverse((o) => { if (o.isMesh) o.material = deadMat(o.material); });
  const lie = new THREE.Group(); lie.add(m);
  if (m.userData.fly) m.position.y = 0;
  if (["snake", "worm", "lizard", "blob", "fungus", "spider", "insect"].includes(mdef.b)) lie.rotation.x = Math.PI;
  else lie.rotation.z = Math.PI / 2;
  // rest it on the floor whatever its shape
  const box = new THREE.Box3().setFromObject(lie);
  lie.position.y = 0.012 - box.min.y;
  g.add(lie);
  const pool = cyl(0.3 * mdef.s + 0.12, 0.3 * mdef.s + 0.12, 0.01, mat(0x5a0a0a, { rough: 0.3 }), 0.1, 0.006, 0, 9);
  g.add(pool);
}

function foodModel(g, def) {
  switch (def.shape) {
    case "ration": g.add(box(0.3, 0.12, 0.2, mat(0x8a7a50), 0, 0.06, 0)); g.add(box(0.31, 0.02, 0.05, mat(0xa03020), 0, 0.12, 0)); break;
    case "apple": g.add(ball(0.11, mat(0xd02020, { rough: 0.4 }), 0, 0.11, 0, 1)); g.add(cyl(0.01, 0.01, 0.06, mat(0x5a3a1a), 0, 0.24, 0)); g.add(box(0.06, 0.01, 0.03, mat(0x40a030), 0.03, 0.24, 0)); break;
    case "carrot": { const c = cone(0.05, 0.3, mat(0xf07020), 0, 0.05, 0, 6); c.rotation.z = Math.PI / 2; g.add(c); g.add(cone(0.04, 0.12, mat(0x40a030), -0.2, 0.05, 0, 4).rotateZ(Math.PI / 2)); break; }
    case "cookie": { const t = torus(0.06, 0.04, mat(0xd8b060), 0, 0.05, 0, 8); t.rotation.x = Math.PI / 2; t.scale.set(1, 1, 0.6); g.add(t); break; }
    case "meat": { const m = cyl(0.04, 0.04, 0.32, mat(0x8a3a2a), 0, 0.04, 0, 6); m.rotation.z = Math.PI / 2; g.add(m); break; }
    case "bread": { const b = ball(0.12, mat(0xc89050), 0, 0.08, 0, 1); b.scale.set(1.4, 0.7, 1); g.add(b); break; }
    case "ball": { const r = def.r || 0.1, b = ball(r, mat(def.tint, { rough: 0.5 }), 0, r * (def.tall || 1), 0, 1); b.scale.y = def.tall || 1; g.add(b); break; }
    case "blob": { const b = ball(0.12, mat(def.tint, { rough: 0.3 }), 0, 0.06, 0, 1); b.scale.set(1.3, 0.5, 1); g.add(b); break; }
    case "disc": g.add(cyl(0.14, 0.14, 0.05, mat(def.tint), 0, 0.03, 0, 12)); break;
    case "bar": g.add(box(0.22, 0.05, 0.1, mat(def.tint), 0, 0.03, 0)); break;
    case "leaf": { const l = box(0.18, 0.01, 0.08, mat(def.tint), 0, 0.01, 0); l.rotation.y = 0.5; g.add(l); break; }
    case "banana": { const b = cyl(0.03, 0.03, 0.26, mat(0xf0d030), 0, 0.03, 0, 6); b.rotation.z = Math.PI / 2; b.rotation.y = 0.3; g.add(b); break; }
  }
}

export function makeGold() {
  const g = new THREE.Group(), m = gold();
  for (let i = 0; i < 6; i++) {
    const c = cyl(0.06, 0.06, 0.02, m, Math.sin(i * 2.4) * 0.08 * (i % 3), 0.01 + (i % 3) * 0.02, Math.cos(i * 2.4) * 0.08 * (i % 3), 8);
    c.rotation.z = (i % 2) * 0.3; g.add(c);
  }
  return g;
}

export function makeStairs() {
  const g = new THREE.Group();
  g.add(cyl(0.45, 0.45, 0.02, mat(0x050308), 0, 0.01, 0, 10));
  for (let i = 0; i < 3; i++) g.add(box(0.5, 0.06, 0.16, mat(0x4a4038), 0, -0.05 - i * 0.12, -0.16 + i * 0.14));
  const ring = torus(0.47, 0.05, mat(0xff8a30, { glow: 0xff6010, glowI: 1.5 }), 0, 0.03, 0, 14);
  ring.rotation.x = Math.PI / 2; g.add(ring);
  for (let i = 0; i < 8; i++) { const a = i * 0.785; g.add(ball(0.09, mat(0x5a5048), Math.sin(a) * 0.56, 0.05, Math.cos(a) * 0.56)); }
  return g;
}

// Stairs up: stone steps rising into a cold, pale light.
export function makeUpStairs() {
  const g = new THREE.Group();
  const stone = mat(0x6a6058), edge = mat(0x857a70);
  for (let i = 0; i < 4; i++) {
    const h = 0.09 + i * 0.09;
    g.add(box(0.62, h, 0.2, stone, 0, h / 2, 0.3 - i * 0.2));
    g.add(box(0.64, 0.02, 0.05, edge, 0, h + 0.01, 0.38 - i * 0.2));
  }
  for (const s of [-1, 1]) g.add(box(0.06, 0.5, 0.82, mat(0x4a4038), s * 0.34, 0.25, 0));
  const glow = mat(0xbfe4ff, { glow: 0x9ad0ff, glowI: 1.4 });
  glow.transparent = true; glow.opacity = 0.35; glow.depthWrite = false;
  const beam = cyl(0.22, 0.3, 1.1, glow, 0, 0.9, -0.3, 10); g.add(beam);
  const ring = torus(0.47, 0.04, mat(0x9ad0ff, { glow: 0x60b0ff, glowI: 1.2 }), 0, 0.03, 0, 14);
  ring.rotation.x = Math.PI / 2; g.add(ring);
  g.userData.beam = beam;
  return g;
}

// Tools: one small model per shape.
function toolModel(g, def, look) {
  const metal = mat(0xb8bcc8, { metal: 0.6, rough: 0.35 }), wood = mat(0x7a5030), brass = mat(0xc8a040, { metal: 0.6, rough: 0.35 });
  switch (def.shape) {
    case "bag": {
      const b = ball(0.16, mat(look?.hex ?? 0x8a6a40, { rough: 0.9 }), 0, 0.15, 0, 1); b.scale.set(1, 1.1, 0.9); g.add(b);
      g.add(cyl(0.06, 0.09, 0.08, mat(0x6a4a28), 0, 0.33, 0, 7)); g.add(torus(0.07, 0.015, mat(0xd0b070), 0, 0.31, 0, 8));
      break;
    }
    case "key": {
      const r = torus(0.07, 0.02, brass, 0, 0.03, -0.12, 10); r.rotation.x = Math.PI / 2; g.add(r);
      g.add(box(0.03, 0.03, 0.26, brass, 0, 0.03, 0.06)); g.add(box(0.08, 0.03, 0.03, brass, 0.04, 0.03, 0.17)); g.add(box(0.06, 0.03, 0.03, brass, 0.03, 0.03, 0.12));
      break;
    }
    case "lockpick": g.add(box(0.02, 0.02, 0.32, metal, 0, 0.02, 0)); g.add(box(0.06, 0.02, 0.02, metal, 0.03, 0.02, 0.16)); g.add(box(0.05, 0.04, 0.1, wood, 0, 0.03, -0.14)); break;
    case "card": { g.add(box(0.26, 0.01, 0.16, mat(0x3060c0), 0, 0.01, 0)); g.add(box(0.06, 0.012, 0.04, mat(0xe0c040, { metal: 0.6 }), -0.07, 0.012, 0)); break; }
    case "lamp": {
      const b = ball(0.12, mat(look?.hex ?? 0xc8a040, { metal: 0.6, rough: 0.3 }), 0, 0.1, 0, 1); b.scale.set(1.4, 0.7, 1); g.add(b);
      const s = cyl(0.025, 0.04, 0.16, brass, 0.18, 0.13, 0, 6); s.rotation.z = -1.0; g.add(s);
      const h = torus(0.06, 0.015, brass, -0.17, 0.12, 0, 8); g.add(h);
      g.add(ball(0.03, mat(0xffd070, { glow: 0xffa020, glowI: 2 }), 0.25, 0.2, 0));
      break;
    }
    case "lantern": {
      g.add(cyl(0.1, 0.1, 0.04, brass, 0, 0.02, 0, 8)); g.add(cyl(0.08, 0.08, 0.2, mat(0xfff0c0, { glow: 0xffc060, glowI: 1.2, opacity: 0.7 }), 0, 0.14, 0, 8));
      g.add(cone(0.1, 0.08, brass, 0, 0.28, 0, 8)); const r = torus(0.05, 0.012, brass, 0, 0.35, 0, 8); g.add(r);
      break;
    }
    case "mirror": { const f = cyl(0.13, 0.13, 0.03, mat(0x8a6a3a), 0, 0.02, 0, 12); g.add(f); g.add(cyl(0.11, 0.11, 0.035, mat(0xdde8f0, { metal: 0.9, rough: 0.05 }), 0, 0.025, 0, 12)); g.add(box(0.04, 0.03, 0.16, wood, 0, 0.02, 0.2)); break; }
    case "lenses": { for (const s of [-1, 1]) { const r = torus(0.06, 0.012, metal, s * 0.08, 0.06, 0, 10); g.add(r); const l = cyl(0.055, 0.055, 0.005, mat(0xc0e0ff, { opacity: 0.5, rough: 0.05 }), s * 0.08, 0.06, 0, 10); l.rotation.x = Math.PI / 2; g.add(l); } g.add(box(0.05, 0.01, 0.01, metal, 0, 0.07, 0)); break; }
    case "blindfold": { const b = box(0.36, 0.02, 0.08, mat(0x202028)); b.position.y = 0.02; g.add(b); for (const s of [-1, 1]) { const t = box(0.12, 0.015, 0.03, mat(0x202028), s * 0.22, 0.015, 0.05); t.rotation.y = s * 0.5; g.add(t); } break; }
    case "towel": { const t = box(0.3, 0.06, 0.2, mat(0xe8e0d0, { rough: 1 })); t.position.y = 0.03; g.add(t); g.add(box(0.31, 0.065, 0.03, mat(0x4080c0), 0, 0.03, 0.06)); break; }
    case "stethoscope": { const t = torus(0.12, 0.012, mat(0x202020), 0, 0.02, 0, 12); t.rotation.x = Math.PI / 2; g.add(t); g.add(cyl(0.05, 0.05, 0.03, metal, 0.14, 0.02, 0.1, 10)); break; }
    case "marker": { const m = cyl(0.025, 0.025, 0.3, mat(0x202030), 0, 0.03, 0, 8); m.rotation.z = Math.PI / 2; g.add(m); const c = cyl(0.028, 0.028, 0.08, mat(0xd02040), 0.14, 0.03, 0, 8); c.rotation.z = Math.PI / 2; g.add(c); break; }
    case "whistle": { const w = cyl(0.035, 0.035, 0.2, mat(look?.hex ?? 0xb8bcc8, { metal: 0.7, rough: 0.3 }), 0, 0.04, 0, 8); w.rotation.z = Math.PI / 2; g.add(w); g.add(ball(0.06, mat(look?.hex ?? 0xb8bcc8, { metal: 0.7, rough: 0.3 }), 0.1, 0.05, 0)); break; }
    case "saddle": { const l = mat(0x6a3a1a, { rough: 0.6 }); const s = box(0.3, 0.07, 0.22, l, 0, 0.1, 0); g.add(s); g.add(box(0.06, 0.12, 0.2, l, -0.14, 0.15, 0)); g.add(box(0.05, 0.09, 0.16, l, 0.14, 0.13, 0)); for (const z of [-1, 1]) { g.add(box(0.2, 0.16, 0.02, l, 0, 0.04, z * 0.12)); g.add(torus(0.035, 0.008, metal, 0, 0.02, z * 0.15, 8)); } break; }
    case "pickaxe": { const h = cyl(0.025, 0.025, 0.5, wood, 0, 0.03, 0, 6); h.rotation.x = Math.PI / 2; g.add(h); const hd = box(0.4, 0.05, 0.05, metal, 0, 0.03, -0.22); g.add(hd); const tip = cone(0.03, 0.12, metal, 0.24, 0.03, -0.22, 6); tip.rotation.z = -Math.PI / 2; g.add(tip); break; }
    case "gem": {
      const gm = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), mat(look?.hex ?? 0xffffff, { rough: 0.12, metal: 0.25 }));
      gm.scale.set(1, 1.25, 1); gm.position.y = 0.1; gm.rotation.y = 0.5; g.add(gm); break;
    }
    case "statue": {
      // the monster itself, in grey stone, on a low plinth
      const stone = mat(0x9a9ca4, { rough: 0.9 });
      const fig = makeMonster({ ...def.statue, fx: { ...(def.statue.fx || {}), fly: false } });
      fig.traverse((o) => { if (o.isMesh) o.material = stone; });
      fig.position.y = 0.06;
      g.add(box(0.5, 0.06, 0.5, mat(0x7a7c84, { rough: 0.95 }), 0, 0.03, 0));
      g.add(fig);
      break;
    }
    case "stone": { const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), mat(0x8a8c94, { rough: 0.8 })); st.scale.set(1.2, 0.7, 1); st.position.y = 0.06; st.rotation.y = 0.6; g.add(st); break; }
    case "horn": { const c = cone(0.05, 0.42, mat(0xf0ead8, { rough: 0.4 }), 0, 0.05, 0, 8); c.rotation.z = -Math.PI / 2; g.add(c); for (let i = 0; i < 4; i++) { const r = torus(0.045 - i * 0.009, 0.006, mat(0xd8d0b8), -0.12 + i * 0.08, 0.05, 0, 8); r.rotation.y = Math.PI / 2; g.add(r); } break; }
    // the things of the rite
    case "candle": { g.add(cyl(0.035, 0.04, 0.26, mat(0xf0e8d0, { rough: 0.6 }), 0, 0.13, 0, 7)); g.add(ball(0.025, mat(0xffd070, { glow: 0xffa020, glowI: 2 }), 0, 0.29, 0)); break; }
    case "bell": {
      const silver = mat(0xdfe6f0, { metal: 0.85, rough: 0.2 });
      g.add(cyl(0.07, 0.17, 0.2, silver, 0, 0.14, 0, 10)); g.add(ball(0.07, silver, 0, 0.24, 0, 1));
      g.add(cyl(0.02, 0.02, 0.1, wood, 0, 0.33, 0, 6)); g.add(ball(0.03, silver, 0, 0.04, 0));
      break;
    }
    case "candelabrum": {
      const gold2 = mat(0xe0b040, { metal: 0.85, rough: 0.25 });
      g.add(cyl(0.12, 0.15, 0.04, gold2, 0, 0.02, 0, 10)); g.add(cyl(0.025, 0.03, 0.3, gold2, 0, 0.19, 0, 6)); g.add(box(0.5, 0.03, 0.04, gold2, 0, 0.3, 0));
      for (let i = 0; i < 7; i++) { const x = -0.24 + i * 0.08; g.add(cyl(0.018, 0.018, 0.1, mat(0xf0e8d0), x, 0.36, 0, 5)); g.add(ball(0.018, mat(0xffd070, { glow: 0xffa020, glowI: 2 }), x, 0.43, 0)); }
      break;
    }
    case "tome": {
      const cover = mat(0x1a1420, { rough: 0.6 });
      g.add(box(0.36, 0.06, 0.46, cover, 0, 0.03, 0)); g.add(box(0.32, 0.08, 0.42, mat(0xd8d0b0), 0.01, 0.1, 0)); g.add(box(0.36, 0.06, 0.46, cover, 0, 0.17, 0));
      g.add(ball(0.05, mat(0xe8e4d8, { rough: 0.5 }), 0, 0.22, 0)); g.add(box(0.04, 0.22, 0.46, mat(0x0c0810), -0.18, 0.1, 0));
      break;
    }
    default: g.add(box(0.2, 0.1, 0.2, metal, 0, 0.05, 0));
  }
}

// A boulder: a big rough stone that fills its square.
export function makeBoulder(seed = 0) {
  const g = new THREE.Group();
  const s = new THREE.Mesh(geo("boulder", () => new THREE.DodecahedronGeometry(0.44, 0)), mat(0x7d766c, { rough: 0.95 }));
  s.position.y = 0.38; s.scale.set(1, 0.86, 0.94); s.rotation.set(seed * 2.1, seed * 4.7, seed * 1.3); s.castShadow = true;
  g.add(s);
  const chip = new THREE.Mesh(geo("boulder-chip", () => new THREE.DodecahedronGeometry(0.13, 0)), mat(0x6a645c, { rough: 0.95 }));
  chip.position.set(0.3, 0.09, 0.26); g.add(chip);
  return g;
}

// A magic portal: a ring of light standing on the floor.
export function makePortal(color = 0x9a7cff) {
  const g = new THREE.Group(), glow = mat(color, { glow: color, glowI: 2.4, rough: 0.3 });
  const ring = torus(0.34, 0.045, glow, 0, 0.5, 0, 16); g.add(ring);
  g.add(cyl(0.3, 0.3, 0.012, mat(color, { glow: color, glowI: 1.2, opacity: 0.35 }), 0, 0.5, 0, 16)).children.at(-1).rotation.x = Math.PI / 2;
  g.add(cyl(0.36, 0.4, 0.04, mat(0x3a3050), 0, 0.02, 0, 12));
  g.userData.turn = true;
  return g;
}

// The place where the ground trembles: a faint ring on the floor.
export function makeSigil() {
  const g = new THREE.Group(), glow = mat(0xff5020, { glow: 0xff3000, glowI: 1.6 });
  const r = torus(0.36, 0.025, glow, 0, 0.02, 0, 20); r.rotation.x = Math.PI / 2; g.add(r);
  const r2 = torus(0.2, 0.018, glow, 0, 0.02, 0, 14); r2.rotation.x = Math.PI / 2; g.add(r2);
  return g;
}

// An altar: a stone block with a slab on top and a glow in the colour of its god.
export function makeAltar(align) {
  const g = new THREE.Group();
  const stone = mat(0x7a7480), slab = mat(0x9a92a0);
  g.add(box(0.7, 0.42, 0.5, stone, 0, 0.21, 0));
  g.add(box(0.82, 0.07, 0.6, slab, 0, 0.455, 0));
  const c = { lawful: 0xfff0b0, neutral: 0xc0c8d8, chaotic: 0xff4020 }[align] || 0xffffff;
  const glow = box(0.72, 0.02, 0.52, mat(c, { glow: c, glowI: 1.2 }), 0, 0.5, 0); g.add(glow);
  g.add(cyl(0.04, 0.05, 0.12, mat(0xe8e0c0), -0.25, 0.55, 0, 6)); g.add(ball(0.03, mat(0xffd070, { glow: 0xffa020, glowI: 2 }), -0.25, 0.63, 0));
  g.userData.glow = glow;
  return g;
}

// An opulent throne: gold frame, red cushions, a high back with two finials.
export function makeThrone() {
  const g = new THREE.Group();
  const au = mat(0xd8a830, { metal: 0.7, rough: 0.3 }), red = mat(0x9a1828, { rough: 0.8 });
  g.add(box(0.6, 0.12, 0.56, mat(0x5a4a40), 0, 0.06, 0));
  g.add(box(0.5, 0.3, 0.46, au, 0, 0.27, 0));
  g.add(box(0.42, 0.06, 0.38, red, 0, 0.45, 0.02));
  g.add(box(0.5, 0.62, 0.08, au, 0, 0.73, -0.2));
  g.add(box(0.38, 0.44, 0.03, red, 0, 0.74, -0.15));
  for (const s of [-1, 1]) { g.add(box(0.07, 0.2, 0.42, au, s * 0.25, 0.52, 0)); g.add(ball(0.05, au, s * 0.21, 1.08, -0.2)); }
  g.add(ball(0.04, mat(0x40c0ff, { glow: 0x2060a0, rough: 0.2 }), 0, 1.0, -0.15));
  return g;
}
// A kitchen sink: a white basin on a cabinet, with a bent tap.
export function makeSink() {
  const g = new THREE.Group();
  const wood = mat(0x7a5a3a), enamel = mat(0xe8ecf0, { rough: 0.35 }), steel = mat(0xaab0b8, { metal: 0.8, rough: 0.3 });
  g.add(box(0.62, 0.34, 0.46, wood, 0, 0.17, 0));
  g.add(box(0.7, 0.07, 0.54, enamel, 0, 0.375, 0));
  g.add(box(0.46, 0.02, 0.3, mat(0x5a6876, { rough: 0.3 }), 0, 0.412, 0.03));
  g.add(cyl(0.018, 0.018, 0.2, steel, 0, 0.5, -0.2, 6));
  g.add(box(0.03, 0.03, 0.16, steel, 0, 0.6, -0.13));
  for (const sx of [-1, 1]) g.add(ball(0.028, steel, sx * 0.09, 0.43, -0.2));
  return g;
}
// A grave: a mound of earth and a rounded headstone.
export function makeGrave() {
  const g = new THREE.Group();
  const stone = mat(0x8a8690), earth = mat(0x5a4630);
  const mound = ball(0.3, earth, 0, 0, 0.08); mound.scale.set(0.95, 0.3, 1.35); g.add(mound);
  g.add(box(0.36, 0.34, 0.09, stone, 0, 0.17, -0.33));
  const top = cyl(0.18, 0.18, 0.09, stone, 0, 0.34, -0.33, 10); top.rotation.x = Math.PI / 2; g.add(top);
  g.add(box(0.2, 0.025, 0.095, mat(0x55525c), 0, 0.3, -0.33));
  g.add(box(0.2, 0.025, 0.095, mat(0x55525c), 0, 0.22, -0.33));
  return g;
}

// A stone fountain: a round basin of glowing water, a pillar and a spout.
export function makeFountain() {
  const g = new THREE.Group();
  const stone = mat(0x6e6874), rim = mat(0x8a8290);
  g.add(cyl(0.44, 0.48, 0.18, stone, 0, 0.09, 0, 14));
  const r = torus(0.42, 0.05, rim, 0, 0.19, 0, 16); r.rotation.x = Math.PI / 2; g.add(r);
  const water = cyl(0.39, 0.39, 0.02, mat(0x2a7ad8, { glow: 0x1a5ab0, glowI: 0.8, rough: 0.2, metal: 0.3 }), 0, 0.17, 0, 14); g.add(water);
  g.add(cyl(0.07, 0.09, 0.42, rim, 0, 0.36, 0, 8));
  g.add(cyl(0.16, 0.08, 0.06, stone, 0, 0.58, 0, 10));
  const jet = ball(0.07, mat(0xbfe4ff, { glow: 0x7ac0ff, glowI: 1.4, opacity: 0.8 }), 0, 0.66, 0, 1); g.add(jet);
  g.userData.jet = jet; g.userData.water = water;
  return g;
}

// ----------------------------------------------------------------- traps --
export function makeTrap(kind) {
  const g = new THREE.Group();
  const metal = mat(0x9aa0a8, { metal: 0.8, rough: 0.35 }), wood = mat(0x6a4424), dark = mat(0x0c0806);
  switch (kind) {
    case "arrow trap": case "dart trap": {
      g.add(cyl(0.16, 0.16, 0.02, dark, 0, 0.01, 0, 8));
      for (const a of [0, 1.6, 3.2]) {
        const s = cyl(0.012, 0.012, 0.32, wood, Math.sin(a) * 0.05, 0.12, Math.cos(a) * 0.05, 4);
        s.rotation.set(0.5 * Math.cos(a), 0, 0.5 * Math.sin(a)); g.add(s);
        const tip = cone(0.025, 0.06, metal, Math.sin(a) * 0.12, 0.27, Math.cos(a) * 0.12, 4); tip.rotation.copy(s.rotation); g.add(tip);
      }
      if (kind === "dart trap") g.add(ball(0.03, mat(0x60c040), 0, 0.03, 0));
      break;
    }
    case "squeaky board": {
      const b = box(0.7, 0.04, 0.22, mat(0xa08050), 0, 0.02, 0); b.rotation.y = 0.4; b.rotation.z = 0.05; g.add(b);
      break;
    }
    case "bear trap": {
      for (const s of [-1, 1]) {
        const jaw = new THREE.Group(); jaw.position.set(0, 0.03, s * 0.02);
        jaw.add(box(0.5, 0.03, 0.04, metal, 0, 0, s * 0.12));
        for (let i = -2; i <= 2; i++) jaw.add(cone(0.025, 0.08, metal, i * 0.1, 0.05, s * 0.1, 3));
        jaw.rotation.x = s * 0.5; g.add(jaw);
      }
      g.add(cyl(0.08, 0.08, 0.02, metal, 0, 0.01, 0, 8));
      break;
    }
    case "pit": case "land mine": {
      if (kind === "pit") { g.add(cyl(0.4, 0.3, 0.03, dark, 0, 0.012, 0, 10)); for (let i = 0; i < 6; i++) { const a = i * 1.05; g.add(box(0.12, 0.05, 0.1, mat(0x4a3a2a), Math.sin(a) * 0.4, 0.02, Math.cos(a) * 0.4)); } }
      else { g.add(cyl(0.12, 0.15, 0.06, mat(0x5a5a4a, { metal: 0.6 }), 0, 0.03, 0, 10)); g.add(ball(0.025, mat(0xff2020, { glow: 0xff0000, glowI: 2 }), 0, 0.07, 0)); }
      break;
    }
    case "sleeping gas trap": {
      g.add(cyl(0.18, 0.18, 0.03, metal, 0, 0.015, 0, 8));
      for (let i = -1; i <= 1; i++) g.add(box(0.26, 0.035, 0.03, dark, 0, 0.02, i * 0.07));
      for (let i = 0; i < 3; i++) g.add(ball(0.06 + i * 0.02, mat(0xb090f0, { glow: 0x8060d0, glowI: 0.5 }), (i - 1) * 0.05, 0.12 + i * 0.1, 0));
      break;
    }
    case "teleport trap": case "magic trap": {
      const c = kind === "teleport trap" ? 0xd060ff : 0x60c0ff;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 20), mat(c, { glow: c, glowI: 2.5 }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; g.add(ring);
      for (let i = 0; i < 5; i++) { const a = i * 1.257; g.add(box(0.06, 0.01, 0.06, mat(c, { glow: c, glowI: 2 }), Math.sin(a) * 0.2, 0.015, Math.cos(a) * 0.2)); }
      g.userData.turn = true;
      break;
    }
    case "hole": {
      g.add(cyl(0.46, 0.46, 0.02, mat(0x030203), 0, 0.012, 0, 14));
      g.add(torus(0.46, 0.03, mat(0x3a322c, { rough: 1 }), 0, 0.02, 0, 14)).children.at(-1).rotation.x = Math.PI / 2;
      break;
    }
    case "trap door": {
      g.add(box(0.7, 0.03, 0.7, wood, 0, 0.015, 0));
      for (const z of [-0.2, 0, 0.2]) g.add(box(0.72, 0.035, 0.04, mat(0x4a2e16), 0, 0.02, z));
      g.add(ball(0.04, metal, 0.25, 0.04, 0));
      break;
    }
    case "fire trap": {
      g.add(cyl(0.3, 0.3, 0.02, mat(0x3a1a0a), 0, 0.01, 0, 10));
      for (let i = 0; i < 6; i++) { const a = i * 1.047; g.add(box(0.05, 0.012, 0.14, mat(0xff6020, { glow: 0xff4000, glowI: 2.5 }), Math.sin(a) * 0.2, 0.02, Math.cos(a) * 0.2)); }
      break;
    }
  }
  return g;
}
