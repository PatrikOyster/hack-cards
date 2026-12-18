// Surfaces: stone, masonry, flagstones, earth, cloth, grain. Every texture is painted here,
// pixel by pixel, the first time it is asked for. Nothing is loaded from a file.
import * as THREE from "three";

const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Noise that repeats across the square, so a texture can be laid edge to edge.
function tile(n, seed) {
  const r = rng(seed), a = new Float32Array(n * n).map(() => r());
  return (u, v) => {
    const x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const i0 = ((x0 % n) + n) % n, i1 = (i0 + 1) % n, j0 = ((y0 % n) + n) % n, j1 = (j0 + 1) % n;
    const p = a[j0 * n + i0], q = a[j0 * n + i1], s = a[j1 * n + i0], t = a[j1 * n + i1];
    return p + (q - p) * sx + (s - p) * sy + (p - q - s + t) * sx * sy;
  };
}
function fbm(seed, base = 4, oct = 5) {
  const layers = []; for (let o = 0; o < oct; o++) layers.push(tile(base << o, seed + o * 17));
  return (u, v) => { let s = 0, amp = 0.5, tot = 0; for (const l of layers) { s += l(u, v) * amp; tot += amp; amp *= 0.5; } return s / tot; };
}
// Paint a colour picture and a height picture from one function of (u, v).
function paint(w, h, fn) {
  const mk = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const cc = mk(), cb = mk(), xc = cc.getContext("2d"), xb = cb.getContext("2d"), ic = xc.createImageData(w, h), ib = xb.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const [r, g, b, ht] = fn((x + 0.5) / w, 1 - (y + 0.5) / h);
    ic.data[i] = r * 255; ic.data[i + 1] = g * 255; ic.data[i + 2] = b * 255; ic.data[i + 3] = 255;
    ib.data[i] = ib.data[i + 1] = ib.data[i + 2] = ht * 255; ib.data[i + 3] = 255;
  }
  xc.putImageData(ic, 0, 0); xb.putImageData(ib, 0, 0);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: tex(cc, true), bump: tex(cb, false) };
}

