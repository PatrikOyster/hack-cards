// Dungeon levels: rooms joined by corridors, the caves of the Gnomish Mines, mazes, levels drawn
// from a picture (see special.js), and field of view (shadowcasting).
import { rand, rn, shuffle } from "./data.js";

export const WALL = 0, FLOOR = 1, STAIRS = 2, DOOR = 3, CORRIDOR = 4, UPSTAIRS = 5;
// Terrain: deep water and lava (crossed by flying or floating), trees and iron bars (in the way;
// bars can be seen through), ice (frozen water) and a lowered drawbridge.
export const WATER = 6, LAVA = 7, TREE = 8, BARS = 9, ICE = 10, BRIDGE = 11;
// How something moves: on foot, flying or floating, swimming, or as a sea creature (water only).
export const ON_FOOT = 0, FLYING = 1, SWIMMING = 2, IN_WATER = 3;
// Builders of special levels, by kind: special.js fills this in.
export const BUILDERS = {};
export const W = 80, H = 21;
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
    this.kind = kind; // "" (rooms and corridors), "mines", "minetown", "minesend", "oracle", "bigroom" or one of BUILDERS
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
    this.boulders = [];                  // { x, y }
    this.secret = {};                    // hidden doors and corridors, by square: they look like wall
    this.doorTraps = [];                 // squares of doors rigged to blow up
    if (BUILDERS[kind]) BUILDERS[kind](this);
    else if (kind === "mines" || kind === "minesend") cave(this, kind);
    else if (kind === "minetown") minetown(this);
    else if (kind === "bigroom") bigroom(this);
    else generate(this, kind);
    for (let k = 0; k < this.tiles.length; k++) {
      if (this.doorsSet || this.tiles[k] !== DOOR || this.doors[k] || this.doorless?.has(k)) continue;
      const r = rand();
      this.doors[k] = r < 0.22 ? D_NONE : r < 0.5 ? D_OPEN : r < 0.88 ? D_CLOSED : D_LOCKED;
    }
  }
  idx(x, y) { return y * this.w + x; }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  tile(x, y) { return this.in(x, y) ? this.tiles[y * this.w + x] : WALL; }
  boulderAt(x, y) { const b = this.boulders; if (b) for (let i = 0; i < b.length; i++) if (b[i].x === x && b[i].y === y) return b[i]; return null; }
  // Rock, trees and bars: nothing gets through.
  solid(x, y) { const t = this.tile(x, y); return t === WALL || t === TREE || t === BARS; }
  // Can you see across it? (Shut doors are asked about separately.)
  clear(x, y) { const t = this.tile(x, y); return t !== WALL && t !== TREE && !this.boulderAt(x, y); }
  liquid(x, y) { const t = this.tile(x, y); return t === WATER || t === LAVA; }
  // May something moving this way stand there?
  pass(x, y, over = ON_FOOT) {
    const t = this.tile(x, y);
    if (t === WALL || t === TREE || t === BARS || this.boulderAt(x, y)) return false;
    if (t === WATER) return over !== ON_FOOT;
    if (t === LAVA) return over === FLYING;
    return over !== IN_WATER;
  }
  // Ground to stand on.
  open(x, y) { return this.pass(x, y, ON_FOOT); }
  door(x, y) { return this.tile(x, y) === DOOR ? this.doors[this.idx(x, y)] : -1; }
  // A shut door: blocks walking and sight.
  closedDoor(x, y) { const d = this.door(x, y); return d === D_CLOSED || d === D_LOCKED; }
  monsterAt(x, y) { return this.monsters.find((m) => m.x === x && m.y === y && m.hp > 0); }
  itemsAt(x, y) { return this.items.filter((i) => i.x === x && i.y === y); }
  // The room a tile belongs to (its floor, walls or doorways), or -1.
  roomAt(x, y) { if (!this.in(x, y)) return -1; const k = this.idx(x, y); return this.roomOf[k] >= 0 ? this.roomOf[k] : this.wallOf[k]; }
  // A door still on its hinges, open or shut (an empty or broken doorway has none).
  hungDoor(x, y) { const d = this.door(x, y); return d > D_NONE && d !== D_BROKEN; }
  // A diagonal step between two corners of rock: a tight squeeze.
  tightStep(x, y, dx, dy) {
    if (!dx || !dy) return false;
    const rock = (a, b) => this.solid(a, b) || (!!this.puzzle && !!this.boulderAt(a, b));
    return rock(x + dx, y) && rock(x, y + dy);
  }
  // No diagonal step into or out of a doorway that has a door in it. Between two corners of
  // rock you can squeeze, unless you are `wide` (too big, or carrying too much); on a level of
  // boulder puzzles nobody can, and there a boulder counts as a corner too.
  canStep(x, y, dx, dy, thruDoors = false, over = ON_FOOT, wide = false) {
    if (!this.pass(x + dx, y + dy, over)) return false;
    if (!thruDoors && this.closedDoor(x + dx, y + dy)) return false;
    if (dx && dy) {
      if (this.hungDoor(x, y) || this.hungDoor(x + dx, y + dy)) return false;
      if ((wide || this.puzzle) && this.tightStep(x, y, dx, dy)) return false;
    }
    return true;
  }
  // A random room floor tile.
  randomFloor(pred = () => true) {
    for (let n = 0; n < 5000; n++) {
      const x = rn(this.w), y = rn(this.h);
      if (this.tile(x, y) === FLOOR && !this.boulderAt(x, y) && pred(x, y)) return [x, y];
    }
    return this.start;
  }
  // Breadth-first distances from (x, y) over open tiles.
  distances(x, y, over = ON_FOOT, wide = false) {
    const d = new Int32Array(this.w * this.h).fill(-1);
    const q = [[x, y]]; d[this.idx(x, y)] = 0;
    for (let h = 0; h < q.length; h++) {
      const [cx, cy] = q[h];
      for (const [dx, dy] of DIR8) {
        const nx = cx + dx, ny = cy + dy;
        if (!this.canStep(cx, cy, dx, dy, true, over, wide) || this.door(nx, ny) === D_LOCKED) continue;
        const k = this.idx(nx, ny);
        if (d[k] < 0) { d[k] = d[this.idx(cx, cy)] + 1; q.push([nx, ny]); }
      }
    }
    return d;
  }
}

