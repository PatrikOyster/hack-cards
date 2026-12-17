// NetHack's makewish() and readobjnam(): a wish in your own words.
import { ITEM, ITEMS, STACKS, ARTIFACTS, rn, rnd, weighted } from "./data.js";

// spellings NetHack also understands
const ALIAS = {
  pickaxe: "pick-axe", "pick axe": "pick-axe", lantern: "brass lantern", "amulet of poison resistance": "amulet versus poison", "potion of sleep": "potion of sleeping",
  "royal jelly": "lump of royal jelly", lembas: "lembas wafer", cookie: "fortune cookie", pie: "cream pie", marker: "magic marker", lamp: "oil lamp", eucalyptus: "eucalyptus leaf",
  wolfsbane: "sprig of wolfsbane", garlic: "clove of garlic", "smooth shield": "shield of reflection", sabre: "saber", "silver sabre": "silver saber", whistle: "tin whistle",
  key: "skeleton key", horn: "unicorn horn", candle: "wax candle", box: "large box", glass: "worthless piece of white glass",
};
const CLASSES = { ring: "ring", amulet: "amulet", wand: "wand", potion: "potion", scroll: "scroll", spellbook: "spellbook", book: "spellbook", weapon: "weapon", armor: "armor", armour: "armor", tool: "tool", food: "food", gem: "gem", stone: "gem" };
const IGNORED = /^(rustproof|erodeproof|fixed|fireproof|corrodeproof|rotproof|greased|lit|unlit|burning|poisoned|historic|diluted|empty|partly eaten|rusty|burnt|corroded|rotted|very|thoroughly|unlabeled|blank) /;
const ORDER = ["weapon", "armor", "ring", "amulet", "tool", "food", "potion", "scroll", "spellbook", "wand"];
const norm = (s) => s.toLowerCase().replace(/[\s-]+/g, "");
const singular = (s) => s
  .replace(/^(potion|scroll|ring|wand|amulet|spellbook|pair|set|piece|lump|sprig|clove)s of /, "$1 of ")
  .replace(/^(pair|set) of /, "")
  .replace(/(ch|sh|x|ss)es$/, "$1").replace(/ies$/, "y").replace(/([^s])s$/, "$1");

