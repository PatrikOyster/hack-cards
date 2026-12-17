// A wand or spell of polymorph over the things on the floor, after NetHack's zap.c: bhito(),
// obj_resists(), obj_shudders(), do_osshock(), poly_obj() and create_polymon().
import { ITEMS, ITEM, MONSTERS, rn, rnd, weighted } from "./data.js";

// The class a thing is remade within (NetHack's oclass). Gems, glass and stones are one class
// there, boxes are tools, and statues and boulders are the two kinds of rock.
const classOf = (d) => (d.statue ? "rock" : d.gem || d.id === "rock" || d.id === "luckstone" ? "gem" : d.cat === "box" ? "tool" : d.cat);
const NEVER = new Set(["wand of polymorph", "spellbook of polymorph", "potion of polymorph"]);
const WEIGHT = { rock: 100, luckstone: 10 };
// What a thing is made of, near enough to say which golem a pile of it makes.
const material = (d) => {
  const c = classOf(d), n = d.id;
  if (c === "food") return "flesh";
  if (c === "potion" || d.glass || /mirror|lenses|crystal/.test(n)) return "glass";
  if (c === "scroll" || c === "spellbook") return "paper";
  if (c === "gem" || c === "ring" || c === "rock") return "mineral";
  if (/leather|boots|gloves|gauntlets|saddle|sack|bag|whip|sling/.test(n)) return "leather";
  if (/cloak|robe|shirt|blindfold|towel|cornuthaum|dunce|fedora/.test(n)) return "cloth";
  if (/bow$|arrow|club|staff|box|chest|flute|harp|horn$|spear|javelin|boomerang/.test(n)) return "wood";
  if (/gold|crown/.test(n)) return "gold";
  if (c === "weapon" || c === "armor" || c === "tool") return "metal";
  return "";
};
const GOLEM = { metal: ["iron golem", "metal "], mineral: ["stone golem", "lithic "], flesh: ["flesh golem", "organic "], wood: ["wood golem", "wood "], leather: ["leather golem", "leather "], cloth: ["rope golem", "cloth "], gold: ["gold golem", "gold "], glass: ["glass golem", "glassy "], paper: ["paper golem", "paper "], "": ["straw golem", ""] };
const an = (s) => (/^[aeiou]/i.test(s) ? "an " : "a ") + s;

