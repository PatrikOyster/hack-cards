import { MONSTER_LIST } from "./monsters.js";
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
// The full list lives in monsters.js (after NetHack).
export const MONSTERS = MONSTER_LIST;
// The Hollow King: he waits at the top of his tower in the underworld, and does not stay dead.
export const BOSS = {
  n: "Hollow King", b: "humanoid", c: 0x9aa0b0, s: 1.35, lv: 18, sp: 12, ac: -3, at: [3, 8],
  fx: { robe: 0x201030, caster: true, skull: true, crown: true, regen: true, unique: true, fly: true, seeinv: true },
};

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
  { id: "elven dagger", cat: "weapon", name: "elven dagger", dmg: [1, 5], prob: 4, shape: "dagger", thrown: true, tint: 0xd8e0f0 },
  { id: "orcish dagger", cat: "weapon", name: "orcish dagger", dmg: [1, 3], prob: 5, shape: "dagger", thrown: true, tint: 0x6a5a4a },
  { id: "athame", cat: "weapon", name: "athame", dmg: [1, 4], prob: 1, shape: "dagger", thrown: true, tint: 0x30303a },
  { id: "knife", cat: "weapon", name: "knife", dmg: [1, 3], prob: 4, shape: "dagger" },
  { id: "elven short sword", cat: "weapon", name: "elven short sword", dmg: [1, 8], prob: 2, shape: "sword", len: 0.7, tint: 0xd8e0f0 },
  { id: "orcish short sword", cat: "weapon", name: "orcish short sword", dmg: [1, 5], prob: 3, shape: "sword", len: 0.65, tint: 0x6a5a4a },
  { id: "dwarvish short sword", cat: "weapon", name: "dwarvish short sword", dmg: [1, 7], prob: 2, shape: "sword", len: 0.65 },
  { id: "scimitar", cat: "weapon", name: "scimitar", dmg: [1, 8], prob: 4, shape: "sword", len: 0.85, curved: true },
  { id: "saber", cat: "weapon", name: "saber", dmg: [1, 8], prob: 3, shape: "sword", len: 0.9, curved: true },
  { id: "broadsword", cat: "weapon", name: "broadsword", dmg: [2, 4], prob: 3, shape: "sword", len: 0.85 },
  { id: "elven broadsword", cat: "weapon", name: "elven broadsword", dmg: [1, 6], dmgBonus: 2, prob: 1, shape: "sword", len: 0.85, tint: 0xd8e0f0 },
  { id: "tsurugi", cat: "weapon", name: "tsurugi", dmg: [1, 16], prob: 1, shape: "sword", len: 1.2, curved: true, big: true },
  { id: "club", cat: "weapon", name: "club", dmg: [1, 6], prob: 4, shape: "club" },
  { id: "aklys", cat: "weapon", name: "aklys", dmg: [1, 6], prob: 3, shape: "club", thrown: true },
  { id: "flail", cat: "weapon", name: "flail", dmg: [1, 6], dmgBonus: 1, prob: 3, shape: "flail" },
  { id: "dwarvish mattock", cat: "weapon", name: "dwarvish mattock", dmg: [1, 12], prob: 2, shape: "axe", big: true },
  { id: "trident", cat: "weapon", name: "trident", dmg: [1, 6], dmgBonus: 1, prob: 2, shape: "trident" },
  { id: "javelin", cat: "weapon", name: "javelin", dmg: [1, 6], prob: 3, shape: "spear", thrown: true },
  { id: "lance", cat: "weapon", name: "lance", dmg: [1, 6], prob: 2, shape: "spear" },
  { id: "halberd", cat: "weapon", name: "halberd", dmg: [1, 10], prob: 2, shape: "polearm", big: true },
  { id: "glaive", cat: "weapon", name: "glaive", dmg: [1, 6], prob: 2, shape: "polearm", big: true },
  { id: "dart", cat: "weapon", name: "dart", dmg: [1, 3], prob: 5, shape: "dart", thrown: true, stack: true },
  { id: "shuriken", cat: "weapon", name: "shuriken", dmg: [1, 8], prob: 2, shape: "shuriken", thrown: true, stack: true },
  { id: "elven bow", cat: "weapon", name: "elven bow", dmg: [1, 2], prob: 2, shape: "bow", launcher: "arrow", tint: 0xd8c890, bonus: 1 },
  { id: "orcish bow", cat: "weapon", name: "orcish bow", dmg: [1, 2], prob: 2, shape: "bow", launcher: "arrow", tint: 0x4a3a2a },
  { id: "elven arrow", cat: "weapon", name: "elven arrow", dmg: [1, 7], prob: 3, shape: "arrow", thrown: true, ammo: "arrow", tint: 0xd8e0f0 },
  { id: "orcish arrow", cat: "weapon", name: "orcish arrow", dmg: [1, 5], prob: 3, shape: "arrow", thrown: true, ammo: "arrow", tint: 0x4a3a2a },
  { id: "crossbow", cat: "weapon", name: "crossbow", dmg: [1, 2], prob: 2, shape: "crossbow", launcher: "bolt" },
  { id: "crossbow bolt", cat: "weapon", name: "crossbow bolt", dmg: [1, 6], dmgBonus: 1, prob: 3, shape: "bolt", thrown: true, ammo: "bolt" },

  // armor: ac bonus, slot
  { id: "leather armor", cat: "armor", slot: "body", name: "leather armor", ac: 2, prob: 8, shape: "body", tint: 0x7a4a2a },
  { id: "studded leather armor", cat: "armor", slot: "body", name: "studded leather armor", ac: 3, prob: 5, shape: "body", tint: 0x6a3a1a, studs: true },
  { id: "ring mail", cat: "armor", slot: "body", name: "ring mail", ac: 3, prob: 5, shape: "body", tint: 0x9a9a9a },
  { id: "scale mail", cat: "armor", slot: "body", name: "scale mail", ac: 4, prob: 4, shape: "body", tint: 0x8a8a70 },
  { id: "chain mail", cat: "armor", slot: "body", name: "chain mail", ac: 5, prob: 4, shape: "body", tint: 0xb0b0b8 },
  { id: "splint mail", cat: "armor", slot: "body", name: "splint mail", ac: 6, prob: 2, shape: "body", tint: 0x7a8090 },
  { id: "plate mail", cat: "armor", slot: "body", name: "plate mail", ac: 7, prob: 2, shape: "body", tint: 0xd0d4dc, plate: true },
  { id: "leather jacket", cat: "armor", slot: "body", name: "leather jacket", ac: 1, prob: 3, shape: "body", tint: 0x3a2a1a },
  { id: "orcish ring mail", cat: "armor", slot: "body", name: "orcish ring mail", ac: 2, prob: 4, shape: "body", tint: 0x6a6a5a },
  { id: "orcish chain mail", cat: "armor", slot: "body", name: "orcish chain mail", ac: 4, prob: 3, shape: "body", tint: 0x7a7a70 },
  { id: "banded mail", cat: "armor", slot: "body", name: "banded mail", ac: 6, prob: 2, shape: "body", tint: 0x8a8070 },
  { id: "bronze plate mail", cat: "armor", slot: "body", name: "bronze plate mail", ac: 6, prob: 1, shape: "body", tint: 0xb08040, plate: true },
  { id: "elven mithril-coat", cat: "armor", slot: "body", name: "elven mithril-coat", ac: 5, prob: 1, shape: "body", tint: 0xe0e8f0, effect: "stealth" },
  { id: "dwarvish mithril-coat", cat: "armor", slot: "body", name: "dwarvish mithril-coat", ac: 6, prob: 1, shape: "body", tint: 0xc8d0e0 },
  { id: "crystal plate mail", cat: "armor", slot: "body", name: "crystal plate mail", ac: 7, prob: 1, shape: "body", tint: 0xd0f0ff, plate: true },
  { id: "red dragon scale mail", cat: "armor", slot: "body", name: "red dragon scale mail", ac: 9, prob: 0.2, shape: "body", tint: 0xc02818, scales: true, effect: "fireres" },
  { id: "white dragon scale mail", cat: "armor", slot: "body", name: "white dragon scale mail", ac: 9, prob: 0.2, shape: "body", tint: 0xe8f0f8, scales: true, effect: "coldres" },
  { id: "blue dragon scale mail", cat: "armor", slot: "body", name: "blue dragon scale mail", ac: 9, prob: 0.2, shape: "body", tint: 0x2850c8, scales: true, effect: "shockres" },
  { id: "green dragon scale mail", cat: "armor", slot: "body", name: "green dragon scale mail", ac: 9, prob: 0.2, shape: "body", tint: 0x2a9a3a, scales: true, effect: "poisonres" },
  { id: "orange dragon scale mail", cat: "armor", slot: "body", name: "orange dragon scale mail", ac: 9, prob: 0.2, shape: "body", tint: 0xe07020, scales: true, effect: "sleepres" },
  { id: "silver dragon scale mail", cat: "armor", slot: "body", name: "silver dragon scale mail", ac: 9, prob: 0.2, shape: "body", tint: 0xc8ccd8, scales: true, effect: "reflect" },
  { id: "gray dragon scale mail", cat: "armor", slot: "body", name: "gray dragon scale mail", ac: 9, prob: 0.2, shape: "body", tint: 0x707078, scales: true, effect: "magicres" },
  { id: "leather cap", cat: "armor", slot: "head", name: "leather cap", ac: 1, prob: 5, shape: "helm", tint: 0x7a4a2a },
  { id: "iron helm", cat: "armor", slot: "head", name: "iron helm", ac: 2, prob: 4, shape: "helm", tint: 0xa0a4ac },
  { id: "orcish helm", cat: "armor", slot: "head", name: "orcish helm", ac: 1, prob: 3, shape: "helm", tint: 0x6a6a5a },
  { id: "dwarvish iron helm", cat: "armor", slot: "head", name: "dwarvish iron helm", ac: 2, prob: 3, shape: "helm", tint: 0x8a8a90 },
  { id: "elven leather helm", cat: "armor", slot: "head", name: "elven leather helm", ac: 1, prob: 3, shape: "helm", tint: 0x5a7a3a },
  { id: "dented pot", cat: "armor", slot: "head", name: "dented pot", ac: 1, prob: 2, shape: "helm", tint: 0x5a5a60 },
  { id: "helm of brilliance", cat: "armor", slot: "head", name: "helm of brilliance", ac: 1, prob: 1, shape: "helm", tint: 0xd8b040, effect: "brilliance", charged: true },
  { id: "helm of telepathy", cat: "armor", slot: "head", name: "helm of telepathy", ac: 1, prob: 1, shape: "helm", tint: 0x8a5ac0, effect: "telepathy" },
  { id: "dunce cap", cat: "armor", slot: "head", name: "dunce cap", ac: 0, prob: 1, shape: "helm", tint: 0x3a5ac0, effect: "dunce", bad: true, autocurse: true },
  { id: "small shield", cat: "armor", slot: "shield", name: "small shield", ac: 1, prob: 5, shape: "shield", tint: 0x8a5a2a },
  { id: "large shield", cat: "armor", slot: "shield", name: "large shield", ac: 2, prob: 3, shape: "shield", tint: 0x9aa0a8, big: true },
  { id: "orcish shield", cat: "armor", slot: "shield", name: "orcish shield", ac: 1, prob: 3, shape: "shield", tint: 0x8a2a1a },
  { id: "elven shield", cat: "armor", slot: "shield", name: "elven shield", ac: 2, prob: 2, shape: "shield", tint: 0x4a8a5a },
  { id: "dwarvish roundshield", cat: "armor", slot: "shield", name: "dwarvish roundshield", ac: 2, prob: 2, shape: "shield", tint: 0x7a6a5a },
  { id: "shield of reflection", cat: "armor", slot: "shield", name: "shield of reflection", ac: 2, prob: 1, shape: "shield", tint: 0xe8ecf4, big: true, effect: "reflect" },
  { id: "leather cloak", cat: "armor", slot: "cloak", name: "leather cloak", ac: 1, prob: 4, shape: "cloak", tint: 0x5a3a20 },
  { id: "cloak of protection", cat: "armor", slot: "cloak", name: "cloak of protection", ac: 3, prob: 2, shape: "cloak", tint: 0x3a4a9a },
  { id: "cloak of displacement", cat: "armor", slot: "cloak", name: "cloak of displacement", ac: 1, prob: 2, shape: "cloak", tint: 0x6a3a8a, effect: "displace" },
  { id: "elven cloak", cat: "armor", slot: "cloak", name: "elven cloak", ac: 1, prob: 2, shape: "cloak", tint: 0x3a6a3a, effect: "stealth" },
  { id: "orcish cloak", cat: "armor", slot: "cloak", name: "orcish cloak", ac: 0, prob: 3, shape: "cloak", tint: 0x4a3a2a },
  { id: "dwarvish cloak", cat: "armor", slot: "cloak", name: "dwarvish cloak", ac: 0, prob: 3, shape: "cloak", tint: 0x5a2a2a },
  { id: "robe", cat: "armor", slot: "cloak", name: "robe", ac: 2, prob: 2, shape: "cloak", tint: 0x8a2a2a },
  { id: "cloak of magic resistance", cat: "armor", slot: "cloak", name: "cloak of magic resistance", ac: 1, prob: 1, shape: "cloak", tint: 0xe0e0e8, effect: "magicres" },
  { id: "cloak of invisibility", cat: "armor", slot: "cloak", name: "cloak of invisibility", ac: 1, prob: 1, shape: "cloak", tint: 0x9ab0c8, effect: "invis" },
  { id: "low boots", cat: "armor", slot: "boots", name: "low boots", ac: 1, prob: 5, shape: "boots", tint: 0x5a3a20 },
  { id: "iron shoes", cat: "armor", slot: "boots", name: "iron shoes", ac: 2, prob: 3, shape: "boots", tint: 0x8a8a90 },
  { id: "speed boots", cat: "armor", slot: "boots", name: "speed boots", ac: 1, prob: 1, shape: "boots", tint: 0xc04030, effect: "speed" },
  { id: "high boots", cat: "armor", slot: "boots", name: "high boots", ac: 2, prob: 3, shape: "boots", tint: 0x3a2a1a },
  { id: "elven boots", cat: "armor", slot: "boots", name: "elven boots", ac: 1, prob: 1, shape: "boots", tint: 0x4a7a3a, effect: "stealth" },
  { id: "levitation boots", cat: "armor", slot: "boots", name: "levitation boots", ac: 1, prob: 1, shape: "boots", tint: 0x5a8ab0, effect: "levitation", oftenCursed: true },
  { id: "kicking boots", cat: "armor", slot: "boots", name: "kicking boots", ac: 1, prob: 1, shape: "boots", tint: 0x6a6a7a, effect: "kick" },
  { id: "fumble boots", cat: "armor", slot: "boots", name: "fumble boots", ac: 1, prob: 1, shape: "boots", tint: 0x8a6a3a, effect: "fumble", bad: true, autocurse: true },
  { id: "leather gloves", cat: "armor", slot: "gloves", name: "leather gloves", ac: 1, prob: 5, shape: "gloves", tint: 0x7a4a2a },
  { id: "gauntlets of power", cat: "armor", slot: "gloves", name: "gauntlets of power", ac: 1, prob: 1, shape: "gloves", tint: 0xc0a040, effect: "power" },
  { id: "gauntlets of dexterity", cat: "armor", slot: "gloves", name: "gauntlets of dexterity", ac: 1, prob: 1, shape: "gloves", tint: 0x4a8ac0, effect: "dexterity", charged: true },
  { id: "gauntlets of fumbling", cat: "armor", slot: "gloves", name: "gauntlets of fumbling", ac: 1, prob: 1, shape: "gloves", tint: 0x8a7a5a, effect: "fumble", bad: true, autocurse: true },

  // rings: unidentified until worn and noticed (or identified)
  { id: "ring of protection", cat: "ring", name: "ring of protection", prob: 4, effect: "protection", charged: true },
  { id: "ring of regeneration", cat: "ring", name: "ring of regeneration", prob: 3, effect: "regen" },
  { id: "ring of increase damage", cat: "ring", name: "ring of increase damage", prob: 3, effect: "damage", charged: true },
  { id: "ring of increase accuracy", cat: "ring", name: "ring of increase accuracy", prob: 3, effect: "accuracy", charged: true },
  { id: "ring of free action", cat: "ring", name: "ring of free action", prob: 2, effect: "freeaction" },
  { id: "ring of poison resistance", cat: "ring", name: "ring of poison resistance", prob: 3, effect: "poisonres" },
  { id: "ring of fire resistance", cat: "ring", name: "ring of fire resistance", prob: 2, effect: "fireres" },
  { id: "ring of polymorph", cat: "ring", name: "ring of polymorph", prob: 1, effect: "polymorph", bad: true },
  { id: "ring of polymorph control", cat: "ring", name: "ring of polymorph control", prob: 1, effect: "polycontrol" },
  { id: "ring of slow digestion", cat: "ring", name: "ring of slow digestion", prob: 2, effect: "slowdigest" },
  { id: "ring of hunger", cat: "ring", name: "ring of hunger", prob: 2, effect: "hunger", bad: true },
  { id: "ring of teleport control", cat: "ring", name: "ring of teleport control", prob: 2, effect: "tcontrol" },
  { id: "ring of teleportation", cat: "ring", name: "ring of teleportation", prob: 2, effect: "teleportitis", bad: true },
  { id: "ring of gain strength", cat: "ring", name: "ring of gain strength", prob: 3, effect: "strength", charged: true },
  { id: "ring of cold resistance", cat: "ring", name: "ring of cold resistance", prob: 2, effect: "coldres" },
  { id: "ring of shock resistance", cat: "ring", name: "ring of shock resistance", prob: 2, effect: "shockres" },
  { id: "ring of searching", cat: "ring", name: "ring of searching", prob: 3, effect: "searching" },
  { id: "ring of stealth", cat: "ring", name: "ring of stealth", prob: 3, effect: "stealth" },
  { id: "ring of levitation", cat: "ring", name: "ring of levitation", prob: 2, effect: "levitation" },
  { id: "ring of warning", cat: "ring", name: "ring of warning", prob: 3, effect: "warning" },
  { id: "ring of see invisible", cat: "ring", name: "ring of see invisible", prob: 3, effect: "seeinv" },
  { id: "ring of invisibility", cat: "ring", name: "ring of invisibility", prob: 2, effect: "invis" },
  { id: "ring of conflict", cat: "ring", name: "ring of conflict", prob: 1, effect: "conflict" },
  { id: "ring of sleep resistance", cat: "ring", name: "ring of sleep resistance", prob: 2, effect: "sleepres" },
  { id: "ring of aggravate monster", cat: "ring", name: "ring of aggravate monster", prob: 2, effect: "aggravate", bad: true },
  { id: "ring of adornment", cat: "ring", name: "ring of adornment", prob: 2, effect: "adorn", charged: true },

  // amulets
  { id: "amulet of life saving", cat: "amulet", name: "amulet of life saving", prob: 2, effect: "lifesave" },
  { id: "amulet versus poison", cat: "amulet", name: "amulet versus poison", prob: 3, effect: "poisonres" },
  { id: "amulet of strangulation", cat: "amulet", name: "amulet of strangulation", prob: 2, effect: "strangle", bad: true },
  { id: "amulet of ESP", cat: "amulet", name: "amulet of ESP", prob: 3, effect: "telepathy" },
  { id: "amulet of reflection", cat: "amulet", name: "amulet of reflection", prob: 2, effect: "reflect" },
  { id: "amulet of unchanging", cat: "amulet", name: "amulet of unchanging", prob: 1, effect: "unchanging" },
  { id: "amulet of magical breathing", cat: "amulet", name: "amulet of magical breathing", prob: 2, effect: "breathing" },
  { id: "amulet of restful sleep", cat: "amulet", name: "amulet of restful sleep", prob: 2, effect: "restful", bad: true },
  { id: "amulet of change", cat: "amulet", name: "amulet of change", prob: 2, effect: "change", bad: true },

  // potions
  { id: "potion of healing", cat: "potion", name: "potion of healing", prob: 6 },
  { id: "potion of extra healing", cat: "potion", name: "potion of extra healing", prob: 5 },
  { id: "potion of full healing", cat: "potion", name: "potion of full healing", prob: 1 },
  { id: "potion of polymorph", cat: "potion", name: "potion of polymorph", prob: 1, wt: 20 },
  { id: "potion of gain level", cat: "potion", name: "potion of gain level", prob: 2 },
  { id: "potion of gain ability", cat: "potion", name: "potion of gain ability", prob: 4 },
  { id: "potion of restore ability", cat: "potion", name: "potion of restore ability", prob: 6 },
  { id: "potion of speed", cat: "potion", name: "potion of speed", prob: 4 },
  { id: "potion of see invisible", cat: "potion", name: "potion of see invisible", prob: 4 },
  { id: "potion of sickness", cat: "potion", name: "potion of sickness", prob: 4, bad: true },
  { id: "potion of confusion", cat: "potion", name: "potion of confusion", prob: 4, bad: true },
  { id: "potion of blindness", cat: "potion", name: "potion of blindness", prob: 4, bad: true },
  { id: "potion of sleeping", cat: "potion", name: "potion of sleeping", prob: 4, bad: true },
  { id: "potion of booze", cat: "potion", name: "potion of booze", prob: 4 },
  { id: "potion of water", cat: "potion", name: "potion of water", prob: 9, fixedLook: "clear" },
  { id: "potion of acid", cat: "potion", name: "potion of acid", prob: 1 },
  { id: "potion of enlightenment", cat: "potion", name: "potion of enlightenment", prob: 2 },
  { id: "potion of fruit juice", cat: "potion", name: "potion of fruit juice", prob: 4 },
  { id: "potion of hallucination", cat: "potion", name: "potion of hallucination", prob: 4, bad: true },
  { id: "potion of invisibility", cat: "potion", name: "potion of invisibility", prob: 4 },
  { id: "potion of levitation", cat: "potion", name: "potion of levitation", prob: 4 },
  { id: "potion of monster detection", cat: "potion", name: "potion of monster detection", prob: 4 },
  { id: "potion of object detection", cat: "potion", name: "potion of object detection", prob: 4 },
  { id: "potion of oil", cat: "potion", name: "potion of oil", prob: 3 },
  { id: "potion of paralysis", cat: "potion", name: "potion of paralysis", prob: 4, bad: true },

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
  { id: "scroll of gold detection", cat: "scroll", name: "scroll of gold detection", prob: 3 },
  { id: "scroll of food detection", cat: "scroll", name: "scroll of food detection", prob: 2 },
  { id: "scroll of charging", cat: "scroll", name: "scroll of charging", prob: 2 },
  { id: "scroll of confuse monster", cat: "scroll", name: "scroll of confuse monster", prob: 3 },
  { id: "scroll of taming", cat: "scroll", name: "scroll of taming", prob: 2 },
  { id: "scroll of genocide", cat: "scroll", name: "scroll of genocide", prob: 1 },
  { id: "scroll of earth", cat: "scroll", name: "scroll of earth", prob: 2 },
  { id: "scroll of stinking cloud", cat: "scroll", name: "scroll of stinking cloud", prob: 2 },
  { id: "scroll of destroy armor", cat: "scroll", name: "scroll of destroy armor", prob: 2, bad: true },
  { id: "scroll of amnesia", cat: "scroll", name: "scroll of amnesia", prob: 2, bad: true },
  { id: "scroll of punishment", cat: "scroll", name: "scroll of punishment", prob: 1, bad: true },
  { id: "scroll of blank paper", cat: "scroll", name: "scroll of blank paper", prob: 2 },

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
  { id: "wand of light", cat: "wand", name: "wand of light", prob: 5, nodir: "light" },
  { id: "wand of create monster", cat: "wand", name: "wand of create monster", prob: 3, nodir: "create" },
  { id: "wand of enlightenment", cat: "wand", name: "wand of enlightenment", prob: 2, nodir: "enlighten" },
  { id: "wand of secret door detection", cat: "wand", name: "wand of secret door detection", prob: 3, nodir: "detect" },
  { id: "wand of wishing", cat: "wand", name: "wand of wishing", prob: 0.3, nodir: "wish" },
  { id: "wand of nothing", cat: "wand", name: "wand of nothing", prob: 2, ray: "nothing" },
  { id: "wand of opening", cat: "wand", name: "wand of opening", prob: 3, ray: "open" },
  { id: "wand of locking", cat: "wand", name: "wand of locking", prob: 2, ray: "lock" },
  { id: "wand of probing", cat: "wand", name: "wand of probing", prob: 2, ray: "probe" },
  { id: "wand of undead turning", cat: "wand", name: "wand of undead turning", prob: 2, ray: "undead" },
  { id: "wand of make invisible", cat: "wand", name: "wand of make invisible", prob: 2, ray: "invis" },
  { id: "wand of speed monster", cat: "wand", name: "wand of speed monster", prob: 2, ray: "haste" },
  { id: "wand of cancellation", cat: "wand", name: "wand of cancellation", prob: 2, ray: "cancel" },
  { id: "wand of polymorph", cat: "wand", name: "wand of polymorph", prob: 2, ray: "poly" },
  { id: "wand of death", cat: "wand", name: "wand of death", prob: 0.5, ray: "death" },

  // food
  { id: "food ration", cat: "food", name: "food ration", nutrition: 800, prob: 38, shape: "ration" },
  { id: "tripe ration", cat: "food", name: "tripe ration", nutrition: 200, prob: 2, shape: "blob", tint: 0x9a5a4a },
  { id: "egg", cat: "food", name: "egg", nutrition: 80, prob: 8, shape: "ball", tint: 0xf4f0e0, r: 0.06 },
  { id: "apple", cat: "food", name: "apple", nutrition: 50, prob: 2, shape: "apple" },
  { id: "orange", cat: "food", name: "orange", nutrition: 80, prob: 1, shape: "ball", tint: 0xf09020, r: 0.09 },
  { id: "pear", cat: "food", name: "pear", nutrition: 50, prob: 1, shape: "ball", tint: 0xb0c040, r: 0.08, tall: 1.4 },
  { id: "melon", cat: "food", name: "melon", nutrition: 100, prob: 1, shape: "ball", tint: 0x60a040, r: 0.15 },
  { id: "banana", cat: "food", name: "banana", nutrition: 80, prob: 1, shape: "banana" },
  { id: "carrot", cat: "food", name: "carrot", nutrition: 50, prob: 2, shape: "carrot" },
  { id: "sprig of wolfsbane", cat: "food", name: "sprig of wolfsbane", nutrition: 40, prob: 1, shape: "leaf", tint: 0x7040a0 },
  { id: "clove of garlic", cat: "food", name: "clove of garlic", nutrition: 40, prob: 1, shape: "ball", tint: 0xf0ece0, r: 0.05 },
  { id: "slime mold", cat: "food", name: "slime mold", nutrition: 80, prob: 7, shape: "blob", tint: 0x60c040 },
  { id: "cream pie", cat: "food", name: "cream pie", nutrition: 100, prob: 2, shape: "disc", tint: 0xf8f0d8 },
  { id: "candy bar", cat: "food", name: "candy bar", nutrition: 100, prob: 1, shape: "bar", tint: 0x6a3a1a },
  { id: "fortune cookie", cat: "food", name: "fortune cookie", nutrition: 40, prob: 5, shape: "cookie" },
  { id: "pancake", cat: "food", name: "pancake", nutrition: 200, prob: 2, shape: "disc", tint: 0xd8a050 },
  { id: "lembas wafer", cat: "food", name: "lembas wafer", nutrition: 800, prob: 2, shape: "bread" },
  { id: "cram ration", cat: "food", name: "cram ration", nutrition: 600, prob: 2, shape: "ration" },
  { id: "eucalyptus leaf", cat: "food", name: "eucalyptus leaf", nutrition: 30, prob: 1, shape: "leaf", tint: 0x60a080 },
  { id: "K-ration", cat: "food", name: "K-ration", nutrition: 400, prob: 0, shape: "bar", tint: 0x6a7a40 },
  { id: "C-ration", cat: "food", name: "C-ration", nutrition: 300, prob: 0, shape: "bar", tint: 0x7a6a40 },
  { id: "meat stick", cat: "food", name: "meat stick", nutrition: 5, prob: 0, shape: "meat" },
  { id: "lump of royal jelly", cat: "food", name: "lump of royal jelly", nutrition: 200, prob: 0, shape: "blob", tint: 0xf0d040 },

  // the goal
  // ---- tools (NetHack's odds within the class; appearance groups share a look until identified) ----
  { id: "sack", cat: "tool", name: "sack", look: "bag", shape: "bag", prob: 35, cost: 2, bag: 10 },
  { id: "oilskin sack", cat: "tool", name: "oilskin sack", look: "bag", shape: "bag", prob: 5, cost: 100, bag: 10 },
  { id: "bag of holding", cat: "tool", name: "bag of holding", look: "bag", shape: "bag", prob: 20, cost: 100, bag: 30 },
  { id: "bag of tricks", cat: "tool", name: "bag of tricks", look: "bag", shape: "bag", prob: 20, cost: 100, tricks: true },
  { id: "skeleton key", cat: "tool", name: "skeleton key", shape: "key", prob: 80, cost: 10, unlock: "key" },
  { id: "lock pick", cat: "tool", name: "lock pick", shape: "lockpick", prob: 60, cost: 20, unlock: "pick" },
  { id: "credit card", cat: "tool", name: "credit card", shape: "card", prob: 15, cost: 10, unlock: "card" },
  { id: "oil lamp", cat: "tool", name: "oil lamp", look: "lamp", shape: "lamp", prob: 45, cost: 10, lamp: 1500 },
  { id: "magic lamp", cat: "tool", name: "magic lamp", look: "lamp", shape: "lamp", prob: 15, cost: 500, lamp: -1 },
  { id: "brass lantern", cat: "tool", name: "brass lantern", shape: "lantern", prob: 30, cost: 12, lamp: 1500 },
  { id: "mirror", cat: "tool", name: "mirror", shape: "mirror", prob: 45, cost: 10, dir: true },
  { id: "lenses", cat: "tool", name: "lenses", shape: "lenses", prob: 5, cost: 80, face: true, effect: "searching" },
  { id: "blindfold", cat: "tool", name: "blindfold", shape: "blindfold", prob: 50, cost: 20, face: true },
  { id: "towel", cat: "tool", name: "towel", shape: "towel", prob: 50, cost: 50, face: true },
  { id: "stethoscope", cat: "tool", name: "stethoscope", shape: "stethoscope", prob: 25, cost: 75, dir: true },
  { id: "magic marker", cat: "tool", name: "magic marker", shape: "marker", prob: 15, cost: 50 },
  { id: "tin whistle", cat: "tool", name: "tin whistle", look: "whistle", shape: "whistle", prob: 100, cost: 10 },
  { id: "magic whistle", cat: "tool", name: "magic whistle", look: "whistle", shape: "whistle", prob: 30, cost: 10 },
  { id: "pick-axe", cat: "tool", name: "pick-axe", shape: "pickaxe", prob: 20, cost: 50, dir: true },
  { id: "saddle", cat: "tool", name: "saddle", shape: "saddle", prob: 5, cost: 150, dir: true },
  { id: "luckstone", cat: "tool", name: "luckstone", shape: "stone", prob: 0, cost: 60 },
  // what is left of a broken statue or headstone
  { id: "rock", cat: "tool", name: "rock", shape: "stone", prob: 0, cost: 0, stack: true, wt: 10 },
  { id: "unicorn horn", cat: "tool", name: "unicorn horn", shape: "horn", prob: 0, cost: 100 },
  // ---- gems (NetHack's objects.c): a unicorn's delight. Glass looks just the same until you know it. ----
  ...[["diamond", "white", 0xf4f8ff, 4000, 6], ["ruby", "red", 0xe02838, 3500, 8], ["sapphire", "blue", 0x2858e0, 3000, 8], ["emerald", "green", 0x20b858, 2500, 10],
    ["citrine", "yellow", 0xf0d030, 1500, 12], ["amethyst", "violet", 0xa050e0, 600, 14], ["jet", "black", 0x1c1c24, 850, 14], ["agate", "orange", 0xf08020, 200, 16],
  ].flatMap(([name, hue, hex, cost, prob]) => [
    { id: name, cat: "tool", name, look: hue + " gem", hex, shape: "gem", gem: true, prob, cost, stack: true, wt: 1 },
    { id: `worthless piece of ${hue} glass`, cat: "tool", name: `worthless piece of ${hue} glass`, look: hue + " gem", hex, shape: "gem", gem: true, glass: true, prob: 20, cost: 6, stack: true, wt: 1 },
  ]),
  // ---- the things of the rite (see realm.js): never random loot ----
  { id: "wax candle", cat: "tool", name: "wax candle", shape: "candle", prob: 0, cost: 20, stack: true, wt: 2 },
  { id: "silver bell", cat: "tool", name: "the Silver Bell", shape: "bell", prob: 0, cost: 5000, relic: true, wt: 10 },
  { id: "candelabrum", cat: "tool", name: "the Candelabrum", shape: "candelabrum", prob: 0, cost: 5000, relic: true, wt: 10 },
  { id: "book of the dead", cat: "tool", name: "the Book of the Dead", shape: "tome", prob: 0, cost: 10000, relic: true, wt: 20 },
  { id: "ember crown", cat: "goal", name: "the Ember Crown", prob: 0 },
];
// containers: never random loot, placed by the level
ITEMS.push(
  { id: "large box", cat: "box", name: "large box", container: true, prob: 0 },
  { id: "chest", cat: "box", name: "chest", container: true, prob: 0 },
);
// Artifacts, after NetHack: one of each per game. vs: who the bonus works on ("all", a monster
// class, or "!fire"/"!cold"/"!shock" for those who don't resist it). hit: +1d(hit) to hit.
// dmg: +1d(dmg) damage, or 0 for double damage. el: what else happens. effect: given while wielded.
export const ARTIFACTS = [
  { name: "Excalibur", base: "long sword", vs: "all", hit: 5, dmg: 10, effect: "searching", tint: 0xe8ecff, glow: 0x6080ff, lawful: true,
    desc: "The legendary blade of kings. Hits hard and true, and helps you find hidden things." },
  { name: "Stormbringer", base: "broadsword", vs: "all", hit: 5, dmg: 2, el: "drain", tint: 0x1a1420, glow: 0x6010a0,
    desc: "A black runesword that drinks the souls of what it kills, healing you." },
  { name: "Mjollnir", base: "war hammer", vs: "!shock", hit: 5, dmg: 24, el: "shock", tint: 0xc8d8ff, glow: 0x4080ff,
    desc: "The hammer of the thunder god. Lightning strikes whatever it hits." },
  { name: "Frost Brand", base: "long sword", vs: "!cold", hit: 5, dmg: 0, el: "cold", effect: "coldres", tint: 0xb0e8ff, glow: 0x40b0ff,
    desc: "An ice-cold blade: double damage to all who feel the cold. Protects you from cold." },
  { name: "Fire Brand", base: "long sword", vs: "!fire", hit: 5, dmg: 0, el: "fire", effect: "fireres", tint: 0xffa070, glow: 0xff4010,
    desc: "A blazing blade: double damage to all who can burn. Protects you from fire." },
  { name: "Grayswandir", base: "saber", vs: "all", hit: 5, dmg: 0, el: "silver", tint: 0xe0e0ea, glow: 0x9090b0,
    desc: "A silver saber that does double damage, and burns demons and the undead." },
  { name: "Sting", base: "elven dagger", vs: "orc", hit: 5, dmg: 0, effect: "warning", tint: 0xd8f0ff, glow: 0x4090ff,
    desc: "An elven dagger: double damage to orcs, and it warns you of monsters nearby." },
  { name: "Orcrist", base: "elven broadsword", vs: "orc", hit: 5, dmg: 0, effect: "warning", tint: 0xd8f0ff, glow: 0x4090ff,
    desc: "The Goblin-cleaver: double damage to orcs, and it warns you of monsters nearby." },
  { name: "Magicbane", base: "athame", vs: "all", hit: 3, dmg: 4, el: "magic", effect: "magicres", tint: 0x5a3090, glow: 0xa040ff,
    desc: "A wizard's blade that stuns, scares and confuses, and shields you from magic." },
  { name: "Staff of Aesculapius", base: "quarterstaff", vs: "all", hit: 0, dmg: 0, invoke: "healing", tint: 0xe8f0d0, glow: 0x60d080,
    desc: "The healer's staff: double damage. Invoke it (#) to heal half your wounds and cure sickness." },
  { name: "Sceptre of Might", base: "mace", vs: "all", hit: 5, dmg: 0, invoke: "conflict", tint: 0xd8b050, glow: 0xff5020,
    desc: "A king's mace: double damage. Invoke it (#) and monsters turn on each other for a while." },
  { name: "Longbow of Diana", base: "bow", vs: "all", hit: 5, dmg: 0, invoke: "ammo", tint: 0xd8e8c0, glow: 0x80d0ff,
    desc: "The huntress's bow. Invoke it (#) and a sheaf of arrows appears at your feet." },
  { name: "Snickersnee", base: "katana", vs: "all", hit: 0, dmg: 8, tint: 0xf0f0f8, glow: 0x8090a0,
    desc: "A samurai's katana, sharper than any other." },
  { name: "Vorpal Blade", base: "long sword", vs: "all", hit: 5, dmg: 1, el: "behead", tint: 0xf0f0ff, glow: 0xa0ffd0,
    desc: "One, two! One, two! And through and through... Now and then it cuts off a head." },
  { name: "Cleaver", base: "battle-axe", vs: "all", hit: 3, dmg: 6, tint: 0xc0b0a0, glow: 0x806040,
    desc: "A huge barbarian axe that cleaves through anything." },
  { name: "Dragonbane", base: "broadsword", vs: "dragon", hit: 5, dmg: 0, effect: "reflect", tint: 0xd0ffd0, glow: 0x30c060,
    desc: "Double damage to dragons, and it reflects their breath." },
  { name: "Giantslayer", base: "long sword", vs: "giant", hit: 5, dmg: 0, tint: 0xd8d0b0, glow: 0xc09040,
    desc: "Double damage to giants." },
  { name: "Ogresmasher", base: "war hammer", vs: "ogre", hit: 5, dmg: 0, tint: 0xb0a090, glow: 0xa06030,
    desc: "Double damage to ogres." },
  { name: "Trollsbane", base: "morning star", vs: "troll", hit: 5, dmg: 0, effect: "regen", tint: 0xa0c0a0, glow: 0x40a040,
    desc: "Double damage to trolls, and you heal quickly while you wield it." },
  { name: "Sunsword", base: "long sword", vs: "undead", hit: 5, dmg: 0, tint: 0xfff0b0, glow: 0xffc030,
    desc: "A blade of sunlight: double damage to the undead." },
  { name: "Demonbane", base: "long sword", vs: "demon", hit: 5, dmg: 0, tint: 0xfff8e0, glow: 0xffe080,
    desc: "Double damage to demons." },
];
// ---- spellbooks, after NetHack's objects.c: spell, level, school, read delay, odds, needs a direction ----
export const SPELL_LIST = [
  ["force bolt", 1, "attack", 2, 35, 1], ["magic missile", 2, "attack", 2, 45, 1], ["drain life", 2, "attack", 2, 10, 1], ["cone of cold", 4, "attack", 7, 10, 1],
  ["fireball", 4, "attack", 4, 20, 1], ["finger of death", 7, "attack", 10, 5, 1],
  ["healing", 1, "healing", 2, 40, 1], ["cure blindness", 2, "healing", 2, 25, 0], ["cure sickness", 3, "healing", 3, 32, 0], ["extra healing", 3, "healing", 5, 27, 1],
  ["stone to flesh", 3, "healing", 1, 15, 1], ["restore ability", 4, "healing", 5, 25, 0],
  ["detect monsters", 1, "divination", 1, 43, 0], ["light", 1, "divination", 1, 45, 0], ["detect food", 2, "divination", 3, 30, 0], ["clairvoyance", 3, "divination", 3, 15, 0],
  ["detect unseen", 3, "divination", 4, 20, 0], ["identify", 3, "divination", 6, 20, 0], ["detect treasure", 4, "divination", 5, 20, 0], ["magic mapping", 5, "divination", 7, 18, 0],
  ["sleep", 1, "enchantment", 1, 50, 1], ["confuse monster", 2, "enchantment", 2, 30, 0], ["slow monster", 2, "enchantment", 2, 30, 1], ["cause fear", 3, "enchantment", 3, 25, 0],
  ["charm monster", 3, "enchantment", 3, 20, 0],
  ["protection", 1, "clerical", 3, 18, 0], ["create monster", 2, "clerical", 3, 35, 0], ["remove curse", 3, "clerical", 5, 25, 0], ["create familiar", 6, "clerical", 7, 10, 0],
  ["turn undead", 6, "clerical", 8, 16, 1],
  ["jumping", 1, "escape", 3, 20, 1], ["haste self", 3, "escape", 4, 33, 0], ["invisibility", 4, "escape", 5, 25, 0], ["levitation", 4, "escape", 4, 20, 0], ["teleport away", 6, "escape", 6, 15, 1],
  ["knock", 1, "matter", 1, 35, 1], ["wizard lock", 2, "matter", 3, 30, 1], ["dig", 5, "matter", 6, 20, 1], ["polymorph", 6, "matter", 8, 10, 1], ["cancellation", 7, "matter", 8, 15, 1],
];
export const SPELL_TEXT = {
  "force bolt": "A blow of force: 2d12 to the first creature in the way.", "magic missile": "A ray of missiles that grows with your level.", "drain life": "Takes a level from the creature it hits.",
  "cone of cold": "A ray of cold that grows with your level.", fireball: "A ray of fire that grows with your level.", "finger of death": "A death ray.",
  healing: "Heals you (aim at yourself) or the creature you aim at.", "cure blindness": "Lets you see again.", "cure sickness": "Cures food poisoning and disease.", "extra healing": "Heals a lot and cures blindness.",
  "stone to flesh": "Aimed at yourself it stops you turning to stone.", "restore ability": "Gives back lost attribute points.",
  "detect monsters": "Shows the monsters on this level.", light: "Lights up the room.", "detect food": "Shows the food on this level.", clairvoyance: "Maps the cave around you.",
  "detect unseen": "Shows hidden traps and lets you see the invisible for a while.", identify: "Identifies things you carry.", "detect treasure": "Shows the objects on this level.", "magic mapping": "Maps the whole level.",
  sleep: "A ray that puts creatures to sleep.", "confuse monster": "Your next blow confuses the creature it hits.", "slow monster": "Slows the creature it hits.", "cause fear": "The monsters you see flee.",
  "charm monster": "Tames the creatures next to you.",
  protection: "A golden haze improves your AC for a while.", "create monster": "Makes a monster appear.", "remove curse": "Lifts curses from what you wear (everything, when Skilled).", "create familiar": "Summons a pet.",
  "turn undead": "Hurts and scares the undead it hits.",
  jumping: "Leap up to three squares.", "haste self": "Makes you fast for a while.", invisibility: "Makes you invisible for a while.", levitation: "Lifts you off the floor for a while.", "teleport away": "Sends the creature it hits elsewhere.",
  knock: "Opens locked doors and boxes.", "wizard lock": "Shuts and locks a door.", dig: "Digs through rock, or down through the floor.", polymorph: "Turns the creature it hits into another.", cancellation: "Strips a creature of its special powers.",
};
for (const [spell, level, school, delay, prob, dir] of SPELL_LIST) ITEMS.push({ id: "spellbook of " + spell, cat: "spellbook", name: "spellbook of " + spell, prob, spell, level, school, delay, dir: dir ? "spell" : undefined, cost: 100 * level });
ITEMS.push({ id: "spellbook of blank paper", cat: "spellbook", name: "spellbook of blank paper", prob: 18, fixedLook: true, cost: 60 });
// Spellcasting by role (NetHack's role.c): base penalty, emergency-spell bonus, shield and metal-suit penalty, casting stat, special spell.
export const SPELL_ROLE = {
  archeologist: { base: 5, emerg: 0, shield: 2, suit: 10, stat: "int", special: "magic mapping" }, barbarian: { base: 14, emerg: 0, shield: 0, suit: 8, stat: "int", special: "haste self" },
  healer: { base: 3, emerg: -3, shield: 2, suit: 10, stat: "wis", special: "cure sickness" }, priest: { base: 3, emerg: -2, shield: 2, suit: 10, stat: "wis", special: "remove curse" },
  ranger: { base: 9, emerg: 2, shield: 1, suit: 10, stat: "int", special: "invisibility" }, rogue: { base: 8, emerg: 0, shield: 1, suit: 9, stat: "int", special: "detect treasure" },
  samurai: { base: 10, emerg: 0, shield: 0, suit: 8, stat: "int", special: "clairvoyance" }, valkyrie: { base: 10, emerg: -2, shield: 0, suit: 9, stat: "wis", special: "cone of cold" },
  wizard: { base: 1, emerg: 0, shield: 3, suit: 10, stat: "int", special: "magic missile" },
};
// Power (Pw): [start, start die, low-level fix, low-level die, high-level fix, high-level die, the level where "high" begins]
export const ENERGY_ROLE = {
  archeologist: [1, 0, 0, 1, 0, 1, 14], barbarian: [1, 0, 0, 1, 0, 1, 10], healer: [1, 4, 0, 1, 0, 2, 20], priest: [4, 3, 0, 2, 0, 2, 10], rogue: [1, 0, 0, 1, 0, 1, 11],
  ranger: [1, 0, 0, 1, 0, 1, 12], samurai: [1, 0, 0, 1, 0, 1, 11], valkyrie: [1, 0, 0, 1, 0, 1, 10], wizard: [4, 3, 0, 2, 0, 3, 12],
};
export const ENERGY_RACE = { human: [1, 2, 2], elf: [2, 3, 3], dwarf: [0, 0, 0], gnome: [2, 2, 2], orc: [1, 1, 1] };
const METAL = new Set(["ring mail", "scale mail", "chain mail", "splint mail", "plate mail", "orcish ring mail", "orcish chain mail", "banded mail", "bronze plate mail", "elven mithril-coat", "dwarvish mithril-coat",
  "iron helm", "orcish helm", "dwarvish iron helm", "dented pot", "helm of telepathy", "gauntlets of power", "iron shoes", "kicking boots"]);

