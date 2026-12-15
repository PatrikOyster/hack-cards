// Dungeon levels: rooms joined by corridors, the caves of the Gnomish Mines, a few special
// levels, and field of view (shadowcasting).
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
  constructor(depth, kind = "") {
    this.depth = depth;
    this.kind = kind; // "" (rooms and corridors), "mines", "minetown", "minesend", "oracle" or "bigroom"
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
    if (kind === "mines" || kind === "minesend") cave(this, kind);
    else if (kind === "minetown") minetown(this);
    else if (kind === "bigroom") bigroom(this);
    else generate(this, kind);
    for (let k = 0; k < this.tiles.length; k++) {
      if (this.tiles[k] !== DOOR || this.doors[k] || this.doorless?.has(k)) continue;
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

function generate(L, kind = "") {
  for (let attempt = 0; attempt < 200; attempt++) {
    L.tiles.fill(WALL); L.roomOf.fill(-1); L.wallOf.fill(-1); L.rooms = [];
    // rooms
    const want = 7 + rn(4);
    if (kind === "oracle") {
      // Delphi stands in the middle of the level; the other rooms lie around it
      const w = 21, h = 9, x = (L.w - w) >> 1, y = (L.h - h) >> 1;
      L.rooms.push({ x, y, w, h, lit: true, id: 0, special: "delphi" });
      for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
        const k = L.idx(xx, yy);
        if (xx >= x && xx < x + w && yy >= y && yy < y + h) { L.tiles[k] = FLOOR; L.roomOf[k] = 0; } else L.wallOf[k] = 0;
      }
    }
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
    if (L.rooms.length < (kind === "oracle" ? 5 : 6)) continue;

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
    const plain = L.rooms.filter((r) => !r.special);
    const startRoom = plain[rn(plain.length)];
    L.start = [startRoom.x + rn(startRoom.w), startRoom.y + rn(startRoom.h)];
    const ds = L.distances(...L.start);
    let far = null, fd = -1;
    for (const r of plain) { const v = ds[L.idx(r.x + (r.w >> 1), r.y + (r.h >> 1))]; if (r !== startRoom && v > fd) { fd = v; far = r; } }
    if (!far) continue;
    L.stairs = [far.x + rn(far.w), far.y + rn(far.h)];
    L.tiles[L.idx(...L.stairs)] = STAIRS;
    // you arrive on the stairs up, as in NetHack
    L.upstairs = [...L.start];
    L.tiles[L.idx(...L.upstairs)] = UPSTAIRS;
    if (kind === "oracle") delphi(L);
    return;
  }
}

// The Oracle's centre: an inner chamber inside the big room, open to the west and east,
// with a fountain in each corner. L.centre is where the Oracle sits.
function delphi(L) {
  const R = L.rooms[0], id = L.rooms.length;
  const w = 9, h = 3, x = R.x + ((R.w - w) >> 1), y = R.y + ((R.h - h) >> 1);
  L.rooms.push({ x, y, w, h, lit: true, id, special: "centre" });
  for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
    const k = L.idx(xx, yy);
    if (xx >= x && xx < x + w && yy >= y && yy < y + h) { L.roomOf[k] = id; continue; }
    L.tiles[k] = WALL; L.roomOf[k] = -1; L.wallOf[k] = id;
  }
  const my = y + (h >> 1);
  L.doorless = new Set(); // open archways, never a door
  for (const dx of [x - 1, x + w]) { const k = L.idx(dx, my); L.tiles[k] = DOOR; L.doors[k] = D_NONE; L.doorless.add(k); }
  L.centre = [x + (w >> 1), my];
  L.fountainSpots = [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1]];
}