// ---- rooms and corridors ----
// An ordinary level: a handful of rooms laid out across the map and numbered from left to right,
// stairs up and down in two of them, and corridors dug through the rock between their doors.
// Every room is joined to its neighbour, then to the one after that, and a few more corridors
// are thrown in, some of which lead nowhere. One door in eight is hidden in the wall and an odd
// stretch of corridor too; closets lie walled up behind the top walls of rooms; and now and
// then four squares of gold are shut in solid rock with no way in at all.
// What the game has to add afterwards (traps, things, gold) is noted in L.plan.
const DOOR_ODDS = [[D_NONE, 60], [D_CLOSED, 20], [D_OPEN, 6], [D_LOCKED, 4]];
const bareRock = (L, x, y) => { const k = L.idx(x, y); return L.in(x, y) && L.tiles[k] === WALL && L.wallOf[k] < 0 && L.roomOf[k] < 0 && !L.secret[k]; };
const hasDoor = (L, x, y) => L.in(x, y) && (L.tiles[L.idx(x, y)] === DOOR || L.secret[L.idx(x, y)]?.t === "door");

function paintRoom(L, r) {
  for (let yy = r.y - 1; yy <= r.y + r.h; yy++) for (let xx = r.x - 1; xx <= r.x + r.w; xx++) {
    const k = L.idx(xx, yy);
    if (xx >= r.x && xx < r.x + r.w && yy >= r.y && yy < r.y + r.h) { L.tiles[k] = FLOOR; L.roomOf[k] = r.id; }
    else L.wallOf[k] = r.id;
  }
}

