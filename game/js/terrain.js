// The ground and the walls of a level: flagstones and coursed stone with painted surfaces,
// trodden earth, and the rock as one unbroken skin that rises from the cave floor.
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { WALL, CORRIDOR, WATER, LAVA, TREE, ICE, BRIDGE, DIR8 } from "./dungeon.js";
import { textures } from "./surfaces.js";

function hash(x, y, k = 0) { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, k) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, k), b = hash(x0 + 1, y0, k), c = hash(x0, y0 + 1, k), d = hash(x0 + 1, y0 + 1, k);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fb = (x, y, k) => vnoise(x, y, k) * 0.57 + vnoise(x * 2.1, y * 2.1, k + 1) * 0.29 + vnoise(x * 4.3, y * 4.3, k + 2) * 0.14;
const fb2 = (x, y, k) => vnoise(x, y, k) * 0.65 + vnoise(x * 2.1, y * 2.1, k + 1) * 0.35;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const WET = (t) => t === WATER || t === LAVA || t === ICE || t === BRIDGE;

// What the hero has seen, as a small picture (one dot a square) that the ground's materials
// read: unseen ground is not drawn, remembered ground is dim, and the edge between is soft.
export class Sight {
  constructor() { this.uniforms = { visMap: { value: null }, visSize: { value: new THREE.Vector2(1, 1) } }; this.of = null; this.made = new Map(); }
  // Follow a level: a new level starts unseen and fades in.
  watch(L) {
    if (this.of === L) return;
    this.of = L;
    if (!this.tex || this.tex.image.width !== L.w || this.tex.image.height !== L.h) {
      this.tex?.dispose();
      this.data = new Uint8Array(L.w * L.h * 4); this.cur = new Float32Array(L.w * L.h * 2);
      this.tex = new THREE.DataTexture(this.data, L.w, L.h, THREE.RGBAFormat);
      this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
      this.uniforms.visMap.value = this.tex; this.uniforms.visSize.value.set(L.w, L.h);
    }
    this.cur.fill(0); this.data.fill(0); this.tex.needsUpdate = true;
  }
  step(dt) {
    const L = this.of; if (!L) return;
    const k = Math.min(1, dt * 9), cur = this.cur, data = this.data; let dirty = false;
    for (let i = 0, n = L.w * L.h; i < n; i++) {
      const lit = L.lit[i] ? 1 : 0, seen = lit || L.seen[i] ? 1 : 0;
      if (cur[i * 2] !== seen) { cur[i * 2] = Math.abs(seen - cur[i * 2]) < 0.02 ? seen : cur[i * 2] + (seen - cur[i * 2]) * k; data[i * 4] = cur[i * 2] * 255; dirty = true; }
      if (cur[i * 2 + 1] !== lit) { cur[i * 2 + 1] = Math.abs(lit - cur[i * 2 + 1]) < 0.02 ? lit : cur[i * 2 + 1] + (lit - cur[i * 2 + 1]) * k; data[i * 4 + 1] = cur[i * 2 + 1] * 255; dirty = true; }
    }
    if (dirty) this.tex.needsUpdate = true;
  }
  // A stone material that shows only what has been seen. Its shapes carry a `tile` for every corner.
  material(o) {
    const key = JSON.stringify(o); if (this.made.has(key)) return this.made.get(key);
    const t = textures();
    const m = new THREE.MeshStandardMaterial({ color: o.color ?? 0xffffff, roughness: o.rough ?? 0.92, metalness: 0, vertexColors: !!o.vc, map: t[o.map].map, bumpMap: t[o.map].bump, bumpScale: o.depth ?? 0.03 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.visMap = this.uniforms.visMap; sh.uniforms.visSize = this.uniforms.visSize;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 tile;\nvarying vec2 vTile;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvTile = tile;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D visMap;\nuniform vec2 visSize;\nvarying vec2 vTile;")
        .replace("#include <color_fragment>", "#include <color_fragment>\nvec4 visT = texture2D( visMap, ( vTile + 0.5 ) / visSize );\nfloat seenK = smoothstep( 0.5, 0.92, visT.r );\nif ( seenK < 0.004 ) discard;\ndiffuseColor.rgb *= seenK * mix( vec3( 0.28, 0.3, 0.42 ), vec3( 1.0 ), visT.g );");
    };
    m.customProgramCacheKey = () => "sight";
    if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1; }
    this.made.set(key, m);
    return m;
  }
}