// ---- weights, after NetHack's objects.c ----
const WT_CAT = { weapon: 30, armor: 10, ring: 3, amulet: 20, potion: 20, scroll: 5, wand: 7, food: 2, tool: 5, box: 350, goal: 10, spellbook: 50 };
const WT = {
  dagger: 10, "elven dagger": 10, "orcish dagger": 10, athame: 10, knife: 5, "short sword": 30, "elven short sword": 30, "orcish short sword": 30, "dwarvish short sword": 30,
  "long sword": 40, katana: 40, "two-handed sword": 150, tsurugi: 60, scimitar: 40, saber: 40, broadsword: 70, "elven broadsword": 70, axe: 60, "battle-axe": 120,
  mace: 30, "morning star": 120, "war hammer": 50, spear: 30, quarterstaff: 40, bow: 30, "elven bow": 30, "orcish bow": 30, arrow: 1, "elven arrow": 1, "orcish arrow": 1,
  crossbow: 50, "crossbow bolt": 1, club: 30, aklys: 15, flail: 15, "dwarvish mattock": 120, trident: 25, javelin: 20, lance: 180, halberd: 150, glaive: 75, dart: 1, shuriken: 1,
  "leather armor": 150, "studded leather armor": 200, "ring mail": 250, "scale mail": 250, "chain mail": 300, "splint mail": 400, "plate mail": 450, "leather jacket": 30,
  "orcish ring mail": 250, "orcish chain mail": 300, "banded mail": 350, "bronze plate mail": 450, "elven mithril-coat": 150, "dwarvish mithril-coat": 150, "crystal plate mail": 450,
  "leather cap": 3, "iron helm": 30, "orcish helm": 30, "dwarvish iron helm": 30, "elven leather helm": 3, "dented pot": 10, "helm of brilliance": 50, "helm of telepathy": 50, "dunce cap": 4,
  "small shield": 30, "large shield": 100, "orcish shield": 50, "elven shield": 40, "dwarvish roundshield": 100, "shield of reflection": 50,
  "leather cloak": 15, robe: 15, "low boots": 10, "iron shoes": 50, "speed boots": 20, "high boots": 20, "elven boots": 15, "levitation boots": 15, "kicking boots": 50, "fumble boots": 20,
  "leather gloves": 10, "gauntlets of power": 30, "gauntlets of dexterity": 10, "gauntlets of fumbling": 10,
  "food ration": 20, "tripe ration": 10, egg: 1, apple: 2, orange: 2, pear: 2, melon: 5, banana: 2, carrot: 2, "sprig of wolfsbane": 1, "clove of garlic": 1, "slime mold": 5,
  "cream pie": 10, "candy bar": 2, "fortune cookie": 1, pancake: 2, "lembas wafer": 5, "cram ration": 15, "eucalyptus leaf": 1, "K-ration": 10, "C-ration": 10, "meat stick": 1, "lump of royal jelly": 2,
  sack: 15, "oilskin sack": 15, "bag of holding": 15, "bag of tricks": 15, "skeleton key": 3, "lock pick": 4, "credit card": 1, "oil lamp": 20, "magic lamp": 20, "brass lantern": 30,
  mirror: 13, lenses: 3, blindfold: 2, towel: 2, stethoscope: 2, "magic marker": 2, "tin whistle": 3, "magic whistle": 3, "pick-axe": 100, luckstone: 10, "unicorn horn": 20,
  "large box": 350, chest: 600, saddle: 200,
};
// ---- weapon skills, after NetHack's objects.c ----
const SKILL_OF = {
  dagger: "dagger", "elven dagger": "dagger", "orcish dagger": "dagger", athame: "dagger", knife: "knife", axe: "axe", "battle-axe": "axe", "pick-axe": "pick-axe", "dwarvish mattock": "pick-axe",
  "short sword": "short sword", "elven short sword": "short sword", "orcish short sword": "short sword", "dwarvish short sword": "short sword",
  broadsword: "broadsword", "elven broadsword": "broadsword", "long sword": "long sword", katana: "long sword", "two-handed sword": "two-handed sword", tsurugi: "two-handed sword",
  scimitar: "scimitar", saber: "saber", club: "club", aklys: "club", mace: "mace", "morning star": "morning star", flail: "flail", "war hammer": "hammer", quarterstaff: "quarterstaff",
  halberd: "polearms", glaive: "polearms", spear: "spear", javelin: "spear", trident: "trident", lance: "lance", bow: "bow", "elven bow": "bow", "orcish bow": "bow",
  arrow: "bow", "elven arrow": "bow", "orcish arrow": "bow", crossbow: "crossbow", "crossbow bolt": "crossbow", dart: "dart", shuriken: "shuriken",
};
const TWO_HANDED = new Set(["two-handed sword", "tsurugi", "battle-axe", "dwarvish mattock", "halberd", "glaive", "quarterstaff"]);
for (const d of ITEMS) {
  d.wt = WT[d.id] ?? (/dragon scale mail/.test(d.id) ? 40 : WT_CAT[d.cat] ?? 5);
  if (SKILL_OF[d.id]) d.sk = SKILL_OF[d.id];
  if (TWO_HANDED.has(d.id)) d.two = true;
  if (METAL.has(d.id)) d.metal = true;
}
for (const a of ARTIFACTS) {
  const base = ITEMS.find((i) => i.id === a.base);
  const { dmg, hit, vs, ...rest } = a; // dmg here is the artifact bonus, not the base weapon damage
  ITEMS.push({ ...base, ...rest, id: a.name, name: a.name, baseName: base.name, cat: "weapon", prob: 0, artifact: true, art: a });
}
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

