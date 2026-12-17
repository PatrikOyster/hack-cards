// Rooms that are more than rooms: shops, and the lairs an ordinary level may hold (a throne
// room, a hoard, a hive, a graveyard, a barracks, a swamp...), what you are told when you first
// walk into one, and what you hear of them from afar.
import { ITEM, MONSTERS, ALIGNS, rn, rnd, pick } from "./data.js";
import { FLOOR, DOOR, WATER, D_OPEN, D_LOCKED, D_NONE, D_BROKEN, openSecret } from "./dungeon.js";

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const byName = (n) => MONSTERS.find((d) => d.n === n);

// ---- shops ----
// How common each kind is (out of 100), and what it stocks: [share, what], where `what` is a
// category, or a list of things by name.
const VEGGIE = ["apple", "orange", "pear", "melon", "banana", "carrot", "slime mold", "food ration", "cram ration", "lembas wafer", "fortune cookie", "kelp frond", "eucalyptus leaf", "sprig of wolfsbane", "clove of garlic"];
export const SHOP_KINDS = [
  { name: "general store", odds: 42, stock: [[100, "any"]] },
  { name: "armor shop", odds: 14, stock: [[90, "armor"], [10, "weapon"]] },
  { name: "bookshop", odds: 10, stock: [[90, "scroll"], [10, "spellbook"]] },
  { name: "liquor emporium", odds: 10, stock: [[100, "potion"]] },
  { name: "weapon shop", odds: 5, stock: [[90, "weapon"], [10, "armor"]] },
  { name: "delicatessen", odds: 5, stock: [[86, "food"], [5, ["potion of fruit juice"]], [4, ["potion of booze"]], [5, ["potion of water"]]] },
  { name: "jewelers", odds: 3, stock: [[85, "ring"], [10, "gem"], [5, "amulet"]] },
  { name: "quality apparel and accessories", odds: 3, small: true, stock: [[90, "wand"], [5, ["leather gloves"]], [5, ["elven cloak"]]] },
  { name: "hardware store", odds: 3, stock: [[100, "tool"]] },
  { name: "rare books", odds: 3, small: true, stock: [[90, "spellbook"], [10, "scroll"]] },
  { name: "health food store", odds: 2, stock: [[70, VEGGIE], [20, ["potion of fruit juice"]], [4, ["potion of healing"]], [3, ["potion of full healing"]], [2, ["scroll of food detection"]], [1, ["lump of royal jelly"]]] },
  // only in a town
  { name: "chandlery", odds: 0, stock: [[78, ["wax candle"]], [5, ["brass lantern"]], [9, ["oil lamp"]], [3, ["magic lamp"]], [5, ["potion of oil"]]] },
];
const KEEPERS = ["Ambrosz", "Belwick", "Corvath", "Dunmere", "Eskild", "Fennimor", "Garrow", "Hesket", "Ilmari", "Jorund", "Kessaly", "Lorcan", "Mirosk", "Nettlow", "Orsolya", "Pernith", "Quillon", "Radomir", "Sunniva", "Tavish", "Ulrike", "Vessard", "Wynfor", "Yelpur", "Zdenka"];

// ---- lairs ----
// What you are told the first time you walk in, and whether your coming wakes the level.
const LAIRS = {
  court: { hail: "Banners, a dais, a sleeping court: you have walked into a throne room!", wakes: true },
  hoard: { hail: "Gold glints from wall to wall, and small folk snore on top of it.", wakes: false },
  zoo: { hail: "The smell hits you first. Somebody keeps a menagerie here, and its treasure with it.", wakes: true },
  hive: { hail: "The walls are wax and the air hums: a giant beehive!", wakes: false },
  graveyard: { hail: "Cold stone, old earth. Something here does not rest easy.", wakes: true },
  anthill: { hail: "The floor is alive with ants.", wakes: false },
  barracks: { hail: "Bunks, racks of arms, and soldiers asleep in rows: a barracks!", wakes: false },
  swamp: { hail: "Your boots sink. This room has gone to marsh.", wakes: true },
  nest: { hail: "A reek of droppings, and stone figures frozen in mid-step: a cockatrice nest!", wakes: false },
};