function generate(L, kind = "") {
  const deep = L.depth;
  for (let attempt = 0; attempt < 400; attempt++) {
    L.tiles.fill(WALL); L.roomOf.fill(-1); L.wallOf.fill(-1); L.doors.fill(0);
    L.rooms = []; L.boulders = []; L.secret = {}; L.doorTraps = []; L.vault = null; L.doorsSet = true;
    L.plan = { traps: [], items: [], mimics: [] };
    // rooms
    const rooms = [], want = 6 + rn(4);
    if (kind === "oracle") { const w = 21, h = 9; rooms.push({ x: (L.w - w) >> 1, y: (L.h - h) >> 1, w, h, lit: true, special: "delphi" }); }
    for (let tries = 0; tries < 600 && rooms.length < want; tries++) {
      const w = 3 + rn(11), h = 2 + rn(4);
      const x = 3 + rn(L.w - w - 6), y = 2 + rn(L.h - h - 4);
      // their walls never touch: there is rock for a corridor between any two rooms
      if (rooms.some((r) => x - 3 < r.x + r.w && x + w + 3 > r.x && y - 3 < r.y + r.h && y + h + 3 > r.y)) continue;
      // the deeper, the darker: all but lit down to level 9, less and less so below
      rooms.push({ x, y, w, h, lit: rn(77) > 0 && rn(deep + 1) < 10 });
    }
    if (rooms.length < 5) continue;
    rooms.sort((a, b) => a.x - b.x);
    rooms.forEach((r, i) => { r.id = i; r.doors = []; L.rooms.push(r); paintRoom(L, r); });
    // stairs: down in one room, up in another
    const plain = shuffle(rooms.filter((r) => !r.special));
    const [dn, up] = plain;
    L.stairs = [dn.x + rn(dn.w), dn.y + rn(dn.h)];
    L.upstairs = [up.x + rn(up.w), up.y + rn(up.h)];
    L.start = [...L.upstairs];

    // corridors
    const group = rooms.map((_, i) => i), find = (i) => (group[i] === i ? i : (group[i] = find(group[i])));
    const link = (a, b, extra = false) => { if (a !== b && connect(L, rooms[a], rooms[b], extra)) group[find(a)] = find(b); };
    const n = rooms.length;
    for (let i = 0; i + 1 < n; i++) { link(i, i + 1); if (!rn(50)) break; }          // now and then the chain breaks off
    for (let i = 0; i + 2 < n; i++) if (find(i) !== find(i + 2)) link(i, i + 2);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (find(i) !== find(j)) link(i, j);
    for (let i = rn(n) + 4; i > 0; i--) { const a = rn(n), b = rn(n - 2); link(a, b >= a ? b + 2 : b, true); }

    L.tiles[L.idx(...L.stairs)] = STAIRS;
    L.tiles[L.idx(...L.upstairs)] = UPSTAIRS;
    closets(L, plain);
    if (kind !== "oracle" && rn(5) < 2) vault(L, plain);
    // with everything hidden found, can you walk to every room? (The vault is meant to be shut.)
    const reach = new Uint8Array(L.w * L.h), q = [L.idx(...L.upstairs)];
    reach[q[0]] = 1;
    for (let h = 0; h < q.length; h++) for (const [dx, dy] of DIR4) {
      const k = q[h] + dx + dy * L.w;
      if (!reach[k] && (L.tiles[k] !== WALL || L.secret[k])) { reach[k] = 1; q.push(k); }
    }
    if (rooms.some((r) => r.special !== "vault" && !reach[L.idx(r.x, r.y)])) continue;
    if (kind === "oracle") delphi(L);
    return;
  }
}

// A door for room r at (x, y), in its wall. One in eight is hidden; of the rest two in three are
// empty doorways. On deeper levels a shut door may be rigged to blow up, or be no door at all
// but a mimic waiting in the doorway.
function setDoor(L, r, x, y) {
  const k = L.idx(x, y);
  if (hasDoor(L, x, y)) return;
  r.doors.push([x, y]);
  if (!rn(8)) { L.secret[k] = { t: "door", state: rn(5) ? D_CLOSED : D_LOCKED, trapped: L.depth >= 4 && !rn(20) }; return; }
  L.tiles[k] = DOOR;
  let roll = rn(90), state = D_NONE;
  for (const [s, w] of DOOR_ODDS) { if (roll < w) { state = s; break; } roll -= w; }
  if ((state === D_CLOSED || state === D_LOCKED) && L.depth >= 5 && !rn(25)) {
    if (L.depth >= 9 && !rn(5)) { state = D_NONE; L.plan.mimics.push([x, y]); } else L.doorTraps.push(k);
  }
  L.doors[k] = state;
}
// What was hidden at square k becomes what it is: a door in its wall, or a stretch of corridor.
export function openSecret(L, k) {
  const s = L.secret?.[k];
  if (!s) return null;
  delete L.secret[k];
  if (s.t === "door") { L.tiles[k] = DOOR; L.doors[k] = s.state; if (s.trapped) (L.doorTraps ||= []).push(k); }
  else L.tiles[k] = CORRIDOR;
  return s;
}

