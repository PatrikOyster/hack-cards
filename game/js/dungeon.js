// Dungeon levels: rooms joined by corridors, and field of view (shadowcasting).
import { rand, rn, shuffle } from "./data.js";

export const WALL = 0, FLOOR = 1, STAIRS = 2, DOOR = 3, CORRIDOR = 4, UPSTAIRS = 5;
export const W = 56, H = 34;
// Door states (for DOOR tiles): an empty doorway, an open door, closed, locked, or smashed.
export const D_NONE = 0, D_OPEN = 1, D_CLOSED = 2, D_LOCKED = 3, D_BROKEN = 4;

export const DIRS = {
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  q: [-1, -1], e: [1, -1], z: [-1, 1], x: [1, 1],
};
export const DIR8 = Object.values(DIRS);
const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class Level {
  constructor(depth) {
    this.depth = depth;
    this.w = W; this.h = H;
    this.tiles = new Uint8Array(W * H);
    this.roomOf = new Int16Array(W * H).fill(-1); // room interior
    this.wallOf = new Int16Array(W * H).fill(-1); // room wall ring (and its doors)
    this.rooms = [];                              // { x, y, w, h, lit }
    this.seen = new Uint8Array(W * H);   // explored
    this.lit = new Uint8Array(W * H);    // visible this turn
    this.items = [];                     // { x, y, item }
    this.monsters = [];
    this.gold = [];                      // { x, y, amount }
    this.doors = new Uint8Array(W * H);  // door state per doorway
    generate(this);
    for (let k = 0; k < this.tiles.length; k++) {
      if (this.tiles[k] !== DOOR) continue;
      const r = rand();
      this.doors[k] = r < 0.22 ? D_NONE : r < 0.5 ? D_OPEN : r < 0.88 ? D_CLOSED : D_LOCKED;
    }
  }
  idx(x, y) { return y * this.w + x; }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  tile(x, y) { return this.in(x, y) ? this.tiles[y * this.w + x] : WALL; }
  open(x, y) { return this.tile(x, y) !== WALL; }
  door(x, y) { return this.tile(x, y) === DOOR ? this.doors[this.idx(x, y)] : -1; }
  // A shut door: blocks walking and sight.
  closedDoor(x, y) { const d = this.door(x, y); return d === D_CLOSED || d === D_LOCKED; }
  monsterAt(x, y) { return this.monsters.find((m) => m.x === x && m.y === y && m.hp > 0); }
  itemsAt(x, y) { return this.items.filter((i) => i.x === x && i.y === y); }
  // The room a tile belongs to (its floor, walls or doorways), or -1.
  roomAt(x, y) { if (!this.in(x, y)) return -1; const k = this.idx(x, y); return this.roomOf[k] >= 0 ? this.roomOf[k] : this.wallOf[k]; }
  // No diagonal squeezing between rock corners, and no diagonal moves through doorways.
  canStep(x, y, dx, dy, thruDoors = false) {
    if (!this.open(x + dx, y + dy)) return false;
    if (!thruDoors && this.closedDoor(x + dx, y + dy)) return false;
    if (dx && dy) {
      if (!this.open(x + dx, y) && !this.open(x, y + dy)) return false;
      if (this.tile(x, y) === DOOR || this.tile(x + dx, y + dy) === DOOR) return false;
    }
    return true;
  }
  // A random room floor tile.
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
        if (!this.canStep(cx, cy, dx, dy, true) || this.door(nx, ny) === D_LOCKED) continue;
        const k = this.idx(nx, ny);
        if (d[k] < 0) { d[k] = d[this.idx(cx, cy)] + 1; q.push([nx, ny]); }
      }
    }
    return d;
  }
}

