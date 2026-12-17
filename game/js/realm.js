// The shape of the whole dungeon, after NetHack's: the main dungeon down to Medusa's island and
// the Castle, the Gnomish Mines, the Boulder Halls, the Gilded Fort and each role's quest on the
// way; the Underworld below the Castle, with Vlad's tower and the Hollow King's; the rite that
// opens the Sanctum; and the climb through the elemental planes to the Astral Plane.
//
// The maps (special.js), the people of the quests and several names are this game's own.
//
// Branches (the letter in a level's key): D main dungeon, M mines, S boulder halls, F fort,
// Q quest, G underworld, V Vlad's tower, W the Hollow King's tower, P the planes.
// A level's depth is how dangerous it is, whatever the branch: the halls count upwards from
// their entrance, the Underworld goes on below the Castle, the planes come after the Sanctum.
import { ALIGNS, MONSTERS, BOSS, ITEMS, ITEM, TRAPS, rand, rn, rnd, dice, pick, shuffle, weighted } from "./data.js";
import { QUESTS } from "./monsters.js";
import { BUILDERS, DIR8, FLOOR, STAIRS, UPSTAIRS, WALL, DOOR, WATER, LAVA, TREE, ICE, BRIDGE, D_NONE, ON_FOOT, FLYING, SWIMMING, IN_WATER } from "./dungeon.js";
import "./special.js";

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const mon = (n) => (n === BOSS.n ? BOSS : MONSTERS.find((m) => m.n === n));
const PLANES = ["earth", "air", "fire", "water", "astral"];
const PLANE_NAMES = ["the Plane of Earth", "the Plane of Air", "the Plane of Fire", "the Plane of Water", "the Astral Plane"];
const BRANCH_NAMES = { D: "the dungeon", M: "the Gnomish Mines", S: "the Boulder Halls", F: "the Gilded Fort", Q: "your homeland", G: "the Underworld", V: "Vlad's Tower", W: "the Hollow King's tower", P: "the planes" };
// distance maps for things that fly or swim, worked out once a turn (never saved)
const DIST = new WeakMap();

// ---------------------------------------------------------------- helpers ----
// Put a monster by name; `o` is laid over it (asleep, peaceful, carries...).
function put(g, name, at, o = {}) {
  const def = typeof name === "string" ? mon(name) : name;
  if (!def || !at || g.genocided.has(def.n)) return null;
  const spot = g.occupied(at[0], at[1]) ? g.freeSpots(1, at[0], at[1])[0] : at;
  if (!spot) return null;
  return Object.assign(g.spawnMonster(def, ...spot), o);
}
function lay(g, def, at, o) {
  const it = g.makeItem(typeof def === "string" ? ITEM[def] : def, o);
  g.level.items.push({ x: at[0], y: at[1], item: it });
  return it;
}
// A free square of plain floor; `pred` narrows it down.
function spot(g, pred = () => true) {
  const L = g.level;
  return L.randomFloor((x, y) => !g.occupied(x, y) && !g.trapAt(x, y) && !g.featureAt(x, y) && cheb(x, y, ...L.start) > 2 && !(L.branch && L.branch.x === x && L.branch.y === y) && !(L.portal && L.portal.x === x && L.portal.y === y) && L.tile(x, y) === FLOOR && pred(x, y));
}
const inRoom = (L, x, y, special) => { const r = L.rooms[L.roomOf[L.idx(x, y)]]; return !!r && (special ? r.special === special : true); };
const outdoors = (L) => (x, y) => L.roomOf[L.idx(x, y)] === 0;
const indoors = (L) => (x, y) => L.roomOf[L.idx(x, y)] > 0;
// A dead end of a maze nobody has used yet (stairs are put in dead ends too).
function deadEnd(g) {
  const L = g.level, ends = L.marks?.ends || [];
  while (ends.length) {
    const [x, y] = ends.pop();
    if (L.tile(x, y) === FLOOR && !g.occupied(x, y) && !L.itemsAt(x, y).length && !g.trapAt(x, y)) return [x, y];
  }
  return spot(g);
}
// Squares of water for the things of the sea.
function waters(L) { const out = []; for (let k = 0; k < L.tiles.length; k++) if (L.tiles[k] === WATER) out.push([k % L.w, (k / L.w) | 0]); return shuffle(out); }
function seaLife(g, n, names = ["giant eel", "shark", "jellyfish", "piranha", "electric eel"]) {
  const L = g.level, w = waters(L).filter(([x, y]) => cheb(x, y, g.p.x, g.p.y) > 4 && !(L.bridge?.span || []).some(([bx, by]) => bx === x && by === y));
  for (let i = 0; i < n && w.length; i++) put(g, pick(names), w.pop());
}
function strew(g, n, pred) { for (let i = 0; i < n; i++) { const [x, y] = spot(g, pred); g.level.items.push({ x, y, item: g.randomItem() }); } }
function trapsHere(g, n, pred, kinds) {
  const L = g.level, pool = kinds || TRAPS.filter((t) => t.min <= g.depth && !(t.id === "trap door" && !g.canDigDown()) && t.id !== "level teleporter").map((t) => t.id);
  for (let i = 0; i < n; i++) { const [x, y] = spot(g, (tx, ty) => !L.itemsAt(tx, ty).length && (!pred || pred(tx, ty))); L.traps.push({ x, y, kind: pick(pool), seen: false }); }
}
// A chest with these things in it.
function chest(g, at, things, locked = false) {
  const box = g.makeItem(ITEM.chest, { buc: "u" });
  box.contents = things; box.gold = 0; box.locked = locked; box.trap = null;
  g.level.items.push({ x: at[0], y: at[1], item: box });
  return box;
}
const candles = (g, n) => { const c = g.makeItem(ITEM["wax candle"], { buc: "u" }); c.qty = n; return c; };