function rock() {
  const big = fbm(11, 3, 6), vein = fbm(23, 6, 4), fine = fbm(31, 24, 3);
  return paint(256, 256, (u, v) => {
    const n = big(u, v), crack = smooth(0.012, 0.0, Math.abs(vein(u, v) - 0.5)) * smooth(0.45, 0.6, big(u + 0.5, v + 0.3)), l = (0.6 + (n - 0.5) * 0.7 + (fine(u, v) - 0.5) * 0.35) * (1 - crack * 0.3);
    return [l, l * 0.975, l * 0.94, 0.25 + n * 0.5 + (fine(u, v) - 0.5) * 0.5 - crack * 0.3];
  });
}
// Masonry: the picture is 2 m wide and 1.28 m high, four courses of stones of uneven length.
function masonry() {
  const r = rng(77), rough = fbm(41, 6, 5), fine = fbm(43, 40, 3), stain = fbm(47, 2, 4), courses = [];
  for (let c = 0; c < 4; c++) {
    const cuts = []; let u = r() * 0.2;
    while (u < 1) { cuts.push(u); u += 0.16 + r() * 0.2; }
    if (1 - cuts[cuts.length - 1] + cuts[0] < 0.1) cuts.pop();
    courses.push(cuts.map((a) => ({ a, tone: 0.78 + r() * 0.42, warm: r() * 0.07, chip: r() < 0.25 })));
  }
  return paint(512, 512, (u, v) => {
    const c = Math.min(3, Math.floor(v * 4)), fv = v * 4 - c, row = courses[c];
    let k = row.length - 1; for (let i = 0; i < row.length; i++) if (row[i].a <= u) k = i; else break;
    const b = row[k], next = row[(k + 1) % row.length].a, from = u >= b.a ? u - b.a : u + 1 - b.a, to = next > u ? next - u : next + 1 - u;
    const n = rough(u, v), f = fine(u, v), d = Math.min(Math.min(from, to) * 2, Math.min(fv, 1 - fv) * 0.32) - (n - 0.5) * 0.016;
    const damp = 1 - 0.4 * smooth(0.3, 0.0, v + (stain(u, v) - 0.5) * 0.25), moss = smooth(0.13, 0.02, v + (n - 0.5) * 0.2) * 0.5;
    if (d < 0.011) { const m = 0.2 + f * 0.1; return [m * damp, m * 0.93 * damp, m * 0.84 * damp, 0.12 + f * 0.1]; }
    const edge = smooth(0.011, 0.045, d), chip = b.chip ? smooth(0.62, 0.7, rough(u + 0.37, v + 0.11)) : 0;
    const l = (0.5 + (n - 0.5) * 0.5 + (f - 0.5) * 0.2) * b.tone * (0.82 + 0.18 * edge) * (1 - chip * 0.25) * damp * (0.85 + 0.3 * stain(u, v));
    return [l * (1 + b.warm) * (1 - moss * 0.3), l * 0.955 * (1 + moss * 0.1), l * (0.88 - b.warm) * (1 - moss * 0.45), 0.45 + edge * 0.35 + (n - 0.5) * 0.3 + (f - 0.5) * 0.12 - chip * 0.25];
  });
}
// Flagstones: the picture covers two squares by two; most squares are one stone, some are two.
function flags() {
  const r = rng(5), rough = fbm(53, 5, 5), fine = fbm(59, 40, 3), stain = fbm(61, 2, 4), vein = fbm(67, 5, 4), rects = [];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const split = r() < 0.4, alongX = r() < 0.5, s = 0.38 + r() * 0.24, stone = (x0, y0, x1, y1) => rects.push({ x0, y0, x1, y1, tone: 0.8 + r() * 0.36, warm: r() * 0.06, crack: r() < 0.15 });
    if (!split) stone(i, j, i + 1, j + 1); else if (alongX) { stone(i, j, i + s, j + 1); stone(i + s, j, i + 1, j + 1); } else { stone(i, j, i + 1, j + s); stone(i, j + s, i + 1, j + 1); }
  }
  return paint(512, 512, (u, v) => {
    const x = u * 2, y = v * 2, q = rects.find((k) => x >= k.x0 && x < k.x1 && y >= k.y0 && y < k.y1) || rects[0];
    const n = rough(u, v), f = fine(u, v), d = Math.min(x - q.x0, q.x1 - x, y - q.y0, q.y1 - y) - (n - 0.5) * 0.02;
    if (d < 0.013) { const m = 0.14 + f * 0.08; return [m, m * 0.9, m * 0.76, 0.1 + f * 0.1]; }
    const edge = smooth(0.013, 0.07, d), crack = q.crack ? smooth(0.007, 0.0, Math.abs(vein(u, v) - 0.5)) * edge * smooth(0.5, 0.58, rough(u + 0.3, v + 0.6)) : 0, worn = smooth(0.1, 0.4, d);
    const l = (0.46 + (n - 0.5) * 0.42 + (f - 0.5) * 0.16) * q.tone * (0.8 + 0.2 * edge) * (0.82 + 0.36 * stain(u, v)) * (1 - crack * 0.6) * (1 + worn * 0.06);
    return [l * (1 + q.warm), l * 0.96, l * (0.9 - q.warm), 0.5 + edge * 0.3 + (n - 0.5) * 0.22 * (1 - worn * 0.5) + (f - 0.5) * 0.1 - crack * 0.4];
  });
}
function earth() {
  const big = fbm(71, 4, 5), fine = fbm(73, 40, 3), peb = fbm(79, 36, 2);
  return paint(256, 256, (u, v) => {
    const n = big(u, v), f = fine(u, v), p = smooth(0.68, 0.74, peb(u, v)) * 0.6, l = 0.5 + (n - 0.5) * 0.45 + (f - 0.5) * 0.35;
    return [l * (1 - p) + 0.58 * p, l * 0.93 * (1 - p) + 0.57 * p, l * 0.82 * (1 - p) + 0.55 * p, 0.3 + n * 0.25 + (f - 0.5) * 0.45 + p * 0.3];
  });
}
const bumpOnly = (w, h, fn) => paint(w, h, (u, v) => { const k = fn(u, v); return [k, k, k, k]; }).bump;
// The glow of a flame, for a sprite.
function flame() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 128;
  const x = c.getContext("2d");
  for (const [cy, rx, ry, stops] of [[84, 30, 62, [[0, "rgba(255,150,40,0.75)"], [0.5, "rgba(255,90,10,0.3)"], [1, "rgba(255,60,0,0)"]]], [92, 17, 40, [[0, "rgba(255,235,150,1)"], [0.6, "rgba(255,180,60,0.55)"], [1, "rgba(255,140,30,0)"]]], [100, 8, 18, [[0, "rgba(255,255,235,1)"], [1, "rgba(255,240,170,0)"]]]]) {
    x.save(); x.translate(32, cy); x.scale(rx / 32, ry / 32);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 32); for (const [o, col] of stops) g.addColorStop(o, col);
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 32, 0, 7); x.fill(); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// A smudge of soot, for the wall above a torch.
function soot() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d"), g = x.createRadialGradient(32, 46, 2, 32, 40, 30);
  g.addColorStop(0, "rgba(0,0,0,0.8)"); g.addColorStop(0.5, "rgba(0,0,0,0.4)"); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