// Closets: one square dug out of the rock behind the top wall of a room. Most are walled up for
// good, with a scroll to get out by for whoever digs or blinks in; a few have a door, usually a
// hidden one. A rare one holds a trap door, or deep down a level teleporter, with a word of
// warning scratched in the dust on the room's side of the wall.
function closet(L, rooms, trap = null) {
  for (let tries = 0; tries < 40; tries++) {
    const r = rooms[rn(rooms.length)], x = r.x + rn(r.w), wy = r.y - 1, cy = r.y - 2;
    if (cy < 2 || L.tiles[L.idx(x, wy)] !== WALL || L.secret[L.idx(x, wy)] || L.tiles[L.idx(x, r.y)] !== FLOOR) continue;
    if ([-1, 0, 1].some((d) => hasDoor(L, x + d, wy))) continue;
    // the square itself and all around it but the wall below: untouched rock
    let free = true;
    for (let dy = -1; dy <= 0 && free; dy++) for (let dx = -1; dx <= 1; dx++) if (!bareRock(L, x + dx, cy + dy)) { free = false; break; }
    if (!free) continue;
    L.tiles[L.idx(x, cy)] = CORRIDOR;
    const door = () => { r.doors.push([x, wy]); if (rn(5)) L.secret[L.idx(x, wy)] = { t: "door", state: rn(5) ? D_CLOSED : D_LOCKED, trapped: false }; else { L.tiles[L.idx(x, wy)] = DOOR; L.doors[L.idx(x, wy)] = rn(4) ? D_CLOSED : D_LOCKED; } };
    if (trap) {
      L.plan.traps.push({ x, y: cy, kind: trap, mark: [x, r.y] });
      door();
    } else if (!rn(7)) door();
    else {
      if (!rn(5)) { L.tiles[L.idx(x, wy)] = BARS; if (rn(3)) L.plan.items.push({ x, y: cy, what: "prisoner" }); }
      L.plan.items.push({ x, y: cy, what: "scroll of teleportation" });
      if (!rn(3)) L.plan.items.push({ x, y: cy, what: "random" });
    }
    return true;
  }
  return false;
}
function closets(L, rooms) {
  let faller = L.depth > 5 && L.depth < 25, shifter = L.depth > 15;
  for (let n = 1 + rn((L.rooms.length >> 1) + 1); n > 0; n--) {
    if (shifter && !rn(6)) { shifter = false; closet(L, rooms, "level teleporter"); }
    else if (faller && !rn(6)) { faller = false; closet(L, rooms, "trap door"); }
    else closet(L, rooms);
  }
}
// The vault: two by two, walled in, with a square of rock all round that no corridor touches.
// One vault in three can be reached by a magic trap hidden in a closet somewhere.
function vault(L, rooms) {
  for (let tries = 0; tries < 60; tries++) {
    const x = 3 + rn(L.w - 7), y = 3 + rn(L.h - 7);
    let free = true;
    for (let yy = y - 2; yy <= y + 3 && free; yy++) for (let xx = x - 2; xx <= x + 3; xx++) if (!bareRock(L, xx, yy)) { free = false; break; }
    if (!free) continue;
    const r = { x, y, w: 2, h: 2, lit: true, id: L.rooms.length, special: "vault", doors: [] };
    L.rooms.push(r); paintRoom(L, r);
    L.vault = { room: r.id };
    if (!rn(3)) closet(L, rooms, "teleport trap");
    return true;
  }
  return false;
}

function delphi(L) {
  const R = L.rooms.find((r) => r.special === "delphi"), id = L.rooms.length;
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
  const a = floor[rn(floor.length)], d0 = L.distances(a % L.w, (a / L.w) | 0, 0, true);
  // start from one end of the cave, not from its middle
  let up = a; for (const k of floor) if (d0[k] > d0[up]) up = k;
  L.upstairs = [up % L.w, (up / L.w) | 0]; L.start = [...L.upstairs];
  const d = L.distances(...L.upstairs, 0, true);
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
    if (!regs.length || regs[0].length < Math.round(L.w * L.h * 0.2)) continue;
    // NetHack: the mines are lit above Minetown and dark below it (the level decides: see Game)
    caveRoom(L, kind !== "minesend");
    if (caveStairs(L, kind !== "minesend")) return;
  }
}