// ---- caves (NetHack's mkmap): random rock smoothed into caverns, the largest kept ----
// Marks every 4-connected region of floor; returns their tile lists, largest first.
function regions(L) {
  const mark = new Int32Array(L.w * L.h).fill(-1), out = [];
  for (let k0 = 0; k0 < mark.length; k0++) {
    if (L.tiles[k0] === WALL || mark[k0] >= 0) continue;
    const list = [k0]; mark[k0] = out.length;
    for (let h = 0; h < list.length; h++) {
      const k = list[h], cx = k % L.w, cy = (k / L.w) | 0;
      for (const [dx, dy] of DIR4) {
        const nx = cx + dx, ny = cy + dy;
        if (!L.in(nx, ny)) continue;
        const nk = L.idx(nx, ny);
        if (L.tiles[nk] !== WALL && mark[nk] < 0) { mark[nk] = out.length; list.push(nk); }
      }
    }
    out.push(list);
  }
  return out.sort((a, b) => b.length - a.length);
}
function carveCave(L) {
  const { w, h } = L, t = L.tiles;
  t.fill(WALL);
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) if (rand() < 0.43) t[L.idx(x, y)] = FLOOR;
  for (let pass = 0; pass < 4; pass++) {
    const next = new Uint8Array(t);
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      let rock = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (t[L.idx(x + dx, y + dy)] === WALL) rock++;
      next[L.idx(x, y)] = rock >= 5 ? WALL : FLOOR;
    }
    t.set(next);
  }
}
// Join the larger pockets to the main cave with a tunnel, and fill in the crumbs.
function joinCave(L) {
  for (let round = 0; round < 12; round++) {
    const regs = regions(L);
    if (regs.length < 2) return;
    const main = regs[0], other = regs[1];
    if (other.length < 8) { for (const r of regs.slice(1)) for (const k of r) L.tiles[k] = WALL; return; }
    // the closest pair of tiles between the two
    let best = null, bd = Infinity;
    for (let i = 0; i < other.length; i += 2) {
      const ax = other[i] % L.w, ay = (other[i] / L.w) | 0;
      for (let j = 0; j < main.length; j += 3) {
        const bx = main[j] % L.w, by = (main[j] / L.w) | 0, d = Math.abs(ax - bx) + Math.abs(ay - by);
        if (d < bd) { bd = d; best = [ax, ay, bx, by]; }
      }
    }
    let [x, y, tx, ty] = best;
    while (x !== tx || y !== ty) {
      if (x !== tx && (y === ty || rand() < 0.5)) x += Math.sign(tx - x); else y += Math.sign(ty - y);
      L.tiles[L.idx(x, y)] = FLOOR;
    }
  }
}
// The whole cave counts as one room, so its light (or darkness) and sight work as in a room.
function caveRoom(L, lit) {
  L.roomOf.fill(-1); L.wallOf.fill(-1);
  L.rooms = [{ x: 1, y: 1, w: L.w - 2, h: L.h - 2, lit, id: 0, cave: true }];
  for (let k = 0; k < L.tiles.length; k++) if (L.tiles[k] !== WALL) L.roomOf[k] = 0;
}
// Stairs up and down, far apart. Mines' End has no way down.
function caveStairs(L, down = true, pred = () => true) {
  const floor = [];
  for (let k = 0; k < L.tiles.length; k++) if (L.tiles[k] === FLOOR && L.roomOf[k] === 0 && pred(k % L.w, (k / L.w) | 0)) floor.push(k);
  if (floor.length < 40) return false;
  const a = floor[rn(floor.length)], d0 = L.distances(a % L.w, (a / L.w) | 0);
  // start from one end of the cave, not from its middle
  let up = a; for (const k of floor) if (d0[k] > d0[up]) up = k;
  L.upstairs = [up % L.w, (up / L.w) | 0]; L.start = [...L.upstairs];
  const d = L.distances(...L.upstairs);
  let far = 0; for (const k of floor) far = Math.max(far, d[k]);
  const cands = floor.filter((k) => d[k] >= far * 0.7);
  const dn = cands[rn(cands.length)];
  L.stairs = [dn % L.w, (dn / L.w) | 0];
  L.tiles[up] = UPSTAIRS;
  if (down) L.tiles[dn] = STAIRS;
  return true;
}
function cave(L, kind) {
  for (let attempt = 0; attempt < 200; attempt++) {
    carveCave(L); joinCave(L);
    const regs = regions(L);
    if (!regs.length || regs[0].length < 420) continue;
    // NetHack: the mines are lit above Minetown and dark below it (the level decides: see Game)
    caveRoom(L, kind !== "minesend");
    if (caveStairs(L, kind !== "minesend")) return;
  }
}