// NetHack mkobj.c odds. Gems ride with the tools, so that share is a little larger.
export const CATEGORY_PROB = { weapon: 10, armor: 10, ring: 3, amulet: 1, potion: 16, scroll: 16, wand: 4, food: 20, tool: 11, spellbook: 4 };
// Categories whose look is shuffled each game, so you must find out what they do.
export const UNIDENTIFIED = new Set(["ring", "amulet", "potion", "scroll", "wand", "spellbook"]);
export const STACKS = new Set(["potion", "scroll", "food"]);

export const CATEGORY_LABEL = {
  weapon: "Weapon", armor: "Armor", ring: "Ring", amulet: "Amulet", potion: "Potion",
  scroll: "Scroll", wand: "Wand", food: "Food", tool: "Tool", goal: "Relic", spellbook: "Spellbook",
};

// Appearance pools: { name, hex } — names are what an unidentified card says.
const POTION_LOOKS = [
  ["ruby", 0xd0203a], ["pink", 0xf080b0], ["orange", 0xf08020], ["yellow", 0xf0e040], ["emerald", 0x20c060],
  ["dark green", 0x1a6a30], ["cyan", 0x30e0e0], ["sky blue", 0x70b0f0], ["indigo", 0x4030a0], ["magenta", 0xd030c0],
  ["puce", 0xa05070], ["milky", 0xf0f0e8], ["swirly", 0x9070f0], ["bubbly", 0x80f0a0], ["smoky", 0x707078],
  ["cloudy", 0xc8d0d8], ["golden", 0xe0b030], ["murky", 0x6a5a30], ["black", 0x202024], ["fizzy", 0xf0a0a0],
  ["brilliant blue", 0x2050ff], ["purple-red", 0xa02060], ["effervescent", 0xd0f0c0], ["brown", 0x7a4a20], ["dark", 0x302830], ["white", 0xf8f8f8],
];
const RING_LOOKS = [
  ["wooden", 0x8a5a30], ["granite", 0x8a8a8a], ["opal", 0xe0f0f0], ["coral", 0xf07060], ["black onyx", 0x202020],
  ["moonstone", 0xc0d0f0], ["tiger eye", 0xc08020], ["jade", 0x40a060], ["bronze", 0xb07030], ["agate", 0xc06040],
  ["topaz", 0xf0c040], ["sapphire", 0x2040d0], ["ruby", 0xd02030], ["diamond", 0xf0ffff], ["pearl", 0xf8f0e8],
  ["iron", 0x707078], ["brass", 0xd0b050], ["emerald", 0x20c060], ["clay", 0xb07050], ["ivory", 0xf0e8d0],
  ["silver", 0xd0d0d8], ["gold", 0xe0b030], ["twisted", 0x9a8060], ["steel", 0xa0a8b0], ["obsidian", 0x101018],
  ["amethyst", 0x9050c0], ["glass", 0xc0f0ff], ["engagement", 0xf0f0ff], ["shiny", 0xf0f0a0], ["wire", 0x909090],
];
const AMULET_LOOKS = [
  ["circular", 0xd0b050], ["spherical", 0x80a0f0], ["oval", 0xd06070], ["triangular", 0x60c080],
  ["pyramidal", 0xe0c070], ["square", 0x9070d0], ["hexagonal", 0x60d0d0], ["concave", 0xc08040], ["octagonal", 0x8080a0],
];
const WAND_LOOKS = [
  ["oak", 0x8a6030], ["ebony", 0x2a2020], ["maple", 0xc08a50], ["pine", 0xd0b070], ["glass", 0xc0f0ff],
  ["crystal", 0xe0f0ff], ["iron", 0x707078], ["copper", 0xc07040], ["silver", 0xd0d0d8], ["bone", 0xe8e0c8],
  ["jeweled", 0x8040c0], ["runed", 0x406080], ["spiked", 0x505050], ["forked", 0x7a5a3a], ["curved", 0x9a7040],
  ["balsa", 0xe0d0a0], ["teak", 0x7a4a20], ["cherry", 0x9a3020], ["birch", 0xe8e0d0], ["marble", 0xe0e0e8],
  ["platinum", 0xe0e8f0], ["iridium", 0xb0c0d0], ["zinc", 0x9098a0], ["aluminum", 0xc8ccd0], ["uranium", 0x60a040],
  ["brass", 0xd0b050], ["tin", 0xa8a8b0],
];
// Made-up words for scroll labels.
const SYL = ["ka", "zu", "mor", "eth", "vel", "dra", "nok", "ith", "sul", "bra", "qua", "rhu", "tem", "orn", "fyl", "gax", "lio", "pex", "ump", "wyr", "ost", "jin", "cal", "dus"];
function scrollLabel() {
  const word = () => { let w = ""; const n = 2 + rn(2); for (let i = 0; i < n; i++) w += pick(SYL); return w; };
  return (word() + " " + word()).toUpperCase();
}