export function installPolyObj(Game) {
  Object.assign(Game.prototype, {
    // obj_resists(obj, 5, 95): the things of the rite always, an artifact nearly always.
    objResists(it) {
      const d = it.def;
      if (d.cat === "goal" || d.relic || (d.corpse && /^Rider of/.test(d.corpse.n))) return true;
      return rn(100) < (d.artifact ? 95 : 5);
    },
    // obj_shudders(): the magic is too much for it.
    objShudders(it) {
      let odds = it.def.cat === "wand" || it.buc === "c" ? 3 : it.buc === "b" ? 12 : 8;
      if (it.qty > 4) odds = Math.floor(odds / 2);
      return !rn(odds);
    },
    // A fresh thing of the same class (mkobj()).
    polyPick(cls) {
      const pool = ITEMS.filter((d) => classOf(d) === cls && !d.artifact && !d.relic && !d.corpse && !d.statue && ((WEIGHT[d.id] ?? d.prob) > 0)).map((d) => ({ d, prob: WEIGHT[d.id] ?? d.prob }));
      return pool.length ? weighted(pool).d : null;
    },
    // poly_obj(): the same heap, of something else. Null if nothing of its class is left to be.
    polyItem(old) {
      const od = old.def, cls = classOf(od);
      let def = this.polyPick(cls);
      if (!def) return null;
      // never a way to more wishes or more polymorph
      for (let i = 0; i < 50 && (NEVER.has(def.id) || def.id === "wand of wishing"); i++) def = this.polyPick(cls);
      if (NEVER.has(def.id) || def.id === "wand of wishing") return null;
      // a crocodile's corpse makes a pair of shoes
      if (od.corpse?.n === "crocodile" && ITEM["low boots"]) { const boots = this.makeItem(ITEM["low boots"], { buc: old.buc === "b" ? "b" : "u", ench: 0 }); boots.qty = 1; return boots; }
      const it = this.makeItem(def, { buc: old.buc });
      it.buc = old.buc;
      it.qty = old.qty;
      // weapons, armour and wands keep what was in them
      if (def.cat === "weapon" || def.cat === "armor") { it.ench = old.ench ?? 0; if (old.poisoned && def.ammo) it.poisoned = true; }
      if (def.cat === "wand") { it.charges = old.charges ?? 0; if ((old.recharged || 0) < rn(7)) it.recharged = (old.recharged || 0) + 1; else it.recharged = old.recharged; }
      if (def.id === "magic lamp") { it.def = ITEM["oil lamp"]; it.fuel = 1500; }
      if (def.id === "magic marker") it.recharged = 1;
      if (def.cat === "spellbook" && def.spell) {
        // a book remade too often has nothing left on its pages
        it.studied = (old.studied || 0) + 1;
        if (it.studied > 3) { it.def = ITEM["spellbook of blank paper"]; it.studied = rn(it.studied); }
      }
      // stones do not often turn to jewels
      if (cls === "gem" && it.qty > rnd(4) && material(od) === "mineral" && !od.gem && it.def.gem) { it.def = ITEM["rock"]; it.qty = Math.max(1, Math.floor(it.qty / 2)); }
      if (!def.stack && !def.ammo && !od.stack && !od.ammo) it.qty = Math.max(1, old.qty);
      return it;
    },

    // bhitpile(): everything lying on one square, under a polymorphing beam. True if anything
    // was seen to happen.
    polyPile(x, y, zap) {
      const L = this.level, seen = !!this.sees(x, y) || (x === this.p.x && y === this.p.y);
      let did = false, golem = null;
      const angry = () => { const shk = this.shopkeeper(); if (shk && !zap.angered) { zap.angered = true; this.angerShopkeeper(shk); } };
      for (const fi of L.itemsAt(x, y)) {
        const old = fi.item, od = old.def;
        if (NEVER.has(od.id) || this.objResists(old)) continue;
        if (fi.price) angry();
        if (this.objShudders(old)) {
          // do_osshock(): one of a heap is lost, or part of it; now and then a golem is in it
          zap.shudder = true;
          const lost = old.qty > 1 ? rnd(old.qty - 1) : 1;
          for (let i = 0; i < lost && golem == null; i++) if (!rn(Math.max(1, (this.Luck || 0) + 45))) golem = material(od);
          if (lost >= old.qty) L.items = L.items.filter((f) => f !== fi); else old.qty -= lost;
          did = did || seen;
          continue;
        }
        let it;
        if (od.statue) {
          // rock to rock: one in ten a boulder, the rest a statue of something else
          L.items = L.items.filter((f) => f !== fi);
          this.polyRock(x, y);
          did = did || seen;
          continue;
        }
        it = this.polyItem(old);
        if (!it) continue;
        fi.item = it;
        if (fi.price) fi.price = this.priceOf(it);
        delete fi.seen;
        did = did || seen;
      }
      // a boulder is a thing too
      const b = L.boulders.findIndex((o) => o.x === x && o.y === y);
      if (b >= 0 && rn(100) >= 5) {
        if (rn(8)) { L.boulders.splice(b, 1); this.polyRock(x, y); did = did || seen; }
        else { L.boulders.splice(b, 1); zap.shudder = true; did = did || seen; }
      }
      if (golem != null) this.polyGolem(x, y, golem);
      return did;
    },
    // mkobj(ROCK_CLASS): a boulder one time in ten, else a statue.
    polyRock(x, y) {
      const L = this.level;
      if (!rn(10)) { if (!L.boulders.some((o) => o.x === x && o.y === y)) L.boulders.push({ x, y }); return; }
      let def = null;
      for (let i = 0; i < 100 && !def; i++) { const d = MONSTERS[rn(MONSTERS.length)]; if (!d.nogen && !d.fx?.unique) def = d; }
      if (def) this.makeStatue(def, x, y);
    },
    // create_polymon(): "Some metal objects meld, and an iron golem arises from the pile!"
    polyGolem(x, y, mat) {
      const L = this.level;
      let [name, word] = GOLEM[mat] || GOLEM[""];
      if (mat === "mineral" && rn(2)) name = "clay golem";
      const def = MONSTERS.find((d) => d.n === name);
      if (!def || this.genocided?.has(name) || L.monsterAt(x, y) || (this.p.x === x && this.p.y === y)) return;
      // polyuse(): the pile goes into it
      let left = def.lv * 3 + 4;
      L.items = L.items.filter((f) => {
        if (f.x !== x || f.y !== y || f.price || left <= 0 || material(f.item.def) !== mat || f.item.def.cat === "goal" || f.item.def.relic) return true;
        left -= f.item.qty || 1;
        return false;
      });
      const m = this.spawnMonster(def, x, y);
      m.aware = true;
      if (this.sees(x, y)) this.msg(`Some ${word}objects meld, and ${an(name)} arises from the pile!`, "bad");
    },
    // The beam's whole path (bhit() with bhito), or the floor you stand on (zap_updown()).
    polyPath(path) {
      const zap = { shudder: false, angered: false };
      let did = false;
      for (const [x, y] of path) if (this.polyPile(x, y, zap)) did = true;
      if (zap.shudder) this.msg("You feel shuddering vibrations.");
      if (did || zap.shudder) { this.emit({ t: "floor" }); this.emit({ t: "map" }); }
      return did || zap.shudder;
    },
  });
}