// ------------------------------------------------------- what lives where ----
// Each gets the level (already built, with its marks) once the hero stands on it.
const FILLS = {
  // Boulders and holes. Nothing lives here but what waits in the treasure room at the top.
  puzzle(L, kind) {
    L.hard = true; L.noTele = true;
    for (const [x, y] of L.marks["^"] || []) L.traps.push({ x, y, kind: "hole", seen: true });
    this.knownTraps.add("hole");
    if (kind === "puzzle4") {
      const [tx, ty] = L.marks.t[0];
      lay(this, pick(["bag of holding", "amulet of reflection"]), [tx, ty], { buc: "u" });
      for (const c of L.marks.c) this.placeBox(...c);
      for (let i = 0; i < 5; i++) { const m = this.spawnRandomMonster(false, [tx, ty]); if (m) m.asleep = true; }
    } else for (let i = 0; i < 2; i++) { const [x, y] = spot(this, (sx, sy) => !(L.marks["^"] || []).some(([hx, hy]) => cheb(hx, hy, sx, sy) < 2)); L.items.push({ x, y, item: this.makeItem(pick([ITEM["food ration"], ITEM["apple"], ITEM["cram ration"]].filter(Boolean))) }); }
    if (!this.told.puzzle) { this.told.puzzle = true; this.msg("Boulders stand about, and holes bar the passage to the stairs. Push the boulders into the holes: they cannot be pulled, and will not go diagonally here.", "hint"); }
  },

  // The Gilded Fort: a garrison asleep around a vault of gold, behind a moat.
  fort(L) {
    L.bridge = { span: L.marks.B, gate: L.marks.G[0], open: false };
    for (const s of L.marks.s) { put(this, "soldier", s, { asleep: true }); if (rn(2)) put(this, "soldier", s, { asleep: true }); }
    put(this, "lieutenant", L.marks.s[4], { asleep: true }); put(this, "captain", L.marks.s[5], { asleep: true });
    put(this, "Gold Baron", L.marks.k[0], { asleep: true });
    for (const [x, y] of L.marks.g) L.gold.push({ x, y, amount: dice(20, 40) });
    const [gx, gy] = L.marks.g[0];
    this.placeBox(gx + 3, gy); this.placeBox(gx + 3, gy + 2);
    strew(this, 6, indoors(L));
    seaLife(this, 5);
    this.msg("You stand before a fort of gilded stone. Its drawbridge is up.", "hint");
  },

  // Medusa's island: sea from wall to wall, a causeway with gaps in it, and her hall at the far end.
  medusa(L) {
    put(this, "gorgon Medusa", L.marks.m[0], { asleep: true });
    for (const t of L.marks.t) lay(this, this.randomItem().def, t);
    for (const i of L.marks.i || []) if (L.tile(...i) === FLOOR) L.items.push({ x: i[0], y: i[1], item: this.randomItem() });
    seaLife(this, 9, ["giant eel", "shark", "jellyfish", "electric eel", "kraken"]);
    // those who met her eyes still stand on her island; one of them was Perseus
    const hall = (x, y) => x > L.w - 17 && L.tile(x, y) === FLOOR && !this.occupied(x, y) && !L.itemsAt(x, y).length && L.tile(x + 1, y) !== STAIRS && L.tile(x, y) !== STAIRS;
    for (let i = 0; i < 7; i++) {
      const at = L.randomFloor(hall);
      if (!at || !hall(...at)) break;
      if (i > 0) { this.standStatue(null, at); continue; }
      const inside = [];
      if (rn(4)) inside.push(this.makeItem(ITEM["shield of reflection"], { buc: "c", ench: 0 }));
      if (!rn(4)) inside.push(this.makeItem(ITEM["levitation boots"], { buc: "b", ench: 2 }));
      if (rn(2)) inside.push(this.makeItem(ITEM.scimitar, { buc: "b", ench: 2 }));
      if (rn(2)) inside.push(this.makeItem(ITEM.sack, { buc: "u" }));
      this.standStatue("watchman", at, { contents: inside, label: "statue of Perseus", historic: true });
    }
    this.msg("Water stretches away into the dark. Someone waits beyond it whose eyes you must not meet: go blindfolded, or carry something that reflects.", "hint");
    this.msg("A broken causeway leads east. A boulder pushed into the water fills the gap.", "hint");
  },

  // The Castle: a garrison, a court, four storerooms and a wand worth the trouble.
  castle(L) {
    L.bridge = { span: L.marks.B, gate: L.marks.G[0], open: false };
    for (const s of L.marks.s) put(this, pick(["soldier", "soldier", "sergeant"]), s, { asleep: true });
    for (const m of L.marks.m) put(this, pick(["lieutenant", "captain"]), m, { asleep: true });
    const [kx, ky] = L.marks.k[0];
    L.thrones.push({ x: kx, y: ky });
    for (let i = 0; i < 7; i++) { const m = this.spawnRandomMonster(false, [kx, ky]); if (m) m.asleep = true; }
    L.fountains.push({ x: L.marks.c[0][0], y: L.marks.c[0][1], magic: false });
    // the storerooms: one kind of thing in each
    const kinds = shuffle(["weapon", "armor", "food", "potion", "scroll", "tool"]);
    L.marks.a.forEach(([ax, ay], i) => {
      const pool = ITEMS.filter((d) => d.cat === kinds[i] && d.prob > 0);
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]]) if (L.tile(ax + dx, ay + dy) === FLOOR) L.items.push({ x: ax + dx, y: ay + dy, item: this.makeItem(weighted(pool)) });
    });
    for (const [x, y] of L.marks.d) L.traps.push({ x, y, kind: "trap door", seen: false });
    const wand = this.makeItem(ITEM["wand of wishing"], { buc: "u" }); wand.charges = rnd(3);
    chest(this, L.marks.w[0], [wand], true);
    seaLife(this, 7, ["giant eel", "shark", "shark", "electric eel"]);
    this.msg("A castle stands in its moat, the drawbridge raised. There are no stairs down from here.", "hint");
  },

  // The Valley of the Dead.
  valley(L) {
    const [ax, ay] = L.marks.a[0];
    L.altars.push({ x: ax, y: ay, align: "none" });
    put(this, "priest", [ax + 1, ay], { asleep: false });
    const dead = ["human zombie", "ghoul", "human mummy", "ghost", "wraith", "giant zombie", "ettin zombie", "vampire", "shade", "barrow wight"];
    for (let i = 0; i < 22; i++) put(this, pick(dead), spot(this, outdoors(L)), { asleep: rn(3) > 0 });
    for (let i = 0; i < 12; i++) { const s = spot(this, outdoors(L)); this.makeGrave(...s); }
    strew(this, 8, outdoors(L));
    trapsHere(this, 6, outdoors(L));
    this.msg("You stand in the Valley of the Dead. The air is cold and smells of old earth; the Underworld lies beyond.", "bad");
  },

  // A level of the Underworld: a maze, and what hunts in it.
  maze(L) {
    for (let i = 0, n = 9 + rn(5); i < n; i++) { const m = this.spawnRandomMonster(true); if (m && rn(3) === 0) m.asleep = true; }
    if (rn(3) === 0) put(this, "minotaur", deadEnd(this));
    for (let i = 0; i < 6; i++) { const [x, y] = deadEnd(this); L.items.push({ x, y, item: this.randomItem() }); }
    for (let i = 0; i < 3; i++) { const [x, y] = deadEnd(this); L.gold.push({ x, y, amount: dice(this.depth + 2, 30) }); }
    if (rn(3) === 0) this.placeBox(...deadEnd(this));
    trapsHere(this, 7);
  },
  // Juiblex's swamp: slimes, puddings, jellies and fungi around their lord; lemures by the way in.
  swamp(L) {
    L.noTele = true;
    const j = L.marks.j?.[0];
    if (!j) { FILLS.maze.call(this, L); return; }
    put(this, "slime lord Juiblex", j, { asleep: true });
    const ooze = ["blue jelly", "spotted jelly", "ochre jelly", "acid blob", "quivering blob", "gray ooze", "brown pudding", "black pudding", "green slime", "lichen", "green mold", "violet fungus", "brown mold", "yellow mold"];
    const near = (x, y) => cheb(x, y, ...j) <= 3;
    for (let i = 0; i < 8; i++) put(this, pick(ooze), spot(this, near) || spot(this), { asleep: rn(2) > 0 });
    for (let i = 0; i < 14; i++) put(this, pick(ooze), spot(this), { asleep: rn(3) > 0 });
    for (let i = 0; i < 3; i++) put(this, "lemure", spot(this, (x, y) => cheb(x, y, ...L.start) < 9));
    for (let i = 0; i < 2; i++) put(this, "giant mimic", spot(this), { asleep: true });
    // things of the water
    const pools = []; for (let k = 0; k < L.tiles.length; k++) if (L.tiles[k] === WATER) pools.push([k % L.w, (k / L.w) | 0]);
    for (let i = 0; i < 2 && pools.length; i++) { const at = pick(pools); if (!this.occupied(...at)) put(this, "jellyfish", at); }
    for (let i = 0; i < 2; i++) { const s = spot(this, (x, y) => cheb(x, y, ...j) <= 6); if (s) lay(this, pick(ITEMS.filter((o) => o.gem && !o.glass)), s); }
    for (let i = 0; i < 6; i++) { const s = spot(this); if (s) L.items.push({ x: s[0], y: s[1], item: i < 3 ? this.makeItem(weighted(ITEMS.filter((o) => o.cat === "potion"))) : this.randomItem() }); }
    const fs = spot(this); if (fs) L.fountains.push({ x: fs[0], y: fs[1], magic: false });
    trapsHere(this, 4, undefined, ["sleeping gas trap", "magic trap"]);
    this.msg("The air is thick and sour, and the ground sucks at your feet: a swamp, under the earth.", "bad");
  },
  ghosttown(L) {
    FILLS.maze.call(this, L);
    const wand = this.makeItem(ITEM["wand of death"], { buc: "u" });
    put(this, "demon prince Orcus", L.marks.o[0], { asleep: true, carries: wand });
    L.altars.push({ x: L.marks.a[0][0], y: L.marks.a[0][1], align: "none" });
    const town = (x, y) => cheb(x, y, ...L.marks.o[0]) < 12;
    for (let i = 0; i < 14; i++) put(this, pick(["ghost", "shade", "human zombie", "skeleton", "vampire", "human mummy"]), spot(this, town), { asleep: rn(2) > 0 });
    strew(this, 5, indoors(L));
    this.msg("You come upon a town where nothing lives.", "bad");
  },
  lair(L) {
    FILLS.maze.call(this, L);
    const first = this.depth === this.dungeon.lairA;
    put(this, first ? "fly lord Baalzebub" : "archdevil Asmodeus", L.marks.b[0], { asleep: true });
    const near = (x, y) => cheb(x, y, ...L.marks.b[0]) < 7;
    for (let i = 0; i < 7; i++) put(this, pick(first ? ["horned devil", "barbed devil", "bone devil", "imp", "quasit"] : ["ice devil", "pit fiend", "barbed devil", "erinys", "nalfeshnee"]), spot(this, near), { asleep: rn(2) > 0 });
    strew(this, 4, indoors(L));
  },
  ruin(L) {
    FILLS.maze.call(this, L);
    const near = (x, y) => cheb(x, y, ...L.marks.p[0]) < 6 && cheb(x, y, ...L.marks.p[0]) > 0;
    for (let i = 0; i < 3; i++) put(this, pick(["lich", "demilich", "skeleton"]), spot(this, near));
  },
  bottom(L) { FILLS.maze.call(this, L); },
  // Moloch's high temple: his priest holds what you came for.
  sanctum(L) {
    L.noTele = true;
    FILLS.maze.call(this, L);
    const [ax, ay] = L.marks.a[0];
    L.altars.push({ x: ax, y: ay, align: "none" });
    put(this, "high priest", L.marks.h[0], { asleep: false, carries: this.makeItem(ITEM["ember crown"]), moloch: true });
    for (let i = 0; i < 12; i++) put(this, pick(["pit fiend", "balrog", "nalfeshnee", "vampire lord", "arch-lich", "skeleton", "horned devil", "marilith"]), spot(this, indoors(L)), { asleep: rn(3) === 0 });
    this.msg("You have a strange forbidding feeling: this is the Sanctum of Moloch. His high priest keeps the Ember Crown.", "bad");
  },

  // Vlad's tower: his brides and his bats, chests of candles, and the Candelabrum in his own hands.
  vlad(L, kind) {
    L.hard = true; L.noTele = true;
    for (const m of L.marks.m || []) put(this, pick(["vampire", "vampire", "vampire lord", "vampire bat"]), m, { asleep: rn(2) > 0 });
    const cs = L.marks.c || [];
    cs.forEach((c, i) => chest(this, c, [candles(this, kind === "vlad2" ? 3 : i < 2 ? 2 : 1), this.randomItem(), this.randomItem()], rn(2) > 0));
    if (L.marks.v) put(this, "Impaler", L.marks.v[0], { asleep: true, carries: this.makeItem(ITEM.candelabrum, { buc: "u" }) });
    if (kind === "vlad1") this.msg("Cold stone stairs wind up into a tower. Something flutters above you.", "bad");
  },

  // The Hollow King's tower.
  tower(L, kind) {
    L.hard = true; L.noTele = true;
    const guards = ["lich", "demilich", "master lich", "stone golem", "iron golem", "vampire lord", "nalfeshnee", "skeleton"];
    for (const m of L.marks.m || []) { put(this, pick(guards), m, { asleep: rn(2) > 0 }); if (rn(2)) put(this, pick(guards), m, { asleep: true }); }
    for (const c of L.marks.c || []) {
      const books = ITEMS.filter((d) => d.cat === "spellbook" && d.spell), wands = ITEMS.filter((d) => d.cat === "wand" && d.prob > 0);
      chest(this, c, [this.makeItem(weighted(books)), this.makeItem(weighted(wands)), this.randomItem()], true);
    }
    if (L.marks.h) put(this, BOSS, L.marks.h[0], { asleep: true, carries: this.makeItem(ITEM["book of the dead"], { buc: "u" }) });
    if (kind === "tower1") this.msg("The portal sets you down inside a tower ringed with black water. This is the Hollow King's house.", "bad");
  },

  // The quest. Home: the elder in the hall, your own folk around, and the enemy at the gates.
  qhome(L) {
    const q = this.questInfo();
    put(this, q.leader, L.marks.l[0], { peaceful: true, stay: true, leader: true });
    for (const g of L.marks.g) put(this, q.guard, g, { peaceful: true });
    for (let i = 0; i < 6; i++) put(this, pick(q.foes), spot(this, (x, y) => outdoors(L)(x, y) && x > L.stairs[0] - 14));
    this.msg(`This is home, where you were raised. The ${q.leader} waits in the hall: speak with ${/Mother|Abbess|mistress/.test(q.leader) ? "her" : "them"} (walk into them, or # then C).`, "hint");
  },
  qcave(L) {
    const q = this.questInfo();
    for (let i = 0, n = 7 + rn(4); i < n; i++) put(this, pick(q.foes), spot(this), { asleep: rn(3) === 0 });
    for (let i = 0; i < 4; i++) this.spawnRandomMonster(true);
    strew(this, 5); trapsHere(this, 4);
    for (let i = 0; i < 3; i++) { const [x, y] = spot(this); L.gold.push({ x, y, amount: dice(this.depth + 2, 25) }); }
  },
  qgoal(L) {
    const q = this.questInfo();
    FILLS.qcave.call(this, L);
    const at = L.stairs;
    put(this, q.nemesis, at, { asleep: true, carries: this.makeItem(ITEM["silver bell"], { buc: "u" }), nemesis: true });
    const art = this.randomArtifact();
    if (art) L.items.push({ x: at[0], y: at[1], item: art });
    for (let i = 0; i < 5; i++) put(this, pick(q.foes), spot(this, (x, y) => cheb(x, y, ...at) < 8));
    this.msg(`This is ${q.goal}. The ${q.nemesis} is near.`, "bad");
  },

  // The elemental planes: one portal onward in each.
  earth(L) {
    L.noTele = true;
    for (let i = 0; i < 9; i++) put(this, pick(["earth elemental", "earth elemental", "xorn", "stone golem"]), spot(this));
    this.msg("You climb out of the dungeon, and the world falls away. You are on the Plane of Earth: rock on every side. Find the portal onward.", "good");
  },
  air(L) {
    L.noTele = true;
    for (let i = 0; i < 12; i++) put(this, pick(["air elemental", "air elemental", "fog cloud", "energy vortex", "dust vortex", "couatl", "ki-rin"]), spot(this));
    this.msg("You are on the Plane of Air. The wind tears at you.");
  },
  fire(L) {
    L.noTele = true;
    for (let i = 0; i < 12; i++) put(this, pick(["fire elemental", "fire elemental", "salamander", "fire vortex", "hell hound", "red dragon", "fire giant"]), spot(this));
    trapsHere(this, 8, null, ["fire trap"]);
    this.msg("You are on the Plane of Fire. The ground burns under your feet.", "bad");
  },
  water(L) {
    L.noTele = true;
    for (let i = 0; i < 7; i++) put(this, pick(["water elemental", "water elemental", "water troll", "water moccasin"]), spot(this));
    seaLife(this, 12, ["giant eel", "shark", "kraken", "electric eel", "jellyfish"]);
    this.msg("You are on the Plane of Water: a few paths of stone in an endless sea.");
  },
  // Three temples. Only one of them is your god's.
  astral(L) {
    L.noTele = true;
    const aligns = shuffle([...ALIGNS]);
    ["a", "b", "c"].forEach((c, i) => {
      const [x, y] = L.marks[c][0], own = aligns[i] === this.char.align;
      L.altars.push({ x, y, align: aligns[i], high: true });
      put(this, "high priest", [x + 1, y], { peaceful: own, stay: own, asleep: false });
      for (let k = 0; k < 2; k++) put(this, "angel", [x, y + (k ? 2 : -2)], { peaceful: own });
    });
    const riders = shuffle(["Rider of Death", "Rider of Pestilence", "Rider of Famine"]);
    L.marks.r.forEach((r, i) => put(this, riders[i], r));
    for (let i = 0; i < 6; i++) put(this, pick(["angel", "ki-rin", "titan", "couatl"]), spot(this, outdoors(L)));
    L.revive = [];
    this.msg(`You stand on the Astral Plane. Three temples lie ahead: lay the Ember Crown on the altar of ${this.godName()} to win. The others are not yours.`, "good");
  },
};

