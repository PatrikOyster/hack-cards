// Game rules: the hero, monsters, items, turns. No rendering here: the view
// reads the state and plays the one-shot effects queued in `game.fx`.
import {
  ALIGNS, ROLE_ALIGN, RACE_ALIGN, GODS, EPITAPHS, ORACLES, RACES, ROLES, DEATH_DROPS, TRAPS, CORPSE_FX, GIFT_TEXT, LEVEL_INTR, LEVEL_TEXT, MONSTERS, BOSS, ITEMS, ITEM, CATEGORY_PROB, UNIDENTIFIED, STACKS, FORTUNES, HUNGER, XP_LEVELS,
  makeAppearances, rand, rn, rnd, dice, pick, weighted, shuffle, ATTRS, ARTIFACTS, SPELL_TEXT, SKILL_MAX,
} from "./data.js";
import { installSkills } from "./skills.js";
import { installSpells } from "./spells.js";
import { installCommands } from "./commands.js";
import { installSave } from "./save.js";
import { installRealm } from "./realm.js";
import { installKick, msize } from "./kick.js";
import { installWish } from "./wish.js";
import { installStatues } from "./statue.js";
import { installMuse } from "./muse.js";
import { installEngulf } from "./engulf.js";
import { installPoly } from "./poly.js";
import { installMigrate } from "./migrate.js";
import { installPolyObj } from "./polyobj.js";
import { installForm } from "./form.js";
import { installSecrets } from "./secrets.js";
import { Level, computeFOV, DIR8, FLOOR, STAIRS, UPSTAIRS, WALL, CORRIDOR, DOOR, TREE, BARS, WATER, FLYING, D_NONE, D_OPEN, D_CLOSED, D_LOCKED, D_BROKEN } from "./dungeon.js";