function generate(L) {
  for (let attempt = 0; attempt < 80; attempt++) {
    L.tiles.fill(WALL); L.roomOf.fill(-1); L.wallOf.fill(-1); L.rooms = [];
    // rooms
    const want = 7 + rn(4);
    for (let tries = 0; tries < 400 && L.rooms.length < want; tries++) {
      const w = 4 + rn(7), h = 3 + rn(4);
      const x = 2 + rn(L.w - w - 4), y = 2 + rn(L.h - h - 4);
      // keep two tiles of rock between rooms (walls plus a gap)
      if (L.rooms.some((r) => x - 3 < r.x + r.w && x + w + 3 > r.x && y - 3 < r.y + r.h && y + h + 3 > r.y)) continue;
      const lit = rand() < (L.depth <= 3 ? 0.9 : Math.max(0.45, 0.85 - L.depth * 0.03));
      const id = L.rooms.length;
      L.rooms.push({ x, y, w, h, lit, id });
      for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
        const k = L.idx(xx, yy);
        if (xx >= x && xx < x + w && yy >= y && yy < y + h) { L.tiles[k] = FLOOR; L.roomOf[k] = id; }
        else L.wallOf[k] = id;
      }
    }
    if (L.rooms.length < 6) continue;

    // corridors: join rooms left to right, then a few extra loops
    const order = L.rooms.slice().sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2));
    const links = [];
    for (let i = 1; i < order.length; i++) links.push([order[i - 1], order[i]]);
    for (let i = 0; i < 2 + rn(3); i++) { const a = order[rn(order.length)], b = order[rn(order.length)]; if (a !== b) links.push([a, b]); }
    for (const [a, b] of links) connect(L, a, b);

    // everything reachable?
    const r0 = L.rooms[0];
    const d = L.distances(r0.x, r0.y);
    if (L.rooms.some((r) => d[L.idx(r.x, r.y)] < 0)) continue;

    // start in one room, stairs in the room farthest away
    const startRoom = L.rooms[rn(L.rooms.length)];
    L.start = [startRoom.x + rn(startRoom.w), startRoom.y + rn(startRoom.h)];
    const ds = L.distances(...L.start);
    let far = null, fd = -1;
    for (const r of L.rooms) { const v = ds[L.idx(r.x + (r.w >> 1), r.y + (r.h >> 1))]; if (r !== startRoom && v > fd) { fd = v; far = r; } }
    L.stairs = [far.x + rn(far.w), far.y + rn(far.h)];
    L.tiles[L.idx(...L.stairs)] = STAIRS;
    // you arrive on the stairs up, as in NetHack
    L.upstairs = [...L.start];
    L.tiles[L.idx(...L.upstairs)] = UPSTAIRS;
    return;
  }
}

// Carve a corridor between two rooms, from a doorway in each.
function connect(L, a, b) {
  const da = doorway(L, a, b), db = doorway(L, b, a);
  if (!da || !db) return false;
  // breadth-first search through rock (corridors may be reused, rooms avoided)
  const [sx, sy] = da.out, [tx, ty] = db.out;
  const prev = new Int32Array(L.w * L.h).fill(-2);
  const start = L.idx(sx, sy), goal = L.idx(tx, ty);
  const q = [start]; prev[start] = -1;
  for (let h = 0; h < q.length && prev[goal] === -2; h++) {
    const k = q[h], cx = k % L.w, cy = (k / L.w) | 0;
    // a little randomness so corridors wiggle instead of hugging one axis
    for (const [dx, dy] of shuffle(DIR4.slice())) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 1 || ny < 1 || nx >= L.w - 1 || ny >= L.h - 1) continue;
      const nk = L.idx(nx, ny);
      if (prev[nk] !== -2 || L.roomOf[nk] >= 0 || L.wallOf[nk] >= 0) continue;
      prev[nk] = k; q.push(nk);
    }
  }
  if (prev[goal] === -2) return false;
  for (let k = goal; k !== -1; k = prev[k]) L.tiles[k] = CORRIDOR;
  for (const dw of [da, db]) L.tiles[L.idx(...dw.door)] = DOOR;
  return true;
}

// A doorway on the side of room r facing room o, with the rock tile outside it.
function doorway(L, r, o) {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, ox = o.x + o.w / 2, oy = o.y + o.h / 2;
  const sides = Math.abs(ox - cx) > Math.abs(oy - cy) ? [ox > cx ? "e" : "w", oy > cy ? "s" : "n"] : [oy > cy ? "s" : "n", ox > cx ? "e" : "w"];
  sides.push(...["n", "s", "e", "w"].filter((s) => !sides.includes(s)));
  for (const side of sides) {
    for (let t = 0; t < 6; t++) {
      let door, out;
      if (side === "e" || side === "w") {
        const y = r.y + rn(r.h), x = side === "e" ? r.x + r.w : r.x - 1;
        door = [x, y]; out = [x + (side === "e" ? 1 : -1), y];
      } else {
        const x = r.x + rn(r.w), y = side === "s" ? r.y + r.h : r.y - 1;
        door = [x, y]; out = [x, y + (side === "s" ? 1 : -1)];
      }
      const [ox2, oy2] = out;
      if (ox2 < 1 || oy2 < 1 || ox2 >= L.w - 1 || oy2 >= L.h - 1) continue;
      // no doors side by side in a wall (an existing door itself may be reused)
      const crowded = L.tile(...door) !== DOOR && DIR8.some(([dx, dy]) => L.tile(door[0] + dx, door[1] + dy) === DOOR);
      const ok = !crowded && L.wallOf[L.idx(ox2, oy2)] < 0 && L.roomOf[L.idx(ox2, oy2)] < 0;
      // reuse an existing doorway on that wall if one is right there
      if (ok) return { door, out };
    }
  }
  return null;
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
      const wall = !L.open(X, Y) || L.closedDoor(X, Y);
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