// Flat faces, each with its own corners, wound to face the way `n` points.
class Faces {
  constructor() { this.p = []; this.u = []; this.t = []; this.i = []; this.c = []; }
  quad(c, uv, n, tile = null, shade = null) {
    const a = [c[1][0] - c[0][0], c[1][1] - c[0][1], c[1][2] - c[0][2]], b = [c[2][0] - c[0][0], c[2][1] - c[0][1], c[2][2] - c[0][2]];
    const flip = (a[1] * b[2] - a[2] * b[1]) * n[0] + (a[2] * b[0] - a[0] * b[2]) * n[1] + (a[0] * b[1] - a[1] * b[0]) * n[2] < 0, o = this.p.length / 3;
    for (let k = 0; k < 4; k++) { this.p.push(c[k][0], c[k][1], c[k][2]); this.u.push(uv[k][0], uv[k][1]); this.t.push(tile ? tile[0] : c[k][0], tile ? tile[1] : c[k][2]); const l = shade ? shade(c[k][0], c[k][2]) : 1; this.c.push(l, l, l); }
    if (flip) this.i.push(o, o + 2, o + 1, o, o + 3, o + 2); else this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  mesh(material, cast = true) {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute("tile", new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.castShadow = cast; m.receiveShadow = true; return m;
  }
}

// What a level's ground is made of, so the view can tell when it must be drawn again.
export function terrainKey(L) {
  let h = 2166136261;
  for (let k = 0; k < L.tiles.length; k++) { const r = L.roomOf[k] >= 0 ? L.rooms[L.roomOf[k]] : null; h = Math.imul(h ^ (L.tiles[k] + (L.wallOf[k] >= 0 ? 32 : 0) + (r && r.cave ? 64 : 0)), 16777619); }
  return h;
}

// Build the meshes. Returns them with the loose stones and stalagmites (for the view to show
// square by square, as it does doors and trees).
export function buildTerrain(L, sight) {
  const W = L.w, H = L.h, R = 8;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const tileAt = (x, y) => (inb(x, y) ? L.tiles[L.idx(x, y)] : WALL);
  const open = (x, y) => tileAt(x, y) !== WALL;
  const masonry = (x, y) => inb(x, y) && L.tiles[L.idx(x, y)] === WALL && L.wallOf[L.idx(x, y)] >= 0;
  const cut = (x, y) => open(x, y - 1) || open(x - 1, y - 1) || open(x + 1, y - 1);   // seen from behind: keep low
  const caveFloor = (x, y) => { const r = L.rooms[L.roomOf[L.idx(x, y)]]; return !!r && r.cave; };
  const slab = [], gravel = [], wet = [], walls = [], rock = [];
  const built = new Uint8Array(W * H);    // masonry that is drawn
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = tileAt(x, y);
    if (t === WALL) { if (!DIR8.some(([dx, dy]) => open(x + dx, y + dy))) continue; if (masonry(x, y)) { walls.push([x, y]); built[L.idx(x, y)] = 1; } else rock.push([x, y]); }
    else if (WET(t)) wet.push([x, y]);
    else (t === CORRIDOR || t === TREE || caveFloor(x, y) ? gravel : slab).push([x, y]);
  }
  const meshes = [], floor = new Faces(), sides = new Faces(), tops = new Faces(), dirt = new Faces();
  const UP = [0, 1, 0];
  // no floor is evenly worn: broad lighter and darker patches, the same on both sides of every joint
  const worn = (wx, wz) => 0.74 + 0.52 * fb(wx * 0.31 + 3, wz * 0.31, 30), trodden = (wx, wz) => 0.66 + 0.68 * fb(wx * 0.37, wz * 0.37 + 5, 33);
  // rooms: flagstones, two squares by two to a picture
  for (const [x, y] of slab) floor.quad([[x - 0.5, 0, y - 0.5], [x + 0.5, 0, y - 0.5], [x + 0.5, 0, y + 0.5], [x - 0.5, 0, y + 0.5]], [[x / 2, y / 2], [(x + 1) / 2, y / 2], [(x + 1) / 2, (y + 1) / 2], [x / 2, (y + 1) / 2]], UP, null, worn);
  // room walls: coursed stone on every face that shows, cap stones on top
  const high = (x, y) => (cut(x, y) ? 0.32 : 1.28);
  for (const [x, y] of walls) {
    const h = high(x, y), tile = [x, y];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = y + dz, nh = inb(nx, nz) && built[L.idx(nx, nz)] ? high(nx, nz) : 0;
      if (nh >= h || !inb(nx, nz)) continue;
      const c = dx ? [[x + dx * 0.5, nh, y - 0.5], [x + dx * 0.5, nh, y + 0.5], [x + dx * 0.5, h, y + 0.5], [x + dx * 0.5, h, y - 0.5]] : [[x - 0.5, nh, y + dz * 0.5], [x + 0.5, nh, y + dz * 0.5], [x + 0.5, h, y + dz * 0.5], [x - 0.5, h, y + dz * 0.5]];
      sides.quad(c, c.map(([px, py, pz]) => [(dx ? pz : px) / 2 + (dx ? 0.37 : 0), py / 1.28]), [dx, 0, dz], tile);
    }
    // cap stones, laid the way the wall runs
    const along = (inb(x - 1, y) && built[L.idx(x - 1, y)]) || (inb(x + 1, y) && built[L.idx(x + 1, y)]), cap = (px, pz) => (along ? [px / 2 + 0.13, pz * 0.5 + 0.11] : [pz / 2 + 0.13, px * 0.5 + 0.11]);
    tops.quad([[x - 0.5, h, y - 0.5], [x + 0.5, h, y - 0.5], [x + 0.5, h, y + 0.5], [x - 0.5, h, y + 0.5]], [cap(x - 0.5, y - 0.5), cap(x + 0.5, y - 0.5), cap(x + 0.5, y + 0.5), cap(x - 0.5, y + 0.5)], UP, tile);
  }
  // corridors and caves: trodden earth, running a little way in under the rock
  for (const [x, y] of gravel) {
    const x0 = x - 0.5 - (open(x - 1, y) ? 0 : 0.5), x1 = x + 0.5 + (open(x + 1, y) ? 0 : 0.5), z0 = y - 0.5 - (open(x, y - 1) ? 0 : 0.5), z1 = y + 0.5 + (open(x, y + 1) ? 0 : 0.5);
    dirt.quad([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], [[x0 / 2.3, z0 / 2.3], [x1 / 2.3, z0 / 2.3], [x1 / 2.3, z1 / 2.3], [x0 / 2.3, z1 / 2.3]], UP, null, trodden);
  }
  meshes.push(floor.mesh(sight.material({ map: "flags", depth: 0.03, rough: 0.86, vc: true }), false));
  meshes.push(sides.mesh(sight.material({ map: "masonry", depth: 0.045 })));
  meshes.push(tops.mesh(sight.material({ map: "masonry", depth: 0.03, color: 0x9a948c, rough: 0.97 })));
  meshes.push(dirt.mesh(sight.material({ map: "earth", depth: 0.025, color: 0xb9a992, rough: 1, offset: true, vc: true }), false));