const BOOK_LOOKS = [
  ["parchment", 0xe0d0a0], ["vellum", 0xf0e8d0], ["ragged", 0x8a7a60], ["dog eared", 0xa08a60], ["mottled", 0x7a8a6a], ["stained", 0x6a5a40], ["cloth", 0x9a9aa8], ["leathery", 0x7a4a2a],
  ["white", 0xf0f0f0], ["pink", 0xf090b8], ["red", 0xc02828], ["orange", 0xe88020], ["yellow", 0xe8d838], ["velvet", 0x7a1848], ["light green", 0x80d878], ["dark green", 0x1a6a30],
  ["turquoise", 0x30c0b0], ["cyan", 0x30d8e8], ["light blue", 0x80b8f0], ["dark blue", 0x203890], ["indigo", 0x4030a0], ["magenta", 0xd030c0], ["purple", 0x8030b0], ["violet", 0xa070e0],
  ["tan", 0xc8a878], ["plaid", 0xa04040], ["light brown", 0xb08858], ["dark brown", 0x5a3a20], ["gray", 0x8a8a90], ["wrinkled", 0xb0a890], ["dusty", 0xa8a090], ["bronze", 0xb07838],
  ["copper", 0xc06838], ["silver", 0xd0d0d8], ["gold", 0xe8c040], ["glittering", 0xf0e0a0], ["shining", 0xf8f8e0], ["dull", 0x6a6a68], ["thin", 0xc0b8a0], ["thick", 0x8a6a48],
];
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
  assign("spellbook", BOOK_LOOKS);
  looks["spellbook of blank paper"] = { name: "plain", hex: 0xe8e0d0 };
  looks["potion of water"] = { name: "clear", hex: 0xd8f0ff };
  const usedLabels = new Set();
  for (const i of ITEMS.filter((i) => i.cat === "scroll")) {
    let l; do { l = scrollLabel(); } while (usedLabels.has(l));
    usedLabels.add(l);
    looks[i.id] = { name: l, hex: 0xe8d8b0 };
  }
  looks["scroll of blank paper"] = { name: "unlabeled", hex: 0xf0ece0 };
  const TOOL_LOOKS = { bag: 0x8a6a40, lamp: 0xc8a040, whistle: 0xb8bcc8 };
  for (const i of ITEMS.filter((i) => i.cat === "tool" && i.look)) looks[i.id] = { name: i.look, hex: i.hex ?? TOOL_LOOKS[i.look] };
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
  { id: "human", max: [18, 18, 18, 18, 18, 18], name: "Human", hp: 2, intr: [], desc: "Hardy and adaptable.", perk: "+2 max HP" },
  { id: "elf", max: [18, 18, 16, 20, 20, 18], name: "Elf", hp: 0, intr: ["keen"], desc: "Slender, sharp-eyed folk of the old woods.", perk: "Infravision · sees farther · sleep resistant from level 4" },
  { id: "dwarf", max: [18, 20, 20, 16, 16, 16], name: "Dwarf", hp: 3, nat: 1, intr: [], desc: "Stout miners, at home under the mountain.", perk: "+3 max HP · thick skin (AC −1) · infravision" },
  { id: "gnome", max: [18, 18, 18, 19, 18, 18], name: "Gnome", hp: -1, intr: ["displace"], desc: "Small, quick and hard to pin down.", perk: "Monsters miss you more · infravision" },
  { id: "orc", max: [18, 18, 18, 16, 16, 16], name: "Orc", hp: 1, intr: [], desc: "Tough raiders with iron stomachs.", perk: "Poison resistant · +1 max HP · infravision" },
];

