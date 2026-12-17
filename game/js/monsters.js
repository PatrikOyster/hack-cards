// Monsters, after NetHack. Fields: n name, b body, c colour, s size, lv level, sp speed, ac armour class,
// at [dice, sides] main attack, fx flags, corpse corpse effects, drops what it carries.
export const MONSTER_LIST = [
  // ---- ants and other insects ----
  { n: "giant ant", b: "insect", c: 0x6a3a22, s: 0.55, lv: 2, sp: 18, ac: 3, at: [1, 4] },
  { n: "killer bee", b: "insect", c: 0xf0c020, s: 0.32, lv: 3, sp: 18, ac: -1, at: [1, 3], fx: { poison: true, group: 3, fly: true }, corpse: { poison: true, gift: ["poisonres", 0.3] } },
  { n: "soldier ant", b: "insect", c: 0x2a4aa0, s: 0.65, lv: 3, sp: 18, ac: 3, at: [2, 4], fx: { poison: true, group: 2 }, corpse: { poison: true, gift: ["poisonres", 0.15] } },
  { n: "fire ant", b: "insect", c: 0xd03020, s: 0.55, lv: 3, sp: 18, ac: 3, at: [2, 4], fx: { el: "fire", group: 2 }, corpse: { gift: ["fireres", 0.2] } },
  { n: "giant beetle", b: "insect", c: 0x1c1c22, s: 0.9, lv: 5, sp: 6, ac: 4, at: [3, 6], corpse: { poison: true, gift: ["poisonres", 0.35] } },
  { n: "queen bee", b: "insect", c: 0xe040e0, s: 0.45, lv: 7, sp: 24, ac: -4, at: [1, 8], fx: { poison: true, fly: true }, corpse: { poison: true, gift: ["poisonres", 0.6] } },

  // ---- blobs ----
  { n: "acid blob", b: "blob", c: 0x9be05a, s: 0.45, lv: 1, sp: 3, ac: 8, at: [0, 0], fx: { passive: "acid" }, corpse: { acid: true, fresh: true } },
  { n: "quivering blob", b: "blob", c: 0xf0f0f0, s: 0.6, lv: 5, sp: 1, ac: 8, at: [1, 8], corpse: { gift: ["poisonres", 0.5] } },
  { n: "gelatinous cube", b: "cube", c: 0x60e0e0, s: 0.9, lv: 6, sp: 6, ac: 8, at: [2, 4], fx: { passive: "paralyze", para: true }, corpse: { acid: true, gift: ["freeaction", 0.3] } },

  // ---- cockatrices ----
  { n: "chickatrice", b: "bird", c: 0xc8b040, s: 0.35, lv: 4, sp: 4, ac: 8, at: [1, 2], fx: { stone: true, passive: "stone", group: 2 }, corpse: { stone: true } },
  { n: "cockatrice", b: "bird", c: 0xe0d040, s: 0.5, lv: 5, sp: 6, ac: 6, at: [1, 3], fx: { stone: true, passive: "stone" }, corpse: { stone: true } },
  { n: "pyrolisk", b: "bird", c: 0xc03020, s: 0.5, lv: 6, sp: 6, ac: 6, at: [2, 6], fx: { el: "fire" }, corpse: { gift: ["fireres", 0.2] } },

  // ---- dogs and other canines ----
  { n: "jackal", b: "quad", c: 0xb08850, s: 0.55, lv: 0, sp: 12, ac: 7, at: [1, 2], fx: { group: 3 } },
  { n: "fox", b: "quad", c: 0xd06020, s: 0.5, lv: 1, sp: 14, ac: 7, at: [1, 3] },
  { n: "coyote", b: "quad", c: 0x9a7a5a, s: 0.55, lv: 1, sp: 12, ac: 7, at: [1, 3], fx: { group: 2 } },
  { n: "werejackal", b: "quad", c: 0x8a6a3a, s: 0.55, lv: 2, sp: 12, ac: 7, at: [1, 4], nogen: true, fx: { were: true, regen: true, nocorpse: true } },
  { n: "little dog", b: "quad", c: 0xf0f0f0, s: 0.5, lv: 2, sp: 18, ac: 6, at: [1, 6] },
  { n: "dingo", b: "quad", c: 0xd8b040, s: 0.65, lv: 4, sp: 16, ac: 7, at: [1, 5] },
  { n: "dog", b: "quad", c: 0xe8e8e8, s: 0.65, lv: 4, sp: 16, ac: 5, at: [1, 6] },
  { n: "large dog", b: "quad", c: 0xdcdcdc, s: 0.8, lv: 6, sp: 15, ac: 4, at: [2, 4] },
  { n: "wolf", b: "quad", c: 0x7a7a80, s: 0.75, lv: 5, sp: 12, ac: 4, at: [2, 4], fx: { group: 2 } },
  { n: "werewolf", b: "quad", c: 0x6a5a4a, s: 0.8, lv: 5, sp: 12, ac: 4, at: [2, 6], nogen: true, fx: { were: true, regen: true, nocorpse: true } },
  { n: "winter wolf cub", b: "quad", c: 0x40e0e0, s: 0.6, lv: 5, sp: 12, ac: 4, at: [1, 8], fx: { breath: "cold", group: 2 }, corpse: { gift: ["coldres", 0.33] } },
  { n: "warg", b: "quad", c: 0x4a3a2a, s: 0.95, lv: 7, sp: 12, ac: 4, at: [2, 6], fx: { group: 2 } },
  { n: "winter wolf", b: "quad", c: 0x60f0f0, s: 0.9, lv: 6, sp: 12, ac: 4, at: [2, 6], fx: { breath: "cold" }, corpse: { gift: ["coldres", 0.47] } },
  { n: "hell hound pup", b: "quad", c: 0xc03020, s: 0.6, lv: 6, sp: 12, ac: 4, at: [2, 6], fx: { breath: "fire", group: 2 }, corpse: { gift: ["fireres", 0.47] } },
  { n: "hell hound", b: "quad", c: 0xe02010, s: 0.95, lv: 9, sp: 14, ac: 2, at: [3, 6], fx: { breath: "fire" }, corpse: { gift: ["fireres", 0.8] } },

  // ---- eyes and spheres ----
  { n: "gas spore", b: "eye", c: 0x9a9a9a, s: 0.5, lv: 1, sp: 3, ac: 10, at: [4, 6], fx: { explode: "boom", fly: true }, corpse: { none: true } },
  { n: "floating eye", b: "eye", c: 0x4a7adf, s: 0.5, lv: 2, sp: 1, ac: 9, at: [0, 0], fx: { passive: "paralyze", fly: true }, corpse: { gift: ["telepathy", 1] } },
  { n: "freezing sphere", b: "light", c: 0xf0f8ff, s: 0.45, lv: 6, sp: 13, ac: 4, at: [4, 6], fx: { explode: "cold", fly: true, nocorpse: true }, corpse: { none: true } },
  { n: "flaming sphere", b: "light", c: 0xff5020, s: 0.45, lv: 6, sp: 13, ac: 4, at: [4, 6], fx: { explode: "fire", fly: true, nocorpse: true }, corpse: { none: true } },
  { n: "shocking sphere", b: "light", c: 0x5070ff, s: 0.45, lv: 6, sp: 13, ac: 4, at: [4, 6], fx: { explode: "shock", fly: true, nocorpse: true }, corpse: { none: true } },

  // ---- felines ----
  { n: "kitten", b: "quad", c: 0xf0f0f0, s: 0.4, lv: 0, sp: 18, ac: 6, at: [1, 6], fx: { tail: true } },
  { n: "housecat", b: "quad", c: 0xe8e8e8, s: 0.5, lv: 4, sp: 16, ac: 5, at: [1, 6], fx: { tail: true } },
  { n: "jaguar", b: "quad", c: 0xb08040, s: 0.8, lv: 4, sp: 12, ac: 6, at: [1, 8], fx: { tail: true } },
  { n: "lynx", b: "quad", c: 0x40c0d0, s: 0.7, lv: 5, sp: 15, ac: 6, at: [1, 10], fx: { tail: true } },
  { n: "panther", b: "quad", c: 0x26262e, s: 0.85, lv: 5, sp: 15, ac: 6, at: [1, 10], fx: { tail: true } },
  { n: "large cat", b: "quad", c: 0xd8d8d8, s: 0.65, lv: 6, sp: 15, ac: 4, at: [2, 4], fx: { tail: true } },
  { n: "tiger", b: "quad", c: 0xe8a020, s: 0.95, lv: 6, sp: 12, ac: 6, at: [1, 10], fx: { tail: true } },

  // ---- gremlins and gargoyles ----
  { n: "gremlin", b: "humanoid", c: 0x40a040, s: 0.45, lv: 5, sp: 12, ac: 2, at: [1, 6], fx: { ears: true }, corpse: { poison: true } },
  { n: "gargoyle", b: "humanoid", c: 0x7a6a5a, s: 0.9, lv: 6, sp: 10, ac: -4, at: [2, 6], fx: { horns: true, golem: true }, corpse: { none: true } },
  { n: "winged gargoyle", b: "humanoid", c: 0xa050c0, s: 0.95, lv: 7, sp: 15, ac: -2, at: [3, 6], fx: { horns: true, wings: true, fly: true, golem: true }, corpse: { none: true } },

  // ---- dwarves, hobbits and mind flayers ----
  { n: "hobbit", b: "humanoid", c: 0x40a040, s: 0.45, lv: 1, sp: 9, ac: 10, at: [1, 6], fx: { weapon: true }, drops: { items: [["elven mithril-coat", 0.05], ["dagger", 0.3], ["elven dagger", 0.1], ["apple", 0.2]], gold: [1, 10], goldP: 0.3 } },
  { n: "dwarf", b: "humanoid", c: 0xb04030, s: 0.6, lv: 2, sp: 6, ac: 10, at: [1, 8], fx: { weapon: true, beard: 0xc06020, helm: true }, drops: { items: [["pick-axe", 0.6], ["iron helm", 0.5], ["axe", 0.3], ["wand of digging", 0.12], ["low boots", 0.2]], gold: [2, 20], goldP: 0.5 } },
  { n: "bugbear", b: "humanoid", c: 0x8a5a2a, s: 0.85, lv: 3, sp: 9, ac: 5, at: [2, 4], fx: { weapon: true, ears: true }, drops: { items: [["morning star", 0.3], ["leather armor", 0.2]], gold: [1, 20], goldP: 0.4 } },
  { n: "dwarf lord", b: "humanoid", c: 0x2a5ab0, s: 0.62, lv: 4, sp: 6, ac: 10, at: [2, 4], fx: { weapon: true, beard: 0x804020, helm: true }, drops: { items: [["iron helm", 0.6], ["battle-axe", 0.3], ["wand of digging", 0.2], ["iron shoes", 0.2]], gold: [3, 25] } },
  { n: "dwarf king", b: "humanoid", c: 0xa030a0, s: 0.64, lv: 6, sp: 6, ac: 10, at: [2, 6], fx: { weapon: true, beard: 0x804020, crown: true }, drops: { items: [["dwarvish iron helm", 0.6], ["dwarvish mithril-coat", 0.2], ["battle-axe", 0.4], ["iron shoes", 0.3]], gold: [5, 25] } },
  { n: "mind flayer", b: "humanoid", c: 0xa030a0, s: 0.85, lv: 7, sp: 12, ac: 5, at: [2, 4], fx: { caster: true, robe: 0x5a1a6a, fly: true, weapon: true }, corpse: { gift: ["telepathy", 0.5] }, drops: { items: [["*scroll", 0.2], ["*potion", 0.2]], gold: [2, 30], goldP: 0.5 } },
  { n: "master mind flayer", b: "humanoid", c: 0xd040d0, s: 0.9, lv: 9, sp: 12, ac: 0, at: [2, 8], fx: { caster: true, robe: 0x7a2a8a, fly: true, weapon: true }, corpse: { gift: ["telepathy", 1] }, drops: { items: [["*scroll", 0.3], ["*wand", 0.15]], gold: [4, 30] } },

  // ---- imps and minor demons ----
  { cls: "demon", n: "manes", b: "humanoid", c: 0xc03020, s: 0.4, lv: 1, sp: 3, ac: 7, at: [1, 3], fx: { group: 4, horns: true }, corpse: { none: true } },
  { cls: "demon", n: "homunculus", b: "humanoid", c: 0x3f9a4a, s: 0.45, lv: 2, sp: 12, ac: 6, at: [1, 3], fx: { sleep: true, wings: true }, corpse: { poison: true, gift: ["sleepres", 0.3] }, drops: { items: [["*potion", 0.15]] } },
  { cls: "demon", n: "imp", b: "humanoid", c: 0xc03020, s: 0.45, lv: 3, sp: 12, ac: 2, at: [1, 4], fx: { horns: true, tail: true, regen: true }, drops: { items: [["*scroll", 0.15]] } },
  { cls: "demon", n: "lemure", b: "blob", c: 0x8a5a2a, s: 0.55, lv: 3, sp: 3, ac: 7, at: [1, 3], fx: { regen: true, group: 3 }, corpse: { none: true } },
  { cls: "demon", n: "quasit", b: "humanoid", c: 0x3050d0, s: 0.4, lv: 3, sp: 15, ac: 2, at: [1, 4], fx: { horns: true, tail: true, regen: true, poison: true }, corpse: { poison: true } },
  { cls: "demon", n: "tengu", b: "humanoid", c: 0x40c0d0, s: 0.6, lv: 6, sp: 13, ac: 5, at: [1, 7], fx: { teleport: true, wings: true }, corpse: { gift: ["teleportitis", 0.1], gift2: ["tcontrol", 0.17] } },

  // ---- jellies ----
  { n: "blue jelly", b: "blob", c: 0x3050e0, s: 0.6, lv: 4, sp: 0, ac: 8, at: [0, 0], fx: { passive: "cold" }, corpse: { poison: true, gift: ["coldres", 0.5] } },
  { n: "spotted jelly", b: "blob", c: 0x30a040, s: 0.6, lv: 5, sp: 0, ac: 8, at: [0, 0], fx: { passive: "acid" }, corpse: { acid: true, fresh: true } },
  { n: "ochre jelly", b: "blob", c: 0xb08030, s: 0.65, lv: 6, sp: 3, ac: 8, at: [3, 6], fx: { engulf: "acid", el: "acid", passive: "acid" }, corpse: { acid: true, fresh: true } },

  // ---- kobolds ----
  { n: "kobold", b: "humanoid", c: 0x7a8a3a, s: 0.55, lv: 0, sp: 6, ac: 10, at: [1, 4], fx: { weapon: true, ears: true }, corpse: { poison: true }, drops: { items: [["dagger", 0.25]] } },
  { n: "large kobold", b: "humanoid", c: 0xa05030, s: 0.7, lv: 1, sp: 6, ac: 10, at: [2, 4], fx: { weapon: true, ears: true }, corpse: { poison: true }, drops: { items: [["dagger", 0.3], ["leather cap", 0.1]] } },
  { n: "kobold lord", b: "humanoid", c: 0xa030a0, s: 0.75, lv: 2, sp: 6, ac: 10, at: [2, 4], fx: { weapon: true, ears: true, crown: true }, corpse: { poison: true }, drops: { items: [["short sword", 0.25], ["orcish helm", 0.15]], gold: [1, 15], goldP: 0.4 } },
  { n: "kobold shaman", b: "humanoid", c: 0x4060ff, s: 0.6, lv: 2, sp: 6, ac: 6, at: [1, 4], fx: { caster: true, ears: true, robe: 0x2a3a8a }, corpse: { poison: true }, drops: { items: [["*scroll", 0.15]] } },

  // ---- leprechauns ----
  { n: "leprechaun", b: "humanoid", c: 0x30a040, s: 0.45, lv: 5, sp: 15, ac: 8, at: [1, 2], fx: { hat: 0x208030, steal: true, teleport: true }, corpse: { gift: ["teleportitis", 0.5] }, drops: { items: [], gold: [6, 40] } },

  // ---- mimics ----
  { n: "small mimic", b: "mimic", c: 0x8a5a2a, s: 0.6, lv: 6, sp: 3, ac: 7, at: [3, 4], fx: { sticky: true } },
  { n: "large mimic", b: "mimic", c: 0xc03020, s: 0.8, lv: 7, sp: 3, ac: 7, at: [3, 4], fx: { sticky: true } },
  { n: "giant mimic", b: "mimic", c: 0xa030a0, s: 1.0, lv: 7, sp: 3, ac: 7, at: [3, 6], fx: { sticky: true } },

  // ---- nymphs ----
  { n: "water nymph", b: "humanoid", c: 0x3060e0, s: 0.6, lv: 3, sp: 12, ac: 9, at: [1, 2], fx: { stealItem: true, teleport: true }, corpse: { gift: ["teleportitis", 0.3] }, drops: { items: [["*potion", 0.2]] } },
  { n: "wood nymph", b: "humanoid", c: 0x30a040, s: 0.6, lv: 3, sp: 12, ac: 9, at: [1, 2], fx: { stealItem: true, teleport: true }, corpse: { gift: ["teleportitis", 0.3] }, drops: { items: [["*potion", 0.2]] } },
  { n: "mountain nymph", b: "humanoid", c: 0x8a5a2a, s: 0.6, lv: 3, sp: 12, ac: 9, at: [1, 2], fx: { stealItem: true, teleport: true }, corpse: { gift: ["teleportitis", 0.3] }, drops: { items: [["*potion", 0.2]] } },

  // ---- orcs ----
  { cls: "orc", n: "goblin", b: "humanoid", c: 0x5f8a46, s: 0.6, lv: 0, sp: 6, ac: 10, at: [1, 6], fx: { weapon: true, ears: true }, drops: { items: [["dagger", 0.25], ["leather cap", 0.15]] } },
  { cls: "orc", n: "hobgoblin", b: "humanoid", c: 0x8a6a3a, s: 0.8, lv: 1, sp: 9, ac: 10, at: [1, 6], fx: { weapon: true, ears: true }, drops: { items: [["axe", 0.2], ["leather armor", 0.15]], gold: [1, 20], goldP: 0.4 } },
  { cls: "orc", n: "orc", b: "humanoid", c: 0xc03020, s: 0.75, lv: 1, sp: 9, ac: 10, at: [1, 6], fx: { weapon: true, tusks: true, group: 3 }, drops: { items: [["orcish dagger", 0.3], ["orcish helm", 0.2]], gold: [1, 15], goldP: 0.4 } },
  { cls: "orc", n: "hill orc", b: "humanoid", c: 0xa8a040, s: 0.8, lv: 3, sp: 9, ac: 10, at: [1, 6], fx: { weapon: true, tusks: true, group: 3 }, drops: { items: [["axe", 0.3], ["leather cap", 0.25], ["ring mail", 0.12], ["food ration", 0.2]], gold: [2, 20], goldP: 0.5 } },
  { cls: "orc", n: "mordor orc", b: "humanoid", c: 0x3050d0, s: 0.8, lv: 3, sp: 5, ac: 10, at: [1, 6], fx: { weapon: true, tusks: true, group: 3 }, drops: { items: [["scimitar", 0.3], ["orcish shield", 0.25], ["orcish chain mail", 0.12], ["orcish helm", 0.3]], gold: [2, 15], goldP: 0.5 } },
  { cls: "orc", n: "uruk-hai", b: "humanoid", c: 0x30303a, s: 0.85, lv: 3, sp: 7, ac: 10, at: [1, 8], fx: { weapon: true, tusks: true, group: 3 }, drops: { items: [["orcish bow", 0.2], ["orcish arrow", 0.3], ["orcish shield", 0.3], ["orcish helm", 0.3]], gold: [2, 15], goldP: 0.5 } },
  { cls: "orc", n: "orc shaman", b: "humanoid", c: 0x4060ff, s: 0.75, lv: 3, sp: 9, ac: 5, at: [1, 4], fx: { caster: true, tusks: true, robe: 0x2a3a7a }, drops: { items: [["*scroll", 0.2]], gold: [1, 15], goldP: 0.4 } },
  { cls: "orc", n: "orc-captain", b: "humanoid", c: 0xa030a0, s: 0.9, lv: 5, sp: 5, ac: 10, at: [2, 4], fx: { weapon: true, tusks: true, helm: true }, drops: { items: [["scimitar", 0.4], ["orcish chain mail", 0.3], ["orcish helm", 0.4], ["food ration", 0.2]], gold: [3, 25] } },

  // ---- piercers ----
  { n: "piercer", b: "fungus", c: 0x9a9a9a, s: 0.5, lv: 3, sp: 1, ac: 3, at: [2, 6] },
  { n: "iron piercer", b: "fungus", c: 0x40c0d0, s: 0.6, lv: 5, sp: 1, ac: 0, at: [3, 6] },
  { n: "glass piercer", b: "fungus", c: 0xf0f0f0, s: 0.65, lv: 6, sp: 1, ac: 0, at: [4, 6] },

  // ---- quadrupeds ----
  { n: "rothe", b: "quad", c: 0x8a5a2a, s: 0.8, lv: 2, sp: 9, ac: 7, at: [1, 8], fx: { group: 3 } },
  { n: "mumak", b: "quad", c: 0x8a8a8a, s: 1.4, lv: 5, sp: 9, ac: 0, at: [4, 12], fx: { tusks: true } },
  { n: "leocrotta", b: "quad", c: 0xd8d8d8, s: 1.0, lv: 6, sp: 18, ac: 4, at: [2, 6] },
  { n: "wumpus", b: "quad", c: 0x40c0d0, s: 1.0, lv: 7, sp: 3, ac: 2, at: [3, 6] },
  { n: "titanothere", b: "quad", c: 0x9a9a9a, s: 1.35, lv: 9, sp: 12, ac: 6, at: [2, 8], fx: { horn: true } },
  { n: "baluchitherium", b: "quad", c: 0xa0a0a0, s: 1.45, lv: 10, sp: 12, ac: 5, at: [5, 4] },
  { n: "mastodon", b: "quad", c: 0x3a3a3a, s: 1.5, lv: 12, sp: 12, ac: 5, at: [4, 8], fx: { tusks: true } },

  // ---- rats and rodents ----
  { n: "sewer rat", b: "rodent", c: 0x7d6b5c, s: 0.42, lv: 0, sp: 12, ac: 7, at: [1, 3] },
  { n: "giant rat", b: "rodent", c: 0x5e4c3e, s: 0.55, lv: 1, sp: 10, ac: 7, at: [1, 3] },
  { n: "rabid rat", b: "rodent", c: 0x6a4a3a, s: 0.5, lv: 2, sp: 12, ac: 6, at: [2, 4], fx: { disease: true }, corpse: { poison: true } },
  { n: "wererat", b: "rodent", c: 0x8a6a4a, s: 0.55, lv: 2, sp: 12, ac: 6, at: [1, 4], nogen: true, fx: { were: true, regen: true, nocorpse: true } },
  { n: "rock mole", b: "rodent", c: 0x8a8a8a, s: 0.5, lv: 3, sp: 3, ac: 0, at: [1, 6] },
  { n: "woodchuck", b: "rodent", c: 0x9a6a3a, s: 0.5, lv: 3, sp: 3, ac: 5, at: [1, 6] },

  // ---- spiders and centipedes ----
  { n: "cave spider", b: "spider", c: 0x8a8a8a, s: 0.35, lv: 1, sp: 12, ac: 3, at: [1, 2], fx: { group: 3 }, corpse: { poison: true } },
  { n: "centipede", b: "spider", c: 0xd8c040, s: 0.4, lv: 2, sp: 4, ac: 3, at: [1, 3], fx: { poison: true }, corpse: { poison: true, gift: ["poisonres", 0.13] } },
  { n: "giant spider", b: "spider", c: 0x6a3a8a, s: 0.9, lv: 5, sp: 15, ac: 4, at: [2, 4], fx: { poison: true }, corpse: { poison: true, gift: ["poisonres", 0.4] } },
  { n: "scorpion", b: "spider", c: 0xc03020, s: 0.55, lv: 5, sp: 15, ac: 3, at: [1, 4], fx: { poison: true, tail: true }, corpse: { poison: true, gift: ["poisonres", 0.5] } },

  // ---- trappers ----
  { n: "lurker above", b: "blob", c: 0x3a3a2a, s: 1.0, lv: 8, sp: 3, ac: 3, at: [1, 8], fx: { engulf: "digest" } },
  { n: "trapper", b: "blob", c: 0x2a4a2a, s: 1.1, lv: 9, sp: 3, ac: 3, at: [1, 10], fx: { engulf: "digest" } },

  // ---- horses and unicorns ----
  { n: "pony", b: "quad", c: 0x8a5a2a, s: 0.75, lv: 2, sp: 16, ac: 6, at: [1, 6], fx: { mane: 0x4a2a10, tail: true } },
  { n: "white unicorn", drops: { items: [["unicorn horn", 1]] }, b: "quad", c: 0xf8f8f8, s: 0.95, lv: 4, sp: 24, ac: 2, at: [1, 12], fx: { horn: true, mane: 0xf0f0ff, tail: true }, corpse: { gift: ["poisonres", 0.27] } },
  { n: "gray unicorn", drops: { items: [["unicorn horn", 1]] }, b: "quad", c: 0x9a9a9a, s: 0.95, lv: 4, sp: 24, ac: 2, at: [1, 12], fx: { horn: true, mane: 0x6a6a6a, tail: true }, corpse: { gift: ["poisonres", 0.27] } },
  { n: "black unicorn", drops: { items: [["unicorn horn", 1]] }, b: "quad", c: 0x26262e, s: 0.95, lv: 4, sp: 24, ac: 2, at: [1, 12], fx: { horn: true, mane: 0x101014, tail: true }, corpse: { gift: ["poisonres", 0.27] } },
  { n: "horse", b: "quad", c: 0x7a4a22, s: 0.95, lv: 5, sp: 20, ac: 5, at: [1, 8], fx: { mane: 0x3a2010, tail: true } },
  { n: "warhorse", b: "quad", c: 0x5a3418, s: 1.1, lv: 6, sp: 24, ac: 4, at: [1, 10], fx: { mane: 0x201008, tail: true } },

  // ---- vortices ----
  { n: "fog cloud", b: "vortex", c: 0xb8b8b8, s: 0.7, lv: 3, sp: 1, ac: 0, at: [1, 6], fx: { engulf: "phys", fly: true, nocorpse: true }, corpse: { none: true } },
  { n: "dust vortex", b: "vortex", c: 0x8a6a40, s: 0.75, lv: 4, sp: 20, ac: 2, at: [1, 4], fx: { blind: true, engulf: "blind", gulp: [2, 8], fly: true, nocorpse: true }, corpse: { none: true } },
  { n: "ice vortex", b: "vortex", c: 0x40e0e0, s: 0.75, lv: 5, sp: 20, ac: 2, at: [1, 6], fx: { el: "cold", engulf: "cold", fly: true, nocorpse: true }, corpse: { none: true } },
  { n: "energy vortex", b: "vortex", c: 0x5070ff, s: 0.8, lv: 6, sp: 20, ac: 2, at: [1, 6], fx: { el: "shock", passive: "shock", engulf: "shock", fly: true, nocorpse: true }, corpse: { none: true } },
  { n: "steam vortex", b: "vortex", c: 0x4060d0, s: 0.8, lv: 6, sp: 22, ac: 2, at: [1, 8], fx: { el: "fire", engulf: "fire", fly: true, nocorpse: true }, corpse: { none: true } },
  { n: "fire vortex", b: "vortex", c: 0xf0c020, s: 0.85, lv: 7, sp: 22, ac: 2, at: [1, 10], fx: { el: "fire", passive: "fire", engulf: "fire", fly: true, nocorpse: true }, corpse: { none: true } },

  // ---- worms ----
  { n: "baby long worm", b: "worm", c: 0x9a6a3a, s: 0.6, lv: 6, sp: 3, ac: 5, at: [1, 6] },
  { n: "baby purple worm", b: "worm", c: 0xa030a0, s: 0.6, lv: 7, sp: 3, ac: 5, at: [1, 6] },
  { n: "long worm", b: "worm", c: 0x8a5a2a, s: 1.1, lv: 7, sp: 3, ac: 5, at: [2, 4] },
  { n: "purple worm", b: "worm", c: 0x7a3a9a, s: 1.3, lv: 11, sp: 9, ac: 6, at: [2, 8], fx: { engulf: "digest", gulp: [1, 10] } },

  // ---- grid bugs and xan ----
  { n: "grid bug", b: "insect", c: 0xa030a0, s: 0.3, lv: 0, sp: 12, ac: 9, at: [1, 1], fx: { el: "shock" } },
  { n: "xan", b: "insect", c: 0xc03020, s: 0.45, lv: 6, sp: 18, ac: -4, at: [1, 4], fx: { fly: true }, corpse: { poison: true } },

  // ---- lights ----
  { n: "yellow light", b: "light", c: 0xf0e040, s: 0.45, lv: 3, sp: 13, ac: 0, at: [0, 0], fx: { explode: "blind", blind: true, fly: true, nocorpse: true }, corpse: { none: true } },
  { n: "black light", b: "light", c: 0x5a2a9a, s: 0.45, lv: 5, sp: 15, ac: 0, at: [0, 0], fx: { explode: "blind", conf: true, fly: true, nocorpse: true }, corpse: { none: true } },

  // ---- zruty ----
  { n: "zruty", b: "humanoid", c: 0x8a5a2a, s: 1.3, lv: 7, sp: 8, ac: 3, at: [3, 6], fx: { tusks: true } },

  // ---- angelic beings ----
  { n: "couatl", b: "snake", c: 0x40c040, s: 0.9, lv: 7, sp: 10, ac: 5, at: [2, 4], fx: { poison: true, fly: true, wings: true, sticky: true }, corpse: { poison: true } },
  { n: "aleax", b: "humanoid", c: 0xf0e040, s: 0.9, lv: 8, sp: 8, ac: 0, at: [1, 6], fx: { weapon: true, wings: true }, drops: { items: [["long sword", 0.3], ["*potion", 0.2]] } },
  { n: "angel", b: "humanoid", c: 0xf8f8f8, s: 1.0, lv: 10, sp: 10, ac: -4, at: [1, 6], fx: { weapon: true, caster: true, wings: true, fly: true }, drops: { items: [["long sword", 0.4], ["large shield", 0.2], ["*amulet", 0.1]] } },
  { n: "ki-rin", b: "quad", c: 0xe0d040, s: 1.0, lv: 11, sp: 18, ac: -5, at: [2, 4], fx: { caster: true, horn: true, mane: 0xe08020, fly: true } },
  { n: "archon", b: "humanoid", c: 0xff60ff, s: 1.1, lv: 12, sp: 16, ac: -6, at: [2, 4], fx: { weapon: true, caster: true, wings: true, fly: true, crown: true }, drops: { items: [["two-handed sword", 0.3], ["*any", 0.4]] } },

  // ---- bats and birds ----
  { n: "bat", b: "bat", c: 0x8a5a2a, s: 0.35, lv: 0, sp: 22, ac: 8, at: [1, 4], fx: { erratic: true, fly: true } },
  { n: "giant bat", b: "bat", c: 0x6a4030, s: 0.5, lv: 2, sp: 22, ac: 8, at: [1, 6], fx: { erratic: true, fly: true } },
  { n: "raven", b: "bird", c: 0x26262e, s: 0.45, lv: 4, sp: 20, ac: 6, at: [1, 4], fx: { blind: true, fly: true } },
  { n: "vampire bat", b: "bat", c: 0x26262e, s: 0.5, lv: 5, sp: 20, ac: 6, at: [1, 6], fx: { erratic: true, fly: true, poison: true, drain: true }, corpse: { poison: true } },

  // ---- centaurs ----
  { n: "plains centaur", b: "humanoid", c: 0x40c0d0, s: 1.0, lv: 4, sp: 18, ac: 4, at: [1, 6], fx: { weapon: true, tail: true }, drops: { items: [["bow", 0.3], ["arrow", 0.4]], gold: [1, 20], goldP: 0.3 } },
  { n: "forest centaur", b: "humanoid", c: 0x40a040, s: 1.05, lv: 5, sp: 18, ac: 3, at: [1, 8], fx: { weapon: true, tail: true }, drops: { items: [["elven bow", 0.25], ["elven arrow", 0.4]], gold: [1, 20], goldP: 0.3 } },
  { n: "mountain centaur", b: "humanoid", c: 0x3060e0, s: 1.1, lv: 6, sp: 20, ac: 2, at: [1, 10], fx: { weapon: true, tail: true }, drops: { items: [["crossbow", 0.25], ["crossbow bolt", 0.4]], gold: [1, 25], goldP: 0.3 } },

  // ---- baby dragons ----
  { cls: "dragon", n: "baby gray dragon", b: "dragon", c: 0x9a9a9a, s: 0.85, lv: 9, sp: 9, ac: 2, at: [2, 6] },
  { cls: "dragon", n: "baby silver dragon", b: "dragon", c: 0xd8e0e8, s: 0.85, lv: 9, sp: 9, ac: 2, at: [2, 6] },
  { cls: "dragon", n: "baby red dragon", b: "dragon", c: 0xc02818, s: 0.85, lv: 9, sp: 9, ac: 2, at: [2, 6] },
  { cls: "dragon", n: "baby white dragon", b: "dragon", c: 0xe8f0f8, s: 0.85, lv: 9, sp: 9, ac: 2, at: [2, 6] },
  { cls: "dragon", n: "baby orange dragon", b: "dragon", c: 0xe08020, s: 0.85, lv: 9, sp: 9, ac: 2, at: [2, 6] },
  { cls: "dragon", n: "baby black dragon", b: "dragon", c: 0x26262e, s: 0.85, lv: 9, sp: 9, ac: 2, at: [2, 6] },
  { cls: "dragon", n: "baby blue dragon", b: "dragon", c: 0x2850c8, s: 0.85, lv: 9, sp: 9, ac: 2, at: [2, 6] },
  { cls: "dragon", n: "baby green dragon", b: "dragon", c: 0x30a040, s: 0.85, lv: 9, sp: 9, ac: 2, at: [2, 6] },
  { cls: "dragon", n: "baby yellow dragon", b: "dragon", c: 0xe0d040, s: 0.85, lv: 9, sp: 9, ac: 2, at: [2, 6] },

  // ---- djinni (only from lamps) ----
  { cls: "demon", n: "djinni", b: "humanoid", c: 0xe0c040, s: 0.85, lv: 7, sp: 12, ac: 4, at: [2, 8], nogen: true, fx: { fly: true, nocorpse: true } },
  // ---- dragons ----
  { cls: "dragon", n: "gray dragon", b: "dragon", c: 0x9a9a9a, s: 1.3, lv: 12, sp: 9, ac: -1, at: [3, 8], fx: { breath: "magic", fly: true }, drops: { items: [["*any", 1], ["*any", 0.5]], gold: [10, 40] } },
  { cls: "dragon", n: "silver dragon", b: "dragon", c: 0xd8e0e8, s: 1.3, lv: 13, sp: 9, ac: -1, at: [3, 8], fx: { breath: "cold", fly: true }, corpse: { gift: ["coldres", 1] }, drops: { items: [["*any", 1], ["*any", 0.5]], gold: [10, 40] } },
  { cls: "dragon", n: "white dragon", b: "dragon", c: 0xe8f0f8, s: 1.3, lv: 13, sp: 9, ac: -1, at: [3, 8], fx: { breath: "cold", fly: true }, corpse: { gift: ["coldres", 1] }, drops: { items: [["*any", 1], ["*any", 0.5]], gold: [10, 40] } },
  { cls: "dragon", n: "orange dragon", b: "dragon", c: 0xe08020, s: 1.3, lv: 12, sp: 9, ac: -1, at: [3, 8], fx: { breath: "sleep", fly: true }, corpse: { gift: ["sleepres", 1] }, drops: { items: [["*any", 1], ["*any", 0.5]], gold: [10, 40] } },
  { cls: "dragon", n: "green dragon", b: "dragon", c: 0x30a040, s: 1.3, lv: 12, sp: 9, ac: -1, at: [3, 8], fx: { breath: "poison", fly: true }, corpse: { poison: true, gift: ["poisonres", 1] }, drops: { items: [["*any", 1], ["*any", 0.5]], gold: [10, 40] } },
  { cls: "dragon", n: "yellow dragon", b: "dragon", c: 0xe0d040, s: 1.3, lv: 13, sp: 9, ac: -1, at: [3, 8], fx: { breath: "acid", fly: true }, corpse: { acid: true }, drops: { items: [["*any", 1], ["*any", 0.5]], gold: [10, 40] } },
  { cls: "dragon", n: "black dragon", b: "dragon", c: 0x26262e, s: 1.35, lv: 13, sp: 9, ac: -1, at: [3, 8], fx: { breath: "disint", fly: true }, corpse: { gift: ["disintres", 1] }, drops: { items: [["*any", 1], ["*any", 0.5]], gold: [10, 40] } },
  { cls: "dragon", n: "red dragon", b: "dragon", c: 0xc02818, s: 1.35, lv: 14, sp: 9, ac: -1, at: [3, 8], fx: { breath: "fire", fly: true }, corpse: { gift: ["fireres", 1] }, drops: { items: [["*any", 1], ["*any", 0.5]], gold: [10, 40] } },
  { cls: "dragon", n: "blue dragon", b: "dragon", c: 0x2850c8, s: 1.35, lv: 15, sp: 9, ac: -1, at: [3, 8], fx: { breath: "lightning", fly: true }, corpse: { gift: ["shockres", 1] }, drops: { items: [["*any", 1], ["*any", 0.5]], gold: [10, 40] } },

  // ---- elementals and stalkers ----
  { n: "stalker", b: "elemental", c: 0xf0f0f0, s: 1.0, lv: 7, sp: 12, ac: 3, at: [4, 4], fx: { invis: true, fly: true } },
  { n: "air elemental", b: "elemental", c: 0x40e0e0, s: 1.1, lv: 7, sp: 36, ac: 2, at: [1, 10], fx: { engulf: "phys", fly: true, nocorpse: true }, corpse: { none: true } },
  { n: "fire elemental", b: "elemental", c: 0xf0c020, s: 1.1, lv: 7, sp: 12, ac: 2, at: [3, 4], fx: { el: "fire", passive: "fire", fly: true, nocorpse: true }, corpse: { none: true } },
  { n: "earth elemental", b: "elemental", c: 0x8a5a2a, s: 1.2, lv: 7, sp: 6, ac: 2, at: [4, 6], fx: { nocorpse: true }, corpse: { none: true } },
  { n: "water elemental", b: "elemental", c: 0x3050e0, s: 1.2, lv: 7, sp: 6, ac: 2, at: [5, 6], fx: { nocorpse: true }, corpse: { none: true } },

  // ---- fungi and molds ----
  { n: "lichen", b: "fungus", c: 0x9ad08a, s: 0.5, lv: 0, sp: 1, ac: 9, at: [0, 0], fx: { sticky: true }, corpse: { fresh: true } },
  { n: "brown mold", b: "fungus", c: 0x8a5a2a, s: 0.5, lv: 1, sp: 0, ac: 9, at: [0, 0], fx: { passive: "cold" }, corpse: { gift: ["coldres", 0.1] } },
  { n: "yellow mold", b: "fungus", c: 0xe8d040, s: 0.5, lv: 1, sp: 0, ac: 9, at: [0, 0], fx: { passive: "sting" }, corpse: { poison: true } },
  { n: "green mold", b: "fungus", c: 0x40c040, s: 0.5, lv: 1, sp: 0, ac: 9, at: [0, 0], fx: { passive: "acid" }, corpse: { acid: true, fresh: true } },
  { n: "shrieker", b: "fungus", c: 0xa030a0, s: 0.5, lv: 2, sp: 1, ac: 7, at: [0, 0] },
  { n: "red mold", b: "fungus", c: 0xd03020, s: 0.5, lv: 3, sp: 0, ac: 9, at: [0, 0], fx: { passive: "fire" }, corpse: { gift: ["fireres", 0.1] } },
  { n: "violet fungus", b: "fungus", c: 0x8a40c0, s: 0.55, lv: 3, sp: 1, ac: 7, at: [1, 4], fx: { sticky: true } },

  // ---- gnomes ----
  { n: "gnome", b: "humanoid", c: 0x8a5a2a, s: 0.5, lv: 1, sp: 6, ac: 10, at: [1, 6], fx: { hat: 0xb03030, beard: 0xeeeeee }, drops: { items: [["dagger", 0.15], ["apple", 0.2]], gold: [1, 15], goldP: 0.4 } },
  { n: "gnome lord", b: "humanoid", c: 0x2a50a0, s: 0.58, lv: 3, sp: 8, ac: 10, at: [1, 8], fx: { hat: 0x2a50c0, beard: 0xeeeeee }, drops: { items: [["dagger", 0.25], ["wand of digging", 0.06]], gold: [2, 15], goldP: 0.5 } },
  { n: "gnomish wizard", b: "humanoid", c: 0x4060ff, s: 0.55, lv: 3, sp: 10, ac: 4, at: [1, 4], fx: { caster: true, hat: 0x4060ff, beard: 0xeeeeee }, drops: { items: [["*scroll", 0.15], ["*potion", 0.1]], gold: [1, 15], goldP: 0.4 } },
  { n: "gnome king", b: "humanoid", c: 0x9a2ab0, s: 0.66, lv: 5, sp: 10, ac: 10, at: [2, 6], fx: { crown: true, beard: 0xeeeeee }, drops: { items: [["war hammer", 0.4], ["*ring", 0.2]], gold: [4, 25] } },

  // ---- giants ----
  { cls: "giant", n: "giant", b: "humanoid", c: 0xc03020, s: 1.4, lv: 6, sp: 6, ac: 0, at: [2, 10], fx: { weapon: true }, drops: { items: [["club", 0.3]], gold: [4, 30], goldP: 0.5 } },
  { cls: "giant", n: "stone giant", b: "humanoid", c: 0x9a9a9a, s: 1.4, lv: 6, sp: 6, ac: 0, at: [2, 10], fx: { weapon: true }, drops: { items: [["club", 0.3], ["*ring", 0.05]], gold: [4, 30], goldP: 0.5 } },
  { cls: "giant", n: "fire giant", b: "humanoid", c: 0xe0d040, s: 1.45, lv: 7, sp: 12, ac: 4, at: [2, 10], fx: { weapon: true }, corpse: { gift: ["fireres", 0.3] }, drops: { items: [["two-handed sword", 0.2], ["*ring", 0.1]], gold: [5, 30], goldP: 0.6 } },
  { cls: "giant", n: "hill giant", b: "humanoid", c: 0x9a7a60, s: 1.45, lv: 8, sp: 10, ac: 6, at: [2, 8], fx: { weapon: true }, corpse: { gift: ["strength", 1] }, drops: { items: [["*ring", 0.1]], gold: [6, 30] } },
  { cls: "giant", n: "frost giant", b: "humanoid", c: 0xf0f0f0, s: 1.45, lv: 8, sp: 12, ac: 3, at: [2, 12], fx: { weapon: true }, corpse: { gift: ["coldres", 0.33] }, drops: { items: [["battle-axe", 0.25], ["*ring", 0.1]], gold: [5, 30], goldP: 0.6 } },
  { cls: "giant", n: "ettin", b: "humanoid", c: 0x3050d0, s: 1.45, lv: 8, sp: 12, ac: 3, at: [2, 8], fx: { weapon: true }, drops: { items: [["morning star", 0.3], ["club", 0.3]], gold: [3, 30], goldP: 0.5 } },
  { cls: "giant", n: "storm giant", b: "humanoid", c: 0x4060ff, s: 1.5, lv: 11, sp: 12, ac: 3, at: [2, 12], fx: { weapon: true }, corpse: { gift: ["shockres", 0.5] }, drops: { items: [["two-handed sword", 0.3], ["*ring", 0.15]], gold: [6, 30] } },
  { cls: "giant", n: "titan", b: "humanoid", c: 0xa030a0, s: 1.5, lv: 11, sp: 18, ac: -3, at: [2, 8], fx: { weapon: true, caster: true, fly: true }, drops: { items: [["*any", 0.6], ["*wand", 0.2]], gold: [8, 30] } },
  { cls: "giant", n: "minotaur", b: "humanoid", c: 0x6a4028, s: 1.4, lv: 12, sp: 15, ac: 6, at: [3, 10], fx: { horns: true, weapon: true }, drops: { items: [["battle-axe", 0.3]] } },

  // ---- jabberwock ----
  { n: "jabberwock", b: "dragon", c: 0xe08020, s: 1.3, lv: 10, sp: 12, ac: -2, at: [2, 10], fx: { fly: true } },

  // ---- keystone kops ----
  { n: "keystone kop", nogen: true, b: "humanoid", c: 0x3050d0, s: 0.8, lv: 1, sp: 6, ac: 10, at: [1, 4], fx: { weapon: true, hat: 0x20306a, group: 4 }, corpse: { none: true }, drops: { items: [["club", 0.3]] } },
  { n: "kop sergeant", nogen: true, b: "humanoid", c: 0x3060e0, s: 0.82, lv: 2, sp: 8, ac: 10, at: [1, 6], fx: { weapon: true, hat: 0x20306a, group: 3 }, corpse: { none: true }, drops: { items: [["club", 0.4]] } },
  { n: "kop lieutenant", nogen: true, b: "humanoid", c: 0x40c0d0, s: 0.84, lv: 3, sp: 10, ac: 10, at: [1, 8], fx: { weapon: true, hat: 0x20306a, group: 2 }, corpse: { none: true }, drops: { items: [["club", 0.4]] } },
  { n: "kop kaptain", nogen: true, b: "humanoid", c: 0xa030a0, s: 0.86, lv: 4, sp: 12, ac: 10, at: [2, 6], fx: { weapon: true, hat: 0x20306a }, corpse: { none: true }, drops: { items: [["club", 0.5]], gold: [2, 20] } },

  // ---- liches ----
  { cls: "undead", n: "lich", b: "humanoid", c: 0xc8c8b0, s: 0.85, lv: 11, sp: 6, ac: 0, at: [1, 10], fx: { robe: 0x3a2a5a, caster: true, skull: true, undead: true, el: "cold" }, corpse: { tainted: true }, drops: { items: [["*wand", 0.6], ["*scroll", 0.5], ["*amulet", 0.25]], gold: [5, 40] } },
  { cls: "undead", n: "demilich", b: "humanoid", c: 0xd04030, s: 0.85, lv: 12, sp: 9, ac: -2, at: [3, 4], fx: { robe: 0x5a1a1a, caster: true, skull: true, undead: true, el: "cold" }, corpse: { tainted: true }, drops: { items: [["*wand", 0.6], ["*scroll", 0.5], ["*amulet", 0.3]], gold: [6, 40] } },
  { cls: "undead", n: "master lich", b: "humanoid", c: 0xe040e0, s: 0.9, lv: 13, sp: 9, ac: -4, at: [3, 6], fx: { robe: 0x6a1a6a, caster: true, skull: true, undead: true, el: "cold", regen: true, crown: true }, corpse: { tainted: true }, drops: { items: [["*wand", 0.7], ["*scroll", 0.6], ["*amulet", 0.35]], gold: [8, 40] } },
  { cls: "undead", n: "arch-lich", b: "humanoid", c: 0x4060ff, s: 0.9, lv: 15, sp: 9, ac: -6, at: [5, 6], fx: { robe: 0x1a2a6a, caster: true, skull: true, undead: true, el: "cold", regen: true, crown: true }, corpse: { tainted: true }, drops: { items: [["*wand", 0.8], ["*scroll", 0.6], ["*amulet", 0.5]], gold: [10, 40] } },

  // ---- mummies ----
  { cls: "undead", n: "kobold mummy", b: "humanoid", c: 0xa08850, s: 0.55, lv: 3, sp: 8, ac: 6, at: [1, 4], fx: { wrapped: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "gnome mummy", b: "humanoid", c: 0xb06030, s: 0.5, lv: 4, sp: 10, ac: 6, at: [1, 6], fx: { wrapped: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "orc mummy", b: "humanoid", c: 0x9a9a9a, s: 0.75, lv: 5, sp: 10, ac: 5, at: [1, 6], fx: { wrapped: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "dwarf mummy", b: "humanoid", c: 0xb04030, s: 0.6, lv: 5, sp: 10, ac: 5, at: [1, 6], fx: { wrapped: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "mummy", b: "humanoid", c: 0xd8c8a0, s: 0.85, lv: 6, sp: 12, ac: 4, at: [2, 6], fx: { wrapped: true, undead: true }, corpse: { tainted: true }, drops: { items: [["leather cloak", 0.5]] } },
  { cls: "undead", n: "elf mummy", b: "humanoid", c: 0x40a040, s: 0.8, lv: 6, sp: 12, ac: 4, at: [2, 4], fx: { wrapped: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "human mummy", b: "humanoid", c: 0x9a9a9a, s: 0.85, lv: 6, sp: 12, ac: 4, at: [2, 4], fx: { wrapped: true, undead: true }, corpse: { tainted: true }, drops: { items: [["leather cloak", 0.4]] } },
  { cls: "undead", n: "ettin mummy", b: "humanoid", c: 0x3050d0, s: 1.3, lv: 6, sp: 12, ac: 4, at: [2, 6], fx: { wrapped: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "giant mummy", b: "humanoid", c: 0x8a6a3a, s: 1.4, lv: 7, sp: 14, ac: 3, at: [3, 4], fx: { wrapped: true, undead: true }, corpse: { tainted: true } },

  // ---- nagas ----
  { n: "red naga hatchling", b: "snake", c: 0xc03020, s: 0.55, lv: 3, sp: 10, ac: 6, at: [1, 4], corpse: { gift: ["fireres", 0.1] } },
  { n: "black naga hatchling", b: "snake", c: 0x26262e, s: 0.55, lv: 3, sp: 10, ac: 6, at: [1, 4], corpse: { acid: true } },
  { n: "golden naga hatchling", b: "snake", c: 0xe0c030, s: 0.55, lv: 3, sp: 10, ac: 6, at: [1, 4] },
  { n: "guardian naga hatchling", b: "snake", c: 0x30a040, s: 0.55, lv: 3, sp: 10, ac: 6, at: [1, 4] },
  { n: "red naga", b: "snake", c: 0xd03020, s: 1.0, lv: 6, sp: 12, ac: 4, at: [2, 4], fx: { breath: "fire" }, corpse: { gift: ["fireres", 0.2] } },
  { n: "black naga", b: "snake", c: 0x26262e, s: 1.0, lv: 7, sp: 10, ac: 2, at: [2, 6], fx: { el: "acid", spit: "acid" }, corpse: { acid: true } },
  { n: "golden naga", b: "snake", c: 0xf0d030, s: 1.05, lv: 8, sp: 14, ac: 2, at: [2, 6], fx: { caster: true } },
  { n: "guardian naga", b: "snake", c: 0x40c040, s: 1.1, lv: 9, sp: 16, ac: 0, at: [1, 6], fx: { para: true, poison: true, sticky: true, spit: "blind" }, corpse: { poison: true } },

  // ---- ogres ----
  { cls: "ogre", n: "ogre", b: "humanoid", c: 0x8a7a4a, s: 1.15, lv: 5, sp: 10, ac: 5, at: [2, 5], fx: { weapon: true, tusks: true }, drops: { items: [["morning star", 0.35], ["mace", 0.25]], gold: [4, 30] } },
  { cls: "ogre", n: "ogre lord", b: "humanoid", c: 0xc03020, s: 1.2, lv: 6, sp: 12, ac: 3, at: [2, 6], fx: { weapon: true, tusks: true, helm: true }, drops: { items: [["club", 0.4], ["morning star", 0.2]], gold: [5, 30] } },
  { cls: "ogre", n: "ogre king", b: "humanoid", c: 0xa030a0, s: 1.3, lv: 7, sp: 14, ac: 4, at: [3, 5], fx: { weapon: true, tusks: true, crown: true }, drops: { items: [["club", 0.4], ["*ring", 0.1]], gold: [8, 30] } },

  // ---- puddings and oozes ----
  { n: "gray ooze", b: "blob", c: 0x8a8a8a, s: 0.6, lv: 3, sp: 1, ac: 8, at: [2, 8], fx: { rust: true }, corpse: { acid: true, fresh: true } },
  { n: "brown pudding", b: "blob", c: 0x7a4a22, s: 0.65, lv: 5, sp: 3, ac: 8, at: [1, 4], fx: { rust: true, passive: "acid" }, corpse: { acid: true, fresh: true } },
  { n: "green slime", b: "blob", c: 0x60e040, s: 0.6, lv: 6, sp: 6, ac: 6, at: [1, 4], fx: { el: "acid", passive: "acid" }, corpse: { acid: true, poison: true } },
  { n: "black pudding", b: "blob", c: 0x1c1c22, s: 0.85, lv: 8, sp: 8, ac: 6, at: [3, 8], fx: { el: "acid", passive: "acid", regen: true }, corpse: { acid: true, fresh: true } },

  // ---- quantum mechanic ----
  { n: "quantum mechanic", b: "humanoid", c: 0x40c0d0, s: 0.8, lv: 6, sp: 12, ac: 3, at: [1, 4], fx: { teleport: true, robe: 0xe0e0e0 }, corpse: { poison: true, gift: ["teleportitis", 0.2] } },

  // ---- rust monsters ----
  { n: "rust monster", b: "quad", c: 0x8a5a2a, s: 0.85, lv: 5, sp: 18, ac: 2, at: [1, 2], fx: { rust: true, tail: true } },
  { n: "disenchanter", b: "quad", c: 0x3050d0, s: 0.9, lv: 9, sp: 12, ac: -10, at: [4, 4], fx: { rust: true, tail: true } },

  // ---- snakes ----
  { n: "garter snake", b: "snake", c: 0x4a9a3a, s: 0.5, lv: 1, sp: 8, ac: 8, at: [1, 2], corpse: {} },
  { n: "water moccasin", b: "snake", c: 0x8a3a2a, s: 0.6, lv: 4, sp: 15, ac: 3, at: [1, 6], fx: { poison: true }, corpse: { poison: true, gift: ["poisonres", 0.25] } },
  { n: "snake", b: "snake", c: 0x8a6a3a, s: 0.7, lv: 4, sp: 15, ac: 3, at: [1, 6], fx: { poison: true }, corpse: { poison: true, gift: ["poisonres", 0.3] } },
  { n: "python", b: "snake", c: 0xa030a0, s: 1.0, lv: 6, sp: 3, ac: 5, at: [2, 4], fx: { sticky: true } },
  { n: "pit viper", b: "snake", c: 0x3050d0, s: 0.65, lv: 6, sp: 15, ac: 2, at: [1, 4], fx: { poison: true }, corpse: { poison: true, gift: ["poisonres", 0.4] } },
  { n: "cobra", b: "snake", c: 0x2a4a9a, s: 0.8, lv: 6, sp: 18, ac: 2, at: [2, 4], fx: { poison: true, hood: true, spit: "blind" }, corpse: { poison: true, gift: ["poisonres", 0.4] } },

  // ---- trolls ----
  { cls: "troll", n: "troll", b: "humanoid", c: 0x4a7a3a, s: 1.2, lv: 7, sp: 12, ac: 4, at: [2, 8], fx: { regen: true, ears: true }, drops: { items: [["two-handed sword", 0.15], ["food ration", 0.3]], gold: [3, 30], goldP: 0.5 } },
  { cls: "troll", n: "ice troll", b: "humanoid", c: 0xf0f0f0, s: 1.2, lv: 7, sp: 10, ac: 2, at: [2, 6], fx: { regen: true, ears: true, el: "cold", weapon: true }, corpse: { gift: ["coldres", 0.6] }, drops: { items: [["spear", 0.2]], gold: [2, 30], goldP: 0.5 } },
  { cls: "troll", n: "rock troll", b: "humanoid", c: 0x40c0d0, s: 1.25, lv: 7, sp: 12, ac: 0, at: [3, 6], fx: { regen: true, ears: true, weapon: true }, drops: { items: [["club", 0.3]], gold: [2, 30], goldP: 0.5 } },
  { cls: "troll", n: "water troll", b: "humanoid", c: 0x3050d0, s: 1.25, lv: 8, sp: 14, ac: 4, at: [2, 8], fx: { regen: true, ears: true, weapon: true }, drops: { items: [["trident", 0.2]], gold: [2, 30], goldP: 0.5 } },
  { cls: "troll", n: "olog-hai", b: "humanoid", c: 0xa030a0, s: 1.3, lv: 9, sp: 12, ac: -4, at: [3, 6], fx: { regen: true, ears: true, weapon: true }, drops: { items: [["two-handed sword", 0.25], ["*any", 0.2]], gold: [4, 30] } },

  // ---- umber hulk ----
  { n: "umber hulk", b: "humanoid", c: 0x7a4a22, s: 1.25, lv: 7, sp: 6, ac: 2, at: [3, 4], fx: { conf: true, tusks: true } },

  // ---- vampires ----
  { cls: "undead", n: "vampire", b: "humanoid", c: 0xd8d0d8, s: 0.85, lv: 10, sp: 12, ac: 1, at: [1, 8], fx: { cape: 0x600010, drain: true, regen: true, undead: true }, corpse: { tainted: true }, drops: { items: [["cloak of displacement", 0.25], ["*potion", 0.3]], gold: [3, 40] } },
  { cls: "undead", n: "vampire lord", b: "humanoid", c: 0xe0d8e8, s: 0.9, lv: 11, sp: 14, ac: 0, at: [1, 8], fx: { cape: 0x2a0060, drain: true, regen: true, undead: true, fly: true }, corpse: { tainted: true }, drops: { items: [["cloak of protection", 0.2], ["*potion", 0.3], ["*ring", 0.1]], gold: [4, 40] } },

  // ---- wraiths and wights ----
  { cls: "undead", n: "barrow wight", b: "humanoid", c: 0x9a9a9a, s: 0.85, lv: 3, sp: 12, ac: 5, at: [1, 4], fx: { weapon: true, drain: true, caster: true, undead: true, skull: true, robe: 0x4a4a4a }, corpse: { none: true }, drops: { items: [["long sword", 0.2], ["*amulet", 0.03]], gold: [1, 20], goldP: 0.3 } },
  { cls: "undead", n: "wraith", b: "ghost", c: 0x2a2a3a, s: 0.85, lv: 6, sp: 12, ac: 4, at: [1, 6], fx: { drain: true, fly: true, undead: true }, corpse: { gift: ["level", 1] } },
  { cls: "undead", n: "nazgul", b: "humanoid", c: 0xa030a0, s: 0.95, lv: 9, sp: 12, ac: 0, at: [1, 4], fx: { robe: 0x1a1a22, skull: true, drain: true, breath: "sleep", undead: true, weapon: true }, corpse: { none: true }, drops: { items: [["*ring", 0.3]] } },

  // ---- xorn ----
  { n: "xorn", b: "elemental", c: 0x8a5a2a, s: 0.95, lv: 7, sp: 9, ac: -2, at: [4, 6] },

  // ---- apes ----
  { n: "monkey", b: "humanoid", c: 0x9a9a9a, s: 0.45, lv: 2, sp: 12, ac: 6, at: [1, 2], fx: { stealItem: true, tail: true } },
  { n: "ape", b: "humanoid", c: 0x7a4a22, s: 0.85, lv: 4, sp: 12, ac: 6, at: [1, 3], fx: { group: 2 } },
  { n: "owlbear", b: "humanoid", c: 0x8a5a2a, s: 1.1, lv: 5, sp: 12, ac: 5, at: [2, 8], fx: { sticky: true, ears: true } },
  { n: "yeti", b: "humanoid", c: 0xf0f0f0, s: 1.1, lv: 5, sp: 15, ac: 6, at: [1, 6], corpse: { gift: ["coldres", 0.33] } },
  { n: "carnivorous ape", b: "humanoid", c: 0x26262e, s: 0.95, lv: 6, sp: 12, ac: 6, at: [1, 8], fx: { sticky: true } },
  { n: "sasquatch", b: "humanoid", c: 0x9a9a9a, s: 1.25, lv: 6, sp: 15, ac: 6, at: [1, 8] },

  // ---- zombies, ghouls and skeletons ----
  { cls: "undead", n: "kobold zombie", b: "humanoid", c: 0x7a8a5a, s: 0.55, lv: 0, sp: 6, ac: 10, at: [1, 4], fx: { zombie: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "gnome zombie", b: "humanoid", c: 0x8a6a4a, s: 0.5, lv: 1, sp: 6, ac: 10, at: [1, 6], fx: { zombie: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "orc zombie", b: "humanoid", c: 0x8a8a7a, s: 0.75, lv: 2, sp: 6, ac: 9, at: [1, 6], fx: { zombie: true, undead: true, group: 2 }, corpse: { tainted: true } },
  { cls: "undead", n: "dwarf zombie", b: "humanoid", c: 0xa05040, s: 0.6, lv: 2, sp: 6, ac: 9, at: [1, 7], fx: { zombie: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "zombie", b: "humanoid", c: 0x6e8a5a, s: 0.8, lv: 3, sp: 6, ac: 9, at: [1, 8], fx: { zombie: true, undead: true }, corpse: { tainted: true }, drops: { items: [["leather cloak", 0.1]] } },
  { cls: "undead", n: "elf zombie", b: "humanoid", c: 0x4a8a4a, s: 0.8, lv: 3, sp: 6, ac: 9, at: [1, 7], fx: { zombie: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "ghoul", b: "humanoid", c: 0x4a4a4a, s: 0.8, lv: 3, sp: 6, ac: 4, at: [1, 3], fx: { para: true, zombie: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "human zombie", b: "humanoid", c: 0xd8d8c8, s: 0.85, lv: 4, sp: 6, ac: 8, at: [1, 8], fx: { zombie: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "ettin zombie", b: "humanoid", c: 0x3a5ab0, s: 1.3, lv: 6, sp: 8, ac: 6, at: [1, 10], fx: { zombie: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "giant zombie", b: "humanoid", c: 0x40a0b0, s: 1.4, lv: 7, sp: 8, ac: 6, at: [2, 8], fx: { zombie: true, undead: true }, corpse: { tainted: true } },
  { cls: "undead", n: "skeleton", b: "humanoid", c: 0xe8e4d8, s: 0.85, lv: 9, sp: 8, ac: 4, at: [2, 6], fx: { weapon: true, skull: true, undead: true, nocorpse: true }, corpse: { none: true }, drops: { items: [["long sword", 0.2], ["*any", 0.1]] } },

  // ---- golems ----
  { n: "straw golem", b: "humanoid", c: 0xe0d040, s: 0.85, lv: 3, sp: 12, ac: 10, at: [1, 2], fx: { golem: true, nocorpse: true }, corpse: { none: true } },
  { n: "paper golem", b: "humanoid", c: 0xf0f0f0, s: 0.85, lv: 3, sp: 12, ac: 10, at: [1, 3], fx: { golem: true, nocorpse: true }, corpse: { none: true }, drops: { items: [["*scroll", 0.3]] } },
  { n: "rope golem", b: "humanoid", c: 0x8a5a2a, s: 0.9, lv: 4, sp: 9, ac: 8, at: [1, 4], fx: { golem: true, sticky: true, nocorpse: true }, corpse: { none: true } },
  { n: "gold golem", b: "humanoid", c: 0xf0c020, s: 0.95, lv: 5, sp: 9, ac: 6, at: [2, 3], fx: { golem: true, nocorpse: true }, corpse: { none: true }, drops: { items: [], gold: [20, 10] } },
  { n: "leather golem", b: "humanoid", c: 0x8a5a2a, s: 1.0, lv: 6, sp: 3, ac: 6, at: [1, 6], fx: { golem: true, nocorpse: true }, corpse: { none: true }, drops: { items: [["leather armor", 0.4]] } },
  { n: "wood golem", b: "humanoid", c: 0x8a6030, s: 1.05, lv: 6, sp: 3, ac: 4, at: [3, 4], fx: { golem: true, nocorpse: true }, corpse: { none: true }, drops: { items: [["quarterstaff", 0.4]] } },
  { n: "flesh golem", b: "humanoid", c: 0xc03020, s: 1.1, lv: 7, sp: 8, ac: 9, at: [2, 8], fx: { golem: true } },
  { n: "clay golem", b: "humanoid", c: 0x8a5a2a, s: 1.2, lv: 8, sp: 7, ac: 7, at: [3, 10], fx: { golem: true, nocorpse: true }, corpse: { none: true } },
  { n: "stone golem", b: "humanoid", c: 0x8a8a90, s: 1.25, lv: 9, sp: 6, ac: 5, at: [3, 8], fx: { golem: true, nocorpse: true }, corpse: { none: true }, drops: { items: [], gold: [3, 10], goldP: 0.3 } },
  { n: "glass golem", b: "humanoid", c: 0x40e0e0, s: 1.25, lv: 11, sp: 6, ac: 1, at: [2, 8], fx: { golem: true, nocorpse: true }, corpse: { none: true } },
  { n: "iron golem", b: "humanoid", c: 0x40a0c0, s: 1.35, lv: 11, sp: 6, ac: 3, at: [4, 10], fx: { golem: true, breath: "poison", nocorpse: true }, corpse: { none: true } },

  // ---- elves ----
  { n: "woodland-elf", b: "humanoid", c: 0x30a040, s: 0.8, lv: 4, sp: 12, ac: 10, at: [2, 4], fx: { weapon: true, ears: true, group: 3 }, corpse: { gift: ["sleepres", 0.4] }, drops: { items: [["elven dagger", 0.3], ["elven bow", 0.15], ["elven arrow", 0.2], ["elven leather helm", 0.2], ["elven cloak", 0.1], ["lembas wafer", 0.1]] } },
  { n: "green-elf", b: "humanoid", c: 0x40c040, s: 0.8, lv: 5, sp: 12, ac: 10, at: [2, 4], fx: { weapon: true, ears: true, group: 3 }, corpse: { gift: ["sleepres", 0.5] }, drops: { items: [["elven dagger", 0.3], ["elven bow", 0.2], ["elven arrow", 0.25], ["elven cloak", 0.15], ["lembas wafer", 0.1]] } },
  { n: "grey-elf", b: "humanoid", c: 0x9a9a9a, s: 0.8, lv: 6, sp: 12, ac: 10, at: [2, 4], fx: { weapon: true, ears: true, group: 3 }, corpse: { gift: ["sleepres", 0.6] }, drops: { items: [["elven dagger", 0.3], ["elven shield", 0.15], ["elven mithril-coat", 0.05], ["elven cloak", 0.15], ["lembas wafer", 0.1]] } },
  { n: "elf-lord", b: "humanoid", c: 0x4060ff, s: 0.85, lv: 7, sp: 12, ac: 10, at: [2, 4], fx: { weapon: true, ears: true, group: 2 }, corpse: { gift: ["sleepres", 0.7] }, drops: { items: [["long sword", 0.3], ["elven mithril-coat", 0.1], ["elven cloak", 0.2], ["lembas wafer", 0.15]], gold: [2, 20], goldP: 0.5 } },
  { n: "elvenking", b: "humanoid", c: 0xa030a0, s: 0.9, lv: 7, sp: 12, ac: 10, at: [2, 4], fx: { weapon: true, ears: true, crown: true }, corpse: { gift: ["sleepres", 0.8] }, drops: { items: [["long sword", 0.4], ["elven mithril-coat", 0.2], ["elven cloak", 0.3], ["*ring", 0.15]], gold: [5, 25] } },

  // ---- soldiers and the watch ----
  { n: "soldier", b: "humanoid", c: 0x9a9a9a, s: 0.85, lv: 6, sp: 10, ac: 10, at: [1, 8], fx: { weapon: true, helm: true, group: 3 }, drops: { items: [["short sword", 0.3], ["spear", 0.2], ["ring mail", 0.2], ["iron helm", 0.3], ["C-ration", 0.2], ["K-ration", 0.1]], gold: [1, 20], goldP: 0.4 } },
  { n: "sergeant", b: "humanoid", c: 0xc03020, s: 0.85, lv: 7, sp: 10, ac: 10, at: [2, 6], fx: { weapon: true, helm: true, group: 2 }, drops: { items: [["flail", 0.3], ["scale mail", 0.2], ["iron helm", 0.3], ["cram ration", 0.2]], gold: [2, 20], goldP: 0.5 } },
  { n: "priest", b: "humanoid", c: 0xf0f0f0, s: 0.9, lv: 12, sp: 12, ac: 7, at: [4, 10], nogen: true, fx: { weapon: true, cape: 0xf0f0f0 } },
  { n: "Oracle", b: "humanoid", c: 0x3a6aff, s: 0.9, lv: 12, sp: 0, ac: 0, at: [0, 0], nogen: true, fx: { cape: 0x2040c0, nocorpse: true } },
  { n: "watchman", b: "humanoid", c: 0x40a040, s: 0.85, lv: 8, sp: 10, ac: 10, at: [1, 8], fx: { weapon: true, helm: true, group: 2 }, drops: { items: [["halberd", 0.2], ["ring mail", 0.2], ["iron helm", 0.3]], gold: [2, 20], goldP: 0.5 } },
  { n: "lieutenant", b: "humanoid", c: 0x40c040, s: 0.88, lv: 8, sp: 10, ac: 10, at: [3, 4], fx: { weapon: true, helm: true }, drops: { items: [["broadsword", 0.3], ["chain mail", 0.25], ["iron helm", 0.3], ["*potion", 0.15]], gold: [3, 20] } },
  { n: "captain", b: "humanoid", c: 0x4060ff, s: 0.9, lv: 9, sp: 10, ac: 10, at: [4, 4], fx: { weapon: true, helm: true, cape: 0x2a3a8a }, drops: { items: [["long sword", 0.3], ["splint mail", 0.25], ["large shield", 0.2], ["*any", 0.2]], gold: [5, 25] } },
  { n: "guard", b: "humanoid", c: 0x4060c0, s: 0.95, lv: 12, sp: 12, ac: 10, at: [4, 10], nogen: true, fx: { weapon: true, helm: true, cape: 0xc8a030 }, drops: { items: [["long sword", 0.5], ["plate mail", 0.15]] } },
  { n: "watch captain", b: "humanoid", c: 0x60e040, s: 0.9, lv: 9, sp: 10, ac: 10, at: [3, 4], fx: { weapon: true, helm: true, cape: 0x206020 }, drops: { items: [["long sword", 0.3], ["chain mail", 0.25], ["iron helm", 0.3]], gold: [4, 25] } },
  // The were-creatures as they walk among men (S_HUMAN, AT_WEAP 2d4). Their beast shapes stand
  // with the beasts above, are never met by chance and leave no corpse; the two share a name.
  { n: "wererat", key: "human wererat", b: "humanoid", c: 0x9a6a3a, s: 0.85, lv: 2, sp: 12, ac: 10, at: [2, 4], human: true, fx: { were: true, weapon: true, regen: true }, corpse: { poison: true } },
  { n: "werejackal", key: "human werejackal", b: "humanoid", c: 0xc04030, s: 0.85, lv: 2, sp: 12, ac: 10, at: [2, 4], human: true, fx: { were: true, weapon: true, regen: true }, corpse: { poison: true } },
  { n: "werewolf", key: "human werewolf", b: "humanoid", c: 0xe08030, s: 0.9, lv: 5, sp: 12, ac: 10, at: [2, 4], human: true, fx: { were: true, weapon: true, regen: true }, corpse: { poison: true } },
  { n: "doppelganger", b: "humanoid", c: 0xf0f0f0, s: 0.85, lv: 7, sp: 12, ac: 5, at: [1, 12], fx: { weapon: true, regen: true } },

  // ---- ghosts and shades ----
  { cls: "undead", n: "ghost", b: "ghost", c: 0xe8e8f0, s: 0.85, lv: 8, sp: 3, ac: -5, at: [1, 1], fx: { fly: true, undead: true, invis: true, nocorpse: true }, corpse: { none: true } },
  { cls: "undead", n: "shade", b: "ghost", c: 0x3a3a46, s: 0.85, lv: 9, sp: 10, ac: 10, at: [2, 6], fx: { fly: true, undead: true, para: true, nocorpse: true }, corpse: { none: true } },

  // ---- demons ----
  { cls: "demon", n: "horned devil", b: "humanoid", c: 0x8a5a2a, s: 0.95, lv: 6, sp: 9, ac: -5, at: [2, 3], fx: { horns: true, tail: true, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "succubus", b: "humanoid", c: 0xc8a0a0, s: 0.85, lv: 6, sp: 12, ac: 0, at: [1, 3], fx: { horns: true, tail: true, wings: true, drain: true, fly: true, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "incubus", b: "humanoid", c: 0xa08080, s: 0.9, lv: 6, sp: 12, ac: 0, at: [1, 3], fx: { horns: true, tail: true, wings: true, drain: true, fly: true, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "erinys", b: "humanoid", c: 0xc03020, s: 0.85, lv: 6, sp: 12, ac: 2, at: [2, 4], fx: { weapon: true, poison: true, wings: true, group: 3, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "marilith", b: "snake", c: 0xc03020, s: 1.1, lv: 6, sp: 12, ac: -6, at: [2, 4], fx: { nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "djinni", b: "humanoid", c: 0xe0d040, s: 1.0, lv: 6, sp: 12, ac: 4, at: [2, 8], fx: { weapon: true, fly: true, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "water demon", b: "humanoid", c: 0x3050d0, s: 0.95, lv: 7, sp: 12, ac: -4, at: [1, 3], fx: { weapon: true, horns: true, tail: true, summon: true, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "barbed devil", b: "humanoid", c: 0xc03020, s: 0.95, lv: 7, sp: 12, ac: 0, at: [2, 4], fx: { horns: true, tail: true, group: 2, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "vrock", b: "bird", c: 0xc03020, s: 1.1, lv: 7, sp: 12, ac: 0, at: [1, 8], fx: { fly: true, summon: true, group: 2, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "hezrou", b: "humanoid", c: 0xc03020, s: 1.1, lv: 7, sp: 6, ac: -2, at: [4, 4], fx: { horns: true, summon: true, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "bone devil", b: "humanoid", c: 0x9a9a9a, s: 1.0, lv: 7, sp: 15, ac: -1, at: [2, 4], fx: { weapon: true, poison: true, skull: true, tail: true, group: 2, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "ice devil", b: "humanoid", c: 0xf0f0f0, s: 1.05, lv: 8, sp: 6, ac: -4, at: [3, 4], fx: { el: "cold", horns: true, tail: true, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "nalfeshnee", b: "humanoid", c: 0xc03020, s: 1.2, lv: 8, sp: 9, ac: -1, at: [2, 4], fx: { caster: true, horns: true, tusks: true, summon: true, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "pit fiend", b: "humanoid", c: 0xd02020, s: 1.2, lv: 9, sp: 6, ac: -3, at: [4, 2], fx: { weapon: true, sticky: true, horns: true, wings: true, tail: true, summon: true, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "sandestin", b: "humanoid", c: 0x9a9a9a, s: 1.0, lv: 9, sp: 12, ac: 4, at: [2, 6], fx: { weapon: true, teleport: true, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "balrog", b: "humanoid", c: 0xc03020, s: 1.45, lv: 11, sp: 5, ac: -2, at: [8, 4], fx: { weapon: true, horns: true, wings: true, el: "fire", summon: true, nocorpse: true }, corpse: { none: true }, drops: { items: [["*any", 0.5]] } },

  // ---- sea monsters ----
  { n: "jellyfish", b: "blob", c: 0x4060ff, s: 0.5, lv: 3, sp: 3, ac: 6, at: [3, 3], fx: { poison: true }, corpse: { poison: true, gift: ["poisonres", 0.2] } },
  { n: "piranha", b: "lizard", c: 0xc03020, s: 0.4, lv: 5, sp: 12, ac: 4, at: [2, 6], fx: { group: 4 } },
  { n: "giant eel", b: "snake", c: 0x40c0d0, s: 1.0, lv: 5, sp: 9, ac: -1, at: [3, 6], fx: { sticky: true } },
  { n: "shark", b: "lizard", c: 0x9a9a9a, s: 1.1, lv: 6, sp: 12, ac: 2, at: [5, 6] },
  { n: "electric eel", b: "snake", c: 0x4060ff, s: 0.9, lv: 6, sp: 10, ac: -3, at: [4, 6], fx: { el: "shock", sticky: true }, corpse: { gift: ["shockres", 0.47] } },
  { n: "kraken", b: "blob", c: 0xc03020, s: 1.4, lv: 12, sp: 3, ac: 6, at: [5, 4], fx: { sticky: true } },

  // ---- lizards and crocodiles ----
  { n: "newt", b: "lizard", c: 0xd8c040, s: 0.4, lv: 0, sp: 6, ac: 8, at: [1, 3] },
  { n: "gecko", b: "lizard", c: 0x40c0a0, s: 0.4, lv: 1, sp: 6, ac: 8, at: [1, 3] },
  { n: "iguana", b: "lizard", c: 0x6a9a4a, s: 0.5, lv: 2, sp: 6, ac: 7, at: [1, 4] },
  { n: "baby crocodile", b: "lizard", c: 0x7a5a2a, s: 0.6, lv: 6, sp: 6, ac: 7, at: [1, 4] },
  { n: "lizard", b: "lizard", c: 0x40a040, s: 0.5, lv: 5, sp: 6, ac: 6, at: [1, 5], corpse: { fresh: true } },
  { n: "chameleon", b: "lizard", c: 0x8a5a2a, s: 0.55, lv: 6, sp: 5, ac: 6, at: [4, 2] },
  { n: "crocodile", b: "lizard", c: 0x4a6a2a, s: 1.1, lv: 6, sp: 9, ac: 5, at: [1, 12] },
  { n: "salamander", b: "lizard", c: 0xe08020, s: 0.9, lv: 7, sp: 12, ac: -1, at: [2, 8], fx: { el: "fire", passive: "fire", sticky: true }, corpse: { gift: ["fireres", 0.53] } },

  // ---- lords of the deep: one of each, put in their place by the level (realm.js) ----
  // Their names are written so that "the ..." reads well in a message.
  { n: "gorgon Medusa", b: "humanoid", c: 0x4a9a5a, s: 0.95, lv: 16, sp: 12, ac: 2, at: [2, 6], nogen: true, fx: { unique: true, gaze: "stone", poison: true, robe: 0x1f4a34, nocorpse: true }, corpse: { none: true } },
  { n: "Gold Baron", b: "humanoid", c: 0xe0b040, s: 1.1, lv: 14, sp: 15, ac: 0, at: [4, 10], nogen: true, fx: { unique: true, weapon: true, crown: true, cape: 0x8a6a10 }, drops: { gold: [400, 900] } },
  { cls: "undead", n: "Impaler", b: "humanoid", c: 0xe8e0f0, s: 1.05, lv: 15, sp: 18, ac: -3, at: [2, 10], nogen: true, fx: { unique: true, weapon: true, cape: 0x4a0010, drain: true, regen: true, undead: true, fly: true }, corpse: { none: true } },
  { cls: "demon", n: "demon prince Orcus", b: "humanoid", c: 0x7a2a2a, s: 1.5, lv: 17, sp: 9, ac: -6, at: [3, 6], nogen: true, fx: { unique: true, weapon: true, caster: true, horns: true, wings: true, tail: true, fly: true, poison: true, nocorpse: true }, corpse: { none: true } },
  // Juiblex, the Faceless Lord: he engulfs with disease (AT_ENGL AD_DISE 4d10) and spits acid 3d6
  { cls: "demon", n: "slime lord Juiblex", b: "blob", c: 0x50f040, s: 1.5, lv: 16, sp: 3, ac: -7, at: [4, 10], nogen: true, fx: { unique: true, engulf: "disease", gulp: [4, 10], spit: "acid", spitDmg: [3, 6], fly: true, swim: true, seeinv: true, poison: true, nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "fly lord Baalzebub", b: "humanoid", c: 0x5a7a2a, s: 1.4, lv: 19, sp: 9, ac: -5, at: [2, 6], nogen: true, fx: { unique: true, caster: true, horns: true, wings: true, fly: true, poison: true, gaze: "stun", nocorpse: true }, corpse: { none: true } },
  { cls: "demon", n: "archdevil Asmodeus", b: "humanoid", c: 0xb02030, s: 1.5, lv: 20, sp: 12, ac: -7, at: [4, 4], nogen: true, fx: { unique: true, weapon: true, caster: true, breath: "cold", el: "cold", horns: true, tail: true, nocorpse: true }, corpse: { none: true } },
  { n: "high priest", b: "humanoid", c: 0xf0f0f0, s: 1.0, lv: 16, sp: 15, ac: 7, at: [4, 10], nogen: true, fx: { unique: true, weapon: true, caster: true, cape: 0xf0e8d0 } },
  { n: "Rider of Death", b: "humanoid", c: 0x30303a, s: 1.3, lv: 20, sp: 12, ac: -5, at: [8, 8], nogen: true, fx: { unique: true, rider: true, drain: true, skull: true, robe: 0x101014, fly: true, regen: true, nocorpse: true }, corpse: { none: true } },
  { n: "Rider of Pestilence", b: "humanoid", c: 0x8a9a40, s: 1.3, lv: 20, sp: 12, ac: -5, at: [8, 8], nogen: true, fx: { unique: true, rider: true, disease: true, robe: 0x4a5a18, fly: true, regen: true, nocorpse: true }, corpse: { none: true } },
  { n: "Rider of Famine", b: "humanoid", c: 0xb0a890, s: 1.3, lv: 20, sp: 12, ac: -5, at: [8, 8], nogen: true, fx: { unique: true, rider: true, famine: true, wrapped: true, fly: true, regen: true, nocorpse: true }, corpse: { none: true } },
];

// ---- the quest: every role has a home, an elder who sends you out, and a foe at the end ----
// (Places and people of this game's own; the shape of the quest is NetHack's.)
export const QUESTS = {
  barbarian:    { home: "the Winter Camp",    leader: "Clan Mother",        guard: "clansman",      nemesis: "Bone Chieftain", goal: "the Chieftain's Barrow", foes: ["ogre", "ogre lord", "rock troll"] },
  valkyrie:     { home: "the Mead Hall",      leader: "Shield-Mother",      guard: "shield-maiden", nemesis: "Frost Jarl",     goal: "the Jarl's Glacier",     foes: ["frost giant", "winter wolf", "fire giant"] },
  samurai:      { home: "the Mountain Keep",  leader: "Old Daimyo",         guard: "retainer",      nemesis: "Usurper",        goal: "the Usurper's Hall",     foes: ["soldier", "sergeant", "wolf"] },
  rogue:        { home: "the Thieves' Den",   leader: "Guildmistress",      guard: "cutpurse",      nemesis: "Informer",       goal: "the Informer's Vault",   foes: ["leprechaun", "soldier", "water nymph"] },
  wizard:       { home: "the Tower School",   leader: "Archmage",           guard: "apprentice",    nemesis: "Renegade",       goal: "the Renegade's Cellar",  foes: ["xan", "gargoyle", "stone golem"] },
  priest:       { home: "the Cloister",       leader: "Abbess",             guard: "acolyte",       nemesis: "Heresiarch",     goal: "the Black Chapel",       foes: ["human zombie", "human mummy", "wraith"] },
  healer:       { home: "the Hospice",        leader: "Old Physician",      guard: "orderly",       nemesis: "Plague Doctor",  goal: "the Plague Pit",         foes: ["giant spider", "cobra", "green slime"] },
  ranger:       { home: "the Greenhold",      leader: "Warden of the Wood", guard: "forester",      nemesis: "Poacher King",   goal: "the Poacher's Lodge",    foes: ["forest centaur", "scorpion", "owlbear"] },
  archeologist: { home: "the Dig Camp",       leader: "Curator",            guard: "student",       nemesis: "Tomb Warden",    goal: "the Sealed Tomb",        foes: ["human mummy", "kobold mummy", "python"] },
};
for (const q of Object.values(QUESTS)) {
  MONSTER_LIST.push(
    { n: q.leader, b: "humanoid", c: 0xe8dcc0, s: 0.95, lv: 16, sp: 12, ac: 0, at: [4, 8], nogen: true, fx: { unique: true, weapon: true, cape: 0x6a4a8a, nocorpse: true }, corpse: { none: true } },
    { n: q.guard, b: "humanoid", c: 0xc8b090, s: 0.85, lv: 8, sp: 12, ac: 6, at: [2, 6], nogen: true, fx: { weapon: true } },
    { n: q.nemesis, b: "humanoid", c: 0x8a4a6a, s: 1.15, lv: 17, sp: 12, ac: -2, at: [3, 8], nogen: true, fx: { unique: true, weapon: true, caster: true, cape: 0x30102a, regen: true, nocorpse: true }, corpse: { none: true } },
  );
}

// How each kind gets about where there is water: things of the sea never leave it, swimmers
// cross it. (Flyers are marked fly in the list above.)
// NetHack's M1_SEE_INVIS: these see you when you are invisible. Everything else has to guess.
const SEE_INVIS = ["mind flayer", "master mind flayer", "black light", "Aleax", "Angel", "ki-rin", "Archon", "stalker", "sasquatch",
  "woodland-elf", "green-elf", "grey-elf", "elf-lord", "Elvenking", "shade", "marilith", "ice devil", "pit fiend", "balrog",
  "Juiblex", "Yeenoghu", "Orcus", "Geryon", "Dispater", "Baalzebub", "Asmodeus", "Demogorgon",
  "demon prince Orcus", "fly lord Baalzebub", "archdevil Asmodeus", "slime lord Juiblex", "high priest", "Gold Baron",
  "Rider of Death", "Rider of Pestilence", "Rider of Famine"];
for (const m of MONSTER_LIST) {
  const adultDragon = m.cls === "dragon" && !/^baby /.test(m.n);
  const questChief = Object.values(QUESTS).some((q) => q.leader === m.n || q.nemesis === m.n);
  if (SEE_INVIS.includes(m.n) || adultDragon || questChief) (m.fx ||= {}).seeinv = true;
}
// counter_were(): each shape of a were-creature knows the other
for (const h of MONSTER_LIST.filter((m) => m.key && /^human were/.test(m.key))) {
  const beast = MONSTER_LIST.find((m) => m.n === h.n && m !== h);
  h.alt = beast; beast.alt = h;
}
const SEA = ["jellyfish", "piranha", "giant eel", "shark", "electric eel", "kraken"];
const SWIM = ["crocodile", "baby crocodile", "water moccasin", "water troll", "water nymph", "water elemental", "gorgon Medusa", "salamander"];
for (const m of MONSTER_LIST) {
  if (SEA.includes(m.n)) (m.fx ||= {}).sea = true;
  if (SWIM.includes(m.n)) (m.fx ||= {}).swim = true;
}

// ---- alignment (NetHack's maligntyp: law above zero, chaos below) ----
// Your god counts what you kill: slaying the other side pleases, slaying the peaceful does not.
const AL = {
  jackal: -7, werejackal: -7, werewolf: -7, wererat: -7, wolf: -5, warg: -5, "winter wolf cub": -5, "winter wolf": -5, "hell hound pup": -5, "hell hound": -5,
  "white unicorn": 7, "gray unicorn": 0, "black unicorn": -7, "ki-rin": 15, couatl: 7, aleax: 7, angel: 12, archon: 15,
  gremlin: -9, gargoyle: -9, "winged gargoyle": -12, hobbit: 6, dwarf: 4, "dwarf lord": 5, "dwarf king": 6, bugbear: -6, "mind flayer": -8, "master mind flayer": -8,
  kobold: -2, "large kobold": -3, "kobold lord": -4, "kobold shaman": -4, "forest centaur": -1, "mountain centaur": -3,
  "keystone kop": 9, "kop sergeant": 10, "kop lieutenant": 11, "kop kaptain": 12, sasquatch: 2,
  "woodland-elf": -5, "green-elf": -6, "grey-elf": -7, "elf-lord": -9, elvenking: -10,
  soldier: -2, sergeant: -3, lieutenant: -4, captain: -5, watchman: -2, "watch captain": -4, "gorgon Medusa": -15,
  manes: -7, homunculus: -7, imp: -7, lemure: -7, quasit: -7, tengu: 7, djinni: 0, "horned devil": 11, succubus: -9, incubus: -9, erinys: 10, marilith: -12,
  "water demon": -7, "barbed devil": 8, vrock: -9, hezrou: -10, "bone devil": -9, "ice devil": -12, nalfeshnee: -11, "pit fiend": -13, sandestin: -5, balrog: -14,
  "demon prince Orcus": -20, "fly lord Baalzebub": 20, "archdevil Asmodeus": 20, "slime lord Juiblex": -15,
  goblin: -3, hobgoblin: -4, orc: -3, "hill orc": -4, "mordor orc": -5, "uruk-hai": -3, "orc shaman": -5, "orc-captain": -5,
  "red naga": -4, "black naga": 4, "golden naga": 5, "guardian naga": 7,
  "gray dragon": 4, "silver dragon": 4, "red dragon": -4, "white dragon": -5, "orange dragon": 5, "black dragon": -6, "blue dragon": -7, "green dragon": 6, "yellow dragon": 7,
  giant: 2, "stone giant": 2, "hill giant": -2, "fire giant": 2, "frost giant": -3, "storm giant": -3, titan: 9,
  lich: -9, demilich: -12, "master lich": -15, "arch-lich": -15, "kobold mummy": -2, "gnome mummy": -3, "orc mummy": -4, "dwarf mummy": -4, mummy: -5, "elf mummy": -5,
  "human mummy": -5, "ettin mummy": -6, "giant mummy": -7, vampire: -8, "vampire lord": -9, Impaler: -10, "barrow wight": -3, wraith: -6, nazgul: -17,
  "kobold zombie": -2, "gnome zombie": -2, "orc zombie": -2, "dwarf zombie": -2, zombie: -3, "elf zombie": -3, ghoul: -2, "human zombie": -3, "ettin zombie": -2, "giant zombie": -3, ghost: -5,
  ogre: -3, "ogre lord": -5, "ogre king": -7, troll: -3, "ice troll": -3, "rock troll": -3, "water troll": -3, "olog-hai": -7,
  mumak: -2, disenchanter: -3, kraken: -3, salamander: -9,
};
// NetHack's monsters without M2_HOSTILE: these may be friendly to their own side.
const SOMETIMES = /unicorn|ki-rin|couatl|^aleax$|^angel$|^archon$|^hobbit$|^dwarf( lord| king)?$|^gnom(e|e lord|e king|ish wizard)$|centaur|-elf$|^elf-lord$|^elvenking$| naga( hatchling)?$|giant$|^titan$|^tengu$|^djinni$|^sasquatch$|^(kitten|housecat|large cat|little dog|dog|large dog|pony|horse|warhorse|monkey|ape|quantum mechanic)$/i;
// Folk of the human kind: to kill one in peace is murder.
const HUMAN = /^(soldier|sergeant|lieutenant|captain|watchman|watch captain|priest|high priest|shopkeeper|Oracle|doppelganger)$/;
for (const m of MONSTER_LIST) {
  m.al = AL[m.n] ?? 0;
  m.hostile = !(SOMETIMES.test(m.n) || m.cls === "orc");
  if (HUMAN.test(m.n)) m.human = true;
  if (/unicorn/.test(m.n)) m.unicorn = true;
  if (/^(aleax|angel|archon|ki-rin|couatl)$/i.test(m.n)) m.minion = true;
}
// the people of each quest home are the hero's own kind
for (const q of Object.values(QUESTS)) for (const n of [q.leader, q.guard]) { const m = MONSTER_LIST.find((d) => d.n === n); if (m) m.human = true; }