// Minetown: a walled-in square in the middle of a cave, with a temple, shops and houses.
function minetown(L) {
  for (let attempt = 0; attempt < 200; attempt++) {
    carveCave(L);
    const tw = 46, th = 15, tx = (L.w - tw) >> 1, ty = (L.h - th) >> 1;
    for (let y = ty; y < ty + th; y++) for (let x = tx; x < tx + tw; x++) L.tiles[L.idx(x, y)] = FLOOR;
    joinCave(L);
    if (regions(L)[0].length < tw * th + 80) continue;   // some cave on either side of the town
    caveRoom(L, true);
    L.town = { x: tx, y: ty, w: tw, h: th };
    // buildings: a street's width apart, each with one door on the street
    const taken = (x, y, w, h) => L.rooms.some((r) => !r.cave && x - 3 < r.x + r.w && x + w + 3 > r.x && y - 3 < r.y + r.h && y + h + 3 > r.y);
    // the temple, four houses big enough to keep shop in, and smaller ones
    const sizes = [[7, 5, "temple"], [5, 3], [5, 3], [4, 3], [3, 3], [4, 2], [3, 3], [4, 2], [3, 2], [3, 2]];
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
    if (L.rooms.length < 8 || L.rooms[1].special !== "temple" || L.rooms.filter((r) => r.special === "house" && r.w >= 3 && r.h >= 3).length < 4) continue;
    // stairs up to the west of the town, down to the east
    const d = L.distances(tx + (tw >> 1), ty + (th >> 1), 0, true);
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
  const w = L.w - 8, h = L.h - 6, x = (L.w - w) >> 1, y = (L.h - h) >> 1;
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
// A corridor from room a to room b, with a door at each end. It runs through rock, joins up with
// corridors already there, and likes to go straight. `extra`: one of the spare corridors, which
// may give up halfway and may have a boulder lying in it.
function connect(L, a, b, extra = false) {
  const da = doorway(L, a, b), db = doorway(L, b, a);
  if (!da || !db) return false;
  const [sx, sy] = da.out, [tx, ty] = db.out;
  // a spare corridor sets out from a fresh spot on the wall, or not at all
  if (extra && (L.tiles[L.idx(sx, sy)] === CORRIDOR || L.secret[L.idx(sx, sy)])) return false;
  const prev = new Int32Array(L.w * L.h).fill(-2);
  const start = L.idx(sx, sy), goal = L.idx(tx, ty);
  const q = [start]; prev[start] = -1;
  for (let h = 0; h < q.length && prev[goal] === -2; h++) {
    const k = q[h], cx = k % L.w, cy = (k / L.w) | 0;
    // straight on first, then the turns in either order
    const from = prev[k] >= 0 ? k - prev[k] : 0;
    const dirs = shuffle(DIR4.slice()).sort((p, q2) => (q2[0] + q2[1] * L.w === from) - (p[0] + p[1] * L.w === from));
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 1 || ny < 1 || nx >= L.w - 1 || ny >= L.h - 1) continue;
      const nk = L.idx(nx, ny);
      if (prev[nk] !== -2 || L.roomOf[nk] >= 0 || L.wallOf[nk] >= 0) continue;
      prev[nk] = k; q.push(nk);
    }
  }
  if (prev[goal] === -2) return false;
  const path = [];
  for (let k = goal; k !== -1; k = prev[k]) path.push(k);
  path.reverse();
  const blind = extra && !rn(50), upto = blind ? 1 + rn(path.length) : path.length;
  for (const k of path.slice(0, upto)) {
    if (L.tiles[k] === CORRIDOR || L.secret[k]) continue;
    if (!rn(100)) { L.secret[k] = { t: "corr" }; continue; }   // a stretch you have to search for
    L.tiles[k] = CORRIDOR;
    if (extra && !rn(50)) L.boulders.push({ x: k % L.w, y: (k / L.w) | 0 });
  }
  setDoor(L, a, ...da.door);
  if (!blind) setDoor(L, b, ...db.door);
  return !blind;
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
      const crowded = !hasDoor(L, ...door) && DIR8.some(([dx, dy]) => hasDoor(L, door[0] + dx, door[1] + dy));
      const ok = !crowded && L.wallOf[L.idx(ox2, oy2)] < 0 && L.roomOf[L.idx(ox2, oy2)] < 0;
      // reuse an existing doorway on that wall if one is right there
      if (ok) return { door, out };
    }
  }
  return null;
}