const SLOTS_ARMOR = ["body", "head", "shield", "cloak", "boots", "gloves"];
// "potion of sickness" -> "potions of sickness", "dagger" -> "daggers"
const plural = (s) => { const m = s.match(/^(.*?)( of .*| "[^"]*")$/); const pl = (w) => /holy water$/.test(w) ? "flasks of " + w : w.endsWith("water") ? w : w.endsWith("s") ? w : w + "s"; return m ? pl(m[1]) + m[2] : pl(s); };
export const MAX_INV = 52; // NetHack's 52 inventory letters
// One food "item" per kind of monster, made on first use.
const corpseDefs = new Map();
export function corpseDef(m) {
  if (!corpseDefs.has(m.n)) corpseDefs.set(m.n, { id: m.n + " corpse", cat: "food", name: m.n + " corpse", nutrition: Math.round(20 + 380 * m.s * m.s + m.lv * 20), corpse: m, shape: "corpse", wt: Math.max(5, Math.min(4500, Math.round(1450 * m.s * m.s * m.s))) });
  return corpseDefs.get(m.n);
}
// A statue of a monster: half again as heavy as its corpse.
const statueDefs = new Map();
export function statueDef(m) {
  if (!statueDefs.has(m.n)) statueDefs.set(m.n, { id: "statue of " + m.n, cat: "tool", name: `statue of ${/^[aeiou]/i.test(m.n) ? "an" : "a"} ${m.n}`, statue: m, shape: "statue", prob: 0, cost: 0, wt: Math.round(1.5 * Math.max(5, Math.min(4500, Math.round(1450 * m.s * m.s * m.s)))) });
  return statueDefs.get(m.n);
}
corpseDef.statue = statueDef; // the save file finds it there
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const DESCRIPTIONS = {
  "rock": "A lump of stone. Heavy, and good for little.",
  "sack": "A cloth bag. Put up to 10 kinds of things in it; they are safe from fire there.",
  "oilskin sack": "A waterproof bag for up to 10 kinds of things.",
  "bag of holding": "A magic bag that holds 30 kinds of things. Never put a bag of holding or a bag of tricks into it! Cursed, things in it may vanish.",
  "bag of tricks": "A bag with something alive in it. Use it and monsters come out.",
  "skeleton key": "Unlocks (and locks) doors and boxes next to you.",
  "lock pick": "Picks the locks of doors and boxes next to you (Rogues are best at it).",
  "credit card": "Can slip open simple locks on doors and boxes, given time.",
  "oil lamp": "Light it to see farther in the dark. Burns oil.",
  "magic lamp": "A lamp that never runs out. Rub it (light it) and a djinni may come out!",
  "brass lantern": "Light it to see farther in the dark.",
  "mirror": "Look at yourself, or show a monster its reflection.",
  "lenses": "Wear them over your eyes: you notice hidden traps around you.",
  "blindfold": "Wear it to blind yourself (with telepathy, you then see every mind on the level).",
  "towel": "Can be worn over your eyes like a blindfold.",
  "stethoscope": "Listen to a monster next to you to learn its level and health. Free once a turn.",
  "magic marker": "Write a scroll you know onto blank paper. Uses ink.",
  "tin whistle": "Makes a high whistling sound that wakes monsters.",
  "magic whistle": "Makes a strange whistling sound that brings your pets to your side.",
  "pick-axe": "Dig through walls and rock, or down through the floor.",
  "saddle": "Put it on a tame pony or horse next to you, then ride it (# then R): you move at its speed.",
  "unicorn horn": "Cures confusion, stunning, blindness, hallucination and sickness (cursed, it causes them).",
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
  "potion of polymorph": "Turns you into some other creature, for a while.",
  "ring of polymorph": "Now and then it turns you into some other creature.",
  "ring of polymorph control": "When you would change shape, you choose the shape.",
  "amulet of unchanging": "Keeps you in the shape you are in.",
  "potion of gain level": "You become one level more experienced.",
  "potion of gain ability": "Raises one of your attributes for good (all of them if blessed).",
  "potion of restore ability": "Restores attributes you have lost to poison and the like.",
  "ring of gain strength": "Adds its enchantment to your Strength.",
  "ring of adornment": "Adds its enchantment to your Charisma, so shops are cheaper.",
  "potion of speed": "You move fast for a while.",
  "potion of see invisible": "Clears your sight and cures blindness.",
  "potion of sickness": "Poisonous. Don't drink it.",
  "potion of confusion": "Makes you stumble about.",
  "potion of blindness": "Blinds you for a long while.",
  "potion of sleeping": "Puts you to sleep. Dangerous near monsters.",
  "potion of booze": "Cheers you up and makes you a bit confused.",
  "potion of water": "Just water. Blessed, it is holy water.",
  "potion of acid": "Burns going down, but cures turning to stone.",
  "potion of enlightenment": "Shows you what you are made of.",
  "potion of fruit juice": "A little nourishment.",
  "potion of hallucination": "Makes the world look very strange for a long while.",
  "potion of invisibility": "Makes you invisible for a while (for good if blessed).",
  "potion of levitation": "You float in the air for a while: no stairs, no picking things up.",
  "levitation boots": "You float in the air while you wear them. Usually cursed, and then you can't take them off.",
  "potion of monster detection": "Shows you where the monsters are.",
  "potion of object detection": "Shows you where the items on this level are.",
  "potion of oil": "Smooth.",
  "potion of paralysis": "Freezes you in place. Dangerous near monsters.",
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
  "ember crown": "The relic you came for. Carry it up, out of the dungeon and through the planes, and lay it on your own god's altar on the Astral Plane.",
  "wax candle": "A candle. Seven of them belong in the Candelabrum: use one to set it in.",
  "silver bell": "The bell your quest's enemy kept. Ring it where the ground trembles, at the bottom of the Underworld.",
  "candelabrum": "Vlad's seven-armed candlestick. Fill it with seven candles and light it where the ground trembles.",
  "book of the dead": "The Hollow King's book. Read it where the ground trembles, with the Bell rung and the Candelabrum burning, to open the way to the Sanctum.",
};
// NetHack's alignment signs, and the record each role starts with (u.ualign.record).
const ALIGN_SIGN = { lawful: 1, neutral: 0, chaotic: -1 };
const ALIGN_START = { valkyrie: 0, wizard: 0, priest: 0 };
const UNKNOWN_HINT = {
  tool: "Some kind of tool. Use it to find out more.",
  potion: "An unknown potion. Drink it to find out what it does.",
  scroll: "An unknown scroll. Read it to find out what it does.",
  ring: "An unknown ring. Put it on, if you dare.",
  amulet: "An unknown amulet. Put it on, if you dare.",
  wand: "An unknown wand. Zap it to find out what it does.",
  spellbook: "An unknown spellbook. Study it to learn its spell; a book too hard for you bites back.",
};

let uidCounter = 1;

const ADJ = { str: ["strong", "weak"], dex: ["agile", "clumsy"], con: ["tough", "fragile"], int: ["smart", "stupid"], wis: ["wise", "foolish"], cha: ["charismatic", "repulsive"] };

export class Game {
  constructor() { this.reset(); }

  // A random character: { race, gender, role } (ids).
  static randomChar() { return { race: pick(RACES).id, gender: rand() < 0.5 ? "m" : "f", role: pick(ROLES).id }; }

  // NetHack: the alignments both role and race allow (the role's own, should they never meet).
  static alignsFor(c) {
    const role = ROLE_ALIGN[c.role] || ALIGNS, ok = role.filter((a) => (RACE_ALIGN[c.race] || ALIGNS).includes(a));
    return ok.length ? ok : role;
  }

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
    this.pendingIdentify = 0; this.pickMode = "identify"; this.pendingWish = false; this.pendingPoly = null; this.pendingAsk = null; this.migrants = []; this.genocided = new Set(); this.artifactsMade = new Set();
    this.won = false;
    this.conduct = {};
    this.deathReason = "";
    this.maxDepth = 1;
    this.inv = [];
    this.gear = { weapon: null, body: null, head: null, shield: null, cloak: null, boots: null, gloves: null, ringL: null, ringR: null, amulet: null };
    this.p = {
      uid: "P", x: 0, y: 0, hp: role.hp + race.hp, maxhp: role.hp + race.hp, lvl: 1, xp: 0, gold: role.gold || 0, nutrition: 900, attr: Game.rollAttrs(role, race),
      intr: [...race.intr, ...role.intr], natAC: race.nat || 0,
      conf: 0, blind: 0, para: 0, fast: 0, strangle: 0, sick: 0, trapped: 0, held: null, faced: [0, 1], kills: 0,
    };
    this.p.attrMax = { ...this.p.attr };
    this.p.attrCap = Object.fromEntries(ATTRS.map(([k], i) => [k, race.max?.[i] ?? 18]));
    this.initEnergy();
    this.depth = 1;
    this.levels = {}; this.level = null;
    // NetHack's dungeon: the Gnomish Mines branch off level 2-4 and run eight levels down, with
    // Minetown three or four levels in; the Oracle lives on level 5-9; the Big Room (2 games in 5) on 10-12.
    // The rest of the way down, and back up, is laid out in realm.js.
    this.dungeon = this.layoutDungeon();
    this.branch = "D";
    this.newLevel(1);
    this.p.lvIntr = {};
    this.levelIntrinsics(1, false);
    // NetHack: alignment allowed by both role and race; priests take a random pantheon
    const okAlign = Game.alignsFor(this.char);
    if (!okAlign.includes(this.char.align)) this.char.align = pick(okAlign);
    this.p.pantheon = this.char.role === "priest" ? pick(Object.keys(GODS)) : this.char.role;
    this.readSky();
    this.p.luck = this.baseLuck(); this.p.alignRec = ALIGN_START[role.id] ?? 10; this.p.crowned = 0;
    this.p.anger = 0; this.p.prayTimeout = 300; this.p.gifts = 0; this.p.face = null;
    this.openBag = null; this.pendingWrite = null;
    // everyone starts with a pet: a kitten or a little dog (Samurai: a dog, Wizard: a kitten)
    const petName = role.id === "samurai" ? "little dog" : role.id === "wizard" ? "kitten" : pick(["kitten", "little dog"]);
    const spot = DIR8.map(([dx, dy]) => [this.p.x + dx, this.p.y + dy]).find(([x, y]) => this.level.open(x, y) && !this.level.closedDoor(x, y) && !this.occupied(x, y));
    if (spot) this.tame(this.spawnMonster(MONSTERS.find((m) => m.n === petName), ...spot), false);
    // starting kit: known, uncursed (unless the role says otherwise)
    const good = (cat, extra = () => true) => weighted(ITEMS.filter((i) => i.cat === cat && !i.bad && extra(i)));
    for (const [id, o] of role.kit) {
      const def = id === "*potion" ? good("potion", (i) => i.id !== "potion of water" && i.id !== "potion of booze") : id === "*scroll" ? good("scroll")
        : id === "*ring" ? good("ring", (i) => i.effect !== "teleportitis") : id === "*attackwand" ? good("wand", (i) => ["force", "magic", "fire", "cold", "sleep", "lightning"].includes(i.ray))
        : id === "*book" ? good("spellbook", (i) => i.spell && i.level <= 3 && (SKILL_MAX[role.id] || {})[i.school] > 0 && !this.inv.some((o) => o.def === i))
        : ITEM[id];
      const it = this.makeItem(def, { buc: o.buc || "u", ench: o.ench || (def.cat === "ring" && def.charged ? 1 : 0) });
      it.qty = o.qty || 1; it.bucKnown = true; it.enchKnown = true;
      this.known.add(def.id);
      const held = this.addToInv(it, true);
      if (o.equip) this.equip(held, true);
    }
    this.initSpells();
    this.initSkills();
    this.p.burdenWas = this.burden();
    this.fx = this.fx.filter((e) => e.t !== "equip" && e.t !== "pickup" && e.t !== "identify");
    this.msg(`Welcome, ${this.title()}! You enter the dungeon in search of the Ember Crown.`, "good");
    this.skyOmens();
    this.updateFOV();
  }

  msg(text, kind = "") { this.log.push({ text, kind, turn: this.turn, t: performance.now() }); if (this.log.length > 60) this.log.shift(); }
  emit(e) { this.fx.push(e); }
  newUid() { return uidCounter++; }

  // ------------------------------------------------------------ levels ----
  // ---- branches: "D" is the main dungeon, "M" the Gnomish Mines; the others are in realm.js,
  // with what kind of level each one is, where its stairs lead and what it is called ----
  levelKey(branch = this.branch, depth = this.depth) { return branch + depth; }

  // Levels you leave are kept, so you can climb back to them. how: "down" (stairs down:
  // arrive on the stairs up), "up" (arrive on the stairs down), "branch" (arrive on the
  // side stairs), "portal" (on the level's magic portal), "fall" (anywhere).
  newLevel(depth, how = "down", branch = this.branch) {
    const followers = this.level && how !== "fall" ? this.level.monsters.filter((m) => m.tame && m.hp > 0 && cheb(m.x, m.y, this.p.x, this.p.y) <= 1 && !m.trappedT) : [];
    if (this.level) this.level.monsters = this.level.monsters.filter((m) => !followers.includes(m));
    this.bringPets = followers;
    if (this.level) this.levels[this.levelKey()] = this.level;
    const from = this.depth, fromBranch = this.branch;
    this.depth = depth; this.branch = branch;
    this.maxDepth = Math.max(this.maxDepth, depth);
    this.p.held = null; this.p.trapped = 0; this.p.engulfed = null; this.p.swallowT = 0;
    // put the hero down; whoever stands there steps aside
    const settle = (L) => {
      const at = this.arrivalSpot(L, how);
      [this.p.x, this.p.y] = at;
      const m = L.monsterAt(...at);
      if (m) { const free = DIR8.map(([dx, dy]) => [at[0] + dx, at[1] + dy]).find(([x, y]) => L.pass(x, y, this.overOf(m)) && !L.monsterAt(x, y)); if (free) [m.x, m.y] = free; else L.monsters = L.monsters.filter((o) => o !== m); }
      this.p.inTemple = false;
    };
    const old = this.levels[this.levelKey()];
    if (old) {
      this.level = old;
      settle(old);
      this.msg(how === "portal" || branch !== fromBranch || depth < from ? this.arrivalText(how, from, fromBranch) : `You are back on ${this.where()}.`);
      this.placePets();
      this.emit({ t: "level" });
      return;
    }
    const kind = this.levelKind(branch, depth);
    // someone may have died here before you
    if (this.loadBones(branch, depth, kind)) {
      settle(this.level);
      this.placePets();
      this.msg(this.arrivalText(how, from, fromBranch));
      this.emit({ t: "level" });
      return;
    }
    const L = this.level = new Level(depth, kind);
    L.traps = []; L.altars = []; L.fountains = []; L.sinks = []; L.graves = []; L.engravings = []; L.thrones = [];
    // side stairs (the Mines, the Boulder Halls, Vlad's tower) and magic portals
    this.addWays(L);
    this.applyPlan();
    settle(L);
    if (depth > 1) this.msg(this.arrivalText(how, from, fromBranch));
    // the special levels have their own people and things
    if (this.fillSpecial(kind)) {
      this.portalNote();
      this.placePets();
      this.emit({ t: "level" });
      return;
    }
    const plainRooms = L.rooms.filter((r) => !r.special);
    // like NetHack: each room has a 1/3 chance of a monster (more come later, 1 in 70 turns)
    let nMon = L.rooms.filter(() => rand() < 1 / 3).length;
    if (!nMon) nMon = 1;
    for (let i = 0; i < nMon; i++) this.spawnRandomMonster(true);
    // like NetHack: each room has a 1/3 chance of an object, and each further one 1/5;
    // a 1/3 chance of a pile of gold; boxes are rare (about 2 levels in 5)
    const inRoom = (r) => [r.x + rn(r.w), r.y + rn(r.h)];
    const goldRooms = [];
    for (const r of plainRooms) {
      if (rand() < 1 / 3) { do { const [x, y] = inRoom(r); L.items.push({ x, y, item: this.randomItem() }); } while (rand() < 1 / 5); }
      if (rand() < 1 / 3) goldRooms.push(r);
      if (rand() < 1 / (L.rooms.length * 2.5)) { const [x, y] = inRoom(r); this.placeBox(x, y); }
    }
    for (const r of goldRooms) {
      const [x, y] = inRoom(r);
      if (L.tile(x, y) !== FLOOR) continue;
      L.gold.push({ x, y, amount: dice(depth + 2, 25) });
    }
    this.placeTraps();
    if (depth >= 2 && rand() < 0.6) this.makeShop();
    const altarRooms = plainRooms.filter(() => rand() < 1 / 60);
    if (depth > 8 && rand() < 0.2) altarRooms.push(pick(plainRooms));
    for (const r of new Set(altarRooms)) for (let tries = 0; tries < 10; tries++) {
      const [x, y] = inRoom(r);
      if (L.tile(x, y) !== FLOOR || this.trapAt(x, y) || L.itemsAt(x, y).length || this.shopAt(x, y) || this.occupied(x, y)) continue;
      L.altars.push({ x, y, align: pick(ALIGNS) });
      break;
    }
    // NetHack's mklev: each room has a 1 in 10 chance of a fountain, 1 in 7 of them magic (none in shops)
    for (const r of plainRooms) {
      if (rand() >= 0.1) continue;
      for (let tries = 0; tries < 10; tries++) {
        const [x, y] = inRoom(r);
        if (L.tile(x, y) !== FLOOR || this.trapAt(x, y) || L.itemsAt(x, y).length || L.gold.some((g) => g.x === x && g.y === y) || this.shopAt(x, y) || this.occupied(x, y) || L.altars.some((a) => a.x === x && a.y === y)) continue;
        L.fountains.push({ x, y, magic: rand() < 1 / 7 });
        break;
      }
    }
    // NetHack's mklev: a sink in 1 room of 60; a grave in 1 of (80 - 2 x depth)
    const freeSpot = (r) => {
      for (let tries = 0; tries < 10; tries++) {
        const [x, y] = inRoom(r);
        if (L.tile(x, y) === FLOOR && !this.trapAt(x, y) && !L.itemsAt(x, y).length && !L.gold.some((g) => g.x === x && g.y === y) && !this.shopAt(x, y) && !this.occupied(x, y) && !this.featureAt(x, y)) return [x, y];
      }
      return null;
    };
    for (const r of plainRooms) {
      if (rn(60) === 0) { const s = freeSpot(r); if (s) L.sinks.push({ x: s[0], y: s[1] }); }
      if (rn(Math.max(2, 80 - depth * 2)) === 0) { const s = freeSpot(r); if (s) this.makeGrave(...s); }
    }
    this.placeStatues(plainRooms, freeSpot);
    // NetHack's throne room: past level 4, one level in six has a court asleep around its throne
    if (!kind && depth > 4 && rn(6) === 0 && plainRooms.length) {
      const r = pick(plainRooms), s = freeSpot(r);
      if (s) {
        L.thrones.push({ x: s[0], y: s[1] });
        for (let i = 0, n = 3 + rn(5); i < n; i++) { const m = this.spawnRandomMonster(false, s); if (m && !m.peaceful) m.asleep = true; }
        const c = this.freeSpots(1, s[0], s[1])[0];
        if (c && !this.featureAt(...c)) { const box = this.placeBox(...c); box.gold += dice(depth + 4, 40); }
      }
    }
    // a few words left in the dust by those who came before
    for (const r of plainRooms) if (rn(40) === 0) { const s = freeSpot(r); if (s) L.engravings.push({ x: s[0], y: s[1], type: "dust", text: pick(["Elbereth", "Vlad was here", "ad aerarium", "X marks the spot", "They say that hell is other levels", "Beware of the newt", "Owlbear was here", "You won't get it up the steps"]) }); }
    if (kind === "oracle") this.fillOracle();
    this.portalNote();
    this.placePets();
    this.emit({ t: "level" });
  }

  // How dangerous a monster is, like NetHack's difficulty: its level, plus a bit for
  // poison, elemental or hard hits, speed, packs and nasty tricks.
  static difficulty(d) {
    const fx = d.fx || {};
    let n = d.lv;
    if (d.at[0] * d.at[1] >= 12) n++;
    if (d.at[0] * d.at[1] >= 24) n++;
    if (fx.poison || fx.el || fx.drain || fx.stone || fx.disease || fx.breath || fx.para || fx.summon || fx.passive) n++;
    if (d.sp >= 18) n++;
    if (fx.group) n++;
    if (d.ac <= 0) n++;
    return n;
  }
  // NetHack's rule: nothing harder than (dungeon level + your level) / 2, nothing easier than dungeon level / 6.
  // Pets that came along on the stairs find a spot next to you.
  placePets() {
    this.settleStatueTraps();
    this.arriveMigrants();
    const L = this.level, p = this.p;
    for (const m of this.bringPets || []) {
      const spot = DIR8.map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => L.open(x, y) && !L.closedDoor(x, y) && !this.occupied(x, y));
      if (!spot) continue;
      [m.x, m.y] = spot; m.held = null;
      L.monsters.push(m);
      this.emit({ t: "spawn", who: m.uid });
    }
    this.bringPets = [];
  }
  // Make a monster your pet.
  tame(m, say = true) {
    if (!m || m.shk || m.def.fx?.unique || m.def.nogen) return false;
    m.tame = true; m.peaceful = true; m.flee = 0; m.asleep = false; m.aware = true; m.petXp = 0;
    // NetHack's initedog(): fed for 1000 turns, fetches as eagerly as you are charming
    m.hungryAt = this.turn + 1000; m.apport = this.stat("cha"); m.dropDist = 10000; m.dropTime = 0; m.eating = 0; m.starving = false;
    if (say) this.msg(`The ${m.def.n} looks at you adoringly. It is now your pet!`, "good");
    return true;
  }
  static DOMESTIC = ["kitten", "housecat", "large cat", "little dog", "dog", "large dog", "pony", "horse", "warhorse"];
  static GROWS = { kitten: "housecat", housecat: "large cat", "little dog": "dog", dog: "large dog", pony: "horse", horse: "warhorse" };
  // A pet's turn: fight what it can take on, otherwise stay close to you.
  petTurn(m, distMap) {
    const L = this.level, p = this.p, d = m.def;
    const dist = cheb(m.x, m.y, p.x, p.y);
    if (d.sp === 0) return;
    if (m.hungryAt === undefined) { m.hungryAt = this.turn + 1000; m.apport = this.stat("cha"); m.dropDist = 10000; m.dropTime = 0; m.eating = 0; }
    if (m.eating > 0) { m.eating--; return; } // busy with its meal
    if (this.petHunger(m)) return;
    const udist = (m.x - p.x) ** 2 + (m.y - p.y) ** 2, F = Game.FOOD;
    if (this.petInvent(m, udist)) return;
    const hungry = this.turn >= m.hungryAt;
    // food right next to it: it goes there and eats (dog food and corpses always, the rest when hungry)
    if (!m.trappedT) for (const [dx, dy] of shuffle(DIR8.slice())) {
      const nx = m.x + dx, ny = m.y + dy;
      if (!L.canStep(m.x, m.y, dx, dy, true) || this.occupied(nx, ny) || L.closedDoor(nx, ny)) continue;
      const fi = L.itemsAt(nx, ny).find((f) => { if (f.item.buc === "c") return false; const k = this.dogfood(m, f.item); return k < F.MAN && (k < F.ACC || hungry); });
      if (!fi) continue;
      this.emit({ t: "move", who: m.uid, from: [m.x, m.y], to: [nx, ny] });
      m.faced = [dx, dy]; m.x = nx; m.y = ny;
      this.petEat(m, fi);
      return;
    }
    // a foe next to it that is not much stronger
    const foes = L.monsters.filter((o) => o !== m && o.hp > 0 && !o.tame && !o.peaceful && !o.mimic && cheb(o.x, o.y, m.x, m.y) === 1 && o.def.lv <= d.lv + 2 && !(o.def.fx?.passive && rand() < 0.8) && !(o.def.fx?.passive === "stone" && !d.fx?.weapon));
    if (foes.length && d.at[0]) { this.monFight(m, pick(foes)); return; }
    // hunt something nearby, if you are not too far away
    const prey = L.monsters.filter((o) => o !== m && o.hp > 0 && !o.tame && !o.peaceful && !o.mimic && cheb(o.x, o.y, m.x, m.y) <= 5 && o.def.lv <= d.lv + 2);
    if (prey.length && dist <= 6) {
      const t = prey.reduce((a, b) => (cheb(a.x, a.y, m.x, m.y) <= cheb(b.x, b.y, m.x, m.y) ? a : b));
      this.stepMonster(m, (nx, ny) => -cheb(nx, ny, t.x, t.y));
      return;
    }
    // NetHack's dog_goal(): food it can see within five squares (treats always, other food when
    // hungry), or something to fetch when you are watching and its paws are free
    let goal = null, gtyp = F.UNDEF;
    for (const fi of L.items) {
      if (Math.abs(fi.x - m.x) > 5 || Math.abs(fi.y - m.y) > 5 || (fi.x === m.x && fi.y === m.y)) continue;
      const k = this.dogfood(m, fi.item);
      if (k > gtyp || k === F.UNDEF) continue;
      if (this.cursedAt(fi.x, fi.y) || !this.clearLine(m.x, m.y, fi.x, fi.y)) continue;
      const near = (q) => (q.x - m.x) ** 2 + (q.y - m.y) ** 2;
      if (k < F.MAN) { if (k < gtyp || !goal || near(fi) < near(goal)) { goal = fi; gtyp = k; } }
      else if (gtyp === F.UNDEF && !m.carries && this.sees(m.x, m.y) && (k === F.MAN || k === F.APPORT) && m.apport > rn(8) && this.petCanCarry(m, fi.item)) { goal = fi; gtyp = F.APPORT; }
    }
    if (goal && !(gtyp !== F.DOG && gtyp !== F.APPORT && !hungry) && dist <= 8) {
      this.stepMonster(m, (nx, ny) => -cheb(nx, ny, goal.x, goal.y));
      return;
    }
    // otherwise follow you, wandering a little when close (and coming back with what it carries)
    if (dist > 2 || (m.carries && dist > 1 && rn(m.apport))) this.stepMonster(m, (nx, ny) => this.awayScore(distMap, nx, ny));
    else if (rand() < 0.4) this.stepMonster(m, (nx, ny) => (cheb(nx, ny, p.x, p.y) <= 2 ? rand() : -9));
  }

  // ---- what pets eat and carry (NetHack's dog.c and dogmove.c) ----
  static FOOD = { DOG: 0, CADAVER: 1, ACC: 2, MAN: 3, APPORT: 4, POISON: 5, UNDEF: 6, TABU: 7 };
  // Meat eaters, plant eaters, both or neither (the mindless and the dead do not eat).
  diet(d) {
    if (d.cls === "undead" || ["blob", "fungus", "light", "vortex", "elemental", "ghost", "eye", "cube", "mimic"].includes(d.b) || /golem/.test(d.n)) return { carni: false, herbi: false };
    if (/pony|horse|unicorn/.test(d.n)) return { carni: false, herbi: true };
    if (d.b === "humanoid") return { carni: true, herbi: true };
    return { carni: true, herbi: false };
  }
  // NetHack's dogfood(): how a pet rates a thing, from a treat to something it will not touch.
  dogfood(m, it) {
    const F = Game.FOOD, d = it.def, { carni, herbi } = this.diet(m.def), starving = !!m.starving;
    if (d.cat === "goal") return F.UNDEF;
    if (d.cat !== "food") return it.buc !== "c" && !this.heavy(it) ? F.APPORT : F.UNDEF;
    if (!carni && !herbi) return it.buc !== "c" ? F.APPORT : F.UNDEF;
    if (d.corpse) {
      const fx = CORPSE_FX[d.corpse.n] || {};
      if ((this.corpseAge(it) >= 50 && !fx.fresh) || fx.acid || fx.poison || fx.tainted) return F.POISON;
      const vegan = ["blob", "fungus"].includes(d.corpse.b) || /lichen|mold|pudding|jelly|ooze/.test(d.corpse.n);
      if (vegan) return herbi ? F.CADAVER : F.MAN;
      return carni ? F.CADAVER : F.MAN;
    }
    switch (d.id) {
      case "tripe ration": case "meat stick": return carni ? F.DOG : F.MAN;
      case "egg": return carni ? F.CADAVER : F.MAN;
      case "clove of garlic": return m.def.cls === "undead" ? F.TABU : herbi || starving ? F.ACC : F.MAN;
      case "apple": case "carrot": return herbi ? F.DOG : starving ? F.ACC : F.MAN;
      case "banana": return herbi || starving ? F.ACC : F.MAN;
    }
    if (starving) return F.ACC;
    // fruit and greens are for plant eaters, prepared food for meat eaters
    const greens = ["orange", "pear", "melon", "sprig of wolfsbane", "slime mold", "eucalyptus leaf"].includes(d.id);
    return greens ? (herbi ? F.ACC : F.MAN) : carni ? F.ACC : F.MAN;
  }
  cursedAt(x, y) { return this.level.itemsAt(x, y).some((f) => f.item.buc === "c"); }
  // A pet takes nothing cursed, and nothing heavier than its body can bear: a creature the size
  // of a man carries about 500 (the strong twice that), a smaller one less by its weight. A
  // little dog fetches a dagger, not a statue.
  monsterLoad(m) { const s = m.def.s || 1; return Math.max(1, Math.round((1000 * s * s * s) / (this.mfx(m).strong ? 1 : 2))); }
  petCanCarry(m, it) { return it.buc !== "c" && !this.heavy(it) && it.def.cat !== "goal" && this.itemWeight(it) <= this.monsterLoad(m) && this.diet(m.def).carni + this.diet(m.def).herbi > 0; }
  petName(m) { return `your ${m.def.n}`; }
  // What a look at a monster tells you (NetHack's ; command): what it is, and whether it is
  // tame or peaceful. Hallucinating, you cannot trust your eyes.
  describeMonster(m) {
    if (this.p.tmp?.halluc > 0) return cap(pick(MONSTERS).n);
    const who = m.shk ? `${m.shkName} the shopkeeper` : m.def.n;
    return cap(`${m.tame ? "tame " : m.peaceful ? "peaceful " : ""}${who}`);
  }
  // NetHack's dog_hunger(): 500 turns past hungry it weakens, 750 turns past it starves.
  petHunger(m) {
    const { carni, herbi } = this.diet(m.def);
    if (!carni && !herbi) return false;
    const seen = this.sees(m.x, m.y);
    if (this.turn > m.hungryAt + 500 && !m.starving) {
      m.starving = true; m.fullMax = m.maxhp;
      m.maxhp = Math.max(1, Math.floor(m.maxhp / 3)); m.hp = Math.min(m.hp, m.maxhp);
      this.msg(seen ? `${cap(this.petName(m))} is confused from hunger.` : `You feel worried about ${this.petName(m)}.`, "bad");
    }
    if (this.turn > m.hungryAt + 750) {
      this.msg(seen ? `${cap(this.petName(m))} starves.` : "You have a sad feeling for a moment, then it passes.", "bad");
      m.hp = 0; this.emit({ t: "die", who: m.uid, n: m.def.n });
      if (m.carries) { this.level.items.push({ x: m.x, y: m.y, item: m.carries }); m.carries = null; }
      this.level.monsters = this.level.monsters.filter((o) => o !== m);
      return true;
    }
    return false;
  }
  // NetHack's dog_eat(): the meal keeps it busy and fed; smaller pets get more out of it.
  petEat(m, fi) {
    const L = this.level, it = fi.item, d = it.def, s = m.def.s;
    const one = { ...it, qty: 1 };
    let nutr = (d.nutrition || 40) * (s < 0.35 ? 8 : s < 0.7 ? 6 : s < 1.1 ? 5 : s < 1.6 ? 4 : 3);
    let time = d.corpse ? 3 + Math.floor(d.corpse.s * 6) : Math.min(5, 1 + Math.floor((d.nutrition || 40) / 200));
    if (m.starving) { time = Math.ceil(time / 2); nutr = Math.floor((nutr * 3) / 4); } // it wolfs it down
    if (m.hungryAt < this.turn) m.hungryAt = this.turn;
    m.hungryAt += nutr; m.eating = time; m.conf = 0;
    if (m.starving) { m.starving = false; m.maxhp = Math.max(m.maxhp, m.fullMax || m.maxhp); }
    // a treat from your own hand makes it keener to fetch
    if (this.dogfood(m, it) === Game.FOOD.DOG && (fi.mine || fi.dropped) && !d.corpse) m.apport += Math.floor(200 / Math.max(1, m.dropDist + this.turn - m.dropTime));
    if (this.sees(m.x, m.y)) this.msg(`${cap(this.petName(m))} eats ${this.itemName(one, true)}.`);
    if (it.qty > 1) it.qty--; else L.items = L.items.filter((f) => f !== fi);
    return true;
  }
  // NetHack's dog_invent(): drop what it carries (more readily near you), eat what it stands on,
  // or pick it up. Returns true when that took its turn.
  petInvent(m, udist) {
    const L = this.level, F = Game.FOOD;
    if (m.carries) {
      if (!rn(udist + 1) || !rn(Math.max(1, m.apport))) if (rn(10) < m.apport) {
        const it = m.carries; m.carries = null;
        // shop goods are free once they are carried out of the door (NetHack's way of shoplifting)
        const fi = { x: m.x, y: m.y, item: it, dropped: true };
        if (m.carriesShop && this.costlyAt(m.x, m.y) && this.shopkeeper()) fi.price = this.priceOf(it);
        m.carriesShop = false;
        L.items.push(fi);
        if (this.sees(m.x, m.y)) { fi.seen = true; this.msg(`${cap(this.petName(m))} drops ${this.itemName(it, true)}.`); }
        if (m.apport > 1) m.apport--;
        m.dropDist = udist; m.dropTime = this.turn;
      }
      return false;
    }
    const here = L.itemsAt(m.x, m.y), fi = here[here.length - 1];
    if (!fi || this.fountainAt(m.x, m.y)) return false;
    const k = this.dogfood(m, fi.item);
    if (k <= F.CADAVER || (m.starving && k === F.ACC)) return this.petEat(m, fi);
    if (this.petCanCarry(m, fi.item) && rn(20) < m.apport + 3 && (rn(udist) || !rn(Math.max(1, m.apport)))) {
      L.items = L.items.filter((f) => f !== fi);
      m.carries = fi.item; m.carriesShop = !!fi.price;
      if (this.sees(m.x, m.y)) this.msg(`${cap(this.petName(m))} picks up ${this.itemName(fi.item, true)}.`);
    }
    return false;
  }
  // One monster attacks another (pets and their foes).
  monFight(a, b) {
    const L = this.level, seen = this.sees(a.x, a.y) || this.sees(b.x, b.y);
    const name = (m) => (m.tame ? `your ${m.def.n}` : `the ${m.def.n}`);
    this.emit({ t: "attack", who: a.uid, to: [b.x, b.y], n: a.def.n });
    if (!b.tame) b.foe = a.uid; // it will fight back
    if (10 + a.def.lv + b.def.ac <= rnd(20)) { if (seen) this.msg(`${cap(name(a))} misses ${name(b)}.`); return; }
    const dmg = Math.max(1, a.def.at[0] ? dice(...a.def.at) : 1);
    b.hp -= dmg; this.emit({ t: "hurt", who: b.uid, amount: dmg, n: b.def.n });
    if (seen) this.msg(`${cap(name(a))} ${b.hp <= 0 ? "kills" : "bites"} ${name(b)}!`, b.tame ? "bad" : "");
    // tooth and claw on a cockatrice: the biter turns to stone
    if (this.mfx(b).passive === "stone" && !a.def.fx?.weapon && !a.def.fx?.stone && a.def.n !== "gorgon Medusa") this.stoneMonster(a);
    if (b.hp > 0) return;
    b.hp = 0;
    if (b.tame && !seen) this.msg("You have a sad feeling for a moment, then it passes.", "bad");
    this.emit({ t: "die", who: b.uid, n: b.def.n });
    this.dropCorpse(b);
    if (b.carries) { L.items.push({ x: b.x, y: b.y, item: b.carries }); b.carries = null; }
    if (!b.tame) this.deathDrops(b);
    L.monsters = L.monsters.filter((o) => o !== b);
    // pets grow up as they fight
    if (a.tame) {
      a.petXp = (a.petXp || 0) + 1 + b.def.lv;
      const next = Game.GROWS[a.def.n];
      if (next && a.petXp >= 8 + a.def.lv * 4) {
        const def = MONSTERS.find((o) => o.n === next);
        if (def) {
          if (this.sees(a.x, a.y)) this.msg(`Your ${a.def.n} grows up into a ${next}!`, "good");
          const hp = def.lv === 0 ? rnd(4) : dice(def.lv, 8);
          a.def = def; a.maxhp += hp; a.hp += hp; a.petXp = 0;
        }
      }
    }
  }
  spawnMonster(def, x, y) {
    const hp = def.lv === 0 ? rnd(4) : dice(def.lv, 8);
    const m = { uid: uidCounter++, def, x, y, hp, maxhp: hp, energy: rn(12), asleep: false, sleepT: 0, slow: false, flee: 0, aware: false, faced: [0, 1] };
    if (def.b === "mimic") { m.mimic = true; m.asleep = true; } // looks just like a chest
    this.outfitMonster(m);
    this.level.monsters.push(m);
    this.emit({ t: "spawn", who: m.uid });
    return m;
  }

  spawnRandomMonster(atStart = false, near = null) {
    const L = this.level, def = pick(this.monsterPool());
    let pos;
    if (near) {
      // the nearest free squares, as NetHack's enexto() looks further out when crowded
      let free = [];
      for (let r = 1; r <= 5 && !free.length; r++)
        for (let y = near[1] - r; y <= near[1] + r; y++) for (let x = near[0] - r; x <= near[0] + r; x++)
          if (cheb(x, y, near[0], near[1]) === r && L.open(x, y) && !L.closedDoor(x, y) && !this.occupied(x, y)) free.push([x, y]);
      if (!free.length) return null;
      pos = pick(free);
    } else {
      pos = L.randomFloor((x, y) => !this.occupied(x, y) && cheb(x, y, this.p.x, this.p.y) > (atStart ? 7 : 9) && !L.lit[L.idx(x, y)]);
    }
    const m = this.spawnMonster(def, ...pos);
    if (this.peaceMinded(def)) m.peaceful = true;
    // the peaceful are up and about: one asleep in a corridor would bar the way for good
    else if (atStart && rand() < 0.35) m.asleep = true;
    const group = def.fx?.group;
    if (group && !near) {
      for (let i = 1; i < rnd(group); i++) {
        const free = DIR8.map(([dx, dy]) => [pos[0] + dx, pos[1] + dy]).filter(([x, y]) => L.open(x, y) && !this.occupied(x, y));
        if (free.length) { const g = this.spawnMonster(def, ...pick(free)); g.asleep = m.asleep; g.peaceful = m.peaceful; }
      }
    }
    return m;
  }

  // ---- the Gnomish Mines, Minetown, the Oracle and the Big Room ----
  // NetHack's peace_minded(): the always hostile never are, your own kind is friendly, your race's
  // foes never are, and those who share your alignment (see monsters.js) usually leave you be.
  peaceMinded(def) {
    const al = def.al || 0, race = this.char.race, rec = this.p.alignRec ?? 0;
    if (def.hostile) return false;
    const dwarf = /^dwarf/.test(def.n), gnome = /^gnom/.test(def.n), elf = /elf|elvenking/.test(def.n), orc = def.cls === "orc";
    // your own kind is friendly, your race's old foes never are
    if ((race === "dwarf" || race === "gnome") && (dwarf || gnome)) return true;
    if (race === "elf" && elf) return true;
    if (orc && (race === "human" || race === "elf" || race === "dwarf")) return false;
    if (gnome && race === "human") return false;
    if (race === "orc" && (dwarf || elf)) return false;
    if (Math.sign(al) !== ALIGN_SIGN[this.char.align]) return false;
    if (al < 0 && this.hasCrown?.()) return false;
    // the servants of the gods turn on those who have strayed at all
    if (def.minion) return rec >= 0;
    // the rest of your side: the more you have strayed, the less they trust you
    return rn(Math.max(1, 16 + (rec < -15 ? -5 : rec))) !== 0 && rn(2 + Math.abs(al)) !== 0;
  }
  // A free spot in the cave (or in the big room).
  caveSpot(pred = () => true) {
    const L = this.level;
    return L.randomFloor((x, y) => !this.occupied(x, y) && !this.trapAt(x, y) && !this.featureAt(x, y) && cheb(x, y, ...L.start) > 2 && !(L.branch && L.branch.x === x && L.branch.y === y) && pred(x, y));
  }
  denizen(name, spot, peaceful) {
    const def = MONSTERS.find((m) => m.n === name);
    if (!def || this.genocided.has(name)) return null;
    const m = this.spawnMonster(def, ...spot);
    m.peaceful = peaceful ?? this.peaceMinded(def);
    if (rand() < 0.3) m.asleep = true;
    return m;
  }
  // NetHack's minefill.des: gnomes, dwarves, a hobbit and an orc; a few things and traps.
  // (NetHack strews gems about; this game has none, so there is gold instead.)
  fillMines(kind) {
    const L = this.level, depth = this.depth, end = kind === "minesend";
    L.rooms[0].lit = !end && rnd(1 + depth) < 11 && rn(77) !== 0; // mkmap: lit down to level 9, then less and less often; Mines' End is dark
    const folk = [["gnome", 7], ["gnome lord", 2], ["dwarf", 2], ["hobbit", 1], ["hill orc", 1], [pick(["gnome", "gnome lord", depth > 6 ? "gnome king" : "gnome"]), 1], [pick(["dwarf", "hobbit", depth > 5 ? "dwarf lord" : "dwarf"]), 2]];
    for (const [n, c] of folk) for (let i = 0; i < c; i++) this.denizen(n, this.caveSpot());
    for (let i = 0; i < 2; i++) { const [x, y] = this.caveSpot(); L.items.push({ x, y, item: this.makeItem(weighted(ITEMS.filter((d) => d.cat === "tool" && d.prob > 0))) }); }
    for (let i = 0; i < 3; i++) { const [x, y] = this.caveSpot(); L.items.push({ x, y, item: this.randomItem() }); }
    for (let i = 0; i < 4; i++) { const [x, y] = this.caveSpot(); L.gold.push({ x, y, amount: dice(depth + 2, 25) }); }
    const pool = TRAPS.filter((t) => t.min <= depth && !(t.id === "trap door" && !this.canDigDown()));
    for (let i = 0; i < 6; i++) { const [x, y] = this.caveSpot((tx, ty) => !L.itemsAt(tx, ty).length); const t = { x, y, kind: pick(pool).id, seen: false }; L.traps.push(t); if (t.kind === "statue trap") this.armStatueTrap(t); }
    if (end) {
      // Mines' End: the luckstone lies at the far end of the cave, with a hoard around it
      const [x, y] = L.stairs;
      L.items.push({ x, y, item: this.makeItem(ITEM["luckstone"], { buc: "u" }) });
      for (let i = 0; i < 4; i++) { const s = DIR8.map(([dx, dy]) => [x + dx, y + dy]).filter(([tx, ty]) => L.tile(tx, ty) === FLOOR); if (s.length) { const [tx, ty] = pick(s); L.items.push({ x: tx, y: ty, item: this.randomItem() }); } }
      L.gold.push({ x, y, amount: dice(depth + 4, 40) });
      for (let i = 0; i < 4; i++) this.denizen(pick(["dwarf lord", "gnome king", "dwarf"]), this.caveSpot());
    }
  }
  // Minetown: a temple with its priest, a shop, fountains, the Watch and peaceful townsfolk.
  fillMinetown() {
    const L = this.level, T = L.town;
    const temple = L.rooms.find((r) => r.special === "temple");
    const ax = temple.x + (temple.w >> 1), ay = temple.y + (temple.h >> 1), align = pick(ALIGNS);
    L.altars.push({ x: ax, y: ay, align });
    L.temple = { room: temple.id, align };
    const priest = this.spawnMonster(MONSTERS.find((m) => m.n === "priest"), ax + 1, ay);
    priest.peaceful = true; priest.priest = true;
    this.makeShop((r) => r.special === "house" && r.w >= 3 && r.h >= 3);
    const street = (x, y) => L.roomOf[L.idx(x, y)] === 0 && x >= T.x && y >= T.y && x < T.x + T.w && y < T.y + T.h && !DIR8.some(([dx, dy]) => L.tile(x + dx, y + dy) === DOOR);
    for (let i = 0; i < 2; i++) { const [x, y] = this.caveSpot(street); L.fountains.push({ x, y, magic: rn(7) === 0 }); }
    for (const [n, c] of [["watchman", 4], ["watch captain", 1]]) for (let i = 0; i < c; i++) { const m = this.denizen(n, this.caveSpot(street), true); if (m) { m.watch = true; m.asleep = false; } }
    for (const [n, c] of [["gnome", 7], ["gnome lord", 2], ["dwarf", 2], ["dwarf lord", 1], ["hobbit", 2]]) for (let i = 0; i < c; i++) this.denizen(n, this.caveSpot(street), true);
    const houses = L.rooms.filter((r) => r.special === "house" && r.id !== L.shop?.room);
    for (const r of houses) if (rn(2)) { const x = r.x + rn(r.w), y = r.y + rn(r.h); L.items.push({ x, y, item: this.randomItem() }); }
  }
  // NetHack's bigrm: a hall full of monsters and things.
  fillBigroom() {
    const L = this.level;
    for (let i = 0; i < 28; i++) this.spawnRandomMonster(true);
    for (let i = 0; i < 15; i++) { const [x, y] = this.caveSpot(); L.items.push({ x, y, item: this.randomItem() }); }
    const pool = TRAPS.filter((t) => t.min <= this.depth);
    for (let i = 0; i < 6; i++) { const [x, y] = this.caveSpot((tx, ty) => !L.itemsAt(tx, ty).length); L.traps.push({ x, y, kind: pick(pool).id, seen: false }); }
  }
  // Delphi: the Oracle in the middle, a fountain in each corner of her chamber.
  fillOracle() {
    const L = this.level, special = (x, y) => { const r = L.rooms[L.roomAt(x, y)]; return r && r.special; };
    L.monsters = L.monsters.filter((m) => m.tame || !special(m.x, m.y));
    L.items = L.items.filter((f) => !special(f.x, f.y));
    for (const [x, y] of L.fountainSpots) L.fountains.push({ x, y, magic: false });
    const o = this.spawnMonster(MONSTERS.find((m) => m.n === "Oracle"), ...L.centre);
    o.peaceful = true; o.stay = true; o.oracle = true;
    // NetHack's Delphi: centaurs of stone stand about her
    const [cx, cy] = L.centre;
    for (const [dx, dy] of [[-3, -1], [3, -1], [-3, 1], [3, 1], [-1, -2], [1, -2], [-1, 2], [1, 2]]) {
      const at = [cx + dx, cy + dy];
      if (L.tile(...at) === FLOOR && !this.featureAt(...at) && !this.occupied(...at)) this.standStatue(pick(["forest centaur", "plains centaur", "mountain centaur"]), at, { historic: true });
    }
  }
  // ---- the temple priest (NetHack's priest_talk) ----
  inTemple() {
    const L = this.level, t = L.temple;
    if (!t || L.roomOf[L.idx(this.p.x, this.p.y)] !== t.room) return null;
    return L.monsters.some((m) => m.priest && m.hp > 0 && m.peaceful) ? t : null;
  }
  // Give the priest 400 gold for each of your levels: usually he rewards you with protection.
  donate() {
    const p = this.p, t = this.inTemple(), offer = 400 * p.lvl;
    if (!t) return false;
    if (p.gold < offer) { this.msg(`"Cheapskate." (The priest expects ${offer} gold.)`); return false; }
    p.gold -= offer; this.emit({ t: "gold", amount: -offer });
    this.breakConduct("atheist");
    p.ublessed ||= 0;
    if (p.ublessed < 20 && (p.ublessed < 9 || !rn(p.ublessed))) {
      this.msg('"Thou hast been rewarded for thy devotion."', "good");
      p.ublessed = p.ublessed ? p.ublessed + 1 : 2 + rn(3);
      this.msg("You feel more protected.", "good");
    } else {
      this.msg('"Thy selfless generosity is deeply appreciated."');
      // NetHack: a gift that leaves you poor mends your standing, in this god's own temple
      if (p.gold < offer * 2 && t.align === this.char.align) {
        if (p.alignRec < 0 && this.turn - (p.cleansed ?? -5000) > 5000) { p.alignRec = 0; p.cleansed = this.turn; this.msg("You feel cleansed.", "good"); }
        else this.adjAlign(2);
      }
    }
    return true;
  }
  // ---- the Oracle (NetHack's doconsult) ----
  oracleNear() { const p = this.p; return this.level.monsters.find((m) => m.oracle && m.hp > 0 && m.peaceful && cheb(m.x, m.y, p.x, p.y) <= 2); }
  consult(major) {
    const p = this.p, o = this.oracleNear();
    if (!o) return false;
    const cost = major ? 500 + 50 * p.lvl : 50;
    if (p.gold < cost) { this.msg(p.gold ? '"You don\'t even have enough money for that!"' : "You have no money."); return false; }
    p.gold -= cost; this.emit({ t: "gold", amount: -cost });
    if (major) {
      this.msg("The Oracle meditates for a moment and then intones:");
      this.msg(`"${pick(ORACLES)}"`, "good");
      this.gainXp(Math.floor(cost / (p.majorOracle ? 25 : 10))); p.majorOracle = true;
    } else {
      this.msg(`True to her word, the Oracle ${!rn(4) ? "offhandedly " : !rn(3) ? "casually " : rn(2) ? "nonchalantly " : ""}says:`);
      this.msg(`"${pick(FORTUNES)}"`, "good");
      this.gainXp(Math.floor(cost / (p.minorOracle ? 25 : 10))); p.minorOracle = true;
    }
    return true;
  }

  plural(n) { return plural(n); }

  occupied(x, y) { return (this.p.x === x && this.p.y === y) || !!this.level.monsterAt(x, y); }

  // ------------------------------------------------------------- items ----
  makeItem(def, o = {}) {
    const it = { uid: uidCounter++, def, qty: 1, ench: 0, buc: "u", bucKnown: false, enchKnown: false, charges: 0, worn: null };
    const r = rand();
    it.buc = o.buc ?? (def.oftenCursed && rand() < 0.9 ? "c" : r < 0.1 ? "c" : r < 0.2 ? "b" : "u");
    if (def.artifact) { this.artifactsMade?.add(def.name); if (it.buc === "c" && !o.buc) it.buc = "u"; }
    if (def.cat === "weapon" || def.cat === "armor" || def.charged) {
      it.ench = o.ench ?? (it.buc === "c" ? -rnd(3) : it.buc === "b" ? rnd(2) : rand() < 0.15 ? 1 : 0);
      if (def.charged && it.ench === 0) it.ench = it.buc === "c" ? -1 : 1;
    }
    if (def.cat === "wand") it.charges = 4 + rn(5);
    if (def.ammo) it.qty = 6 + rn(12);
    if (def.bad && (def.cat === "ring" || def.cat === "amulet") && rand() < (def.effect === "strangle" ? 0.3 : 0.9)) it.buc = "c";
    if (def.cat === "goal" || def.cat === "food") it.buc = "u";
    if (def.bag) it.contents = [];
    if (def.tricks) it.charges = rnd(20);
    if (def.id === "magic marker") it.charges = 30 + rn(70);
    if (def.lamp) it.fuel = def.lamp;
    if (o.qty) it.qty = o.qty;
    return it;
  }

  randomItem() {
    const cats = Object.entries(CATEGORY_PROB).map(([cat, prob]) => ({ cat, prob }));
    const cat = weighted(cats).cat;
    if (cat === "weapon" && rand() < 1 / 20) { const a = this.randomArtifact(); if (a) return a; }
    return this.makeItem(weighted(ITEMS.filter((i) => i.cat === cat)));
  }
  // An artifact nobody has made yet in this game, or null.
  randomArtifact() {
    const left = ARTIFACTS.filter((a) => !this.artifactsMade.has(a.name));
    if (!left.length) return null;
    return this.makeItem(ITEM[pick(left).name]);
  }
  // What an artifact does to a monster it hits: extra to-hit, extra damage, and its special power.
  artifactApplies(w, m) {
    const a = w?.def.art;
    if (!a) return false;
    const n = m.def.n, el = this.mfx(m).el;
    if (a.vs === "all") return true;
    if (a.vs === "!cold") return el !== "cold" && !/frost|winter|ice|white dragon|blue jelly|snow/.test(n);
    if (a.vs === "!fire") return el !== "fire" && !/fire|red dragon|hell hound|salamander|flaming|lava/.test(n);
    if (a.vs === "!shock") return el !== "shock" && !/storm|blue dragon|energy vortex|lightning/.test(n);
    return m.def.cls === a.vs;
  }

  isKnown(it) { return (!UNIDENTIFIED.has(it.def.cat) && !it.def.look) || this.known.has(it.def.id); }
  identifyType(id) { if (!this.known.has(id)) { this.known.add(id); this.emit({ t: "identify", id }); return true; } return false; }

  baseName(it) {
    const d = it.def, look = this.looks[d.id]?.name;
    if (it.label) return it.label;
    if (this.isKnown(it)) return d.id === "potion of water" && it.bucKnown && it.buc !== "u" ? (it.buc === "b" ? "holy water" : "unholy water") : d.name;
    switch (d.cat) {
      case "tool": return look || d.name;
      case "potion": return `${look} potion`;
      case "scroll": return `scroll "${look}"`;
      case "ring": return `${look} ring`;
      case "amulet": return `${look} amulet`;
      case "wand": return `${look} wand`;
      case "spellbook": return `${look} spellbook`;
    }
    return d.name;
  }

  itemName(it, article = false) {
    let s = this.baseName(it);
    const showEnch = it.enchKnown && (it.def.cat === "weapon" || it.def.cat === "armor" || (it.def.charged && this.isKnown(it)));
    if (showEnch) s = `${it.ench >= 0 ? "+" : ""}${it.ench} ${s}`;
    if (it.diluted && it.def.cat === "potion") s = "diluted " + s;
    if (it.bucKnown && it.def.cat !== "goal" && !/holy water/.test(s)) s = `${{ b: "blessed", u: "uncursed", c: "cursed" }[it.buc]} ${s}`;
    if (it.qty > 1) return `${it.qty} ${plural(s)}`;
    if (article && it.def.cat !== "goal" && !it.def.artifact && !/^the /.test(s)) s = (/^[aeiou+]/i.test(s) && !s.startsWith("+") ? "an " : "a ") + s;
    return s;
  }

  // What a card shows. Kept here so the rules and the cards agree.
  cardInfo(it) {
    const d = it.def, known = this.isKnown(it);
    let stat = "", desc = known ? (DESCRIPTIONS[d.id] || "") : UNKNOWN_HINT[d.cat];
    if (d.container) return { full: this.itemName(it), stat: it.opened ? "empty" : it.lockKnown && it.locked ? "locked" : "", desc: "A box. Open it to see what is inside.", action: "" };
    let action = { weapon: "Wield", armor: "Wear", ring: "Put on", amulet: "Put on", potion: "Drink", scroll: "Read", wand: "Zap", food: "Eat", spellbook: "Study", goal: "" }[d.cat];
    if (d.cat === "spellbook" && known) {
      if (d.spell) { stat = `Lv ${d.level}`; desc = `Teaches ${d.spell}, a level ${d.level} ${d.school} spell. ${SPELL_TEXT[d.spell] || ""}${this.p.spells?.[d.spell] ? " You know it." : ""}`; }
      else desc = "Empty pages.";
    }
    if (d.cat === "spellbook" && it.studyLeft > 0) stat = "half read";
    if (d.cat === "weapon") { stat = `${d.dmg[0]}d${d.dmg[1]}${it.enchKnown && it.ench ? (it.ench > 0 ? "+" : "") + it.ench : ""}`; desc = d.artifact ? `${d.desc} An artifact ${d.baseName}, damage ${stat}.` : d.launcher ? `A bow. Wield it, then shoot arrows (click them, or V). Bashing with it does ${stat}.` : d.ammo ? `Arrows: ${stat} when shot from a bow. Click to fire if you wield one.` : `A weapon. Damage ${stat}.` + (d.thrown ? " Made for throwing." : ""); }
    if (d.cat === "armor") { const ac = d.ac + (it.enchKnown ? it.ench : 0); stat = `AC ${ac}`; desc = `Armor for your ${d.slot}. Protects ${ac}.` + (d.effect === "speed" ? " Makes you fast." : d.effect === "power" ? " Sets your Strength to 25." : d.effect === "dexterity" ? " Adds its enchantment to your Dexterity." : d.effect === "brilliance" ? " Adds its enchantment to your Intelligence and Wisdom." : d.effect === "displace" ? " Monsters miss you more." : ""); }
    if (d.cat === "wand" && known) stat = `${it.charges} ch`;
    if (d.cat === "tool") {
      action = d.bag || d.tricks ? (this.openBag === it ? "Close" : "Open") : d.unlock ? "Unlock" : d.lamp ? (it.lit ? "Snuff" : "Light") : d.face ? (this.p.face === it ? "Take off" : "Put on")
        : { "magic marker": "Write", "tin whistle": "Blow", "magic whistle": "Blow", "pick-axe": "Dig", saddle: "Saddle", "unicorn horn": "Apply", mirror: "Look", stethoscope: "Listen", "silver bell": "Ring", candelabrum: it.lit ? "Snuff" : "Light", "wax candle": "Set in", "book of the dead": "Read" }[d.id] || "Use";
      if (d.id === "candelabrum") stat = `${it.candles || 0}/7`;
      if (d.bag && known) stat = `${it.contents.length}/${d.bag}`;
      if (d.id === "magic marker") stat = `${it.charges} ink`;
      if (d.tricks && known) stat = `${it.charges} ch`;
      if (it.lit) stat = "lit";
      if (this.p.face === it) stat = "worn";
    }
    if (d.cat === "food") {
      stat = `${d.nutrition}`;
      desc = { "fortune cookie": "A crunchy cookie with a message inside.", carrot: "Good for the eyes: cures blindness.", "eucalyptus leaf": "Cures food poisoning.", "sprig of wolfsbane": "Cures lycanthropy (were-creature disease).", "tripe ration": "Dog food. Only orcs like it.", "lump of royal jelly": "Heals a little and makes you stronger.", "lembas wafer": "Elven bread. Elves get more from it, orcs less.", "meat stick": "A pet treat; barely a mouthful." }[d.id] || `Food worth ${d.nutrition} turns. Eat when hungry.`;
    }
    if (d.corpse) {
      const f = this.freshness(it);
      stat = { fresh: "Fresh", stale: "Stale", rotten: "Rotten" }[f];
      desc = `The corpse of a ${d.corpse.n}, worth ${d.nutrition}. ` + (f === "fresh" ? "Eat it while it is fresh." : f === "stale" ? "It smells a bit off…" : "It reeks. Eating it could kill you!");
    }
    if (d.gem) {
      action = ""; stat = known && !d.glass ? `${d.cost}g` : "";
      desc = !known ? "A gem, or only a piece of coloured glass. A unicorn does not mind which: throw it one."
        : d.glass ? "Coloured glass, worth nothing." : `A precious stone, worth ${d.cost} gold. Thrown to a unicorn of your own alignment, it brings luck.`;
    }
    if (d.statue) { action = ""; desc = "A statue. It may hold something: a pick-axe or a force bolt breaks it open. Some only wait for you to come close."; }
    if (d.id === "rock") action = "";
    if (d.ammo) action = this.gear.weapon?.def.launcher === d.ammo ? "Fire" : "Wield";
    if (it.worn) action = it.worn === "weapon" ? "Wielded" : "Worn";
    if (it.worn && d.cat !== "weapon") action = "Take off";
    if (it.worn === "weapon") action = "Unwield";
    return {
      title: cap(this.baseName(it)), full: cap(this.itemName(it)) + (it.unpaid ? ` (unpaid, ${it.unpaid} gold)` : ""), stat: it.unpaid ? `${it.unpaid}g unpaid` : stat, desc, action, known,
      cursed: it.bucKnown && it.buc === "c", blessed: it.bucKnown && it.buc === "b",
      ench: it.enchKnown && (d.cat === "weapon" || d.cat === "armor") ? it.ench : null,
      look: this.looks[d.id], qty: it.qty, worn: !!it.worn, cat: d.cat,
    };
  }

  addToInv(it, silent = false) {
    if (this.has("bucsight")) it.bucKnown = true;
    if ((STACKS.has(it.def.cat) || it.def.thrown || it.def.stack) && !it.def.corpse) {
      const same = this.inv.find((o) => o.def.id === it.def.id && o.buc === it.buc && o.bucKnown === it.bucKnown && o.ench === it.ench && o.enchKnown === it.enchKnown && !o.diluted === !it.diluted && !o.unpaid && !it.unpaid);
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
    // in another shape you have its hide, not your own skin
    let ac = (this.p.poly ? this.p.poly.def.ac : 10) - this.p.natAC;
    for (const s of SLOTS_ARMOR) { const a = this.gear[s]; if (a && a.def.cat === "armor") ac -= a.def.ac + a.ench; }
    for (const r of [this.gear.ringL, this.gear.ringR]) if (r?.def.effect === "protection") ac -= r.ench;
    return ac - (this.p.ublessed || 0) - (this.p.spellProt || 0);
  }
  has(effect) {
    const g = this.gear;
    return this.p.intr.includes(effect) || this.p.tmp?.[effect] > 0 || this.p.face?.def.effect === effect || Object.values(g).some((i) => i?.def.effect === effect) || (!!this.p.poly && this.formHas(effect));
  }
  // NetHack's way: start from the role's base and hand out the rest of 75 points by its odds.
  static rollAttrs(role, race) {
    const keys = ATTRS.map(([k]) => k), base = role.attr || [10, 10, 10, 10, 10, 10], dist = role.dist || [1, 1, 1, 1, 1, 1];
    const max = race.max || [18, 18, 18, 18, 18, 18];
    const a = base.map((v, i) => Math.min(v, max[i]));
    let left = 75 - a.reduce((s, v) => s + v, 0);
    for (let guard = 0; left > 0 && guard < 1000; guard++) {
      let r = rand() * dist.reduce((s, v) => s + v, 0), i = 0;
      while (r >= dist[i]) r -= dist[i++];
      if (a[i] < max[i]) { a[i]++; left--; }
    }
    // a little luck either way, like NetHack's final shuffle
    for (let i = 0; i < 6; i++) if (rand() < 0.25) a[i] = Math.max(3, Math.min(max[i], a[i] + (rand() < 0.5 ? -1 : 1)));
    return Object.fromEntries(keys.map((k, i) => [k, a[i]]));
  }
  // The value you play with: base plus rings, gauntlets and helms.
  stat(k) {
    const p = this.p, g = this.gear;
    let v = p.attr[k];
    if (k === "str") { if (g.gloves?.def.effect === "power") return 25; v += this.ringBonus("strength"); }
    if (k === "dex" && g.gloves?.def.effect === "dexterity") v += g.gloves.ench;
    if ((k === "int" || k === "wis") && g.head?.def.effect === "brilliance") v += g.head.ench;
    if (k === "cha") v += this.ringBonus("adorn");
    if (k === "str" && this.nutritionState() === "Weak") v -= 1;
    return Math.max(3, Math.min(25, v));
  }
  // To-hit from Strength and Dexterity, damage from Strength (NetHack's abon/dbon).
  hitBonus() {
    const s = this.stat("str"), d = this.stat("dex");
    const sb = s < 6 ? -2 : s < 8 ? -1 : s < 17 ? 0 : s <= 18 ? 1 : s <= 21 ? 2 : 3;
    const db = d < 4 ? -3 : d < 6 ? -2 : d < 8 ? -1 : d < 14 ? 0 : d - 14;
    return sb + db + (this.p.lvl < 3 ? 1 : 0);
  }
  dmgBonus() {
    const s = this.stat("str");
    return s < 6 ? -1 : s < 16 ? 0 : s < 18 ? 1 : s === 18 ? 2 : s <= 20 ? 3 : s <= 22 ? 4 : s <= 24 ? 5 : 6;
  }
  conHp() { const c = this.stat("con"); return c <= 3 ? -2 : c <= 6 ? -1 : c <= 14 ? 0 : c <= 16 ? 1 : c === 17 ? 2 : c === 18 ? 3 : 4; }
  // Wisdom shortens confusion, blindness and sleep.
  wisCut(n) { const w = this.stat("wis"); return Math.max(1, Math.round(n * (w >= 18 ? 0.6 : w >= 15 ? 0.8 : w <= 6 ? 1.3 : 1))); }
  intBonus() { const i = this.stat("int"); return i >= 18 ? 3 : i >= 15 ? 2 : i >= 12 ? 1 : i <= 6 ? -1 : 0; }
  // Raise or lower one attribute. Returns true if it changed.
  changeAttr(k, n, msg = true) {
    const p = this.p, name = ATTRS.find(([a]) => a === k)[2];
    const before = p.attr[k];
    p.attr[k] = Math.max(3, Math.min(p.attrCap[k], p.attr[k] + n));
    if (n > 0) p.attrMax[k] = Math.max(p.attrMax[k], p.attr[k]);
    if (p.attr[k] === before) { if (msg) this.msg(n > 0 ? `You're already as ${ADJ[k][0]} as you can get.` : "You feel a strange numbness."); return false; }
    if (msg) this.msg(n > 0 ? `You feel ${ADJ[k][0]}!` : `You feel ${ADJ[k][1]}!`, n > 0 ? "good" : "bad");
    this.emit({ t: "attr", k, n });
    return true;
  }
  ringBonus(effect) { let b = 0; for (const r of Object.values(this.gear)) if (r?.def.effect === effect && (r.def.cat === "ring" || r.def.charged)) b += r.ench; return b; }
  // in the saddle you move as fast as your steed, whatever your own legs could do
  speed() { return this.p.steed ? this.p.steed.def.sp : Math.max(1, Math.round(((this.p.poly ? this.p.poly.def.sp : 12) + (this.p.fast > 0 ? 6 : 0) + (this.has("speed") ? 6 : 0) - (this.p.punished ? 4 : 0)) * this.speedFactor())); }
  // A monster's special abilities (none once cancelled).
  mfx(m) { return m.cancelled ? {} : m.def.fx || {}; }
  poisonRes() { return this.has("poisonres"); }

  // ----------------------------------------------------------- actions ----
  // Every action returns true when it took a turn.
  act(kind, ...args) {
    if (this.pendingTeleport || this.pendingLevel != null || this.pendingPoly || this.pendingAsk || (this.pendingWrite && kind !== "writeScroll")) return false;
    if (this.openBag && !(kind === "use" && args[0] === this.openBag.uid)) this.openBag = null;
    if (this.pendingIdentify > 0 && !this.identifiable().length) { this.pendingIdentify = 0; this.pickMode = "identify"; }
    if (this.over || this.p.para > 0 || this.pendingIdentify > 0) return false;
    // what worn things add to your attributes, before and after: say what changed
    const gearBonus = () => Object.fromEntries(ATTRS.map(([k]) => [k, this.stat(k) - this.p.attr[k]]));
    const before = gearBonus();
    if (["throw", "eatFloor", "offer", "dig", "kickSink", "kick", "castSpell", "engrave"].includes(kind) && this.overtaxed()) return false;
    if (kind === "use") { const c = this.inv.find((i) => i.uid === args[0])?.def.cat; if (["potion", "scroll", "wand", "food", "tool", "spellbook"].includes(c) && this.overtaxed()) return false; }
    if (this.p.engulfed && ["ascend", "descend", "pickUp", "eatFloor", "sit", "close", "openBox", "untrap", "offer", "offerCrown", "quaffFountain", "quaffSink", "kickSink", "ride", "chat", "buy", "pay", "donate", "consult", "engrave"].includes(kind)) {
      const e = this.engulfer();
      if (e) { this.msg(`You can't do that from inside the ${e.def.n}.`); return false; }
    }
    // what you hold in a monster's grip is let go when you turn elsewhere
    if (this.p.grab) this.checkGrab(kind, args);
    // a body without hands, or without a voice (never the bot's concern: it is told no, too)
    if (this.p.poly) { const no = this.formBlocks(kind, args); if (no) { this.msg(no); return false; } }
    const took = this[kind](...args);
    this.burdenMsg();
    const now = gearBonus();
    for (const [k, , name] of ATTRS) {
      const d = now[k] - before[k];
      if (d) this.msg(`Your ${name} ${d > 0 ? "rises" : "drops"} to ${this.stat(k)}.`, d > 0 ? "good" : "bad");
    }
    if (took) this.endTurn();
    return took;
  }

  move(dx, dy) {
    const p = this.p, L = this.level;
    if ((p.conf > 0 && rand() < 0.4) || p.stun > 0) { [dx, dy] = pick(DIR8); }
    p.faced = [dx, dy];
    // swallowed: whichever way you turn, you strike the thing you are in
    if (p.engulfed) { const e = this.engulfer(); if (e) { this.attack(e); return true; } }
    const nx = p.x + dx, ny = p.y + dy;
    const m = L.monsterAt(nx, ny);
    const load = this.burden();
    if (load >= 5) { this.msg("You are carrying too much to get through.", "bad"); return false; }
    if (load >= 2 && p.hp < 10 && p.hp < p.maxhp) { this.msg("You don't have enough stamina to move.", "bad"); return true; }
    if (m && !m.tame && !(m.peaceful && m.shk) && load >= 4) { this.msg("You cannot fight while so heavily loaded.", "bad"); return false; }
    if (m && m.tame && !m.trappedT && L.canStep(p.x, p.y, dx, dy)) {
      [m.x, m.y] = [p.x, p.y]; p.x = nx; p.y = ny;
      this.msg(`You swap places with your ${m.def.n}.`);
      this.arrive();
      return true;
    }
    if (!m || m.uid !== p.attackAt) p.attackAt = null;
    if (m && m.peaceful && m.leader && !(p.conf > 0) && !(p.stun > 0) && p.attackAt !== m.uid) { p.attackAt = null; return this.questTalk(m); }
    if (m && m.peaceful && !m.tame && !m.shk && !(p.conf > 0) && !(p.stun > 0) && p.attackAt !== m.uid) {
      // NetHack asks "Really attack?"; here you walk into it twice
      if (!this.interactive) { this.msg(`You stop. The ${m.def.n} is in your way.`); return true; }
      p.attackAt = m.uid;
      this.msg(`Really attack the peaceful ${m.def.n}? Walk into it again to attack.`, "hint");
      return false;
    }
    if (m) { p.attackAt = null; if (m.peaceful && m.shk && !this.shopAngry(m)) { this.swapWithShopkeeper(m); return true; } this.attack(m); return true; }
    if (L.closedDoor(nx, ny) && !(dx && dy)) {
      const how = p.poly ? this.formAtDoor(nx, ny) : false;
      if (how) return how === "moved";
      return this.bumpDoor(nx, ny);
    }
    if (L.boulderAt(nx, ny)) { const pushed = this.pushBoulder(nx, ny, dx, dy); if (pushed !== "moved") return pushed; }
    if (!L.canStep(p.x, p.y, dx, dy, false, this.has("levitation") || this.flying() ? FLYING : undefined)) {
      // water or lava you cannot cross (unless you blunder in), a raised drawbridge
      if (L.liquid(nx, ny) && L.canStep(p.x, p.y, dx, dy, false, FLYING) && !p.trapped && !p.held) return this.wade(nx, ny);
      if (p.conf > 0) { this.msg(L.tile(nx, ny) === TREE ? "You walk into a tree." : L.tile(nx, ny) === BARS ? "You walk into the iron bars." : "You stumble into the rock."); return true; }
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
    if (!this.has("levitation") && !p.steed) this.wipeEngraving(p.x, p.y, rnd(5)); // walking off a word scuffs it
    this.emit({ t: "move", who: "P", from: [p.x, p.y], to: [nx, ny] });
    p.x = nx; p.y = ny;
    this.rideStep();
    const trap = this.trapAt(nx, ny);
    if (trap) { const l0 = this.level; this.springTrap(trap); if (this.over || this.level !== l0) return true; }
    if (L.portal && L.portal.x === nx && L.portal.y === ny) return this.enterPortal();
    this.arrive();
    return true;
  }

  // Walking into a shut door opens it; a locked one is kicked on the second try.
  bumpDoor(x, y) {
    const L = this.level, p = this.p, k = L.idx(x, y);
    if (p.trapped > 0) { p.trapped--; this.msg("You are still stuck."); return true; }
    if (L.doors[k] === D_CLOSED) {
      if (this.rnl(20) < Math.floor((this.stat("str") + this.stat("dex") + this.stat("con")) / 3) && !(this.has("fumble") && rn(2))) { this.msg("The door opens."); if (this.doorTrapped(x, y)) this.doorBoom(x, y); else { L.doors[k] = D_OPEN; this.emit({ t: "door", x, y, kind: "open" }); } }
      else { this.msg("The door resists!"); this.emit({ t: "door", x, y, kind: "stuck" }); }
      this.updateFOV();
      return true;
    }
    if (p.kickAt !== k) { p.kickAt = k; this.msg("This door is locked. Walk into it again to kick it."); return false; }
    return this.kickDoor(x, y);
  }
  kickDoor(x, y) {
    const L = this.level, p = this.p, k = L.idx(x, y);
    // NetHack's dokick(): rnl(35) against the mean of St, Dx and Co (and Dx again for trained feet)
    const martial = this.has("kick") || this.skillMax("martial") > 0;
    const avg = Math.floor((this.stat("str") + this.stat("dex") + this.stat("con")) / 3) + (martial ? this.stat("dex") : 0);
    if (this.has("levitation")) { this.msg("You flail in the air but can't kick with any force."); return true; }
    if (this.rnl(35) < avg && this.doorTrapped(x, y)) { this.msg("You kick the door."); p.kickAt = -1; this.doorBoom(x, y); return true; }
    if (this.rnl(35) < avg) {
      L.doors[k] = rand() < 0.5 ? D_BROKEN : D_OPEN;
      this.msg(L.doors[k] === D_BROKEN ? "WHAMM! The door crashes open!" : "WHAMM! The lock breaks and the door swings open!");
      this.emit({ t: "door", x, y, kind: "break" });
      p.kickAt = -1;
      this.shopDoorBroken?.(x, y);
    } else { this.msg("WHAMM!"); this.emit({ t: "door", x, y, kind: "kick" }); }
    this.updateFOV();
    return true;
  }
  // Close an open door next to you.
  close() {
    const L = this.level, p = this.p;
    for (const [dx, dy] of DIR8) {
      const x = p.x + dx, y = p.y + dy;
      if (L.door(x, y) !== D_OPEN) continue;
      if (L.monsterAt(x, y) || L.itemsAt(x, y).length) { this.msg("Something's in the way."); return false; }
      L.doors[L.idx(x, y)] = D_CLOSED; this.msg("The door closes."); this.emit({ t: "door", x, y, kind: "close" });
      this.updateFOV();
      return true;
    }
    this.msg("There is no open door next to you.");
    return false;
  }

  arrive() {
    const p = this.p, L = this.level;
    this.shopStep();
    const temple = this.inTemple();
    if (temple && !p.inTemple) {
      const own = temple.align === this.char.align;
      this.msg(`"Pilgrim, you enter a sacred place!" (A temple of ${this.godName(temple.align)}, ${temple.align}.)`);
      this.msg(own ? "You experience a sense of peace." : "You have a forbidding feeling...", own ? "good" : "");
      this.msg(`The priest will bless a gift of ${400 * p.lvl} gold (floor card).`, "hint");
    }
    p.inTemple = !!temple;
    if (this.oracleNear() && !p.metOracle) { p.metOracle = true; this.msg("The Oracle sits here among her fountains. She will speak for gold (floor card).", "hint"); }
    const alt = this.altarAt(p.x, p.y);
    if (alt) this.msg(`There is an altar to ${this.godName(alt.align)} (${alt.align}) here. Drop things on it to learn if they are cursed; offer fresh corpses (floor card).`, "hint");
    if (this.sinkAt(p.x, p.y)) this.msg("There is a kitchen sink here. Drink from it, kick it, or drop a ring down the drain (floor card).", "hint");
    if (this.throneAt(p.x, p.y)) this.msg("There is an opulent throne here. Sit on it, if you dare (floor card, or # then S).", "hint");
    this.readEngraving();
    const grave = this.graveAt(p.x, p.y);
    if (grave) this.msg(`There is a grave here. The headstone reads: "${grave.text}"`, "hint");
    if (this.fountainAt(p.x, p.y)) this.msg(this.has("levitation") ? "There is a fountain here, far below you." : "There is a fountain here. Drink from it or dip something into it (floor card).", "hint");
    const g = L.gold.find((o) => o.x === p.x && o.y === p.y);
    if (g) { p.gold += g.amount; L.gold = L.gold.filter((o) => o !== g); this.msg(`You pick up ${g.amount} gold pieces.`, "gold"); this.emit({ t: "gold", amount: g.amount }); }
    for (const fi of L.itemsAt(p.x, p.y)) {
      if (this.has("levitation")) { this.msg(`You see here ${this.itemName(fi.item, true)}. You can't reach the floor while you float.`); continue; }
      if (fi.price || fi.item.def.container) continue; // shop wares and boxes: see the floor card
      if (fi.mine) continue; // what you dropped yourself stays put (take it from the floor card)
      if (fi.item.def.corpse) { this.msg(`There is ${this.itemName(fi.item, true)} here. Click it on the floor card (or F) to eat it.`, "hint"); continue; }
      if (this.burdenAt(this.invWeight() + this.itemWeight(fi.item)) > this.burden()) { this.msg(`You see ${this.itemName(fi.item, true)} here. It would weigh you down; take it from the floor card (G) if you want it.`, "hint"); continue; }
      if (!this.canCarry(fi.item)) { this.msg(`You see ${this.itemName(fi.item, true)} here, but your backpack is full.`, "bad"); continue; }
      if (fi.item.def.id === "scroll of scare monster") continue; // pick it up by hand (it may crumble)
      L.items = L.items.filter((o) => o !== fi);
      const it = this.addToInv(fi.item);
      this.msg(`You pick up ${this.itemName(fi.item, true)}.`);
      if (fi.item.def.cat === "goal") this.crownTaken();
    }
    this.stairsHint();
    this.realmArrive();
  }

  // Waiting a turn also searches the squares around you.
  rest() { this.search(0.3, true); return true; }

  // Stairs up: back to the level above (where that is, is in realm.js). On level 1 they lead
  // out of the dungeon: with the Ember Crown, to the planes.
  ascend() {
    const p = this.p;
    if (this.level.tile(p.x, p.y) !== UPSTAIRS) { this.msg("There are no stairs up here."); return false; }
    const way = this.wayHere();
    if (!way) { this.msg("Daylight shines down the stairs. You will not leave without the Ember Crown.", "hint"); return false; }
    if (p.trapped) { this.msg("You are stuck and cannot climb."); return false; }
    if (this.burden() >= 2) { this.msg("Your load is too heavy to climb the stairs.", "bad"); return false; }
    this.newLevel(way.depth, way.how, way.branch);
    return true;
  }
  descend() {
    if (this.level.tile(this.p.x, this.p.y) === UPSTAIRS) return this.ascend();
    if (this.has("levitation") && this.level.tile(this.p.x, this.p.y) === STAIRS) { this.msg("You are floating high above the stairs."); return false; }
    if (this.level.tile(this.p.x, this.p.y) !== STAIRS) { this.msg("There are no stairs here."); return false; }
    const way = this.wayHere(), loaded = this.burden() >= 1 || this.has("fumble");
    if (!way) { this.msg("The stairs are choked with rubble."); return false; }
    if (this.level.kind === "qhome" && !this.quest.allowed) { this.msg(`The way down is barred to you until the ${this.questInfo().leader} gives you leave.`, "hint"); return false; }
    this.newLevel(way.depth, way.how, way.branch);
    if (loaded && !this.over) { this.msg("You fall down the stairs.", "bad"); this.hurtPlayer(rnd(3), "falling downstairs"); }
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
      case "spellbook": return this.study(it);
      case "tool": return this.apply(it, dir);
      case "goal": if (this.altarAt(this.p.x, this.p.y)) return this.offerCrown(); this.msg("The crown is warm in your hands. It wants an altar, far above."); return false;
    }
    return false;
  }

  drop(uid) {
    const it = this.inv.find((i) => i.uid === uid);
    if (!it) return false;
    if (this.p.face === it && it.buc === "c") { it.bucKnown = true; this.msg(`You can't. Your ${this.baseName(it)} is cursed!`, "bad"); return false; }
    if (it.worn && it.buc === "c") { it.bucKnown = true; this.msg(`You can't. Your ${this.baseName(it)} is cursed!`, "bad"); return false; }
    this.unwearSilently(it);
    this.inv = this.inv.filter((o) => o !== it);
    if (it.def.cat === "ring" && this.sinkAt(this.p.x, this.p.y) && !this.has("levitation") && this.sinkRing(it)) { this.emit({ t: "drop", uid }); return true; }
    const fi = { x: this.p.x, y: this.p.y, item: it, dropped: true, mine: true };
    this.level.items.push(fi);
    if (this.p.face === it) this.takeOffFace(it, true);
    if (this.openBag === it) this.openBag = null;
    it.lit = false;
    // NetHack: an altar shows whether things are blessed or cursed
    if (this.altarAt(this.p.x, this.p.y) && !this.has("levitation") && it.def.cat !== "goal") {
      it.bucKnown = true;
      if (it.buc === "u") this.msg(`${cap(this.itemName(it, true))} ${it.qty > 1 ? "land" : "lands"} on the altar.`);
      else this.msg(`There is ${it.buc === "b" ? "an amber" : "a black"} flash as ${this.itemName(it, true)} ${it.qty > 1 ? "hit" : "hits"} the altar.`, it.buc === "b" ? "good" : "bad");
    }
    if (it.unpaid) { delete it.unpaid; fi.price = this.priceOf(it); this.msg(`You put back ${this.itemName(it, true)}.`); this.emit({ t: "drop", uid }); return true; }
    this.msg(`You drop ${this.itemName(it, true)}.`);
    this.emit({ t: "drop", uid });
    this.sell(fi);
    return true;
  }

  // The equipment slots an item fits in.
  slotsFor(it) {
    const d = it.def;
    if (d.cat === "weapon") return this.canTwoWeapon() && !d.two && !d.launcher ? ["weapon", "shield"] : ["weapon"];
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
      const slots = d.cat === "weapon" ? ["weapon"] : this.slotsFor(it);
      // first free slot, else the first one whose item can come off
      slot = slots.find((s) => !g[s]) || slots.find((s) => g[s].buc !== "c") || slots[0];
    }
    if (this.p.poly && !silent) { const no = this.formRefuses(it, slot); if (no) { this.msg(no); return false; } }
    let old = g[slot];
    if (old?.buc === "c") { old.bucKnown = true; this.msg(`You can't. Your ${this.baseName(old)} is cursed!`, "bad"); return true; }
    // two hands: a two-hander leaves none for a shield or a second weapon, and the other way round
    if (!silent) {
      if (slot === "weapon" && d.two && g.shield) { this.msg(`You cannot wield a two-handed weapon while ${g.shield.def.cat === "weapon" ? "holding a second weapon" : "wearing a shield"}.`); return false; }
      if (slot === "shield" && g.weapon?.def.two) { this.msg(`You cannot ${d.cat === "weapon" ? "hold a second weapon" : "wear a shield"} while wielding a two-handed weapon.`); return false; }
      if (slot === "shield" && d.cat === "weapon") {
        if (!g.weapon || g.weapon.def.launcher) { this.msg("You need a weapon in your main hand first."); return false; }
        if (it.buc === "c") { it.bucKnown = true; this.msg(`Your ${this.baseName(it)} slips from your hand! It is cursed.`, "bad"); return true; }
      }
    }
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
    if (old) this.msg(`You ${old.def.cat === "weapon" ? "put away" : "take off"} the ${this.baseName(old)}.`);
    if (d.cat === "weapon" && slot === "shield") {
      this.msg(`You begin two-weapon combat: ${this.itemName(it, true)} in your other hand.`);
    } else if (d.cat === "weapon") {
      // the off-hand weapon goes back in the pack if the new one needs both hands free
      if (g.shield?.def.cat === "weapon" && d.launcher) { const o = g.shield; g.shield = null; o.worn = null; this.msg(`You put away the ${this.baseName(o)}.`); }
      this.msg(`You wield ${this.itemName(it, true)}.`);
      if (it.buc === "c") { it.bucKnown = true; this.msg(`The ${d.name} welds itself to your hand!`, "bad"); }
    } else if (d.cat === "armor") {
      it.enchKnown = true;
      if (d.autocurse) it.buc = "c";
      this.msg(`You put on ${this.itemName(it, true)}.`);
      if (d.effect === "fumble") { this.identifyType(d.id); this.msg("You feel clumsy.", "bad"); }
      if (d.effect === "dunce") { this.identifyType(d.id); this.msg("You feel giddy.", "bad"); }
      if (d.effect === "telepathy") { this.identifyType(d.id); this.msg("You feel a strange mental acuity.", "good"); }
      if (d.effect === "invis") { this.identifyType(d.id); this.msg(this.has("seeinv") ? "Suddenly you can see right through yourself." : "Suddenly you can't see yourself.", "good"); }
      if (d.effect === "magicres" || d.effect === "reflect" || d.effect === "stealth" || d.effect === "kick" || d.effect === "brilliance") this.identifyType(d.id);
      // NetHack: speed boots are known unless a potion's speed hides the change
      if (d.effect === "speed") { this.msg(`You feel yourself speed up${this.p.intr.includes("speed") ? " a bit more" : ""}.`, "good"); if (!(this.p.fast > 0)) this.identifyType(d.id); }
      // a cloak of displacement shows when you can see your own image
      if (d.effect === "displace" && !(this.p.blind > 0) && !this.has("invis")) { this.identifyType(d.id); this.msg("You feel that monsters have difficulty pinpointing your location.", "good"); }
      if (d.effect === "power") this.identifyType(d.id);
      if (d.effect === "levitation") { this.identifyType(d.id); this.msg("You start to float in the air!"); this.p.trapped = 0; }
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
    // NetHack's Ring_on(): these show themselves when there is a change to notice
    if (e === "adorn" && on && it.ench) { this.identifyType(it.def.id); it.enchKnown = true; }
    if (e === "stealth" && on && !this.p.intr.includes("stealth") && !Object.values(this.gear).some((o) => o && o !== it && o.def.effect === "stealth")) { this.identifyType(it.def.id); this.msg("You walk very quietly.", "good"); }
    if (e === "seeinv" && on && !(this.p.blind > 0) && this.has("invis") && !this.p.intr.includes("seeinv") && !(this.p.tmp?.seeinv > 0)) { this.identifyType(it.def.id); this.msg("Suddenly you are transparent, but there!", "good"); }
    if (e === "strength" && it.ench) { this.identifyType(it.def.id); it.enchKnown = true; this.msg(on ? (it.ench > 0 ? "You feel strong!" : "You feel weak!") : "You feel less strong."); }
    if (e === "levitation") { this.identifyType(it.def.id); this.msg(on ? "You start to float in the air!" : "You float gently to the floor.", on ? "good" : ""); this.p.trapped = 0; }
    if (e === "invis") { this.identifyType(it.def.id); this.msg(on ? (this.has("seeinv") ? "Suddenly you can see right through yourself." : "Suddenly you can't see yourself.") : "Your body seems to fade into view.", on ? "good" : ""); }
    if (e === "aggravate" && on) this.msg("You feel uneasy.");
    if (e === "change" && on) {
      this.identifyType(it.def.id);
      this.char = { ...this.char, gender: this.char.gender === "m" ? "f" : "m" };
      this.msg(`You are suddenly very ${this.char.gender === "f" ? "feminine" : "masculine"}! The amulet disintegrates.`, "bad");
      this.removeOne(it); this.emit({ t: "gear" });
    }
    if (e === "restful" && on) this.msg("You feel drowsy.");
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
    if (["protection", "strength", "levitation", "invis"].includes(it.def.effect)) this.noticeAccessory(it, false);
    if (it.def.effect === "levitation" && !this.has("levitation")) this.arrive();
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
    p.tmp ||= {};
    // NetHack's dopotion(): a potion is learned by drinking it unless its effect could not be
    // told (ident = false). When nothing at all could be noticed (nothing = true) you only
    // have a peculiar feeling.
    let ident = true, nothing = false;
    switch (id) {
      // NetHack's healup(): heal, raise max HP when overhealed, cure sickness and blindness
      case "potion of healing":
        this.heal(dice(6 + 2 * b, 4), b >= 0 ? 1 : 0);
        if (b >= 0) p.blind = 0;
        if (b > 0 && p.sick) { p.sick = 0; this.msg("Your stomach settles.", "good"); }
        this.msg("You feel better.", "good"); break;
      case "potion of extra healing":
        this.heal(dice(6 + 2 * b, 8), b > 0 ? 5 : b === 0 ? 2 : 0);
        p.blind = 0; if (b > 0) p.tmp.halluc = 0;
        if (b >= 0 && p.sick) { p.sick = 0; this.msg("Your stomach settles.", "good"); }
        this.msg("You feel much better.", "good"); break;
      case "potion of full healing":
        this.heal(400, 4 + 4 * b); p.blind = 0; p.tmp.halluc = 0;
        if (b >= 0) p.sick = 0;
        this.msg("You feel completely healed.", "good"); break;
      case "potion of polymorph":
        this.msg("You feel a little strange.");
        this.polyself();
        break;
      case "potion of gain level":
        if (b < 0) {
          // NetHack: a cursed one lifts you up through the ceiling
          if (this.depth > 1) { this.msg("You rise up, through the ceiling!", "bad"); this.newLevel(this.depth - 1, "fall"); }
          else { this.msg("You have an uneasy feeling. You hit your head on the ceiling!", "bad"); this.hurtPlayer(rnd(10), "a cursed potion of gain level"); }
          break;
        }
        this.msg("You feel more experienced.", "good"); this.gainLevel();
        if (b > 0) p.xp = Math.max(p.xp, 0);
        break;
      case "potion of gain ability": {
        if (b < 0) { this.msg("Ulch! That potion tasted foul!"); break; }
        if (b > 0) { let any = false; for (const [k] of ATTRS) any = this.changeAttr(k, 1, false) || any; this.msg(any ? "You feel great all over!" : "You feel strangely unchanged.", "good"); break; }
        const keys = shuffle(ATTRS.map(([k]) => k));
        if (!keys.some((k) => this.changeAttr(k, 1))) this.msg("You're already as fine as you can get.");
        break;
      }
      case "potion of restore ability": {
        if (b < 0) { this.msg("Ulch! This makes you feel mediocre!"); break; }
        let any = false;
        for (const [k] of ATTRS) if (p.attr[k] < p.attrMax[k]) { p.attr[k] = b > 0 ? p.attrMax[k] : Math.min(p.attrMax[k], p.attr[k] + Math.max(1, rnd(3))); any = true; }
        this.msg(any ? "Wow! This makes you feel great!" : "Wow! This makes you feel good!", "good");
        if (any) this.emit({ t: "attr" });
        break;
      }
      case "potion of speed": {
        // already very fast: only your legs feel it, and you learn nothing
        const very = p.fast > 0 || Object.values(this.gear).some((o) => o?.def.effect === "speed");
        if (very) { this.msg("Your legs get new energy.", "good"); ident = false; }
        else this.msg(`You are suddenly moving ${this.has("speed") ? "" : "much "}faster.`, "good");
        p.fast += 100 + 60 * b + rn(10);
        break;
      }
      case "potion of see invisible":
      {
        // it tastes of fruit juice; you learn what it is only if you were invisible to see the change
        const wasInvis = this.has("invis") && !(p.blind > 0);
        ident = false;
        this.msg(b < 0 ? "Yecch! This tastes rotten." : "This tastes like slime mold juice.");
        if (b >= 0) p.blind = 0;
        if (b > 0) { if (!p.intr.includes("seeinv")) p.intr.push("seeinv"); }
        else p.tmp.seeinv = (p.tmp.seeinv || 0) + 750 + rn(100);
        if (wasInvis && !(p.blind > 0)) { this.msg("You can see through yourself, but you are visible!"); ident = true; }
        break;
      }
      case "potion of sickness":
        if (b > 0 || this.poisonRes()) { this.msg("(But in fact it was mildly stale fruit juice.)"); if (b <= 0) this.hurtPlayer(1, "a potion of sickness", true); break; }
        this.msg("Yecch! This stuff tastes like poison.", "bad");
        this.changeAttr("str", b < 0 ? -2 : -1);
        this.hurtPlayer(rnd(10) + (b < 0 ? 5 : 0), "a potion of sickness", true); break;
      case "potion of confusion":
        if (p.conf > 0) nothing = true; else this.msg("Huh, what? Where am I?", "bad");
        p.conf += 16 - 8 * b + rn(7); break;
      case "potion of blindness":
        if (p.blind > 0) nothing = true; else this.msg("Everything goes dark!", "bad");
        p.blind += 40 - 20 * b + rn(40); break;
      // sleeping and paralysis are told by the yawn and the stiffening too
      case "potion of sleeping":
        if (this.has("freeaction") || this.has("sleepres")) this.msg("You yawn.");
        else { p.para += 12 - 6 * b + rn(8); this.msg("You suddenly fall asleep.", "bad"); }
        break;
      case "potion of paralysis":
        if (this.has("freeaction")) this.msg("You stiffen momentarily.");
        else { p.para += 12 - 6 * b + rn(10); this.msg(this.has("levitation") ? "You are motionlessly suspended." : "Your feet are frozen to the floor!", "bad"); }
        break;
      case "potion of booze":
        p.nutrition += 10 * (2 + b);
        if (b >= 0) this.heal(1);
        if (b <= 0) p.conf += dice(3, 8);
        this.msg("Ooph! This tastes like liquid fire!");
        if (b < 0) { p.para += rnd(15); this.msg("You pass out.", "bad"); }
        break;
      case "potion of fruit juice": p.nutrition += 10 * (2 + b); this.msg(b < 0 ? "This tastes like spoiled fruit juice." : "This tastes like fruit juice."); ident = false; break;
      case "potion of water":
        if (b > 0) { this.msg("You feel full of awe.", "good"); p.sick = 0; this.cureLycanthropy(); }
        else if (b < 0) { this.msg("You feel full of dread.", "bad"); if (p.were && !p.poly) this.youWere(); }
        else this.msg("This tastes like water.");
        break;
      case "potion of oil": this.msg(b < 0 ? "This tastes like castor oil." : "That was smooth!"); break;
      case "potion of acid":
        if (p.stoned) { p.stoned = 0; this.msg("You feel more limber.", "good"); }
        this.msg("This burns" + (b < 0 ? " a lot!" : "!"), "bad");
        this.hurtPlayer(dice(b < 0 ? 2 : 1, b > 0 ? 5 : 10), "a potion of acid"); break;
      case "potion of hallucination":
        if (p.tmp.halluc > 0) nothing = true; else this.msg("Oh wow! Everything seems so cosmic!", "bad");
        p.tmp.halluc = (p.tmp.halluc || 0) + 150 - 75 * b + rn(100);
        break;
      case "potion of invisibility":
        // already unseen, or blind: there is nothing to notice
        if (this.has("invis") || p.blind > 0) nothing = true;
        else this.msg(`Gee! All of a sudden, you ${this.has("seeinv") ? "can see right through yourself" : "can't see yourself"}.`, "good");
        if (b > 0) { if (!p.intr.includes("invis")) p.intr.push("invis"); }
        else p.tmp.invis = (p.tmp.invis || 0) + 31 + rn(15);
        if (b < 0) { for (const m of this.level.monsters) { m.asleep = false; m.aware = true; } this.msg("For some reason, you feel your presence is known.", "bad"); }
        break;
      case "potion of levitation":
        if (this.has("levitation")) nothing = true; else this.msg("You start to float in the air!");
        if (b < 0) { this.msg("You hit your head on the ceiling.", "bad"); this.hurtPlayer(rnd(this.gear.helmet ? 2 : 10), "hitting the ceiling"); nothing = false; }
        p.tmp.levitation = (p.tmp.levitation || 0) + (b > 0 ? 250 + rn(50) : 10 + rn(140));
        break;
      case "potion of monster detection":
        if (!this.level.monsters.length) { this.msg("You feel threatened."); ident = false; break; }
        p.tmp.telepathy = Math.max(p.tmp.telepathy || 0, b > 0 ? 21 + rn(40) : 2);
        this.msg("You sense the presence of monsters.", "good"); break;
      case "potion of object detection": {
        const L = this.level;
        if (b < 0 || !L.items.length) { this.msg("You have a strange feeling for a moment, then it passes."); ident = false; break; }
        for (const fi of L.items) { L.seen[L.idx(fi.x, fi.y)] = 1; fi.seen = true; }
        this.msg("You sense the presence of objects.", "good"); this.emit({ t: "map" }); break;
      }
      case "potion of enlightenment":
        if (b < 0) { this.msg("You have an uneasy feeling..."); break; }
        if (b > 0) this.changeAttr("wis", 1);
        this.msg("You feel self-knowledgeable...", "good"); this.enlighten(); break;
    }
    if (nothing) { ident = false; this.msg("You have a peculiar feeling for a moment, then it passes."); }
    if (ident && this.identifyType(id)) this.msg(`(That was ${this.itemName({ ...it, qty: 1 }, true)}.)`, "ident");
  }

  read(it) {
    const p = this.p, L = this.level, id = it.def.id, b = it.buc === "b" ? 1 : it.buc === "c" ? -1 : 0;
    if (p.blind && !this.casting) { this.msg("You can't see to read! The scroll crumbles to dust."); return; }
    if (this.has("dunce") && !this.casting && rand() < 0.5) { this.msg("You can't make out the words. Being a dunce is hard."); return; }
    if (!this.casting) this.breakConduct("illiterate");
    if (id === "scroll of blank paper") { this.identifyType(id); this.msg("This scroll seems to be blank."); return; }
    this.identifyType(id);
    const conf = p.conf > 0;
    switch (id) {
      case "scroll of identify": {
        const unknown = this.identifiable();
        if (conf) { this.msg("You identify this as an identify scroll.", "ident"); break; }
        if (!unknown.length) { this.msg("You feel self-knowledgeable."); break; }
        // NetHack: blessed rn2(5) items (0 = all), uncursed 1 (or rn2(5) one time in five)
        const roll = rn(5);
        const n = b < 0 ? 1 : b > 0 || rand() < 0.2 ? (roll === 0 ? unknown.length : roll) : 1;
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
        if (conf) { this.msg(`Your ${w.def.name} is covered by a shimmering golden shield!`); w.fixed = true; break; }
        // too much magic makes it evaporate
        if (b >= 0 && w.ench > 5 && rand() < 2 / 3) {
          this.msg(`Your ${w.def.name} violently glows blue for a while and then evaporates.`, "bad");
          this.unwearSilently(w); this.inv = this.inv.filter((o) => o !== w); this.emit({ t: "gear" }); break;
        }
        const amt = b < 0 ? -1 : b > 0 && w.ench < 9 ? rnd(Math.max(1, 3 - Math.floor(w.ench / 3))) : 1;
        w.ench += amt; if (b >= 0) w.buc = b > 0 ? "b" : w.buc === "c" ? "u" : w.buc; w.enchKnown = true;
        this.msg(`Your ${w.def.name} glows ${b < 0 ? "black" : "blue"} for ${Math.abs(amt) > 1 ? "a while" : "a moment"}.`, b < 0 ? "bad" : "good");
        this.emit({ t: "glow", color: b < 0 ? 0x202020 : 0x4080ff });
        break;
      }
      case "scroll of enchant armor": {
        const worn = SLOTS_ARMOR.map((s) => this.gear[s]).filter(Boolean);
        if (!worn.length) { this.msg("Your skin glows then fades."); break; }
        const a = pick(worn);
        if (conf) { this.msg(`Your ${a.def.name} is covered by a shimmering gold shield!`); a.fixed = true; break; }
        const limit = /elven/.test(a.def.id) ? 5 : 3;
        if (b >= 0 && a.ench > limit && rn(a.ench) > 0) {
          this.msg(`Your ${a.def.name} violently glows silver for a while, then evaporates.`, "bad");
          this.unwearSilently(a); this.inv = this.inv.filter((o) => o !== a); this.emit({ t: "gear" }); break;
        }
        const amt = b < 0 ? -1 : b > 0 && a.ench < 9 ? rnd(Math.max(1, 3 - Math.floor(a.ench / 3))) : 1;
        a.ench += amt; if (b > 0) a.buc = "b"; else if (b === 0 && a.buc === "c") a.buc = "u"; else if (b < 0) a.buc = "c"; a.enchKnown = true;
        this.msg(`Your ${a.def.name} glows ${b < 0 ? "black" : "silver"} for ${Math.abs(amt) > 1 ? "a while" : "a moment"}.`, b < 0 ? "bad" : "good");
        this.emit({ t: "glow", color: b < 0 ? 0x202020 : 0xe0e8ff });
        break;
      }
      case "scroll of remove curse": {
        const list = b > 0 ? this.inv : this.inv.filter((i) => i.worn);
        if (b < 0) { this.msg("The scroll disintegrates."); break; }
        if (conf) {
          // confused: blesses and curses things at random
          for (const i of list) if (rand() < 0.5) { i.buc = rand() < 0.5 ? "b" : "c"; i.bucKnown = false; }
          this.msg("You feel like you need some help.", "bad"); break;
        }
        // NetHack: uncursing does not tell you which ones were cursed
        for (const i of list) if (i.buc === "c") i.buc = "u";
        if (p.punished) { p.punished = false; this.msg("The iron ball falls off your leg."); }
        this.msg("You feel like someone is helping you.", "good");
        this.emit({ t: "glow", color: 0xffe080 });
        break;
      }
      case "scroll of teleportation":
        // NetHack: confused or cursed, it sends you to a random level
        if (b < 0 || conf) this.levelTeleport();
        else this.teleportPlayer();
        break;
      case "scroll of magic mapping":
        if (conf || b < 0) {
          this.msg(conf ? "Your mind is filled with crazy lines!" : "Unfortunately, you can't grasp the details.", "bad");
          if (conf) p.conf += rnd(4);
          else for (let k = 0; k < L.seen.length; k++) if (rand() < 0.5) L.seen[k] = 1;
          this.emit({ t: "map" }); break;
        }
        this.mapSecretCorridors();
        L.seen.fill(1); for (let k = 0; k < L.seen.length; k++) if (L.tiles[k] === WALL) L.seen[k] = 1;
        this.msg("A map coalesces in your mind!", "good"); this.emit({ t: "map" });
        break;
      case "scroll of fire": {
        if (conf) { this.msg("Oh, look, what a pretty fire in your hands.", "hint"); if (!this.has("fireres")) this.hurtPlayer(1, "a scroll of fire"); break; }
        this.msg("The scroll erupts in a tower of flame!", "bad");
        this.emit({ t: "burst", x: p.x, y: p.y, color: 0xff6020 });
        const fdam = Math.max(1, Math.floor((2 * (3 + rn(3) + 2 * b) + 1) / 3));
        for (const m of L.monsters.filter((m) => m.hp > 0 && cheb(m.x, m.y, p.x, p.y) <= 1)) this.hurtMonster(m, fdam * 2, "burned");
        if (!this.has("fireres")) this.hurtPlayer(fdam, "a scroll of fire"); else this.msg("You are uninjured.");
        break;
      }
      case "scroll of create monster": {
        // NetHack: cursed or confused makes a dozen or more; confused makes acid blobs
        const n = 1 + (b < 0 || conf ? 12 : 0) + (rn(73) === 0 ? rnd(4) : 0);
        const blob = MONSTERS.find((o) => o.n === "acid blob");
        for (let i = 0; i < n; i++) {
          if (conf && blob) { const spot = DIR8.map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => L.open(x, y) && !L.closedDoor(x, y) && !this.occupied(x, y)); if (spot) this.spawnMonster(blob, ...spot); }
          else this.spawnRandomMonster(false, [p.x, p.y]);
        }
        this.msg(n > 1 ? "You hear a lot of things appear around you!" : "You hear something appear next to you!", "bad");
        break;
      }
      case "scroll of scare monster":
        if (conf || b < 0) {
          for (const m of L.monsters) if (m.hp > 0 && this.sees(m.x, m.y)) { m.flee = 0; m.asleep = false; m.aware = true; }
          this.msg("You hear sad wailing close by.", "bad");
        } else {
          for (const m of L.monsters) if (m.hp > 0 && this.sees(m.x, m.y) && !m.peaceful) { m.flee = 20 + rn(10); m.asleep = false; }
          this.msg("You hear maniacal laughter close by.");
        }
        break;
      case "scroll of gold detection": {
        let n = 0;
        if (b < 0 || p.conf) { for (const t of L.traps) { this.discoverTrap(t); n++; } this.msg(n ? "You feel very greedy, and sense traps!" : "You feel very greedy."); break; }
        for (const g of L.gold) { L.seen[L.idx(g.x, g.y)] = 1; g.detected = true; g.seen = true; n++; }
        for (const fi of L.items) if (fi.price || fi.item.def.container) { L.seen[L.idx(fi.x, fi.y)] = 1; fi.seen = true; n++; }
        this.msg(n ? "You feel very greedy, and sense gold!" : "You feel materially poor.", n ? "good" : ""); this.emit({ t: "map" });
        break;
      }
      case "scroll of food detection": {
        let n = 0;
        for (const fi of L.items) if (fi.item.def.cat === "food") { L.seen[L.idx(fi.x, fi.y)] = 1; fi.seen = true; n++; }
        this.msg(n ? "Your nose twitches as you smell food." : "Your nose twitches then starts to tingle."); this.emit({ t: "map" });
        break;
      }
      case "scroll of charging":
        if (p.conf) { p.hp = Math.min(p.maxhp, p.hp + 10); this.msg("You feel charged up!", "good"); break; }
        if (!this.inv.some((i) => i.def.cat === "wand" || (i.def.cat === "ring" && i.def.charged))) { this.msg("This is a charging scroll. You have nothing to charge."); break; }
        if (!this.inv.some((i) => i.def.cat === "wand" || (i.def.cat === "ring" && i.def.charged))) { this.msg("You have a feeling of loss. (Nothing to charge.)"); this.identifyType(id); break; }
        this.pickMode = "charge"; this.chargeBuc = b; this.pendingIdentify = 1;
        this.msg("This is a charging scroll. Choose a wand or ring to charge.", "ident");
        break;
      case "scroll of confuse monster":
        if (b < 0 || conf) {
          // NetHack: cursed (or read while confused) makes your hands glow purple and confuses you
          p.confTouch = 0; p.conf += rnd(100) > 50 ? rnd(10) : 1;
          this.msg("Your hands begin to glow purple. You feel confused.", "bad"); break;
        }
        p.confTouch = (p.confTouch || 0) + (b > 0 ? 2 + rn(8) : 1);
        this.msg("Your hands begin to glow red.", "good");
        break;
      case "scroll of taming": {
        const r = conf ? 5 : 1; // NetHack: the monsters next to you, or within 5 squares when confused
        let n = 0;
        for (const m of L.monsters) if (m.hp > 0 && cheb(m.x, m.y, p.x, p.y) <= r && !m.def.fx?.unique) {
          if (b < 0) { m.peaceful = false; m.aware = true; m.asleep = false; }
          else if (!m.tame && this.tame(m, false)) n++;
        }
        this.msg(b < 0 ? "You feel threatened." : n ? `${n === 1 ? "A monster looks" : n + " monsters look"} at you adoringly. You have ${n === 1 ? "a new pet" : "new pets"}!` : "You feel charismatic.", "good");
        break;
      }
      case "scroll of genocide": {
        const seen = L.monsters.filter((m) => m.hp > 0 && this.sees(m.x, m.y) && !m.def.fx?.unique && !m.shk);
        if (conf && b >= 0) {
          // NetHack: a confused uncursed reading genocides your own kind
          this.msg(`Wiped out all ${this.plural(this.char.race)}.`, "bad");
          if (!this.lifeSave?.()) { this.msg("You feel dead inside.", "bad"); this.die("genocide"); }
          break;
        }
        if (b < 0) {
          const def = pick(this.monsterPool());
          for (let i = 0; i < 4; i++) this.spawnRandomMonster(false, [p.x, p.y]);
          this.msg(`Sent in some ${this.plural(def.n)}.`, "bad");
          break;
        }
        const target = seen.sort((a, c) => cheb(a.x, a.y, p.x, p.y) - cheb(c.x, c.y, p.x, p.y))[0]?.def || pick(this.monsterPool());
        const doomed = b > 0 ? MONSTERS.filter((o) => o.b === target.b && !o.fx?.unique) : [target];
        for (const o of doomed) this.genocided.add(o.n);
        this.breakConduct("genocideless");
        let n = 0;
        for (const m of L.monsters.slice()) if (this.genocided.has(m.def.n) && m.hp > 0) { m.hp = 0; this.emit({ t: "die", who: m.uid, n: m.def.n }); n++; }
        L.monsters = L.monsters.filter((m) => m.hp > 0);
        this.msg(b > 0 ? `Wiped out every creature shaped like ${/^[aeiou]/.test(target.n) ? "an" : "a"} ${target.n}.` : `Wiped out all ${this.plural(target.n)}.`, "good");
        break;
      }
      case "scroll of earth": {
        this.msg("The ceiling rumbles and rocks fall!", "bad");
        this.emit({ t: "trap", x: p.x, y: p.y, sprung: true, kind: "pit" });
        const rock = conf ? "rock" : "boulder";
        if (b >= 0) for (const m of L.monsters.slice()) if (m.hp > 0 && cheb(m.x, m.y, p.x, p.y) === 1) { this.msg(`A ${rock} hits the ${m.def.n}!`); this.hurtMonster(m, conf ? rnd(6) : dice(3, 6), "killed"); }
        if (b <= 0 && conf) { this.msg("A rock hits you on the head!", "bad"); this.hurtPlayer(rnd(this.gear.head ? 2 : 6), "a falling rock"); }
        else if (b <= 0) { const helm = this.gear.head && /iron|helm|pot/.test(this.gear.head.def.id); this.msg(helm ? "A rock bounces off your helmet." : "A rock hits you on the head!", "bad"); this.hurtPlayer(helm ? 2 : dice(2, 6), "a falling rock"); }
        break;
      }
      case "scroll of stinking cloud": {
        const seen = L.monsters.filter((m) => m.hp > 0 && this.sees(m.x, m.y));
        const c = seen.sort((a, d) => cheb(a.x, a.y, p.x, p.y) - cheb(d.x, d.y, p.x, p.y))[0];
        const at = c ? [c.x, c.y] : [p.x, p.y];
        this.msg("A cloud of noxious gas billows out!");
        this.emit({ t: "shatter", at, id: "potion of sickness", look: { hex: 0x80a040 } });
        for (const m of L.monsters.slice()) if (m.hp > 0 && cheb(m.x, m.y, at[0], at[1]) <= 2) { this.hurtMonster(m, dice(2 + (b > 0 ? 2 : 0), 6), "killed"); if (m.hp > 0) m.flee = 6; }
        if (cheb(p.x, p.y, at[0], at[1]) <= 2 && !this.has("breathing")) { this.msg("You cough and choke!", "bad"); this.hurtPlayer(this.poisonRes() ? 1 : rnd(8), "a stinking cloud"); }
        break;
      }
      case "scroll of destroy armor": {
        const worn = SLOTS_ARMOR.map((sl) => this.gear[sl]).filter(Boolean);
        if (!worn.length) { this.msg("Your skin itches."); break; }
        const a = this.gear.cloak || pick(worn);
        if (p.conf) { a.buc = b < 0 ? "c" : "u"; this.msg(`Your ${a.def.name} glows purple for a moment.`); break; }
        // NetHack: a cursed scroll on cursed armor only makes it vibrate (and lose a point); otherwise it is destroyed
        if (b < 0 && a.buc === "c") { a.ench--; a.enchKnown = true; p.stun = (p.stun || 0) + rnd(10); this.msg(`Your ${a.def.name} vibrates. You stagger...`, "bad"); break; }
        a.buc = "u"; this.unwearSilently(a); this.inv = this.inv.filter((o) => o !== a);
        this.msg(`Your ${a.def.name} crumbles and turns to dust!`, "bad"); this.emit({ t: "gear" });
        break;
      }
      case "scroll of amnesia": {
        this.msg("Thinking of Maud you forget everything else.", "bad");
        L.seen.fill(0);
        const forget = [...this.known].filter((k) => UNIDENTIFIED.has(ITEM[k]?.cat) && k !== id);
        for (const k of shuffle(forget).slice(0, b > 0 ? 1 : 3)) this.known.delete(k);
        this.loseSpells();
        this.emit({ t: "map" });
        break;
      }
      case "scroll of punishment":
        if (b > 0 || conf) { this.msg("You feel guilty."); break; }
        p.punished = true;
        this.msg("You are being punished for your misbehavior! A heavy iron ball is chained to your leg.", "bad");
        break;
      case "scroll of light": {
        // NetHack's litroom(): lights (or, cursed, darkens) the room you are in
        const room = L.roomOf[L.idx(p.x, p.y)];
        if (b < 0) {
          if (room >= 0) L.rooms[room].lit = false;
          this.msg("Darkness surrounds you.", "bad"); this.emit({ t: "map" }); break;
        }
        if (room >= 0) L.rooms[room].lit = true;
        this.lightAround();
        this.msg("A lit field surrounds you!", "good");
        this.emit({ t: "burst", x: p.x, y: p.y, color: 0xfff0a0 }); this.emit({ t: "map" });
        break;
      }
    }
  }

  // Items with something left to learn: what they are, curse status or enchantment.
  identifiable() {
    if (this.pickMode === "charge") return this.inv.filter((i) => i.def.cat === "wand" || (i.def.cat === "ring" && i.def.charged));
    if (this.pickMode === "dip") return this.inv.filter((i) => i.def.cat !== "goal");
    if (this.pickMode === "bag") return this.inv.filter((i) => i !== this.openBag && !i.worn && this.p.face !== i && i.def.cat !== "goal");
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
    if (this.pickMode === "dip") { this.pendingIdentify = 0; this.pickMode = "identify"; this.dipFountain(it); this.endTurn(); return true; }
    if (this.pickMode === "bag") { this.pendingIdentify = 0; this.pickMode = "identify"; this.bagPut(it.uid); return true; }
    if (this.pickMode === "charge") {
      this.pendingIdentify = 0; this.pickMode = "identify";
      const b = this.chargeBuc;
      if (it.def.cat === "wand") {
        const n = it.recharged || 0;
        if ((it.def.nodir === "wish" && n > 0) || (n > 0 && n * n * n > rn(343))) {
          this.msg(`Your ${this.baseName(it)} vibrates violently, and explodes!`, "bad");
          this.removeOne(it); this.hurtPlayer(rnd(Math.max(1, (it.charges || 0) * 4)), "an exploding wand"); return true;
        }
        it.recharged = n + 1;
        if (b < 0) { it.charges = 0; this.msg(`Your ${this.baseName(it)} vibrates briefly. It seems empty.`, "bad"); }
        else {
          const lim = it.def.nodir === "wish" ? 3 : it.def.nodir ? 15 : 8;
          const add = b > 0 ? lim - 4 + rn(5) : rnd(lim);
          it.charges = it.charges < add ? add : it.charges + 1;
          if (it.def.nodir === "wish" && it.charges > 3) it.charges = 3;
          this.msg(`Your ${this.baseName(it)} glows ${b > 0 ? "blue" : "white"} for a moment.`, "good");
        }
      } else { it.ench += b < 0 ? -rnd(2) : b > 0 ? rnd(3) : 1; it.enchKnown = true; this.msg(`Your ${this.baseName(it)} spins ${b < 0 ? "counterclockwise" : "clockwise"} for a moment.`, b < 0 ? "bad" : "good"); }
      this.emit({ t: "glow", color: b < 0 ? 0x202020 : 0x4080ff });
      return true;
    }
    this.identifyItem(it);
    this.pendingIdentify--;
    if (!this.identifiable().length) this.pendingIdentify = 0;
    return true;
  }

  // Escape: the scroll picks for you.
  identifyRandom() {
    if (this.pickMode === "dip" || this.pickMode === "bag") { this.pendingIdentify = 0; this.pickMode = "identify"; this.msg("Never mind."); return; }
    if (this.pickMode === "charge") { this.pendingIdentify = 0; this.pickMode = "identify"; this.msg("You feel charged up!", "good"); this.p.hp = Math.min(this.p.maxhp, this.p.hp + 5); return; }
    while (this.pendingIdentify > 0 && this.identifiable().length) this.identifyPick(pick(this.identifiable()).uid);
    this.pendingIdentify = 0;
  }

  eat(it, floor = null) {
    const p = this.p, d = it.def;
    if (d.corpse) { if (p.nutrition > 1800) { this.msg("You're too full to eat it."); if (floor) this.level.items.push(floor); else this.addToInv({ ...it, uid: uidCounter++, qty: 1 }, true); return; } this.eatCorpse(it, floor); return; }
    if (p.nutrition > 1800) { this.msg("You're having a hard time getting all of it down. You stop eating."); this.addToInv({ ...it, uid: uidCounter++, qty: 1 }, true); return; }
    p.nutrition += d.nutrition;
    this.ateConduct(d);
    // NetHack's special foods
    if (d.id === "fortune cookie" && !p.blind) this.breakConduct("illiterate");
    if (d.id === "fortune cookie") this.msg(`This cookie has a scrap of paper inside. It reads: "${pick(FORTUNES)}"`, "hint");
    else if (d.id === "carrot" && p.blind) { p.blind = 0; this.msg("Your vision improves.", "good"); }
    else if (d.id === "tripe ration" && this.char.race !== "orc") { this.msg("Yak - dog food!", "bad"); if (rand() < 0.5) { p.nutrition -= 20; p.conf += rnd(3); this.msg("You feel a bit queasy.", "bad"); } }
    else if (d.id === "eucalyptus leaf" && p.sick) { p.sick = 0; this.msg("You feel better.", "good"); }
    else if (d.id === "sprig of wolfsbane") this.cureLycanthropy();
    else if (d.id === "lump of royal jelly") { this.changeAttr("str", 1); this.heal(rnd(20)); this.msg("This lump of royal jelly is delicious!", "good"); }
    else if (d.id === "cream pie") this.msg("What a goofy pie!");
    else if (d.id === "lembas wafer" && this.char.race === "orc") { p.nutrition -= Math.floor(d.nutrition / 4); this.msg("Blecch! This tastes rather bland and boring to you.", "bad"); }
    else if (d.id === "lembas wafer" && this.char.race === "elf") { p.nutrition += Math.floor(d.nutrition / 4); this.msg("This lembas wafer is delicious!"); }
    else if (d.id === "meat stick" || d.id === "K-ration" || d.id === "C-ration") this.msg(`That ${d.name} was surprisingly good!`);
    else this.msg(p.nutrition > 1500 ? `You finish the ${d.name}. You're having a hard time getting it all down.` : `This ${d.name} is delicious!`);
  }

  // Zapping a wand down at the floor.
  zapDown(it) {
    const L = this.level, p = this.p, k = it.def.ray;
    if (k === "dig") {
      this.identifyType(it.def.id);
      if (this.has("levitation")) { this.msg("You can't reach the floor to dig."); return; }
      if (this.graveAt(p.x, p.y)) { this.digUpGrave(this.graveAt(p.x, p.y)); return; }
      if (!this.canDigDown() || L.tile(p.x, p.y) === STAIRS || L.tile(p.x, p.y) === UPSTAIRS || this.shopAt(p.x, p.y)) { this.msg("The floor here is too hard to dig in."); return; }
      this.msg("You dig a hole through the floor. You fall through...");
      this.fallThrough();
      return;
    }
    if (k === "sleep" || k === "death") { this.msg("The bugs on the floor stop moving!"); return; }
    if (k === "fire") { this.msg("You burn the floor."); return; }
    if (k === "cold") { this.msg("A layer of frost covers the floor."); return; }
    if (k === "lightning") { this.identifyType(it.def.id); this.msg("Lightning arcs from the wand. You are blinded by the flash!", "bad"); if (!this.has("shockres")) this.hurtPlayer(rnd(6), "zapping lightning at the floor"); p.blind += rnd(50); return; }
    if (k === "force") { this.msg("Thump!"); return; }
    if (k === "teleport") {
      const here = L.items.filter((fi) => fi.x === p.x && fi.y === p.y && !fi.price);
      for (const fi of here) { const [x, y] = L.randomFloor(() => true); fi.x = x; fi.y = y; }
      this.msg(here.length ? "The objects on the floor vanish!" : "You zap the floor."); return;
    }
    if (k === "poly") {
      // zap_updown(): what lies at your feet, and what is written there
      this.identifyType(it.def.id);
      const e = L.engravings.find((g) => g.x === p.x && g.y === p.y);
      if (e) { e.text = pick(["Elbereth", "Vlad was here", "ad aerarium", "X marks the spot", "They say that hell is other levels", "Beware of the newt", "Owlbear was here", "You won't get it up the steps"]); e.type = "dust"; }
      if (!this.polyPath([[p.x, p.y]]) && !e) this.msg("You zap the floor.");
      return;
    }
    this.msg("You zap the floor.");
  }
  // Zapping a wand at yourself, as in NetHack.
  zapSelf(it) {
    const p = this.p, k = it.def.ray, know = () => this.identifyType(it.def.id);
    const why = `zapped ${this.char?.gender === "f" ? "her" : "him"}self with a ${it.def.name}`;
    switch (k) {
      case "haste":
        know();
        if (!p.intr.includes("speed")) { p.intr.push("speed"); this.msg("You are suddenly moving faster.", "good"); }
        else { p.fast += rnd(20) + 10; this.msg("Your legs get new energy.", "good"); }
        break;
      case "invis":
        know();
        if (!p.intr.includes("invis")) { p.intr.push("invis"); this.msg("Suddenly you can't see yourself.", "good"); }
        else this.msg("You feel rather airy.");
        break;
      case "slow": know(); p.intr = p.intr.filter((e) => e !== "speed"); p.fast = 0; this.msg("You slow down.", "bad"); break;
      case "sleep":
        know();
        if (this.has("sleepres")) this.msg("You don't feel sleepy.");
        else { p.para += 10 + rnd(20); this.msg("The sleep ray hits you! You fall asleep.", "bad"); }
        break;
      case "force": know(); this.msg("You bash yourself!", "bad"); this.hurtPlayer(dice(2, 12), why); break;
      case "magic":
        know();
        if (this.has("magicres")) this.msg("The missiles bounce off!");
        else { this.msg("The missiles hit you!", "bad"); this.hurtPlayer(dice(4, 6), why); }
        break;
      case "fire": case "cold": case "lightning": {
        know();
        const res = { fire: "fireres", cold: "coldres", lightning: "shockres" }[k];
        const say = { fire: "You've set yourself afire!", cold: "You imitate a popsicle!", lightning: "You shock yourself!" }[k];
        if (this.has(res)) this.msg(`${say} But it does not hurt.`);
        else { this.msg(say, "bad"); this.hurtPlayer(dice(6, 6), why); }
        if (k === "lightning" && !p.blind && !this.over) { p.blind += rnd(50); this.msg("You are blinded by the flash!", "bad"); }
        break;
      }
      case "teleport": know(); this.teleportPlayer(); break;
      case "dig": know(); this.msg("You loosen a rock from the ceiling. It falls on your head!", "bad"); this.hurtPlayer(rnd(6) + (this.gear.head ? 0 : 2), why); break;
      case "death":
        know();
        if (this.has("magicres")) this.msg("You seem no deader than before.");
        else { this.msg("You irradiate yourself with pure energy! You die.", "bad"); this.die(why); }
        break;
      case "undead": this.msg("You shudder in dread."); break;
      case "nothing": this.msg("You feel self-knowledgeable... no, nothing happens."); break;
      case "probe": know(); this.msg(`You probe yourself: ${p.hp} of ${p.maxhp} hit points.`); for (const i of this.inv) { i.bucKnown = true; if (i.def.cat === "wand") i.enchKnown = true; } break;
      case "open": if (p.punished) { p.punished = false; this.msg("Your chain quivers for a moment, then falls off.", "good"); } else this.msg("You feel self-knowledgeable... no, nothing happens."); break;
      case "lock": this.msg("Nothing happens."); break;
      case "cancel": this.msg("You are covered in sparkling lights!"); break;
      case "poly": know(); this.polyself(); break;
      default: this.msg("Nothing happens.");
    }
  }
  zap(it, dir) {
    if (!dir && !it.def.nodir) return false;
    const p = this.p;
    let wrested = false;
    if (it.charges <= 0) {
      // NetHack: one chance in 121 to wrest a last charge from an empty wand
      if (rn(121) === 0) { this.msg("You wrest one last charge from the worn-out wand.", "hint"); wrested = true; }
      else { this.msg("Nothing happens.", ""); return true; }
    } else it.charges--;
    if (it.def.nodir) this.zapNodir(it);
    else if (dir[2]) this.zapDown(it);
    else if (dir[0] === 0 && dir[1] === 0) this.zapSelf(it);
    else { if (it.def.ray !== "nothing" && it.def.ray !== "probe" && it.def.ray !== "open" && it.def.ray !== "lock") this.identifyType(it.def.id); this.attacked(); this.ray(p, dir, it.def.ray, "P"); }
    if (wrested) { this.msg("The wand turns to dust.", ""); this.removeOne(it); }
    return true;
  }

  zapNodir(it) {
    const p = this.p, L = this.level;
    switch (it.def.nodir) {
      case "light":
        this.identifyType(it.def.id);
        if (L.roomOf[L.idx(p.x, p.y)] >= 0) L.rooms[L.roomOf[L.idx(p.x, p.y)]].lit = true;
        this.lightAround();
        for (const m of L.monsters) if (m.hp > 0 && cheb(m.x, m.y, p.x, p.y) <= 5 && /bat|gremlin|light/.test(m.def.n)) m.flee = 10;
        this.msg("The cave is lit by a shimmering haze!", "good"); this.emit({ t: "burst", x: p.x, y: p.y, color: 0xfff0a0 }); this.emit({ t: "map" });
        break;
      case "create":
        this.identifyType(it.def.id);
        { const n = rn(23) === 0 ? 2 + rn(6) : 1; for (let i = 0; i < n; i++) this.spawnRandomMonster(false, [p.x, p.y]); this.msg(n > 1 ? "You hear a lot of things appear around you!" : "You hear something appear next to you!", "bad"); }
        break;
      case "enlighten":
        this.identifyType(it.def.id);
        this.msg("You feel self-knowledgeable...", "good"); this.enlighten();
        break;
      case "detect": {
        let n = 0;
        for (const t of L.traps) if (!t.seen && cheb(t.x, t.y, p.x, p.y) <= 10 && L.tile(t.x, t.y) !== WALL) { this.discoverTrap(t); n++; }
        const found = this.findHidden();
        if (n || found) this.identifyType(it.def.id);
        this.msg(found ? "What the walls were hiding stands plain around you!" : n ? "You sense hidden traps around you!" : "You feel nothing in particular.", found || n ? "good" : "");
        break;
      }
      case "wish":
        this.identifyType(it.def.id);
        this.pendingWish = true;
        this.msg("You may wish for an object.", "good");
        break;
    }
  }

  // ------------------------------------------------------------ boxes ----
  placeBox(x, y) {
    const L = this.level, chest = rand() < 1 / 3;
    const box = this.makeItem(ITEM[chest ? "chest" : "large box"], { buc: "u" });
    box.contents = [];
    const n = rn(chest ? 6 : 4); // NetHack: up to 5 things in a chest, 3 in a large box
    for (let i = 0; i < n; i++) box.contents.push(this.randomItem());
    box.gold = rand() < 0.6 ? dice(this.depth + 2, chest ? 30 : 15) : 0;
    box.locked = rand() < (chest ? 0.5 : 0.25);
    box.trap = rand() < 0.08 + this.depth * 0.01 ? pick(["needle", "gas", "shock", "explode", "alarm"]) : null;
    L.items.push({ x, y, item: box });
    return box;
  }
  // Open the box at your feet (forcing the lock with your weapon if need be).
  openBox(uid) {
    const p = this.p, L = this.level;
    if (this.has("levitation")) { this.msg("You can't reach the floor."); return false; }
    const fi = this.floorHere().find((f) => f.item.def.container && (uid == null || f.item.uid === uid));
    if (!fi) { this.msg("There is no box here."); return false; }
    const box = fi.item, name = box.def.name;
    if (box.opened) { this.msg(`The ${name} is empty.`); return false; }
    if (fi.price) { this.msg("You'd better not open the shop's boxes."); return false; }
    if (box.locked) {
      box.lockKnown = true;
      const w = this.gear.weapon;
      if (!w || w.def.launcher || w.def.ammo) { this.msg(`The ${name} is locked. You need a weapon to force it (or kick it: walk away and use a wand of opening).`); box.forceTries = (box.forceTries || 0) + 1; return true; }
      const blade = /dagger|knife|sword|saber|scimitar|katana|athame|tsurugi|axe/.test(w.def.id);
      box.forceTries = (box.forceTries || 0) + 1;
      this.emit({ t: "door", x: p.x, y: p.y, kind: blade ? "lock" : "kick" });
      if (rand() < (blade ? 0.3 : 0.35) + this.dmgBonus() * 0.05) {
        box.locked = false;
        this.msg(blade ? `You pry the ${name} open with your ${this.baseName(w)}.` : `You bash the ${name} open!`);
        if (!blade) { const broke = box.contents.filter((c) => c.def.cat === "potion"); if (broke.length) { box.contents = box.contents.filter((c) => !broke.includes(c)); this.msg(`You hear ${broke.length > 1 ? "bottles" : "a bottle"} shatter inside.`); this.emit({ t: "shatter" }); } }
      } else {
        if (blade && w.ench <= 0 && w.def.id !== "katana" && rand() < 0.05) { this.inv = this.inv.filter((o) => o !== w); this.gear.weapon = null; this.msg(`Your ${this.baseName(w)} snaps!`, "bad"); return true; }
        this.msg(blade ? `You try to pry the lock open with your ${this.baseName(w)}. It holds.` : `WHAMM! The ${name} holds.`);
        return true;
      }
    }
    if (box.trap) { this.boxTrap(box); box.trap = null; if (this.over) return true; }
    box.opened = true;
    this.emit({ t: "box", x: p.x, y: p.y });
    if (box.gold) { p.gold += box.gold; this.msg(`You find ${box.gold} gold pieces.`, "gold"); this.emit({ t: "gold", amount: box.gold }); box.gold = 0; }
    if (!box.contents.length) { if (!box.gold) this.msg(`You open the ${name}. It is empty.`); return true; }
    this.msg(`You open the ${name}: ${box.contents.map((c) => this.itemName(c, true)).join(", ")}.`, "gold");
    for (const c of box.contents) L.items.push({ x: p.x, y: p.y, item: c });
    box.contents = [];
    return true;
  }
  boxTrap(box) {
    const p = this.p;
    this.emit({ t: "trap", kind: box.trap, sprung: true });
    switch (box.trap) {
      case "needle":
        this.msg("A tiny needle pricks your finger!", "bad");
        if (!this.has("poisonres")) { p.hp -= rnd(6); this.msg("The needle was poisoned!", "bad"); this.changeAttr("str", -1); if (p.hp <= 0) this.die("a poisoned needle"); }
        break;
      case "gas": this.msg("A cloud of gas billows out of the box!", "bad"); if (!this.has("sleepres")) { p.para += rnd(4) + 1; this.msg("You fall asleep.", "bad"); } else p.conf += rnd(5); break;
      case "shock": if (this.has("shockres")) this.msg("You feel a mild tingle."); else { p.hp -= dice(4, 4); this.msg("You are jolted by a surge of electricity!", "bad"); if (p.hp <= 0) this.die("a booby-trapped box"); } break;
      case "explode": {
        this.msg("KABOOM!! The box was booby-trapped!", "bad");
        this.emit({ t: "burst", x: p.x, y: p.y, color: 0xff8030 });
        box.contents = box.contents.filter(() => rand() < 0.3);
        p.hp -= dice(6, 4); if (p.hp <= 0) this.die("an exploding chest");
        break;
      }
      case "alarm": this.msg("You hear a loud alarm!", "bad"); for (const m of this.level.monsters) { m.asleep = false; m.mimic = false; } break;
    }
  }

  // ------------------------------------------------------------ shops ----
  static SHK_NAMES = ["Asidonhopo", "Izchak", "Njezjin", "Tsjernigof", "Ostraticky", "Kabalebo", "Enontekis", "Akalapi", "Sipaliwini", "Lebaksi", "Hebiwerie", "Ymla", "Gomel", "Nosalnef", "Tirebolu", "Brienne", "Yelpur", "Kerloch", "Faldan", "Mirosk"];
  static SHOP_TYPES = [
    { name: "general store", cats: null, w: 4 },
    { name: "armor shop", cats: ["armor"], w: 2 },
    { name: "weapon shop", cats: ["weapon"], w: 2 },
    { name: "delicatessen", cats: ["food"], w: 1 },
    { name: "jewelers", cats: ["ring", "amulet"], w: 1 },
    { name: "rare books", cats: ["scroll", "spellbook"], w: 1 },
    { name: "liquor emporium", cats: ["potion"], w: 1 },
    { name: "quality apparel and accessories", cats: ["wand", "armor"], w: 1 },
  ];
  // A room with a single door becomes a shop with a shopkeeper by the door.
  makeShop(only = (r) => !r.special) {
    const L = this.level;
    const doorsOf = (ri) => { const out = []; for (let k = 0; k < L.tiles.length; k++) if (L.tiles[k] === DOOR && L.wallOf[k] === ri) out.push(k); return out; };
    const cands = [];
    L.rooms.forEach((r, ri) => {
      if (r.w * r.h < 6 || r.w * r.h > 48) return;
      const inside = (x, y) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
      if (inside(...L.start) || inside(...L.stairs)) return;
      const ds = doorsOf(ri);
      if (ds.length === 1 && only(r)) cands.push({ r, ri, door: ds[0] });
    });
    if (!cands.length) return;
    const { r, ri, door } = pick(cands);
    const dx0 = door % L.w, dy0 = Math.floor(door / L.w);
    // the tile just inside the door
    let home = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = dx0 + dx, y = dy0 + dy; if (L.roomOf[L.idx(x, y)] === ri) home = [x, y]; }
    if (!home) return;
    const aside = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [home[0] + dx, home[1] + dy]).find(([x, y]) => L.roomOf[L.idx(x, y)] === ri && cheb(x, y, dx0, dy0) === 2 || (L.roomOf[L.idx(x, y)] === ri && cheb(x, y, dx0, dy0) > 1)) || home;
    const type = weighted(Game.SHOP_TYPES.map((t) => ({ ...t, prob: t.w })));
    const shkName = pick(Game.SHK_NAMES);
    const shop = { id: this.levelKey(), room: ri, door: [dx0, dy0], home, aside, name: `${shkName}'s ${type.name}`, shk: shkName, angry: false, dead: false, greeted: false };
    L.shop = shop;
    L.doors[door] = 1; // an open door
    r.lit = true;
    // clear the room
    const inShop = (x, y) => L.roomOf[L.idx(x, y)] === ri;
    L.monsters = L.monsters.filter((m) => !inShop(m.x, m.y));
    L.items = L.items.filter((f) => !inShop(f.x, f.y));
    L.gold = L.gold.filter((g) => !inShop(g.x, g.y));
    L.traps = (L.traps || []).filter((t) => !inShop(t.x, t.y));
    // stock
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (!inShop(x, y) || (x === home[0] && y === home[1]) || (x === aside[0] && y === aside[1])) continue;
      if (rand() < 0.12) continue;
      let it;
      for (let n = 0; n < 30; n++) { it = this.randomItem(); if (!type.cats || type.cats.includes(it.def.cat)) break; }
      if (it.def.cat === "goal") continue;
      L.items.push({ x, y, item: it, price: this.priceOf(it) });
    }
    // the shopkeeper
    const def = { n: "shopkeeper", b: "humanoid", c: 0xc8a060, s: 1.05, lv: 12, sp: 18, ac: 0, at: [4, 4], fx: { weapon: true, hat: true, beard: true }, nocorpse: true };
    const m = this.spawnMonster(def, ...home);
    m.hp = m.maxhp = 60 + this.depth * 10;
    m.peaceful = true; m.shk = true; m.shkName = shkName; m.gold = 300 + this.depth * 150;
    m.asleep = false;
  }
  basePrice(it) {
    const d = it.def;
    if (d.cost) return d.cost;
    switch (d.cat) {
      case "weapon": return d.artifact ? 1500 + d.dmg[0] * d.dmg[1] * 50 : d.launcher ? 60 : d.ammo || d.thrown ? 4 : 10 + d.dmg[0] * d.dmg[1] * 3;
      case "armor": return 10 + d.ac * 20 + (d.effect ? 120 : 0) + (d.scales ? 600 : 0);
      case "ring": return /wish|conflict|free|levitation|regeneration|teleport control/.test(d.id) ? 300 : 150;
      case "amulet": return d.effect === "lifesave" ? 300 : 150;
      case "potion": return /full healing|gain level|gain ability/.test(d.id) ? 300 : /water|booze|fruit/.test(d.id) ? 50 : 100;
      case "scroll": return /genocide|charging/.test(d.id) ? 300 : /identify/.test(d.id) ? 20 : 80;
      case "wand": return /wish/.test(d.id) ? 500 : /death/.test(d.id) ? 500 : /light|nothing/.test(d.id) ? 100 : 175;
      case "food": return Math.max(5, Math.round((d.nutrition || 100) / 20));
      default: return 10;
    }
  }
  // What the shopkeeper asks: more when you look like a tourist, less with a ring of adornment.
  priceOf(it) {
    let p = this.basePrice(it) * (it.qty || 1) + Math.max(0, it.ench) * 10;
    if (this.p.lvl < 3) p *= 1.33;
    const c = this.stat("cha");
    p *= c > 18 ? 0.5 : c === 18 ? 0.67 : c >= 16 ? 0.75 : c <= 5 ? 2 : c <= 7 ? 1.5 : c <= 10 ? 1.33 : 1;
    return Math.max(1, Math.round(p));
  }
  shopAt(x, y) { const s = this.level.shop; return s && this.level.roomOf[this.level.idx(x, y)] === s.room ? s : null; }
  // NetHack's costly_spot(): the shop floor, but not the shopkeeper's post just inside the door.
  // Nothing dropped on that square is bought, sold or charged for.
  costlyAt(x, y) { const s = this.shopAt(x, y); return s && !(s.home[0] === x && s.home[1] === y) ? s : null; }
  shopkeeper() { return this.level.monsters.find((m) => m.shk && m.hp > 0); }
  // He cannot see you invisible, but he senses you, and keeps his door.
  shopBars(m) { return !!m && m.shk && m.peaceful && !this.level.shop?.angry && this.has("invis"); }
  shopAngry(m) { return !m.peaceful || this.level.shop?.angry; }
  unpaid() { return this.inv.filter((i) => i.unpaid); }
  // Sell what you drop in a shop.
  sell(fi) {
    const s = this.costlyAt(fi.x, fi.y), m = this.shopkeeper();
    if (!s || !m || !m.peaceful || s.dead) return;
    const it = fi.item;
    if (it.def.corpse || it.def.container || it.def.cat === "goal" || it.def.relic) { this.msg(`${m.shkName} seems uninterested.`); return; }
    let offer = Math.floor(this.basePrice(it) * (it.qty || 1) / (this.isKnown(it) ? 2 : 3));
    if (it.buc === "c" && it.bucKnown) offer = Math.floor(offer / 2);
    offer = Math.min(offer, m.gold);
    if (offer <= 0) { this.msg(`${m.shkName} cannot pay you at present.`); return; }
    m.gold -= offer; this.p.gold += offer;
    fi.price = this.priceOf(it); fi.dropped = false;
    this.msg(`${m.shkName} gives you ${offer} gold for ${it.qty > 1 ? "your " + this.itemName(it) : "your " + this.baseName(it)}.`, "gold");
    this.emit({ t: "gold", amount: offer });
  }
  // Buy the item at your feet.
  buy(uid) {
    const fi = this.floorHere().find((f) => f.price && (uid == null || f.item.uid === uid));
    const m = this.shopkeeper();
    if (!fi || !m) { this.msg("There is nothing here for sale."); return false; }
    if (!this.canCarry(fi.item)) { this.msg("Your backpack is full.", "bad"); return false; }
    if (this.p.gold < fi.price) { this.msg(`${m.shkName}: "That costs ${fi.price} gold. Come back when you can afford it."`); return false; }
    this.p.gold -= fi.price; m.gold += fi.price;
    this.level.items = this.level.items.filter((o) => o !== fi);
    this.addToInv(fi.item);
    this.msg(`You buy ${this.itemName(fi.item, true)} for ${fi.price} gold. "Thank you for shopping at ${this.level.shop.name}!"`, "gold");
    this.emit({ t: "gold", amount: -fi.price });
    return true;
  }
  // Pay for everything unpaid you carry.
  pay() {
    const m = this.shopkeeper(), list = this.unpaid();
    if (!m) { this.msg("There is nobody here to pay."); return false; }
    if (this.level.shop?.angry || !m.peaceful) {
      const due = 1000 + this.depth * 100;
      if (this.p.gold >= due) { this.p.gold -= due; m.gold += due; m.peaceful = true; this.level.shop.angry = false; this.msg(`You give ${m.shkName} ${due} gold. ${m.shkName} calms down.`); return true; }
      this.msg(`${m.shkName}: "You owe me ${due} gold, thief!"`, "bad"); return false;
    }
    if (!list.length) { this.msg(`You do not owe ${m.shkName} anything.`); return false; }
    const total = list.reduce((s, i) => s + i.unpaid, 0);
    if (this.p.gold < total) {
      // pay what you can, cheapest first
      let paid = 0;
      for (const it of [...list].sort((a, b) => a.unpaid - b.unpaid)) if (this.p.gold >= it.unpaid) { this.p.gold -= it.unpaid; m.gold += it.unpaid; paid++; delete it.unpaid; }
      this.msg(paid ? `You pay for ${paid} of the items. You still owe for ${this.unpaid().length}.` : `You don't have enough gold (${total} owed).`, paid ? "" : "bad");
      return paid > 0;
    }
    this.p.gold -= total; m.gold += total;
    for (const it of list) delete it.unpaid;
    this.msg(`You pay ${total} gold. "Thank you for shopping at ${this.level.shop.name}!"`, "gold");
    this.emit({ t: "gold", amount: -total });
    return true;
  }
  // Greetings when you come in; robbery when you leave without paying.
  shopStep() {
    const s = this.level.shop, p = this.p;
    if (!s || s.dead) return;
    const m = this.shopkeeper(), here = this.shopAt(p.x, p.y);
    // NetHack's u_entered_shop(): told once each time you come to the door unseen
    const atDoor = p.x === s.door[0] && p.y === s.door[1];
    if (atDoor && !s.inside && this.shopBars(m) && !s.sensed) {
      s.sensed = true;
      this.msg(`${m.shkName} senses your presence. "Invisible customers are not welcome!"`);
    } else if (!atDoor && !here) s.sensed = false;
    if (here && !s.inside) {
      s.inside = true;
      if (this.shopBars(m)) this.msg(`${m.shkName} senses your presence. "Invisible customers are not welcome!"`);
      else if (m && m.peaceful) this.msg(`"Hello, ${this.char.name || "adventurer"}! Welcome to ${s.name}!" (Drop or toss things to ${m.shkName} to sell them; B buys, P pays.)`);
    } else if (!here && s.inside) {
      s.inside = false;
      const owed = this.unpaid();
      if (owed.length && m && m.peaceful) {
        const total = owed.reduce((a, i) => a + i.unpaid, 0);
        for (const it of owed) delete it.unpaid;
        this.msg(`You stole ${total} gold worth of merchandise.`, "bad");
        this.angerShopkeeper(m);
        this.callKops();
      } else if (owed.length) for (const it of owed) delete it.unpaid;
    }
  }
  swapWithShopkeeper(m) {
    const p = this.p;
    if (this.shopBars(m)) {
      this.msg(this.shopAt(p.x, p.y)
        ? `${m.shkName} stands fast in the doorway. "Nobody leaves my shop unseen!" (Become visible first.)`
        : `"Invisible customers are not welcome!" ${m.shkName} blocks the doorway.`);
      return;
    }
    if (this.unpaid().length && this.shopAt(p.x, p.y)) {
      const total = this.unpaid().reduce((a, i) => a + i.unpaid, 0);
      this.msg(`${m.shkName}: "Will you please pay the ${total} gold before leaving? (P)"`);
      return;
    }
    const [ox, oy] = [p.x, p.y];
    this.emit({ t: "move", who: m.uid, from: [m.x, m.y], to: [ox, oy] });
    this.emit({ t: "move", who: "P", from: [ox, oy], to: [m.x, m.y] });
    p.x = m.x; p.y = m.y; m.x = ox; m.y = oy;
    this.msg(`You swap places with ${m.shkName}.`);
    this.arrive();
  }
  shopkeeperTurn(m) {
    const s = this.level.shop, p = this.p;
    if (!s) return;
    // stand in front of the door when you carry unpaid goods, step aside otherwise
    const owes = this.unpaid().length && this.shopAt(p.x, p.y);
    const near = this.shopAt(p.x, p.y) || cheb(p.x, p.y, ...s.door) <= 2;
    const bars = this.shopBars(m);
    const want = owes || bars ? s.home : near ? s.aside : s.home;
    // when you hang back, the shopkeeper does not stand where you could shoot or zap him
    // he can only dodge what he sees: invisible, you can sneak into a line with him
    const seesYou = !this.has("invis") || m.def.fx?.seeinv;
    if (!owes && !seesYou && !bars) return;
    // NetHack's shk_move(): with a bill he keeps his post by the door, but while you stand more
    // than two squares from it (distu > 8) he still steps out of your line of fire, staying close
    const hx = p.x - s.home[0], hy = p.y - s.home[1], far = hx * hx + hy * hy > 8;
    if (!bars && (!owes || (far && seesYou)) && cheb(m.x, m.y, p.x, p.y) > 2) {
      const exposed = (x, y) => { const dx = x - p.x, dy = y - p.y; return (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)) && this.clearLine(p.x, p.y, x, y); };
      const opts = [[m.x, m.y], ...DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([nx, ny]) => this.level.canStep(m.x, m.y, nx - m.x, ny - m.y) && !this.occupied(nx, ny) && this.shopAt(nx, ny) && cheb(nx, ny, p.x, p.y) > 1)];
      const score = ([x, y]) => (exposed(x, y) ? 100 : 0) + cheb(x, y, ...want) + (x === m.x && y === m.y ? -0.5 : 0);
      const best = opts.reduce((a, b) => (score(b) < score(a) ? b : a));
      if (best[0] !== m.x || best[1] !== m.y) { this.emit({ t: "move", who: m.uid, from: [m.x, m.y], to: best }); [m.x, m.y] = best; }
      return;
    }
    if (m.x === want[0] && m.y === want[1]) return;
    let best = null, bd = cheb(m.x, m.y, ...want);
    for (const [dx, dy] of DIR8) {
      const nx = m.x + dx, ny = m.y + dy;
      if (!this.level.canStep(m.x, m.y, dx, dy) || this.occupied(nx, ny) || !this.shopAt(nx, ny)) continue;
      const d = cheb(nx, ny, ...want);
      if (d < bd) { bd = d; best = [nx, ny]; }
    }
    if (!best) return;
    this.emit({ t: "move", who: m.uid, from: [m.x, m.y], to: best });
    [m.x, m.y] = best;
  }
  // NetHack's Keystone Kops: a whistle blows and a squad of them appears around the thief.
  callKops() {
    const L = this.level, p = this.p, d = this.depth;
    const squad = [["keystone kop", 4 + rn(4)], ["kop sergeant", 1 + rn(2)], ["kop lieutenant", d >= 4 ? 1 : 0], ["kop kaptain", d >= 7 ? 1 : 0]];
    const free = [];
    for (let r = 1; r <= 4; r++) for (let y = p.y - r; y <= p.y + r; y++) for (let x = p.x - r; x <= p.x + r; x++)
      if (cheb(x, y, p.x, p.y) === r && L.open(x, y) && !L.closedDoor(x, y) && !this.occupied(x, y)) free.push([x, y]);
    let n = 0;
    for (const [name, count] of squad) for (let i = 0; i < count && free.length; i++) {
      const def = MONSTERS.find((m) => m.n === name);
      const k = this.spawnMonster(def, ...free.splice(rn(Math.min(free.length, 8)), 1)[0]);
      k.aware = true; n++;
    }
    if (n) this.msg("An alarm sounds! The Keystone Kops are after you!", "bad");
  }
  angerShopkeeper(m) {
    if (!m.peaceful && this.level.shop?.angry) return;
    m.peaceful = false; m.aware = true; m.asleep = false;
    if (this.level.shop) this.level.shop.angry = true;
    this.msg(`${m.shkName} gets angry! "You thief!"`, "bad");
  }
  shopDoorBroken(x, y) {
    const s = this.level.shop, m = this.shopkeeper();
    if (!s || s.door[0] !== x || s.door[1] !== y || !m || !m.peaceful) return;
    this.msg(`${m.shkName} shouts: "Who broke my door?! That will be 400 gold!"`, "bad");
    if (this.p.gold >= 400) { this.p.gold -= 400; m.gold += 400; this.msg("You pay for the door."); } else this.angerShopkeeper(m);
  }
  shopkeeperDied(m) {
    const s = this.level.shop, L = this.level;
    if (!s) return;
    s.dead = true;
    for (const f of L.items) if (f.price) delete f.price;
    for (const it of this.inv) delete it.unpaid;
    if (m.gold) L.gold.push({ x: m.x, y: m.y, amount: m.gold });
    this.msg(`${m.shkName}'s shop is yours for the taking.`, "gold");
  }

  // Wands of opening and locking act on the first door (and boxes) on their path.
  doorRay(path, kind) {
    const L = this.level;
    this.emit({ t: "ray", kind: "magic", from: [this.p.x, this.p.y], path: path.slice(0, 1) });
    for (const [x, y] of path) {
      for (const fi of L.itemsAt(x, y)) if (fi.item.def.container && kind === "open" && fi.item.locked) { fi.item.locked = false; this.msg("Klick! A box unlocks."); this.identifyType("wand of opening"); return; }
      if (L.tile(x, y) !== DOOR) continue;
      const k = L.idx(x, y);
      if (kind === "open") {
        if (L.doors[k] === D_LOCKED) { L.doors[k] = D_CLOSED; this.msg("Klick! The door unlocks."); this.identifyType("wand of opening"); this.emit({ t: "door", x, y, kind: "unlock" }); return; }
      } else {
        if (L.monsterAt(x, y) || L.itemsAt(x, y).length || (this.p.x === x && this.p.y === y)) break;
        const was = L.doors[k];
        L.doors[k] = D_LOCKED;
        this.msg(was === D_NONE || was === D_BROKEN ? "A door appears in the doorway and locks itself!" : "Klunk! The door closes and locks.");
        this.identifyType("wand of locking"); this.emit({ t: "door", x, y, kind: "lock" }); this.updateFOV();
        return;
      }
      break;
    }
    this.msg("Nothing seems to happen.");
  }

  // Wishes worth making: the bot takes the first, the wish box offers them all.
  wishOptions() {
    const arts = ARTIFACTS.filter((a) => !this.artifactsMade.has(a.name)).map((a) => a.name);
    return [...(arts.length ? [pick(arts)] : []), "gray dragon scale mail", "silver dragon scale mail", "amulet of life saving", "speed boots", "cloak of magic resistance", "gauntlets of power", "ring of free action", "potion of full healing", "wand of death", "scroll of genocide", "helm of telepathy", "amulet of reflection"];
  }

  // A bolt from (x, y) in direction dir. by: "P" or a monster.
  // A monster's ray that kills another monster (or itself, off a wall) is not your deed:
  // no experience and no judgement for it (NetHack's monkilled(), not xkilled()).
  ray(from, dir, kind, by) {
    const was = this.notMine;
    this.notMine = by !== "P";
    try { return this.rayOut(from, dir, kind, by); } finally { this.notMine = was; }
  }
  rayOut(from, [dx, dy], kind, by) {
    const L = this.level, p = this.p, path = [];
    let x = from.x, y = from.y;
    // NetHack: rays (fire, cold, sleep, death, lightning, magic missile, breath) travel 7-13 squares and bounce off walls
    const bounces = ["magic", "fire", "cold", "lightning", "sleep", "death", "acid", "poison", "disint"].includes(kind);
    // zapped from inside a monster, it goes no further than that
    const inside = by === "P" && p.engulfed ? this.engulfer() : null;
    if (inside && kind === "dig") { this.pierceEngulfer(inside); return; }
    const range = inside ? 0 : kind === "dig" ? 8 : bounces ? 7 + rn(7) : 9;
    const hits = inside ? [inside] : [];
    let bounced = false, reshaped = false, struck = false;
    for (let i = 0; i < range; i++) {
      x += dx; y += dy;
      const solid = (tx, ty) => !L.in(tx, ty) || tx <= 0 || ty <= 0 || tx >= L.w - 1 || ty >= L.h - 1 || L.tile(tx, ty) === WALL || L.tile(tx, ty) === TREE || (L.closedDoor(tx, ty) && kind !== "dig");
      if (bounces && solid(x, y)) {
        // step back and turn: flip the side that hit the wall (both in a corner)
        const bx = x - dx, by2 = y - dy;
        const flipX = dx && solid(bx + dx, by2) , flipY = dy && solid(bx, by2 + dy);
        if (flipX || (!flipY && dx)) dx = -dx;
        if (flipY || (!flipX && dy)) dy = -dy;
        x = bx; y = by2; bounced = true;
        if (L.seen[L.idx(x, y)]) this.msg(`The ${kind === "magic" ? "magic missile" : kind === "death" ? "death ray" : kind === "sleep" ? "sleep ray" : "bolt"} bounces!`);
        continue;
      }
      if (!L.in(x, y) || x <= 0 || y <= 0 || x >= L.w - 1 || y >= L.h - 1) break;
      if ((kind === "open" || kind === "force") && L.tile(x, y) === WALL && L.secret?.[L.idx(x, y)]?.t === "door") {
        // opening magic shows a hidden door for what it is; force goes on to smash it
        this.revealSecret(L.idx(x, y), "wand");
        if (kind === "force") { this.disarmDoor(x, y); L.doors[L.idx(x, y)] = D_BROKEN; if (L.seen[L.idx(x, y)]) this.msg("The door bursts from its hinges!"); this.emit({ t: "door", x, y, kind: "break" }); this.updateFOV(); }
        break;
      }
      if (L.tile(x, y) === WALL || L.tile(x, y) === TREE) {
        if (L.bridge && this.rayOver(x, y, kind)) reshaped = true;
        if (kind === "dig" && L.tile(x, y) === WALL && !this.hardRock(x, y)) { L.tiles[L.idx(x, y)] = CORRIDOR; L.seen[L.idx(x, y)] = 1; path.push([x, y]); continue; }
        if (kind === "dig" && L.seen[L.idx(x, y)]) this.msg(L.tile(x, y) === TREE ? "The tree shudders, but stands." : "The wall glows, then fades. It is too hard to dig.");
        break;
      }
      if (this.rayOver(x, y, kind)) reshaped = true;
      if (L.closedDoor(x, y) && kind !== "open" && kind !== "lock") {
        if (kind === "dig" || kind === "force" || kind === "fire" || kind === "lightning") {
          L.doors[L.idx(x, y)] = D_BROKEN;
          if (L.seen[L.idx(x, y)]) this.msg(kind === "fire" ? "The door is consumed in flames!" : kind === "lightning" ? "The door splinters!" : "The door crashes open!");
          this.emit({ t: "door", x, y, kind: "break" });
          this.updateFOV();
          if (kind !== "dig") { path.push([x, y]); break; }
        } else { path.push([x, y]); break; }
      }
      path.push([x, y]);
      if (kind === "force" && by === "P" && this.forceOver(x, y)) { struck = true; break; }
      const m = L.monsterAt(x, y);
      if (m && (m !== by || bounced) && !hits.includes(m)) hits.push(m);
      if (p.x === x && p.y === y && (by !== "P" || bounced) && !hits.includes("P")) hits.push("P");
      if (kind === "force" && hits.length) break;
    }
    this.emit({ t: "ray", kind, from: [from.x, from.y], path });
    if (reshaped && kind !== "dig") { this.emit({ t: "map" }); this.updateFOV(); }
    if (kind === "dig") { this.msg(path.length ? "You dig a tunnel through the rock." : "You dig a little hole."); this.emit({ t: "map" }); return; }
    const name = { force: "force bolt", magic: "magic missile", fire: "bolt of fire", cold: "bolt of cold", lightning: "bolt of lightning", sleep: "sleep ray", acid: "blast of acid", poison: "blast of poison gas", death: "death ray", disint: "disintegration blast" }[kind] || "ray";
    if (["open", "lock"].includes(kind)) { this.doorRay(path, kind); return; }
    const boost = by === "P" ? Math.max(0, this.intBonus()) + (this.has("brilliance") ? 2 : 0) : 0;
    for (const h of hits) {
      if (h === "P") {
        if (this.has("reflect") && ["magic", "fire", "cold", "lightning", "sleep", "acid", "poison", "death", "poly", "disint"].includes(kind)) {
          this.msg(`The ${name} hits you! But it reflects off you!`, "good");
          if (by !== "P" && by.hp > 0 && ["magic", "fire", "cold", "lightning", "acid", "poison"].includes(kind)) { this.msg(`The ${name} hits the ${by.def.n}!`); this.hurtMonster(by, dice(6, 6), kind === "fire" ? "burned" : "killed"); }
          continue;
        }
        if (this.has("magicres") && ["magic", "death", "poly", "teleport"].includes(kind)) { this.msg(`The ${name} hits you! But you resist the magic.`, "good"); continue; }
        if (kind === "disint") {
          // NetHack: the shield goes first, then cloak and body armor, then you
          if (this.has("disintres")) { this.msg("The disintegration blast hits you! You are not disintegrated.", "good"); continue; }
          const g = this.gear, gone = g.shield ? [g.shield] : g.body || g.cloak ? [g.cloak, g.body].filter(Boolean) : [];
          if (gone.length) {
            for (const a of gone) { this.msg(`The disintegration blast hits you! Your ${a.def.name} crumbles to dust!`, "bad"); this.unwearSilently(a); this.inv = this.inv.filter((o) => o !== a); }
            this.emit({ t: "gear" }); continue;
          }
          this.msg("The disintegration blast hits you! You are disintegrated!", "bad");
          this.die(by === "P" ? "your own disintegration blast" : `disintegrated by a ${by.def.n}'s breath`); return;
        }
        if (kind === "death") { this.msg("The death ray hits you!", "bad"); this.die(by === "P" ? "your own wand of death" : `a ${by.def.n}'s death ray`); return; }
        if (kind === "sleep") {
          if (this.has("sleepres")) this.msg("The sleep ray hits you! You don't feel sleepy.");
          else { p.para += rnd(10); this.msg("The sleep ray hits you! You fall asleep.", "bad"); }
          continue;
        }
        if (kind === "poison" && this.has("breathing")) { this.msg("You hold your breath through the gas."); continue; }
        let dmg = { magic: dice(2, 6), fire: dice(6, 6), cold: dice(6, 6), lightning: dice(6, 6), acid: dice(4, 6), poison: this.poisonRes() ? 0 : dice(3, 6) }[kind] || 0;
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
      if (m.peaceful && by === "P" && !["probe", "nothing", "haste", "invis"].includes(kind)) this.provoke(m);
      switch (kind) {
        case "nothing": break;
        case "probe": this.identifyType("wand of probing"); this.msg(`The ${m.def.n} has ${m.hp} of ${m.maxhp} hit points${m.carries ? ` and carries ${this.itemName(m.carries, true)}` : ""}.`); { const kit = this.monsterKit(m); if (kit) this.msg(`It has ${kit}.`); } break;
        case "undead":
          if (this.mfx(m).undead || /zombie|mummy|lich|ghost|wraith|vampire|Hollow/.test(m.def.n)) { this.msg(`The ${m.def.n} shudders in dread!`); m.flee = 20; this.hurtMonster(m, dice(3, 6) + boost, "killed"); }
          break;
        case "invis": m.invis = true; this.msg(`The ${m.def.n} vanishes from sight!`); break;
        case "haste": m.hasted = true; this.msg(`The ${m.def.n} is moving faster.`); break;
        case "cancel": m.cancelled = true; this.msg(`The ${m.def.n} looks ordinary.`); break;
        case "poly":
          // bhitm(): one in 25 does not live through the change (system shock)
          if (!m.def.fx?.unique && !m.shk && !/^(chameleon|doppelganger|sandestin)$/.test(m.def.n) && !rn(25)) {
            if (this.sees(m.x, m.y)) this.msg(`The ${m.def.n} shudders!`);
            m.noCorpse = true;
            this.hurtMonster(m, m.hp + 999, by === "P" ? "killed" : "dies");
          } else this.polyMonster(m);
          break;
        case "death":
          if (this.mfx(m).undead || /zombie|mummy|lich|ghost|wraith|vampire|Hollow|demon|golem/.test(m.def.n) || m.def.fx?.unique) this.msg(`The ${m.def.n} seems unharmed.`);
          else { this.msg(`The death ray hits the ${m.def.n}.`); this.hurtMonster(m, m.hp + 1, "killed"); }
          break;
        case "acid": case "poison": this.hurtMonster(m, dice(4, 6), "killed"); break;
        case "disint":
          if (m.def.n === "black dragon" || m.def.fx?.unique) this.msg(`The ${m.def.n} is not disintegrated.`);
          else { this.msg(`The ${m.def.n} is disintegrated!`); this.hurtMonster(m, m.hp + 1, "killed"); }
          break;
        case "force": this.msg(`Boing! The force bolt hits the ${m.def.n}.`); this.hurtMonster(m, dice(2, 12) + boost, "killed"); break;
        case "magic": this.msg(`The magic missile hits the ${m.def.n}.`); this.hurtMonster(m, dice(...(by === "P" && this.spellDice || [2, 6])) + boost, "killed"); break;
        case "fire": case "cold": case "lightning":
          this.msg(`The ${name} hits the ${m.def.n}.`); this.hurtMonster(m, dice(...(by === "P" && this.spellDice || [6, 6])) + boost, kind === "fire" ? "burned" : "killed"); break;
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
    // the things the beam passed over are changed too (bhito)
    if (kind === "poly" && by === "P" && !inside && this.polyPath(path)) struck = true;
    if (!hits.length && by === "P" && !struck) {
      this.msg(["force", "sleep", "slow", "teleport", "nothing", "probe", "undead", "invis", "haste", "cancel", "poly", "death"].includes(kind) ? "Nothing seems to happen." : `The ${name} fizzles out against the rock.`);
    }
  }

  // ------------------------------------------------------------ throwing ----
  // Throw one of an item in direction dir. Weapons hurt what they hit; flasks shatter.
  throw(uid, dir) {
    if (!dir) return false;
    const src0 = this.inv.find((i) => i.uid === uid);
    const fired0 = !!(src0?.def.ammo && this.gear.weapon?.def.launcher === src0.def.ammo);
    const shots = src0 ? this.volley(src0, fired0) : 1;
    this.attacked?.();
    const first = this.throwOne(uid, dir);
    if (!first || first === true) return !!first;
    // NetHack's multishot: skill, role and race decide how many fly
    let extra = shots - 1;
    if (extra > 0) this.msg(`You ${first.fired ? "shoot" : "throw"} ${shots} of them.`);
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
    let x = p.x, y = p.y, target = p.engulfed ? this.engulfer() : null;
    for (let i = 0; i < (target ? 0 : range); i++) {
      if (!L.canStep(x, y, dx, dy, false, FLYING)) break;
      x += dx; y += dy; path.push([x, y]);
      const m = L.monsterAt(x, y);
      if (m) { target = m; break; }
    }
    const end = path.length ? path[path.length - 1] : [p.x, p.y];
    // throwing food to a dog, cat or horse makes a friend of it
    if (target && !fired && it.def.cat === "food" && Game.DOMESTIC.includes(target.def.n) && !target.tame) {
      this.msg(`The ${target.def.n} catches ${this.itemName(it, true)} and devours it.`);
      if (target.peaceful && target.shk) return true;
      this.tame(target);
      this.emit({ t: "drop", uid: it.uid });
      return true;
    }
    // a gem thrown to a unicorn is caught, and may bring luck
    if (target && target.def.unicorn && d.gem && !fired && !target.asleep && !(target.sleepT > 0)) {
      this.emit({ t: "throw", uid: it.uid, item: it, from: [p.x, p.y], path, hit: true, shatter: false, fired: false, target: true });
      if (target.tame) { this.msg(`The ${target.def.n} catches and drops ${this.itemName(it, true)}.`); L.items.push({ x: target.x, y: target.y, item: it, dropped: true }); return true; }
      this.msg(`The ${target.def.n} catches ${this.itemName(it, true)}.`);
      this.gemAccept(target, it);
      return true;
    }
    // tossing something to a shopkeeper offers it for sale
    if (target && target.shk && target.peaceful && !fired && this.shopAt(target.x, target.y) && !this.level.shop.dead) {
      this.msg(`${target.shkName} catches ${this.itemName(it, true)}.`);
      const fi = { x: target.x, y: target.y, item: it, dropped: true };
      L.items.push(fi);
      if (it.unpaid) { delete it.unpaid; fi.price = this.priceOf(it); fi.dropped = false; this.msg(`"Thank you for returning that."`); }
      else this.sell(fi);
      this.emit({ t: "drop", uid: it.uid });
      return true;
    }
    this.msg(fired ? `You shoot ${this.itemName(it, true)}.` : `You throw ${this.itemName(it, true)}.`);
    let hit = false;
    if (target) {
      const m = target;
      const w = d.cat === "weapon";
      const tmp = 3 + this.Luck + this.ringBonus("accuracy") + this.hitBonus() + this.mac(m) + p.lvl + (w ? it.ench : 0) + (d.thrown && !d.ammo ? 3 : 0) + (potion ? 4 : 0) + (w && (fired || !d.ammo) ? this.weaponBonus(it)[0] : 0) + this.burdenHit() + (fired ? 4 + bow.ench + (bow.def.bonus || 0) : d.ammo ? -4 : 0) + (m.asleep || m.sleepT ? 2 : 0) - Math.floor(path.length / 3);
      hit = tmp > rnd(20);
      m.aware = true; m.asleep = false;
    }
    // from inside it nothing can miss, and what you throw stays in there (thitmonst, mpickobj)
    const inside = target && p.engulfed === target.uid ? target : null;
    if (inside) hit = true;
    this.emit({ t: "throw", uid: it.uid, item: it, from: [p.x, p.y], path, hit, shatter: potion, fired, target: !!target });
    if (potion) { this.shatter(it, end, hit ? target : null); return true; }
    if (inside && d.cat !== "weapon") {
      this.msg(`${cap(this.itemName(it, true))} vanishes into the ${inside.def.n}'s ${this.swallows(inside) ? "entrails" : "currents"}.`);
      (inside.inv ||= []).push(it);
      this.emit({ t: "drop", uid: it.uid });
      return { fired, target, dir: [dx, dy] };
    }
    if (target && hit) {
      const m = target;
      let dmg;
      if (d.cat === "weapon") {
        if (fired || !d.ammo) this.trainSkill(this.skillOf(it));
        dmg = fired ? dice(...d.dmg) + (d.dmgBonus || 0) + (bow.def.bonus || 0) + it.ench + this.ringBonus("damage") + this.weaponBonus(it)[1]
          : d.ammo ? rnd(2)
          : d.thrown ? dice(...d.dmg) + it.ench + this.ringBonus("damage") + this.dmgBonus() + this.weaponBonus(it)[1] : Math.ceil(dice(...d.dmg) / 2) + it.ench;
      } else dmg = rnd(2);
      this.msg(`The ${this.baseName(it)} hits the ${m.def.n}.`);
      this.hurtMonster(m, Math.max(1, dmg), "killed");
    } else if (target) {
      this.msg(`The ${this.baseName(it)} misses the ${target.def.n}.`);
      this.emit({ t: "miss", who: target.uid });
    }
    if (inside && inside.hp > 0 && p.engulfed === inside.uid) {
      (inside.inv ||= []).push(it);
      this.emit({ t: "drop", uid: it.uid });
      return { fired, target, dir: [dx, dy] };
    }
    // glass breaks where it lands, and a broken mirror is bad luck
    if (d.id === "mirror") {
      this.msg(this.sees(end[0], end[1]) ? "The mirror shatters into a thousand pieces!" : "You hear something shatter!", "bad");
      this.changeLuck(-2);
      this.emit({ t: "drop", uid: it.uid });
      return { fired, target, dir: [dx, dy] };
    }
    // arrows that hit often break
    if (L.liquid(end[0], end[1]) && !d.relic) { if (this.sees(end[0], end[1]) || L.lit[L.idx(end[0], end[1])]) this.msg(L.tile(end[0], end[1]) === WATER ? "It sinks without a trace." : "It burns up in the lava."); this.emit({ t: "drop", uid: it.uid }); }
    else if (!(d.ammo && hit && rand() < 0.35)) L.items.push({ x: end[0], y: end[1], item: it, dropped: true });
    return { fired, target, dir: [dx, dy] };
  }

  // NetHack's gem_accept(): a unicorn takes the stone and is gone. What it thinks of the gift
  // depends on whose side it is on, and on whether you knew what you were giving.
  gemAccept(m, it) {
    const p = this.p, n = m.def.n, buddy = Math.sign(m.def.al || 0) === ALIGN_SIGN[this.char.align], real = !it.def.glass;
    let how = "", keep = true;
    if (this.isKnown(it)) {
      if (!real) keep = false;
      else if (buddy) { how = " gratefully"; this.changeLuck(5); }
      else { how = " hesitatingly"; this.changeLuck(rn(7) - 3); }
    } else if (!real) how = " graciously";
    else if (buddy) { how = " gratefully"; this.changeLuck(1); }
    else { how = " hesitatingly"; this.changeLuck(rn(3) - 1); }
    if (keep) { this.msg(`The ${n}${how} accepts your gift.`, real && buddy ? "good" : ""); this.emit({ t: "drop", uid: it.uid }); }
    else { this.msg(`The ${n} is not interested in your junk.`); this.level.items.push({ x: m.x, y: m.y, item: it, dropped: true }); }
    // and away it goes
    const s = this.level.randomFloor((x, y) => !this.occupied(x, y) && cheb(x, y, p.x, p.y) > 6);
    if (s) { [m.x, m.y] = s; this.emit({ t: "teleport", who: m.uid }); }
  }
  // Enlightenment: you see how you stand with fortune and with your god. The journal keeps it.
  enlighten() {
    this.p.insight = { turn: this.turn, lines: this.insight() };
    this.emit({ t: "journal" });
  }

  // A flask breaks at `at`, splashing monster m (if it hit one); vapours reach the hero nearby.
  shatter(it, at, m, onYou = false) {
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
          case "potion of polymorph": if (!this.polyMonster(m)) seen = false; break;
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
          case "potion of acid": this.msg(`The ${n} is burned by the acid!`); this.hurtMonster(m, dice(b < 0 ? 2 : 1, b > 0 ? 5 : 10), "killed"); break;
          case "potion of paralysis": m.sleepT = 12 + rnd(12); this.msg(`The ${n} is frozen in place!`); break;
          case "potion of invisibility": m.invis = true; this.msg(`The ${n} vanishes!`); break;
          default: this.msg(`The ${n} looks unharmed.`); seen = false;
        }
      }
    } else if (onYou) {
      // NetHack's potionhit() on you: the flask itself, acid if that is what it held, then the fumes
      this.msg("The flask crashes on your head and breaks into shards.", "bad");
      this.hurtPlayer(rnd(2), "a thrown potion");
      if (id === "potion of acid" && p.hp > 0) {
        if (this.has("acidres")) this.msg("This burns a little.");
        else { this.msg("This burns!", "bad"); this.hurtPlayer(dice(b < 0 ? 2 : 1, b > 0 ? 4 : 8), "a potion of acid"); seen = true; }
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
        case "potion of paralysis": if (this.has("freeaction")) this.msg("You stiffen momentarily."); else { p.para += rnd(5); this.msg("Something seems to be holding you.", "bad"); } break;
        case "potion of invisibility": this.msg("For an instant you could see through yourself!"); break;
        case "potion of hallucination": this.msg("You have a momentary vision."); break;
        case "potion of acid": this.msg("You smell something sharp."); break;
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
  heavy(it) { return !!it.def.container || (!!it.def.corpse && it.def.corpse.s > 1.05); }
  // NetHack's max_capacity(): you can lift nothing that would leave you Overloaded.
  canLift(it) { return !it.def.container && this.burdenAt(this.invWeight() + this.itemWeight(it)) < 5; }
  canCarry(it) {
    if (!this.canLift(it)) return false;
    if (this.inv.length < MAX_INV) return true;
    return !it.def.corpse && (STACKS.has(it.def.cat) || it.def.thrown || it.def.stack) && this.inv.some((o) => o.def.id === it.def.id && o.buc === it.buc && o.bucKnown === it.bucKnown && o.ench === it.ench);
  }
  floorHere() { return this.level.itemsAt(this.p.x, this.p.y); }

  // Eat what lies at your feet (a corpse, usually).
  eatFloor(uid) {
    if (this.has("levitation")) { this.msg("You can't reach the floor."); return false; }
    const fi = this.floorHere().find((f) => (uid == null || f.item.uid === uid) && f.item.def.cat === "food");
    if (!fi) { this.msg("There is nothing here to eat."); return false; }
    this.level.items = this.level.items.filter((o) => o !== fi);
    this.emit({ t: "floor" });
    this.eat(fi.item, fi);
    return true;
  }

  // Pick something up from the floor.
  // NetHack: a scroll of scare monster crumbles if it was picked up before or is cursed.
  liftScare(it) {
    if (it.def.id !== "scroll of scare monster") return false;
    if (it.buc === "c" || it.lifted) { this.msg("The scroll turns to dust as you pick it up.", "bad"); return true; }
    if (it.buc === "b") it.buc = "u"; else it.lifted = true;
    return false;
  }
  // Monsters that ignore the scroll of scare monster.
  fearless(m) { return m.shk || m.def.fx?.unique || /human|minotaur|watch|kop|soldier|sergeant|lieutenant|captain|nurse|elf|priest/.test(m.def.n); }
  scaryAt(x, y) { return this.level.itemsAt(x, y).some((fi) => fi.item.def.id === "scroll of scare monster"); }
  pickUp(uid) {
    if (this.has("levitation")) { this.msg("You can't reach the floor."); return false; }
    const fi = this.floorHere().find((f) => uid == null || f.item.uid === uid);
    if (!fi) { this.msg("There is nothing here to pick up."); return false; }
    if (!this.canLift(fi.item)) { this.msg(`There is ${this.itemName(fi.item, true)} here, but it is too heavy for you to lift.${fi.item.def.corpse ? " You could eat it here, though." : ""}`); return false; }
    if (!this.canCarry(fi.item)) { this.msg(`Your knapsack cannot accommodate any more items (${MAX_INV}). Drop something first.`, "bad"); return false; }
    const heavier = this.burdenAt(this.invWeight() + this.itemWeight(fi.item));
    if (heavier > this.burden()) this.msg(`You have ${heavier >= 4 ? "extreme difficulty" : heavier >= 2 ? "much trouble" : "a little trouble"} lifting ${this.itemName(fi.item, true)}.`);
    this.level.items = this.level.items.filter((o) => o !== fi);
    if (!fi.price && this.liftScare(fi.item)) return true;
    if (fi.price) { fi.item.unpaid = fi.price; fi.item.shop = this.level.shop?.id; }
    this.addToInv(fi.item);
    this.msg(`You pick up ${this.itemName(fi.item, true)}${fi.price ? ` (unpaid, ${fi.price} gold)` : ""}.`);
    if (fi.item.def.cat === "goal") this.crownTaken();
    return true;
  }

  eatCorpse(it, floor) {
    const p = this.p, m = it.def.corpse, fx = CORPSE_FX[m.n] || {}, n = m.n;
    this.ateConduct(it.def);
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
    // NetHack's maybe_cannibal(): your own kind (orcs do not mind)
    const kin = race === "dwarf" ? /dwarf/.test(n) : race === "gnome" ? /gnom/.test(n) : race === "elf" ? /elf|elvenking/.test(n) : race === "human" ? !!m.human : false;
    if (kin) {
      this.msg("You cannibal! You will regret this!", "bad");
      if (!p.intr.includes("aggravate")) p.intr.push("aggravate");
      this.changeLuck(-(2 + rn(4)));
    } else this.msg(fx.poison ? `This ${n} corpse tastes terrible!` : `This ${n} corpse tastes ${rand() < 0.5 ? "okay" : "like chicken"}.`);
    if (fx.acid) { this.msg("You have a very bad case of stomach acid.", "bad"); this.hurtPlayer(rnd(10), `an acidic ${n} corpse`, true); this.cureStoning("Your stomach burns."); }
    if (/lizard|newt|gecko/.test(n) && this.p.stoned) this.cureStoning("You feel the stiffness leave you.");
    if (fx.stone) { this.msg(`Tasting ${n} meat was not a good idea.`, "bad"); this.startStoning(`eating a ${n} corpse`); }
    if (fx.poison) {
      if (this.poisonRes()) this.msg("You seem unaffected by the poison.");
      else { this.msg("Ecch — that must have been poisonous!", "bad"); this.hurtPlayer(rnd(12), `a poisonous ${n} corpse`, true); this.changeAttr("str", -rnd(3)); }
    }
    const gift = fx.gift2 && rand() < 0.5 ? fx.gift2 : fx.gift;
    if (gift && rand() < gift[1]) {
      const [g] = gift;
      if (g === "level") { this.msg("You feel that was a smart thing to eat.", "good"); this.gainLevel(); }
      else if (g === "strength") this.changeAttr("str", 1);
      else if (!p.intr.includes(g)) { p.intr.push(g); this.msg(GIFT_TEXT[g][0], "good"); this.emit({ t: "glow", color: 0xffe080 }); }
    }
    if (n === "newt") this.msg("You feel a mild buzz.");
    // the shape-changers pass it on; a mimic's meat makes you play the pile of gold
    if (n === "chameleon" || n === "doppelganger") { this.msg("You feel a change coming over you."); this.polyself(); }
    if (/mimic$/.test(n) && !this.over) { this.msg("You can't resist the temptation to mimic a pile of gold.", "bad"); p.para += n === "giant mimic" ? 50 : n === "large mimic" ? 40 : 20; }
    if (/^were/.test(n)) this.catchLycanthropy(n, true);
  }

  // --------------------------------------------------------------- traps ----
  trapAt(x, y) { return this.level.traps.find((t) => t.x === x && t.y === y); }

  // NetHack's mklev: traps lie in rooms, never in corridors. A room gets one with a 1 in x chance,
  // and then another with the same chance again, where x = 8 - depth / 6 (at least 2).
  placeTraps() {
    const L = this.level, d = this.depth;
    const pool = TRAPS.filter((t) => t.min <= d && !(t.id === "trap door" && !this.canDigDown()));
    const x = Math.max(2, 8 - Math.floor(d / 6));
    for (const r of L.rooms.filter((o) => !o.special && !o.cave)) {
      for (let n = 0; n < 20 && rn(x) === 0; n++) {
        for (let tries = 0; tries < 30; tries++) {
          const tx = r.x + rn(r.w), ty = r.y + rn(r.h);
          if (L.tile(tx, ty) !== FLOOR || cheb(tx, ty, ...L.start) < 2 || this.trapAt(tx, ty)) continue;
          if (L.items.some((it) => it.x === tx && it.y === ty)) continue;
          L.traps.push({ x: tx, y: ty, kind: pick(pool).id, seen: false });
          if (L.traps[L.traps.length - 1].kind === "statue trap") this.armStatueTrap(L.traps[L.traps.length - 1]);
          break;
        }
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
  // Looking for what is hidden next to you. A deliberate search (hard) finds as NetHack's
  // dosearch0() does, with rnl(7): luck helps. The glance you give in passing is much weaker.
  search(chance, hard = false) {
    const p = this.p;
    for (const t of [...this.level.traps]) if (!t.seen && cheb(t.x, t.y, p.x, p.y) <= 1 && (hard ? this.rnl(7) < 2 : rand() < chance && this.rnl(7) < 6)) {
      // a statue trap is found by setting it off
      if (t.kind === "statue trap") this.wakeStatue(t); else this.discoverTrap(t);
    }
    // hidden doors and corridors: only when you search, or with the gift of searching
    if (hard || this.has("searching")) this.findSecrets();
  }

  // The hero steps onto a trap.
  springTrap(t) {
    const p = this.p, wasSeen = t.seen;
    if (t.kind === "statue trap") { this.wakeStatue(t); return; }
    if ((this.has("levitation") || this.flying()) && ["pit", "bear trap", "trap door", "squeaky board", "land mine"].includes(t.kind)) { if (!wasSeen) this.discoverTrap(t, true); this.msg(`You float over the ${t.kind}.`); return; }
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
      case "teleport trap":
        // the one in a closet works once, and knows only one place to send you
        if (t.once) { this.level.traps = this.level.traps.filter((o) => o !== t); if (!this.has("magicres") && this.vaultTele()) break; }
        this.teleportPlayer(); break;
      case "level teleporter":
        if (this.has("magicres")) { this.msg("You feel a wrenching sensation."); break; }
        this.msg("You activate a level teleporter!", "bad"); this.levelTeleport(); break;
      case "trap door":
        this.msg("A trap door opens up under you! You fall through...", "bad");
        this.fallThrough();
        break;
      case "hole":
        this.msg("You fall through the hole!", "bad");
        this.fallThrough();
        break;
      case "polymorph trap":
        // the trap is spent on you, unless your magic resistance turns it aside
        if (this.has("magicres")) { this.msg("You feel momentarily different."); break; }
        this.level.traps = this.level.traps.filter((o) => o !== t);
        this.msg("You feel a change coming over you.");
        this.emit({ t: "map" });
        this.polyself();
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
        this.woundLegs(40 + rn(35));
        p.trapped = 3; p.trapKind = "pit"; t.kind = "pit"; this.knownTraps.add("pit");
        break;
    }
  }

  // A monster steps onto a trap (monsters mostly know where they are).
  monsterTrap(m, t) {
    const L = this.level, seen = this.sees(m.x, m.y), n = m.def.n;
    if (t.kind === "statue trap") return; // only you can wake it
    if (m.def.fx?.fly && (t.kind === "pit" || t.kind === "bear trap" || t.kind === "trap door" || t.kind === "hole" || t.kind === "land mine")) return;
    if (seen) this.discoverTrap(t, true);
    const say = (s, k = "") => { if (seen) this.msg(s, k); };
    switch (t.kind) {
      case "arrow trap": case "dart trap": say(`The ${n} is hit by a${t.kind === "arrow trap" ? "n arrow" : " dart"}!`); this.hurtMonster(m, rnd(6), "killed"); break;
      case "bear trap": say(`The ${n} is caught in a bear trap!`); m.trappedT = 4 + rn(4); break;
      case "pit": say(`The ${n} falls into a pit!`); this.hurtMonster(m, rnd(6), "killed"); m.trappedT = 3 + rn(3); break;
      case "sleeping gas trap": say(`The ${n} falls asleep in a cloud of gas.`); m.sleepT = 6 + rnd(10); break;
      case "teleport trap": { const [x, y] = L.randomFloor((x2, y2) => !this.occupied(x2, y2)); this.emit({ t: "teleport", who: m.uid }); m.x = x; m.y = y; say(`The ${n} vanishes!`); break; }
      // the huge do not fit; the rest come out on the level below (mlevel_tele_trap)
      case "trap door": case "hole": if (msize(m.def) < 4) this.monsterFalls(m, t, seen); break;
      case "level teleporter": this.monsterFalls(m, t, seen); break;
      case "polymorph trap": if (!m.def.fx?.unique && !m.shk && !m.tame) { t.seen = t.seen || !!this.sees(m.x, m.y); this.polyMonster(m); } break;
      case "fire trap": say(`A tower of flame engulfs the ${n}!`); this.hurtMonster(m, dice(2, 4) + 2, "burned"); break;
      case "land mine": say(`KAABLAMM!!! The ${n} triggers a land mine!`, "bad"); this.hurtMonster(m, rnd(16) + 4, "killed"); t.kind = "pit"; break;
      case "squeaky board": say(`A board beneath the ${n} squeaks loudly.`); break;
    }
  }

  // An artifact's special power when it hits. Returns true if it already killed the monster.
  artifactHit(w, m, dmg) {
    const a = w.def.art, n = m.def.n, p = this.p, say = (s, k = "good") => this.msg(s, k);
    switch (a.el) {
      case "cold": if (rand() < 0.5) say(`The ice-cold blade freezes the ${n}!`); break;
      case "fire": if (rand() < 0.5) say(`The fiery blade burns the ${n}!`); break;
      case "shock": say(`Lightning strikes the ${n}!`); this.emit({ t: "zap", kind: "lightning", path: [[m.x, m.y]] }); break;
      case "silver": if (m.def.cls === "demon" || m.def.cls === "undead") { say(`The silver sears the ${n}!`); this.hurtMonster(m, rnd(20), "killed"); if (m.hp <= 0) return true; } break;
      case "drain":
        if (rand() < 0.35) {
          const sap = Math.max(1, Math.floor(dmg / 2));
          m.maxhp = Math.max(1, m.maxhp - sap);
          p.hp = Math.min(p.maxhp, p.hp + sap);
          say(`Stormbringer drinks the ${n}'s life!`);
        }
        break;
      case "magic": {
        const r = rand();
        if (r < 0.15) { m.flee = 10 + rn(10); say(`Magicbane strikes fear into the ${n}!`); }
        else if (r < 0.3) { m.conf = 6 + rn(6); say(`Magicbane confuses the ${n}!`); }
        else if (r < 0.4) { m.sleepT = 2 + rn(3); say(`Magicbane stuns the ${n}!`); }
        break;
      }
      case "behead":
        if (rand() < 0.05 && !["blob", "fungus", "vortex", "elemental", "light", "cube", "eye", "worm"].includes(m.def.b) && !m.def.fx?.unique) {
          say(`The Vorpal Blade decapitates the ${n}!`);
          this.hurtMonster(m, m.hp + 1, "killed");
          return true;
        }
        break;
    }
    return false;
  }

  teleportPlayer() {
    if (this.level.noTele) { this.msg("A mysterious force prevents you from teleporting!"); return; }
    if (this.has("tcontrol") && this.interactive && !this.p.para) {
      this.pendingTeleport = [this.p.x, this.p.y];
      this.msg("Where do you want to be teleported? Move the cursor (or click the map), Enter to go there, Esc for anywhere.", "hint");
      return;
    }
    const [x, y] = this.level.randomFloor((x2, y2) => !this.occupied(x2, y2));
    this.unswallow(); this.p.x = x; this.p.y = y; this.p.held = null;
    this.emit({ t: "teleport", who: "P" });
    this.msg("You feel a wrenching sensation.");
    this.arrive();
  }

  // The spot picked with teleport control (null: anywhere).
  finishTeleport(at) {
    const L = this.level, p = this.p;
    this.pendingTeleport = null;
    if (L.noTele) { this.msg("A mysterious force prevents you from teleporting!"); return; }
    if (at && (!L.open(at[0], at[1]) || L.closedDoor(at[0], at[1]) || (this.occupied(at[0], at[1]) && !(at[0] === p.x && at[1] === p.y)))) { this.msg("Sorry...", "bad"); at = null; }
    const [x, y] = at || L.randomFloor((x2, y2) => !this.occupied(x2, y2));
    this.unswallow(); p.x = x; p.y = y; p.held = null;
    this.emit({ t: "teleport", who: "P" });
    this.msg("You feel a wrenching sensation.");
    this.updateFOV();
    this.arrive();
  }
  // Level teleport (cursed scroll, level teleporter) is in realm.js: you stay in your branch.

  // ------------------------------------------------------------ tools ----
  // Free spots around the hero, nearest first.
  freeSpots(n, x0 = this.p.x, y0 = this.p.y) {
    const L = this.level, out = [];
    for (let r = 1; r <= 5 && out.length < n; r++)
      for (const [dx, dy] of shuffle([...Array((2 * r + 1) ** 2).keys()].map((i) => [(i % (2 * r + 1)) - r, Math.floor(i / (2 * r + 1)) - r])))
        if (out.length < n && Math.max(Math.abs(dx), Math.abs(dy)) === r && L.open(x0 + dx, y0 + dy) && !L.closedDoor(x0 + dx, y0 + dy) && !this.occupied(x0 + dx, y0 + dy) && !out.some(([a, b]) => a === x0 + dx && b === y0 + dy)) out.push([x0 + dx, y0 + dy]);
    return out;
  }
  // Is a hostile monster in sight? (stops digging and lock picking)
  threatened() { return this.level.monsters.some((m) => m.hp > 0 && !m.peaceful && !m.tame && this.sees(m.x, m.y) && !m.mimic && !m.asleep); }

  apply(it, dir) {
    const d = it.def, p = this.p;
    if (d.gem) { this.msg("A stone to sell, or to throw to a unicorn."); return false; }
    if (d.statue) { this.msg("A statue. A pick-axe or a force bolt would break it open."); return false; }
    if (d.id === "rock") { this.msg("A rock. You could throw it."); return false; }
    if (d.bag) { if (this.openBag === it) { this.openBag = null; return false; } return this.openBagFor(it); }
    if (d.tricks) return this.bagOfTricks(it);
    if (d.unlock) return this.pickLock(it);
    if (d.lamp) return this.useLamp(it);
    if (d.face) return this.p.face === it ? this.takeOffFace(it) : this.putOnFace(it);
    if (d.relic || d.id === "wax candle") return this.useRelic(it);
    switch (d.id) {
      case "pick-axe": return this.dig(it, dir);
      case "saddle": return this.saddle(it, dir);
      case "unicorn horn": return this.unicornHorn(it);
      case "mirror": return this.useMirror(it, dir);
      case "stethoscope": return this.listen(it, dir);
      case "magic marker":
        if (!this.inv.some((i) => i.def.id === "scroll of blank paper")) { this.msg("You don't have anything to write on. (You need a scroll of blank paper.)"); return false; }
        if (!this.writable().length) { this.msg("You don't know any scrolls well enough to write them."); return false; }
        this.pendingWrite = it; return false;
      case "tin whistle":
        this.msg("You produce a high whistling sound.");
        for (const m of this.level.monsters) if (m.hp > 0 && (m.x - p.x) ** 2 + (m.y - p.y) ** 2 <= p.lvl * 20) { m.asleep = false; m.aware = true; }
        return true;
      case "magic whistle": {
        this.msg("You produce a strange whistling sound.");
        const pets = this.level.monsters.filter((m) => m.hp > 0 && m.tame);
        let moved = 0;
        for (const m of pets) { const [s] = this.freeSpots(1); if (s && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) > 1) { m.x = s[0]; m.y = s[1]; this.emit({ t: "teleport", who: m.uid }); moved++; } }
        if (moved) this.identifyType(d.id);
        return true;
      }
    }
    return false;
  }

  // ---- bags ----
  openBagFor(it) {
    if (it.def.id === "bag of holding" && it.buc === "c" && it.contents.length) {
      const before = it.contents.length;
      it.contents = it.contents.filter(() => rand() >= 1 / 13);
      if (it.contents.length < before) this.msg("Some of the things in your bag have vanished!", "bad");
    }
    this.openBag = it;
    this.msg(it.contents.length ? `You open the ${this.baseName(it)}.` : `Your ${this.baseName(it)} is empty.`);
    return false;
  }
  bagPut(uid) {
    const bag = this.openBag, it = this.inv.find((i) => i.uid === uid);
    if (!bag || !it) return false;
    if (it === bag) { this.msg("That would be an interesting topological exercise."); return false; }
    if (it.worn || this.p.face === it) { this.msg("You cannot stash something you are wearing."); return false; }
    if (it.def.cat === "goal") { this.msg("You cannot bear to part with the crown."); return false; }
    if (it.unpaid) { this.msg("You had better pay for that first."); return false; }
    // NetHack: a bag of holding (or of tricks, or a wand of cancellation) inside a bag of holding blows up
    if (bag.def.id === "bag of holding" && (it.def.id === "bag of holding" || it.def.tricks || it.def.id === "wand of cancellation")) {
      this.msg(`As you put ${this.itemName(it, true)} inside, you are blasted by a magical explosion!`, "bad");
      this.inv = this.inv.filter((o) => o !== it && o !== bag); this.openBag = null;
      this.identifyType("bag of holding"); this.emit({ t: "glow", color: 0xa040ff });
      this.hurtPlayer(dice(6, 6), "a magical explosion");
      return true;
    }
    const same = (STACKS.has(it.def.cat) || it.def.thrown) && bag.contents.find((o) => o.def.id === it.def.id && o.buc === it.buc && o.bucKnown === it.bucKnown && o.ench === it.ench && !o.diluted === !it.diluted);
    if (!same && bag.contents.length >= bag.def.bag) { this.msg(`Your ${this.baseName(bag)} is full.`); return false; }
    this.inv = this.inv.filter((o) => o !== it); it.lit = false;
    if (same) same.qty += it.qty; else bag.contents.push(it);
    this.msg(`You put ${this.itemName(it, true)} into the ${this.baseName(bag)}.`);
    this.emit({ t: "drop", uid });
    return true;
  }
  bagTake(uid) {
    const bag = this.openBag, it = bag?.contents.find((i) => i.uid === uid);
    if (!it) return false;
    if (!this.canCarry(it)) { this.msg("Your backpack is full."); return false; }
    bag.contents = bag.contents.filter((o) => o !== it);
    const got = this.addToInv(it);
    this.msg(`You take ${this.itemName(it, true)} out of the ${this.baseName(bag)}.`);
    return !!got;
  }
  bagOfTricks(it) {
    this.identifyType("bag of tricks");
    if (it.charges <= 0) { this.msg("Nothing happens."); return true; }
    it.charges--;
    const n = rand() < 1 / 23 ? 2 + rn(6) : 1;
    let made = 0;
    const had = this.level.monsters.length;
    for (let i = 0; i < n; i++) this.spawnRandomMonster(true);
    made = this.level.monsters.length - had;
    this.msg(made ? (made > 1 ? "Lots of monsters come out of the bag!" : "A monster comes out of the bag!") : "Nothing happens.", made ? "bad" : "");
    return true;
  }

  // ---- unlocking: NetHack's chances per turn, as an occupation ----
  pickLock(it) {
    const p = this.p, L = this.level, kind = it.def.unlock, dex = this.stat("dex"), rogue = this.char.role === "rogue" ? 1 : 0;
    const box = this.floorHere().find((f) => f.item.def.container && !f.item.opened);
    const near = DIR8.map(([dx, dy]) => [p.x + dx, p.y + dy]).filter(([x, y]) => L.in(x, y) && L.tile(x, y) === DOOR);
    const locked = near.find(([x, y]) => L.doors[L.idx(x, y)] === D_LOCKED), closed = near.find(([x, y]) => L.doors[L.idx(x, y)] === D_CLOSED);
    let target, lock;
    if (box && box.item.locked) { target = box; lock = false; }
    else if (locked) { target = locked; lock = false; }
    else if (closed && kind !== "card") { target = closed; lock = true; }
    else if (box && kind !== "card") { target = box; lock = true; }
    else { this.msg(kind === "card" ? "You find nothing here to slip open." : "You find no lock here to work on."); return false; }
    const isBox = target === box;
    let ch = isBox ? { card: dex + 20 * rogue, pick: 4 * dex + 25 * rogue, key: 75 + dex }[kind] : { card: 2 * dex + 20 * rogue, pick: 3 * dex + 30 * rogue, key: 70 + dex }[kind];
    if (it.buc === "c") ch = Math.floor(ch / 2);
    const what = isBox ? `the ${box.item.def.name}` : "the door";
    for (let t = 0; t < 50; t++) {
      if (t > 0) { this.endTurn(); if (this.over) return false; if (this.threatened()) { this.msg(`You stop ${lock ? "locking" : "unlocking"} ${what}.`); return true; } }
      if (rn(100) < ch) {
        this.msg(`You succeed in ${lock ? "locking" : kind === "card" || kind === "pick" ? "picking the lock of" : "unlocking"} ${what}.`, "good");
        if (isBox) { box.item.locked = lock; box.item.lockKnown = true; }
        else { const k = L.idx(target[0], target[1]); L.doors[k] = lock ? D_LOCKED : D_CLOSED; this.emit({ t: "door", x: target[0], y: target[1], kind: lock ? "lock" : "unlock" }); }
        return true;
      }
    }
    this.msg(`You give up your attempt at ${lock ? "locking" : "unlocking"} ${what}.`);
    return true;
  }

  // ---- digging (NetHack's dig effort per turn, as an occupation) ----
  dig(it, dir) {
    const p = this.p, L = this.level;
    const down = !dir || dir[2] || (!dir[0] && !dir[1]);
    let tx = p.x, ty = p.y, need = 250;
    if (down) {
      if (this.has("levitation")) { this.msg("You can't reach the floor."); return false; }
      const t = L.tile(p.x, p.y);
      if (t === STAIRS || t === UPSTAIRS) { this.msg("The stairs are too hard to dig in."); return false; }
      if (this.altarAt(p.x, p.y)) { this.msg("The altar is too hard to break apart."); return false; }
      if (this.fountainAt(p.x, p.y)) { this.msg("The fountain is in the way."); return false; }
      if (this.sinkAt(p.x, p.y)) { this.msg("The sink is in the way."); return false; }
      if (this.shopAt(p.x, p.y) && this.shopkeeper()) { this.msg('"Be careful, or you might fall through the floor."'); return false; }
      if (!this.canDigDown()) { this.msg("The floor here is too hard to dig in."); return false; }
    } else {
      tx = p.x + dir[0]; ty = p.y + dir[1]; need = 100;
      const st = this.statuesAt(tx, ty).pop();
      if (st) return this.chipStatue(it, st);
      if (!L.in(tx, ty) || tx <= 0 || ty <= 0 || tx >= L.w - 1 || ty >= L.h - 1) { this.msg("This wall is too hard to dig into."); return true; }
      if (L.tile(tx, ty) !== WALL) { this.msg(L.tile(tx, ty) === TREE ? "You would need an axe for that tree." : `You swing your ${it.def.name} through thin air.`); return true; }
      if (this.hardRock(tx, ty)) { this.msg("This wall is too hard to dig into."); return true; }
    }
    const job = it.digging && it.digging.x === tx && it.digging.y === ty && it.digging.down === !!down ? it.digging : { x: tx, y: ty, down: !!down, effort: 0 };
    it.digging = job;
    this.msg(job.effort ? "You continue digging." : down ? "You dig downward." : "You start digging.");
    for (let t = 0; t < 40; t++) {
      if (t > 0) { this.endTurn(); if (this.over) return false; if (this.threatened()) { this.msg("You stop digging."); return true; } }
      // NetHack: rn1(20, 10) + to-hit and damage bonuses, doubled for dwarves
      let bonus = 10 + rn(20) + this.hitBonus() + this.dmgBonus();
      if (this.char.race === "dwarf") bonus *= 2;
      const before = job.effort;
      job.effort += Math.max(1, bonus);
      if (down && job.effort > 50 && this.graveAt(p.x, p.y)) { it.digging = null; this.digUpGrave(this.graveAt(p.x, p.y)); return true; }
      if (down && before <= 50 && job.effort > 50 && job.effort <= need) this.msg("You dig a pit in the floor.");
      if (job.effort > need) {
        it.digging = null;
        if (down) { this.msg("You dig a hole through the floor... You fall through!"); this.newLevel(this.depth + 1, "fall"); return true; }
        const k = L.idx(tx, ty);
        const roomWall = DIR8.some(([dx, dy]) => L.in(tx + dx, ty + dy) && L.tile(tx + dx, ty + dy) === FLOOR && L.roomOf[L.idx(tx + dx, ty + dy)] >= 0);
        if (roomWall) { L.tiles[k] = DOOR; L.doors[k] = D_NONE; this.msg("You make an opening in the wall."); }
        else { L.tiles[k] = CORRIDOR; this.msg("You succeed in cutting away some rock."); }
        L.seen[k] = 1; this.updateFOV(); this.emit({ t: "map" });
        return true;
      }
    }
    return true;
  }

  // ---- unicorn horn (NetHack 3.6: fixes a random number of troubles) ----
  unicornHorn(it) {
    const p = this.p;
    p.tmp ||= {};
    if (it.buc === "c") {
      switch (rn(4)) {
        case 0: p.conf = (p.conf || 0) + rnd(20); this.msg("You feel somewhat dizzy.", "bad"); break;
        case 1: p.stun = (p.stun || 0) + rnd(20); this.msg("You stagger...", "bad"); break;
        case 2: if (!p.blind) this.msg("A cloud of darkness falls upon you.", "bad"); p.blind = (p.blind || 0) + rnd(20); this.updateFOV(); break;
        default: p.tmp.halluc = (p.tmp.halluc || 0) + rnd(20); this.msg("Oh wow! Everything looks so cosmic!", "bad");
      }
      return true;
    }
    const troubles = [];
    if (p.conf > 0) troubles.push(() => { p.conf = 0; this.msg("You feel less confused now."); });
    if (p.stun > 0) troubles.push(() => { p.stun = 0; this.msg("You feel a bit steadier now."); });
    if (p.blind > 0 && !(p.face && p.face.def.id !== "lenses")) troubles.push(() => { p.blind = 0; this.msg("You can see again."); this.updateFOV(); });
    if (p.tmp.halluc > 0) troubles.push(() => { p.tmp.halluc = 0; this.msg("Everything looks SO boring now."); });
    if (p.sick) troubles.push(() => { p.sick = 0; this.msg("What a relief!"); });
    const n = Math.min(troubles.length, rn(dice(2, it.buc === "b" ? 4 : 2)));
    if (!n) { this.msg("Nothing seems to happen."); return true; }
    for (const fix of shuffle(troubles).slice(0, n)) fix();
    return true;
  }

  // ---- blindfold, towel, lenses ----
  putOnFace(it) {
    const p = this.p;
    if (p.face) { this.msg(`You are already wearing ${this.itemName(p.face, true)}.`); return false; }
    p.face = it;
    if (it.def.id === "lenses") { this.msg("You are now wearing lenses."); return true; }
    this.msg(`You are now wearing ${it.def.id === "towel" ? "a towel around your head" : "a blindfold"}.`);
    if (this.has("telepathy")) this.msg("You sense the minds around you.", "good");
    p.blind = Math.max(p.blind, 2); this.updateFOV();
    return true;
  }
  takeOffFace(it, silent = false) {
    const p = this.p;
    if (!silent && it.buc === "c") { it.bucKnown = true; this.msg(`You can't. Your ${this.baseName(it)} is cursed!`, "bad"); return false; }
    p.face = null;
    if (!silent) this.msg(`You take off ${this.itemName(it, true)}.`);
    if (it.def.id !== "lenses" && p.blind <= 2) { p.blind = 0; if (!silent) this.msg("You can see again."); }
    this.updateFOV();
    return true;
  }

  // ---- lamps: light one (rubbing it as you do), or snuff it ----
  useLamp(it) {
    if (it.lit) { it.lit = false; this.msg(`Your ${this.baseName(it)} is now off.`); this.updateFOV(); return true; }
    if (it.fuel === 0) { this.msg(`This ${this.baseName(it)} has no ${it.def.id === "brass lantern" ? "power" : "oil"}.`); return false; }
    if (it.def.id !== "brass lantern") {
      this.msg(`You rub the ${this.baseName(it)}.`);
      // NetHack: a magic lamp holds a djinni (1 in 3 per rub), then it is an oil lamp
      if (it.def.id === "magic lamp" && rand() < 1 / 3) { this.identifyType("magic lamp"); this.djinni(it.buc); it.def = ITEM["oil lamp"]; it.fuel = 1000 + rn(500); }
      else if (it.def.id === "magic lamp" && rand() < 0.5) this.msg("You see a puff of smoke.");
    }
    it.lit = true;
    this.msg(`Your ${this.baseName(it)} is now on.`);
    this.updateFOV();
    return true;
  }
  djinni(buc) {
    let chance = rn(5);
    if (buc === "b") chance = chance === 4 ? rn(4) : 0; else if (buc === "c") chance = chance === 0 ? rn(4) : 4;
    this.msg("In a cloud of smoke, a djinni emerges!", chance === 4 ? "bad" : "good");
    const def = MONSTERS.find((m) => m.n === "djinni"), [s] = this.freeSpots(1);
    const m = s && def ? this.spawnMonster(def, s[0], s[1]) : null;
    if (m) { m.asleep = false; m.aware = true; }
    const gone = () => { if (m) { this.level.monsters = this.level.monsters.filter((o) => o !== m); this.emit({ t: "die", who: m.uid, n: "djinni", quiet: true }); } };
    switch (chance) {
      case 0: this.msg('"I am in your debt. I will grant one wish!"', "good"); gone(); this.msg("The djinni disappears."); this.pendingWish = true; break;
      case 1: this.msg('"Thank you for freeing me!"', "good"); if (m) this.tame(m, false); break;
      case 2: this.msg('"You freed me!"'); if (m) m.peaceful = true; break;
      case 3: this.msg('"It is about time!"'); gone(); this.msg("The djinni vanishes."); break;
      default: this.msg('"You disturbed me, fool!"', "bad");
    }
  }

  // ---- mirror ----
  useMirror(it, dir) {
    const p = this.p, L = this.level;
    if (!dir || (!dir[0] && !dir[1])) {
      if (this.has("invis") && !this.has("seeinv")) this.msg("You can't see your flat face.");
      else if (p.tmp?.halluc) this.msg("You look groovy today.");
      else this.msg("You look as ugly as ever.");
      return true;
    }
    let m = null;
    for (let i = 1, x = p.x, y = p.y; i <= 6; i++) { x += dir[0]; y += dir[1]; if (!L.open(x, y) || L.closedDoor(x, y)) break; m = L.monsters.find((o) => o.hp > 0 && o.x === x && o.y === y); if (m) break; }
    if (!m || !this.sees(m.x, m.y)) { this.msg("You reflect the empty air."); return true; }
    const n = m.def.n;
    if (m.def.fx?.gaze === "stone" && !(m.blindT > 0)) { this.msg("The gorgon sees her own face in your mirror. Medusa turns to stone!", "good"); this.killMonster(m, "stoned"); }
    else if (n === "floating eye") { m.sleepT = Math.max(m.sleepT || 0, rnd(Math.max(2, m.def.lv * 10))); this.msg("The floating eye is frozen by its reflection.", "good"); }
    else if (/nymph/.test(n)) {
      this.msg(`The ${n} admires herself in your mirror. She takes it!`, "bad");
      this.removeOne(it);
      const [x, y] = L.randomFloor((x2, y2) => !this.occupied(x2, y2)); m.x = x; m.y = y; this.emit({ t: "teleport", who: m.uid });
    } else if (m.def.b !== "humanoid" && !["blob", "fungus", "vortex", "light", "cube", "elemental"].includes(m.def.b) && rand() < 0.8) {
      m.flee = Math.max(m.flee || 0, dice(2, 4)); this.msg(`The ${n} is frightened by its reflection.`);
    } else this.msg(`The ${n} ignores its reflection.`);
    return true;
  }

  // ---- stethoscope: free once a turn ----
  listen(it, dir) {
    const p = this.p, free = it.usedTurn !== this.turn;
    it.usedTurn = this.turn;
    if (!dir || (!dir[0] && !dir[1])) { this.msg(`Status of you: level ${p.lvl}, HP ${p.hp}(${p.maxhp}), AC ${this.ac()}${p.sick ? ", sick" : ""}.`); return !free; }
    const x = p.x + dir[0], y = p.y + dir[1], m = this.level.monsters.find((o) => o.hp > 0 && o.x === x && o.y === y);
    if (!m) { this.msg(this.level.tile(x, y) === WALL ? "You hear nothing special." : "You hear your heart beat."); return !free; }
    if (m.mimic) { m.mimic = false; this.msg(`It's a ${m.def.n}!`); }
    this.msg(`Status of the ${m.def.n} (${m.tame ? "tame" : m.peaceful ? "peaceful" : "hostile"}): level ${this.monLevel(m)}, HP ${m.hp}(${m.maxhp}), AC ${this.mac(m)}${m.asleep ? ", asleep" : ""}.`);
    return !free;
  }

  // ---- magic marker ----
  writable() { return ITEMS.filter((i) => i.cat === "scroll" && i.id !== "scroll of blank paper" && this.known.has(i.id)).map((i) => i.id); }
  inkCost(id) {
    const k = id.replace("scroll of ", "");
    return { light: 8, "gold detection": 8, "food detection": 8, "magic mapping": 8, amnesia: 8, fire: 8, earth: 8, "destroy armor": 10, "create monster": 10, punishment: 10,
      "confuse monster": 12, identify: 14, "enchant armor": 16, "remove curse": 16, "enchant weapon": 16, charging: 16, "scare monster": 20, "stinking cloud": 20, taming: 20, teleportation: 20, genocide: 30 }[k] || 16;
  }
  writeScroll(id) {
    const mk = this.pendingWrite; this.pendingWrite = null;
    const blank = this.inv.find((i) => i.def.id === "scroll of blank paper");
    if (!mk || !blank || !id) return false;
    const base = this.inkCost(id), actual = Math.floor(base / 2) + rn(Math.max(1, Math.floor(base / 2)));
    if (mk.charges < Math.floor(base / 2)) { this.msg("Your marker is too dry to write that!", "bad"); return false; }
    this.breakConduct("illiterate");
    const buc = blank.buc, bk = blank.bucKnown;
    this.removeOne(blank);
    if (mk.charges < actual) { mk.charges = 0; this.msg("Your marker dries out!", "bad"); this.msg("The scroll is now useless and disappears!", "bad"); return true; }
    mk.charges -= actual;
    const s = this.makeItem(ITEM[id], { buc }); s.bucKnown = bk;
    this.addToInv(s);
    this.msg(`You write "${ITEM[id].name.replace("scroll of ", "")}" on the scroll. You now have ${this.itemName(s, true)}.`, "good");
    return true;
  }

  // ----------------------------------------------------------- altars ----
  altarAt(x, y) { return (this.level.altars || []).find((a) => a.x === x && a.y === y); }
  godName(align = this.char.align) { return align === "none" ? "Moloch" : (GODS[this.p.pantheon] || GODS.valkyrie)[ALIGNS.indexOf(align)]; }
  changeLuck(n) { this.p.luck = Math.max(-10, Math.min(10, (this.p.luck || 0) + n)); }

  // ---- luck and your standing with your god (NetHack's Luck, rnl() and u.ualign.record) ----
  // Luck as the dice see it: your own, and three more for a luckstone in the pack (three less
  // for a cursed one).
  get Luck() { const s = this.inv.find((i) => i.def.id === "luckstone"); return (this.p.luck || 0) + (s ? (s.buc === "c" ? -3 : 3) : 0); }
  // NetHack's rnl(): 0..x-1, pushed toward 0 by good luck and toward x-1 by bad.
  rnl(x) {
    let adj = this.Luck;
    if (x <= 15) adj = Math.trunc((Math.abs(adj) + 1) / 3) * Math.sign(adj);
    let i = rn(x);
    if (adj && rn(37 + Math.abs(adj))) i = Math.max(0, Math.min(x - 1, i - adj));
    return i;
  }
  // The real night sky and calendar, as in NetHack: a full moon is lucky, Friday the 13th is not.
  static clock = () => new Date();
  readSky() {
    const now = Game.clock(), diy = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 1)) / 864e5);
    const goldn = ((now.getFullYear() - 1900) % 19) + 1;
    let epact = (11 * goldn + 18) % 30;
    if ((epact === 25 && goldn > 11) || epact === 24) epact++;
    // 0 is the new moon, 4 the full
    this.sky = { moon: Math.floor((((diy + epact) * 6 + 11) % 177) / 22) & 7, friday13: now.getDay() === 5 && now.getDate() === 13 };
  }
  baseLuck() { return (this.sky?.moon === 4 ? 1 : 0) - (this.sky?.friday13 ? 1 : 0); }
  skyOmens() {
    if (this.sky?.moon === 4) this.msg("You are lucky! Full moon tonight.", "good");
    else if (this.sky?.moon === 0) this.msg("Be careful! New moon tonight.");
    if (this.sky?.friday13) this.msg("Watch out! Bad things can happen on Friday the 13th.", "bad");
  }
  // A saved game wakes under tonight's sky, and older saves get what they lack.
  afterLoad() {
    const p = this.p, was = this.baseLuck();
    // things added to the game since the save was made get their looks now
    { const fresh = makeAppearances(); for (const id of Object.keys(fresh)) if (!this.looks[id]) this.looks[id] = fresh[id]; }
    p.alignRec ??= ALIGN_START[this.char.role] ?? 10; p.crowned ??= 0;
    this.readSky();
    p.luck = Math.max(-10, Math.min(10, (p.luck || 0) + this.baseLuck() - was));
    this.skyOmens();
  }
  // Your standing can rise no higher than this: it grows with the length of the game.
  alignLimit() { return 10 + Math.floor(this.turn / 200); }
  adjAlign(n) { const p = this.p; p.alignRec = n < 0 ? p.alignRec + n : Math.max(p.alignRec, Math.min(this.alignLimit(), p.alignRec + n)); }
  // How you stand with your god, in the words of NetHack's enlightenment.
  alignWord() {
    const r = this.p.alignRec;
    return r >= 20 ? "are piously aligned" : r > 13 ? "are devoutly aligned" : r > 8 ? "are fervently aligned" : r > 3 ? "are stridently aligned" : r === 3 ? "are aligned" : r > 0 ? "are haltingly aligned"
      : r === 0 ? "are nominally aligned" : r >= -3 ? "have strayed" : r >= -8 ? "have sinned" : "have transgressed";
  }
  crownTitle() { return ["", "the Hand of Elbereth", "the Envoy of Balance", "the Glory of Arioch"][this.p.crowned || 0]; }
  // What enlightenment shows you about fortune and faith (NetHack's enlightenment()).
  insight() {
    const p = this.p, g = this.godName(), L = this.Luck, out = [];
    out.push(`You ${this.alignWord()}${p.alignRec < 0 ? ` against ${g}` : ` with ${g}`}.`);
    if (p.crowned) out.push(`You are ${this.crownTitle()}.`);
    if (L) out.push(`You are ${Math.abs(L) >= 10 ? "extremely " : Math.abs(L) >= 5 ? "very " : ""}${L < 0 ? "unlucky" : "lucky"}.`);
    const stone = this.inv.find((i) => i.def.id === "luckstone");
    if (p.luck !== this.baseLuck() || stone) {
      const holds = stone && (p.luck > this.baseLuck() ? stone.buc !== "c" : p.luck < this.baseLuck() ? stone.buc !== "b" : stone.buc === "u");
      out.push(`Your ${p.luck < this.baseLuck() ? "bad" : "good"} luck ${holds ? "does not time out" : "times out"}.`);
    }
    if (p.anger) out.push(`${g} is ${p.anger > 6 ? "extremely" : p.anger > 3 ? "very" : ""} angry with you.`.replace("  ", " "));
    else {
      const tr = this.troubles(), soon = tr.major.length ? p.prayTimeout > 200 : tr.minor.length ? p.prayTimeout > 100 : p.prayTimeout > 0;
      out.push(`You can${soon || L < 0 || p.alignRec < 0 ? " not" : ""} safely pray.`);
    }
    return out;
  }
  // NetHack's xkilled(): what your god, and your luck, make of this death.
  judgeKill(m) {
    const p = this.p, d = m.def, mine = ALIGN_SIGN[this.char.align], abs = Math.abs(d.al || 0), co = Math.sign(d.al || 0) === mine;
    if (d.unicorn && co) { this.changeLuck(-5); this.msg("You feel guilty...", "bad"); }
    if (m.tame || m.wasTame) { this.adjAlign(-15); this.changeLuck(-1); this.msg("You hear the shrieks of anguish!", "bad"); return; }
    if (m.leader || m.nemesis) return; // their own reckoning: see onKill()
    const meek = !!(m.shk || m.watch || m.oracle || m.priest); // born peaceful
    const peaceful = !!(m.wasPeaceful || m.peaceful || ((m.shk || m.watch || m.oracle) && !m.moloch));
    if (m.priest && !m.moloch) { const own = this.level.temple?.align === this.char.align; this.adjAlign(own ? -2 : 2); if (own) p.ublessed = 0; }
    else if (m.peaceful) this.adjAlign(meek ? -15 : -5); // struck down without a word of warning
    let malign;
    if (m.moloch) malign = peaceful ? 0 : 20;
    else if (meek) malign = (peaceful ? -3 : 3) * Math.max(5, abs);
    else if (d.hostile) malign = co ? 0 : Math.max(5, abs);
    else if (co) malign = peaceful ? -3 * Math.max(3, abs) : Math.max(3, abs);
    else malign = abs;
    this.adjAlign(malign);
    if (!peaceful) return;
    this.msg("You murderer!", "bad");
    this.changeLuck(-5);
    // to slay one of the human kind in peace costs the law-abiding their mind's eye as well
    if (d.human && this.char.align !== "chaotic" && (this.char.race === "human" || this.char.race === "elf")) {
      if (p.intr.includes("telepathy")) p.intr = p.intr.filter((i) => i !== "telepathy");
      this.changeLuck(-2);
    }
  }
  // NetHack's rnz: a random number around i with a long tail
  rnz(i) {
    let x = i, tmp = 1000 + rn(1000), e = 1;
    const lim = this.p.lvl < 15 ? 5 : Math.floor(this.p.lvl / 3);
    while (e < lim && rn(4) === 0) e++;
    tmp *= e;
    if (rand() < 0.5) x = (x * tmp) / 1000; else x = (x * 1000) / tmp;
    return Math.round(x);
  }
  // What is wrong with you, worst first (NetHack's in_trouble)
  troubles() {
    const p = this.p, g = this.gear, major = [], minor = [];
    if (p.stoned) major.push("stoned");
    if (p.strangle) major.push("strangled");
    if (p.hp < 6 || p.hp * 7 < p.maxhp) major.push("hp");
    if (p.nutrition < HUNGER.weak) major.push("hunger");
    if (p.sick) major.push("sick");
    if (p.were) major.push("lycanthrope");
    if (Object.values(g).some((i) => i && i.buc === "c" && i.def.effect === "levitation")) major.push("levitation");
    if (p.punished) minor.push("punished");
    if (Object.values(g).some((i) => i && i.buc === "c") || (p.face && p.face.buc === "c")) minor.push("cursed");
    if (p.blind > 0 && !(p.face && p.face.def.id !== "lenses")) minor.push("blind");
    if (p.nutrition < HUNGER.hungry && p.nutrition >= HUNGER.weak) minor.push("hungry");
    if (p.conf > 0) minor.push("conf");
    if (p.stun > 0) minor.push("stun");
    if (p.tmp?.halluc > 0) minor.push("halluc");
    return { major, minor };
  }
  fixTrouble(t) {
    const p = this.p, g = this.gear;
    switch (t) {
      case "stoned": p.stoned = 0; this.msg("You feel more limber."); break;
      case "strangled": p.strangle = 0; if (g.amulet?.def.effect === "strangle") { this.inv = this.inv.filter((o) => o !== g.amulet); g.amulet = null; this.emit({ t: "gear" }); this.msg("Your amulet vanishes!"); } else this.msg("You can breathe again."); break;
      case "hp": if (p.maxhp < p.lvl * 5 + 11) p.maxhp += rnd(5); p.hp = p.maxhp; this.msg("You feel much better.", "good"); break;
      case "hunger": case "hungry": p.nutrition = 900; this.msg("Your stomach feels content.", "good"); break;
      case "sick": p.sick = 0; this.msg("You feel better.", "good"); break;
      case "lycanthrope": this.cureLycanthropy(); break;
      case "levitation": case "cursed":
        for (const i of [...Object.values(g), p.face]) if (i && i.buc === "c") { i.buc = "u"; i.bucKnown = true; }
        this.msg("You feel as if someone is helping you.", "good"); this.emit({ t: "gear" }); break;
      case "punished": p.punished = false; this.msg("Your chain disappears."); break;
      case "blind": p.blind = 0; this.msg("Your eyes feel better."); this.updateFOV(); break;
      case "conf": p.conf = 0; this.msg("You feel less confused now."); break;
      case "stun": p.stun = 0; this.msg("You feel a bit steadier now."); break;
      case "halluc": p.tmp.halluc = 0; this.msg("Looks like you are back in Kansas."); break;
    }
  }
  // NetHack's can_pray() and prayer_done().
  pray() {
    const p = this.p, here = !this.has("levitation") && this.altarAt(p.x, p.y);
    const mine = this.char.align, align = here ? here.align : mine, cross = align !== mine, g = this.godName(align);
    this.msg(`You begin praying to ${g}.`);
    this.breakConduct("atheist");
    const tr = this.troubles();
    // how that god sees you: your own as you are, the opposite one as your mirror image
    const alignment = !cross ? p.alignRec : ALIGN_SIGN[mine] && ALIGN_SIGN[align] === -ALIGN_SIGN[mine] ? -p.alignRec : Math.trunc(p.alignRec / 2);
    const hell = ["G", "V", "W"].includes(this.branch);
    let type;
    if (align === "none") type = -2;
    else if (p.anger) type = -1;
    else if (tr.major.length ? p.prayTimeout > 200 : tr.minor.length ? p.prayTimeout > 100 : p.prayTimeout > 0) type = 0;
    else if (this.Luck < 0 || alignment < 0) type = 1;
    else type = cross ? 2 : 3;
    // true to your god, you cannot come to harm while you pray
    if (type === 3 && !hell) this.msg("You are surrounded by a shimmering light.", "good");
    else p.para = Math.max(p.para, 3);
    this.msg("You finish your prayer.");
    // prayed too soon, or to the wrong god over water: the wait grows and your luck sours
    const kick = () => { p.prayTimeout += 250 * (p.crowned ? 2 : 1); this.changeLuck(-3); this.godsUpset(); };
    if (type === -2) { this.waterPrayer(here, false); this.msg(`You feel that ${g} is displeased.`, "bad"); this.changeLuck(-3); p.prayTimeout += 250; return true; }
    if (type === -1) { this.angryGods(); return true; }
    if (hell) {
      this.msg(`Since you are in the underworld, ${this.godName()} can't help you.`);
      if (p.alignRec <= 0 || this.rnl(p.alignRec)) this.angryGods();
      return true;
    }
    if (type === 0) { if (here && cross) this.waterPrayer(here, false); kick(); }
    else if (type === 1) { if (here && cross) this.waterPrayer(here, false); this.angryGods(); }
    else if (type === 2) { if (this.waterPrayer(here, false)) kick(); else this.pleased(here, tr, align); }
    else { if (here) this.waterPrayer(here, true); this.pleased(here, tr, align); }
    return true;
  }
  // Water on the altar is blessed or cursed by the prayer. True if there was any.
  waterPrayer(altar, bless) {
    if (!altar) return false;
    const pots = this.level.itemsAt(altar.x, altar.y).filter((f) => f.item.def.id === "potion of water");
    if (!pots.length) return false;
    for (const f of pots) { f.item.buc = bless ? "b" : "c"; f.item.bucKnown = true; }
    this.msg(`The potion${pots.length > 1 || pots[0].item.qty > 1 ? "s" : ""} on the altar glow${pots.length > 1 || pots[0].item.qty > 1 ? "" : "s"} ${bless ? "light blue" : "black"} for a moment.`, bless ? "good" : "bad");
    return true;
  }
  // NetHack's pleased(): how much your god does for you depends on your luck and your standing.
  pleased(altar, tr, align = this.char.align) {
    const p = this.p, g = this.godName(align);
    this.msg(`You feel that ${g} is ${p.alignRec >= 14 ? "well-pleased" : p.alignRec >= 4 ? "pleased" : "satisfied"}.`, "good");
    // not your own god: the altar's god hears you out, and yours takes note
    if (altar && align !== this.char.align) { this.adjAlign(-1); return; }
    if (p.alignRec < 2 && !tr.major.length) this.adjAlign(1);
    let pat = false;
    const fixAll = (majorOnly) => { for (let n = 0; n < 12; n++) { const now = this.troubles(), t = now.major[0] || (majorOnly ? null : now.minor[0]); if (!t) break; this.fixTrouble(t); } };
    if (!tr.major.length && !tr.minor.length && p.alignRec >= 14) pat = true;
    else {
      let action = 1 + rn(Math.max(1, this.Luck + (altar ? 3 : 2)));
      if (!altar) action = Math.min(action, 3);
      if (p.alignRec < 4) action = p.alignRec > 0 || !this.rnl(2) ? 1 : 0;
      switch (Math.min(action, 5)) {
        case 5: pat = true; // fall through
        case 4: fixAll(false); break;
        case 3: { const t = tr.major[0] || tr.minor[0]; if (t) this.fixTrouble(t); } // fall through
        case 2: fixAll(true); break;
        case 1: if (tr.major[0]) this.fixTrouble(tr.major[0]); break;
      }
    }
    if (pat) this.patOnHead();
    p.prayTimeout = this.rnz(350);
    // the crowned are heard less often
    if (p.crowned) p.prayTimeout += this.rnz(1000);
    this.emit({ t: "glow", color: 0xfff0a0 });
  }
  // A boon, the better the luckier you are (NetHack's pat_on_head).
  patOnHead() {
    const p = this.p, g = this.godName(), w = this.gear.weapon;
    const voice = (s) => this.msg(`The voice of ${g} booms out: "${s}"`, "good");
    let boon = rn(Math.max(1, (this.Luck + 6) >> 1));
    // the crown is for the pious, once
    if (boon >= 7 && (p.alignRec < 20 || p.crowned)) boon = 6;
    switch (boon) {
      case 0: break;
      case 1:
        if (w?.def.cat !== "weapon") break;
        if (w.buc === "c") { w.buc = "u"; w.bucKnown = true; this.msg(`Your ${this.baseName(w)} softly glows amber.`, "good"); }
        else if (w.buc !== "b") { w.buc = "b"; w.bucKnown = true; this.msg(`Your ${this.baseName(w)} softly glows with a light blue aura.`, "good"); }
        this.emit({ t: "gear" });
        break;
      case 3: this.msg("You hear a divine music...", "good"); // fall through
      case 2:
        this.msg("You are surrounded by a golden glow.", "good");
        p.maxhp += 5; p.hp = p.maxhp;
        if (p.attr.str < p.attrMax.str) p.attr.str = p.attrMax.str;
        if (p.nutrition < 900) p.nutrition = 900;
        if (p.luck < 0) p.luck = 0;
        if (p.blind > 0) { p.blind = 0; this.updateFOV(); }
        break;
      case 4:
        for (const i of this.inv) if (i.buc === "c") { i.buc = "u"; i.bucKnown = true; }
        this.msg("You are surrounded by a light blue aura.", "good"); this.emit({ t: "gear" }); break;
      case 5: {
        const gift = ["telepathy", "speed", "stealth"].find((e) => !p.intr.includes(e));
        if (gift) p.intr.push(gift);
        else p.ublessed = p.ublessed ? p.ublessed + 1 : 2 + rn(3);
        voice(`Thou hast pleased me with thy progress, and thus I grant thee the gift of ${{ telepathy: "Telepathy", speed: "Speed", stealth: "Stealth" }[gift] || "Protection"}! Use it wisely in my name!`);
        break;
      }
      case 7: case 8: this.crown(); break;
      default: {
        // a spellbook you have not learned
        const books = ITEMS.filter((i) => i.cat === "spellbook" && i.spell && !p.spells?.[i.spell]);
        if (!books.length) { this.msg("You have a feeling of hopefulness.", "good"); break; }
        const book = this.makeItem(weighted(books), { buc: "b" }); book.bucKnown = true;
        this.level.items.push({ x: p.x, y: p.y, item: book });
        this.msg("A spellbook appears at your feet!", "good");
      }
    }
  }
  // NetHack's gcrownu(): your god crowns you. Resistances, a title, a sword, and a skill to learn.
  crown() {
    const p = this.p, mine = this.char.align, g = this.godName();
    const voice = (s) => this.msg(`The voice of ${g} booms out: "${s}"`, "good");
    for (const i of ["seeinv", "fireres", "coldres", "shockres", "sleepres", "poisonres"]) if (!p.intr.includes(i)) p.intr.push(i);
    p.crowned = { lawful: 1, neutral: 2, chaotic: 3 }[mine];
    let w = this.gear.weapon;
    if (w && w.def.cat !== "weapon") w = null;
    const made = (n) => this.artifactsMade.has(n), held = (n) => w?.def.name === n;
    const atFeet = (it, what) => { it.bucKnown = true; this.level.items.push({ x: p.x, y: p.y, item: it }); this.msg(`${what} appears at your feet!`, "good"); p.gifts++; };
    if (mine === "lawful") voice("I crown thee... The Hand of Elbereth!");
    else if (mine === "neutral") voice("Thou shalt be my Envoy of Balance!");
    else voice(`Thou art chosen to ${made("Stormbringer") && !held("Stormbringer") ? "take lives" : "steal souls"} for My Glory!`);
    // what gets blessed and made keen: the gift, or else the weapon in your hand
    let target = w, book = false;
    const fod = ITEM["spellbook of finger of death"];
    if (this.char.role === "wizard" && fod && !held("Vorpal Blade") && !held("Stormbringer") && !this.inv.some((i) => i.def === fod)) {
      book = true;
      atFeet(this.makeItem(fod, { buc: "b" }), "A spellbook");
      if (!p.spells?.["finger of death"]) target = null;
    } else if (mine === "lawful") {
      if (w && w.def.id === "long sword" && !made("Excalibur")) {
        this.msg("Your sword shines brightly for a moment.", "good");
        w.def = ITEM["Excalibur"]; this.artifactsMade.add("Excalibur"); p.gifts++;
      }
    } else {
      const name = mine === "neutral" ? "Vorpal Blade" : "Stormbringer";
      if (held(name)) this.msg(mine === "neutral" ? `Your ${this.baseName(w)} goes snicker-snack!` : "Your black sword hums ominously!", "good");
      else if (!made(name)) { target = this.makeItem(ITEM[name], { buc: "b", ench: 1 }); atFeet(target, mine === "neutral" ? "A sword" : "A black sword"); }
    }
    // the sword's skill is yours to learn, whatever you carry
    this.unrestrictSkill(this.skillOf({ def: ITEM[mine === "chaotic" ? "broadsword" : "long sword"] }));
    if (target) {
      target.buc = "b"; target.bucKnown = true; target.enchKnown = true;
      if (target.ench < 1) target.ench = 1;
      this.unrestrictSkill(this.skillOf(target));
    } else if (!book) this.msg("You feel unworthy.");
    p.skillSlots = (p.skillSlots || 0) + 1;
    this.emit({ t: "gear" }); this.emit({ t: "glow", color: 0xffe080 });
  }
  unrestrictSkill(name) {
    if (!name) return;
    const p = this.p;
    (p.unrestricted ||= {})[name] = Math.max(1, p.unrestricted?.[name] || 0);
    p.skills[name] ||= { lvl: 0, use: 0 };
  }
  // NetHack's gods_upset(): your own god grows angrier; another god's wrath cools yours a little.
  godsUpset(align = this.char.align) {
    const p = this.p;
    if (align === this.char.align) p.anger++;
    else if (p.anger) p.anger--;
    this.angryGods(align);
  }
  angryGods(align = this.char.align) {
    const p = this.p, g = this.godName(align), L = this.Luck;
    // the protection your god's priests sold you is gone
    p.ublessed = 0;
    const own = align === this.char.align, mild = -Math.trunc(L / 3);
    const maxanger = Math.max(1, Math.min(15, own ? 3 * p.anger + (L > 0 || p.alignRec >= 4 ? mild : -L) : Math.trunc(p.alignRec / 2) + (L > 0 ? mild : -L)));
    const voice = (s) => this.msg(`The voice of ${g} booms out: "${s}"`, "bad");
    switch (rn(maxanger)) {
      case 0: case 1: this.msg(`You feel that ${g} is displeased.`, "bad"); break;
      case 2: case 3: voice("Thou hast strayed from the path, mortal. Thou must relearn thy lessons!"); this.changeAttr("wis", -1, false); this.loseLevel(); break;
      case 6: if (!p.punished) { voice("Thou hast angered me."); p.punished = true; this.msg("You are being punished for your misbehavior!", "bad"); break; }
      // fall through
      case 4: case 5: {
        voice("Thou hast angered me."); this.msg("A black glow surrounds you.", "bad");
        const pool = this.inv.filter((i) => i.def.cat !== "goal");
        for (let i = rnd(this.has("magicres") ? 3 : 6); i > 0 && pool.length; i--) { const it = pool[rn(pool.length)]; it.buc = it.buc === "b" ? "u" : "c"; }
        this.emit({ t: "gear" }); break;
      }
      case 7: case 8: voice("Thou durst call upon me? Then die, mortal!"); this.spawnRandomMonster(true); break;
      default:
        voice("Thou hast angered me. Suffer, infidel!");
        this.msg("Suddenly, a bolt of lightning strikes you!", "bad");
        if (this.has("reflect")) this.msg("It reflects from you.");
        else if (this.has("shockres")) this.msg("It seems not to affect you.");
        else { this.die(`struck by lightning from ${g}`); return; }
        this.msg(`${g} is not deterred... A wide-angle disintegration beam hits you!`, "bad");
        if (this.has("reflect") || this.has("disintres")) this.msg("You bask in its black glow for a minute...");
        else { this.die(`disintegrated by ${g}`); return; }
    }
    p.prayTimeout = this.rnz(300);
  }
  // NetHack's sacrifice: fresh corpses on an altar
  offer(uid) {
    const p = this.p, L = this.level, A = this.altarAt(p.x, p.y);
    if (!A) { this.msg("You are not standing on an altar."); return false; }
    if (this.has("levitation")) { this.msg("You are floating high above the altar."); return false; }
    const fi = this.floorHere().find((f) => f.item.uid === uid), it = fi?.item || this.inv.find((i) => i.uid === uid);
    if (it?.def.cat === "goal") return this.offerCrown();
    if (!it?.def.corpse) { this.msg("You can only offer corpses."); return false; }
    if (A.align === "none") { this.msg("The altar drinks the blood. You feel a dark hunger turn toward you.", "bad"); if (fi) L.items = L.items.filter((o) => o !== fi); else this.removeOne(it); this.changeLuck(-2); return true; }
    if (this.corpseAge(it) > 50) { this.msg("Nothing happens. (Only fresh corpses will do.)"); return true; }
    if (fi) L.items = L.items.filter((o) => o !== fi); else this.removeOne(it);
    this.breakConduct("atheist");
    this.emit({ t: "drop", uid });
    this.msg(`Your sacrifice is consumed in a ${A.align === "lawful" ? "flash of light" : A.align === "neutral" ? "cloud of smoke" : "burst of flame"}!`);
    const mon = it.def.corpse, mine = this.char.align, g = this.godName(), other = this.godName(A.align);
    let value = mon.lv + 1;
    // a unicorn on the altar is the gravest gift of all (NetHack's dosacrifice)
    if (mon.unicorn) {
      const ua = Math.sign(mon.al || 0);
      if (ua === ALIGN_SIGN[A.align]) { this.msg(`Such an action is an insult to ${ua < 0 ? "chaos" : ua ? "law" : "balance"}!`, "bad"); this.changeAttr("wis", -1); value = -5; }
      else if (A.align === mine) { this.msg(p.alignRec < this.alignLimit() ? `You feel appropriately ${mine}.` : "You feel you are thoroughly on the right path.", "good"); this.adjAlign(5); value += 3; }
      else if (ua === ALIGN_SIGN[mine]) { p.alignRec = -1; value = 1; }
      else value += 3;
    }
    if (value < 0) { this.godsUpset(A.align); return true; }
    if (A.align !== mine) {
      // strayed, at another god's altar: that god takes you in, once
      if (p.alignRec < 0) {
        if (!p.converted) {
          this.msg(`You have a strong feeling that ${g} is angry...`, "bad");
          this.msg(`${other} accepts your allegiance.`);
          this.char.align = A.align; p.converted = true; p.alignRec = 0; p.ublessed = 0;
          this.changeLuck(-3); p.prayTimeout += 300;
          this.msg("You have a sudden sense of a new direction.");
        } else {
          p.anger += 3; this.adjAlign(-5);
          this.msg(`${other} rejects your sacrifice!`, "bad");
          this.msg(`The voice of ${other} booms out: "Suffer, infidel!"`, "bad");
          this.changeLuck(-5); this.changeAttr("wis", -2);
          this.angryGods();
        }
        return true;
      }
      this.msg(`You sense a conflict between ${g} and ${other}.`);
      if (rn(8 + p.lvl) > 5) {
        this.msg(`You feel the power of ${g} increase.`, "good"); this.changeLuck(1);
        A.align = mine; this.msg(`The altar glows ${mine === "lawful" ? "white" : mine === "neutral" ? "gray" : "black"}.`); this.emit({ t: "map" });
      } else { this.msg(`Unluckily, you feel the power of ${g} decrease.`, "bad"); this.changeLuck(-1); }
      return true;
    }
    if (p.anger) {
      const was = p.anger;
      p.anger = Math.max(0, p.anger - Math.floor((value * (mine === "chaotic" ? 2 : 3)) / 24));
      if (p.anger === was) this.msg("You have a feeling of inadequacy.");
      else if (p.anger) { this.msg(`${g} seems slightly mollified.`); if (p.luck < 0) this.changeLuck(1); }
      else { this.msg(`${g} seems mollified.`, "good"); if (p.luck < 0) p.luck = 0; }
      return true;
    }
    // strayed, but at your own altar: the gift is counted against your sins
    if (p.alignRec < 0) { this.adjAlign(Math.min(value, 24, -p.alignRec)); this.msg("You feel partially absolved.", "good"); return true; }
    if (p.prayTimeout > 0) {
      const was = p.prayTimeout;
      p.prayTimeout = Math.max(0, p.prayTimeout - Math.floor((value * (mine === "chaotic" ? 500 : 300)) / 24));
      if (p.prayTimeout !== was) {
        if (p.prayTimeout > 0) { this.msg("You have a hopeful feeling."); if (p.luck < 0) this.changeLuck(1); }
        else { this.msg("You have a feeling of reconciliation.", "good"); if (p.luck < 0) p.luck = 0; }
      }
      return true;
    }
    // a gift: an artifact weapon, rarer for each one already given
    if (p.lvl > 2 && p.luck >= 0 && rn(10 + 2 * p.gifts * this.artifactsMade.size) === 0) {
      const left = ARTIFACTS.filter((a) => !this.artifactsMade.has(a.name) && (!a.lawful || mine === "lawful"));
      if (left.length) {
        const a = this.makeItem(ITEM[pick(left).name], { buc: "b" }); a.bucKnown = true;
        L.items.push({ x: p.x, y: p.y, item: a });
        this.msg("An object appears at your feet!", "good"); this.emit({ t: "glow", color: 0xffe080 });
        this.msg(`The voice of ${g} booms out: "Use my gift wisely!"`, "good");
        p.gifts++; p.prayTimeout = this.rnz(300 + 50 * this.artifactsMade.size);
        return true;
      }
    }
    const before = p.luck;
    this.changeLuck(Math.floor((value * 10) / 48));
    if (p.luck < 0) p.luck = 0;
    if (p.luck !== before) this.msg(p.blind > 0 ? "You think something brushed your foot." : "You glimpse a four-leaf clover at your feet.", "good");
    else this.msg("You have a feeling of hopefulness.");
    return true;
  }

  // ------------------------------------------------- sinks and graves ----
  sinkAt(x, y) { return (this.level.sinks || []).find((s) => s.x === x && s.y === y); }
  graveAt(x, y) { return (this.level.graves || []).find((g) => g.x === x && g.y === y); }
  featureAt(x, y) { return this.fountainAt(x, y) || this.altarAt(x, y) || this.sinkAt(x, y) || this.graveAt(x, y) || this.throneAt(x, y); }
  // NetHack's mkgrave(): a headstone, up to four cursed things buried below, sometimes gold on top.
  makeGrave(x, y) {
    const L = this.level, g = { x, y, text: pick(EPITAPHS), items: [] };
    for (let n = rn(5); n > 0; n--) { const it = this.randomItem(); if (it.def.cat === "goal") continue; it.buc = "c"; g.items.push(it); }
    if (rn(3) === 0) L.gold.push({ x, y, amount: dice(this.depth + 2, 25) });
    L.graves.push(g);
    return g;
  }
  // NetHack's dig_up_grave(): a corpse, an angry owner, a mummy, or nothing at all.
  digUpGrave(g) {
    const L = this.level, p = this.p;
    if (this.char.role === "archeologist") { this.msg("You feel like a despicable grave-robber!", "bad"); this.adjAlign(-3); }
    else if (this.char.role === "samurai") { this.msg("You disturb the honorable dead!", "bad"); this.adjAlign(-1); }
    else if (this.char.align === "lawful" && p.alignRec > -10) { this.msg("You have violated the sanctity of this grave!", "bad"); this.adjAlign(-1); }
    const risen = (cls) => {
      const max = Math.max(1, Math.floor((this.depth + p.lvl) / 2)) + 2;
      const pool = MONSTERS.filter((m) => m.cls === "undead" && m.n.endsWith(cls) && !this.genocided.has(m.n) && Game.difficulty(m) <= max);
      const def = pool.length ? pick(pool) : MONSTERS.find((m) => m.n === "kobold " + cls);
      return def ? this.spawnNear(def.n)[0] : null;
    };
    switch (rn(5)) {
      case 0: case 1: {
        this.msg("You unearth a corpse.");
        const who = MONSTERS.find((m) => m.n === pick(["dwarf", "gnome", "watchman"])) || MONSTERS[0];
        const c = this.makeItem(corpseDef(who), { buc: "u" }); c.born = this.turn - 100; // an old corpse
        L.items.push({ x: g.x, y: g.y, item: c, seen: true });
        break;
      }
      case 2: this.msg("The grave's owner is very upset!", "bad"); risen("zombie"); break;
      case 3: this.msg("You've disturbed a tomb!", "bad"); risen("mummy"); break;
      default: this.msg("The grave seems unused. Strange...."); break;
    }
    for (const it of g.items) L.items.push({ x: g.x, y: g.y, item: it, seen: true });
    if (g.items.length) this.msg(`You dig up ${g.items.length === 1 ? this.itemName(g.items[0], true) : g.items.length + " buried things"}.`, "good");
    L.graves = L.graves.filter((o) => o !== g);
    // you stand in the pit you dug
    if (!this.trapAt(g.x, g.y)) L.traps.push({ x: g.x, y: g.y, kind: "pit", seen: true });
    this.knownTraps.add("pit");
    if (p.x === g.x && p.y === g.y) { p.trapped = 2 + rn(4); p.trapKind = "pit"; }
    this.emit({ t: "map" });
  }
  // NetHack's drinksink().
  quaffSink() {
    const p = this.p, L = this.level, s = this.sinkAt(p.x, p.y);
    if (!s) return false;
    if (this.has("levitation")) { this.msg("You are floating high above the sink."); return false; }
    switch (rn(20)) {
      case 0: this.msg("You take a sip of very cold water."); break;
      case 1: this.msg("You take a sip of very warm water."); break;
      case 2:
        if (this.has("fireres")) this.msg("You take a sip of scalding hot water. It seems quite tasty.");
        else { this.msg("You take a sip of scalding hot water.", "bad"); this.hurtPlayer(rnd(6), "sipping boiling water"); }
        break;
      case 3:
        if (!this.genocided.has("sewer rat") && this.spawnNear("sewer rat").length) this.msg("Eek! There's a sewer rat in the sink!", "bad");
        else this.msg("The sink seems quite dirty.");
        break;
      case 4: { // some potion or other, never plain water
        let def;
        do def = weighted(ITEMS.filter((i) => i.cat === "potion" && i.prob > 0)); while (def.id === "potion of water");
        this.msg(`Some ${this.looks[def.id]?.name || "odd"} liquid flows from the faucet.`);
        this.quaff(this.makeItem(def, { buc: "u" }));
        break;
      }
      case 5:
        if (!s.ring) { s.ring = true; this.msg("You find a ring in the sink!", "good"); L.items.push({ x: p.x, y: p.y, item: this.makeItem(weighted(ITEMS.filter((i) => i.cat === "ring" && i.prob > 0))), seen: true }); }
        else this.msg("Some dirty water backs up in the drain.");
        break;
      case 6:
        this.msg("The pipes break! Water spurts out!");
        L.sinks = L.sinks.filter((o) => o !== s); L.fountains.push({ x: s.x, y: s.y, magic: false });
        this.emit({ t: "map" });
        break;
      case 7:
        this.msg("The water moves as though of its own will!");
        if (this.genocided.has("water elemental") || !this.spawnNear("water elemental").length) this.msg("But it quiets down.");
        break;
      case 8: this.msg("Yuk, this water tastes awful."); this.gainXp(1); break;
      case 9: this.msg("Gaggg... this tastes like sewage! You vomit.", "bad"); p.nutrition = Math.max(1, p.nutrition - (11 + rn(Math.max(1, 30 - this.stat("con"))))); break;
      case 10: this.msg("This water contains toxic wastes! You feel quite ill.", "bad"); this.hurtPlayer(rnd(8), "toxic waste", true); break;
      case 11: this.msg("You hear clanking from the pipes..."); break;
      case 12: this.msg("You hear snatches of song from among the sewers..."); break;
      default: this.msg(`You take a sip of ${rn(3) ? (rn(2) ? "cold" : "warm") : "hot"} water.`); break;
    }
    return true;
  }
  // NetHack's kick at a sink: mostly the pipes rattle; sometimes something comes up.
  kickSink(at = null) {
    const p = this.p, s = at || this.sinkAt(p.x, p.y);
    if (!s) return false;
    if (this.has("levitation")) { this.msg("You kick at empty space."); return true; }
    if (rn(5)) { this.msg("Klunk! The pipes vibrate noisily."); return true; }
    if (!s.pudding && !rn(3) && !this.genocided.has("black pudding")) {
      s.pudding = true;
      if (this.spawnNear("black pudding").length) this.msg("A black ooze gushes up from the drain!", "bad");
      return true;
    }
    if (!s.washer && !rn(3)) {
      s.washer = true;
      if (this.spawnNear(this.char.gender === "f" ? "incubus" : "succubus").length) this.msg("The dish washer returns!", "bad");
      return true;
    }
    if (!rn(3)) {
      this.msg("Flupp! Muddy waste pops up from the drain.");
      if (!s.ring) { s.ring = true; this.msg("You see a ring shining in its midst.", "good"); this.level.items.push({ x: s.x, y: s.y, item: this.makeItem(weighted(ITEMS.filter((i) => i.cat === "ring" && i.prob > 0))), seen: true }); }
      return true;
    }
    this.msg("Ouch! That hurts!", "bad");
    this.hurtPlayer(rnd(this.stat("con") > 15 ? 3 : 5), "kicking a sink");
    return true;
  }
  // NetHack's dosinkring(): what the sink does tells you which ring it was. True when the ring is gone.
  sinkRing(it) {
    const p = this.p, L = this.level, neg = (it.ench || 0) < 0;
    this.msg(`You drop ${this.itemName(it, true)} down the drain.`);
    let stays = false;
    const say = {
      protection: `The sink glows ${neg ? "black" : "silver"} for a moment.`, regen: "The sink looks as good as new.",
      damage: `The water's force seems ${neg ? "smaller" : "greater"} now.`, accuracy: `The water flow ${neg ? "misses" : "hits"} the drain.`,
      freeaction: "You see the ring slide right down the drain!", poisonres: "You smell rotten fruit.",
      fireres: "The hot water faucet flashes brightly for a moment.", coldres: "The cold water faucet flashes brightly for a moment.",
      slowdigest: "The ring is regurgitated!", polymorph: "The sink momentarily looks like a fountain.", polycontrol: "The sink momentarily looks like a regularly erupting geyser.", tcontrol: "The sink looks like it is being beamed aboard somewhere.",
      teleportitis: "The sink momentarily vanishes.", strength: `The water flow seems ${neg ? "weaker" : "stronger"} now.`,
      shockres: "Static electricity surrounds the sink.", searching: "You thought your ring got lost in the sink, but there it is!",
      stealth: "The sink seems to blend into the floor for a moment.", levitation: "The sink quivers upward for a moment.",
      warning: "The sink glows white for a moment.", seeinv: "You see some air in the sink.",
      invis: "You don't see anything happen to the sink.", conflict: "You hear loud noises coming from the drain.",
      aggravate: "Several flies buzz angrily around the sink.", adorn: "The faucets flash brightly for a moment.",
    }[it.def.effect];
    if (it.def.effect === "slowdigest" || it.def.effect === "searching") stays = true;
    if (it.def.effect === "hunger") {
      // a ring of hunger eats whatever else lies in the sink
      const gone = L.itemsAt(p.x, p.y).filter((f) => f.item.def.cat !== "goal");
      if (gone.length) { L.items = L.items.filter((f) => !gone.includes(f)); this.msg(`Suddenly, ${gone.length === 1 ? this.itemName(gone[0].item, true) + " vanishes" : "several things vanish"} from the sink!`); this.identifyType(it.def.id); }
      else this.msg("You hear the ring bouncing down the drainpipe.");
    } else if (say) { this.msg(say); this.identifyType(it.def.id); }
    else this.msg("You hear the ring bouncing down the drainpipe.");
    if (!stays && rn(20)) return true; // lost in the pipes
    if (!stays) this.msg(`The sink backs up, leaving ${this.itemName(it, true)}.`);
    L.items.push({ x: p.x, y: p.y, item: it, dropped: true, mine: true, seen: true });
    return true;
  }

  // -------------------------------------------------------- fountains ----
  fountainAt(x, y) { return (this.level.fountains || []).find((f) => f.x === x && f.y === y); }
  // NetHack's dryup: a 1 in 3 chance after each quaff or dip
  dryUp(f) {
    if (rand() >= 1 / 3) return;
    this.msg("The fountain dries up!");
    this.level.fountains = this.level.fountains.filter((o) => o !== f);
    this.emit({ t: "map" });
  }
  // A few monsters around the hero (NetHack's water snakes, demons, nymphs).
  spawnNear(name, n = 1) {
    const def = MONSTERS.find((m) => m.n === name), p = this.p, L = this.level, out = [];
    if (!def) return out;
    for (let r = 1; r <= 4 && out.length < n; r++)
      for (const [dx, dy] of shuffle([...Array((2 * r + 1) ** 2).keys()].map((i) => [(i % (2 * r + 1)) - r, Math.floor(i / (2 * r + 1)) - r])))
        if (out.length < n && Math.max(Math.abs(dx), Math.abs(dy)) === r && L.open(p.x + dx, p.y + dy) && !L.closedDoor(p.x + dx, p.y + dy) && !this.occupied(p.x + dx, p.y + dy)) {
          const m = this.spawnMonster(def, p.x + dx, p.y + dy); if (m) { m.asleep = false; m.aware = true; out.push(m); }
        }
    return out;
  }
  waterDemon() {
    const [m] = this.spawnNear("water demon");
    if (!m) return;
    this.msg("You unleash a water demon!", "bad");
    // NetHack: the deeper you are, the less likely he is grateful
    if (rnd(100) > 80 + this.depth) {
      this.msg("Grateful for his release, he grants you a wish!", "good");
      this.level.monsters = this.level.monsters.filter((o) => o !== m); this.emit({ t: "die", who: m.uid, n: m.def.n, quiet: true });
      this.msg("The water demon vanishes.");
      this.pendingWish = true;
    }
  }
  waterNymph() { if (this.spawnNear("water nymph").length) this.msg("You attract a water nymph!", "bad"); else this.msg("A large bubble rises to the surface and pops."); }
  waterSnakes() { const n = this.spawnNear("water moccasin", 2 + rn(5)).length; if (n) this.msg(n > 1 ? "An endless stream of snakes pours forth!" : "A snake slithers out of the fountain!", "bad"); }

  quaffFountain() {
    const p = this.p, f = this.fountainAt(p.x, p.y);
    if (!f) return false;
    if (this.has("levitation")) { this.msg("You are floating high above the fountain."); return false; }
    const fate = rnd(30);
    if (f.magic && p.luck >= 0 && fate >= 10) {
      // restore ability, then gain one point in a random attribute
      this.msg("Wow!  This makes you feel great!", "good");
      for (const [k] of ATTRS) if (p.attr[k] < p.attrMax[k]) p.attr[k] = p.attrMax[k];
      this.changeAttr(pick(ATTRS)[0], 1, false);
      this.msg("A wisp of vapor escapes the fountain...");
      f.magic = false; this.emit({ t: "glow", color: 0x60c0ff }); this.emit({ t: "journal" });
      return true;
    }
    if (fate < 10) { this.msg("The cool draught refreshes you."); p.nutrition += rnd(10); }
    else switch (fate) {
      case 19: this.msg("You feel self-knowledgeable...", "good"); this.enlighten(); break;
      case 20: this.msg("The water is foul!  You gag and vomit.", "bad"); p.nutrition = Math.max(0, p.nutrition - (11 + rn(20)) - 20); break;
      case 21:
        if (this.has("poisonres")) { this.msg("Perhaps it is runoff from the nearby orange farm."); this.hurtPlayer(rnd(4), "an unrefrigerated sip of juice"); }
        else { this.msg("The water is contaminated!", "bad"); this.changeAttr("str", -(3 + rn(4))); this.hurtPlayer(rnd(10), "contaminated water"); }
        break;
      case 22: this.waterSnakes(); break;
      case 23: this.waterDemon(); break;
      case 24: {
        this.msg("This water's no good!", "bad");
        p.nutrition = Math.max(0, p.nutrition - (11 + rn(20)));
        for (const it of this.inv) if (it.def.cat !== "goal" && rand() < 0.2) it.buc = "c";
        this.emit({ t: "inv" });
        break;
      }
      case 25:
        if (p.blind) this.msg("You feel transparent."); else this.msg("You see an image of someone stalking you.  But it disappears.");
        if (!p.intr.includes("seeinv")) p.intr.push("seeinv");
        break;
      case 26:
        if (this.level.monsters.some((m) => m.hp > 0)) { p.tmp ||= {}; p.tmp.telepathy = Math.max(p.tmp.telepathy || 0, 5); this.msg("You sense the presence of monsters.", "good"); }
        else this.msg("You feel threatened.");
        break;
      case 28: this.waterNymph(); break;
      case 29:
        this.msg("This water gives you bad breath!");
        for (const m of this.level.monsters) if (m.hp > 0 && !m.tame && !m.peaceful && !this.fearless(m)) { m.flee = 20 + rn(10); m.asleep = false; }
        break;
      case 30: this.msg("Water gushes forth from the overflowing fountain!"); break;
      default: this.msg("This tepid water is tasteless."); p.nutrition += rnd(10);
    }
    this.dryUp(f);
    return true;
  }

  // Choose a card to dip (the fountain card's Dip button).
  startDip() {
    const f = this.fountainAt(this.p.x, this.p.y);
    if (!f || this.over) return false;
    if (this.has("levitation")) { this.msg("You can't reach the fountain."); return false; }
    if (!this.inv.some((i) => i.def.cat !== "goal")) { this.msg("You have nothing to dip."); return false; }
    this.pickMode = "dip"; this.pendingIdentify = 1;
    return true;
  }
  dipFountain(it) {
    const p = this.p, L = this.level, f = this.fountainAt(p.x, p.y);
    if (!f) return;
    const n = this.baseName(it);
    // NetHack: a lawful hero of level 5 or more may be given Excalibur (1 in 6)
    if (it.def.id === "long sword" && p.lvl >= 5 && rand() < 1 / 6 && !this.artifactsMade.has("Excalibur")) {
      const lawful = this.char.align === "lawful";
      L.fountains = L.fountains.filter((o) => o !== f); this.emit({ t: "map" });
      if (!lawful) {
        this.msg("A freezing mist rises from the water and envelopes the sword.", "bad");
        this.msg("The fountain disappears!");
        it.buc = "c"; if (it.ench > -5) it.ench--;
      } else {
        this.msg("From the murky depths, a hand reaches up to bless the sword.", "good");
        this.msg("As the hand retreats, the fountain disappears!");
        it.def = ITEM["Excalibur"]; this.artifactsMade.add("Excalibur");
        it.buc = "b"; it.bucKnown = true; it.enchKnown = true;
        this.emit({ t: "glow", color: 0x8090ff });
      }
      this.emit({ t: "gear" }); this.emit({ t: "inv" });
      return;
    }
    // the water itself: scrolls wash blank, potions dilute (and then turn to water)
    this.msg(`You dip ${this.itemName(it, true)} into the fountain.`);
    if (it.def.cat === "scroll" && it.def.id !== "scroll of blank paper") {
      it.def = ITEM["scroll of blank paper"]; this.msg(`Your ${it.qty > 1 ? "scrolls fade" : "scroll fades"}.`);
    } else if (it.def.cat === "potion" && it.def.id !== "potion of water") {
      if (it.diluted) { it.def = ITEM["potion of water"]; it.diluted = false; it.buc = "u"; this.msg(`Your ${it.qty > 1 ? plural(n) + " turn" : n + " turns"} into water.`); }
      else { it.diluted = true; this.msg(`Your ${it.qty > 1 ? plural(n) + " dilute" : n + " dilutes"}.`); }
    } else if (it.def.cat === "potion" && it.buc !== "u") { it.buc = "u"; } // holy or unholy water mixes with the fountain
    switch (rnd(30)) {
      case 16: it.buc = "c"; break;
      case 17: case 18: case 19: case 20:
        if (it.buc === "c") { this.msg("The water glows for a moment.", "good"); it.buc = "u"; }
        else this.msg("A feeling of loss comes over you.");
        break;
      case 21: this.waterDemon(); break;
      case 22: this.waterNymph(); break;
      case 23: this.waterSnakes(); break;
      case 25: this.msg("Water gushes forth from the overflowing fountain!"); break;
      case 26: this.msg("A strange tingling runs up your arm."); break;
      case 27: this.msg("You feel a sudden chill."); break;
      case 28:
        this.msg("An urge to take a bath overwhelms you.");
        if (p.gold > 10) { const lost = Math.max(1, Math.floor((p.gold * (0.2 + rand() * 0.8)) / 10)); p.gold -= lost; f.coins = (f.coins || 0) + lost; this.msg("You lost some of your gold in the fountain!", "bad"); }
        break;
      case 29:
        // NetHack: coins once per fountain (more the higher up you are), plus any you lost in it
        if (!f.looted) {
          f.looted = true;
          const amount = rnd((20 - this.depth + 1) * 2) + 5 + (f.coins || 0); f.coins = 0;
          this.msg("Far below you, you see coins glistening in the water.");
          p.gold += amount; this.msg(`You pick up ${amount} gold pieces.`, "gold"); this.emit({ t: "gold", amount });
        }
        break;
    }
    this.emit({ t: "inv" }); this.emit({ t: "gear" });
    this.dryUp(f);
  }

  // ------------------------------------------------------------ combat ----
  attack(m) {
    const p = this.p;
    if (m.flee && m.asleep) m.asleep = false;
    const off = this.twoWeapon() ? this.gear.shield : null;
    const [rideHit] = this.rideBonus();
    const asleep = !!(m.asleep || m.sleepT);
    this.attacked?.();
    if (m.mimic) {
      m.mimic = false; m.asleep = false; m.aware = true;
      this.msg(`Wait! That's a ${m.def.n}!`, "bad");
      this.p.held = m.uid;
      this.emit({ t: "attack", who: m.uid, to: [this.p.x, this.p.y] });
      return;
    }
    this.emit({ t: "attack", who: "P", to: [m.x, m.y] });
    m.asleep = false; m.aware = true;
    if (m.peaceful) this.provoke(m);
    // in a monster's shape you fight as it does: every attack it has (hmonas)
    if (p.poly && this.formAttacks()) { this.formAttack(m, asleep); return; }
    if (this.strike(m, { asleep }) === 3) return;
    // the second weapon strikes if the foe still stands next to you
    if (off && m.hp > 0 && !this.over && cheb(m.x, m.y, p.x, p.y) <= 1) {
      const [h2, d2] = this.twoWeaponBonus(off);
      const tmp2 = 3 + this.ringBonus("accuracy") + this.hitBonus() + this.mac(m) + p.lvl + off.ench + h2 + rideHit + this.burdenHit();
      if (tmp2 > rnd(20)) {
        const rolled = dice(...off.def.dmg) + (off.def.dmgBonus || 0);
        const dmg = Math.max(1, rolled + off.ench + this.ringBonus("damage") + this.dmgBonus() + Math.floor(p.lvl / 4) + d2);
        if (rolled > 1) this.trainSkill("twoweapon");
        this.msg(`You hit the ${m.def.n} with your ${this.baseName(off)}.`);
        this.hurtMonster(m, dmg, "killed");
      } else this.msg(`Your ${this.baseName(off)} misses the ${m.def.n}.`);
    }
    this.passive(m);
  }
  // One blow with what you hold, or with the bare hand (known_hitum, hmon). 0: a miss, 1: a
  // hit, 2: it is dead, 3: the blow ended the matter itself.
  strike(m, o = {}) {
    const p = this.p, w = this.gear.weapon;
    const artOn = this.artifactApplies(w, m), art = artOn ? w.def.art : null;
    const off = this.twoWeapon() ? this.gear.shield : null;
    const [skHit, skDmg] = off ? this.twoWeaponBonus(w) : this.weaponBonus(w), [rideHit, rideDmg] = this.rideBonus();
    const tmp = (p.engulfed === m.uid ? 100 : 0) + 3 + this.Luck + this.ringBonus("accuracy") + this.hitBonus() + this.mac(m) + (o.lvl ?? p.lvl) + (w ? w.ench : 0) + (o.asleep ? 2 : 0) + (this.has("dunce") ? -2 : 0) + (art?.hit ? rnd(art.hit) : 0)
      + skHit + rideHit + this.burdenHit() + (p.trapped ? -3 : 0);
    if (tmp > rnd(20)) {
      if (w) this.breakConduct("weaponless");
      const martial = !w && !!p.skills?.martial;
      // in a monster's shape, and with nothing in hand, you strike as it does
      const form = !w && p.poly && !this.formAttacks() ? p.poly.def : null;
      const rolled = w ? dice(...w.def.dmg) + (w.def.dmgBonus || 0) : form ? (form.at[0] ? dice(...form.at) : 0) : martial ? rnd(4) + rn(Math.floor(this.stat("dex") / 3) + 1) : rnd(2);
      let dmg = rolled + (w ? w.ench : 0);
      dmg += this.ringBonus("damage") + this.dmgBonus() + Math.floor(p.lvl / 4) + skDmg + rideDmg;
      // practice: a hit that does real damage trains the skill (fists: only some of the time)
      if (rolled > 1 || !w) {
        if (off) this.trainSkill("twoweapon");
        else if (w) this.trainSkill(this.skillOf(w));
        else if (martial ? rn(4) : rn(2)) this.trainSkill(martial ? "martial" : "bare");
      }
      if (art) {
        const base = dmg;
        dmg += art.dmg ? rnd(art.dmg) : Math.max(1, base);
      }
      if (p.confTouch > 0 && m.hp > dmg) { p.confTouch--; m.conf = 10 + rn(10); this.msg(`Your hands stop glowing. The ${m.def.n} appears confused.`); }
      dmg = Math.max(1, dmg);
      if (this.nutritionState() === "Weak") dmg = Math.max(1, dmg - 1);
      this.msg(`You hit the ${m.def.n}.`);
      if (art && this.artifactHit(w, m, dmg)) return 3;
      if (form) { dmg += this.formHit(m); if (m.hp <= 0) return 3; }
      this.hurtMonster(m, dmg, "killed");
      return m.hp <= 0 ? 2 : 1;
    }
    this.msg(`You miss the ${m.def.n}.`);
    this.emit({ t: "miss", who: m.uid, n: m.def.n });
    return 0;
  }

  // What it does to the one who struck it. at: the kind of attack made in a monster's shape
  // (a bite has nothing between it and the cockatrice; a kick has your boots).
  passive(m, at = null, hit = true) {
    const p = this.p, pas = this.mfx(m).passive;
    if (!pas) return;
    const n = m.def.n;
    if (at && pas === "stone") {
      if (!hit) return;
      const g = this.gear, bare = ["BITE", "STNG", "TENT", "ENGL"].includes(at) || (at === "KICK" ? !g.boots : at === "BUTT" ? !g.head : at === "HUGS" ? !g.cloak || !g.gloves : !g.gloves && !g.weapon);
      if (bare) this.startStoning(`touching a ${n}`);
      return;
    }
    if (at && m.hp <= 0 && pas !== "acid") return;
    if (pas === "fire" && rand() < 0.5) { this.msg(`You are suddenly very hot!`, "bad"); this.hurtPlayer(this.has("fireres") ? 0 : rnd(6), `a ${n}`); return; }
    if (pas === "cold" && rand() < 0.5) { this.msg(`You are suddenly very cold!`, "bad"); this.hurtPlayer(this.has("coldres") ? 0 : rnd(6), `a ${n}`); return; }
    if (pas === "shock" && rand() < 0.5) { this.msg(`You get zapped!`, "bad"); this.hurtPlayer(this.has("shockres") ? 0 : rnd(6), `a ${n}`); return; }
    if (pas === "stone") {
      if (!this.gear.weapon && !this.gear.gloves) { this.msg(`You hit the ${n} with your bare hands.`, "bad"); this.startStoning(`touching a ${n}`); }
      return;
    }
    if (pas === "paralyze") {
      if (m.def.b === "eye" && m.hp > 0 && !p.blind) {
        if (this.has("freeaction")) this.msg("You momentarily stiffen in the floating eye's gaze.");
        else { p.para += 4 + rnd(6); this.msg("You are frozen by the floating eye's gaze!", "bad"); }
      } else if (m.def.b === "cube" && rand() < 0.5) {
        if (this.has("freeaction")) this.msg("You momentarily stiffen.");
        else { p.para += 2 + rnd(4); this.msg("You are frozen by the gelatinous cube!", "bad"); }
      }
    } else if (pas === "acid" && rand() < 0.5) { this.msg(`You are splashed by the ${n}'s acid!`, "bad"); this.hurtPlayer(rnd(4), `a ${n}`); }
    else if (pas === "sting") { this.msg(`You are stung by the ${n}!`, "bad"); this.hurtPlayer(rnd(4), `a ${n}`); }
  }

  hurtMonster(m, dmg, verb) {
    if (m.hp <= 0) return;
    m.hp -= dmg;
    this.emit({ t: "hurt", who: m.uid, amount: dmg, n: m.def.n });
    if (m.hp <= 0 && this.monLifesaved(m)) return;
    if (m.hp <= 0) this.killMonster(m, verb);
    else if (m.hp < m.maxhp / 4 && rand() < 0.3 && !m.def.fx?.unique) m.flee = 5 + rn(10);
  }

  dropCorpse(m) {
    const cfx = CORPSE_FX[m.def.n] || {};
    if (cfx.none || m.def.fx?.nocorpse || m.shk || m.stoned || m.noCorpse) return;
    // big monsters always leave a corpse, small ones half the time, tiny ones a third
    if (m.def.s >= 1 || rand() < (m.def.s < 0.45 ? 1 / 3 : 1 / 2)) {
      const c = this.makeItem(corpseDef(m.def), { buc: "u" }); c.born = this.turn;
      this.level.items.push({ x: m.x, y: m.y, item: c, dropped: true });
    }
  }

  killMonster(m, verb = "killed") {
    const p = this.p, L = this.level, mine = !this.notMine;
    m.hp = 0;
    if (m.def.fx?.unique && this.dungeon) (this.dungeon.fallen ||= {})[m.def.n] = true;   // whoever did it
    if (mine) {
      p.kills++;
      (p.vanq ||= {})[m.def.n] = (p.vanq[m.def.n] || 0) + 1;   // told when the game is over
      this.breakConduct("pacifist");
      this.msg(`You ${verb === "burned" ? "burn" : "kill"} the ${m.def.n}!`, "kill");
    } else if (this.sees(m.x, m.y)) this.msg(`The ${m.def.n} is killed!`);
    this.emit({ t: "die", who: m.uid, n: m.def.n });
    const lv = m.def.lv;
    if (mine) {
      this.gainXp(1 + lv * lv + 4 * lv + (m.def.sp > 12 ? 5 : 0));
      this.judgeKill(m);
    }
    this.dropCorpse(m);
    if (m.shk) this.shopkeeperDied(m);
    if (m.carries) { L.items.push({ x: m.x, y: m.y, item: m.carries }); if (mine || this.sees(m.x, m.y)) this.msg("Something glitters where it fell...", "gold"); }
    if (mine || (!m.leader && !(this.branch === "Q" && !m.nemesis))) this.onKill(m);
    this.deathDrops(m);
    if (p.held === m.uid) p.held = null;
    L.monsters = L.monsters.filter((o) => o !== m);
    if (p.engulfed === m.uid) { p.engulfed = null; p.swallowT = 0; this.emit({ t: "engulf", who: null }); this.updateFOV(); this.emit({ t: "map" }); }
  }

  // Monsters drop what they carried: weapons, armor, gold... (see DEATH_DROPS).
  deathDrops(m) {
    const L = this.level, d = m.def, table = DEATH_DROPS[d.n];
    const dropped = [...(m.inv || [])];
    m.inv = [];
    const make = (id) => {
      if (id === "*any") return this.randomItem();
      if (id.startsWith("*")) { const cat = id.slice(1); return this.makeItem(weighted(ITEMS.filter((i) => i.cat === cat))); }
      return this.makeItem(ITEM[id]);
    };
    if (table) {
      // one made before monsters carried their own things gets them now
      if (!m.kit) for (const [id, chance] of table.items || []) if (rand() < chance) dropped.push(make(id));
      if (table.gold && rand() < (table.goldP ?? 1)) {
        const amount = dice(...table.gold);
        const g = L.gold.find((o) => o.x === m.x && o.y === m.y);
        if (g) g.amount += amount; else L.gold.push({ x: m.x, y: m.y, amount });
        if (this.sees(m.x, m.y)) this.msg(`The ${d.n} drops ${amount} gold pieces.`, "gold");
      }
    } else if (!m.kit && d.b === "humanoid" && rand() < 0.1 + d.lv * 0.01) dropped.push(this.randomItem());
    if (d.lv >= 10 && (d.b === "humanoid" || d.fx?.weapon) && rand() < 1 / 25) { const a = this.randomArtifact(); if (a) dropped.push(a); }
    for (const it of dropped) L.items.push({ x: m.x, y: m.y, item: it, dropped: true });
    if (dropped.length && this.sees(m.x, m.y)) this.msg(`The ${d.n} drops ${dropped.map((it) => this.itemName(it, true)).join(" and ")}.`, "gold");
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
    this.levelIntrinsics(p.lvl, true);
    const up = Math.max(1, rnd(8) + 1 + this.conHp());
    p.maxhp += up; p.hp += up;
    p.skillSlots = Math.min(30, (p.skillSlots || 0) + 1);
    this.gainEnergyLevel?.();
    this.msg(`Welcome to experience level ${p.lvl}!`, "good");
    if (this.anyEnhance()) this.msg("You feel you could be more dangerous! (Journal: advance a skill.)", "good");
    this.emit({ t: "levelup" });
  }

  // Intrinsics a role or race gains at an experience level (all up to it at the start).
  levelIntrinsics(lvl, say) {
    const p = this.p;
    p.lvIntr ||= {};
    for (const [lv, id] of [...(LEVEL_INTR[this.char.role] || []), ...(LEVEL_INTR[this.char.race] || [])]) {
      if (say ? lv !== lvl : lv > lvl) continue;
      if (p.intr.includes(id)) continue;
      p.intr.push(id); p.lvIntr[id] = lv;
      if (say && LEVEL_TEXT[id]?.[0]) this.msg(LEVEL_TEXT[id][0], "good");
    }
  }
  // NetHack's mindless monsters: telepathy cannot sense them.
  mindless(m) { return ["blob", "fungus", "vortex", "light", "cube", "elemental"].includes(m.def.b) || /zombie|mummy|golem|skeleton/.test(m.def.n); }
  // NetHack's infravisible monsters: warm-blooded ones.
  infravisible(m) {
    const d = m.def;
    if (["blob", "cube", "elemental", "fungus", "ghost", "insect", "light", "lizard", "mimic", "snake", "vortex", "worm", "spider", "eye"].includes(d.b)) return false;
    return d.cls !== "undead" && !/golem|zombie|mummy|skeleton|lich|wraith|ghoul|vampire|Hollow/.test(d.n);
  }
  loseLevel() {
    const p = this.p;
    if (p.lvl <= 1) { this.hurtPlayer(rnd(6), "life drainage"); return; }
    p.lvl--; const down = rnd(8);
    p.skillSlots = Math.max(0, (p.skillSlots || 0) - 1);
    this.loseEnergyLevel();
    // intrinsics that came with the lost level go with it
    for (const [id, lv] of Object.entries(p.lvIntr || {})) if (lv > p.lvl) {
      delete p.lvIntr[id]; p.intr = p.intr.filter((e) => e !== id);
      if (LEVEL_TEXT[id]?.[1]) this.msg(LEVEL_TEXT[id][1], "bad");
    }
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
    // losehp(): the shape dies, and you are left as you were
    if (p.hp <= 0 && p.poly && !this.has("unchanging")) { this.rehumanize(); return; }
    if (p.hp <= 0) this.die(p.poly ? "being killed while stuck in creature form" : cause);
  }

  monsterHits(m) {
    const p = this.p;
    const d = m.def, fx = this.mfx(m);
    if (fx.explode) { this.explodeMonster(m); return; }
    if (!this.has("levitation")) this.wipeEngraving(p.x, p.y, 2);
    this.emit({ t: "attack", who: m.uid, to: [p.x, p.y], n: m.def.n });
    let ac = this.ac();
    const acv = ac >= 0 ? ac : -rnd(-ac);
    // a weapon in hand adds its enchantment to the blow, and its own damage (hitval, dmgval)
    const mw = this.mweapon(m);
    let tmp = acv + 10 + this.monLevel(m) + (mw ? mw.ench : 0);
    if (this.has("displace")) tmp -= 3;
    if (this.has("invis") && !this.mfx(m).seeinv) tmp -= 2;   // NetHack: -2 against what it cannot see
    if (p.para > 0) tmp += 4;
    if (tmp <= rnd(20)) { this.msg(`The ${d.n} misses.`); this.emit({ t: "miss", who: "P" }); return; }
    let dmg = d.at[0] ? dice(...d.at) : 0;
    if (mw && dmg) dmg = Math.max(1, dmg + dice(...mw.def.dmg) + mw.ench);
    if (ac < 0 && dmg) dmg = Math.max(1, dmg - rnd(-ac));
    if (fx.engulf && this.gulp(m)) return;
    if (fx.sticky) { p.held = m.uid; this.msg(`The ${d.n} touches you! You are stuck.`, "bad"); return; }
    if (fx.steal && p.gold > 0) {
      const amt = Math.min(p.gold, rnd(p.gold));
      p.gold -= amt;
      this.msg(`The ${d.n} hits you! Your purse feels lighter. The ${d.n} vanishes!`, "bad");
      const [tx, ty] = this.level.randomFloor((x, y) => !this.occupied(x, y) && !this.level.lit[this.level.idx(x, y)]);
      m.x = tx; m.y = ty; m.flee = 30; this.emit({ t: "teleport", who: m.uid });
      return;
    }
    if (fx.stealItem) {
      const loot = this.inv.filter((i) => !i.worn && i.def.cat !== "goal");
      if (loot.length) {
        const it = pick(loot); this.inv = this.inv.filter((o) => o !== it);
        this.emit({ t: "drop", uid: it.uid });
        m.carries = it;
        this.msg(`The ${d.n} stole ${this.itemName(it, true)}! The ${d.n} vanishes!`, "bad");
        const [tx, ty] = this.level.randomFloor((x, y) => !this.occupied(x, y));
        m.x = tx; m.y = ty; m.flee = 40; this.emit({ t: "teleport", who: m.uid });
        return;
      }
    }
    if (fx.rust) {
      const metal = SLOTS_ARMOR.map((sl) => this.gear[sl]).filter((a) => a && /iron|mail|plate|helm|shoes|gauntlet|shield/.test(a.def.id) && !/mithril|leather|crystal|dragon|elven/.test(a.def.id));
      if (metal.length) { const a = pick(metal); if (a.ench > -3) a.ench--; a.enchKnown = true; this.msg(`The ${d.n} touches you! Your ${a.def.name} rusts!`, "bad"); this.emit({ t: "gear" }); return; }
    }
    this.msg(mw ? `The ${d.n} ${/spear|dagger|knife|javelin|trident|lance|athame/.test(mw.def.id) ? "thrusts" : "swings"} its ${mw.def.name} and hits you!` : `The ${d.n} ${fx.weapon ? "swings at" : d.b === "humanoid" ? "hits" : fx.stone ? "touches" : "bites"} you!`, "bad");
    if (fx.el) {
      const res = { fire: "fireres", cold: "coldres", shock: "shockres" }[fx.el];
      if (res && this.has(res)) this.msg(`You are not harmed by the ${fx.el}.`);
      else { if (d.lv >= 2) dmg += rnd(Math.min(6, d.lv)) + Math.floor(d.lv / 3); this.msg(fx.el === "fire" ? "You are on fire!" : fx.el === "cold" ? "You're covered in frost!" : fx.el === "shock" ? "You get zapped!" : "You are covered in acid! It burns!", "bad"); }
      if (fx.el === "fire" && rand() < 0.3) this.burnScroll();
    }
    if (fx.para && rand() < 0.4) { if (this.has("freeaction")) this.msg("You momentarily stiffen."); else { p.para += rnd(4); this.msg("You are frozen!", "bad"); } }
    if (fx.stone && rand() < 0.35 && !p.stoned) this.startStoning(`a ${d.n}`);
    if (fx.blind && rand() < 0.4) { p.blind = Math.max(p.blind, 5 + rnd(10)); this.msg("You can't see!", "bad"); }
    if (fx.conf && rand() < 0.4) { p.conf = Math.max(p.conf, this.wisCut(5 + rnd(6))); this.msg("You are confused by its gaze!", "bad"); }
    // a were-beast's bite, one time in four (AD_WERE)
    if (fx.were && d.b !== "humanoid" && !rn(4) && !p.were && !this.over) this.catchLycanthropy(d.n);
    // to lay a bare hand, claw or tooth on a cockatrice is to turn to stone, whoever wears its shape
    if (p.poly && (this.polyIs("cockatrice") || this.polyIs("chickatrice")) && !mw && !fx.stone && fx.passive !== "stone" && !/golem|gargoyle|xorn|Medusa/.test(d.n) && m.hp > 0) { this.stoneMonster(m, true); return; }
    if (fx.disease && rand() < 0.15 && !p.sick) { p.sick = 25; p.sickCause = `a ${d.n}'s disease`; this.msg("You feel very sick.", "bad"); }
    if (fx.poison && rand() < 0.25) {
      if (this.poisonRes()) this.msg("The poison doesn't seem to affect you.");
      else if (rand() < 0.5) { this.msg(`The ${d.n}'s bite was poisoned!`, "bad"); this.changeAttr(rand() < 0.8 ? "str" : "con", -1); }
      else { this.msg("You feel very sick!", "bad"); dmg += rnd(6); }
    }
    if (fx.sleep && rand() < 0.33 && !this.has("freeaction") && !this.has("sleepres")) { p.para += this.wisCut(rnd(5)); this.msg("You suddenly fall asleep!", "bad"); }
    if (fx.drain && rand() < 0.3) this.loseLevel();
    this.hurtPlayer(dmg, `a ${d.n}`);
  }

  // A cockatrice's touch: five turns to find a cure (an acidic or lizard corpse).
  startStoning(cause) {
    const p = this.p;
    if (p.stoned || this.stoneProof()) return;
    p.stoned = 6; p.stoneCause = cause;
    this.msg("You are slowing down. You need a cure, fast!", "bad");
  }
  cureStoning(how) { if (this.p.stoned) { this.p.stoned = 0; this.msg(`${how} You feel limber!`, "good"); } }

  // A random unprotected scroll goes up in flames.
  burnScroll() {
    const sc = this.inv.filter((i) => i.def.cat === "scroll" || (i.def.cat === "spellbook" && rn(3) === 0));
    if (!sc.length) return;
    const it = pick(sc);
    this.msg(`Your ${it.qty > 1 ? this.plural(this.baseName(it)) + " catch" : this.baseName(it) + " catches"} fire and burn${it.qty > 1 ? "" : "s"}!`, "bad");
    this.removeOne(it);
  }

  // Spheres and gas spores burst: hurts everything next to them.
  explodeMonster(m) {
    const p = this.p, L = this.level, kind = this.mfx(m).explode, n = m.def.n;
    m.hp = 0;
    this.emit({ t: "die", who: m.uid, n });
    this.emit({ t: "burst", x: m.x, y: m.y, color: { fire: 0xff6020, cold: 0xa0e0ff, shock: 0xf0f0ff, blind: 0xfff080, boom: 0xa0a0a0 }[kind] || 0xffffff });
    L.monsters = L.monsters.filter((o) => o !== m);
    const near = cheb(m.x, m.y, p.x, p.y) <= 1;
    if (kind === "blind") { if (near && !p.blind) { p.blind = 10 + rnd(30); this.msg(`The ${n} explodes! You are blinded by a blast of light!`, "bad"); } return; }
    this.msg(`The ${n} explodes!`, "bad");
    if (kind === "boom") this.emit({ t: "trap", x: m.x, y: m.y, sprung: true, kind: "land mine" });
    const res = { fire: "fireres", cold: "coldres", shock: "shockres" }[kind];
    if (near) this.hurtPlayer(res && this.has(res) ? 0 : dice(4, 6), `a ${n}'s explosion`);
    for (const o of L.monsters.slice()) if (o.hp > 0 && cheb(o.x, o.y, m.x, m.y) <= 1) this.hurtMonster(o, dice(4, 6), "killed");
  }

  // A peaceful monster is attacked and turns on you.
  provoke(m) {
    if (m.tame) { m.tame = false; m.wasTame = true; m.peaceful = false; m.aware = true; this.msg(`Your ${m.def.n} turns on you!`, "bad"); return; }
    // NetHack's setmangry(): to strike the peaceful is a small sin, your own priest a great one
    if (m.priest) this.adjAlign(this.level.temple?.align === this.char.align ? -5 : 2);
    else this.adjAlign(-1);
    if (this.char.role === "samurai" && this.p.alignRec > -10) { this.msg("You dishonorably attack the innocent!", "bad"); this.adjAlign(-1); }
    m.peaceful = false; m.aware = true; m.wasPeaceful = true; m.stay = false; m.asleep = false;
    if (m.shk) this.angerShopkeeper(m);
    else this.msg(`You anger the ${m.def.n}!`, "bad");
    // NetHack's angry_guards(): the Watch does not stand by
    const watch = this.level.monsters.filter((o) => o.watch && o.hp > 0 && o.peaceful);
    if (watch.length && !m.shk) {
      for (const o of watch) { o.peaceful = false; o.aware = true; o.asleep = false; o.wasPeaceful = false; }
      this.msg(watch.some((o) => this.sees(o.x, o.y)) ? "The guards get angry!" : "You see angry guards approaching!", "bad");
    }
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
    if (/^(starv|strang|died|turned|disintegrated|digested|being killed)/.test(cause)) this.deathReason = cause.replace(/^being /, "");
    this.msg(`You die... (${this.deathReason})`, "bad");
    this.emit({ t: "dead" });
    this.gameEnded();
  }

  score() {
    return Math.max(0, Math.floor(this.p.xp + this.p.gold + 1000 * (this.maxDepth - 1) + 100 * this.p.kills + (this.won ? 50000 : 0)));
  }

  nutritionState() {
    const n = this.p.nutrition;
    return n < HUNGER.fainting ? "Fainting" : n < HUNGER.weak ? "Weak" : n < HUNGER.hungry ? "Hungry" : n > 1000 ? "Satiated" : "";
  }

  // ---------------------------------------------------------- monsters ----
  monsterTurn(m, distMap) {
    if (m.hp > 0 && m.def.alt) this.wereChange(m);
    const p = this.p, L = this.level, d = m.def, fx = this.mfx(m);
    if (m.hp <= 0) return;
    distMap = this.distFor(m, distMap); // flyers and swimmers find their own way to you
    if (fx.regen && m.hp < m.maxhp) m.hp++;
    if (m.sleepT > 0) { m.sleepT--; return; }
    if (m.guard) return;                 // the vault guard on duty: see secrets.js
    if (p.engulfed) {
      // you are inside one of them: it works on you, and the rest cannot get at you
      const e = this.engulfer();
      if (e === m) { this.carry(m); if (p.engulfed === m.uid && m.hp > 0) this.gulpTurn(m); return; }
      // m_move(): the others cannot get at you, and stand where they are unless they flee
      if (e && !m.tame && !m.peaceful) { if (d.sp && m.flee > 0) { m.flee--; this.stepMonster(m, (nx, ny) => this.awayScore(distMap, nx, ny)); } return; }
    }
    if (m.trappedT > 0) { m.trappedT--; if (cheb(m.x, m.y, this.p.x, this.p.y) === 1 && m.def.at[0]) this.monsterHits(m); return; }
    if (m.conf > 0) { m.conf--; if (rand() < 0.6) { this.stepMonster(m, () => rand()); return; } }
    if (m.blindT > 0) { m.blindT--; m.aware = false; }
    const dist = cheb(m.x, m.y, p.x, p.y);
    const sees = !!L.lit[L.idx(m.x, m.y)] && !(m.blindT > 0);
    if (this.has("aggravate")) { m.asleep = false; m.aware = true; }
    if (m.mimic) { if (dist === 1 && rand() < 0.15) { m.mimic = false; m.asleep = false; this.msg(`The chest grows teeth! It's a ${d.n}!`, "bad"); } return; }
    if (m.asleep) {
      if (sees && dist <= 6 && rand() < (this.has("stealth") ? 0.04 : 0.25)) m.asleep = false; else return;
    }
    if (m.tame) { this.petTurn(m, distMap); return; }
    if (m.foe) {
      const f = L.monsters.find((o) => o.uid === m.foe && o.hp > 0);
      if (f && cheb(f.x, f.y, m.x, m.y) === 1 && d.at[0] && rand() < 0.6) { this.monFight(m, f); return; }
      if (!f || cheb(f.x, f.y, m.x, m.y) > 3) m.foe = null;
    }
    if (m.peaceful) {
      if (!m.shk && this.museDefend(m)) return;
      if (m.shk) this.shopkeeperTurn(m, distMap);
      else if (m.stay) { /* sits still */ }
      else if (rand() < 0.5) this.stepMonster(m, (nx, ny) => (m.priest && L.roomOf[L.idx(nx, ny)] !== L.temple?.room ? -99 : rand()));
      return;
    }
    if (sees) m.aware = true;
    // hurt, it reaches for what will save it; otherwise for what makes it stronger
    if (this.museDefend(m) || (m.inv?.length && this.museMisc(m))) return;
    if (fx.gaze && this.gazeAttack(m)) return;
    if (fx.teleport && rand() < 0.08) {
      const [tx, ty] = L.randomFloor((x2, y2) => !this.occupied(x2, y2));
      if (sees) this.msg(`The ${d.n} vanishes!`);
      m.x = tx; m.y = ty; this.emit({ t: "teleport", who: m.uid }); return;
    }
    if (fx.summon && m.aware && sees && rand() < 0.04) {
      this.msg(`The ${d.n} gestures, and something answers its call!`, "bad");
      const pool = MONSTERS.filter((o) => o.b === d.b && o.lv < d.lv && o.lv >= d.lv - 6 && !o.nogen && !o.fx?.sea);
      if (pool.length) { const free = DIR8.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([x, y]) => L.open(x, y) && !this.occupied(x, y)); if (free.length) this.spawnMonster(pick(pool), ...pick(free)).aware = true; }
      return;
    }
    if (this.has("conflict") && cheb(m.x, m.y, p.x, p.y) <= 6 && rand() < 0.5) {
      const foe = L.monsters.find((o) => o !== m && o.hp > 0 && cheb(o.x, o.y, m.x, m.y) === 1);
      if (foe) {
        const dmg = d.at[0] ? dice(...d.at) : 1;
        if (this.sees(m.x, m.y)) this.msg(`The ${d.n} attacks the ${foe.def.n}!`);
        this.emit({ t: "attack", who: m.uid, to: [foe.x, foe.y], n: d.n });
        foe.hp -= dmg; this.emit({ t: "hurt", who: foe.uid, amount: dmg, n: foe.def.n });
        if (foe.hp <= 0) { foe.hp = 0; this.msg(`The ${foe.def.n} is killed!`); this.emit({ t: "die", who: foe.uid, n: foe.def.n }); this.dropCorpse(foe); if (foe.carries) { L.items.push({ x: foe.x, y: foe.y, item: foe.carries }); foe.carries = null; } L.monsters = L.monsters.filter((o) => o !== foe); }
        return;
      }
    }
    if (d.sp === 0) return;

    // NetHack's dochug(): "Monsters can move and then shoot on same turn; our hero can't."
    // Having moved, one that is still not next to you may use what reaches: a wand, a flask,
    // an arrow, its breath or a spell.
    const shoot = () => {
      if (this.over || m.hp <= 0 || m.sleepT > 0 || m.trappedT > 0 || !L.monsters.includes(m)) return;
      const far = cheb(m.x, m.y, p.x, p.y);
      if (far <= 1) return;
      if (ax === p.x && ay === p.y && m.inv?.length && this.museAttack(m, far)) return;
      this.monsterBreathes(m, ax, ay);
    };
    let ax = p.x, ay = p.y;
    if (m.flee > 0) {
      m.flee--;
      this.stepMonster(m, (nx, ny) => this.awayScore(distMap, nx, ny));
      shoot();
      return;
    }
    if (dist <= 2 && this.scaryAt(p.x, p.y) && !this.fearless(m)) { m.flee = Math.max(m.flee, 2 + rn(3)); this.stepMonster(m, (nx, ny) => this.awayScore(distMap, nx, ny)); return; }
    // Elbereth: it will not strike you in melee, and runs
    if (dist === 1 && (d.at[0] || fx.sticky) && this.elberethScares(m)) { this.stepMonster(m, (nx, ny) => this.awayScore(distMap, nx, ny)); return; }
    // NetHack's set_apparxy(): a monster that cannot see you invisible knows only roughly where
    // you are. One time in three it has you; otherwise it picks a square within one of you.
    if (this.has("invis") && !fx.seeinv && rn(3)) {
      for (let n = 0; n < 20; n++) {
        const gx = p.x - 1 + rn(3), gy = p.y - 1 + rn(3);
        if ((gx === m.x && gy === m.y) || (L.in(gx, gy) && L.pass(gx, gy, FLYING) && !L.closedDoor(gx, gy))) { ax = gx; ay = gy; break; }
      }
    }
    const found = ax === p.x && ay === p.y;
    if (!found && cheb(m.x, m.y, ax, ay) <= 1 && (d.at[0] || fx.sticky)) {
      // wildmiss(): it strikes where it thinks you are
      m.faced = ax === m.x && ay === m.y ? m.faced : [ax - m.x, ay - m.y];
      if (this.sees(m.x, m.y)) {
        this.emit({ t: "attack", who: m.uid, to: [ax, ay], n: d.n });
        this.msg(pick([`The ${d.n} swings wildly and misses!`, `The ${d.n} attacks a spot beside you.`, `The ${d.n} strikes at ${L.tile(ax, ay) === WATER ? "empty water" : "thin air"}!`]));
      }
      return;
    }
    // next to you it uses a wand or a flask instead of its blow, if it has one (mattacku)
    if (found && dist === 1 && m.inv?.length && this.museAttack(m, dist)) return;
    const adjacent = found && dist === 1 && (!(m.blindT > 0) || rand() < 0.5) && L.canStep(m.x, m.y, Math.sign(p.x - m.x), Math.sign(p.y - m.y), false, FLYING);
    if (adjacent && (d.at[0] || fx.sticky)) {
      if (fx.erratic && rand() < 0.3) { this.stepMonster(m, () => rand()); return; }
      m.faced = [p.x - m.x, p.y - m.y];
      if (d.alt) this.wereAttack(m);
      this.monsterHits(m);
      return;
    }
    // it gropes towards the square it has in mind
    if (!found && dist <= 2 && m.aware) { this.stepMonster(m, (nx, ny) => -cheb(nx, ny, ax, ay) + rand() * 0.1); return; }
    // it moves, and then looses what it has if it is still not upon you
    if (fx.erratic && rand() < 0.4) this.stepMonster(m, () => rand());
    else if (m.aware && distMap[L.idx(m.x, m.y)] >= 0 && distMap[L.idx(m.x, m.y)] < 25) {
      // of the squares that bring it as near, the one nearest as the crow flies (m_move's dist2)
      this.stepMonster(m, (nx, ny) => { const v = distMap[L.idx(nx, ny)]; return v < 0 ? -999 : -v - ((nx - ax) ** 2 + (ny - ay) ** 2) * 1e-4 + rand() * 1e-5; });
    } else if (rand() < 0.5) {
      this.stepMonster(m, () => rand());
    }
    shoot();
  }

  // Breath weapons and spells along a line, aimed at where it thinks you are.
  monsterBreathes(m, ax, ay) {
    const L = this.level, d = m.def, fx = this.mfx(m), p = this.p;
    if (!(fx.breath || fx.caster || fx.spit) || !L.lit[L.idx(m.x, m.y)] || m.blindT > 0) return false;
    const ldx = ax - m.x, ldy = ay - m.y, far = Math.max(Math.abs(ldx), Math.abs(ldy));
    if (!(ldx === 0 || ldy === 0 || Math.abs(ldx) === Math.abs(ldy)) || far > 7 || far <= 1) return false;
    const dir = [Math.sign(ldx), Math.sign(ldy)];
    // spitmu(): a splash of venom, the likelier the farther off you are (1 in 8 - distance)
    if (fx.spit && ax === p.x && ay === p.y && this.clearLine(m.x, m.y, p.x, p.y) && !rn(8 - far)) {
      m.faced = dir;
      if (this.sees(m.x, m.y)) this.msg(`The ${d.n} spits venom!`, "bad");
      const path = []; for (let i = 1; i <= far; i++) path.push([m.x + dir[0] * i, m.y + dir[1] * i]);
      this.emit({ t: "zap", kind: fx.spit === "acid" ? "acid" : "poison", path });
      const acid = fx.spit === "acid", tlev = acid ? Math.max(-4, 3 - far) + 8 : 8;
      if (this.ac() + tlev <= rnd(20)) { this.msg("You are almost hit by a splash of venom."); return true; }
      this.msg("You are hit by a splash of venom!", "bad");
      if (acid) {
        if (this.has("acidres")) this.msg("It doesn't seem to hurt you.");
        else { this.msg("It burns!", "bad"); this.hurtPlayer(rnd(6), `a splash of venom spat by ${/^[A-Z]/.test(d.n) ? "" : "a "}${d.n}`); }
      } else if (!p.blind) { this.msg("The venom blinds you.", "bad"); p.blind = Math.max(p.blind, rnd(25)); this.updateFOV(); }
      else this.msg("Your eyes sting.");
      return true;
    }
    if (!(fx.breath || fx.caster) || rand() >= 0.35) return false;
    m.faced = dir;
    const kind = fx.breath || "magic";
    this.msg(fx.breath ? `The ${d.n} breathes ${{ lightning: "lightning", disint: "a disintegration blast", magic: "magic missiles", acid: "acid", poison: "poison gas" }[kind] || kind}!` : `The ${d.n} casts a spell!`, "bad");
    this.ray(m, dir, kind, m);
    return true;
  }

  // A fleeing monster's step: the farther from you the better.
  awayScore(distMap, nx, ny) { const v = distMap[this.level.idx(nx, ny)], p = this.p; return v < 0 ? -999 : v + ((nx - p.x) ** 2 + (ny - p.y) ** 2) * 1e-4 + rand() * 1e-5; }

  // Hands open doors; giants and the like break locked ones; amorphous things ooze under.
  monsterOpens(m, state) {
    const d = m.def;
    if (state === D_LOCKED) return d.s >= 1.3 && d.b === "humanoid";
    return d.b === "humanoid" || d.b === "ghost" || d.b === "blob" || d.b === "vortex" || d.b === "elemental";
  }

  stepMonster(m, score) {
    if (this.p.grab === m.uid) return false;      // held fast in your grip
    const L = this.level, over = this.overOf(m);
    let best = null, bestS = -Infinity;
    const cur = score(m.x, m.y);
    for (const [dx, dy] of DIR8) {
      const nx = m.x + dx, ny = m.y + dy;
      if (!L.canStep(m.x, m.y, dx, dy, true, over) || this.occupied(nx, ny)) continue;
      if (L.portal && L.portal.x === nx && L.portal.y === ny) continue;
      if (L.closedDoor(nx, ny) && !this.monsterOpens(m, L.door(nx, ny))) continue;
      if (this.trapAt(nx, ny) && rand() < 0.8) continue; // monsters mostly know their traps
      // NetHack: a pet steps on a cursed thing only 1 time in 13 for each other way it could go
      if (m.tame && this.cursedAt(nx, ny)) {
        const others = DIR8.filter(([ex, ey]) => L.canStep(m.x, m.y, ex, ey, true, over) && !this.occupied(m.x + ex, m.y + ey) && !this.cursedAt(m.x + ex, m.y + ey)).length;
        if (others > 0 && rn(13 * others)) continue;
      }
      const s = score(nx, ny);
      if (s > bestS) { bestS = s; best = [dx, dy]; }
    }
    if (!best || bestS < cur) return;
    const [dx, dy] = best;
    if (L.closedDoor(m.x + dx, m.y + dy)) {
      // opening (or smashing) the door takes its move
      const k = L.idx(m.x + dx, m.y + dy), seen = L.lit[k];
      if (this.doorTrapped(m.x + dx, m.y + dy)) { this.doorBoomMonster(m, m.x + dx, m.y + dy); return; }
      if (L.doors[k] === D_LOCKED) { L.doors[k] = D_BROKEN; if (seen) this.msg(`The ${m.def.n} smashes down a door!`); this.emit({ t: "door", x: m.x + dx, y: m.y + dy, kind: "break" }); }
      else { L.doors[k] = D_OPEN; if (seen) this.msg(`The ${m.def.n} opens a door.`); this.emit({ t: "door", x: m.x + dx, y: m.y + dy, kind: "open" }); }
      this.updateFOV();
      return;
    }
    this.emit({ t: "move", who: m.uid, from: [m.x, m.y], to: [m.x + dx, m.y + dy] });
    m.faced = [dx, dy];
    m.x += dx; m.y += dy;
    if (m.tame && this.cursedAt(m.x, m.y) && this.sees(m.x, m.y)) this.msg(`${cap(this.petName(m))} moves only reluctantly.`);
    const t = this.trapAt(m.x, m.y);
    if (t) this.monsterTrap(m, t);
    if (m.hp > 0 && L.itemsAt(m.x, m.y).length) this.monsterPickup(m);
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
    const load = this.burden();
    if (load >= 2 && this.turn % 2) burn += 1; // Stressed: hungrier
    if (load >= 3 && this.turn % (load >= 4 ? 10 : 30) === 0 && p.hp > 1) { p.hp--; if (p.hp <= 3) this.msg("You pass out from exertion!", "bad"), p.para += 2; }
    // every 20 turns each worn ring and amulet costs one more, as in NetHack
    if (this.turn % 20 === 0) burn += [this.gear.ringL, this.gear.ringR, this.gear.amulet].filter(Boolean).length;
    const before = this.nutritionState();
    p.nutrition -= burn;
    const after = this.nutritionState();
    const hungerMsg = { Hungry: "You are beginning to feel hungry.", Weak: "You feel weak from hunger.", Fainting: "You faint from lack of food." }[after];
    if (after !== before && hungerMsg) this.msg(hungerMsg, "bad");
    if (p.nutrition < HUNGER.fainting && rand() < 0.1 && !p.para) { p.para += rnd(4); }
    if (p.nutrition < HUNGER.starved) return this.die("starved to death");
    // healing
    if (this.has("regen") && p.hp < p.maxhp) p.hp++;
    else if (load < 2 && p.hp < p.maxhp && this.turn % Math.max(3, 20 - p.lvl * 2) === 0) p.hp++;
    this.regenEnergy?.(load);
    // statuses
    if (p.prayTimeout > 0) p.prayTimeout--;
    // luck drifts back to where the moon and the calendar put it, unless a luckstone holds it
    const base = this.baseLuck();
    if (p.luck !== base && this.turn % (p.anger || this.hasCrown?.() ? 300 : 600) === 0) {
      const stone = this.inv.find((i) => i.def.id === "luckstone"), keep = stone ? (stone.buc === "b" ? 1 : stone.buc === "c" ? -1 : 0) : null;
      if (p.luck > base && (keep === null || keep < 0)) p.luck--;
      else if (p.luck < base && (keep === null || keep > 0)) p.luck++;
    }
    for (const l of this.inv) if (l.lit && l.fuel > 0 && --l.fuel === 0) { l.lit = false; this.msg(l.def.id === "brass lantern" ? "Your lantern has run out of power." : "Your lamp has run out of oil."); this.updateFOV(); }
    if (p.face && p.face.def.id !== "lenses") p.blind = Math.max(p.blind, 2);
    if (p.conf > 0 && --p.conf === 0) this.msg("You feel less confused now.");
    if (p.blind > 0 && --p.blind === 0) this.msg("You can see again.");
    if (p.stun > 0 && --p.stun === 0) this.msg("You feel a bit steadier now.");
    if (p.fast > 0 && --p.fast === 0) this.msg("You feel yourself slow down.");
    if (p.tmp) for (const k of Object.keys(p.tmp)) if (p.tmp[k] > 0 && --p.tmp[k] === 0 && !this.has(k)) {
      const say = { invis: "Your body seems to fade into view.", levitation: "You float gently to the floor.", halluc: "Everything looks SO boring now.", seeinv: "Your vision dims a little." }[k];
      if (say) this.msg(say);
      if (k === "levitation") this.arrive();
    }
    this.studyWatch();
    if (p.para > 0 && --p.para === 0) { if (p.study) this.finishStudy(); else this.msg("You can move again."); }
    if (p.strangle > 0) {
      p.strangle--;
      if (p.strangle) this.msg(`You find it hard to breathe. (${p.strangle})`, "bad");
      if (p.strangle === 0 && this.gear.amulet?.def.effect === "strangle") { this.die("strangled by an amulet"); return; }
    }
    if (p.stoned > 0) {
      p.stoned--;
      const say = ["", "You are a statue.", "You are turning to stone.", "Your limbs have turned to stone.", "Your limbs are stiffening.", "You are slowing down."][p.stoned];
      if (p.stoned === 0) { this.die(`turned to stone by ${p.stoneCause}`); return; }
      if (say) this.msg(say, "bad");
    }
    if (p.legs > 0 && --p.legs === 0) this.msg("Your leg feels better.");
    this.polyTick();
    if (this.has("restful") && rand() < 0.01 && !this.has("sleepres") && !p.para) { p.para += rnd(6); this.msg("You fall asleep.", "bad"); }
    if (this.has("fumble") && rand() < 0.03 && !p.para) { p.para += 1; this.msg("You trip over something.", "bad"); }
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
    this.vaultTick();
    // corpses on the floor rot away
    if (this.turn % 10 === 0) L.items = L.items.filter((fi) => !fi.item.def.corpse || CORPSE_FX[fi.item.def.corpse.n]?.fresh || this.corpseAge(fi.item) < 260);
    this.realmTurn();
    if (this.over) return;
    // new monsters now and then (the boulder halls stay as they are)
    if (rand() < 1 / 70 && !L.puzzle) this.spawnRandomMonster();
    this.updateFOV();
  }

  // Let paralysed time pass (called by the loop while the hero can't act).
  passTurn() { if (!this.over && this.p.para > 0) this.endTurn(); }

  updateFOV() {
    const L = this.level, p = this.p;
    if (p.engulfed && this.engulfer()) {
      // swallowed: you see the inside of it and nothing else
      L.lit.fill(0); L.lit[L.idx(p.x, p.y)] = 1; L.seen[L.idx(p.x, p.y)] = 1;
      if (!L.mvis || L.mvis.length !== L.lit.length) L.mvis = new Uint8Array(L.lit.length);
      L.mvis.fill(0);
      return;
    }
    computeFOV(L, p.x, p.y, p.blind ? 1 : (this.has("keen") ? 9 : 7) + (this.inv.some((l) => l.lit) ? 2 : 0), L.lit);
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
    // Where you can make out a monster, as in NetHack: next to you, in the room you are in,
    // or in a lit room you can see into. Your torch shows the stone, not what lurks further off.
    if (!L.mvis || L.mvis.length !== L.lit.length) L.mvis = new Uint8Array(L.lit.length);
    const roomAt = (k) => (L.roomOf[k] >= 0 ? L.roomOf[k] : L.wallOf[k]);
    const here = roomAt(L.idx(p.x, p.y)), hereIn = L.roomOf[L.idx(p.x, p.y)];
    for (let k = 0; k < L.lit.length; k++) {
      if (!L.lit[k]) { L.mvis[k] = 0; continue; }
      const x = k % L.w, y = (k / L.w) | 0, r = roomAt(k);
      L.mvis[k] = cheb(x, y, p.x, p.y) <= 1 || (r >= 0 && ((hereIn >= 0 ? r === hereIn : r === here) || L.rooms[r].lit) && this.clearLine(p.x, p.y, x, y)) ? 1 : 0;
    }
    if (p.blind && this.has("telepathy"))
      for (const m of L.monsters) if (m.hp > 0 && !this.mindless(m)) L.mvis[L.idx(m.x, m.y)] = 1;
    // what lies on the floor where you can see is what you remember being there
    for (const fi of L.items) if (L.lit[L.idx(fi.x, fi.y)]) fi.seen = true;
    for (const g of L.gold) if (L.lit[L.idx(g.x, g.y)]) g.seen = true;
    if (this.has("infravision") && !p.blind)
      for (const m of L.monsters) if (m.hp > 0 && this.infravisible(m) && cheb(m.x, m.y, p.x, p.y) <= 40 && this.clearLine(p.x, p.y, m.x, m.y)) L.mvis[L.idx(m.x, m.y)] = 1;
  }
  // A flash of light shows the stone around you and what lies on it, as far as nothing blocks the view.
  lightAround() {
    const L = this.level, p = this.p, at = new Set();
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
      const X = p.x + x, Y = p.y + y;
      if (!L.in(X, Y) || x * x + y * y >= 40 || !this.clearLine(p.x, p.y, X, Y)) continue;
      L.seen[L.idx(X, Y)] = 1; at.add(L.idx(X, Y));
    }
    for (const fi of L.items) if (at.has(L.idx(fi.x, fi.y)) && L.open(fi.x, fi.y)) fi.seen = true;
    for (const g of L.gold) if (at.has(L.idx(g.x, g.y))) g.seen = true;
  }
  // A straight line between two spots that no wall or shut door blocks (either way of rounding).
  clearLine(x0, y0, x1, y1) {
    const L = this.level, n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    const walk = (bias) => {
      for (let i = 1; i < n; i++) {
        const fx = x0 + ((x1 - x0) * i) / n, fy = y0 + ((y1 - y0) * i) / n;
        const x = Math.round(fx + bias), y = Math.round(fy + bias);
        if (!L.clear(x, y) || L.closedDoor(x, y)) return false;
      }
      return true;
    };
    return walk(0) || walk(-0.001) || walk(0.001);
  }
  // Can you see a monster standing at x, y? (mvis also holds what infravision shows)
  sees(x, y) { const L = this.level; return !!(L.mvis ? L.mvis[L.idx(x, y)] : L.lit[L.idx(x, y)]); }
}

installSkills(Game);
installSpells(Game);
installCommands(Game);
installSave(Game, { corpseDef, getUid: () => uidCounter, setUid: (n) => { uidCounter = n; } });
installRealm(Game);
installKick(Game);
installWish(Game);
installStatues(Game, { statueDef });
installMuse(Game);
installEngulf(Game);
installPoly(Game);
installMigrate(Game);
installPolyObj(Game);
installForm(Game);
installSecrets(Game, { corpseDef });
