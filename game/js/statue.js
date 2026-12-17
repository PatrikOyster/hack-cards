// Statues, after NetHack: heavy things of stone that may hold something, may be a monster that was
// turned to stone, and may be a trap that only waits for you to come close.
import { ITEM, ITEMS, MONSTERS, rn, pick, weighted } from "./data.js";
import { DIR8, FLOOR } from "./dungeon.js";

const an = (s) => (/^[aeiou]/i.test(s) ? "an" : "a");
// what stone to flesh can wake: things of flesh and blood
const FLESHLESS = /golem|vortex|elemental|light$|ghost|shade|wraith|skeleton|fog cloud|gas spore|lichen|mold$|fungus|shrieker|blob|jelly|pudding|ooze/;

export function installStatues(Game, { statueDef }) {
  Object.assign(Game.prototype, {
    statuesAt(x, y) { return this.level.itemsAt(x, y).filter((f) => f.item.def.statue); },
    statueTrapAt(x, y) { const t = this.trapAt(x, y); return t && t.kind === "statue trap" && this.statuesAt(x, y).length ? t : null; },
    // A statue of the monster, standing on the floor. o: { contents, label, historic }
    makeStatue(mdef, x, y, o = {}) {
      const it = this.makeItem(statueDef(mdef), { buc: "u" });
      it.contents = o.contents || [];
      if (o.label) it.label = o.label;
      if (o.historic) it.historic = true;
      this.level.items.push({ x, y, item: it });
      return it;
    },
    // NetHack's mkroom fill: one room in twenty has a statue, and from level 4 down it may hold a spellbook.
    placeStatues(rooms, freeSpot) {
      const d = this.depth;
      for (const r of rooms) {
        if (rn(20)) continue;
        const s = freeSpot(r);
        if (!s) continue;
        const mdef = pick(this.monsterPool());
        const contents = mdef.s >= 0.4 && rn(Math.floor(d / 2) + 10) > 10 ? [this.makeItem(weighted(ITEMS.filter((i) => i.cat === "spellbook" && i.prob > 0)))] : [];
        this.makeStatue(mdef, s[0], s[1], { contents });
      }
    },
    // A statue trap: a monster of stone that carries what its kind would carry.
    armStatueTrap(t) {
      const pool = this.monsterPool().filter((m) => !m.fx?.unique);
      const mdef = pick(pool.length ? pool : this.monsterPool());
      this.level.items = this.level.items.filter((f) => !(f.x === t.x && f.y === t.y));
      this.makeStatue(mdef, t.x, t.y);
    },

    // Once, when a level is new: every statue trap gets its statue, wherever it was laid.
    settleStatueTraps() {
      const L = this.level;
      if (L.statuesSet) return;
      L.statuesSet = true;
      for (const t of [...L.traps]) {
        if (t.kind !== "statue trap" || this.statuesAt(t.x, t.y).length) continue;
        if (L.itemsAt(t.x, t.y).length || this.shopAt(t.x, t.y) || this.featureAt(t.x, t.y) || L.tile(t.x, t.y) !== FLOOR) L.traps = L.traps.filter((o) => o !== t);
        else this.armStatueTrap(t);
      }
    },
    // NetHack's animate_statue(): the statue on this square comes to life.
    wakeStatue(t, how = "trap") {
      const L = this.level, p = this.p;
      const fi = this.statuesAt(t.x, t.y).pop();
      L.traps = L.traps.filter((o) => o !== t);
      if (!fi) return null;
      const m = this.animateStatue(fi, how === "trap");
      if (m) this.msg(how === "break" ? `Instead of shattering, the statue of ${an(m.def.n)} ${m.def.n} suddenly comes to life!` : `The statue of ${an(m.def.n)} ${m.def.n} comes to life!`, "bad");
      this.emit({ t: "trap", x: t.x, y: t.y, sprung: true, kind: "statue trap" });
      return m;
    },
    animateStatue(fi, hostile = false) {
      const L = this.level, p = this.p, it = fi.item, def = it.def.statue;
      let spot = [fi.x, fi.y];
      if (this.occupied(fi.x, fi.y)) {
        const free = DIR8.map(([dx, dy]) => [fi.x + dx, fi.y + dy]).filter(([x, y]) => L.open(x, y) && !L.closedDoor(x, y) && !this.occupied(x, y));
        if (!free.length) return null;
        spot = pick(free);
      }
      L.items = L.items.filter((f) => f !== fi);
      const m = this.spawnMonster(def, spot[0], spot[1]);
      m.asleep = false; m.aware = true;
      if (!hostile && this.peaceMinded(def)) m.peaceful = true;
      // it has what was inside the statue, and nothing else
      m.inv = [...(it.contents || [])];
      this.monsterDresses(m);
      if (it.historic && this.char.role === "archeologist") { this.msg("You feel guilty about waking such a historic statue.", "bad"); this.adjAlign(-1); }
      this.emit({ t: "map" });
      return m;
    },

    // NetHack's break_statue(): rubble, and whatever was inside. False when it was a trap after all.
    breakStatue(fi, quiet = false) {
      const L = this.level, it = fi.item;
      const t = this.statueTrapAt(fi.x, fi.y);
      if (t) { this.wakeStatue(t, "break"); return false; }
      if (it.historic && this.char.role === "archeologist") { this.msg("You feel guilty about damaging such a historic statue.", "bad"); this.adjAlign(-1); }
      L.items = L.items.filter((f) => f !== fi);
      for (const c of it.contents || []) L.items.push({ x: fi.x, y: fi.y, item: c });
      L.items.push({ x: fi.x, y: fi.y, item: this.makeItem(ITEM.rock, { buc: "u", qty: 7 + rn(60) }) });
      if (!quiet) this.msg(this.sees(fi.x, fi.y) ? "The statue shatters." : "You hear a crumbling sound.");
      if (it.contents?.length && this.sees(fi.x, fi.y)) this.msg(`Something was hidden inside: ${it.contents.map((c) => this.itemName(c, true)).join(", ")}.`, "gold");
      this.emit({ t: "shatter", at: [fi.x, fi.y], id: "rock" });
      return true;
    },
    // NetHack's dig() at a statue: a pick-axe chips it apart.
    chipStatue(it, fi) {
      this.msg("You start chipping the statue.");
      let effort = 0;
      for (let t = 0; t < 40; t++) {
        if (t > 0) { this.endTurn(); if (this.over) return false; if (this.threatened()) { this.msg("You stop chipping the statue."); return true; } }
        effort += Math.max(1, 10 + rn(20) + this.hitBonus() + this.dmgBonus()) * (this.char.race === "dwarf" ? 2 : 1);
        if (effort > 100) { this.breakStatue(fi); return true; }
      }
      return true;
    },
    // A force bolt (or wand of striking) passing over a square.
    forceOver(x, y) {
      const fi = this.statuesAt(x, y).pop();
      if (!fi) return false;
      this.breakStatue(fi);
      return true;
    },

    // The spell of stone to flesh, cast along a line: the first statue it meets lives again.
    stoneToFlesh(dir) {
      const L = this.level, p = this.p;
      let x = p.x, y = p.y;
      for (let i = 0; i < 7 + rn(7); i++) {
        x += dir[0]; y += dir[1];
        if (!L.in(x, y) || !L.open(x, y) || L.closedDoor(x, y)) break;
        const fi = this.statuesAt(x, y).pop();
        if (!fi) continue;
        const def = fi.item.def.statue;
        // a statue trap is only a statue to this spell
        L.traps = L.traps.filter((t) => !(t.x === x && t.y === y && t.kind === "statue trap"));
        if (FLESHLESS.test(def.n)) {
          L.items = L.items.filter((f) => f !== fi);
          L.items.push({ x, y, item: this.makeItem(ITEM["meat stick"], { buc: "u" }) });
          this.msg(`The statue of ${an(def.n)} ${def.n} turns to a lump of meat.`);
          return true;
        }
        const m = this.animateStatue(fi);
        if (m) this.msg(`The statue of ${an(def.n)} ${def.n} turns to flesh, and lives!`, m.peaceful ? "good" : "bad");
        else this.msg("The statue quivers, but there is no room for it to move.");
        return true;
      }
      return false;
    },

    // NetHack's monstone(): what was a monster is now its own statue, with all it carried inside.
    // The tiny mostly crumble to nothing.
    stoneMonster(m, byHero = false) {
      const L = this.level, n = m.def.n;
      if (m.hp <= 0) return;
      const { x, y } = m;
      const small = m.def.s < 0.4;
      const leave = !m.shk && (!small || !rn(3));
      const inside = [...(m.inv || [])];
      m.inv = []; m.stoned = true;
      if (this.sees(x, y)) this.msg(`The ${n} turns to stone!`, byHero ? "kill" : "");
      if (byHero) this.killMonster(m, "stoned");
      else { m.hp = 0; this.emit({ t: "die", who: m.uid, n }); if (m.tame) this.msg("You have a sad feeling for a moment, then it passes.", "bad"); if (this.p.held === m.uid) this.p.held = null; L.monsters = L.monsters.filter((o) => o !== m); }
      if (leave) this.makeStatue(m.def, x, y, { contents: inside });
      else for (const c of inside) L.items.push({ x, y, item: c });
    },

    // The statues of a special level: [name or null for any, [x, y], options]
    standStatue(name, at, o = {}) {
      const L = this.level;
      if (!at || L.tile(at[0], at[1]) !== FLOOR) return null;
      const def = (name && MONSTERS.find((m) => m.n === name)) || pick(this.monsterPool());
      return this.makeStatue(def, at[0], at[1], o);
    },
  });
}