// An iris as seen on a cap of a sphere: the pupil at the top of the picture, the rim at the bottom.
function iris() {
  const fibre = tile(64, 91), blot = fbm(93, 6, 3);
  return paint(256, 128, (u, v) => {
    const r = 1 - v, f = fibre(u, r * 0.12), b = blot(u, r);
    if (r < 0.3) return [0.01, 0.01, 0.012, 0.5];
    if (r > 0.8) { const w = smooth(0.8, 0.9, r), k = 0.12 + w * 0.68; return [k, k * 0.95, k * 0.88, 0.5]; }
    const t = (r - 0.3) / 0.5, ring = smooth(0.0, 0.15, t) * (1 - 0.6 * smooth(0.8, 1, t)), l = (0.35 + f * 0.5) * ring;
    return [l * (0.3 + 0.5 * smooth(0.35, 0.0, t) + b * 0.15), l * (0.5 + 0.2 * b), l * 0.82, 0.5];
  }).map;
}
// The white of an eye, with fine blood vessels.
function sclera() {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const x = c.getContext("2d"), r = rng(3);
  x.fillStyle = "#d9cfc0"; x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 70; i++) {
    let px = r() * 512, py = r() * 256, a = r() * 7; x.strokeStyle = `rgba(150,30,25,${0.12 + r() * 0.3})`; x.lineWidth = 0.5 + r() * 1.2; x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 1.2; px += Math.cos(a) * 7; py += Math.sin(a) * 5; x.lineTo(px, py); }
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

let ENV = null;
const MAKERS = {
  rock, masonry, flags, earth, flame, soot, iris, sclera,
  weave: () => { const weaveN = fbm(83, 16, 2); return bumpOnly(64, 64, (u, v) => { const fu = (u * 8) % 1, fv = (v * 8) % 1, over = (Math.floor(u * 8) + Math.floor(v * 8)) % 2; return 0.35 + 0.5 * (over ? Math.sin(Math.PI * fu) : Math.sin(Math.PI * fv)) + (weaveN(u, v) - 0.5) * 0.3; }); },
  grain: () => { const grainN = fbm(87, 24, 4); return bumpOnly(128, 128, (u, v) => grainN(u, v)); },
  streak: () => { const streakN = tile(64, 89), streakM = tile(16, 97); return bumpOnly(128, 128, (u, v) => 0.5 + (streakN(u, v * 0.06) - 0.5) * 0.9 + (streakM(u, v * 0.3) - 0.5) * 0.4); },
};
const made = {}, LAZY = new Proxy({}, { get: (_, k) => (made[k] ??= MAKERS[k]()) });
export function textures() { return LAZY; }
// What polished metal and wet stone mirror: a dark vault with one warm light in it.
export function environment(renderer) {
  if (ENV) return ENV;
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 24, 12), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 10, k = y > 0 ? 0.05 + 0.1 * (1 - y) : 0.05 * (1 + y); col[i * 3] = k * 1.3; col[i * 3 + 1] = k * 1.05; col[i * 3 + 2] = k * 0.9; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5.5, 2.6) })); glow.position.set(4, 5, 5); s.add(glow);
  const pm = new THREE.PMREMGenerator(renderer); ENV = pm.fromScene(s, 0.03).texture; pm.dispose();
  return ENV;
}
// One material for each kind of surface, smooth shaded, made once.
const cache = new Map();
export function surf(color, o = {}) {
  const key = color + JSON.stringify(o);
  let m = cache.get(key);
  if (!m) {
    const t = textures();
    m = new THREE.MeshStandardMaterial({
      color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, flatShading: !!o.flat, vertexColors: !!o.vc, side: o.both ? THREE.DoubleSide : THREE.FrontSide,
      map: o.map ? (t[o.map].map || t[o.map]) : null, bumpMap: o.bump ? (t[o.bump].bump || t[o.bump]) : null, bumpScale: o.depth ?? 0.01,
      envMap: o.shine ? ENV : null, envMapIntensity: o.shine || 0, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, depthWrite: o.opacity === undefined,
    });
    cache.set(key, m);
  }
  return m;
}
