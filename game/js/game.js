// Game rules: the hero, monsters, items, turns. No rendering here: the view
// reads the state and plays the one-shot effects queued in `game.fx`.
import {
  RACES, ROLES, DEATH_DROPS, TRAPS, CORPSE_FX, GIFT_TEXT, MONSTERS, BOSS, MAX_DEPTH, ITEMS, ITEM, CATEGORY_PROB, UNIDENTIFIED, STACKS, FORTUNES, HUNGER, XP_LEVELS,
  makeAppearances, rand, rn, rnd, dice, pick, weighted, shuffle,
} from "./data.js";
import { Level, computeFOV, DIR8, FLOOR, STAIRS, WALL, CORRIDOR } from "./dungeon.js";

const SLOTS_ARMOR = ["body", "head", "shield", "cloak", "boots", "gloves"];
// "potion of sickness" -> "potions of sickness", "dagger" -> "daggers"
const plural = (s) => { const m = s.match(/^(.*?)( of .*| "[^"]*")$/); const pl = (w) => /holy water$/.test(w) ? "flasks of " + w : w.endsWith("water") ? w : w.endsWith("s") ? w : w + "s"; return m ? pl(m[1]) + m[2] : pl(s); };
export const MAX_INV = 50;
// One food "item" per kind of monster, made on first use.
const corpseDefs = new Map();
export function corpseDef(m) {
  if (!corpseDefs.has(m.n)) corpseDefs.set(m.n, { id: m.n + " corpse", cat: "food", name: m.n + " corpse", nutrition: Math.round(20 + 380 * m.s * m.s + m.lv * 20), corpse: m, shape: "corpse" });
  return corpseDefs.get(m.n);
}
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const DESCRIPTIONS = {
  "ring of protection": "Wear it for better armor class.",
  "ring of regeneration": "Heals you every turn, but makes you hungry.",
  "ring of increase damage": "Your blows hit harder.",
  "ring of increase accuracy": "Your blows hit more often.",
  "ring of free action": "Nothing can paralyze you.",
  "ring of poison resistance": "Poison can't hurt you.",
  "ring of fire resistance": "Fire hurts you only half as much.",
  "ring of slow digestion": "You barely get hungry.",
  "ring of hunger": "Makes you hungry very fast.",
  "ring of teleportation": "Teleports you at random now and then.",
  "amulet of life saving": "Saves you once from death.",
  "amulet versus poison": "Poison can't hurt you.",
  "amulet of strangulation": "Chokes you to death in six turns. Take it off!",
  "potion of healing": "Heals some of your wounds.",
  "potion of extra healing": "Heals many of your wounds.",
  "potion of full healing": "Heals all of your wounds.",
  "potion of gain level": "You become one level more experienced.",
  "potion of gain ability": "You get stronger for good.",
  "potion of speed": "You move fast for a while.",
  "potion of see invisible": "Clears your sight and cures blindness.",
  "potion of sickness": "Poisonous. Don't drink it.",
  "potion of confusion": "Makes you stumble about.",
  "potion of blindness": "Blinds you for a long while.",
  "potion of sleeping": "Puts you to sleep. Dangerous near monsters.",
  "potion of booze": "Cheers you up and makes you a bit confused.",
  "potion of water": "Just water.",
  "scroll of identify": "Tells you what your unknown cards are.",
  "scroll of enchant weapon": "Makes your wielded weapon better.",
  "scroll of enchant armor": "Makes a piece of your armor better.",
  "scroll of remove curse": "Lifts the curse from your worn gear.",
  "scroll of teleportation": "Takes you somewhere else on this level.",
  "scroll of magic mapping": "Shows you the whole level.",
  "scroll of fire": "Burns everything around you, including you.",
  "scroll of create monster": "Summons a monster next to you.",
  "scroll of scare monster": "Monsters near you flee in terror.",
  "scroll of light": "Lights up the cave around you.",
  "wand of striking": "Zap it at a monster to hit it hard.",
  "wand of magic missile": "Shoots a ray of magic missiles.",
  "wand of fire": "Shoots a ray of fire.",
  "wand of cold": "Shoots a ray of cold.",
  "wand of lightning": "Shoots a ray of lightning.",
  "wand of sleep": "Puts the monsters in its ray to sleep.",
  "wand of slow monster": "Slows down a monster.",
  "wand of teleportation": "Sends a monster away.",
  "wand of digging": "Digs a tunnel through rock.",
  "ember crown": "The relic you came for. You win!",
};
const UNKNOWN_HINT = {
  potion: "An unknown potion. Drink it to find out what it does.",
  scroll: "An unknown scroll. Read it to find out what it does.",
  ring: "An unknown ring. Put it on, if you dare.",
  amulet: "An unknown amulet. Put it on, if you dare.",
  wand: "An unknown wand. Zap it to find out what it does.",
};

let uidCounter = 1;

export class Game {
  constructor() { this.reset(); }

  // A random character: { race, gender, role } (ids).
  static randomChar() { return { race: pick(RACES).id, gender: rand() < 0.5 ? "m" : "f", role: pick(ROLES).id }; }

  // "Elven Valkyrie" and friends.
  title(c = this.char) {
    const race = RACES.find((r) => r.id === c.race), role = ROLES.find((r) => r.id === c.role);
    const adj = { human: "Human", elf: "Elven", dwarf: "Dwarvish", gnome: "Gnomish", orc: "Orcish" }[race.id];
    return `${adj} ${c.gender === "f" && role.fem ? role.fem : role.name}`;
  }

  reset(char = this.char ?? Game.randomChar()) {
    this.char = char;
    const race = RACES.find((r) => r.id === char.race) || RACES[0];
    const role = ROLES.find((r) => r.id === char.role) || ROLES[0];
    this.fx = [];
    this.log = [];
    this.looks = makeAppearances();
    this.known = new Set();
    this.knownTraps = new Set();
    this.turn = 0;
    this.over = false;
    this.pendingIdentify = 0;
    this.won = false;
    this.deathReason = "";
    this.maxDepth = 1;
    this.inv = [];
    this.gear = { weapon: null, body: null, head: null, shield: null, cloak: null, boots: null, gloves: null, ringL: null, ringR: null, amulet: null };
    this.p = {
      uid: "P", x: 0, y: 0, hp: role.hp + race.hp, maxhp: role.hp + race.hp, lvl: 1, xp: 0, gold: role.gold || 0, nutrition: 900, abil: role.abil,
      intr: [...race.intr, ...role.intr], natAC: race.nat || 0,
      conf: 0, blind: 0, para: 0, fast: 0, strangle: 0, sick: 0, trapped: 0, held: null, faced: [0, 1], kills: 0,
    };
    this.depth = 1;
    this.newLevel(1);
    // starting kit: known, uncursed (unless the role says otherwise)
    const good = (cat, extra = () => true) => weighted(ITEMS.filter((i) => i.cat === cat && !i.bad && extra(i)));
    for (const [id, o] of role.kit) {
      const def = id === "*potion" ? good("potion", (i) => i.id !== "potion of water" && i.id !== "potion of booze") : id === "*scroll" ? good("scroll")
        : id === "*ring" ? good("ring", (i) => i.effect !== "teleportitis") : id === "*attackwand" ? good("wand", (i) => ["force", "magic", "fire", "cold", "sleep", "lightning"].includes(i.ray))
        : ITEM[id];
      const it = this.makeItem(def, { buc: o.buc || "u", ench: o.ench || (def.cat === "ring" && def.charged ? 1 : 0) });
      it.qty = o.qty || 1; it.bucKnown = true; it.enchKnown = true;
      this.known.add(def.id);
      const held = this.addToInv(it, true);
      if (o.equip) this.equip(held, true);
    }
    this.fx = this.fx.filter((e) => e.t !== "equip" && e.t !== "pickup" && e.t !== "identify");
    this.msg(`Welcome, ${this.title()}! You enter the dungeon in search of the Ember Crown.`, "good");
    this.updateFOV();
  }

  msg(text, kind = "") { this.log.push({ text, kind, turn: this.turn, t: performance.now() }); if (this.log.length > 60) this.log.shift(); }
  emit(e) { this.fx.push(e); }

  // ------------------------------------------------------------ levels ----
  newLevel(depth) {
    this.depth = depth;
    this.maxDepth = Math.max(this.maxDepth, depth);
    const L = this.level = new Level(depth);
    L.traps = [];
    [this.p.x, this.p.y] = L.start;
    this.p.held = null; this.p.trapped = 0;
    const final = depth >= MAX_DEPTH;
    if (final) {
      // no way further down: the Hollow King waits where the stairs would be
      L.tiles[L.idx(...L.stairs)] = FLOOR;
      const boss = this.spawnMonster(BOSS, ...L.stairs);
      boss.carries = this.makeItem(ITEM["ember crown"]);
      boss.asleep = false;
    }
    const nMon = 5 + Math.floor(depth * 0.8) + rn(3);
    for (let i = 0; i < nMon; i++) this.spawnRandomMonster(true);
    const nItems = 7 + rn(4);
    for (let i = 0; i < nItems; i++) {
      const [x, y] = L.randomFloor();
      L.items.push({ x, y, item: this.randomItem() });
    }
    this.placeTraps();
    const nGold = 3 + rn(3);
    for (let i = 0; i < nGold; i++) {
      const [x, y] = L.randomFloor();
      L.gold.push({ x, y, amount: dice(depth + 2, 25) });
    }
    if (depth > 1) this.msg(final ? `You reach the bottom of the dungeon (level ${depth}). Something ancient stirs.` : `You climb down to dungeon level ${depth}.`, final ? "bad" : "");
    this.emit({ t: "level" });
  }

  monsterPool() {
    const d = this.depth;
    const max = d <= 2 ? d - 1 + (rand() < 0.3 ? 1 : 0) : d + 1;
    return MONSTERS.filter((m) => m.lv <= max && m.lv >= Math.floor(d / 3) - 1);
  }

  spawnMonster(def, x, y) {
    const hp = def.lv === 0 ? rnd(4) : dice(def.lv, 8);
    const m = { uid: uidCounter++, def, x, y, hp, maxhp: hp, energy: rn(12), asleep: false, sleepT: 0, slow: false, flee: 0, aware: false, faced: [0, 1] };
    this.level.monsters.push(m);
    this.emit({ t: "spawn", who: m.uid });
    return m;
  }

  spawnRandomMonster(atStart = false, near = null) {
    const L = this.level, def = pick(this.monsterPool());
    let pos;
    if (near) {
      const free = DIR8.map(([dx, dy]) => [near[0] + dx, near[1] + dy]).filter(([x, y]) => L.open(x, y) && !this.occupied(x, y));
      if (!free.length) return null;
      pos = pick(free);
    } else {
      pos = L.randomFloor((x, y) => !this.occupied(x, y) && cheb(x, y, this.p.x, this.p.y) > (atStart ? 7 : 9) && !L.lit[L.idx(x, y)]);
    }
    const m = this.spawnMonster(def, ...pos);
    if (atStart && rand() < 0.35) m.asleep = true;
    const group = def.fx?.group;
    if (group && !near) {
      for (let i = 1; i < rnd(group); i++) {
        const free = DIR8.map(([dx, dy]) => [pos[0] + dx, pos[1] + dy]).filter(([x, y]) => L.open(x, y) && !this.occupied(x, y));
        if (free.length) { const g = this.spawnMonster(def, ...pick(free)); g.asleep = m.asleep; }
      }
    }
    return m;
  }

  occupied(x, y) { return (this.p.x === x && this.p.y === y) || !!this.level.monsterAt(x, y); }

  // ------------------------------------------------------------- items ----
  makeItem(def, o = {}) {
    const it = { uid: uidCounter++, def, qty: 1, ench: 0, buc: "u", bucKnown: false, enchKnown: false, charges: 0, worn: null };
    const r = rand();
    it.buc = o.buc ?? (r < 0.1 ? "c" : r < 0.2 ? "b" : "u");
    if (def.cat === "weapon" || def.cat === "armor" || def.charged) {
      it.ench = o.ench ?? (it.buc === "c" ? -rnd(3) : it.buc === "b" ? rnd(2) : rand() < 0.15 ? 1 : 0);
      if (def.charged && it.ench === 0) it.ench = it.buc === "c" ? -1 : 1;
    }
    if (def.cat === "wand") it.charges = 4 + rn(5);
    if (def.ammo) it.qty = 6 + rn(12);
    if (def.bad && (def.cat === "ring" || def.cat === "amulet") && rand() < (def.effect === "strangle" ? 0.3 : 0.9)) it.buc = "c";
    if (def.cat === "goal" || def.cat === "food") it.buc = "u";
    return it;
  }

  randomItem() {
    const cats = Object.entries(CATEGORY_PROB).map(([cat, prob]) => ({ cat, prob }));
    const cat = weighted(cats).cat;
    return this.makeItem(weighted(ITEMS.filter((i) => i.cat === cat)));
  }

  isKnown(it) { return !UNIDENTIFIED.has(it.def.cat) || this.known.has(it.def.id); }
  identifyType(id) { if (!this.known.has(id)) { this.known.add(id); this.emit({ t: "identify", id }); return true; } return false; }

  baseName(it) {
    const d = it.def, look = this.looks[d.id]?.name;
    if (this.isKnown(it)) return d.id === "potion of water" && it.bucKnown && it.buc !== "u" ? (it.buc === "b" ? "holy water" : "unholy water") : d.name;
    switch (d.cat) {
      case "potion": return `${look} potion`;
      case "scroll": return `scroll "${look}"`;
      case "ring": return `${look} ring`;
      case "amulet": return `${look} amulet`;
      case "wand": return `${look} wand`;
    }
    return d.name;
  }

  itemName(it, article = false) {
    let s = this.baseName(it);
    const showEnch = it.enchKnown && (it.def.cat === "weapon" || it.def.cat === "armor" || (it.def.charged && this.isKnown(it)));
    if (showEnch) s = `${it.ench >= 0 ? "+" : ""}${it.ench} ${s}`;
    if (it.bucKnown && it.def.cat !== "goal" && !/holy water/.test(s)) s = `${{ b: "blessed", u: "uncursed", c: "cursed" }[it.buc]} ${s}`;
    if (it.qty > 1) return `${it.qty} ${plural(s)}`;
    if (article && it.def.cat !== "goal") s = (/^[aeiou+]/i.test(s) && !s.startsWith("+") ? "an " : "a ") + s;
    return s;
  }

  // What a card shows. Kept here so the rules and the cards agree.
  cardInfo(it) {
    const d = it.def, known = this.isKnown(it);
    let stat = "", desc = known ? (DESCRIPTIONS[d.id] || "") : UNKNOWN_HINT[d.cat];
    let action = { weapon: "Wield", armor: "Wear", ring: "Put on", amulet: "Put on", potion: "Drink", scroll: "Read", wand: "Zap", food: "Eat", goal: "" }[d.cat];
    if (d.cat === "weapon") { stat = `${d.dmg[0]}d${d.dmg[1]}${it.enchKnown && it.ench ? (it.ench > 0 ? "+" : "") + it.ench : ""}`; desc = d.launcher ? `A bow. Wield it, then shoot arrows (click them, or V). Bashing with it does ${stat}.` : d.ammo ? `Arrows: ${stat} when shot from a bow. Click to fire if you wield one.` : `A weapon. Damage ${stat}.` + (d.thrown ? " Made for throwing." : ""); }
    if (d.cat === "armor") { const ac = d.ac + (it.enchKnown ? it.ench : 0); stat = `AC ${ac}`; desc = `Armor for your ${d.slot}. Protects ${ac}.` + (d.effect === "speed" ? " Makes you fast." : d.effect === "power" ? " Makes you hit much harder." : d.effect === "displace" ? " Monsters miss you more." : ""); }
    if (d.cat === "wand" && known) stat = `${it.charges} ch`;
    if (d.cat === "food") {
      stat = `${d.nutrition}`;
      desc = d.id === "fortune cookie" ? "A crunchy cookie with a message inside." : d.id === "carrot" ? `Food worth ${d.nutrition}. Good for the eyes.` : `Food worth ${d.nutrition} turns. Eat when hungry.`;
    }
    if (d.corpse) {
      const f = this.freshness(it);
      stat = { fresh: "Fresh", stale: "Stale", rotten: "Rotten" }[f];
      desc = `The corpse of a ${d.corpse.n}, worth ${d.nutrition}. ` + (f === "fresh" ? "Eat it while it is fresh." : f === "stale" ? "It smells a bit off…" : "It reeks. Eating it could kill you!");
    }
    if (d.ammo) action = this.gear.weapon?.def.launcher === d.ammo ? "Fire" : "Wield";
    if (it.worn) action = it.worn === "weapon" ? "Wielded" : "Worn";
    if (it.worn && d.cat !== "weapon") action = "Take off";
    if (it.worn === "weapon") action = "Unwield";
    return {
      title: cap(this.baseName(it)), full: cap(this.itemName(it)), stat, desc, action, known,
      cursed: it.bucKnown && it.buc === "c", blessed: it.bucKnown && it.buc === "b",
      ench: it.enchKnown && (d.cat === "weapon" || d.cat === "armor") ? it.ench : null,
      look: this.looks[d.id], qty: it.qty, worn: !!it.worn, cat: d.cat,
    };
  }

  addToInv(it, silent = false) {
    if (this.has("bucsight")) it.bucKnown = true;
    if ((STACKS.has(it.def.cat) || it.def.thrown) && !it.def.corpse) {
      const same = this.inv.find((o) => o.def.id === it.def.id && o.buc === it.buc && o.bucKnown === it.bucKnown && o.ench === it.ench && o.enchKnown === it.enchKnown);
      if (same) { same.qty += it.qty; if (!silent) this.emit({ t: "pickup", uid: same.uid }); return same; }
    }
    this.inv.push(it);
    if (!silent) this.emit({ t: "pickup", uid: it.uid });
    return it;
  }

  removeOne(it) {
    if (it.qty > 1) { it.qty--; return; }
    this.unwearSilently(it);
    this.inv = this.inv.filter((o) => o !== it);
  }

  unwearSilently(it) { if (it.worn) { this.gear[it.worn] = null; it.worn = null; this.emit({ t: "gear" }); } }

  ac() {
    let ac = 10 - this.p.natAC;
    for (const s of SLOTS_ARMOR) { const a = this.gear[s]; if (a) ac -= a.def.ac + a.ench; }
    for (const r of [this.gear.ringL, this.gear.ringR]) if (r?.def.effect === "protection") ac -= r.ench;
    return ac;
  }
  has(effect) {
    const g = this.gear;
    return this.p.intr.includes(effect) || [g.ringL, g.ringR, g.amulet, g.boots, g.gloves, g.cloak].some((i) => i?.def.effect === effect);
  }
  ringBonus(effect) { let b = 0; for (const r of [this.gear.ringL, this.gear.ringR]) if (r?.def.effect === effect) b += r.ench; return b; }
  speed() { return 12 + (this.p.fast > 0 ? 6 : 0) + (this.has("speed") ? 6 : 0); }
  poisonRes() { return this.has("poisonres"); }

  // ----------------------------------------------------------- actions ----
  // Every action returns true when it took a turn.
  act(kind, ...args) {
    if (this.over || this.p.para > 0 || this.pendingIdentify > 0) return false;
    const took = this[kind](...args);
    if (took) this.endTurn();
    return took;
  }

  move(dx, dy) {
    const p = this.p, L = this.level;
    if (p.conf > 0 && rand() < 0.4) { [dx, dy] = pick(DIR8); }
    p.faced = [dx, dy];
    const nx = p.x + dx, ny = p.y + dy;
    const m = L.monsterAt(nx, ny);
    if (m) { this.attack(m); return true; }
    if (!L.canStep(p.x, p.y, dx, dy)) {
      if (p.conf > 0) { this.msg("You stumble into the rock."); return true; }
      return false;
    }
    if (p.trapped > 0) {
      p.trapped--;
      this.msg(p.trapped ? (p.trapKind === "pit" ? "You are still in a pit." : "You are caught in a bear trap.") : (p.trapKind === "pit" ? "You crawl to the edge of the pit." : "You pull your foot out of the bear trap."));
      return true;
    }
    if (p.held) {
      const h = L.monsters.find((o) => o.uid === p.held && o.hp > 0);
      if (h && cheb(h.x, h.y, p.x, p.y) <= 1) { this.msg(`You are stuck to the ${h.def.n}!`, "bad"); return true; }
      p.held = null;
    }
    this.emit({ t: "move", who: "P", from: [p.x, p.y], to: [nx, ny] });
    p.x = nx; p.y = ny;
    const trap = this.trapAt(nx, ny);
    if (trap) { const d0 = this.depth; this.springTrap(trap); if (this.over || this.depth !== d0) return true; }
    this.arrive();
    return true;
  }

  arrive() {
    const p = this.p, L = this.level;
    const g = L.gold.find((o) => o.x === p.x && o.y === p.y);
    if (g) { p.gold += g.amount; L.gold = L.gold.filter((o) => o !== g); this.msg(`You pick up ${g.amount} gold pieces.`, "gold"); this.emit({ t: "gold", amount: g.amount }); }
    for (const fi of L.itemsAt(p.x, p.y)) {
      if (fi.item.def.corpse) { this.msg(`There is ${this.itemName(fi.item, true)} here. Click it on the floor card (or F) to eat it.`, "hint"); continue; }
      if (!this.canCarry(fi.item)) { this.msg(`You see ${this.itemName(fi.item, true)} here, but your backpack is full.`, "bad"); continue; }
      L.items = L.items.filter((o) => o !== fi);
      const it = this.addToInv(fi.item);
      this.msg(`You pick up ${this.itemName(fi.item, true)}.`);
      if (fi.item.def.cat === "goal") return this.win();
    }
    if (L.tile(p.x, p.y) === STAIRS) this.msg("There is a staircase down here. Press Enter to descend.", "hint");
  }

  // Waiting a turn also searches the squares around you.
  rest() { this.search(0.3); return true; }

  descend() {
    if (this.level.tile(this.p.x, this.p.y) !== STAIRS) { this.msg("There are no stairs here."); return false; }
    this.newLevel(this.depth + 1);
    return true;
  }

  // Click on a card.
  use(uid, dir) {
    const it = this.inv.find((i) => i.uid === uid);
    if (!it) return false;
    const d = it.def;
    this.emit({ t: "cardUse", uid, cat: d.cat });
    switch (d.cat) {
      case "weapon": case "armor": case "ring": case "amulet":
        return it.worn ? this.unequip(it) : this.equip(it);
      case "potion": this.removeOne(it); this.quaff(it); return true;
      case "scroll": this.removeOne(it); this.read(it); return true;
      case "food": this.removeOne(it); this.eat(it); return true;
      case "wand": return this.zap(it, dir);
      case "goal": this.msg("The crown is warm in your hands."); return false;
    }
    return false;
  }

  drop(uid) {
    const it = this.inv.find((i) => i.uid === uid);
    if (!it) return false;
    if (it.worn && it.buc === "c") { it.bucKnown = true; this.msg(`You can't. Your ${this.baseName(it)} is cursed!`, "bad"); return false; }
    this.unwearSilently(it);
    this.inv = this.inv.filter((o) => o !== it);
    this.level.items.push({ x: this.p.x, y: this.p.y, item: it, dropped: true });
    this.msg(`You drop ${this.itemName(it, true)}.`);
    this.emit({ t: "drop", uid });
    return true;
  }

  // The equipment slots an item fits in.
  slotsFor(it) {
    const d = it.def;
    if (d.cat === "weapon") return ["weapon"];
    if (d.cat === "armor") return [d.slot];
    if (d.cat === "ring") return ["ringL", "ringR"];
    if (d.cat === "amulet") return ["amulet"];
    return [];
  }

  // Drag-and-drop: put an item into a given slot, swapping out what was there.
  equipTo(uid, slot) {
    const it = this.inv.find((i) => i.uid === uid);
    if (!it) return false;
    if (!this.slotsFor(it).includes(slot)) { this.msg(`The ${this.baseName(it)} doesn't go there.`); return false; }
    if (it.worn === slot) return false;
    if (it.worn) {
      // moving a ring from one hand to the other
      if (it.buc === "c") { it.bucKnown = true; this.msg(`You can't. Your ${this.baseName(it)} is cursed!`, "bad"); return true; }
      const other = this.gear[slot];
      if (other?.buc === "c") { other.bucKnown = true; this.msg(`You can't. Your ${this.baseName(other)} is cursed!`, "bad"); return true; }
      this.gear[it.worn] = other; if (other) other.worn = it.worn;
      this.gear[slot] = it; it.worn = slot;
      this.emit({ t: "gear" });
      this.msg(`You move the ${this.baseName(it)} to your other hand.`);
      return true;
    }
    return this.equip(it, false, slot);
  }

  equip(it, silent = false, slot = null) {
    const d = it.def, g = this.gear;
    if (!slot) {
      const slots = this.slotsFor(it);
      // first free slot, else the first one whose item can come off
      slot = slots.find((s) => !g[s]) || slots.find((s) => g[s].buc !== "c") || slots[0];
    }
    const old = g[slot];
    if (old?.buc === "c") { old.bucKnown = true; this.msg(`You can't. Your ${this.baseName(old)} is cursed!`, "bad"); return true; }
    // body armor goes under the cloak: take the cloak off and back on
    let cloakDance = false;
    if (slot === "body" && g.cloak) {
      if (g.cloak.buc === "c") { g.cloak.bucKnown = true; this.msg("You can't get your cloak off. It is cursed!", "bad"); return true; }
      cloakDance = true;
    }
    if (old) {
      old.worn = null;
      if (old.def.effect === "strangle") this.p.strangle = 0;
    }
    g[slot] = it; it.worn = slot;
    this.emit({ t: "gear" });
    this.emit({ t: "equip", uid: it.uid, slot });
    if (silent) return true;
    if (cloakDance) this.msg("You take off your cloak, change armor and put the cloak back on.");
    if (old) this.msg(`You ${slot === "weapon" ? "put away" : "take off"} the ${this.baseName(old)}.`);
    if (d.cat === "weapon") {
      this.msg(`You wield ${this.itemName(it, true)}.`);
      if (it.buc === "c") { it.bucKnown = true; this.msg(`The ${d.name} welds itself to your hand!`, "bad"); }
    } else if (d.cat === "armor") {
      it.enchKnown = true;
      this.msg(`You put on ${this.itemName(it, true)}.`);
      if (it.buc === "c") { it.bucKnown = true; this.msg("It feels deathly cold. It is cursed!", "bad"); }
      if (d.effect === "speed") { this.msg("You feel yourself speed up.", "good"); }
    } else {
      this.msg(`You put on ${this.itemName(it, true)}.`);
      this.noticeAccessory(it, true);
    }
    return true;
  }

  noticeAccessory(it, on) {
    const e = it.def.effect;
    if (e === "protection" && it.ench) { this.identifyType(it.def.id); it.enchKnown = true; this.msg(on ? "You feel more protected." : "You feel less protected.", on ? "good" : ""); }
    if (e === "strangle" && on) { this.identifyType(it.def.id); this.p.strangle = 6; this.msg("It constricts your throat!", "bad"); }
    if (e === "hunger" && on) this.msg("You feel a little hollow inside.");
  }

  unequip(it) {
    if (it.buc === "c") { it.bucKnown = true; this.msg(`You can't. Your ${this.baseName(it)} is cursed!`, "bad"); return true; }
    if (it.worn === "body" && this.gear.cloak) {
      if (this.gear.cloak.buc === "c") { this.gear.cloak.bucKnown = true; this.msg("You can't get your cloak off. It is cursed!", "bad"); return true; }
      this.msg("You take off your cloak first, then put it back on.");
    }
    const slot = it.worn;
    this.gear[slot] = null; it.worn = null;
    this.emit({ t: "gear" });
    this.emit({ t: "unequip", uid: it.uid, slot });
    this.msg(slot === "weapon" ? `You stop wielding the ${this.baseName(it)}.` : `You take off the ${this.baseName(it)}.`);
    if (it.def.effect === "strangle") { this.p.strangle = 0; this.msg("You can breathe again.", "good"); }
    if (it.def.effect === "protection") this.noticeAccessory(it, false);
    return true;
  }

  heal(n, raiseMax = 0) {
    const p = this.p;
    p.hp += n;
    if (p.hp > p.maxhp) { p.maxhp += raiseMax; p.hp = Math.min(p.hp, p.maxhp); }
    this.emit({ t: "heal", who: "P", amount: n });
  }

  quaff(it) {
    const p = this.p, id = it.def.id, b = it.buc === "b" ? 1 : it.buc === "c" ? -1 : 0;
    let ident = true;
    switch (id) {
      case "potion of healing": this.heal(dice(6 + 2 * b, 4), 1); p.blind = 0; if (p.sick && b >= 0) { p.sick = 0; this.msg("Your stomach settles.", "good"); } this.msg("You feel better.", "good"); break;
      case "potion of extra healing": this.heal(dice(6 + 2 * b, 8), b + 2); p.blind = 0; if (p.sick) { p.sick = 0; this.msg("Your stomach settles.", "good"); } this.msg("You feel much better.", "good"); break;
      case "potion of full healing": this.heal(400, 4 + 4 * b); p.blind = 0; p.sick = 0; this.msg("You feel completely healed.", "good"); break;
      case "potion of gain level": this.msg("You feel more experienced.", "good"); this.gainLevel(); break;
      case "potion of gain ability": p.abil += b > 0 ? 2 : 1; this.msg("You feel strong!", "good"); break;
      case "potion of speed": p.fast += rnd(80) + 60; this.msg("You are suddenly moving much faster.", "good"); break;
      case "potion of see invisible": p.blind = 0; this.msg("Your vision clears. You feel watched."); ident = false; break;
      case "potion of sickness": if (this.poisonRes()) this.msg("(But in fact it was mildly stale fruit juice.)"); else { this.msg("Yecch! This stuff tastes like poison.", "bad"); this.hurtPlayer(rnd(10), "a potion of sickness", true); } break;
      case "potion of confusion": p.conf += 12 + rn(8); this.msg("Huh, what? Where am I?", "bad"); break;
      case "potion of blindness": p.blind += 40 + rn(40); this.msg("Everything goes dark!", "bad"); break;
      case "potion of sleeping":
        if (this.has("freeaction") || this.has("sleepres")) { this.msg("You yawn."); ident = false; }
        else { p.para += 8 + rn(8); this.msg("You suddenly fall asleep.", "bad"); }
        break;
      case "potion of booze": p.conf += 4 + rn(6); p.nutrition += 10; this.heal(1); this.msg("Ooph! This tastes like liquid fire!"); break;
      case "potion of water": this.msg("This tastes like water."); break;
    }
    if (ident && this.identifyType(id)) this.msg(`(That was ${this.itemName({ ...it, qty: 1 }, true)}.)`, "ident");
  }

  read(it) {
    const p = this.p, L = this.level, id = it.def.id, b = it.buc === "b" ? 1 : it.buc === "c" ? -1 : 0;
    if (p.blind) { this.msg("You can't see to read! The scroll crumbles to dust."); return; }
    this.identifyType(id);
    switch (id) {
      case "scroll of identify": {
        const unknown = this.identifiable();
        if (!unknown.length) { this.msg("You feel self-knowledgeable."); break; }
        const n = b > 0 ? unknown.length : b < 0 ? 1 : rand() < 0.2 ? 2 : 1;
        if (n >= unknown.length) {
          this.msg("This is an identify scroll.", "ident");
          for (const u of unknown) this.identifyItem(u);
        } else {
          // the player picks which cards to identify (see identifyPick)
          this.pendingIdentify = n;
          this.msg(`This is an identify scroll. Choose ${n === 1 ? "an item" : n + " items"} to identify.`, "ident");
        }
        break;
      }
      case "scroll of enchant weapon": {
        const w = this.gear.weapon;
        if (!w) { this.msg("Your hands twitch."); break; }
        w.ench += b < 0 ? -1 : 1; if (b >= 0) w.buc = w.buc === "c" ? "u" : w.buc; w.enchKnown = true;
        this.msg(`Your ${w.def.name} glows ${b < 0 ? "black" : "blue"} for a moment.`, b < 0 ? "bad" : "good");
        this.emit({ t: "glow", color: b < 0 ? 0x202020 : 0x4080ff });
        break;
      }
      case "scroll of enchant armor": {
        const worn = SLOTS_ARMOR.map((s) => this.gear[s]).filter(Boolean);
        if (!worn.length) { this.msg("Your skin glows then fades."); break; }
        const a = pick(worn);
        a.ench += b < 0 ? -1 : 1; if (b >= 0 && a.buc === "c") a.buc = "u"; a.enchKnown = true;
        this.msg(`Your ${a.def.name} glows ${b < 0 ? "black" : "silver"} for a moment.`, b < 0 ? "bad" : "good");
        this.emit({ t: "glow", color: b < 0 ? 0x202020 : 0xe0e8ff });
        break;
      }
      case "scroll of remove curse": {
        const list = b > 0 ? this.inv : this.inv.filter((i) => i.worn);
        if (b < 0) { this.msg("The scroll disintegrates."); break; }
        for (const i of list) if (i.buc === "c") { i.buc = "u"; i.bucKnown = true; }
        this.msg("You feel like someone is helping you.", "good");
        this.emit({ t: "glow", color: 0xffe080 });
        break;
      }
      case "scroll of teleportation":
        if (b < 0 && this.depth < MAX_DEPTH) {
          const to = Math.min(MAX_DEPTH, this.depth + rnd(2));
          this.msg("You fall through a hole in reality!", "bad");
          this.newLevel(to);
        } else this.teleportPlayer();
        break;
      case "scroll of magic mapping":
        L.seen.fill(1); for (let k = 0; k < L.seen.length; k++) if (L.tiles[k] === WALL) L.seen[k] = 1;
        this.msg("A map coalesces in your mind!", "good"); this.emit({ t: "map" });
        break;
      case "scroll of fire": {
        this.msg("The scroll erupts in a tower of flame!", "bad");
        this.emit({ t: "burst", x: p.x, y: p.y, color: 0xff6020 });
        for (const m of L.monsters.filter((m) => m.hp > 0 && cheb(m.x, m.y, p.x, p.y) <= 1)) this.hurtMonster(m, dice(3, 4), "burned");
        this.hurtPlayer(this.has("fireres") ? 1 : rnd(4), "a scroll of fire");
        break;
      }
      case "scroll of create monster": {
        const n = b < 0 ? 4 : 1;
        for (let i = 0; i < n; i++) this.spawnRandomMonster(false, [p.x, p.y]);
        this.msg("You hear something appear next to you!", "bad");
        break;
      }
      case "scroll of scare monster":
        for (const m of L.monsters) if (m.hp > 0 && L.lit[L.idx(m.x, m.y)]) { m.flee = 20 + rn(10); m.asleep = false; }
        this.msg("You hear maniacal laughter in the distance.");
        break;
      case "scroll of light": {
        for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (L.in(p.x + x, p.y + y) && x * x + y * y < 40) L.seen[L.idx(p.x + x, p.y + y)] = 1;
        this.msg("A lit field surrounds you!", "good");
        this.emit({ t: "burst", x: p.x, y: p.y, color: 0xfff0a0 }); this.emit({ t: "map" });
        break;
      }
    }
  }

  // Items with something left to learn: what they are, curse status or enchantment.
  identifiable() {
    return this.inv.filter((i) => i.def.cat !== "goal" && (!this.isKnown(i) || !i.bucKnown || (!i.enchKnown && (i.def.cat === "weapon" || i.def.cat === "armor" || i.def.charged))));
  }
  canIdentify(it) { return this.identifiable().includes(it); }

  identifyItem(u) {
    this.known.add(u.def.id); u.bucKnown = true; u.enchKnown = true;
    this.emit({ t: "identify", uid: u.uid });
    this.msg(`It is ${this.itemName(u, true)}.`, "ident");
  }

  // The player chose a card while an identify scroll is pending (free action).
  identifyPick(uid) {
    if (!this.pendingIdentify) return false;
    const it = this.inv.find((i) => i.uid === uid);
    if (!it || !this.canIdentify(it)) return false;
    this.identifyItem(it);
    this.pendingIdentify--;
    if (!this.identifiable().length) this.pendingIdentify = 0;
    return true;
  }

  // Escape: the scroll picks for you.
  identifyRandom() {
    while (this.pendingIdentify > 0 && this.identifiable().length) this.identifyPick(pick(this.identifiable()).uid);
    this.pendingIdentify = 0;
  }

  eat(it, floor = null) {
    const p = this.p, d = it.def;
    if (d.corpse) { if (p.nutrition > 1800) { this.msg("You're too full to eat it."); if (floor) this.level.items.push(floor); else this.addToInv({ ...it, uid: uidCounter++, qty: 1 }, true); return; } this.eatCorpse(it, floor); return; }
    if (p.nutrition > 1800) { this.msg("You're having a hard time getting all of it down. You stop eating."); this.addToInv({ ...it, uid: uidCounter++, qty: 1 }, true); return; }
    p.nutrition += d.nutrition;
    if (d.id === "fortune cookie") this.msg(`This cookie has a scrap of paper inside. It reads: "${pick(FORTUNES)}"`, "hint");
    else if (d.id === "carrot" && p.blind) { p.blind = 0; this.msg("Your vision improves.", "good"); }
    else this.msg(p.nutrition > 1500 ? `You finish the ${d.name}. You're having a hard time getting it all down.` : `This ${d.name} is delicious!`);
  }

  zap(it, dir) {
    if (!dir) return false;
    const p = this.p;
    if (it.charges <= 0) {
      if (rand() < 0.12) { this.msg("You wrest one last charge from the worn-out wand.", "hint"); }
      else { this.msg("Nothing happens.", ""); return true; }
    } else it.charges--;
    this.identifyType(it.def.id);
    this.ray(p, dir, it.def.ray, "P");
    if (it.charges <= 0 && rand() < 0.15) { this.msg("The wand turns to dust.", ""); this.removeOne(it); }
    return true;
  }

  // A bolt from (x, y) in direction dir. by: "P" or a monster.
  ray(from, [dx, dy], kind, by) {
    const L = this.level, p = this.p, path = [];
    let x = from.x, y = from.y;
    const range = kind === "dig" ? 8 : 9;
    const hits = [];
    for (let i = 0; i < range; i++) {
      x += dx; y += dy;
      if (!L.in(x, y) || x <= 0 || y <= 0 || x >= L.w - 1 || y >= L.h - 1) break;
      if (L.tile(x, y) === WALL) {
        if (kind === "dig") { L.tiles[L.idx(x, y)] = CORRIDOR; L.seen[L.idx(x, y)] = 1; path.push([x, y]); continue; }
        break;
      }
      path.push([x, y]);
      const m = L.monsterAt(x, y);
      if (m && m !== by) hits.push(m);
      if (p.x === x && p.y === y && by !== "P") hits.push("P");
      if (kind === "force" && hits.length) break;
    }
    this.emit({ t: "ray", kind, from: [from.x, from.y], path });
    if (kind === "dig") { this.msg(path.length ? "You dig a tunnel through the rock." : "You dig a little hole."); this.emit({ t: "map" }); return; }
    const name = { force: "force bolt", magic: "magic missile", fire: "bolt of fire", cold: "bolt of cold", lightning: "bolt of lightning", sleep: "sleep ray", slow: "ray", teleport: "ray" }[kind];
    for (const h of hits) {
      if (h === "P") {
        let dmg = { magic: dice(2, 6), fire: dice(6, 6), cold: dice(6, 6), lightning: dice(6, 6) }[kind] || 0;
        if (kind === "fire" && this.has("fireres")) dmg = Math.ceil(dmg / 2);
        if (kind === "cold" && this.has("coldres")) dmg = Math.ceil(dmg / 4);
        if (kind === "lightning" && this.has("shockres")) dmg = Math.ceil(dmg / 4);
        if (by !== "P" && by.def.lv < 10) dmg = Math.ceil(dmg * 0.6);
        this.msg(`The ${name} hits you!`, "bad");
        if (kind === "lightning") { p.blind = Math.max(p.blind, rnd(10)); this.msg("You are blinded by the flash!", "bad"); }
        this.hurtPlayer(dmg, by === "P" ? "your own wand" : `a ${by.def.n}'s ${name}`);
        continue;
      }
      const m = h;
      m.asleep = false; m.aware = true;
      switch (kind) {
        case "force": this.msg(`Boing! The force bolt hits the ${m.def.n}.`); this.hurtMonster(m, dice(2, 12), "killed"); break;
        case "magic": this.msg(`The magic missile hits the ${m.def.n}.`); this.hurtMonster(m, dice(2, 6), "killed"); break;
        case "fire": case "cold": case "lightning":
          this.msg(`The ${name} hits the ${m.def.n}.`); this.hurtMonster(m, dice(6, 6), kind === "fire" ? "burned" : "killed"); break;
        case "sleep": m.sleepT = 15 + rnd(20); this.msg(`The ${m.def.n} falls asleep.`); break;
        case "slow": m.slow = true; this.msg(`The ${m.def.n} seems to be moving slower.`); break;
        case "teleport": {
          const [tx, ty] = L.randomFloor((x2, y2) => !this.occupied(x2, y2));
          m.x = tx; m.y = ty; this.emit({ t: "teleport", who: m.uid });
          this.msg(`The ${m.def.n} vanishes!`);
          break;
        }
      }
    }
    if (!hits.length && by === "P") {
      this.msg(["force", "sleep", "slow", "teleport"].includes(kind) ? "Nothing seems to happen." : `The ${name} fizzles out against the rock.`);
    }
  }

  // ------------------------------------------------------------ throwing ----
  // Throw one of an item in direction dir. Weapons hurt what they hit; flasks shatter.
  throw(uid, dir) {
    if (!dir) return false;
    const first = this.throwOne(uid, dir);
    if (!first || !first.fired) return !!first;
    // a bow can loose more than one arrow at a time
    let extra = (rand() < 0.3 ? 1 : 0) + (this.has("archer") ? (rand() < 0.6 ? 1 : 0) + (rand() < 0.25 ? 1 : 0) : 0);
    while (extra-- > 0 && !this.over && first.target && first.target.hp > 0) {
      const src = this.inv.find((i) => i.uid === uid);
      if (!src) break;
      this.throwOne(uid, first.dir, true);
    }
    return true;
  }

  throwOne(uid, dir, again = false) {
    const p = this.p, L = this.level;
    const src = this.inv.find((i) => i.uid === uid);
    if (!src) return false;
    if (src.worn && src.buc === "c") { src.bucKnown = true; this.msg(`You can't. Your ${this.baseName(src)} is cursed!`, "bad"); return false; }
    if (src.def.cat === "goal") { this.msg("You would never throw away the Ember Crown!"); return false; }
    // split one off a stack
    let it = src;
    if (src.qty > 1) { src.qty--; it = { ...src, uid: uidCounter++, qty: 1, worn: null }; }
    else { this.unwearSilently(src); this.inv = this.inv.filter((o) => o !== src); }
    const fired = !!(src.def.ammo && this.gear.weapon?.def.launcher === src.def.ammo);
    const bow = fired ? this.gear.weapon : null;
    if (!again) this.emit({ t: "cardThrow", uid: src.uid });
    let [dx, dy] = dir;
    if (p.conf > 0 && rand() < 0.4) [dx, dy] = pick(DIR8);
    p.faced = [dx, dy];
    const d = it.def, potion = d.cat === "potion";
    const range = fired ? 12 : d.thrown ? 9 : d.cat === "weapon" ? (d.big ? 4 : 6) : 7;
    const path = [];
    let x = p.x, y = p.y, target = null;
    for (let i = 0; i < range; i++) {
      if (!L.canStep(x, y, dx, dy)) break;
      x += dx; y += dy; path.push([x, y]);
      const m = L.monsterAt(x, y);
      if (m) { target = m; break; }
    }
    const end = path.length ? path[path.length - 1] : [p.x, p.y];
    this.msg(fired ? `You shoot ${this.itemName(it, true)}.` : `You throw ${this.itemName(it, true)}.`);
    let hit = false;
    if (target) {
      const m = target;
      const w = d.cat === "weapon";
      const tmp = 3 + this.ringBonus("accuracy") + p.abil + m.def.ac + p.lvl + (w ? it.ench : 0) + (d.thrown && !d.ammo ? 3 : 0) + (potion ? 4 : 0) + (this.has("thrower") ? 3 : 0) + (fired ? 4 + bow.ench + (this.has("archer") ? 3 : 0) : d.ammo ? -4 : 0) + (m.asleep || m.sleepT ? 2 : 0) - Math.floor(path.length / 3);
      hit = tmp > rnd(20);
      m.aware = true; m.asleep = false;
    }
    this.emit({ t: "throw", uid: it.uid, item: it, from: [p.x, p.y], path, hit, shatter: potion, fired, target: !!target });
    if (potion) { this.shatter(it, end, hit ? target : null); return true; }
    if (target && hit) {
      const m = target;
      let dmg;
      if (d.cat === "weapon") {
        dmg = fired ? dice(...d.dmg) + it.ench + this.ringBonus("damage") + (this.has("archer") ? 2 : 0)
          : d.ammo ? rnd(2)
          : d.thrown ? dice(...d.dmg) + it.ench + this.ringBonus("damage") + p.abil + (this.has("thrower") ? 2 : 0) : Math.ceil(dice(...d.dmg) / 2) + it.ench;
      } else dmg = rnd(2);
      this.msg(`The ${this.baseName(it)} hits the ${m.def.n}.`);
      this.hurtMonster(m, Math.max(1, dmg), "killed");
    } else if (target) {
      this.msg(`The ${this.baseName(it)} misses the ${target.def.n}.`);
      this.emit({ t: "miss", who: target.uid });
    }
    // arrows that hit often break
    if (!(d.ammo && hit && rand() < 0.35)) L.items.push({ x: end[0], y: end[1], item: it, dropped: true });
    return { fired, target, dir: [dx, dy] };
  }

  // A flask breaks at `at`, splashing monster m (if it hit one); vapours reach the hero nearby.
  shatter(it, at, m) {
    const p = this.p, id = it.def.id, b = it.buc === "b" ? 1 : it.buc === "c" ? -1 : 0;
    const [x, y] = at;
    this.emit({ t: "shatter", at, id, look: this.looks[id] });
    let seen = false;
    if (m) {
      const n = m.def.n;
      this.msg(`The flask crashes on the ${n}'s head and breaks into shards.`);
      this.hurtMonster(m, 1, "killed");
      if (m.hp > 0) {
        seen = true;
        switch (id) {
          case "potion of healing": case "potion of extra healing": case "potion of full healing":
            m.hp = m.maxhp; this.msg(`The ${n} looks sound and hale.`); this.emit({ t: "heal", who: m.uid }); break;
          case "potion of gain level": m.maxhp += 8; m.hp += 8; this.msg(`The ${n} looks more experienced!`, "bad"); break;
          case "potion of speed": m.slow = false; m.hasted = true; this.msg(`The ${n} seems to be moving faster.`, "bad"); break;
          case "potion of sickness":
            if (m.def.fx?.poison || m.def.b === "blob" || m.def.b === "fungus") { this.msg(`The ${n} looks unharmed.`); seen = false; }
            else { this.msg(`The ${n} looks rather ill.`); this.hurtMonster(m, Math.max(1, Math.floor(m.hp / 2)) + (b < 0 ? 2 : 0), "killed"); }
            break;
          case "potion of confusion": case "potion of booze": m.conf = 10 + rn(10); this.msg(`The ${n} looks confused.`); break;
          case "potion of blindness": m.blindT = 30 + rn(30); m.aware = false; this.msg(`The ${n} is blinded by the flash!`); break;
          case "potion of sleeping": m.sleepT = 12 + rnd(12); m.aware = false; this.msg(`The ${n} falls asleep.`); break;
          case "potion of water": this.msg(`The ${n} gets wet.`); seen = false; break;
          default: this.msg(`The ${n} looks unharmed.`); seen = false;
        }
      }
    } else {
      this.msg("The flask shatters.");
    }
    // vapours
    if (cheb(x, y, p.x, p.y) <= 1) {
      let felt = true;
      switch (id) {
        case "potion of healing": case "potion of extra healing": case "potion of full healing": this.heal(1); this.msg("You feel a little better.", "good"); break;
        case "potion of confusion": case "potion of booze": p.conf += rnd(5); this.msg("You feel somewhat dizzy.", "bad"); break;
        case "potion of blindness": p.blind += rnd(5); this.msg("It suddenly gets dark.", "bad"); break;
        case "potion of sleeping": if (this.has("freeaction") || this.has("sleepres")) this.msg("You yawn."); else { p.para += rnd(4); this.msg("You feel rather tired.", "bad"); } break;
        case "potion of speed": p.fast += rnd(5); this.msg("Your knees seem more flexible now."); break;
        default: felt = false;
      }
      if (felt) seen = true;
      else this.msg("You smell a peculiar odor...");
    }
    if (seen && this.identifyType(id)) this.msg(`(That was ${this.itemName({ ...it, qty: 1 }, true)}.)`, "ident");
  }

  // ------------------------------------------------------------- corpses ----
  corpseAge(it) { return this.turn - (it.born ?? this.turn); }
  // "fresh", "stale" (may make you ill) or "rotten" (poisons, maybe deadly).
  freshness(it) {
    const fx = CORPSE_FX[it.def.corpse.n] || {};
    if (fx.fresh) return "fresh";
    const a = this.corpseAge(it);
    return a < 50 ? "fresh" : a < 120 ? "stale" : "rotten";
  }
  heavy(it) { return !!it.def.corpse && it.def.corpse.s > 1.05; }
  canCarry(it) {
    if (this.heavy(it)) return false;
    if (this.inv.length < MAX_INV) return true;
    return !it.def.corpse && (STACKS.has(it.def.cat) || it.def.thrown) && this.inv.some((o) => o.def.id === it.def.id && o.buc === it.buc && o.bucKnown === it.bucKnown && o.ench === it.ench);
  }
  floorHere() { return this.level.itemsAt(this.p.x, this.p.y); }

  // Eat what lies at your feet (a corpse, usually).
  eatFloor(uid) {
    const fi = this.floorHere().find((f) => (uid == null || f.item.uid === uid) && f.item.def.cat === "food");
    if (!fi) { this.msg("There is nothing here to eat."); return false; }
    this.level.items = this.level.items.filter((o) => o !== fi);
    this.emit({ t: "floor" });
    this.eat(fi.item, fi);
    return true;
  }

  // Pick something up from the floor.
  pickUp(uid) {
    const fi = this.floorHere().find((f) => uid == null || f.item.uid === uid);
    if (!fi) { this.msg("There is nothing here to pick up."); return false; }
    if (this.heavy(fi.item)) { this.msg(`The ${this.baseName(fi.item)} is too heavy to lift. You could eat it here, though.`); return false; }
    if (!this.canCarry(fi.item)) { this.msg(`Your backpack is full (${MAX_INV} things). Drop something first.`, "bad"); return false; }
    this.level.items = this.level.items.filter((o) => o !== fi);
    this.addToInv(fi.item);
    this.msg(`You pick up ${this.itemName(fi.item, true)}.`);
    if (fi.item.def.cat === "goal") this.win();
    return true;
  }

  eatCorpse(it, floor) {
    const p = this.p, m = it.def.corpse, fx = CORPSE_FX[m.n] || {}, n = m.n;
    const state = fx.tainted ? "tainted" : this.freshness(it);
    if (state === "tainted" || (state === "rotten" && this.corpseAge(it) > 200)) {
      this.msg(`Ulch — that meat was tainted! You feel deathly sick.`, "bad");
      if (!p.sick) p.sick = 12 + rn(8);
      p.sickCause = `a tainted ${n} corpse`;
      return;
    }
    if (state === "rotten" || (state === "stale" && rand() < (this.corpseAge(it) - 50) / 90)) {
      this.msg(`Ulch — that ${n} corpse was rotten!`, "bad");
      if (this.poisonRes() && rand() < 0.5) this.msg("You feel a little queasy, but it passes.");
      else { this.msg("You feel very sick.", "bad"); this.hurtPlayer(rnd(8) + 2, `a rotten ${n} corpse`, true); if (rand() < 0.4) { p.conf += rnd(6); this.msg("You feel rather light headed.", "bad"); } }
      p.nutrition += Math.floor(it.def.nutrition / 4);
      return;
    }
    p.nutrition += it.def.nutrition;
    const race = this.char.race;
    if ((race === "dwarf" && /dwarf/.test(n)) || (race === "gnome" && /gnome/.test(n)) || (race === "orc" && /orc/.test(n))) {
      this.msg("You cannibal! You will regret this!", "bad"); p.abil = Math.max(-3, p.abil - 1);
    } else this.msg(fx.poison ? `This ${n} corpse tastes terrible!` : `This ${n} corpse tastes ${rand() < 0.5 ? "okay" : "like chicken"}.`);
    if (fx.acid) { this.msg("You have a very bad case of stomach acid.", "bad"); this.hurtPlayer(rnd(10), `an acidic ${n} corpse`, true); }
    if (fx.poison) {
      if (this.poisonRes()) this.msg("You seem unaffected by the poison.");
      else { this.msg("Ecch — that must have been poisonous!", "bad"); this.hurtPlayer(rnd(12), `a poisonous ${n} corpse`, true); if (rand() < 0.3) { p.abil = Math.max(-3, p.abil - 1); this.msg("You feel weaker.", "bad"); } }
    }
    const gift = fx.gift;
    if (gift && rand() < gift[1]) {
      const [g] = gift;
      if (g === "level") { this.msg("You feel that was a smart thing to eat.", "good"); this.gainLevel(); }
      else if (g === "strength") { p.abil = Math.min(5, p.abil + 1); this.msg("You feel strong!", "good"); }
      else if (!p.intr.includes(g)) { p.intr.push(g); this.msg(GIFT_TEXT[g][0], "good"); this.emit({ t: "glow", color: 0xffe080 }); }
    }
    if (n === "newt") this.msg("You feel a mild buzz.");
  }

  // --------------------------------------------------------------- traps ----
  trapAt(x, y) { return this.level.traps.find((t) => t.x === x && t.y === y); }

  placeTraps() {
    const L = this.level, d = this.depth;
    const pool = TRAPS.filter((t) => t.min <= d && !(t.id === "trap door" && d >= MAX_DEPTH));
    const n = 2 + Math.floor(d * 0.6) + rn(2);
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 50; tries++) {
        const x = rn(L.w), y = rn(L.h), t = L.tile(x, y);
        if ((t !== FLOOR && t !== CORRIDOR) || cheb(x, y, ...L.start) < 4 || this.trapAt(x, y)) continue;
        if (L.items.some((it) => it.x === x && it.y === y)) continue;
        L.traps.push({ x, y, kind: weighted(pool).id, seen: false });
        break;
      }
    }
  }

  discoverTrap(t, quiet = false) {
    if (t.seen) return;
    t.seen = true;
    this.knownTraps.add(t.kind);
    if (!quiet) this.msg(`You find ${/^[aeiou]/.test(t.kind) ? "an" : "a"} ${t.kind}.`, "hint");
    this.emit({ t: "trap", x: t.x, y: t.y });
  }

  // Look for hidden traps next to you. chance per trap.
  search(chance) {
    const p = this.p;
    for (const t of this.level.traps) if (!t.seen && cheb(t.x, t.y, p.x, p.y) <= 1 && rand() < chance) this.discoverTrap(t);
  }

  // The hero steps onto a trap.
  springTrap(t) {
    const p = this.p, wasSeen = t.seen;
    if (wasSeen && t.kind !== "trap door" && t.kind !== "teleport trap" && rand() < 0.5) { this.msg(`You escape ${/^[aeiou]/.test(t.kind) ? "an" : "a"} ${t.kind}.`); return; }
    this.discoverTrap(t, true);
    this.emit({ t: "trap", x: t.x, y: t.y, sprung: true, kind: t.kind });
    switch (t.kind) {
      case "arrow trap":
        if (rand() < 0.75 - (10 - this.ac()) * 0.03) { this.msg("An arrow shoots out at you! You are hit by an arrow.", "bad"); this.hurtPlayer(rnd(6), "an arrow trap"); }
        else this.msg("An arrow shoots out at you! It misses.");
        break;
      case "dart trap":
        if (rand() < 0.75 - (10 - this.ac()) * 0.03) {
          this.msg("A little dart shoots out at you! You are hit by a little dart.", "bad");
          this.hurtPlayer(rnd(3), "a dart trap");
          if (rand() < 0.3 && !this.over) { if (this.poisonRes()) this.msg("The dart was poisoned! The poison doesn't seem to affect you."); else { this.msg("The dart was poisoned!", "bad"); this.hurtPlayer(rnd(8), "a poisoned dart"); } }
        } else this.msg("A little dart shoots out at you! It misses.");
        break;
      case "squeaky board":
        this.msg("A board beneath you squeaks loudly.", "bad");
        for (const m of this.level.monsters) if (cheb(m.x, m.y, p.x, p.y) < 20) { m.asleep = false; m.aware = true; }
        break;
      case "bear trap":
        this.msg("A bear trap closes on your foot!", "bad");
        this.hurtPlayer(rnd(4), "a bear trap"); p.trapped = 4 + rn(4); p.trapKind = "bear trap";
        break;
      case "pit":
        this.msg("There is a pit here. You fall into the pit!", "bad");
        this.hurtPlayer(rnd(6), "falling into a pit"); p.trapped = 3 + rn(3); p.trapKind = "pit";
        break;
      case "sleeping gas trap":
        if (this.has("sleepres") || this.has("freeaction")) this.msg("You are enveloped in a cloud of gas! You don't feel sleepy.");
        else { this.msg("A cloud of gas puts you to sleep!", "bad"); p.para += 4 + rnd(8); }
        break;
      case "teleport trap": this.teleportPlayer(); break;
      case "trap door":
        this.msg("A trap door opens up under you! You fall through...", "bad");
        this.newLevel(this.depth + 1);
        break;
      case "magic trap": {
        const r = rand();
        if (r < 0.35) { this.msg("You are momentarily blinded by a flash of light! You hear a deafening roar!", "bad"); p.blind += rnd(5); for (let i = 0; i < 2; i++) this.spawnRandomMonster(false, [p.x, p.y]); }
        else if (r < 0.65) { this.msg("You feel oddly refreshed.", "good"); this.heal(rnd(10) + 5); }
        else if (r < 0.85) { this.msg("Your pack shakes violently!"); }
        else { this.msg("A tower of sparks erupts around you!", "bad"); this.hurtPlayer(rnd(8), "a magic trap"); }
        break;
      }
      case "fire trap": {
        let dmg = dice(2, 4) + 2;
        if (this.has("fireres")) { dmg = 1; this.msg("A tower of flame erupts from the floor! It feels mildly warm."); }
        else this.msg("A tower of flame erupts from the floor!", "bad");
        this.hurtPlayer(dmg, "a fire trap");
        const sc = this.inv.filter((i) => i.def.cat === "scroll");
        if (sc.length && rand() < 0.5 && !this.has("fireres")) { const s = pick(sc); this.msg(`Your ${this.baseName({ ...s, qty: 1 })} catches fire and burns!`, "bad"); this.removeOne(s); }
        break;
      }
      case "land mine":
        this.msg("KAABLAMM!!! You triggered a land mine!", "bad");
        this.hurtPlayer(rnd(16) + 4, "a land mine");
        p.trapped = 3; p.trapKind = "pit"; t.kind = "pit"; this.knownTraps.add("pit");
        break;
    }
  }

  // A monster steps onto a trap (monsters mostly know where they are).
  monsterTrap(m, t) {
    const L = this.level, seen = !!L.lit[L.idx(m.x, m.y)], n = m.def.n;
    if (m.def.fx?.fly && (t.kind === "pit" || t.kind === "bear trap" || t.kind === "trap door" || t.kind === "land mine")) return;
    if (seen) this.discoverTrap(t, true);
    const say = (s, k = "") => { if (seen) this.msg(s, k); };
    switch (t.kind) {
      case "arrow trap": case "dart trap": say(`The ${n} is hit by a${t.kind === "arrow trap" ? "n arrow" : " dart"}!`); this.hurtMonster(m, rnd(6), "killed"); break;
      case "bear trap": say(`The ${n} is caught in a bear trap!`); m.trappedT = 4 + rn(4); break;
      case "pit": say(`The ${n} falls into a pit!`); this.hurtMonster(m, rnd(6), "killed"); m.trappedT = 3 + rn(3); break;
      case "sleeping gas trap": say(`The ${n} falls asleep in a cloud of gas.`); m.sleepT = 6 + rnd(10); break;
      case "teleport trap": { const [x, y] = L.randomFloor((x2, y2) => !this.occupied(x2, y2)); this.emit({ t: "teleport", who: m.uid }); m.x = x; m.y = y; say(`The ${n} vanishes!`); break; }
      case "trap door": say(`The ${n} falls through a trap door!`); this.emit({ t: "die", who: m.uid, n: m.def.n }); L.monsters = L.monsters.filter((o) => o !== m); break;
      case "fire trap": say(`A tower of flame engulfs the ${n}!`); this.hurtMonster(m, dice(2, 4) + 2, "burned"); break;
      case "land mine": say(`KAABLAMM!!! The ${n} triggers a land mine!`, "bad"); this.hurtMonster(m, rnd(16) + 4, "killed"); t.kind = "pit"; break;
      case "squeaky board": say(`A board beneath the ${n} squeaks loudly.`); break;
    }
  }

  teleportPlayer() {
    const [x, y] = this.level.randomFloor((x2, y2) => !this.occupied(x2, y2));
    this.p.x = x; this.p.y = y; this.p.held = null;
    this.emit({ t: "teleport", who: "P" });
    this.msg("You feel a wrenching sensation.");
    this.arrive();
  }

  // ------------------------------------------------------------ combat ----
  attack(m) {
    const p = this.p, w = this.gear.weapon;
    if (m.flee && m.asleep) m.asleep = false;
    const tmp = 3 + this.ringBonus("accuracy") + p.abil + m.def.ac + p.lvl + (w ? w.ench : 0) + (m.asleep || m.sleepT ? 2 : 0);
    this.emit({ t: "attack", who: "P", to: [m.x, m.y] });
    m.asleep = false; m.aware = true;
    if (tmp > rnd(20)) {
      let dmg = w ? dice(...w.def.dmg) + w.ench : rnd(2);
      dmg += this.ringBonus("damage") + p.abil + (this.has("power") ? 3 : 0) + Math.floor(p.lvl / 4);
      dmg = Math.max(1, dmg);
      if (this.nutritionState() === "Weak") dmg = Math.max(1, dmg - 1);
      this.msg(`You hit the ${m.def.n}.`);
      this.hurtMonster(m, dmg, "killed");
    } else {
      this.msg(`You miss the ${m.def.n}.`);
      this.emit({ t: "miss", who: m.uid, n: m.def.n });
    }
    this.passive(m);
  }

  passive(m) {
    const p = this.p, pas = m.def.fx?.passive;
    if (!pas) return;
    if (pas === "paralyze") {
      if (m.def.b === "eye" && m.hp > 0 && !p.blind) {
        if (this.has("freeaction")) this.msg("You momentarily stiffen in the floating eye's gaze.");
        else { p.para += 4 + rnd(6); this.msg("You are frozen by the floating eye's gaze!", "bad"); }
      } else if (m.def.b === "cube" && rand() < 0.5) {
        if (this.has("freeaction")) this.msg("You momentarily stiffen.");
        else { p.para += 2 + rnd(4); this.msg("You are frozen by the gelatinous cube!", "bad"); }
      }
    } else if (pas === "acid" && rand() < 0.5) { this.msg("You are splashed by the acid blob's acid!", "bad"); this.hurtPlayer(rnd(4), "an acid blob"); }
    else if (pas === "sting") { this.msg("You are stung by the yellow mold!", "bad"); this.hurtPlayer(rnd(4), "a yellow mold"); }
  }

  hurtMonster(m, dmg, verb) {
    if (m.hp <= 0) return;
    m.hp -= dmg;
    this.emit({ t: "hurt", who: m.uid, amount: dmg, n: m.def.n });
    if (m.hp <= 0) this.killMonster(m, verb);
    else if (m.hp < m.maxhp / 4 && rand() < 0.3 && !m.def.fx?.unique) m.flee = 5 + rn(10);
  }

  killMonster(m, verb = "killed") {
    const p = this.p, L = this.level;
    m.hp = 0;
    p.kills++;
    this.msg(`You ${verb === "burned" ? "burn" : "kill"} the ${m.def.n}!`, "kill");
    this.emit({ t: "die", who: m.uid, n: m.def.n });
    const lv = m.def.lv;
    this.gainXp(1 + lv * lv + 4 * lv + (m.def.sp > 12 ? 5 : 0));
    const cfx = CORPSE_FX[m.def.n] || {};
    if (!cfx.none && (m.def.s >= 1 || rand() < 0.6)) {
      const c = this.makeItem(corpseDef(m.def), { buc: "u" }); c.born = this.turn;
      L.items.push({ x: m.x, y: m.y, item: c, dropped: true });
    }
    if (m.carries) { L.items.push({ x: m.x, y: m.y, item: m.carries }); this.msg("Something glitters where it fell...", "gold"); }
    this.deathDrops(m);
    if (p.held === m.uid) p.held = null;
    L.monsters = L.monsters.filter((o) => o !== m);
  }

  // Monsters drop what they carried: weapons, armor, gold... (see DEATH_DROPS).
  deathDrops(m) {
    const L = this.level, d = m.def, table = DEATH_DROPS[d.n];
    const dropped = [];
    const make = (id) => {
      if (id === "*any") return this.randomItem();
      if (id.startsWith("*")) { const cat = id.slice(1); return this.makeItem(weighted(ITEMS.filter((i) => i.cat === cat))); }
      return this.makeItem(ITEM[id]);
    };
    if (table) {
      for (const [id, chance] of table.items) if (rand() < chance) dropped.push(make(id));
      if (table.gold && rand() < (table.goldP ?? 1)) {
        const amount = dice(...table.gold);
        const g = L.gold.find((o) => o.x === m.x && o.y === m.y);
        if (g) g.amount += amount; else L.gold.push({ x: m.x, y: m.y, amount });
        if (L.lit[L.idx(m.x, m.y)]) this.msg(`The ${d.n} drops ${amount} gold pieces.`, "gold");
      }
    } else if (d.b === "humanoid" && rand() < 0.1 + d.lv * 0.01) dropped.push(this.randomItem());
    for (const it of dropped) L.items.push({ x: m.x, y: m.y, item: it, dropped: true });
    if (dropped.length && L.lit[L.idx(m.x, m.y)]) this.msg(`The ${d.n} drops ${dropped.map((it) => this.itemName(it, true)).join(" and ")}.`, "gold");
  }

  gainXp(n) {
    const p = this.p;
    p.xp += n;
    while (p.lvl < 30 && p.xp >= XP_LEVELS[p.lvl]) this.gainLevel(true);
  }

  gainLevel(fromXp = false) {
    const p = this.p;
    if (!fromXp) p.xp = Math.max(p.xp, XP_LEVELS[p.lvl]);
    p.lvl++;
    const up = rnd(8) + 1;
    p.maxhp += up; p.hp += up;
    this.msg(`Welcome to experience level ${p.lvl}!`, "good");
    this.emit({ t: "levelup" });
  }

  loseLevel() {
    const p = this.p;
    if (p.lvl <= 1) { this.hurtPlayer(rnd(6), "life drainage"); return; }
    p.lvl--; const down = rnd(8);
    p.maxhp = Math.max(4, p.maxhp - down); p.hp = Math.min(p.hp, p.maxhp);
    p.xp = XP_LEVELS[p.lvl - 1];
    this.msg("Goodbye level " + (p.lvl + 1) + ".", "bad");
  }

  hurtPlayer(dmg, cause, survive = false) {
    const p = this.p;
    if (dmg <= 0 || this.over) return;
    p.hp -= dmg;
    this.emit({ t: "hurt", who: "P", amount: dmg });
    if (survive && p.hp < 1) p.hp = 1;
    if (p.hp <= 0) this.die(cause);
  }

  monsterHits(m) {
    const p = this.p;
    const d = m.def, fx = d.fx || {};
    this.emit({ t: "attack", who: m.uid, to: [p.x, p.y], n: m.def.n });
    let ac = this.ac();
    const acv = ac >= 0 ? ac : -rnd(-ac);
    let tmp = acv + 10 + d.lv;
    if (this.has("displace")) tmp -= 3;
    if (p.para > 0) tmp += 4;
    if (tmp <= rnd(20)) { this.msg(`The ${d.n} misses.`); this.emit({ t: "miss", who: "P" }); return; }
    let dmg = d.at[0] ? dice(...d.at) : 0;
    if (ac < 0 && dmg) dmg = Math.max(1, dmg - rnd(-ac));
    if (fx.sticky) { p.held = m.uid; this.msg(`The ${d.n} touches you! You are stuck.`, "bad"); return; }
    if (fx.steal && p.gold > 0) {
      const amt = Math.min(p.gold, rnd(p.gold));
      p.gold -= amt;
      this.msg(`The ${d.n} hits you! Your purse feels lighter. The ${d.n} vanishes!`, "bad");
      const [tx, ty] = this.level.randomFloor((x, y) => !this.occupied(x, y) && !this.level.lit[this.level.idx(x, y)]);
      m.x = tx; m.y = ty; m.flee = 30; this.emit({ t: "teleport", who: m.uid });
      return;
    }
    this.msg(`The ${d.n} ${fx.weapon ? "swings at" : d.b === "humanoid" ? "hits" : "bites"} you!`, "bad");
    if (fx.poison && rand() < 0.25) {
      if (this.poisonRes()) this.msg("The poison doesn't seem to affect you.");
      else { this.msg("You feel very sick!", "bad"); dmg += rnd(6); }
    }
    if (fx.sleep && rand() < 0.33 && !this.has("freeaction")) { p.para += rnd(5); this.msg("You suddenly fall asleep!", "bad"); }
    if (fx.drain && rand() < 0.3) this.loseLevel();
    this.hurtPlayer(dmg, `a ${d.n}`);
  }

  die(cause) {
    const p = this.p, a = this.gear.amulet;
    if (a?.def.effect === "lifesave") {
      this.msg("But wait... Your medallion begins to glow! You feel much better! The medallion crumbles to dust!", "good");
      this.identifyType(a.def.id);
      this.removeOne(a);
      p.hp = p.maxhp; p.nutrition = Math.max(p.nutrition, 900); p.strangle = 0; p.sick = 0;
      this.emit({ t: "glow", color: 0xffe060 });
      return;
    }
    p.hp = 0;
    this.over = true;
    this.deathReason = `killed by ${cause}`;
    if (cause.startsWith("starv") || cause.startsWith("strang") || cause.startsWith("died")) this.deathReason = cause;
    this.msg(`You die... (${this.deathReason})`, "bad");
    this.emit({ t: "dead" });
  }

  win() {
    this.won = true; this.over = true;
    this.msg("You hold the Ember Crown aloft. The caves fall silent. You win!", "good");
    this.emit({ t: "won" });
  }

  score() {
    return Math.max(0, Math.floor(this.p.xp + this.p.gold + 1000 * (this.maxDepth - 1) + 100 * this.p.kills + (this.won ? 50000 : 0)));
  }

  nutritionState() {
    const n = this.p.nutrition;
    return n < HUNGER.fainting ? "Fainting" : n < HUNGER.weak ? "Weak" : n < HUNGER.hungry ? "Hungry" : n > 1500 ? "Satiated" : "";
  }

  // ---------------------------------------------------------- monsters ----
  monsterTurn(m, distMap) {
    const p = this.p, L = this.level, d = m.def, fx = d.fx || {};
    if (m.hp <= 0) return;
    if (fx.regen && m.hp < m.maxhp) m.hp++;
    if (m.sleepT > 0) { m.sleepT--; return; }
    if (m.trappedT > 0) { m.trappedT--; if (cheb(m.x, m.y, this.p.x, this.p.y) === 1 && m.def.at[0]) this.monsterHits(m); return; }
    if (m.conf > 0) { m.conf--; if (rand() < 0.6) { this.stepMonster(m, () => rand()); return; } }
    if (m.blindT > 0) { m.blindT--; m.aware = false; }
    const dist = cheb(m.x, m.y, p.x, p.y);
    const sees = !!L.lit[L.idx(m.x, m.y)] && !(m.blindT > 0);
    if (m.asleep) {
      if (sees && dist <= 6 && rand() < 0.25) m.asleep = false; else return;
    }
    if (sees) m.aware = true;
    if (d.sp === 0) return;

    if (m.flee > 0) {
      m.flee--;
      this.stepMonster(m, (nx, ny) => -distMap[L.idx(nx, ny)]);
      return;
    }
    const adjacent = dist === 1 && (!(m.blindT > 0) || rand() < 0.5) && L.canStep(m.x, m.y, Math.sign(p.x - m.x), Math.sign(p.y - m.y));
    if (adjacent && (d.at[0] || fx.sticky)) {
      if (fx.erratic && rand() < 0.3) { this.stepMonster(m, () => rand()); return; }
      m.faced = [p.x - m.x, p.y - m.y];
      this.monsterHits(m);
      return;
    }
    // breath weapons and spells along a line
    const ldx = p.x - m.x, ldy = p.y - m.y;
    const lined = (ldx === 0 || ldy === 0 || Math.abs(ldx) === Math.abs(ldy)) && dist <= 7 && dist > 1;
    if (sees && lined && (fx.breath || fx.caster) && rand() < 0.35) {
      const dir = [Math.sign(ldx), Math.sign(ldy)];
      m.faced = dir;
      const kind = fx.breath || "magic";
      this.msg(fx.breath ? `The ${d.n} breathes ${kind === "lightning" ? "lightning" : kind}!` : `The ${d.n} casts a spell!`, "bad");
      this.ray(m, dir, kind, m);
      return;
    }
    if (fx.erratic && rand() < 0.4) { this.stepMonster(m, () => rand()); return; }
    if (m.aware && distMap[L.idx(m.x, m.y)] >= 0 && distMap[L.idx(m.x, m.y)] < 25) {
      this.stepMonster(m, (nx, ny) => { const v = distMap[L.idx(nx, ny)]; return v < 0 ? -999 : -v + rand() * 0.1; });
    } else if (rand() < 0.5) {
      this.stepMonster(m, () => rand());
    }
  }

  stepMonster(m, score) {
    const L = this.level;
    let best = null, bestS = -Infinity;
    const cur = score(m.x, m.y);
    for (const [dx, dy] of DIR8) {
      const nx = m.x + dx, ny = m.y + dy;
      if (!L.canStep(m.x, m.y, dx, dy) || this.occupied(nx, ny)) continue;
      if (this.trapAt(nx, ny) && rand() < 0.8) continue; // monsters mostly know their traps
      const s = score(nx, ny);
      if (s > bestS) { bestS = s; best = [dx, dy]; }
    }
    if (!best || bestS < cur) return;
    const [dx, dy] = best;
    this.emit({ t: "move", who: m.uid, from: [m.x, m.y], to: [m.x + dx, m.y + dy] });
    m.faced = [dx, dy];
    m.x += dx; m.y += dy;
    const t = this.trapAt(m.x, m.y);
    if (t) this.monsterTrap(m, t);
  }

  // ------------------------------------------------------------- turns ----
  endTurn() {
    if (this.over) return;
    const p = this.p, L = this.level;
    this.turn++;
    const distMap = L.distances(p.x, p.y);
    const ps = this.speed();
    for (const m of L.monsters.slice()) {
      if (m.hp <= 0) continue;
      const sp = (m.slow ? m.def.sp / 2 : m.def.sp) * (m.hasted ? 1.5 : 1);
      m.energy += (sp * 12) / ps;
      let guard = 0;
      while (m.energy >= 12 && guard++ < 4 && !this.over) {
        m.energy -= 12;
        this.monsterTurn(m, distMap);
      }
      if (this.over) return;
    }
    // hunger
    let burn = 1;
    if (this.has("slowdigest")) burn = this.turn % 20 === 0 ? 1 : 0;
    if (this.has("regen")) burn += this.turn % 2;
    if (this.has("hunger")) burn += 1;
    const before = this.nutritionState();
    p.nutrition -= burn;
    const after = this.nutritionState();
    const hungerMsg = { Hungry: "You are beginning to feel hungry.", Weak: "You feel weak from hunger.", Fainting: "You faint from lack of food." }[after];
    if (after !== before && hungerMsg) this.msg(hungerMsg, "bad");
    if (p.nutrition < HUNGER.fainting && rand() < 0.1 && !p.para) { p.para += rnd(4); }
    if (p.nutrition < HUNGER.starved) return this.die("starved to death");
    // healing
    if (this.has("regen") && p.hp < p.maxhp) p.hp++;
    else if (p.hp < p.maxhp && this.turn % Math.max(3, 20 - p.lvl * 2) === 0) p.hp++;
    // statuses
    if (p.conf > 0 && --p.conf === 0) this.msg("You feel less confused now.");
    if (p.blind > 0 && --p.blind === 0) this.msg("You can see again.");
    if (p.fast > 0 && --p.fast === 0) this.msg("You feel yourself slow down.");
    if (p.para > 0 && --p.para === 0) this.msg("You can move again.");
    if (p.strangle > 0) {
      p.strangle--;
      if (p.strangle) this.msg(`You find it hard to breathe. (${p.strangle})`, "bad");
      if (p.strangle === 0 && this.gear.amulet?.def.effect === "strangle") { this.die("strangled by an amulet"); return; }
    }
    if (this.has("teleportitis") && rand() < 0.02) {
      const r = [this.gear.ringL, this.gear.ringR].find((i) => i?.def.effect === "teleportitis");
      this.teleportPlayer(); if (r) this.identifyType(r.def.id);
    }
    if (p.sick > 0) {
      p.sick--;
      if (p.sick === 0) { this.die(`died of food poisoning from ${p.sickCause}`); return; }
      if (p.sick % 4 === 0) this.msg(`You feel deathly sick. (${p.sick})`, "bad");
    }
    if (this.has("searching")) this.search(0.25);
    else this.search(0.04);
    // corpses on the floor rot away
    if (this.turn % 10 === 0) L.items = L.items.filter((fi) => !fi.item.def.corpse || CORPSE_FX[fi.item.def.corpse.n]?.fresh || this.corpseAge(fi.item) < 260);
    // new monsters now and then
    if (rand() < 1 / 60) this.spawnRandomMonster();
    this.updateFOV();
  }

  // Let paralysed time pass (called by the loop while the hero can't act).
  passTurn() { if (!this.over && this.p.para > 0) this.endTurn(); }

  updateFOV() {
    const L = this.level, p = this.p;
    computeFOV(L, p.x, p.y, p.blind ? 1 : this.has("keen") ? 9 : 7, L.lit);
    if (!p.blind) {
      // lit rooms can be seen from afar, as far as the line of sight goes
      const far = new Uint8Array(L.lit.length);
      computeFOV(L, p.x, p.y, 40, far);
      for (let k = 0; k < far.length; k++) {
        if (!far[k] || L.lit[k]) continue;
        const r = L.roomOf[k] >= 0 ? L.roomOf[k] : L.wallOf[k];
        if (r >= 0 && L.rooms[r].lit) L.lit[k] = 1;
      }
    }
    for (let k = 0; k < L.lit.length; k++) if (L.lit[k]) L.seen[k] = 1;
  }
}