// ---- levels drawn from a picture ----
// Each row of the picture is a string, one character per square:
//   (space) rock      # built wall      . floor indoors     , ground outdoors
//   ~ water   % lava   T tree   I iron bars   B drawbridge (raised)   G its gate
//   + door    ' open doorway    L locked door    < > stairs    0 boulder
// Lower-case letters are marks: floor, and their squares are returned by name.
// Indoor floor is gathered into rooms (see finishRooms).
export function stamp(L, rows, ox = (L.w - Math.max(...rows.map((r) => r.length))) >> 1, oy = (L.h - rows.length) >> 1) {
  const marks = {}, at = (x, y) => rows[y]?.[x] ?? " ";
  L.inside ||= new Set(); L.doorless ||= new Set(); L.built ||= new Set();
  const indoors = (x, y) => {
    let out = false;
    for (const [dx, dy] of DIR4) { const c = at(x + dx, y + dy); if (c === ".") return true; if (c === "," || c === "~" || c === "%") out = true; }
    return !out;
  };
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
    const c = rows[y][x], X = ox + x, Y = oy + y;
    if (!L.in(X, Y)) continue;
    const k = L.idx(X, Y);
    L.inside.delete(k); L.built.delete(k); L.doors[k] = D_NONE;
    let t = FLOOR, inside = false;
    if (c === " ") t = WALL;
    else if (c === "#") { t = WALL; L.built.add(k); }
    else if (c === ".") inside = true;
    else if (c === ",") inside = false;
    else if (c === "~") t = WATER;
    else if (c === "%") t = LAVA;
    else if (c === "T") t = TREE;
    else if (c === "I") t = BARS;
    else if (c === "B") { t = WATER; (marks.B ||= []).push([X, Y]); }
    else if (c === "G") { t = WALL; L.built.add(k); (marks.G ||= []).push([X, Y]); }
    else if (c === "+") { t = DOOR; L.built.add(k); }
    else if (c === "'") { t = DOOR; L.built.add(k); L.doorless.add(k); }
    else if (c === "L") { t = DOOR; L.built.add(k); L.doors[k] = D_LOCKED; }
    else {
      inside = indoors(x, y);
      if (c === "<") { t = UPSTAIRS; L.upstairs = [X, Y]; L.start = [X, Y]; }
      else if (c === ">") { t = STAIRS; L.stairs = [X, Y]; }
      else if (c === "0") L.boulders.push({ x: X, y: Y });
      else (marks[c] ||= []).push([X, Y]);
    }
    L.tiles[k] = t;
    if (inside && t !== WALL) L.inside.add(k);
  }
  return marks;
}

// After stamping: everything outdoors is one cave-like room (lit or dark), and every stretch of
// indoor floor is a room of its own, with its walls and doors.
export function finishRooms(L, { lit = true, indoorLit = true } = {}) {
  L.inside ||= new Set(); L.built ||= new Set();
  L.roomOf.fill(-1); L.wallOf.fill(-1);
  L.rooms = [{ x: 1, y: 1, w: L.w - 2, h: L.h - 2, lit, id: 0, cave: true, special: "outside" }];
  for (let k = 0; k < L.tiles.length; k++) if (L.tiles[k] !== WALL && L.tiles[k] !== DOOR && !L.inside.has(k)) L.roomOf[k] = 0;
  for (const k0 of L.inside) {
    if (L.roomOf[k0] >= 0 || L.tiles[k0] === DOOR) continue;
    const id = L.rooms.length, list = [k0];
    L.roomOf[k0] = id;
    let x0 = L.w, y0 = L.h, x1 = 0, y1 = 0;
    for (let h = 0; h < list.length; h++) {
      const k = list[h], cx = k % L.w, cy = (k / L.w) | 0;
      x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy);
      for (const [dx, dy] of DIR8) {
        const nx = cx + dx, ny = cy + dy;
        if (!L.in(nx, ny)) continue;
        const nk = L.idx(nx, ny);
        if (L.tiles[nk] === WALL || L.tiles[nk] === DOOR) { if (L.wallOf[nk] < 0) L.wallOf[nk] = id; continue; }
        if ((dx && dy) || !L.inside.has(nk) || L.roomOf[nk] >= 0) continue;
        L.roomOf[nk] = id; list.push(nk);
      }
    }
    L.rooms.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, lit: indoorLit, id, special: "hall" });
  }
  // built walls that face only the outdoors still look built
  for (const k of L.built) if (L.wallOf[k] < 0) L.wallOf[k] = 0;
  L.inside = null; L.built = null;
  if (!L.start) L.start = L.upstairs || L.randomFloor();
  L.upstairs ||= [...L.start];
  L.stairs ||= [...L.start];
}