// kit entries: [item id, { qty, ench, buc, equip, known }] — "*potion" etc. picks a random good one.
export const ROLES = [
  { id: "barbarian", name: "Barbarian", hp: 20, attr: [16, 15, 16, 7, 7, 6], dist: [30, 20, 30, 6, 7, 7], intr: [], color: 0x8a3a2a,
    desc: "A mighty warrior with a huge blade.", perk: "Poison resistant · strong · fast from level 7",
    kit: [["two-handed sword", { equip: true }], ["ring mail", { equip: true }], ["food ration", { qty: 2 }]] },
  { id: "valkyrie", name: "Valkyrie", hp: 18, attr: [10, 7, 10, 7, 7, 7], dist: [30, 20, 30, 6, 7, 7], intr: [], color: 0x3a6aa0,
    desc: "A shield-maiden of the north, hard to bring down.", perk: "Cold resistant · stealthy · fast from level 7",
    kit: [["long sword", { equip: true, ench: 1 }], ["dagger", { qty: 2 }], ["small shield", { equip: true, ench: 1 }], ["food ration", {}]] },
  { id: "samurai", name: "Samurai", hp: 16, attr: [10, 10, 17, 8, 7, 6], dist: [30, 30, 14, 10, 8, 8], intr: [], color: 0x9a2a3a,
    desc: "A swift swordmaster from a distant land.", perk: "Fast · keen katana",
    kit: [["katana", { equip: true }], ["studded leather armor", { equip: true }], ["dagger", { qty: 3 }]] },
  { id: "rogue", name: "Rogue", hp: 14, attr: [7, 10, 7, 7, 7, 6], dist: [20, 30, 20, 10, 10, 10], intr: ["thrower"], color: 0x3a3a3a,
    desc: "A sneak who never runs out of knives.", perk: "Throws with deadly aim · stealthy · searching from level 10",
    kit: [["short sword", { equip: true }], ["dagger", { qty: 8, ench: 1 }], ["leather armor", { equip: true }], ["potion of sickness", { qty: 2 }], ["lock pick", { buc: "u" }], ["food ration", {}]] },
  { id: "wizard", name: "Wizard", hp: 11, attr: [7, 7, 7, 10, 7, 7], dist: [10, 20, 20, 30, 10, 10], intr: [], color: 0x5a3aa0,
    desc: "Frail, but steeped in magic.", perk: "Starts with a wand, a ring and magic · teleport control at level 17",
    kit: [["quarterstaff", { equip: true }], ["cloak of protection", { equip: true }], ["*attackwand", {}], ["*ring", { equip: true }], ["*potion", {}], ["*scroll", { qty: 2 }], ["spellbook of force bolt", { buc: "b" }], ["*book", { buc: "b" }], ["apple", { qty: 2 }]] },
  { id: "priest", name: "Priest", fem: "Priestess", hp: 15, attr: [7, 7, 7, 7, 10, 7], dist: [15, 15, 20, 10, 30, 10], intr: ["bucsight"], color: 0xd0c8a0,
    desc: "A servant of the light who can sense blessings and curses.", perk: "Sees if items are blessed or cursed",
    kit: [["mace", { equip: true, buc: "b" }], ["leather cloak", { equip: true }], ["potion of water", { qty: 4, buc: "b", name: "holy water" }], ["potion of healing", {}], ["*book", { buc: "b" }], ["*book", { buc: "b" }], ["carrot", { qty: 2 }], ["apple", {}]] },
  { id: "healer", name: "Healer", hp: 12, attr: [7, 7, 11, 7, 13, 16], dist: [15, 15, 25, 20, 20, 5], intr: [], color: 0xf0f0f0, gold: 500,
    desc: "A physician with a bag full of potions.", perk: "Poison resistant · rich",
    kit: [["dagger", { equip: true }], ["leather gloves", { equip: true, ench: 1 }], ["potion of healing", { qty: 4 }], ["potion of extra healing", { qty: 3 }], ["wand of sleep", {}], ["stethoscope", { buc: "u" }], ["spellbook of healing", { buc: "b" }], ["spellbook of extra healing", { buc: "b" }], ["spellbook of stone to flesh", { buc: "b" }], ["apple", { qty: 3 }]] },
  { id: "ranger", name: "Ranger", hp: 14, attr: [13, 9, 13, 13, 13, 7], dist: [30, 20, 20, 10, 10, 10], intr: ["archer", "keen"], color: 0x3a6a3a,
    desc: "A hunter of the wilds who strikes from afar.", perk: "Fires several arrows at once · keen eyes · searching",
    kit: [["dagger", { ench: 1 }], ["bow", { equip: true, ench: 1 }], ["arrow", { qty: 40, ench: 2 }], ["leather cloak", { equip: true }], ["cram ration", { qty: 4 }]] },
  { id: "archeologist", name: "Archeologist", hp: 14, attr: [7, 7, 7, 10, 10, 7], dist: [20, 10, 20, 20, 20, 10], intr: [], color: 0x8a6a3a,
    desc: "An explorer who digs through anything.", perk: "Fast · pick-axe and sack · searching from level 10",
    kit: [["dagger", { equip: true, ench: 2 }], ["leather armor", { equip: true }], ["leather cap", { equip: true }], ["pick-axe", {}], ["sack", { buc: "u" }], ["scroll of magic mapping", {}], ["food ration", { qty: 2 }]] },
];