  // ---- the rock ----
  // How far a point is from open ground (looking two squares round), and from a dry bank when in water.
  const fromOpen = (wx, wz) => {
    const cx = Math.round(wx), cz = Math.round(wz); let q = 81;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (open(cx + i, cz + j)) { const dx = Math.max(Math.abs(wx - cx - i) - 0.5, 0), dz = Math.max(Math.abs(wz - cz - j) - 0.5, 0), d = dx * dx + dz * dz; if (d < q) q = d; }
    return Math.sqrt(q);
  };
  const fromBank = (wx, wz) => {
    const cx = Math.round(wx), cz = Math.round(wz); let q = 4;
    if (!WET(tileAt(cx, cz))) return 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!WET(tileAt(cx + i, cz + j))) { const dx = Math.max(Math.abs(wx - cx - i) - 0.5, 0), dz = Math.max(Math.abs(wz - cz - j) - 0.5, 0), d = dx * dx + dz * dz; if (d < q) q = d; }
    return Math.sqrt(q);
  };
  // rock in front of open ground stays low, so it never hides the hero
  const tallOf = new Float32Array((W + 2) * (H + 2)).fill(-1);
  const tall = (x, y) => {
    const k = (y + 1) * (W + 2) + x + 1; let v = tallOf[k];
    if (v < 0) {
      v = 1.15 + hash(x, y, 5) * 0.55;
      scan: for (let j = 1; j <= 3; j++) for (let i = -1; i <= 1; i++) if (open(x + i, y - j)) { v = [0.36, 0.52, 0.82][j - 1]; break scan; }
      tallOf[k] = v;
    }
    return v;
  };
  const ground = (wx, wz) => {
    const d0 = fromOpen(wx, wz), d = Math.max(0, d0 - 0.02 - smooth(0.3, 0.75, fb(wx * 1.5, wz * 1.5, 1)) * 0.42), rise = smooth(0, 0.5, d);
    if (rise <= 0) { const b = fromBank(wx, wz); return { y: -0.04 - smooth(0, 0.5, b) * 0.42, rise, bank: b }; }
    const x0 = Math.max(-1, Math.min(W - 1, Math.floor(wx))), z0 = Math.max(-1, Math.min(H - 1, Math.floor(wz))), fx = Math.max(0, Math.min(1, wx - x0)), fz = Math.max(0, Math.min(1, wz - z0));
    const T = (tall(x0, z0) * (1 - fx) + tall(x0 + 1, z0) * fx) * (1 - fz) + (tall(x0, z0 + 1) * (1 - fx) + tall(x0 + 1, z0 + 1) * fx) * fz;
    let y = T * Math.pow(rise, 0.75) * (0.3 + 1.4 * fb(wx * 1.7 + 9, wz * 1.7, 2)) + rise * ((fb2(wx * 5, wz * 5, 3) - 0.5) * 0.22 + (fb2(wx * 2.9, wz * 2.9, 20) - 0.5) * 0.3);
    // rock breaks along its beds: pull the surface toward ledges with steep faces between them
    const o = (fb2(wx * 1.3, wz * 1.3, 14) - 0.5) * 1.6, q = y / 0.2 + o, fl = Math.floor(q), ledge = (fl + smooth(0.3, 0.7, q - fl) - o) * 0.2;
    y += (ledge - y) * 0.75 * rise * smooth(0.4, 1.0, T);
    return { y: Math.max(y, rise * 0.06) - (1 - rise) * 0.04, rise };
  };
  {
    const VW = W * R + 1, ids = new Int32Array(VW * (H * R + 1)).fill(-1), pos = [], col = [], uv = [], tl = [], idx = [], up = [];
    const vert = (ix, iz) => {
      const key = iz * VW + ix; let id = ids[key];
      if (id < 0) {
        const wx = ix / R - 0.5, wz = iz / R - 0.5, g = ground(wx, wz), push = g.rise * 0.26;
        id = ids[key] = pos.length / 3; up.push(g.rise > 0 ? 1 : 0);
        if (push > 0) pos.push(wx + (fb2(wx * 2.3, wz * 2.3, 6) - 0.5) * push, g.y, wz + (fb2(wx * 2.3, wz * 2.3, 8) - 0.5) * push); else pos.push(wx, g.y, wz);
        uv.push((wx + g.y * 0.55) / 1.15, (wz + g.y * 0.55) / 1.15); tl.push(wx, wz);
        const l = g.rise > 0 ? (0.34 + 0.26 * (fb2(wx * 1.1, wz * 1.1, 12) - 0.5)) * (0.9 + 0.14 * Math.sin(g.y * 13 + vnoise(wx, wz, 10) * 5)) * (0.55 + 0.45 * smooth(0, 0.4, g.rise)) : 0.17;
        // a shore of wet earth, darker the deeper it goes
        if (g.rise <= 0) { const w = 0.44 * (1 - 0.6 * smooth(0.05, 0.3, g.bank)); col.push(w, w * 0.86, w * 0.7); } else col.push(l, l * 0.97, l * 0.94);
      }
      return id;
    };
    // the rock, the bed under water, and the foot of the rock where it runs out onto the earth
    // (not the flat ground under the earth itself: nothing of it would show)
    const cells = (list, all) => {
      for (const [x, y] of list) for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
        const a = vert(x * R + i, y * R + j), b = vert(x * R + i + 1, y * R + j), c = vert(x * R + i + 1, y * R + j + 1), d = vert(x * R + i, y * R + j + 1);
        if (all || up[a] || up[b] || up[c] || up[d]) idx.push(a, d, c, a, c, b);
      }
    };
    // of water, lava and ice only the shore: the squares that touch dry ground
    const shore = wet.filter(([x, y]) => DIR8.some(([dx, dy]) => !WET(tileAt(x + dx, y + dy))));
    cells(rock, true); cells(shore, true); cells(gravel, false);
    if (idx.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("tile", new THREE.Float32BufferAttribute(tl, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, sight.material({ map: "rock", depth: 0.09, vc: true, rough: 0.95 })); m.castShadow = m.receiveShadow = true; meshes.push(m);
    }
  }
  // loose stones where rock meets floor, and stalagmites along the edges of caves
  const stones = [], spikes = [], tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3();
  for (const [x, y] of rock) for (let k = 0; k < 3; k++) {
    if (hash(x, y, 60 + k) > 0.5) continue;
    const wx = x + hash(x, y, 63 + k) - 0.5, wz = y + hash(x, y, 66 + k) - 0.5, g = ground(wx, wz);
    if (g.rise < 0.02 || g.rise > 0.3 || fromOpen(wx, wz) < 0.06) continue;
    const s = 0.035 + hash(x, y, 69 + k) ** 2 * 0.1, l = 0.5 + hash(x, y, 72 + k) * 0.2;
    stones.push({ tile: [x, y], m: new THREE.Matrix4().compose(tmpP.set(wx, Math.max(g.y, 0) + s * 0.25, wz), tmpQ.setFromEuler(tmpE.set(hash(x, y, 75 + k) * 0.5, hash(x, y, 78 + k) * 6.3, 0)), tmpS.set(s, s, s)), c: new THREE.Color(l, l * 0.96, l * 0.9), kind: k });
  }
  for (const [x, y] of gravel) {
    if (!caveFloor(x, y) || hash(x, y, 81) > 0.07) continue;
    const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => !open(x + dx, y + dz));
    if (!side.length) continue;
    const [dx, dz] = side[Math.floor(hash(x, y, 82) * side.length)], wx = x + dx * 0.44 + (hash(x, y, 83) - 0.5) * 0.3 * Math.abs(dz), wz = y + dz * 0.44 + (hash(x, y, 84) - 0.5) * 0.3 * Math.abs(dx), s = 0.35 + hash(x, y, 85) * 0.45, l = 0.5 + hash(x, y, 86) * 0.15;
    spikes.push({ tile: [x, y], m: new THREE.Matrix4().compose(tmpP.set(wx, Math.max(0, ground(wx, wz).y) - 0.03, wz), tmpQ.setFromEuler(tmpE.set(0, hash(x, y, 87) * 6.3, 0)), tmpS.set(s, s, s)), c: new THREE.Color(l, l * 0.95, l * 0.88) });
  }
  return { meshes: meshes.filter(Boolean), stones, spikes };
}

// A loose stone and a stalagmite, for the view's instanced parts.
export function stoneGeometry(seed) {
  let g = new THREE.IcosahedronGeometry(1, 2); g.deleteAttribute("normal"); g.deleteAttribute("uv"); g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3(), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    v.multiplyScalar(0.72 + 0.5 * fb(v.x * 1.3 + seed * 7, v.y * 1.3 + v.z * 1.9, seed));
    p.setXYZ(i, v.x, v.y * 0.7, v.z); uv[i * 2] = v.x * 0.5 + v.y * 0.3; uv[i * 2 + 1] = v.z * 0.5 + v.y * 0.3;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}
export function spikeGeometry() {
  const pts = []; for (let i = 0; i <= 10; i++) { const k = i / 10; pts.push(new THREE.Vector2(Math.max(0.0005, 0.2 * Math.pow(1 - k, 1.5) + 0.008 * (1 - k)), k)); }
  const g = new THREE.LatheGeometry(pts, 10), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + (fb(Math.cos(a) * 1.7 + 3, p.getY(i) * 6 + Math.sin(a) * 1.7, 3) - 0.5) * 0.5; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals();
  return g;
}