// ---- mazes: passages one square wide, as in NetHack's Gehennom ----
// Carves the whole level; returns the dead ends (good places to hide things).
export function carveMaze(L, loops = 0.06) {
  L.tiles.fill(WALL);
  const cw = (L.w - 2) >> 1, ch = (L.h - 2) >> 1;            // cells sit on odd squares
  const seen = new Uint8Array(cw * ch), stack = [[rn(cw), rn(ch)]];
  const put = (cx, cy) => { L.tiles[L.idx(1 + cx * 2, 1 + cy * 2)] = FLOOR; };
  seen[stack[0][1] * cw + stack[0][0]] = 1; put(...stack[0]);
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const next = shuffle(DIR4.slice()).find(([dx, dy]) => cx + dx >= 0 && cy + dy >= 0 && cx + dx < cw && cy + dy < ch && !seen[(cy + dy) * cw + cx + dx]);
    if (!next) { stack.pop(); continue; }
    const [dx, dy] = next;
    L.tiles[L.idx(1 + cx * 2 + dx, 1 + cy * 2 + dy)] = FLOOR;
    seen[(cy + dy) * cw + cx + dx] = 1; put(cx + dx, cy + dy);
    stack.push([cx + dx, cy + dy]);
  }
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
    if (cx + 1 < cw && rand() < loops) L.tiles[L.idx(2 + cx * 2, 1 + cy * 2)] = FLOOR;
    if (cy + 1 < ch && rand() < loops) L.tiles[L.idx(1 + cx * 2, 2 + cy * 2)] = FLOOR;
  }
}
// Set a picture into a maze: a ring of passage around it keeps the maze in one piece.
export function stampInMaze(L, rows, ox, oy) {
  const w = Math.max(...rows.map((r) => r.length)), h = rows.length;
  ox ??= 3 + rn((L.w - w - 6) >> 1) * 2; oy ??= 3 + rn((L.h - h - 6) >> 1) * 2;
  for (let y = oy - 1; y <= oy + h; y++) for (let x = ox - 1; x <= ox + w; x++) if (x > 0 && y > 0 && x < L.w - 1 && y < L.h - 1) L.tiles[L.idx(x, y)] = FLOOR;
  return stamp(L, rows, ox, oy);
}
export function deadEnds(L) {
  const out = [];
  for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++)
    if (L.tiles[L.idx(x, y)] === FLOOR && DIR4.filter(([dx, dy]) => L.tile(x + dx, y + dy) !== WALL).length === 1) out.push([x, y]);
  return out;
}
// Stairs for a level without rooms: up at one end, down as far from it as the level goes.
// `from` and `to` may fix either end. Leaves out the stairs you ask it to.
export function farStairs(L, { up = true, down = true, from = null, ok = () => true } = {}) {
  const floor = [];
  for (let k = 0; k < L.tiles.length; k++) if (L.tiles[k] === FLOOR && !L.boulderAt(k % L.w, (k / L.w) | 0) && ok(k % L.w, (k / L.w) | 0)) floor.push(k);
  if (!from) { const a = floor[rn(floor.length)], d0 = L.distances(a % L.w, (a / L.w) | 0, 0, true); let far = a; for (const k of floor) if (d0[k] > d0[far]) far = k; from = [far % L.w, (far / L.w) | 0]; }
  const d = L.distances(...from, 0, true);
  let top = 0; for (const k of floor) top = Math.max(top, d[k]);
  const cands = floor.filter((k) => d[k] >= top * 0.75), dn = cands[rn(cands.length)] ?? floor[0];
  L.upstairs = [...from]; L.start = [...from]; L.stairs = [dn % L.w, (dn / L.w) | 0];
  if (up) L.tiles[L.idx(...from)] = UPSTAIRS;
  if (down) L.tiles[dn] = STAIRS;
}
export { carveCave, joinCave, caveRoom, regions };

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
      const wall = !L.clear(X, Y) || L.closedDoor(X, Y);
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