// ------------------------------------------------------------- the rules ----
export function installRealm(Game) {
  Object.assign(Game.prototype, {
    // ---- the layout: rolled anew each game, within NetHack's ranges ----
    layoutDungeon() {
      const entry = 2 + rn(3), oracle = 5 + rn(5), puzzle = oracle + 1;
      let bigroom = rn(5) < 2 ? 10 + rn(3) : 0;
      if (bigroom === puzzle) bigroom++;
      const castle = 25 + rn(5), medusa = castle - 1 - rn(4), valley = castle + 1, swamp = valley + 1;
      const orcus = valley + 2 + rn(2), lairA = orcus + 1 + rn(2), lairB = lairA + 1 + rn(2), vlad = lairB + 1 + rn(2), ruin = vlad + 1 + rn(2), bottom = ruin + 1 + rn(2);
      this.quest = { allowed: false, done: false };
      this.rite = { bell: -99 };
      this.king = { deaths: 0, back: 0 };
      this.told = {};
      return { minesEntry: entry, minetown: entry + 3 + rn(2), minesEnd: entry + 8, oracle, bigroom, puzzle, quest: 11 + rn(6), fort: 18 + rn(3), medusa, castle, valley, swamp, orcus, lairA, lairB, vlad, ruin, bottom, sanctum: bottom + 1, sanctumOpen: false };
    },
    questInfo() { return QUESTS[this.char.role] || QUESTS.valkyrie; },
    hasCrown() { return this.inv.some((i) => i.def.cat === "goal"); },

    levelKind(branch, depth) {
      const d = this.dungeon;
      switch (branch) {
        case "M": return depth === d.minetown ? "minetown" : depth === d.minesEnd ? "minesend" : "mines";
        case "S": return "puzzle" + (d.puzzle - depth);
        case "F": return "fort";
        case "Q": return depth === d.quest + 1 ? "qhome" : depth === d.quest + 5 ? "qgoal" : "qcave";
        case "G": return depth === d.valley ? "valley" : depth === d.swamp ? "swamp" : depth === d.orcus ? "ghosttown" : depth === d.lairA || depth === d.lairB ? "lair" : depth === d.ruin ? "ruin" : depth === d.bottom ? "bottom" : depth === d.sanctum ? "sanctum" : "maze";
        case "V": return "vlad" + (d.vlad - depth);
        case "W": return "tower" + (d.ruin - depth + 1);
        case "P": return PLANES[depth - d.sanctum - 1];
      }
      return depth === d.oracle ? "oracle" : depth === d.bigroom ? "bigroom" : depth === d.medusa ? "medusa" : depth === d.castle ? "castle" : "";
    },
    // Where each way out of a level leads: up and down its stairs, by its side stairs, through its portal.
    exits(branch = this.branch, depth = this.depth) {
      const d = this.dungeon, to = (b, n, how) => ({ branch: b, depth: n, how });
      switch (branch) {
        case "M": return { up: depth - 1 > d.minesEntry ? to("M", depth - 1, "up") : to("D", d.minesEntry, "branch"), down: depth < d.minesEnd ? to("M", depth + 1, "down") : null };
        case "S": return { down: depth + 1 < d.puzzle ? to("S", depth + 1, "down") : to("D", d.puzzle, "branch"), up: depth - 1 >= d.puzzle - 4 ? to("S", depth - 1, "up") : null };
        case "F": return { portal: to("D", d.fort, "portal") };
        case "Q": return { portal: depth === d.quest + 1 ? to("D", d.quest, "portal") : null, up: depth > d.quest + 1 ? to("Q", depth - 1, "up") : null, down: depth < d.quest + 5 ? to("Q", depth + 1, "down") : null };
        case "G": return {
          up: depth > d.valley ? to("G", depth - 1, "up") : to("D", d.castle, "up"),
          down: depth < d.bottom || (depth === d.bottom && d.sanctumOpen) ? to("G", depth + 1, "down") : null,
          side: depth === d.vlad ? to("V", d.vlad - 1, "up") : null,
          portal: depth === d.ruin ? to("W", d.ruin, "portal") : null,
        };
        case "V": return { down: depth + 1 < d.vlad ? to("V", depth + 1, "down") : to("G", d.vlad, "branch"), up: depth - 1 >= d.vlad - 3 ? to("V", depth - 1, "up") : null };
        case "W": return { portal: depth === d.ruin ? to("G", d.ruin, "portal") : null, up: depth > d.ruin - 2 ? to("W", depth - 1, "up") : null, down: depth < d.ruin ? to("W", depth + 1, "down") : null };
        case "P": return { portal: depth < d.sanctum + 5 ? to("P", depth + 1, "down") : null };
      }
      return {
        up: depth > 1 ? to("D", depth - 1, "up") : this.hasCrown() ? to("P", d.sanctum + 1, "down") : null,
        down: depth < d.castle ? to("D", depth + 1, "down") : null,
        side: depth === d.minesEntry ? to("M", depth + 1, "down") : depth === d.puzzle ? to("S", depth - 1, "up") : null,
        portal: depth === d.quest ? to("Q", d.quest + 1, "portal") : depth === d.fort ? to("F", d.fort, "portal") : null,
      };
    },
    // The way out you are standing on (stairs only), or null.
    wayHere() {
      const L = this.level, p = this.p, t = L.tile(p.x, p.y);
      if (t !== STAIRS && t !== UPSTAIRS) return null;
      const ways = this.exits(), side = L.branch && L.branch.x === p.x && L.branch.y === p.y;
      return (side ? ways.side : t === STAIRS ? ways.down : ways.up) || null;
    },
    // Where falling through the floor takes you (null: the floor holds).
    fallTarget(branch = this.branch, depth = this.depth) {
      const d = this.dungeon, to = (b, n, how = "fall") => ({ branch: b, depth: n, how });
      switch (branch) {
        case "D": return depth < d.castle ? to("D", depth + 1) : to("G", d.valley, "down");
        case "M": return depth < d.minesEnd ? to("M", depth + 1) : null;
        case "S": return depth + 1 < d.puzzle ? to("S", depth + 1, "down") : to("D", d.puzzle);
        case "Q": return depth < d.quest + 5 && (depth > d.quest + 1 || this.quest.allowed) ? to("Q", depth + 1) : null;
        case "G": return depth < d.bottom ? to("G", depth + 1) : null;
      }
      return null;
    },
    canDigDown() { return !this.level?.hard && !!this.fallTarget(); },
    fallThrough() {
      const t = this.fallTarget();
      if (!t) { this.msg("The floor below is solid rock. You stay where you are."); return false; }
      this.newLevel(t.depth, t.how, t.branch);
      return true;
    },
    // The levels a level teleport can reach from here (null: none).
    levelRange() {
      const d = this.dungeon;
      switch (this.branch) {
        case "D": {
          const seen = Math.max(this.depth, ...Object.keys(this.levels).filter((k) => k[0] === "D").map((k) => +k.slice(1)));
          return [1, Math.min(d.castle, Math.max(d.medusa, seen))];
        }
        case "M": return [d.minesEntry + 1, d.minesEnd];
        case "G": return [d.valley, d.bottom];
        case "Q": return this.quest.allowed ? [d.quest + 1, d.quest + 5] : null;
      }
      return null;
    },
    levelTeleport() {
      const r = this.levelRange();
      if (r && this.has("tcontrol") && this.interactive && !this.p.para) {
        this.pendingLevel = "";
        this.msg(`To what level do you want to teleport? Type ${r[0]}-${r[1]} and Enter (Esc: random).`, "hint");
        return;
      }
      this.finishLevelTeleport(null);
    },
    finishLevelTeleport(n) {
      this.pendingLevel = null;
      const r = this.levelRange();
      if (!r) { this.msg("You feel very disoriented for a moment."); return; }
      const [lo, hi] = r;
      let to = n ?? lo - 1 + rnd(Math.max(1, Math.min(hi, this.depth + 3) - lo + 1));
      to = Math.max(lo, Math.min(hi, to));
      if (to === this.depth) { this.msg("You shudder for a moment."); return; }
      this.msg(to < this.depth ? "You rise up, through the ceiling!" : "You sink through the floor!", "bad");
      this.newLevel(to, to < this.depth ? "up" : "fall");
    },

    // ---- names ----
    bottom(branch = this.branch) { const d = this.dungeon; return branch === "M" ? d.minesEnd : branch === "G" ? d.sanctum : d.castle; },
    where(depth = this.depth, branch = this.branch) {
      const d = this.dungeon, kind = this.levelKind(branch, depth), q = this.questInfo();
      switch (branch) {
        case "M": return `level ${depth} of the Gnomish Mines`;
        case "S": return `the Boulder Halls, floor ${d.puzzle - depth}`;
        case "F": return "the Gilded Fort";
        case "Q": return kind === "qhome" ? q.home : kind === "qgoal" ? q.goal : `the wilds beyond ${q.home}`;
        case "G": return kind === "valley" ? "the Valley of the Dead" : kind === "sanctum" ? "the Sanctum of Moloch" : `level ${depth} of the Underworld`;
        case "V": return `Vlad's Tower, floor ${d.vlad - depth}`;
        case "W": return `the Hollow King's tower, floor ${d.ruin - depth + 1}`;
        case "P": return PLANE_NAMES[depth - d.sanctum - 1];
      }
      return kind === "medusa" ? `Medusa's island (level ${depth})` : kind === "castle" ? `the Castle (level ${depth})` : `dungeon level ${depth}`;
    },
    // The short form, for the status line.
    placeLabel() {
      const d = this.dungeon, n = this.depth;
      switch (this.branch) {
        case "M": return `Mines ${n}`;
        case "S": return `Halls ${d.puzzle - n}/4`;
        case "F": return "Fort";
        case "Q": return `Quest ${n - d.quest}/5`;
        case "G": return n === d.valley ? "Valley" : n === d.sanctum ? "Sanctum" : `Under ${n}`;
        case "V": return `Vlad ${d.vlad - n}/3`;
        case "W": return `Tower ${d.ruin - n + 1}/3`;
        case "P": return ["Earth", "Air", "Fire", "Water", "Astral"][n - d.sanctum - 1];
      }
      return `Dlvl ${n}`;
    },
    // Is this the last stretch? (the music changes)
    finalStretch() { return this.branch === "P" || this.level?.kind === "sanctum" || this.level?.kind === "tower3"; },
    arrivalText(how, from, fromBranch) {
      const here = this.where();
      if (how === "portal") return `The world folds, and unfolds again. You are in ${here}.`;
      if (this.branch !== fromBranch) {
        if (this.branch === "M") return "You climb down into the Gnomish Mines.";
        if (this.branch === "P") return `You pass through. You are on ${here}.`;
        return how === "fall" ? `You land in ${here}.` : `You come to ${here}.`;
      }
      if (this.branch === "P") return `You pass through. You are on ${here}.`;
      if (how === "fall") return `You land on ${here}.`;
      return how === "up" || how === "branch" ? `You climb up to ${here}.` : `You climb down to ${here}.`;
    },
    stairsHint() {
      const L = this.level, p = this.p, t = L.tile(p.x, p.y);
      if (t !== STAIRS && t !== UPSTAIRS) return;
      const way = this.wayHere();
      const into = way && way.branch !== this.branch ? `, ${way.branch === "P" ? "out of the dungeon and beyond" : (t === STAIRS ? "into " : "to ") + BRANCH_NAMES[way.branch]}` : "";
      if (t === STAIRS) this.msg(way ? `There is a staircase down here${into}. Press Enter to descend.` : "There is a staircase down here, choked with rubble.", "hint");
      else this.msg(way ? `There is a staircase up here${into}. Press Enter (or <) to climb.` : "There is a staircase up here, out of the dungeon.", "hint");
    },

    // ---- making a level ----
    // Where you set foot on a level you come to.
    arrivalSpot(L, how) {
      if (how === "branch" && L.branch) return [L.branch.x, L.branch.y];
      if (how === "portal") return L.portal ? [L.portal.x, L.portal.y] : [...L.start];
      if (how === "up") return L.arriveUp ? [...L.arriveUp] : L.tile(...L.stairs) === STAIRS ? [...L.stairs] : this.landingSpot(L);
      if (how === "down") return L.upstairs && L.tile(...L.upstairs) === UPSTAIRS ? [...L.upstairs] : [...L.start];
      return this.landingSpot(L);
    },
    landingSpot(L) {
      const b = L.fallBox;
      return L.randomFloor((x, y) => !L.monsterAt(x, y) && (!b || (x >= b[0] && y >= b[1] && x <= b[2] && y <= b[3])) && !(L.portal && L.portal.x === x && L.portal.y === y));
    },
    // Side stairs and portals of the level just built.
    addWays(L) {
      const ways = this.exits();
      const plain = () => {
        const inside = (r, [x, y]) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
        const rooms = L.rooms.filter((r) => !r.special && !inside(r, L.start) && !inside(r, L.stairs));
        const r = pick(rooms.length ? rooms : L.rooms);
        for (let tries = 0; tries < 60; tries++) {
          const x = r.x + rn(r.w), y = r.y + rn(r.h);
          if (L.tile(x, y) === FLOOR && !L.boulderAt(x, y) && cheb(x, y, ...L.start) > 1 && !(L.branch && L.branch.x === x && L.branch.y === y)) return [x, y];
        }
        return L.randomFloor((x, y) => cheb(x, y, ...L.start) > 1 && !(L.branch && L.branch.x === x && L.branch.y === y));
      };
      if (ways.side) {
        const up = ways.side.how === "up";
        let at = null;
        for (const e of L.marks?.ends || []) if (L.tile(...e) === FLOOR) { at = e; break; }
        at ||= plain();
        L.tiles[L.idx(...at)] = up ? UPSTAIRS : STAIRS;
        L.branch = { x: at[0], y: at[1], up };
      }
      if (ways.portal) {
        const at = this.branch === "P" ? L.stairs : L.marks?.p?.[0] || plain();
        L.portal = { x: at[0], y: at[1] };
      }
    },
    // Levels with a way out of their own, and all the drawn ones, are never bones levels.
    noBones(branch = this.branch, depth = this.depth) {
      const ways = this.exits(branch, depth), kind = this.levelKind(branch, depth);
      return !!(ways.side || ways.portal || BUILDERS[kind]) && kind !== "maze";
    },
    // Fill a level of a special kind. False: it is an ordinary one (rooms and corridors).
    fillSpecial(kind) {
      const L = this.level;
      if (!kind || kind === "oracle") return false;
      if (kind === "minetown") { this.fillMinetown(); this.stockCandles(); }
      else if (kind === "bigroom") this.fillBigroom();
      else if (kind === "mines" || kind === "minesend") this.fillMines(kind);
      else FILLS[kind.replace(/\d$/, "")].call(this, L, kind);
      if (L.portal && this.branch === "G") this.msg("A doorway of pale light hangs in the ruin: a magic portal.", "hint");
      return true;
    },
    // Minetown's shop always has candles to sell (the rite needs seven).
    stockCandles() {
      const L = this.level, s = this.shops().find((o) => o.kind === "chandlery") || this.shops()[0];
      if (!s) return;
      const free = [];
      for (let k = 0; k < L.tiles.length; k++) { const x = k % L.w, y = (k / L.w) | 0; if (L.roomOf[k] === s.room && L.tile(x, y) === FLOOR && !(x === s.home[0] && y === s.home[1]) && !L.monsterAt(x, y)) free.push([x, y]); }
      for (const [x, y] of shuffle(free).slice(0, 2)) { const it = candles(this, 2 + rn(3)); L.items.push({ x, y, item: it, price: this.priceOf(it) }); }
    },
    // An ordinary level of the main dungeon that holds a portal.
    portalNote() {
      const L = this.level;
      if (!L.portal || this.branch !== "D") return;
      this.msg(this.depth === this.dungeon.quest ? "You feel a pull, as of a voice calling you home: a magic portal is somewhere on this level." : "You hear the far-off clink of coins. A magic portal is somewhere on this level.", "hint");
    },

    // ---- who may be made at random ----
    monsterPool() {
      const d = this.depth, max = Math.max(1, Math.floor((d + this.p.lvl) / 2)), min = Math.floor(Math.min(d, 60) / 6);
      const ok = MONSTERS.filter((m) => !this.genocided.has(m.n) && !m.nogen && !m.fx?.sea);
      let pool = ok.filter((m) => { const k = Game.difficulty(m); return k <= max && k >= Math.min(min, 6); });
      // the Underworld belongs to demons and the dead
      if (this.branch === "G" || this.branch === "V" || this.branch === "W") {
        const dark = pool.filter((m) => m.cls === "demon" || m.cls === "undead" || m.fx?.el === "fire");
        if (dark.length && rn(4)) pool = dark;
      }
      if (pool.length) return pool;
      const lo = Math.min(...ok.map((m) => Game.difficulty(m)));
      return ok.filter((m) => Game.difficulty(m) === lo);
    },

    // ---- water, lava, boulders ----
    // How a monster gets about.
    overOf(m) { const fx = m.def.fx || {}; return fx.sea ? IN_WATER : fx.fly ? FLYING : fx.swim ? SWIMMING : ON_FOOT; },
    // The distances to the hero for something that moves this way.
    distFor(m, walking) {
      const over = this.overOf(m);
      if (over === ON_FOOT) return walking;
      let c = DIST.get(this);
      if (!c || c.turn !== this.turn || c.level !== this.level) DIST.set(this, c = { turn: this.turn, level: this.level, maps: {} });
      return c.maps[over] ||= this.level.distances(this.p.x, this.p.y, over);
    },
    // Is the rock here beyond digging? (the walls men built on the drawn levels, and whole levels)
    hardRock(x, y) { const L = this.level; return !!L.hard || (!!BUILDERS[L.kind] && L.wallOf[L.idx(x, y)] >= 0); },
    // Push the boulder at (bx, by) one square on. "moved": the way is free now; false: it will not
    // move (and you have not used your turn); true: you spent the turn on it.
    pushBoulder(bx, by, dx, dy) {
      const L = this.level, b = L.boulderAt(bx, by), tx = bx + dx, ty = by + dy;
      if (this.has("levitation")) { this.msg("You float above the floor and cannot get a grip on the boulder."); return false; }
      if (L.puzzle && dx && dy) { this.msg("Boulders will not roll diagonally on this floor."); return false; }
      const stuck = () => { this.msg("You try to move the boulder, but in vain."); return false; };
      if (!L.in(tx, ty) || L.solid(tx, ty) || L.boulderAt(tx, ty) || L.closedDoor(tx, ty) || L.tile(tx, ty) === STAIRS || L.tile(tx, ty) === UPSTAIRS) return stuck();
      if (dx && dy && (L.tile(tx, ty) === DOOR || L.tile(bx, by) === DOOR || (L.solid(bx + dx, by) && L.solid(bx, by + dy)))) return stuck();
      if (L.monsterAt(tx, ty)) { this.msg("There is something on the other side of the boulder. Perhaps that is why you cannot move it."); return false; }
      this.emit({ t: "boulder", from: [bx, by], to: [tx, ty] });
      const trap = this.trapAt(tx, ty), liquid = L.liquid(tx, ty);
      if (liquid) {
        const lava = L.tile(tx, ty) === LAVA;
        L.tiles[L.idx(tx, ty)] = FLOOR; L.boulders = L.boulders.filter((o) => o !== b);
        this.msg(lava ? "The boulder sinks into the lava and hardens it: there is ground to walk on." : "The boulder sinks. It fills the water: there is ground to walk on.", "good");
        this.emit({ t: "map" });
      } else if (trap && ["hole", "pit", "trap door"].includes(trap.kind)) {
        L.traps = L.traps.filter((t) => t !== trap); L.boulders = L.boulders.filter((o) => o !== b);
        this.msg(trap.kind === "pit" ? "The boulder fills a pit." : `The boulder plugs a ${trap.kind}.`, "good");
        if (L.puzzle && !L.traps.some((t) => t.kind === "hole")) this.msg("The way to the stairs is open.", "good");
      } else {
        b.x = tx; b.y = ty;
        if (trap?.kind === "land mine") { L.traps = L.traps.filter((t) => t !== trap); L.boulders = L.boulders.filter((o) => o !== b); this.msg("KAABLAMm!!! The boulder sets off a land mine and is blown to bits.", "bad"); }
        else this.msg("With great effort you move the boulder.");
      }
      return "moved";
    },
    // You walked at water or lava you cannot cross. (True: the turn is spent.)
    wade(nx, ny) {
      const L = this.level, p = this.p, lava = L.tile(nx, ny) === LAVA;
      if (L.bridge && !L.bridge.open && L.bridge.span.some(([x, y]) => x === nx && y === ny)) return this.hailBridge();
      if (p.conf > 0 || p.stun > 0) {
        // not by choice: in you go
        this.emit({ t: "move", who: "P", from: [p.x, p.y], to: [nx, ny] });
        const back = [p.x, p.y];
        p.x = nx; p.y = ny;
        this.dunk(back);
        return true;
      }
      this.msg(lava ? "That is molten lava. You would need to float over it, or cool it." : "The water is deep. You would need to float over it, freeze it, or fill it with a boulder.");
      return false;
    },
    // You are in water or lava with nothing to hold you up: get out, or die there.
    dunk(back = null) {
      const L = this.level, p = this.p, lava = L.tile(p.x, p.y) === LAVA;
      const out = back && L.open(...back) && !L.monsterAt(...back) ? back : DIR8.map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => L.open(x, y) && !L.closedDoor(x, y) && !this.occupied(x, y));
      if (lava) {
        this.msg("You fall into the lava!", "bad");
        const fire = this.has("fireres");
        if (!out) { if (fire) { this.msg("You burn, slowly."); this.hurtPlayer(dice(4, 6), "molten lava"); } else this.die("burned to a crisp in molten lava"); return; }
        this.hurtPlayer(fire ? dice(2, 6) : dice(8, 6), "molten lava");
        if (rand() < 0.5) this.burnScroll?.();
      } else {
        this.msg("You fall into the water! You sink like a rock.", "bad");
        if (!out) { this.die("drowned"); return; }
      }
      if (this.over) return;
      p.x = out[0]; p.y = out[1]; p.held = null;
      this.emit({ t: "teleport", who: "P" });
      this.msg(lava ? "You drag yourself out, burning." : "You crawl, soaked, back onto dry ground.");
      this.arrive();
    },
    // Rays change the ground they cross. True: the map looks different now.
    rayOver(x, y, kind) {
      const L = this.level, k = L.idx(x, y), t = L.tiles[k], b = L.boulderAt(x, y);
      if (b && (kind === "force" || kind === "dig")) {
        L.boulders = L.boulders.filter((o) => o !== b);
        if (L.seen[k]) this.msg(kind === "dig" ? "The boulder crumbles to dust." : "The boulder shatters!");
        return true;
      }
      if (kind === "cold" && (t === WATER || t === LAVA) && !(L.bridge?.span || []).some(([bx, by]) => bx === x && by === y)) {
        L.tiles[k] = t === WATER ? ICE : FLOOR;
        if (L.seen[k]) this.msg(t === WATER ? "The water freezes." : "The lava cools and hardens.");
        return true;
      }
      if (kind === "fire" && t === ICE) { L.tiles[k] = WATER; if (L.seen[k]) this.msg("The ice melts."); return true; }
      if (L.bridge && ["open", "lock", "force"].includes(kind) && (L.bridge.span.some(([bx, by]) => bx === x && by === y) || (L.bridge.gate[0] === x && L.bridge.gate[1] === y))) {
        if ((kind === "lock") === L.bridge.open) return this.setBridge(kind !== "lock", true);
      }
      return false;
    },
    // Lower or raise the drawbridge.
    setBridge(open, quiet = false) {
      const L = this.level, B = L.bridge;
      if (!B || B.open === open) return false;
      if (!open && (B.span.some(([x, y]) => this.occupied(x, y)) || this.occupied(...B.gate))) { this.msg("The drawbridge strains, but something stands on it."); return false; }
      B.open = open;
      for (const [x, y] of B.span) L.tiles[L.idx(x, y)] = open ? BRIDGE : WATER;
      const gk = L.idx(...B.gate);
      L.tiles[gk] = open ? DOOR : WALL; L.doors[gk] = D_NONE;
      this.msg(open ? "With a rattle of chains the drawbridge comes down." : "The drawbridge rises, and the gate shuts behind it.", open ? "good" : "");
      if (open && !quiet) { for (const m of L.monsters) if (!m.tame && !m.peaceful && !m.def.fx?.sea) { m.asleep = false; m.aware = true; } this.msg("Horns sound inside. The garrison is awake!", "bad"); }
      this.emit({ t: "map" });
      this.updateFOV();
      return true;
    },
    // Walking at the raised bridge: you call across, and they come out to meet you.
    hailBridge() {
      this.msg("You shout across the moat.");
      this.setBridge(true);
      return true;
    },

    // ---- portals ----
    enterPortal() {
      const way = this.exits().portal;
      if (!way) return false;
      this.msg("You step into the shimmering light...");
      this.newLevel(way.depth, way.how, way.branch);
      return true;
    },

    // ---- the gaze of Medusa and her like ---- (true: it used the monster's turn)
    gazeAttack(m) {
      const p = this.p, L = this.level, kind = this.mfx(m).gaze;
      if (!kind || m.blindT > 0 || cheb(m.x, m.y, p.x, p.y) > 8 || !L.lit[L.idx(m.x, m.y)] || !this.clearLine(p.x, p.y, m.x, m.y)) return false;
      if (kind === "stun") {
        if (p.blind > 0 || rand() > 0.25) return false;
        p.stun = Math.max(p.stun || 0, 2 + rnd(4));
        this.msg(`The ${m.def.n} fixes you with his eyes. Your head swims!`, "bad");
        return true;
      }
      if (p.blind > 0) return false; // you cannot meet her eyes
      if (this.has("reflect")) {
        this.msg("The gorgon's gaze falls on you, and is thrown back at her.", "good");
        this.stoneMonster(m, true);
        return true;
      }
      this.msg("You meet the gorgon's gaze. Your limbs grow cold and heavy...", "bad");
      this.die("turned to stone by Medusa's gaze");
      return true;
    },

    // ---- hooks from the rules ----
    // Something died by your hand.
    onKill(m) {
      const fx = m.def.fx || {}, L = this.level;
      if (m.def === BOSS) {
        this.king.deaths++;
        this.king.back = this.turn + 150 + rn(250);
        this.msg("A hollow laugh lingers where he stood. This is not the last of the Hollow King.", "bad");
      }
      if (fx.rider) { (L.revive ||= []).push({ n: m.def.n, x: m.x, y: m.y, at: this.turn + 12 + rn(10) }); this.msg(`The ${m.def.n} falls. It will not stay fallen for long.`, "hint"); }
      // NetHack's xkilled(): the nemesis is a deed well done, the elder and the guards of home are not
      if (m.nemesis) { this.quest.done = true; this.adjAlign(Math.floor(this.alignLimit() / 4)); this.msg(`The ${m.def.n} is dead. Take the Silver Bell: you will need it at the bottom of the world.`, "good"); }
      if (m.leader) { this.msg("You have killed your own elder. Your god turns away from you.", "bad"); this.adjAlign(-(this.p.alignRec + Math.floor(this.alignLimit() / 2))); this.changeLuck(-10); this.p.anger = (this.p.anger || 0) + 5; }
      if (this.branch === "Q" && m.def.n === this.questInfo().guard && !m.leader) { this.adjAlign(-Math.floor(this.alignLimit() / 8)); this.msg("That was probably a bad idea...", "bad"); }
      if (fx.gaze === "stone") this.msg("The way down lies open in her hall.", "good");
    },
    // Once a turn.
    realmTurn() {
      const L = this.level, p = this.p;
      if (L.liquid(p.x, p.y) && !this.has("levitation") && !this.over) this.dunk();
      if (this.over) return;
      // the Riders get up again
      if (L.revive?.length) for (const r of L.revive.slice()) if (this.turn >= r.at) {
        L.revive = L.revive.filter((o) => o !== r);
        const at = this.occupied(r.x, r.y) ? this.freeSpots(1, r.x, r.y)[0] : [r.x, r.y];
        if (at) { put(this, r.n, at, { aware: true }); if (this.sees(...at)) this.msg(`The ${r.n} rises again!`, "bad"); }
      }
      // the Hollow King comes back for you, sooner when you carry the Crown
      const k = this.king;
      if (k.deaths > 0 && this.turn >= k.back && !L.noTele && this.branch !== "S" && !L.monsters.some((m) => m.def === BOSS && m.hp > 0)) {
        const at = this.freeSpots(1)[0];
        if (at) {
          for (const lv of Object.values(this.levels)) lv.monsters = lv.monsters.filter((m) => m.def !== BOSS);
          put(this, BOSS, at, { aware: true });
          this.msg("The air tears open. The Hollow King steps out of it: \"Did you think the grave would hold me?\"", "bad");
          k.back = Infinity; // until you put him down again
        }
      }
    },
    // Each time you set foot somewhere.
    realmArrive() {
      const L = this.level, p = this.p, d = this.dungeon;
      if (this.branch === "G" && this.depth === d.bottom && !d.sanctumOpen && L.stairs[0] === p.x && L.stairs[1] === p.y) {
        L.sigil = { x: p.x, y: p.y };
        this.msg("The ground trembles under your feet here. This is the place: ring the Bell, light the Candelabrum, read the Book.", "hint");
      }
      const alt = this.altarAt(p.x, p.y);
      if (alt && this.hasCrown() && this.branch === "P") this.msg(`You may lay the Ember Crown on this altar of ${this.godName(alt.align)} (floor card, or # then O).`, "hint");
      if (L.portal && L.portal.x === p.x && L.portal.y === p.y) this.msg("A magic portal shimmers around you. Step off it and on again to pass through.", "hint");
    },
    // Lifting the Crown is no longer the end: it has to be carried out, and offered.
    crownTaken() {
      if (this.told.crown) return;
      this.told.crown = true;
      this.msg("You hold the Ember Crown! It burns without heat. Now carry it up, out of the dungeon, to the altar of your god.", "good");
      this.emit({ t: "glow", color: 0xff8030 });
      if (this.king.back === Infinity || !this.king.deaths) { this.king.deaths ||= 1; this.king.back = Math.min(this.king.back, this.turn + 60 + rn(120)); }
    },

    // ---- the elder of your quest ----
    // True: this monster had something to say (and it took your turn).
    questTalk(m) {
      const q = this.questInfo(), p = this.p, say = (s, kind = "") => this.msg(`The ${m.def.n} says: "${s}"`, kind);
      if (m.leader) {
        if (this.quest.done) say(this.inv.some((i) => i.def.id === "silver bell") ? "You have done it. Keep the Bell: it opens the last door, far below the Castle." : "It is done, and we are free. Do not leave the Bell lying there: you will need it.", "good");
        else if (this.quest.allowed) say(`Go, then. The ${q.nemesis} holds ${q.goal}, four levels down. Bring back what was taken.`);
        else if (p.converted) say("You have turned from the faith you were raised in. There is no place for you here, and no errand.", "bad");
        else if (p.lvl < 14) say(`You have come home too soon. You are not yet strong enough to face the ${q.nemesis}. Come back when you have grown (level 14; you are level ${p.lvl}).`);
        else if (p.alignRec < 20) say(`You are strong enough, but you have not kept faith with ${this.godName()} as you should. Purify yourself: fight your god's enemies, harm none who mean you no harm, and come back when you are pious.`);
        else { this.quest.allowed = true; say(`You are ready. The ${q.nemesis} has taken ${q.goal} and the Silver Bell with it. The stairs are open to you: go, and come back alive.`, "good"); }
        return true;
      }
      if (m.def.n === q.guard && m.peaceful) { say(pick(["We hold the hall, but not for long.", `The ${q.nemesis} grows bolder every night.`, `Speak with the ${q.leader}.`, "It is good to see one of our own again."])); return true; }
      if (m.moloch) { say("The Crown is Moloch's. You will feed his fire."); return true; }
      if (m.def.n === "high priest") { say(m.peaceful ? "You have come far. Lay it on the altar." : "This temple is not yours. Begone!"); return true; }
      return false;
    },

    // ---- the rite ----
    // The Bell, the Candelabrum, its candles and the Book. (True: it took your turn.)
    useRelic(it) {
      const p = this.p, L = this.level, d = this.dungeon, id = it.def.id;
      const here = this.branch === "G" && this.depth === d.bottom && !d.sanctumOpen && L.stairs[0] === p.x && L.stairs[1] === p.y;
      const stand = this.inv.find((i) => i.def.id === "candelabrum");
      if (id === "wax candle") {
        if (!stand) { this.msg("You have nothing to set a candle in."); return false; }
        stand.candles ||= 0;
        if (stand.candles >= 7) { this.msg("The Candelabrum holds its seven candles already."); return false; }
        const n = Math.min(it.qty || 1, 7 - stand.candles);
        stand.candles += n;
        for (let i = 0; i < n; i++) this.removeOne(it);
        this.msg(`You set ${n === 1 ? "a candle" : n + " candles"} in the Candelabrum (${stand.candles} of 7).`);
        this.emit({ t: "gear" });
        return true;
      }
      if (id === "candelabrum") {
        if (it.lit) { it.lit = false; this.msg("You snuff the Candelabrum."); this.updateFOV(); return true; }
        if (!(it.candles >= 7)) { this.msg(`The Candelabrum holds ${it.candles || 0} of its seven candles. (Use a candle to set it in.)`); return false; }
        it.lit = true;
        this.msg(here ? "The seven flames burn tall and strangely still." : "The seven candles burn. Their flames flicker.");
        this.updateFOV();
        return true;
      }
      if (id === "silver bell") {
        this.msg(here ? "You ring the Silver Bell. It tolls, and the ground answers with a shudder!" : "You ring the Silver Bell. It gives one clear, lonely note.");
        for (const m of L.monsters) if (m.hp > 0 && cheb(m.x, m.y, p.x, p.y) <= 12) { m.asleep = false; if (!m.peaceful) m.aware = true; }
        if (here) this.rite.bell = this.turn;
        return true;
      }
      // the Book of the Dead
      if (p.blind > 0) { this.msg("You cannot read while blind."); return false; }
      if (!here) {
        this.msg("You read a line from the Book of the Dead. Far off, something that was at rest begins to stir.", "bad");
        const dead = MONSTERS.filter((m) => m.cls === "undead" && !m.nogen && m.lv <= Math.max(4, p.lvl));
        const at = this.freeSpots(1)[0];
        if (at && dead.length) put(this, pick(dead), at, { aware: true });
        return true;
      }
      if (!(stand?.lit && stand.candles >= 7) || this.turn - this.rite.bell > 6) {
        this.msg("You read the words. The ground trembles, and is still again.");
        this.msg(!(stand?.lit) ? "(The Candelabrum must burn with seven candles when you read.)" : "(Ring the Bell first, and read while its note still hangs in the air.)", "hint");
        return true;
      }
      d.sanctumOpen = true;
      L.tiles[L.idx(p.x, p.y)] = STAIRS; L.sigil = null;
      this.msg("You read the words aloud. The floor shudders and splits: a stair of black stone leads down into the fire!", "good");
      this.emit({ t: "map" }); this.emit({ t: "glow", color: 0xff4020 });
      this.updateFOV();
      return true;
    },

    // ---- the end ----
    // Lay the Crown on the altar you stand on.
    offerCrown() {
      const p = this.p, A = this.altarAt(p.x, p.y), crown = this.inv.find((i) => i.def.cat === "goal");
      if (!crown) { this.msg("You do not have the Ember Crown."); return false; }
      if (!A) { this.msg("You are not standing on an altar."); return false; }
      if (this.has("levitation")) { this.msg("You are floating high above the altar."); return false; }
      if (this.branch !== "P" || !A.high) {
        this.msg(A.align === "none" ? "Moloch's altar hungers for it. You snatch the Crown back just in time." : "The Crown grows hot in your hands. This is not the place: it must be offered on the Astral Plane.", "hint");
        return false;
      }
      this.breakConduct?.("atheist");
      if (A.align !== this.char.align) {
        this.inv = this.inv.filter((i) => i !== crown);
        this.msg(`You lay the Ember Crown on the altar of ${this.godName(A.align)}. A voice booms: "Thou hast strayed, and served me well in thy straying." The Crown is gone, and with it your purpose.`, "bad");
        this.over = true; this.deathReason = `gave the Ember Crown to ${this.godName(A.align)}, the wrong god`;
        this.emit({ t: "dead" });
        this.gameEnded();
        return true;
      }
      this.msg(`You lay the Ember Crown on the altar of ${this.godName()}. Light pours down. A voice like a bell: "Well done, mortal. Thou hast returned what was stolen."`, "good");
      this.win();
      return true;
    },
    win() {
      this.won = true; this.over = true;
      this.msg("You ascend, and take your place among the stars. You win!", "good");
      this.emit({ t: "won" });
      this.gameEnded();
    },
  });
}
