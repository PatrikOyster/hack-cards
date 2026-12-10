// Game data: monsters, items and the random appearances of unidentified items.
// Inspired by classic dungeon-crawl roguelikes, with our own world and goal.

// ---------------------------------------------------------------- random ----
let seed = (Math.random() * 2 ** 31) | 0;
export function rand() {
  // mulberry32
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const rn = (n) => Math.floor(rand() * n);           // 0..n-1
export const rnd = (n) => 1 + rn(n);                        // 1..n
export const dice = (n, s) => { let t = 0; for (let i = 0; i < n; i++) t += rnd(s); return t; };
export const pick = (a) => a[rn(a.length)];
export function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rn(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function weighted(list, w = (x) => x.prob ?? 1) {
  let total = 0; for (const x of list) total += w(x);
  let r = rand() * total;
  for (const x of list) { r -= w(x); if (r < 0) return x; }
  return list[list.length - 1];
}

// -------------------------------------------------------------- monsters ----
// b: body plan for the 3D model, c: colour, s: size (metres-ish),
// lv: level, sp: speed (player = 12), ac: armour class (lower is better),
// at: [dice, sides] melee damage, fx: special behaviour.
export const MONSTERS = [
  { n: "newt", b: "lizard", c: 0xd8c040, s: 0.4, lv: 0, sp: 6, ac: 8, at: [1, 3] },
  { n: "sewer rat", b: "rodent", c: 0x7d6b5c, s: 0.42, lv: 0, sp: 12, ac: 7, at: [1, 3] },
  { n: "jackal", b: "quad", c: 0xb08850, s: 0.55, lv: 0, sp: 12, ac: 7, at: [1, 2], fx: { group: 3 } },
  { n: "lichen", b: "fungus", c: 0x9ad08a, s: 0.5, lv: 0, sp: 1, ac: 9, at: [0, 0], fx: { sticky: true } },
  { n: "kobold", b: "humanoid", c: 0x7a8a3a, s: 0.55, lv: 0, sp: 6, ac: 10, at: [1, 4], fx: { weapon: true, ears: true } },
  { n: "goblin", b: "humanoid", c: 0x5f8a46, s: 0.6, lv: 0, sp: 6, ac: 10, at: [1, 6], fx: { weapon: true, ears: true } },
  { n: "gecko", b: "lizard", c: 0x40c0a0, s: 0.4, lv: 1, sp: 6, ac: 8, at: [1, 3] },
  { n: "acid blob", b: "blob", c: 0x9be05a, s: 0.45, lv: 1, sp: 3, ac: 8, at: [0, 0], fx: { passive: "acid" } },
  { n: "yellow mold", b: "fungus", c: 0xe8d040, s: 0.5, lv: 1, sp: 0, ac: 9, at: [0, 0], fx: { passive: "sting" } },
  { n: "giant rat", b: "rodent", c: 0x5e4c3e, s: 0.55, lv: 1, sp: 10, ac: 7, at: [1, 3] },
  { n: "large kobold", b: "humanoid", c: 0xa05030, s: 0.7, lv: 1, sp: 6, ac: 10, at: [2, 4], fx: { weapon: true, ears: true } },
  { n: "hobgoblin", b: "humanoid", c: 0x8a6a3a, s: 0.8, lv: 1, sp: 9, ac: 10, at: [1, 6], fx: { weapon: true, ears: true } },
  { n: "gnome", b: "humanoid", c: 0x8a5a2a, s: 0.5, lv: 1, sp: 6, ac: 10, at: [1, 6], fx: { hat: 0xb03030, beard: 0xeeeeee } },
  { n: "coyote", b: "quad", c: 0x9a7a5a, s: 0.55, lv: 1, sp: 12, ac: 7, at: [1, 3], fx: { group: 2 } },
  { n: "cave spider", b: "spider", c: 0x8a8a8a, s: 0.35, lv: 1, sp: 12, ac: 3, at: [1, 2], fx: { group: 3 } },
  { n: "garter snake", b: "snake", c: 0x4a9a3a, s: 0.5, lv: 1, sp: 8, ac: 8, at: [1, 2] },
  { n: "killer bee", b: "insect", c: 0xf0c020, s: 0.32, lv: 3, sp: 18, ac: -1, at: [1, 3], fx: { poison: true, group: 3, fly: true } },
  { n: "floating eye", b: "eye", c: 0x4a7adf, s: 0.5, lv: 2, sp: 1, ac: 9, at: [0, 0], fx: { passive: "paralyze", fly: true } },
  { n: "giant bat", b: "bat", c: 0x6a4030, s: 0.5, lv: 2, sp: 22, ac: 8, at: [1, 6], fx: { erratic: true, fly: true } },
  { n: "homunculus", b: "humanoid", c: 0x3f9a4a, s: 0.45, lv: 2, sp: 12, ac: 6, at: [1, 3], fx: { sleep: true, wings: true } },
  { n: "dwarf", b: "humanoid", c: 0xb04030, s: 0.6, lv: 2, sp: 6, ac: 10, at: [1, 8], fx: { weapon: true, beard: 0xc06020, helm: true } },
  { n: "giant ant", b: "insect", c: 0x6a3a22, s: 0.55, lv: 2, sp: 18, ac: 3, at: [1, 4] },
  { n: "hill orc", b: "humanoid", c: 0xa8a040, s: 0.8, lv: 3, sp: 9, ac: 10, at: [1, 6], fx: { weapon: true, tusks: true, group: 3 } },
  { n: "gnome lord", b: "humanoid", c: 0x2a50a0, s: 0.58, lv: 3, sp: 8, ac: 10, at: [1, 8], fx: { hat: 0x2a50c0, beard: 0xeeeeee } },
  { n: "imp", b: "humanoid", c: 0xc03020, s: 0.45, lv: 3, sp: 12, ac: 2, at: [1, 4], fx: { horns: true, tail: true, regen: true } },
  { n: "zombie", b: "humanoid", c: 0x6e8a5a, s: 0.8, lv: 3, sp: 6, ac: 9, at: [1, 8], fx: { zombie: true } },
  { n: "water moccasin", b: "snake", c: 0x8a3a2a, s: 0.6, lv: 4, sp: 15, ac: 3, at: [1, 6], fx: { poison: true } },
  { n: "soldier ant", b: "insect", c: 0x2a4aa0, s: 0.65, lv: 3, sp: 18, ac: 3, at: [2, 4], fx: { poison: true, group: 2 } },
  { n: "dwarf lord", b: "humanoid", c: 0x2a5ab0, s: 0.62, lv: 4, sp: 6, ac: 10, at: [2, 4], fx: { weapon: true, beard: 0x804020, helm: true } },
  { n: "snake", b: "snake", c: 0x8a6a3a, s: 0.7, lv: 4, sp: 15, ac: 3, at: [1, 6], fx: { poison: true } },
  { n: "wolf", b: "quad", c: 0x7a7a80, s: 0.75, lv: 5, sp: 12, ac: 4, at: [2, 4], fx: { group: 2 } },
  { n: "giant beetle", b: "insect", c: 0x1c1c22, s: 0.9, lv: 5, sp: 6, ac: 4, at: [3, 6] },
  { n: "leprechaun", b: "humanoid", c: 0x30a040, s: 0.45, lv: 5, sp: 15, ac: 8, at: [1, 2], fx: { hat: 0x208030, steal: true } },
  { n: "giant spider", b: "spider", c: 0x6a3a8a, s: 0.9, lv: 5, sp: 15, ac: 4, at: [2, 4], fx: { poison: true } },
  { n: "gnome king", b: "humanoid", c: 0x9a2ab0, s: 0.66, lv: 5, sp: 10, ac: 10, at: [2, 6], fx: { crown: true, beard: 0xeeeeee } },
  { n: "ogre", b: "humanoid", c: 0x8a7a4a, s: 1.15, lv: 5, sp: 10, ac: 5, at: [2, 5], fx: { weapon: true, tusks: true } },
  { n: "gelatinous cube", b: "cube", c: 0x60e0e0, s: 0.9, lv: 6, sp: 6, ac: 8, at: [2, 4], fx: { passive: "paralyze" } },
  { n: "cobra", b: "snake", c: 0x2a4a9a, s: 0.8, lv: 6, sp: 18, ac: 2, at: [2, 4], fx: { poison: true, hood: true } },
  { n: "mummy", b: "humanoid", c: 0xd8c8a0, s: 0.85, lv: 6, sp: 12, ac: 4, at: [2, 6], fx: { wrapped: true } },
  { n: "wraith", b: "ghost", c: 0x2a2a3a, s: 0.85, lv: 6, sp: 12, ac: 4, at: [1, 6], fx: { drain: true, fly: true } },
  { n: "crocodile", b: "lizard", c: 0x4a6a2a, s: 1.1, lv: 6, sp: 9, ac: 5, at: [1, 12] },
  { n: "warg", b: "quad", c: 0x4a3a2a, s: 0.95, lv: 7, sp: 12, ac: 4, at: [2, 6], fx: { group: 2 } },
  { n: "troll", b: "humanoid", c: 0x4a7a3a, s: 1.2, lv: 7, sp: 12, ac: 4, at: [2, 8], fx: { regen: true, ears: true } },
  { n: "hill giant", b: "humanoid", c: 0x9a7a60, s: 1.45, lv: 8, sp: 10, ac: 6, at: [2, 8], fx: { weapon: true } },
  { n: "stone golem", b: "humanoid", c: 0x8a8a90, s: 1.25, lv: 9, sp: 6, ac: 5, at: [3, 8], fx: { golem: true } },
  { n: "vampire", b: "humanoid", c: 0xd8d0d8, s: 0.85, lv: 10, sp: 12, ac: 1, at: [1, 8], fx: { cape: 0x600010, drain: true, regen: true } },
  { n: "purple worm", b: "worm", c: 0x7a3a9a, s: 1.3, lv: 11, sp: 9, ac: 6, at: [2, 8] },
  { n: "lich", b: "humanoid", c: 0xc8c8b0, s: 0.85, lv: 11, sp: 6, ac: 0, at: [1, 10], fx: { robe: 0x3a2a5a, caster: true, skull: true } },
  { n: "minotaur", b: "humanoid", c: 0x6a4028, s: 1.4, lv: 12, sp: 15, ac: 6, at: [3, 10], fx: { horns: true, weapon: true } },
  { n: "white dragon", b: "dragon", c: 0xe8f0f8, s: 1.3, lv: 13, sp: 9, ac: -1, at: [3, 8], fx: { breath: "cold", fly: true } },
  { n: "red dragon", b: "dragon", c: 0xc02818, s: 1.35, lv: 14, sp: 9, ac: -1, at: [3, 8], fx: { breath: "fire", fly: true } },
  { n: "blue dragon", b: "dragon", c: 0x2850c8, s: 1.35, lv: 15, sp: 9, ac: -1, at: [3, 8], fx: { breath: "lightning", fly: true } },
];
// The final guardian, met only on the last level.
export const BOSS = {
  n: "the Hollow King", b: "humanoid", c: 0x9aa0b0, s: 1.35, lv: 16, sp: 12, ac: -3, at: [3, 8],
  fx: { robe: 0x201030, caster: true, skull: true, crown: true, regen: true, unique: true },
};
export const MAX_DEPTH = 12;

// ----------------------------------------------------------------- items ----
// prob: relative chance within its category.
export const ITEMS = [
  // weapons: dmg [dice, sides]
  { id: "dagger", cat: "weapon", name: "dagger", dmg: [1, 4], prob: 8, shape: "dagger", thrown: true },
  { id: "short sword", cat: "weapon", name: "short sword", dmg: [1, 6], prob: 8, shape: "sword", len: 0.7 },
  { id: "long sword", cat: "weapon", name: "long sword", dmg: [1, 8], prob: 6, shape: "sword", len: 0.95 },
  { id: "two-handed sword", cat: "weapon", name: "two-handed sword", dmg: [1, 12], prob: 3, shape: "sword", len: 1.25 },
  { id: "axe", cat: "weapon", name: "axe", dmg: [1, 6], prob: 6, shape: "axe" },
  { id: "battle-axe", cat: "weapon", name: "battle-axe", dmg: [1, 10], prob: 3, shape: "axe", big: true },
  { id: "mace", cat: "weapon", name: "mace", dmg: [2, 3], prob: 6, shape: "mace" },
  { id: "morning star", cat: "weapon", name: "morning star", dmg: [2, 4], prob: 4, shape: "mace", spiky: true },
  { id: "war hammer", cat: "weapon", name: "war hammer", dmg: [1, 7], prob: 4, shape: "hammer" },
  { id: "spear", cat: "weapon", name: "spear", dmg: [1, 8], prob: 5, shape: "spear", thrown: true },
  { id: "quarterstaff", cat: "weapon", name: "quarterstaff", dmg: [1, 6], prob: 4, shape: "staff" },
  { id: "bow", cat: "weapon", name: "bow", dmg: [1, 2], prob: 4, shape: "bow", launcher: "arrow" },
  { id: "arrow", cat: "weapon", name: "arrow", dmg: [1, 6], prob: 6, shape: "arrow", thrown: true, ammo: "arrow" },
  { id: "katana", cat: "weapon", name: "katana", dmg: [1, 10], prob: 2, shape: "sword", len: 1.05, curved: true },

  // armor: ac bonus, slot
  { id: "leather armor", cat: "armor", slot: "body", name: "leather armor", ac: 2, prob: 8, shape: "body", tint: 0x7a4a2a },
  { id: "studded leather armor", cat: "armor", slot: "body", name: "studded leather armor", ac: 3, prob: 5, shape: "body", tint: 0x6a3a1a, studs: true },
  { id: "ring mail", cat: "armor", slot: "body", name: "ring mail", ac: 3, prob: 5, shape: "body", tint: 0x9a9a9a },
  { id: "scale mail", cat: "armor", slot: "body", name: "scale mail", ac: 4, prob: 4, shape: "body", tint: 0x8a8a70 },
  { id: "chain mail", cat: "armor", slot: "body", name: "chain mail", ac: 5, prob: 4, shape: "body", tint: 0xb0b0b8 },
  { id: "splint mail", cat: "armor", slot: "body", name: "splint mail", ac: 6, prob: 2, shape: "body", tint: 0x7a8090 },
  { id: "plate mail", cat: "armor", slot: "body", name: "plate mail", ac: 7, prob: 2, shape: "body", tint: 0xd0d4dc, plate: true },
  { id: "leather cap", cat: "armor", slot: "head", name: "leather cap", ac: 1, prob: 5, shape: "helm", tint: 0x7a4a2a },
  { id: "iron helm", cat: "armor", slot: "head", name: "iron helm", ac: 2, prob: 4, shape: "helm", tint: 0xa0a4ac },
  { id: "small shield", cat: "armor", slot: "shield", name: "small shield", ac: 1, prob: 5, shape: "shield", tint: 0x8a5a2a },
  { id: "large shield", cat: "armor", slot: "shield", name: "large shield", ac: 2, prob: 3, shape: "shield", tint: 0x9aa0a8, big: true },
  { id: "leather cloak", cat: "armor", slot: "cloak", name: "leather cloak", ac: 1, prob: 4, shape: "cloak", tint: 0x5a3a20 },
  { id: "cloak of protection", cat: "armor", slot: "cloak", name: "cloak of protection", ac: 3, prob: 2, shape: "cloak", tint: 0x3a4a9a },
  { id: "cloak of displacement", cat: "armor", slot: "cloak", name: "cloak of displacement", ac: 1, prob: 2, shape: "cloak", tint: 0x6a3a8a, effect: "displace" },
  { id: "low boots", cat: "armor", slot: "boots", name: "low boots", ac: 1, prob: 5, shape: "boots", tint: 0x5a3a20 },
  { id: "iron shoes", cat: "armor", slot: "boots", name: "iron shoes", ac: 2, prob: 3, shape: "boots", tint: 0x8a8a90 },
  { id: "speed boots", cat: "armor", slot: "boots", name: "speed boots", ac: 1, prob: 1, shape: "boots", tint: 0xc04030, effect: "speed" },
  { id: "leather gloves", cat: "armor", slot: "gloves", name: "leather gloves", ac: 1, prob: 5, shape: "gloves", tint: 0x7a4a2a },
  { id: "gauntlets of power", cat: "armor", slot: "gloves", name: "gauntlets of power", ac: 1, prob: 1, shape: "gloves", tint: 0xc0a040, effect: "power" },

  // rings: unidentified until worn and noticed (or identified)
  { id: "ring of protection", cat: "ring", name: "ring of protection", prob: 4, effect: "protection", charged: true },
  { id: "ring of regeneration", cat: "ring", name: "ring of regeneration", prob: 3, effect: "regen" },
  { id: "ring of increase damage", cat: "ring", name: "ring of increase damage", prob: 3, effect: "damage", charged: true },
  { id: "ring of increase accuracy", cat: "ring", name: "ring of increase accuracy", prob: 3, effect: "accuracy", charged: true },
  { id: "ring of free action", cat: "ring", name: "ring of free action", prob: 2, effect: "freeaction" },
  { id: "ring of poison resistance", cat: "ring", name: "ring of poison resistance", prob: 3, effect: "poisonres" },
  { id: "ring of fire resistance", cat: "ring", name: "ring of fire resistance", prob: 2, effect: "fireres" },
  { id: "ring of slow digestion", cat: "ring", name: "ring of slow digestion", prob: 2, effect: "slowdigest" },
  { id: "ring of hunger", cat: "ring", name: "ring of hunger", prob: 2, effect: "hunger", bad: true },
  { id: "ring of teleportation", cat: "ring", name: "ring of teleportation", prob: 2, effect: "teleportitis", bad: true },

  // amulets
  { id: "amulet of life saving", cat: "amulet", name: "amulet of life saving", prob: 2, effect: "lifesave" },
  { id: "amulet versus poison", cat: "amulet", name: "amulet versus poison", prob: 3, effect: "poisonres" },
  { id: "amulet of strangulation", cat: "amulet", name: "amulet of strangulation", prob: 2, effect: "strangle", bad: true },

  // potions
  { id: "potion of healing", cat: "potion", name: "potion of healing", prob: 10 },
  { id: "potion of extra healing", cat: "potion", name: "potion of extra healing", prob: 5 },
  { id: "potion of full healing", cat: "potion", name: "potion of full healing", prob: 1 },
  { id: "potion of gain level", cat: "potion", name: "potion of gain level", prob: 2 },
  { id: "potion of gain ability", cat: "potion", name: "potion of gain ability", prob: 3 },
  { id: "potion of speed", cat: "potion", name: "potion of speed", prob: 4 },
  { id: "potion of see invisible", cat: "potion", name: "potion of see invisible", prob: 3 },
  { id: "potion of sickness", cat: "potion", name: "potion of sickness", prob: 4, bad: true },
  { id: "potion of confusion", cat: "potion", name: "potion of confusion", prob: 4, bad: true },
  { id: "potion of blindness", cat: "potion", name: "potion of blindness", prob: 3, bad: true },
  { id: "potion of sleeping", cat: "potion", name: "potion of sleeping", prob: 3, bad: true },
  { id: "potion of booze", cat: "potion", name: "potion of booze", prob: 3 },
  { id: "potion of water", cat: "potion", name: "potion of water", prob: 3, fixedLook: "clear" },

  // scrolls
  { id: "scroll of identify", cat: "scroll", name: "scroll of identify", prob: 14 },
  { id: "scroll of enchant weapon", cat: "scroll", name: "scroll of enchant weapon", prob: 6 },
  { id: "scroll of enchant armor", cat: "scroll", name: "scroll of enchant armor", prob: 6 },
  { id: "scroll of remove curse", cat: "scroll", name: "scroll of remove curse", prob: 5 },
  { id: "scroll of teleportation", cat: "scroll", name: "scroll of teleportation", prob: 5 },
  { id: "scroll of magic mapping", cat: "scroll", name: "scroll of magic mapping", prob: 4 },
  { id: "scroll of fire", cat: "scroll", name: "scroll of fire", prob: 3, bad: true },
  { id: "scroll of create monster", cat: "scroll", name: "scroll of create monster", prob: 3, bad: true },
  { id: "scroll of scare monster", cat: "scroll", name: "scroll of scare monster", prob: 3 },
  { id: "scroll of light", cat: "scroll", name: "scroll of light", prob: 4 },

  // wands: zapped in a direction
  { id: "wand of striking", cat: "wand", name: "wand of striking", prob: 6, ray: "force" },
  { id: "wand of magic missile", cat: "wand", name: "wand of magic missile", prob: 5, ray: "magic" },
  { id: "wand of fire", cat: "wand", name: "wand of fire", prob: 3, ray: "fire" },
  { id: "wand of cold", cat: "wand", name: "wand of cold", prob: 3, ray: "cold" },
  { id: "wand of lightning", cat: "wand", name: "wand of lightning", prob: 3, ray: "lightning" },
  { id: "wand of sleep", cat: "wand", name: "wand of sleep", prob: 4, ray: "sleep" },
  { id: "wand of slow monster", cat: "wand", name: "wand of slow monster", prob: 4, ray: "slow" },
  { id: "wand of teleportation", cat: "wand", name: "wand of teleportation", prob: 3, ray: "teleport" },
  { id: "wand of digging", cat: "wand", name: "wand of digging", prob: 4, ray: "dig" },

  // food
  { id: "food ration", cat: "food", name: "food ration", nutrition: 800, prob: 10, shape: "ration" },
  { id: "apple", cat: "food", name: "apple", nutrition: 50, prob: 6, shape: "apple" },
  { id: "carrot", cat: "food", name: "carrot", nutrition: 50, prob: 4, shape: "carrot" },
  { id: "fortune cookie", cat: "food", name: "fortune cookie", nutrition: 40, prob: 3, shape: "cookie" },
  { id: "meat stick", cat: "food", name: "meat stick", nutrition: 300, prob: 4, shape: "meat" },
  { id: "travel bread", cat: "food", name: "travel bread", nutrition: 600, prob: 3, shape: "bread" },

  // the goal
  { id: "ember crown", cat: "goal", name: "the Ember Crown", prob: 0 },
];
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export const CATEGORY_PROB = { weapon: 10, armor: 10, ring: 3, amulet: 1, potion: 16, scroll: 15, wand: 4, food: 12 };
// Categories whose look is shuffled each game, so you must find out what they do.
export const UNIDENTIFIED = new Set(["ring", "amulet", "potion", "scroll", "wand"]);
export const STACKS = new Set(["potion", "scroll", "food"]);

export const CATEGORY_LABEL = {
  weapon: "Weapon", armor: "Armor", ring: "Ring", amulet: "Amulet", potion: "Potion",
  scroll: "Scroll", wand: "Wand", food: "Food", goal: "Relic",
};

// Appearance pools: { name, hex } — names are what an unidentified card says.
const POTION_LOOKS = [
  ["ruby", 0xd0203a], ["pink", 0xf080b0], ["orange", 0xf08020], ["yellow", 0xf0e040], ["emerald", 0x20c060],
  ["dark green", 0x1a6a30], ["cyan", 0x30e0e0], ["sky blue", 0x70b0f0], ["indigo", 0x4030a0], ["magenta", 0xd030c0],
  ["puce", 0xa05070], ["milky", 0xf0f0e8], ["swirly", 0x9070f0], ["bubbly", 0x80f0a0], ["smoky", 0x707078],
  ["cloudy", 0xc8d0d8], ["golden", 0xe0b030], ["murky", 0x6a5a30], ["black", 0x202024], ["fizzy", 0xf0a0a0],
];
const RING_LOOKS = [
  ["wooden", 0x8a5a30], ["granite", 0x8a8a8a], ["opal", 0xe0f0f0], ["coral", 0xf07060], ["black onyx", 0x202020],
  ["moonstone", 0xc0d0f0], ["tiger eye", 0xc08020], ["jade", 0x40a060], ["bronze", 0xb07030], ["agate", 0xc06040],
  ["topaz", 0xf0c040], ["sapphire", 0x2040d0], ["ruby", 0xd02030], ["diamond", 0xf0ffff], ["pearl", 0xf8f0e8],
  ["iron", 0x707078], ["brass", 0xd0b050], ["emerald", 0x20c060],
];
const AMULET_LOOKS = [
  ["circular", 0xd0b050], ["spherical", 0x80a0f0], ["oval", 0xd06070], ["triangular", 0x60c080],
  ["pyramidal", 0xe0c070], ["square", 0x9070d0], ["hexagonal", 0x60d0d0],
];
const WAND_LOOKS = [
  ["oak", 0x8a6030], ["ebony", 0x2a2020], ["maple", 0xc08a50], ["pine", 0xd0b070], ["glass", 0xc0f0ff],
  ["crystal", 0xe0f0ff], ["iron", 0x707078], ["copper", 0xc07040], ["silver", 0xd0d0d8], ["bone", 0xe8e0c8],
  ["jeweled", 0x8040c0], ["runed", 0x406080], ["spiked", 0x505050], ["forked", 0x7a5a3a], ["curved", 0x9a7040],
];
// Made-up words for scroll labels.
const SYL = ["ka", "zu", "mor", "eth", "vel", "dra", "nok", "ith", "sul", "bra", "qua", "rhu", "tem", "orn", "fyl", "gax", "lio", "pex", "ump", "wyr", "ost", "jin", "cal", "dus"];
function scrollLabel() {
  const word = () => { let w = ""; const n = 2 + rn(2); for (let i = 0; i < n; i++) w += pick(SYL); return w; };
  return (word() + " " + word()).toUpperCase();
}

// Builds this game's shuffled appearances: id -> { name, hex }
export function makeAppearances() {
  const looks = {};
  const assign = (cat, pool) => {
    const ids = ITEMS.filter((i) => i.cat === cat && !i.fixedLook).map((i) => i.id);
    const p = shuffle(pool.slice());
    ids.forEach((id, k) => { looks[id] = { name: p[k % p.length][0], hex: p[k % p.length][1] }; });
  };
  assign("potion", POTION_LOOKS);
  assign("ring", RING_LOOKS);
  assign("amulet", AMULET_LOOKS);
  assign("wand", WAND_LOOKS);
  looks["potion of water"] = { name: "clear", hex: 0xd8f0ff };
  const usedLabels = new Set();
  for (const i of ITEMS.filter((i) => i.cat === "scroll")) {
    let l; do { l = scrollLabel(); } while (usedLabels.has(l));
    usedLabels.add(l);
    looks[i.id] = { name: l, hex: 0xe8d8b0 };
  }
  return looks;
}

export const FORTUNES = [
  "The deeper the cave, the colder the crown.",
  "Not every bottle wishes you well.",
  "A wise delver reads the scroll before the fight, not during it.",
  "Eyes that float should not be struck.",
  "Gold is heavy, but hunger is heavier.",
  "The Hollow King remembers every thief.",
  "Unknown rings fit the same as known ones. Mostly.",
  "When in doubt, eat.",
];

export const HUNGER = { hungry: 150, weak: 50, fainting: 0, starved: -150 };
export const XP_LEVELS = [0, 20, 40, 80, 160, 320, 640, 1280, 2560, 5120, 10000, 20000, 40000, 80000, 160000, 320000, 640000, 1280000, 2560000, 5120000, 10000000, 20000000, 40000000, 80000000, 160000000, 320000000, 640000000, 1280000000, 2560000000, 5120000000];

// ------------------------------------------------------------ characters --
// Races change the body and give a small gift; roles decide the starting kit.
export const RACES = [
  { id: "human", name: "Human", hp: 2, intr: [], desc: "Hardy and adaptable.", perk: "+2 max HP" },
  { id: "elf", name: "Elf", hp: 0, intr: ["sleepres", "keen"], desc: "Slender, sharp-eyed folk of the old woods.", perk: "Can't be put to sleep · sees farther" },
  { id: "dwarf", name: "Dwarf", hp: 3, nat: 1, intr: [], desc: "Stout miners, at home under the mountain.", perk: "+3 max HP · thick skin (AC −1)" },
  { id: "gnome", name: "Gnome", hp: -1, intr: ["displace"], desc: "Small, quick and hard to pin down.", perk: "Monsters miss you more" },
  { id: "orc", name: "Orc", hp: 1, intr: ["poisonres"], desc: "Tough raiders with iron stomachs.", perk: "Poison resistant · +1 max HP" },
];

// kit entries: [item id, { qty, ench, buc, equip, known }] — "*potion" etc. picks a random good one.
export const ROLES = [
  { id: "barbarian", name: "Barbarian", hp: 20, abil: 1, intr: ["poisonres"], color: 0x8a3a2a,
    desc: "A mighty warrior with a huge blade.", perk: "Poison resistant · strong",
    kit: [["two-handed sword", { equip: true }], ["ring mail", { equip: true }], ["food ration", { qty: 2 }]] },
  { id: "valkyrie", name: "Valkyrie", hp: 18, abil: 1, intr: [], color: 0x3a6aa0,
    desc: "A shield-maiden of the north, hard to bring down.", perk: "Strong · well armed",
    kit: [["long sword", { equip: true, ench: 1 }], ["dagger", { qty: 2 }], ["small shield", { equip: true, ench: 1 }], ["food ration", {}]] },
  { id: "samurai", name: "Samurai", hp: 16, abil: 1, intr: ["speed"], color: 0x9a2a3a,
    desc: "A swift swordmaster from a distant land.", perk: "Fast · keen katana",
    kit: [["katana", { equip: true }], ["studded leather armor", { equip: true }], ["dagger", { qty: 3 }], ["travel bread", { qty: 2 }]] },
  { id: "rogue", name: "Rogue", hp: 14, abil: 0, intr: ["thrower", "searching"], color: 0x3a3a3a,
    desc: "A sneak who never runs out of knives.", perk: "Throws with deadly aim · finds traps",
    kit: [["short sword", { equip: true }], ["dagger", { qty: 8, ench: 1 }], ["leather armor", { equip: true }], ["potion of sickness", { qty: 2 }], ["food ration", {}]] },
  { id: "wizard", name: "Wizard", hp: 11, abil: 0, intr: [], color: 0x5a3aa0,
    desc: "Frail, but steeped in magic.", perk: "Starts with a wand, a ring and magic",
    kit: [["quarterstaff", { equip: true }], ["cloak of protection", { equip: true }], ["*attackwand", {}], ["*ring", { equip: true }], ["*potion", {}], ["*scroll", { qty: 2 }], ["apple", { qty: 2 }]] },
  { id: "priest", name: "Priest", fem: "Priestess", hp: 15, abil: 0, intr: ["bucsight"], color: 0xd0c8a0,
    desc: "A servant of the light who can sense blessings and curses.", perk: "Sees if items are blessed or cursed",
    kit: [["mace", { equip: true, buc: "b" }], ["leather cloak", { equip: true }], ["potion of water", { qty: 4, buc: "b", name: "holy water" }], ["potion of healing", {}], ["carrot", { qty: 2 }], ["apple", {}]] },
  { id: "healer", name: "Healer", hp: 12, abil: 0, intr: ["poisonres"], color: 0xf0f0f0, gold: 500,
    desc: "A physician with a bag full of potions.", perk: "Poison resistant · rich",
    kit: [["dagger", { equip: true }], ["leather gloves", { equip: true, ench: 1 }], ["potion of healing", { qty: 4 }], ["potion of extra healing", { qty: 3 }], ["wand of sleep", {}], ["apple", { qty: 3 }]] },
  { id: "ranger", name: "Ranger", hp: 14, abil: 0, intr: ["archer", "keen"], color: 0x3a6a3a,
    desc: "A hunter of the wilds who strikes from afar.", perk: "Fires several arrows at once · keen eyes",
    kit: [["dagger", { ench: 1 }], ["bow", { equip: true, ench: 1 }], ["arrow", { qty: 40, ench: 2 }], ["leather cloak", { equip: true }], ["travel bread", { qty: 3 }]] },
  { id: "archeologist", name: "Archeologist", hp: 14, abil: 0, intr: ["speed", "searching"], color: 0x8a6a3a,
    desc: "An explorer who digs through anything.", perk: "Fast · finds traps · wand of digging",
    kit: [["dagger", { equip: true, ench: 2 }], ["leather armor", { equip: true }], ["leather cap", { equip: true }], ["wand of digging", {}], ["scroll of magic mapping", {}], ["food ration", { qty: 2 }]] },
];

// ---------------------------------------------------------------- corpses --
// What eating a monster does. poison: hurts unless resistant. gift: [intrinsic, chance].
// tainted: undead flesh, always deadly. fresh: never rots. none: leaves no corpse.
export const CORPSE_FX = {
  "kobold": { poison: true }, "large kobold": { poison: true },
  "lichen": { fresh: true }, "acid blob": { acid: true, fresh: true },
  "yellow mold": { poison: true },
  "killer bee": { poison: true, gift: ["poisonres", 0.3] },
  "soldier ant": { poison: true, gift: ["poisonres", 0.15] },
  "giant beetle": { poison: true, gift: ["poisonres", 0.35] },
  "cave spider": { poison: true },
  "giant spider": { poison: true, gift: ["poisonres", 0.4] },
  "garter snake": {},
  "water moccasin": { poison: true, gift: ["poisonres", 0.25] },
  "snake": { poison: true, gift: ["poisonres", 0.3] },
  "cobra": { poison: true, gift: ["poisonres", 0.4] },
  "homunculus": { poison: true, gift: ["sleepres", 0.3] },
  "floating eye": { gift: ["keen", 1] },
  "leprechaun": { gift: ["teleportitis", 0.5] },
  "gelatinous cube": { acid: true, gift: ["freeaction", 0.3] },
  "hill giant": { gift: ["strength", 1] },
  "wraith": { gift: ["level", 1] },
  "red dragon": { gift: ["fireres", 1] },
  "white dragon": { gift: ["coldres", 1] },
  "blue dragon": { gift: ["shockres", 1] },
  "zombie": { tainted: true }, "mummy": { tainted: true }, "vampire": { tainted: true }, "lich": { tainted: true },
  "stone golem": { none: true },
};
export const GIFT_TEXT = {
  poisonres: ["You feel healthy.", "Poison resistant"],
  sleepres: ["You feel wide awake.", "Sleep resistant"],
  keen: ["Your eyes feel sharper. You can see farther!", "Keen eyes"],
  teleportitis: ["You feel very jumpy.", "Teleportitis"],
  freeaction: ["You feel limber.", "Free action"],
  fireres: ["You feel a momentary chill.", "Fire resistant"],
  coldres: ["You feel full of hot air.", "Cold resistant"],
  shockres: ["Your health currently feels amplified!", "Shock resistant"],
};

// ------------------------------------------------------------ death drops --
// What monsters carry and drop when killed: items: [[id, chance], ...], gold: [dice, sides] (chance 1 unless goldP).
// Humanoids not listed sometimes drop a random item; animals only drop what is listed.
export const DEATH_DROPS = {
  "kobold": { items: [["dagger", 0.25]] },
  "large kobold": { items: [["dagger", 0.3], ["leather cap", 0.1]] },
  "goblin": { items: [["dagger", 0.25], ["leather cap", 0.15]] },
  "hobgoblin": { items: [["axe", 0.2], ["leather armor", 0.15]], gold: [1, 20], goldP: 0.4 },
  "hill orc": { items: [["axe", 0.3], ["leather cap", 0.25], ["ring mail", 0.12], ["food ration", 0.2]], gold: [2, 20], goldP: 0.5 },
  "gnome": { items: [["dagger", 0.15], ["apple", 0.2]], gold: [1, 15], goldP: 0.4 },
  "gnome lord": { items: [["dagger", 0.25], ["wand of digging", 0.06]], gold: [2, 15], goldP: 0.5 },
  "gnome king": { items: [["war hammer", 0.4], ["*ring", 0.2]], gold: [4, 25] },
  "dwarf": { items: [["iron helm", 0.5], ["axe", 0.3], ["wand of digging", 0.12], ["low boots", 0.2]], gold: [2, 20], goldP: 0.5 },
  "dwarf lord": { items: [["iron helm", 0.6], ["battle-axe", 0.3], ["wand of digging", 0.2], ["iron shoes", 0.2]], gold: [3, 25] },
  "homunculus": { items: [["*potion", 0.15]] },
  "imp": { items: [["*scroll", 0.15]] },
  "leprechaun": { items: [], gold: [6, 40] },
  "zombie": { items: [["leather cloak", 0.1]] },
  "mummy": { items: [["leather cloak", 0.5]] },
  "ogre": { items: [["morning star", 0.35], ["mace", 0.25]], gold: [4, 30] },
  "troll": { items: [["two-handed sword", 0.15], ["food ration", 0.3]], gold: [3, 30], goldP: 0.5 },
  "hill giant": { items: [["*ring", 0.1]], gold: [6, 30] },
  "vampire": { items: [["cloak of displacement", 0.25], ["*potion", 0.3]], gold: [3, 40] },
  "lich": { items: [["*wand", 0.6], ["*scroll", 0.5], ["*amulet", 0.25]], gold: [5, 40] },
  "minotaur": { items: [["battle-axe", 0.3]] },
  "stone golem": { items: [], gold: [3, 10], goldP: 0.3 },
  "white dragon": { items: [["*any", 1], ["*any", 0.5]], gold: [10, 40] },
  "red dragon": { items: [["*any", 1], ["*any", 0.5]], gold: [10, 40] },
  "blue dragon": { items: [["*any", 1], ["*any", 0.5]], gold: [10, 40] },
};

// ----------------------------------------------------------------- traps --
// Hidden until stepped on or found by searching (resting next to them).
export const TRAPS = [
  { id: "arrow trap", min: 1, prob: 8, color: 0x8a6a4a, desc: "Shoots an arrow at whoever steps on it." },
  { id: "dart trap", min: 1, prob: 6, color: 0x6a8a4a, desc: "Fires a dart that may be poisoned." },
  { id: "squeaky board", min: 1, prob: 6, color: 0xa08050, desc: "Squeaks loudly and wakes the monsters." },
  { id: "bear trap", min: 1, prob: 6, color: 0x9aa0a8, desc: "Steel jaws that hold you in place for a while." },
  { id: "pit", min: 1, prob: 6, color: 0x2a1a10, desc: "You fall in, get hurt and must climb out." },
  { id: "sleeping gas trap", min: 2, prob: 5, color: 0x9a70d0, desc: "A cloud of gas puts you to sleep." },
  { id: "teleport trap", min: 2, prob: 4, color: 0xd060ff, desc: "Whisks you away to somewhere else on the level." },
  { id: "trap door", min: 2, prob: 4, color: 0x6a4424, desc: "Drops you down to the next level." },
  { id: "magic trap", min: 4, prob: 3, color: 0x60c0ff, desc: "Something unpredictable happens." },
  { id: "fire trap", min: 5, prob: 3, color: 0xff6020, desc: "A tower of flame erupts. Scrolls may burn." },
  { id: "land mine", min: 7, prob: 3, color: 0x7a7a6a, desc: "Explodes for heavy damage and wounds your legs." },
];

// Readable names for intrinsics (race, role, corpses).
export const INTRINSICS = {
  poisonres: ["Poison resistance", "Poison and poisonous food barely hurt you."],
  sleepres: ["Sleep resistance", "Sleeping gas and potions can't put you to sleep."],
  keen: ["Keen eyes", "You see farther in the dark."],
  displace: ["Displacement", "Monsters often miss you."],
  speed: ["Speed", "You are intrinsically fast."],
  thrower: ["Expert thrower", "Thrown weapons hit more often and harder."],
  archer: ["Expert archer", "You often fire two or three arrows at once."],
  bucsight: ["Holy sight", "You see whether items are blessed or cursed."],
  searching: ["Searching", "You notice hidden traps around you by yourself."],
  teleportitis: ["Teleportitis", "Now and then you teleport without warning."],
  freeaction: ["Free action", "Paralysis and gazes can't hold you."],
  fireres: ["Fire resistance", "Fire hurts you much less."],
  coldres: ["Cold resistance", "Cold hurts you much less."],
  shockres: ["Shock resistance", "Lightning hurts you much less."],
};