// ---- skills: the best each role can reach (1 Basic, 2 Skilled, 3 Expert, 4 Master) ----
export const SPELL_SCHOOLS = ["attack", "healing", "divination", "enchantment", "clerical", "escape", "matter"];
export const SKILL_NAMES = {
  bare: "bare-handed combat", martial: "martial arts", twoweapon: "two-weapon combat", riding: "riding", "pick-axe": "pick-axe", polearms: "polearms", hammer: "hammer",
  attack: "attack spells", healing: "healing spells", divination: "divination spells", enchantment: "enchantment spells", clerical: "clerical spells", escape: "escape spells", matter: "matter spells",
};
export const SKILL_MAX = {
  archeologist: { dagger: 1, knife: 1, "pick-axe": 3, "short sword": 1, scimitar: 2, saber: 3, club: 2, quarterstaff: 2, dart: 1, bare: 3, twoweapon: 1, riding: 1, attack: 1, healing: 1, divination: 3, matter: 1 },
  barbarian: { dagger: 1, axe: 3, "pick-axe": 2, "short sword": 3, broadsword: 2, "long sword": 2, "two-handed sword": 3, scimitar: 2, saber: 1, club: 2, mace: 2, "morning star": 2, flail: 1, hammer: 3, quarterstaff: 1, spear: 2, trident: 2, bow: 1, bare: 4, twoweapon: 1, riding: 1, attack: 1, escape: 1 },
  healer: { dagger: 2, knife: 3, "short sword": 2, scimitar: 1, saber: 1, club: 2, mace: 1, quarterstaff: 3, polearms: 1, spear: 1, trident: 1, dart: 3, shuriken: 2, bare: 1, healing: 3 },
  priest: { club: 3, mace: 3, "morning star": 3, flail: 3, hammer: 3, quarterstaff: 3, polearms: 2, spear: 2, trident: 2, lance: 1, bow: 1, crossbow: 1, dart: 1, shuriken: 1, bare: 1, healing: 3, divination: 3, clerical: 3 },
  rogue: { dagger: 3, knife: 3, "short sword": 3, broadsword: 2, "long sword": 2, "two-handed sword": 1, scimitar: 2, saber: 2, club: 2, mace: 2, "morning star": 1, flail: 1, hammer: 1, polearms: 1, spear: 1, crossbow: 3, dart: 3, shuriken: 2, bare: 3, twoweapon: 3, riding: 1, divination: 2, escape: 2, matter: 2 },
  ranger: { dagger: 3, knife: 2, axe: 2, "pick-axe": 1, "short sword": 1, "morning star": 1, flail: 2, hammer: 1, quarterstaff: 1, polearms: 2, spear: 3, trident: 1, bow: 3, crossbow: 3, dart: 3, shuriken: 2, bare: 1, riding: 1, healing: 1, divination: 3, escape: 1 },
  samurai: { dagger: 1, knife: 2, "short sword": 3, broadsword: 2, "long sword": 3, "two-handed sword": 3, scimitar: 1, saber: 1, flail: 2, quarterstaff: 1, polearms: 2, spear: 2, lance: 2, bow: 3, shuriken: 3, martial: 4, twoweapon: 3, riding: 2, attack: 1, divination: 1, clerical: 2 },
  valkyrie: { dagger: 3, axe: 3, "pick-axe": 2, "short sword": 2, broadsword: 2, "long sword": 3, "two-handed sword": 3, scimitar: 1, saber: 1, hammer: 3, quarterstaff: 1, polearms: 2, spear: 3, trident: 1, lance: 2, bare: 3, twoweapon: 2, riding: 2, attack: 1, escape: 1 },
  wizard: { dagger: 3, knife: 2, axe: 2, "short sword": 1, club: 2, mace: 1, quarterstaff: 3, polearms: 2, spear: 1, trident: 1, dart: 3, shuriken: 1, bare: 1, riding: 1, attack: 3, healing: 2, divination: 3, enchantment: 2, clerical: 2, escape: 3, matter: 3 },
};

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
// NetHack's role.c / attrib.c: what each role and race gains at which experience level.
export const LEVEL_INTR = {
  archeologist: [[1, "speed"], [10, "searching"]],
  barbarian: [[1, "poisonres"], [7, "speed"], [15, "stealth"]],
  healer: [[1, "poisonres"], [15, "warning"]],
  priest: [[15, "warning"], [20, "fireres"]],
  ranger: [[1, "searching"], [7, "infravision"], [15, "seeinv"]],
  rogue: [[1, "stealth"], [10, "searching"]],
  samurai: [[1, "speed"], [15, "stealth"]],
  valkyrie: [[1, "coldres"], [1, "stealth"], [7, "speed"]],
  wizard: [[15, "warning"], [17, "tcontrol"]],
  human: [],
  elf: [[1, "infravision"], [4, "sleepres"]],
  dwarf: [[1, "infravision"]],
  gnome: [[1, "infravision"]],
  orc: [[1, "infravision"], [1, "poisonres"]],
};
// NetHack's messages when an intrinsic comes or goes with a level.
export const LEVEL_TEXT = {
  speed: ["You feel quick!", "You feel slow!"], stealth: ["You feel stealthy!", "You feel clumsy."], warning: ["You feel sensitive!", "You feel less sensitive."],
  searching: ["You feel perceptive!", "You feel dull."], fireres: ["You feel cool!", "You feel warmer."], coldres: ["You feel full of hot air.", "You feel cooler."],
  sleepres: ["You feel wide awake.", "You feel tired!"], poisonres: ["You feel healthy.", "You feel a little sick!"], tcontrol: ["You feel in control of yourself.", "You feel less in control."],
  infravision: ["", ""], seeinv: ["", ""],
};
// NetHack's alignments by role and race, and each role's pantheon (lawful, neutral, chaotic).
export const ALIGNS = ["lawful", "neutral", "chaotic"];
export const ROLE_ALIGN = { archeologist: ["lawful", "neutral"], barbarian: ["neutral", "chaotic"], healer: ["neutral"], priest: ALIGNS, ranger: ["neutral", "chaotic"], rogue: ["chaotic"], samurai: ["lawful"], valkyrie: ["lawful", "neutral"], wizard: ["neutral", "chaotic"] };
export const RACE_ALIGN = { human: ALIGNS, elf: ["chaotic"], dwarf: ["lawful"], gnome: ["neutral"], orc: ["chaotic"] };
export const GODS = {
  archeologist: ["Quetzalcoatl", "Camaxtli", "Huhetotl"], barbarian: ["Mitra", "Crom", "Set"], healer: ["Athena", "Hermes", "Poseidon"],
  ranger: ["Mercury", "Venus", "Mars"], rogue: ["Issek", "Mog", "Kos"], samurai: ["Amaterasu Omikami", "Raijin", "Susanowo"],
  valkyrie: ["Tyr", "Odin", "Loki"], wizard: ["Ptah", "Thoth", "Anhur"],
};
export const GIFT_TEXT = {
  disintres: ["You feel very firm.", "Disintegration resistant"],
  tcontrol: ["You feel in control of yourself.", "Teleport control"],
  poisonres: ["You feel healthy.", "Poison resistant"],
  sleepres: ["You feel wide awake.", "Sleep resistant"],
  keen: ["Your eyes feel sharper. You can see farther!", "Keen eyes"],
  teleportitis: ["You feel very jumpy.", "Teleportitis"],
  freeaction: ["You feel limber.", "Free action"],
  fireres: ["You feel a momentary chill.", "Fire resistant"],
  coldres: ["You feel full of hot air.", "Cold resistant"],
  shockres: ["Your health currently feels amplified!", "Shock resistant"],
  telepathy: ["You feel a strange mental acuity.", "Telepathic"],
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
// What the Oracle says for a full fee: true things about this dungeon.
export const ORACLES = [
  "If thy pet will not tread upon a thing, leave it lie: it is accursed. And what thy pet carries out of a shop, the shopkeeper counts as lost.",
  "The priest of the town below the mines asks four hundred pieces of gold for each level of thy skill, and his thanks will turn aside many a blow.",
  "Where the Gnomish Mines end, a gray stone waits. Who carries it keeps the favor of fortune from fading.",
  "A long sword dipped in a fountain by a worthy hand of the fifth level may come out a king's blade. The unworthy fare worse.",
  "Drop what thou doubtest upon an altar: the black flash names the cursed, the amber the blessed.",
  "A ring let fall into a sink tells its nature as it goes. Few come back up the drain.",
  "The dwarves of the mines carry the picks that open every wall, and the graves give up their dead to those who dig.",
  "Pray only when thy need is great and thy last prayer long past; the gods weary of beggars.",
];
// What NetHack carves on headstones.
export const EPITAPHS = [
  "Rest in peace", "R.I.P.", "Rest In Pieces", "Note -- there are NO valuable items in this grave", "The Grave of the Unknown Hacker",
  "We weren't sure who this was, but we buried him here anyway", "Sparky -- he was a very good dog", "Beware of Electric Third Rail",
  "Og friend. Og good dude. Og died. Og now food", "Look out below!", "Please don't dig me up. I'm perfectly happy down here. -- Resident",
  "Be careful, or this could happen to you!", "Caution! This grave contains toxic waste", "Sum quod eris", "Go away!", "I made an ash of myself",
];
// Traps as in NetHack's mktrap(): any kind the depth allows, each as likely as the next.
export const TRAPS = [
  { id: "arrow trap", min: 1, prob: 8, color: 0x8a6a4a, desc: "Shoots an arrow at whoever steps on it." },
  { id: "dart trap", min: 1, prob: 6, color: 0x6a8a4a, desc: "Fires a dart that may be poisoned." },
  { id: "squeaky board", min: 1, prob: 6, color: 0xa08050, desc: "Squeaks loudly and wakes the monsters." },
  { id: "bear trap", min: 1, prob: 6, color: 0x9aa0a8, desc: "Steel jaws that hold you in place for a while." },
  { id: "pit", min: 1, prob: 6, color: 0x2a1a10, desc: "You fall in, get hurt and must climb out." },
  { id: "sleeping gas trap", min: 2, prob: 5, color: 0x9a70d0, desc: "A cloud of gas puts you to sleep." },
  { id: "teleport trap", min: 1, prob: 4, color: 0xd060ff, desc: "Whisks you away to somewhere else on the level." },
  { id: "level teleporter", min: 5, prob: 2, color: 0xff60c0, desc: "Sends you to another dungeon level." },
  { id: "trap door", min: 1, prob: 4, color: 0x6a4424, desc: "Drops you down to the next level." },
  { id: "magic trap", min: 1, prob: 3, color: 0x60c0ff, desc: "Something unpredictable happens." },
  { id: "fire trap", min: 15, prob: 3, color: 0xff6020, desc: "A tower of flame erupts. Scrolls may burn." },
  { id: "land mine", min: 6, prob: 3, color: 0x7a7a6a, desc: "Explodes for heavy damage and wounds your legs." },
  { id: "polymorph trap", min: 8, prob: 2, color: 0x40d080, desc: "Whoever steps on it comes away as something else." },
  { id: "statue trap", min: 8, prob: 3, color: 0x8a8c94, desc: "A statue that comes to life when you come close." },
  // never laid at random: the holes of the boulder halls
  { id: "hole", min: 999, prob: 0, color: 0x101010, desc: "A hole in the floor. Push a boulder into it, or fall to the level below." },
];

// Readable names for intrinsics (race, role, corpses).
export const INTRINSICS = {
  poisonres: ["Poison resistance", "Poison and poisonous food barely hurt you."],
  infravision: ["Infravision", "You see warm-blooded monsters in the dark, as far as your line of sight goes."],
  tcontrol: ["Teleport control", "When you teleport, you choose where (and to which level)."],
  disintres: ["Disintegration resistance", "Disintegration blasts cannot harm you."],
  sleepres: ["Sleep resistance", "Sleeping gas and potions can't put you to sleep."],
  keen: ["Keen eyes", "You see farther in the dark."],
  displace: ["Displacement", "Monsters often miss you."],
  speed: ["Speed", "You are intrinsically fast."],
  thrower: ["Knife thrower", "You often throw several daggers at once."],
  archer: ["Archer", "You often fire several arrows at once."],
  bucsight: ["Holy sight", "You see whether items are blessed or cursed."],
  searching: ["Searching", "You notice hidden traps around you by yourself."],
  teleportitis: ["Teleportitis", "Now and then you teleport without warning."],
  freeaction: ["Free action", "Paralysis and gazes can't hold you."],
  fireres: ["Fire resistance", "Fire hurts you much less."],
  coldres: ["Cold resistance", "Cold hurts you much less."],
  shockres: ["Shock resistance", "Lightning hurts you much less."],
  telepathy: ["Telepathy", "You sense the minds of monsters on the level (they show on the map)."],
  warning: ["Warning", "You sense monsters nearby (they show on the map)."],
  stealth: ["Stealth", "You move silently; sleeping monsters stay asleep."],
  levitation: ["Levitation", "You float: floor traps cannot catch you, but you cannot reach the floor or stairs."],
  seeinv: ["See invisible", "You can see invisible monsters."],
  invis: ["Invisibility", "Monsters have a hard time hitting you."],
  conflict: ["Conflict", "Monsters near you fight each other."],
  aggravate: ["Aggravate monster", "Monsters always wake and hunt you."],
  reflect: ["Reflection", "Rays and breath bounce off you."],
  magicres: ["Magic resistance", "Magic missiles, death rays and polymorph cannot harm you."],
  breathing: ["Magical breathing", "Gas, strangling and choking cannot harm you."],
  restful: ["Restful sleep", "You fall asleep now and then."],
  fumble: ["Fumbling", "You trip over your own feet now and then."],
  kick: ["Mighty kicks", "Your kicks break doors and boxes easily."],
  brilliance: ["Brilliance", "Raises your Intelligence and Wisdom."],
  dunce: ["Dunce", "You feel very stupid."],
};

// Corpse effects and carried items given in the monster list fill in what the tables above leave out.
for (const m of MONSTER_LIST) {
  if (m.corpse && !CORPSE_FX[m.n]) CORPSE_FX[m.n] = m.corpse;
  if (m.drops && !DEATH_DROPS[m.n]) DEATH_DROPS[m.n] = m.drops;
  if (m.fx?.nocorpse && !m.alt && !CORPSE_FX[m.n]) CORPSE_FX[m.n] = { none: true };
}

// The six attributes, as NetHack names them.
export const ATTRS = [
  ["str", "St", "Strength", "Hits harder and more often; kicks doors and forces locks."],
  ["dex", "Dx", "Dexterity", "Hits and throws more accurately."],
  ["con", "Co", "Constitution", "More hit points each level."],
  ["int", "In", "Intelligence", "Wands hit harder; you forget less."],
  ["wis", "Wi", "Wisdom", "Confusion, blindness and sleep wear off sooner."],
  ["cha", "Ch", "Charisma", "Shopkeepers give you better prices."],
];