// Minetown: a walled-in square in the middle of a cave, with a temple, shops and houses.
function minetown(L) {
  for (let attempt = 0; attempt < 200; attempt++) {
    carveCave(L);
    const tw = 34, th = 16, tx = (L.w - tw) >> 1, ty = (L.h - th) >> 1;
    for (let y = ty; y < ty + th; y++) for (let x = tx; x < tx + tw; x++) L.tiles[L.idx(x, y)] = FLOOR;
    joinCave(L);
    if (regions(L)[0].length < 700) continue;
    caveRoom(L, true);
    L.town = { x: tx, y: ty, w: tw, h: th };
    // buildings: a street's width apart, each with one door on the street
    const taken = (x, y, w, h) => L.rooms.some((r) => !r.cave && x - 3 < r.x + r.w && x + w + 3 > r.x && y - 3 < r.y + r.h && y + h + 3 > r.y);
    const sizes = [[7, 5, "temple"], [5, 3], [5, 3], [4, 3], [4, 2], [3, 3], [4, 2], [3, 2], [3, 2]];
    for (const [w, h, special] of sizes) {
      for (let tries = 0; tries < 80; tries++) {
        const x = tx + 2 + rn(tw - w - 3), y = ty + 2 + rn(th - h - 3);
        if (taken(x, y, w, h)) continue;
        const id = L.rooms.length, sides = [];
        for (let xx = x; xx < x + w; xx++) { sides.push([xx, y - 1, 0, -1]); sides.push([xx, y + h, 0, 1]); }
        for (let yy = y; yy < y + h; yy++) { sides.push([x - 1, yy, -1, 0]); sides.push([x + w, yy, 1, 0]); }
        const door = shuffle(sides).find(([dx, dy, ox, oy]) => L.tile(dx + ox, dy + oy) === FLOOR && L.roomOf[L.idx(dx + ox, dy + oy)] === 0);
        if (!door) continue;
        L.rooms.push({ x, y, w, h, lit: true, id, special: special || "house" });
        for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
          const k = L.idx(xx, yy);
          if (xx >= x && xx < x + w && yy >= y && yy < y + h) { L.tiles[k] = FLOOR; L.roomOf[k] = id; }
          else { L.tiles[k] = WALL; L.roomOf[k] = -1; L.wallOf[k] = id; }
        }
        const k = L.idx(door[0], door[1]);
        L.tiles[k] = DOOR;
        // the temple stands open; houses may be shut or locked
        const r = rand();
        L.doors[k] = special ? D_OPEN : r < 0.35 ? D_OPEN : r < 0.8 ? D_CLOSED : D_LOCKED;
        break;
      }
    }
    if (L.rooms.length < 6 || L.rooms[1].special !== "temple") continue;
    // stairs up to the west of the town, down to the east
    const d = L.distances(tx + (tw >> 1), ty + (th >> 1));
    const side = (west) => { const c = []; for (let k = 0; k < L.tiles.length; k++) { const x = k % L.w; if (L.tiles[k] === FLOOR && L.roomOf[k] === 0 && d[k] >= 0 && (west ? x < tx - 1 : x > tx + tw)) c.push(k); } return c; };
    const wst = side(true), est = side(false);
    if (!wst.length || !est.length) continue;
    const up = wst[rn(wst.length)], dn = est[rn(est.length)];
    L.upstairs = [up % L.w, (up / L.w) | 0]; L.start = [...L.upstairs];
    L.stairs = [dn % L.w, (dn / L.w) | 0];
    L.tiles[up] = UPSTAIRS; L.tiles[dn] = STAIRS;
    return;
  }
}

// The Big Room: one great lit hall.
function bigroom(L) {
  L.tiles.fill(WALL); L.roomOf.fill(-1); L.wallOf.fill(-1);
  const w = 46, h = 22, x = (L.w - w) >> 1, y = (L.h - h) >> 1;
  L.rooms = [{ x, y, w, h, lit: true, id: 0, special: "bigroom" }];
  for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
    const k = L.idx(xx, yy);
    if (xx >= x && xx < x + w && yy >= y && yy < y + h) { L.tiles[k] = FLOOR; L.roomOf[k] = 0; } else L.wallOf[k] = 0;
  }
  L.upstairs = [x + 1 + rn(8), y + 1 + rn(h - 2)]; L.start = [...L.upstairs];
  L.stairs = [x + w - 2 - rn(8), y + 1 + rn(h - 2)];
  L.tiles[L.idx(...L.upstairs)] = UPSTAIRS; L.tiles[L.idx(...L.stairs)] = STAIRS;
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