export function installWish(Game) {
  Object.assign(Game.prototype, {
    // What the words name: { def } or { cat } or { gold } or { nothing } or null.
    wishLookup(name) {
      const tryName = (raw) => {
        const n = norm(ALIAS[raw] || raw).replace(/^grey/, "gray");
        if (!n) return null;
        if (/^(gold|goldpiece|zorkmid|coin)s?$/.test(n)) return { gold: true };
        const art = ARTIFACTS.find((a) => norm(a.name) === n);
        if (art) return { def: ITEM[art.name] };
        let hit = ITEMS.filter((i) => norm(i.id) === n || norm(i.name) === n);
        // "magic mapping" could be a scroll or a spellbook: the first in NetHack's order of things wins
        if (!hit.length) hit = ITEMS.filter((i) => !i.artifact && norm(i.id.replace(/^(potion|scroll|ring|wand|amulet|spellbook) of /, "")) === n).sort((a, b) => ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat));
        if (hit.length) return { def: hit[0] };
        if (CLASSES[raw]) return { cat: CLASSES[raw] };
        return null;
      };
      const first = tryName(name);
      if (first) return first;
      const one = tryName(singular(name));
      if (one) return { ...one, plural: singular(name) !== name };
      // a part of one name only: "mapping", "mithril"
      const n = norm(singular(name));
      if (n.length >= 4) { const hit = ITEMS.filter((i) => norm(i.id).includes(n)); if (hit.length === 1) return { def: hit[0] }; }
      return null;
    },

    // Read a wish. Returns { def|cat|gold|nothing, count, buc, ench } or null when no such thing exists.
    parseWish(text) {
      let s = String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
      if (!s) return { random: true };
      if (/^(nothing|none|nil)$/.test(s)) return { nothing: true };
      const w = { count: 0, buc: null, ench: null };
      s = s.replace(/ named .*$/, "").replace(/ \((\d+):(-?\d+)\)$/, "").replace(/ \(lit\)$/, "");
      for (let guard = 0; guard < 12; guard++) {
        let m;
        if ((m = s.match(/^(\d+) /))) { w.count = parseInt(m[1], 10); s = s.slice(m[0].length); }
        else if ((m = s.match(/^(an?|the|some) /))) s = s.slice(m[0].length);
        else if ((m = s.match(/^(blessed|holy) /))) { w.buc = "b"; s = s.slice(m[0].length); }
        else if ((m = s.match(/^(cursed|unholy) /))) { w.buc = "c"; s = s.slice(m[0].length); }
        else if ((m = s.match(/^uncursed /))) { w.buc = "u"; s = s.slice(m[0].length); }
        else if ((m = s.match(/^([+-])\s?(\d+) /))) { w.ench = parseInt(m[2], 10) * (m[1] === "-" ? -1 : 1); if (m[1] === "-") w.minus = true; s = s.slice(m[0].length); }
        else if ((m = s.match(IGNORED))) s = s.slice(m[0].length);
        else break;
      }
      // "blessed scrolls of charging": a plural with no number asks for two
      const found = this.wishLookup(s);
      if (!found) return null;
      if (!w.count && found.plural) w.count = 2;
      return { ...w, ...found };
    },

    // The wish is spoken. True when it is settled (granted, refused or declined); false when you may try again.
    wish(text) {
      const p = this.p;
      if (!this.pendingWish) return false;
      const w = this.parseWish(text);
      if (!w) {
        this.msg("Nothing fitting that description exists in the game.");
        p.wishTries = (p.wishTries || 0) + 1;
        if (p.wishTries < 5) return false;
        this.msg("That's enough tries!");
        return this.wishGive(this.randomItem(), true);
      }
      if (w.nothing) { this.pendingWish = false; p.wishTries = 0; this.msg("You ask for nothing, and nothing is what you get."); return true; }
      this.breakConduct("wishless");
      if (w.random) return this.wishGive(this.randomItem(), true);
      if (w.gold) {
        const amount = Math.min(5000, w.count > 0 ? w.count : rnd(1000));
        p.gold += amount;
        this.msg(`${amount} gold pieces appear at your feet. You gather them up.`, "gold");
        this.emit({ t: "gold", amount });
        return this.wishDone();
      }
      let def = w.def || weighted(ITEMS.filter((i) => (w.cat === "gem" ? i.gem : i.cat === w.cat && !i.gem) && i.prob > 0));
      const lucky = this.Luck >= 0;
      // the things no wish can reach, and what you get instead
      if (def.cat === "goal" || def.id === "silver bell") return this.wishFizzle();
      if (def.id === "candelabrum") def = ITEM["wax candle"];
      else if (def.id === "book of the dead") def = ITEM["spellbook of blank paper"];
      else if (def.id === "magic lamp") def = ITEM["oil lamp"];
      if (def.artifact) {
        // each artifact already in the world makes the next one less likely to come
        if (this.artifactsMade.has(def.name)) def = ITEM[def.art.base];
        else if (rn(this.artifactsMade.size + 1) > 1) { this.artifactsMade.add(def.name); return this.wishFizzle(); }
      }
      const o = {};
      if (w.buc === "c") o.buc = "c";
      else if (w.buc === "u") o.buc = lucky ? "u" : "c";
      else if (w.buc === "b") o.buc = lucky ? "b" : "c";
      else if (w.minus) o.buc = "c";
      const it = this.makeItem(def, o);
      if (w.ench != null && (def.cat === "weapon" || def.cat === "armor" || def.charged)) {
        let n = Math.abs(w.ench);
        if (n > rnd(5) && n > Math.abs(it.ench)) n = 0;
        it.ench = (w.ench < 0 || (n > 2 && !lucky)) ? -n : n;
      }
      const stacks = STACKS.has(def.cat) || def.thrown || def.stack || def.ammo;
      if (stacks) {
        if (w.count > 0 && (w.count < rnd(6) || (w.count <= 7 && def.id === "wax candle") || (w.count <= 20 && (def.ammo || def.thrown || def.id === "rock")))) it.qty = w.count;
        else it.qty = 1;
      }
      if (def.id === "wand of wishing") it.charges = 0;
      return this.wishGive(it);
    },
    wishFizzle() {
      this.msg("For a moment, you feel something in your hands, but it disappears!", "bad");
      return this.wishDone();
    },
    wishDone() {
      const p = this.p;
      this.pendingWish = false; p.wishTries = 0;
      p.prayTimeout = (p.prayTimeout || 0) + 50 + rn(100); // the gods take notice
      return true;
    },
    wishGive(it, random = false) {
      if (random) this.breakConduct("wishless");
      this.known.add(it.def.id); it.bucKnown = true; it.enchKnown = true;
      const got = this.addToInv(it);
      this.msg(`${this.itemName(got, true)} appears in your pack!`.replace(/^./, (c) => c.toUpperCase()), "good");
      this.emit({ t: "glow", color: 0xffe080 });
      return this.wishDone();
    },
    // One of the ready-made wishes (the bot's way, and the buttons under the text box).
    grantWish(id) {
      if (!this.pendingWish || !ITEM[id]) return false;
      return this.wish(`blessed ${ITEM[id].cat === "armor" ? "+2 " : ""}${id}`);
    },
  });
}
