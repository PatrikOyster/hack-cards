// Cave levels (cellular automata) and field of view (recursive shadowcasting).
import { rand, rn } from "./data.js";

export const WALL = 0, FLOOR = 1, STAIRS = 2;
export const W = 46, H = 30;

export const DIRS = {
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  q: [-1, -1], e: [1, -1], z: [-1, 1], x: [1, 1],
};
export const DIR8 = Object.values(DIRS);

export class Level {
  constructor(depth) {
    this.depth = depth;
    this.w = W; this.h = H;
    this.tiles = new Uint8Array(W * H);
    this.seen = new Uint8Array(W * H);   // explored
    this.lit = new Uint8Array(W * H);    // visible this turn
    this.items = [];                     // { x, y, item }
    this.monsters = [];
    this.gold = [];                      // { x, y, amount }
    generate(this);
  }
  idx(x, y) { return y * this.w + x; }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  tile(x, y) { return this.in(x, y) ? this.tiles[y * this.w + x] : WALL; }
  open(x, y) { return this.tile(x, y) !== WALL; }
  monsterAt(x, y) { return this.monsters.find((m) => m.x === x && m.y === y && m.hp > 0); }
  itemsAt(x, y) { return this.items.filter((i) => i.x === x && i.y === y); }
  // Diagonal steps may not squeeze between two rock corners.
  canStep(x, y, dx, dy) {
    if (!this.open(x + dx, y + dy)) return false;
    if (dx && dy && !this.open(x + dx, y) && !this.open(x, y + dy)) return false;
    return true;
  }
  randomFloor(pred = () => true) {
    for (let n = 0; n < 5000; n++) {
      const x = rn(this.w), y = rn(this.h);
      if (this.tile(x, y) === FLOOR && pred(x, y)) return [x, y];
    }
    return this.start;
  }
  // Breadth-first distances from (x, y) over open tiles.
  distances(x, y) {
    const d = new Int32Array(this.w * this.h).fill(-1);
    const q = [[x, y]]; d[this.idx(x, y)] = 0;
    for (let h = 0; h < q.length; h++) {
      const [cx, cy] = q[h];
      for (const [dx, dy] of DIR8) {
        const nx = cx + dx, ny = cy + dy;
        if (!this.canStep(cx, cy, dx, dy)) continue;
        const k = this.idx(nx, ny);
        if (d[k] < 0) { d[k] = d[this.idx(cx, cy)] + 1; q.push([nx, ny]); }
      }
    }
    return d;
  }
}

function generate(L) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const t = L.tiles;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const edge = x < 1 || y < 1 || x >= L.w - 1 || y >= L.h - 1;
      t[L.idx(x, y)] = edge || rand() < 0.45 ? WALL : FLOOR;
    }
    const step = (birthAlone) => {
      const n = new Uint8Array(t);
      for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) {
        let walls = 0, walls2 = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const w = L.tile(x + dx, y + dy) === WALL ? 1 : 0;
          if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) walls += w;
          walls2 += w;
        }
        n[L.idx(x, y)] = walls >= 5 || (birthAlone && walls2 <= 2) ? WALL : FLOOR;
      }
      t.set(n);
    };
    for (let i = 0; i < 4; i++) step(true);
    for (let i = 0; i < 3; i++) step(false);

    // keep the largest connected cave
    const region = new Int32Array(L.w * L.h).fill(-1);
    let best = -1, bestSize = 0, id = 0;
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      if (t[L.idx(x, y)] !== FLOOR || region[L.idx(x, y)] >= 0) continue;
      const q = [[x, y]]; region[L.idx(x, y)] = id;
      for (let h = 0; h < q.length; h++) {
        const [cx, cy] = q[h];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy, k = L.idx(nx, ny);
          if (L.tile(nx, ny) === FLOOR && region[k] < 0) { region[k] = id; q.push([nx, ny]); }
        }
      }
      if (q.length > bestSize) { bestSize = q.length; best = id; }
      id++;
    }
    if (bestSize < L.w * L.h * 0.38) continue;
    for (let k = 0; k < t.length; k++) if (t[k] === FLOOR && region[k] !== best) t[k] = WALL;

    // start and stairs far apart
    L.start = L.randomFloor();
    const d = L.distances(...L.start);
    let far = 0, fk = 0;
    for (let k = 0; k < d.length; k++) if (d[k] > far && t[k] === FLOOR) { far = d[k]; fk = k; }
    if (far < 18) continue;
    // pick something 70-100% of the way, so it isn't always in the farthest corner
    const cands = [];
    for (let k = 0; k < d.length; k++) if (t[k] === FLOOR && d[k] >= far * 0.7) cands.push(k);
    const sk = cands.length ? cands[rn(cands.length)] : fk;
    L.stairs = [sk % L.w, Math.floor(sk / L.w)];
    t[sk] = STAIRS;
    return;
  }
}

// Recursive shadowcasting: marks visible tiles in `out` (Uint8Array).
export function computeFOV(L, ox, oy, radius, out) {
  out.fill(0);
  out[L.idx(ox, oy)] = 1;
  const mult = [
    [1, 0, 0, -1, -1, 0, 0, 1], [0, 1, -1, 0, 0, -1, 1, 0],
    [0, 1, 1, 0, 0, -1, -1, 0], [1, 0, 0, 1, -1, 0, 0, -1],
  ];
  for (let oct = 0; oct < 8; oct++) {
    cast(L, ox, oy, 1, 1.0, 0.0, radius, mult[0][oct], mult[1][oct], mult[2][oct], mult[3][oct], out);
  }
}
function cast(L, cx, cy, row, start, end, radius, xx, xy, yx, yy, out) {
  if (start < end) return;
  const r2 = radius * radius;
  let newStart = 0;
  for (let j = row; j <= radius; j++) {
    let dx = -j - 1; const dy = -j;
    let blocked = false;
    while (dx <= 0) {
      dx++;
      const X = cx + dx * xx + dy * xy, Y = cy + dx * yx + dy * yy;
      const lSlope = (dx - 0.5) / (dy + 0.5), rSlope = (dx + 0.5) / (dy - 0.5);
      if (start < rSlope) continue;
      if (end > lSlope) break;
      if (dx * dx + dy * dy < r2 && L.in(X, Y)) out[L.idx(X, Y)] = 1;
      const wall = !L.open(X, Y);
      if (blocked) {
        if (wall) { newStart = rSlope; continue; }
        blocked = false; start = newStart;
      } else if (wall && j < radius) {
        blocked = true;
        cast(L, cx, cy, j + 1, start, lSlope, radius, xx, xy, yx, yy, out);
        newStart = rSlope;
      }
    }
    if (blocked) break;
  }
}