export function installRooms(Game, { corpseDef }) {
  Object.assign(Game.prototype, {
    // ------------------------------------------------------------- shops ----
    shops() { const L = this.level; if (!L.shops) L.shops = L.shop ? [L.shop] : []; return L.shops; },
    shopAt(x, y) { const L = this.level, r = L.roomOf[L.idx(x, y)]; return (r >= 0 && this.shops().find((s) => s.room === r)) || null; },
    // The shop in question: the one you stand in, else the one you were last in or at.
    curShop() { const L = this.level, p = this.p, all = this.shops(); return this.shopAt(p.x, p.y) || all.find((s) => s.room === L.shopNow) || all[0] || null; },
    shopOf(m) { return this.shops().find((s) => s.room === m?.shopRoom) || this.curShop(); },
    shopkeeper(s = this.curShop()) { return this.level.monsters.find((m) => m.shk && m.hp > 0 && (!s || m.shopRoom == null || m.shopRoom === s.room)); },
    // Something for the shelf of a shop of this kind.
    shopGoods(kind) {
      let roll = rn(100), what = "any";
      for (const [share, w] of kind.stock) { if (roll < share) { what = w; break; } roll -= share; }
      if (Array.isArray(what)) { const id = pick(what.filter((i) => ITEM[i])); if (id) return this.makeItem(ITEM[id]); what = "any"; }
      const fits = (d) => d.cat !== "goal" && (what === "any" || (what === "gem" ? !!d.gem : what === "tool" ? d.cat === "tool" && !d.gem && !d.container && !d.statue : d.cat === what));
      let it = null;
      for (let n = 0; n < 60; n++) { it = this.randomItem(); if (fits(it.def)) return it; }
      return fits(it.def) ? it : null;
    },
    // A room with a single door becomes a shop: the first such room, counting from the left,
    // that has no stairs in it. Its keeper stands just inside the door, and the rank of squares
    // along the door's wall is kept clear. `only` narrows the rooms; `kind` names the trade.
    makeShop(only = (r) => !r.special, kindName = null) {
      const L = this.level;
      const doorsOf = (r) => { if (r.doors) return r.doors.map(([x, y]) => L.idx(x, y)); const out = []; for (let k = 0; k < L.tiles.length; k++) if (L.tiles[k] === DOOR && L.wallOf[k] === r.id) out.push(k); return out; };
      const inside = (r, [x, y]) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
      const r = L.rooms.find((o) => only(o) && !o.cave && !inside(o, L.start) && !inside(o, L.stairs) && !(L.branch && inside(o, [L.branch.x, L.branch.y])) && !this.shops().some((s) => s.room === o.id) && doorsOf(o).length === 1);
      if (!r) return null;
      const door = doorsOf(r)[0], dx0 = door % L.w, dy0 = (door / L.w) | 0;
      let home = null, along = null;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = dx0 + dx, y = dy0 + dy; if (L.roomOf[L.idx(x, y)] === r.id) { home = [x, y]; along = dx ? "x" : "y"; } }
      if (!home) return null;
      // the door: a hidden one is made plain, an empty doorway gets a door (left open), and a
      // locked one means the shop is shut today, with a note in the dust outside
      if (L.secret?.[door]) { const s = openSecret(L, door); if (s?.trapped) L.doorTraps = L.doorTraps.filter((k) => k !== door); }
      if (L.doorTraps?.includes(door)) { L.doorTraps = L.doorTraps.filter((k) => k !== door); L.doors[door] = D_LOCKED; }
      if (L.doors[door] === D_NONE || L.doors[door] === D_BROKEN) L.doors[door] = D_OPEN;
      if (L.doors[door] === D_LOCKED) L.engravings.push({ x: dx0 - (home[0] - dx0), y: dy0 - (home[1] - dy0), type: "dust", text: "Shut for stocktaking" });
      L.monsters = L.monsters.filter((m) => !(m.x === dx0 && m.y === dy0));   // nothing lurks in a shop's doorway
      let kind = SHOP_KINDS.find((k) => k.name === kindName);
      if (!kind) {
        let roll = rn(100);
        kind = SHOP_KINDS.find((k) => (roll -= k.odds) < 0) || SHOP_KINDS[0];
        if (kind.small && r.w * r.h > 20) kind = SHOP_KINDS[0];   // too precious a trade for so big a room
      }
      const keeper = pick(KEEPERS.filter((n) => !this.shops().some((s) => s.shk === n)));
      const aside = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [home[0] + dx, home[1] + dy]).find(([x, y]) => L.roomOf[L.idx(x, y)] === r.id && cheb(x, y, dx0, dy0) > 1) || home;
      const shop = { id: `${this.levelKey()}:${r.id}`, room: r.id, door: [dx0, dy0], home, aside, kind: kind.name, name: `${keeper}'s ${kind.name}`, shk: keeper, angry: false, dead: false, greeted: false };
      this.shops().push(shop);
      r.lit = true; r.special ||= "shop";
      const inShop = (x, y) => L.roomOf[L.idx(x, y)] === r.id;
      L.monsters = L.monsters.filter((m) => !inShop(m.x, m.y));
      L.items = L.items.filter((f) => !inShop(f.x, f.y));
      L.gold = L.gold.filter((g) => !inShop(g.x, g.y));
      L.traps = (L.traps || []).filter((t) => !inShop(t.x, t.y));
      // the stock: every square but the rank by the door; now and then what looks like goods is a mimic
      const mimics = MONSTERS.filter((d) => /mimic$/.test(d.n) && !this.genocided?.has(d.n));
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        if (!inShop(x, y) || L.tile(x, y) !== FLOOR || (along === "x" ? x === home[0] : y === home[1])) continue;
        if (rn(100) < this.depth && mimics.length) { this.spawnMonster(pick(mimics), x, y); continue; }
        const it = this.shopGoods(kind);
        if (it) L.items.push({ x, y, item: it, price: this.priceOf(it) });
      }
      const def = { n: "shopkeeper", b: "humanoid", c: 0xc8a060, s: 1.05, lv: 12, sp: 18, ac: 0, at: [4, 4], fx: { weapon: true, hat: true, beard: true }, nocorpse: true };
      const m = this.spawnMonster(def, ...home);
      m.hp = m.maxhp = 60 + this.depth * 10;
      m.peaceful = true; m.shk = true; m.shkName = keeper; m.shopRoom = r.id; m.gold = 1000 + 30 * rnd(100);
      m.asleep = false;
      return shop;
    },

    // ------------------------------------------------------------ lairs ----
    // One room of an ordinary level may be given over to something. The first that comes up, in
    // this order: a shop (likely on the upper levels, rarer the deeper you go), a throne room, a
    // leprechauns' hoard, a zoo, a temple, a beehive, a graveyard, an anthill, a barracks, a
    // swamp, a cockatrice nest. Each has a depth it starts at and odds of its own.
    makeSpecialRoom() {
      const L = this.level, d = this.depth, gone = (n) => this.genocided?.has(n);
      const rooms = L.rooms.filter((r) => !r.special && !r.cave).length;
      if (d > 1 && d < (this.dungeon?.medusa ?? 99) && rooms >= (L.branch ? 4 : 3) && rn(d) < 3) { if (this.makeShop()) return; }
      else if (d > 4 && !rn(6)) this.makeLair("court");
      else if (d > 5 && !rn(8) && !gone("leprechaun")) this.makeLair("hoard");
      else if (d > 6 && !rn(7)) this.makeLair("zoo");
      else if (d > 8 && !rn(5)) this.makeTemple();
      else if (d > 9 && !rn(5) && !gone("killer bee")) this.makeLair("hive");
      else if (d > 11 && !rn(6)) this.makeLair("graveyard");
      else if (d > 12 && !rn(8) && this.antKind()) this.makeLair("anthill");
      else if (d > 14 && !rn(4) && !gone("soldier")) this.makeLair("barracks");
      else if (d > 15 && !rn(6)) this.makeSwamp();
      else if (d > 16 && !rn(8) && !gone("cockatrice")) this.makeLair("nest");
    },
    // A room for a lair or a temple: starting anywhere, the first that has no stairs up and is
    // either a dead end (one door) or lucky. The room with the stairs down is mostly passed over
    // (always, when `strict`).
    pickRoom(strict = false) {
      const L = this.level, n = L.rooms.length;
      const inside = (r, at) => !!at && at[0] >= r.x && at[1] >= r.y && at[0] < r.x + r.w && at[1] < r.y + r.h;
      for (let i = 0, k = rn(n); i < n; i++, k = (k + 1) % n) {
        const r = L.rooms[k];
        if (r.special || r.cave || inside(r, L.upstairs) || (L.branch && inside(r, [L.branch.x, L.branch.y])) || (L.portal && inside(r, [L.portal.x, L.portal.y]))) continue;
        if (inside(r, L.stairs) && (strict || rn(3))) continue;
        if ((r.doors?.length ?? 2) === 1 || !rn(5)) return r;
      }
      return null;
    },
    lairBeast(test, lv = this.depth) {
      const all = MONSTERS.filter((m) => test(m) && !m.nogen && !m.fx?.unique && !this.genocided?.has(m.n));
      if (!all.length) return null;
      const fit = all.filter((m) => m.lv <= lv + 2);
      return fit.length ? pick(fit) : all.reduce((a, b) => (b.lv < a.lv ? b : a));
    },
    antKind() {
      const D = this.dungeon || {};
      D.ants ??= rn(3);
      for (let i = 0; i < 3; i++) { const n = ["soldier ant", "fire ant", "giant ant"][(D.ants + this.depth + i) % 3]; if (!this.genocided?.has(n)) return byName(n); }
      return null;
    },
    // Who sleeps on a given square of a lair.
    lairDweller(type) {
      const d = this.depth, named = (re) => (m) => re.test(m.n), cls = (c) => (m) => m.cls === c;
      switch (type) {
        case "court": {
          const i = rn(60) + rn(3 * d);
          return this.lairBeast(i > 100 ? cls("dragon") : i > 95 ? cls("giant") : i > 85 ? cls("troll") : i > 75 ? named(/centaur/) : i > 60 ? cls("orc") : i > 45 ? named(/^bugbear$/) : i > 30 ? named(/^hobgoblin$/) : i > 15 ? named(/^gnom/) : named(/kobold/), 99);
        }
        case "barracks": { const i = rnd(80 + d); return byName(i <= 80 ? "soldier" : i <= 95 ? "sergeant" : i <= 99 ? "lieutenant" : i <= 100 ? "captain" : pick(["soldier", "sergeant", "lieutenant", "captain"])); }
        case "graveyard": {
          const i = rn(100), hd = rn(d);
          if (hd > 10 && i < 10) return this.lairBeast(cls("demon"), 99);
          if (hd > 8 && i > 85) return this.lairBeast(named(/^vampire/), 99);
          return i < 20 ? byName("ghost") : i < 40 ? byName("wraith") : this.lairBeast(named(/zombie$/));
        }
        case "hive": return byName("killer bee");
        case "hoard": return byName("leprechaun");
        case "nest": return byName("cockatrice");
        case "anthill": return this.antKind();
        default: return pick(this.monsterPool());
      }
    },
    makeLair(type, r = this.pickRoom()) {
      const L = this.level, d = this.depth;
      if (!r) return null;
      r.special = type;
      const door = r.doors?.[0] || [r.x - 1, r.y];
      const free = (x, y) => L.tile(x, y) === FLOOR && !this.occupied(x, y) && !this.featureAt(x, y);
      const spot = () => { for (let t = 0; t < 40; t++) { const x = r.x + rn(r.w), y = r.y + rn(r.h); if (L.tile(x, y) === FLOOR && !this.featureAt(x, y) && !L.itemsAt(x, y).length) return [x, y]; } return null; };
      let hoard = 500 * d, throne = null;
      if (type === "court") { throne = spot(); if (throne) L.thrones.push({ x: throne[0], y: throne[1] }); }
      const mid = [r.x + (r.w >> 1), r.y + (r.h >> 1)];
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        // the rank along the wall with the door in it is left empty
        if ((x === r.x && door[0] === x - 1) || (x === r.x + r.w - 1 && door[0] === x + 1) || (y === r.y && door[1] === y - 1) || (y === r.y + r.h - 1 && door[1] === y + 1)) continue;
        if (L.tile(x, y) !== FLOOR) continue;
        if (!this.occupied(x, y) && !(throne && throne[0] === x && throne[1] === y)) {
          const def = type === "hive" && x === mid[0] && y === mid[1] ? byName("queen bee") : this.lairDweller(type);
          if (def) { const m = this.spawnMonster(def, x, y); m.asleep = true; m.peaceful = false; m.lair = r.id; }
        }
        switch (type) {
          case "zoo": case "hoard": {
            // heaps that grow with the distance from the door, until the hoard is spent
            let i = ((x - door[0]) ** 2 + (y - door[1]) ** 2) ** 2;
            if (i >= hoard) i = 5 * d;
            hoard -= i;
            L.gold.push({ x, y, amount: 10 + rn(Math.max(1, i)) });
            break;
          }
          case "graveyard":
            if (!rn(5)) { const who = MONSTERS.filter((m) => /^(soldier|watchman|nurse|elf-lord|\w+-elf|dwarf|gnome|hobbit)$/.test(m.n)); const it = this.makeItem(corpseDef(pick(who)), { buc: "u" }); it.born = this.turn; L.items.push({ x, y, item: it }); }
            if (!rn(10)) this.placeBox(x, y);
            if (!rn(5) && free(x, y) && !L.itemsAt(x, y).length) this.makeGrave(x, y);
            break;
          case "hive": if (!rn(3)) L.items.push({ x, y, item: this.makeItem(ITEM["lump of royal jelly"]) }); break;
          case "barracks": if (!rn(20)) this.placeBox(x, y); break;
          case "nest":
            if (!rn(3)) { const who = MONSTERS.filter((m) => /^(soldier|watchman|dwarf|gnome|hobbit|\w+-elf)$/.test(m.n)); const contents = []; for (let n = rn(5); n > 0; n--) contents.push(this.randomItem()); this.makeStatue(pick(who), x, y, { contents: contents.filter((c) => c.def.cat !== "goal") }); }
            break;
          case "anthill": if (!rn(3)) { for (let n = 0; n < 40; n++) { const it = this.randomItem(); if (it.def.cat === "food") { L.items.push({ x, y, item: it }); break; } } } break;
        }
      }
      if (type === "hive" && !L.monsters.some((m) => m.lair === r.id && m.def.n === "queen bee")) {
        // the middle of the room was not free: the queen takes a worker's place
        const bee = L.monsters.find((m) => m.lair === r.id);
        if (bee) { L.monsters = L.monsters.filter((m) => m !== bee); const q = this.spawnMonster(byName("queen bee"), bee.x, bee.y); q.asleep = true; q.peaceful = false; q.lair = r.id; }
      }
      if (type === "court") {
        // a king on the throne, mace in hand, and the royal chest somewhere in the hall
        const i = rnd(d), king = byName(i > 9 ? "ogre king" : i > 5 ? "elvenking" : i > 2 ? "dwarf king" : "gnome king");
        if (throne && king) {
          const there = L.monsterAt(...throne); if (there) L.monsters = L.monsters.filter((m) => m !== there);
          const m = this.spawnMonster(king, ...throne); m.asleep = true; m.peaceful = false; m.lair = r.id;
          (m.inv ||= []).push(this.makeItem(ITEM.mace));
        }
        const c = spot();
        if (c) { const box = this.placeBox(...c); box.gold = (box.gold || 0) + 10 + rn(50 * d); }
      }
      return r;
    },
    // A swamp takes up to five rooms: every other square a pool, eels in some, fungus between.
    makeSwamp() {
      const L = this.level;
      const inside = (r, at) => !!at && at[0] >= r.x && at[1] >= r.y && at[0] < r.x + r.w && at[1] < r.y + r.h;
      const byDoor = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => L.tile(x + dx, y + dy) === DOOR || L.secret?.[L.idx(x + dx, y + dy)]?.t === "door");
      let eel = false;
      for (let i = 0; i < 5; i++) {
        const r = L.rooms[rn(L.rooms.length)];
        if (r.special || r.cave || inside(r, L.upstairs) || inside(r, L.stairs) || (L.branch && inside(r, [L.branch.x, L.branch.y])) || (L.portal && inside(r, [L.portal.x, L.portal.y]))) continue;
        r.special = "swamp";
        for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
          if (L.tile(x, y) !== FLOOR || this.occupied(x, y) || L.itemsAt(x, y).length || this.trapAt(x, y) || this.featureAt(x, y) || byDoor(x, y)) continue;
          if ((x + y) % 2) {
            L.tiles[L.idx(x, y)] = WATER;
            L.gold = L.gold.filter((g) => !(g.x === x && g.y === y));
            if (!eel || !rn(4)) { const def = byName(rn(5) ? "giant eel" : rn(2) ? "piranha" : "electric eel"); if (def && !this.genocided?.has(def.n)) { this.spawnMonster(def, x, y); eel = true; } }
          } else if (!rn(4)) {
            const def = this.lairBeast((m) => m.b === "fungus", 99);
            if (def) this.spawnMonster(def, x, y);
          }
        }
      }
    },
    // A temple on an ordinary level: an altar in the middle of the room and its priest beside it.
    makeTemple(r = this.pickRoom(true)) {
      const L = this.level;
      if (!r || L.temple) return null;
      const ax = r.x + (r.w >> 1), ay = r.y + (r.h >> 1), align = pick(ALIGNS);
      r.special = "temple"; r.lit = true;
      L.altars.push({ x: ax, y: ay, align });
      L.temple = { room: r.id, align };
      const at = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [ax + dx, ay + dy]).find(([x, y]) => L.tile(x, y) === FLOOR && !this.occupied(x, y));
      const priest = at && this.spawnMonster(byName("priest"), ...at);
      if (priest) { priest.peaceful = true; priest.priest = true; priest.asleep = false; }
      return r;
    },
    // You step into a lair for the first time: you are told what it is, and in the noisier
    // ones every sleeper on the level has one chance in three of waking (unless you move silently).
    enterRoom() {
      const L = this.level, p = this.p, r = L.rooms[L.roomOf[L.idx(p.x, p.y)]], lair = r && LAIRS[r.special];
      const s = this.shopAt(p.x, p.y);
      if (s) L.shopNow = s.room;
      if (!lair || r.entered) return;
      r.entered = true;
      const own = L.monsters.some((m) => m.lair === r.id && m.hp > 0);
      this.msg(r.special === "barracks" && !own ? "Bunks and empty racks: a barracks, and nobody home." : lair.hail, "hint");
      if (lair.wakes && !this.has("stealth")) for (const m of L.monsters) if (m.asleep && !m.mimic && !rn(3)) m.asleep = false;
    },

    // ------------------------------------------------- sounds of the level ----
    // What carries through the rock: now and then you hear what a level holds before you find
    // it. One sound a turn at most; a lair you have walked into is no longer news.
    levelSounds() {
      const L = this.level, p = this.p;
      if (p.engulfed || this.over || !L.rooms?.length) return;
      const hear = (...lines) => { this.msg(pick(lines)); return true; };
      const room = (kind) => L.rooms.find((r) => r.special === kind && !r.entered);
      const there = (r, test = () => true) => L.monsters.some((m) => m.hp > 0 && L.roomOf[L.idx(m.x, m.y)] === r.id && test(m));
      const here = L.roomOf[L.idx(p.x, p.y)];
      if (L.fountains?.length && !rn(400)) return hear("You hear water bubbling somewhere.", "You hear water splashing onto stone.", "You hear someone humming beside running water.");
      if (L.sinks?.length && !rn(300)) return hear("You hear a tap dripping.", "You hear water gurgling down a drain.");
      let r;
      if ((r = room("court")) && !rn(200) && there(r, (m) => m.asleep)) return hear("You hear the murmur of a court in session.", "You hear a herald's staff strike the floor.", "You hear a distant voice demand somebody's head.");
      if ((r = room("swamp")) && !rn(200)) return hear("You hear the whine of mosquitoes.", "You smell rot and standing water.");
      if (L.vault && !this.vaultGuard?.() && !this.inVault() && !rn(200)) {
        const v = this.vaultRoom(), gold = L.gold.some((g) => L.roomOf[L.idx(g.x, g.y)] === v.id);
        return hear(gold ? "You hear coins being counted, one by one." : "You hear someone turning a room upside down.", "You hear measured footsteps behind solid stone.");
      }
      if ((r = room("hive")) && !rn(200) && there(r, (m) => /bee/.test(m.def.n))) return hear("You hear a low, steady hum.", "You hear an angry buzzing.");
      if ((r = room("graveyard")) && !rn(200) && there(r, (m) => this.mfx(m).undead)) return hear("It is suddenly far too quiet.", "The hair on your neck prickles.");
      if ((r = room("barracks")) && !rn(200) && there(r, (m) => m.asleep)) return hear("You hear whetstones on steel.", "You hear heavy snoring.", "You hear dice rattle, and rough laughter.");
      if ((r = room("zoo")) && !rn(200) && there(r, (m) => m.asleep)) return hear("You hear something very large trumpet.", "You hear a bark that no dog ever made.");
      const shop = this.shops().find((s) => !s.dead && s.room !== here && this.shopkeeper(s));
      if (shop && !rn(200)) return hear("You hear a voice cursing all thieves.", "You hear the clink of a till.");
      if (L.temple && L.temple.room !== here && !rn(200) && L.monsters.some((m) => m.priest && m.hp > 0)) return hear(`You hear a hymn to ${this.godName(L.temple.align)}.`, `You hear a prayer chanted to ${this.godName(L.temple.align)}.`);
      if (L.kind === "oracle" && !this.oracleNear?.() && !rn(400)) return hear("You hear a wind where no wind can be.", "You hear someone raving in a trance.", "You hear snakes hiss in their sleep.");
      return false;
    },
  });
}
