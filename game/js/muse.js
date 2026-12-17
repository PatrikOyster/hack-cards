// Monsters with things of their own, after NetHack's makemon.c (m_initweap, m_initinv),
// muse.c (find_defensive, find_offensive, find_misc and their use_ functions), mthrowu.c
// (thrwmu, m_throw) and worn.c (m_dowear, find_mac).
//
// A monster's things are rolled when it is made, not when it dies. It wields the best
// weapon it has, wears the armour that fits it, drinks, reads and zaps what helps it, and
// drops it all where it falls.
import { DEATH_DROPS, ITEMS, ITEM, MONSTERS, rand, rn, rnd, dice, pick, weighted } from "./data.js";
import { FLOOR, FLYING } from "./dungeon.js";
import { noHands, msize } from "./kick.js";

const cheb = (x0, y0, x1, y1) => Math.max(Math.abs(x0 - x1), Math.abs(y0 - y1));
const an = (s) => (/^[aeiou]/i.test(s) ? "an " : "a ") + s;

// rnd_defensive_item(), rnd_offensive_item() and rnd_misc_item(), by the monster's difficulty.
function defensiveItem(g, m, diff) {
  for (let tries = 0; tries < 3; tries++) {
    switch (rn(8 + (diff > 3) + (diff > 6) + (diff > 8))) {
      case 6: case 9:
        if (g.level.noTele && tries < 1) continue;
        if (!rn(3)) return "wand of teleportation";
      // falls through
      case 0: case 1: return "scroll of teleportation";
      case 8: case 10:
        if (!rn(3)) return "wand of create monster";
      // falls through
      case 2: return "scroll of create monster";
      case 3: return "potion of healing";
      case 4: return "potion of extra healing";
      case 5: return "potion of full healing";
      case 7: return m.shk || m.priest || m.def.fx?.fly ? null : "wand of digging";
    }
  }
  return null;
}
function offensiveItem(diff) {
  switch (rn(9 - (diff < 4) + 4 * (diff > 6))) {
    case 0: case 1: return "wand of striking";
    case 2: return "potion of acid";
    case 3: return "potion of confusion";
    case 4: return "potion of blindness";
    case 5: return "potion of sleeping";
    case 6: return "potion of paralysis";
    case 7: case 8: return "wand of magic missile";
    case 9: return "wand of sleep";
    case 10: return "wand of fire";
    case 11: return "wand of cold";
    default: return "wand of lightning";
  }
}
function miscItem(m, diff) {
  if (diff < 6 && !rn(30)) return rn(6) && ITEM["potion of polymorph"] ? "potion of polymorph" : "wand of polymorph";
  if (!rn(40) && !m.def.fx?.undead) return "amulet of life saving";
  switch (rn(3)) {
    case 0: return rn(6) ? "potion of invisibility" : "wand of make invisible";
    case 1: return rn(6) ? "potion of speed" : "wand of speed monster";
    default: return "potion of gain level";
  }
}

// What a monster with hands will stoop for (NetHack's searches_for_item and likes_objs).
const USEFUL = new Set([
  "wand of digging", "wand of teleportation", "scroll of teleportation", "wand of create monster", "scroll of create monster",
  "potion of healing", "potion of extra healing", "potion of full healing",
  "wand of striking", "wand of magic missile", "wand of sleep", "wand of fire", "wand of cold", "wand of lightning", "wand of death",
  "potion of acid", "potion of confusion", "potion of blindness", "potion of sleeping", "potion of paralysis",
  "potion of invisibility", "wand of make invisible", "potion of speed", "wand of speed monster", "potion of gain level",
  "wand of polymorph", "potion of polymorph", "amulet of life saving",
]);
const RAY_WANDS = ["wand of death", "wand of sleep", "wand of fire", "wand of cold", "wand of lightning", "wand of magic missile"];
const HURLED = ["potion of paralysis", "potion of blindness", "potion of confusion", "potion of sleeping", "potion of acid"];

export function installMuse(Game) {
  Object.assign(Game.prototype, {
    // Animals and the mindless use nothing; neither does anything without hands.
    usesItems(m) { return !noHands(m.def) && !this.mindless(m) && msize(m.def) > 0; },
    monLevel(m) { return m.def.lv + (m.lvUp || 0); },
    // find_mac(): its own hide, less what it wears.
    mac(m) {
      let ac = m.def.ac;
      if (m.wears?.length) for (const it of m.inv || []) if (m.wears.includes(it.uid)) ac -= it.def.ac + it.ench;
      return ac;
    },
    mweapon(m) { return m.wield ? (m.inv || []).find((it) => it.uid === m.wield) || null : null; },

    // m_initweap() and m_initinv(): what it has when it is made.
    outfitMonster(m) {
      const d = m.def, table = DEATH_DROPS[d.n];
      m.inv = []; m.kit = true;
      const make = (id) => {
        if (id === "*any") return this.randomItem();
        if (id.startsWith("*")) { const cat = id.slice(1); return this.makeItem(weighted(ITEMS.filter((i) => i.cat === cat))); }
        return ITEM[id] ? this.makeItem(ITEM[id]) : null;
      };
      const give = (id) => { const it = id && make(id); if (it) m.inv.push(it); };
      if (table) { for (const [id, chance] of table.items || []) if (rand() < chance) give(id); }
      else if (d.b === "humanoid" && rand() < 0.1 + d.lv * 0.01) give("*any");
      if (this.usesItems(m)) {
        const diff = Game.difficulty(d);
        if (d.lv > rn(75)) give(offensiveItem(diff));
        if (d.lv > rn(50)) give(defensiveItem(this, m, diff));
        if (d.lv > rn(100)) give(miscItem(m, diff));
      }
      this.monsterDresses(m);
    },

    // m_dowear() and mon_wield_item(): the best weapon in hand, a piece of armour on each
    // place that it fits. Returns the weapon if it is newly wielded.
    monsterDresses(m) {
      const d = m.def, inv = m.inv || [];
      const old = m.wield;
      m.wield = null; m.wears = [];
      if (!inv.length || !this.usesItems(m)) return null;
      const size = msize(d);
      if (this.mfx(m).weapon || d.b === "humanoid") {
        const avg = (it) => (it.def.dmg[0] * (it.def.dmg[1] + 1)) / 2 + it.ench;
        let best = null;
        for (const it of inv) {
          if (it.def.cat !== "weapon" || !it.def.dmg || it.def.launcher || it.def.ammo || it.def.id === "dart" || it.def.id === "shuriken") continue;
          if (it.def.two && size < 2) continue;
          if (!best || avg(it) > avg(best)) best = it;
        }
        if (best) m.wield = best.uid;
      }
      const two = !!this.mweapon(m)?.def.two;
      const slots = {};
      for (const it of inv) {
        if (it.def.cat !== "armor" || !it.def.slot || it.def.ac == null) continue;
        const s = it.def.slot;
        if (s === "body" && size !== 2) continue;                 // cantweararm()
        if (s === "cloak" && size !== 2 && size !== 1) continue;
        if (s === "shield" && two) continue;
        if (/dragon scale/.test(it.def.id)) continue;
        if (!slots[s] || it.def.ac + it.ench > slots[s].def.ac + slots[s].ench) slots[s] = it;
      }
      m.wears = Object.values(slots).map((it) => it.uid);
      const w = this.mweapon(m);
      return w && w.uid !== old ? w : null;
    },

    // One of a stack leaves its inventory.
    museTake(m, it) {
      if (it.qty > 1) { it.qty--; return { ...it, uid: this.newUid(), qty: 1 }; }
      m.inv = m.inv.filter((o) => o !== it);
      return it;
    },
    museHas(m, id) { return (m.inv || []).find((it) => it.def.id === id && (it.def.cat !== "wand" || it.charges > 0)) || null; },
    museSay(m, verb, it) {
      const one = { ...it, qty: 1 };
      if (this.sees(m.x, m.y) && !m.invis) this.msg(`The ${m.def.n} ${verb} ${this.itemName(one, true)}!`, "bad");
      else if (verb === "zaps") this.msg("You hear a distant zap.");
      return this.sees(m.x, m.y);
    },
    museKnow(seen, it) { if (seen && this.identifyType(it.def.id)) this.msg(`(That was ${this.itemName({ ...it, qty: 1 }, true)}.)`, "ident"); },

    // find_defensive() and use_defensive(): hurt, it helps itself. True if that took its move.
    museDefend(m) {
      const p = this.p, L = this.level;
      const frac = p.lvl < 10 ? 5 : p.lvl < 14 ? 4 : 3;
      if (m.hp >= m.maxhp || (m.hp >= 10 && m.hp * frac >= m.maxhp)) return false;
      const kit = !!m.inv?.length && this.usesItems(m);
      // it flees only from what is near (within five squares), and not while it holds you
      const near = (m.x - p.x) ** 2 + (m.y - p.y) ** 2 <= 25 && p.held !== m.uid && p.engulfed !== m.uid && !(m.trappedT > 0);
      let it;
      if (!m.peaceful && near) {
        // the stairs under it, or a trap door within a step; with something better in its
        // pack it takes the way out one time in three
        const way = this.escapeRoute(m);
        const better = kit && ["wand of digging", "wand of teleportation", "scroll of teleportation"].some((id) => this.museHas(m, id));
        if (way && (!better || !rn(3))) return this.useEscape(m, way);
      }
      if (!kit) return false;
      if (!m.peaceful && near) {
        if ((it = this.museHas(m, "wand of digging")) && this.mayLeave(m) && !this.mfx(m).fly && this.canDigDown() && L.tile(m.x, m.y) === FLOOR && !this.featureAt(m.x, m.y) && !this.trapAt(m.x, m.y)) {
          const seen = this.museSay(m, "zaps", it), n = m.def.n;
          it.charges--;
          if (seen) this.msg(`The ${n} has made a hole in the floor. The ${n} falls through...`);
          else this.msg("You hear something crash through the floor.");
          this.museKnow(seen, it);
          L.traps.push({ x: m.x, y: m.y, kind: "hole", seen });
          this.migrate(m, this.fallTarget());
          this.emit({ t: "map" });
          return true;
        }
        if (!L.noTele && ((it = this.museHas(m, "wand of teleportation")) || (it = this.museHas(m, "scroll of teleportation")))) {
          const wand = it.def.cat === "wand";
          const seen = this.museSay(m, wand ? "zaps itself with" : "reads", it);
          if (wand) it.charges--; else this.museTake(m, it);
          const [tx, ty] = L.randomFloor((x, y) => !this.occupied(x, y) && cheb(x, y, p.x, p.y) > 8);
          if (seen) this.msg(`The ${m.def.n} vanishes!`);
          m.x = tx; m.y = ty; m.flee = 0;
          this.emit({ t: "teleport", who: m.uid });
          this.museKnow(seen, it);
          return true;
        }
        if ((it = this.museHas(m, "wand of create monster")) || (it = this.museHas(m, "scroll of create monster"))) {
          const wand = it.def.cat === "wand";
          const seen = this.museSay(m, wand ? "zaps" : "reads", it);
          if (wand) it.charges--; else this.museTake(m, it);
          const n = wand || it.buc !== "c" ? 1 : 2 + rn(3);
          let made = 0;
          for (let i = 0; i < n; i++) { const o = this.spawnRandomMonster(false, [m.x, m.y]); if (o) { o.aware = true; made++; } }
          if (made && seen) this.museKnow(true, it);
          return true;
        }
      }
      for (const id of ["potion of full healing", "potion of extra healing", "potion of healing"]) {
        if (!(it = this.museHas(m, id))) continue;
        const seen = this.museSay(m, "drinks", it);
        const b = it.buc === "b" ? 1 : it.buc === "c" ? -1 : 0;
        this.museTake(m, it);
        if (id === "potion of healing") { m.hp += dice(6 + 2 * b, 4); if (m.hp > m.maxhp) m.hp = ++m.maxhp; }
        else if (id === "potion of extra healing") { m.hp += dice(6 + 2 * b, 8); if (m.hp > m.maxhp) m.hp = m.maxhp += b > 0 ? 5 : 2; }
        else m.hp = m.maxhp += b > 0 ? 8 : 4;
        m.blindT = 0; m.flee = 0;
        if (seen) this.msg(`The ${m.def.n} looks ${id === "potion of healing" ? "better" : id === "potion of extra healing" ? "much better" : "completely healed"}.`);
        this.emit({ t: "heal", who: m.uid });
        this.museKnow(seen, it);
        return true;
      }
      return false;
    },

    // find_misc() and use_misc(): with you within six squares it makes itself more dangerous.
    museMisc(m) {
      const p = this.p, fx = this.mfx(m);
      if (!m.inv?.length || m.peaceful || !m.aware || !this.usesItems(m) || cheb(m.x, m.y, p.x, p.y) > 6) return false;
      let it;
      if ((it = this.museHas(m, "potion of gain level")) && it.buc !== "c") {
        const seen = this.museSay(m, "drinks", it);
        this.museTake(m, it);
        const up = rnd(8);
        m.lvUp = (m.lvUp || 0) + 1; m.maxhp += up; m.hp += up;
        if (seen) this.msg(`The ${m.def.n} seems more experienced.`);
        this.museKnow(seen, it);
        return true;
      }
      if (!m.invis && !fx.invis && !fx.gaze && ((it = this.museHas(m, "wand of make invisible")) || (it = this.museHas(m, "potion of invisibility")))) {
        const wand = it.def.cat === "wand";
        const seen = this.museSay(m, wand ? "zaps itself with" : "drinks", it);
        if (wand) it.charges--; else this.museTake(m, it);
        m.invis = true;
        if (seen && !this.has("seeinv")) { this.msg(`Suddenly you cannot see the ${m.def.n}.`, "bad"); this.museKnow(true, it); }
        this.emit({ t: "poly", who: m.uid });
        return true;
      }
      if (!m.hasted && ((it = this.museHas(m, "wand of speed monster")) || (it = this.museHas(m, "potion of speed")))) {
        const wand = it.def.cat === "wand";
        const seen = this.museSay(m, wand ? "zaps itself with" : "drinks", it);
        if (wand) it.charges--; else this.museTake(m, it);
        m.hasted = true; m.slow = false;
        if (seen) { this.msg(`The ${m.def.n} is suddenly moving faster.`, "bad"); this.museKnow(true, it); }
        return true;
      }
      if (Game.difficulty(m.def) < 6 && !fx.unique && !m.shk && ((it = this.museHas(m, "wand of polymorph")) || (it = this.museHas(m, "potion of polymorph")))) {
        const wand = it.def.cat === "wand";
        const seen = this.museSay(m, wand ? "zaps itself with" : "drinks", it);
        if (wand) it.charges--; else this.museTake(m, it);
        if (this.polyMonster(m) && seen) this.museKnow(true, it);
        return true;
      }
      return false;
    },

    // newcham(): it becomes some other monster, and keeps what it carried.
    polyMonster(m, into = null) {
      // newcham(): any monster there is more than one of, whatever its level
      const pool = MONSTERS.filter((o) => o !== m.def && this.polyOk(o) && !this.genocided?.has(o.n));
      if (m.def.fx?.unique || m.shk || (!into && !pool.length)) { if (this.sees(m.x, m.y)) this.msg(`The ${m.def.n} resists!`); return false; }
      const old = m.def.n;
      m.def = into || pick(pool);
      const r = m.hp / m.maxhp;
      m.maxhp = m.def.lv === 0 ? rnd(4) : dice(m.def.lv, 8);
      m.hp = Math.max(1, Math.round(m.maxhp * r));
      m.lvUp = 0;
      if (this.sees(m.x, m.y)) this.msg(`The ${old} turns into ${an(m.def.n)}!`);
      this.emit({ t: "poly", who: m.uid });
      if (m.inv) this.monsterDresses(m);
      return true;
    },

    // find_offensive(), use_offensive() and thrwmu(): lined up with you, it zaps, hurls or
    // shoots rather than close in. True if that took its move.
    museAttack(m, dist) {
      const p = this.p, L = this.level;
      if (!m.inv?.length || m.peaceful || !this.usesItems(m) || p.engulfed) return false;
      const dx = p.x - m.x, dy = p.y - m.y;
      if (!(dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)) || dist > 7 || dist < 1) return false;
      if (!L.lit[L.idx(m.x, m.y)] || m.blindT > 0) return false;
      if (dist > 1 && !this.clearLine(m.x, m.y, p.x, p.y)) return false;
      const dir = [Math.sign(dx), Math.sign(dy)];
      const helpless = p.para > 0;
      let it;
      // one who has seen its bolts bounce thinks twice
      if (!(this.has("reflect") && rn(2))) {
        for (const id of RAY_WANDS) {
          if (!(it = this.museHas(m, id))) continue;
          if (id === "wand of sleep" && helpless) continue;
          m.faced = dir;
          const seen = this.museSay(m, "zaps", it);
          it.charges--;
          this.ray(m, dir, it.def.ray, m);
          this.museKnow(seen, it);
          return true;
        }
      }
      if ((it = this.museHas(m, "wand of striking"))) {
        m.faced = dir;
        const seen = this.museSay(m, "zaps", it);
        it.charges--;
        const path = []; for (let i = 1; i <= dist; i++) path.push([m.x + dir[0] * i, m.y + dir[1] * i]);
        this.emit({ t: "ray", kind: "force", from: [m.x, m.y], path });
        if (this.has("magicres")) { this.msg("Boing!"); this.museKnow(seen, it); }
        else if (rnd(20) < 10 + this.ac()) { this.msg("The wand hits you!", "bad"); this.museKnow(seen, it); this.hurtPlayer(dice(2, 12), `a ${m.def.n}'s wand of striking`); }
        else this.msg("The wand misses you.");
        return true;
      }
      for (const id of HURLED) {
        if (!(it = this.museHas(m, id))) continue;
        if ((id === "potion of paralysis" || id === "potion of sleeping") && helpless) continue;
        if (id === "potion of blindness" && p.blind > 0) continue;
        m.faced = dir;
        const one = this.museTake(m, it);
        this.museSay(m, "hurls", one);
        const path = []; for (let i = 1; i <= dist; i++) path.push([m.x + dir[0] * i, m.y + dir[1] * i]);
        this.emit({ t: "throw", uid: one.uid, item: one, from: [m.x, m.y], path, hit: true, shatter: true, fired: false, target: true });
        this.shatter(one, [p.x, p.y], null, true);
        return true;
      }
      // missiles: an arrow from a bow in its pack, or a dagger or spear from its hand
      if (dist < 2 || !this.mfx(m).weapon) return false;
      const inv = m.inv;
      let shot = inv.find((o) => o.def.ammo && !o.def.launcher && inv.some((l) => l.def.launcher === o.def.ammo)), fired = !!shot;
      if (!shot) shot = inv.find((o) => o.def.thrown && !o.def.ammo && !(o.buc === "c" && o.uid === m.wield));
      if (!shot) return false;
      m.faced = dir;
      const one = this.museTake(m, shot);
      const name = this.itemName(one, true);
      if (this.sees(m.x, m.y)) this.msg(`The ${m.def.n} ${fired ? "shoots" : "throws"} ${name}!`, "bad");
      const elf = fired && /elf|Elven/.test(m.def.n);
      let hitv = Math.max(-4, 3 - dist) + 8 + one.ench + (elf ? 1 + (inv.some((l) => l.def.id === "elven bow") ? 1 : 0) : 0);
      let dam = dice(...(one.def.dmg || [1, 2])) + one.ench + (elf && one.def.id === "elven arrow" ? 1 : 0);
      if (dam < 1) dam = 1;
      const hit = this.ac() + hitv > rnd(20);
      const path = []; for (let i = 1; i <= dist; i++) path.push([m.x + dir[0] * i, m.y + dir[1] * i]);
      // a miss flies on a square or two
      let lx = p.x, ly = p.y;
      if (!hit) for (let i = 0; i < 1 + rn(2); i++) { if (!L.canStep(lx, ly, dir[0], dir[1], false, FLYING) || this.occupied(lx + dir[0], ly + dir[1])) break; lx += dir[0]; ly += dir[1]; path.push([lx, ly]); }
      this.emit({ t: "throw", uid: one.uid, item: one, from: [m.x, m.y], path, hit, shatter: false, fired, target: hit });
      if (hit) { this.msg(`You are hit by ${name}!`, "bad"); this.hurtPlayer(dam, `${an(one.def.name)} ${fired ? "shot" : "thrown"} by ${an(m.def.n)}`); }
      else this.msg(`${name[0].toUpperCase()}${name.slice(1)} misses you.`);
      // drop_throw(): arrows and the like that hit are spent two times in three
      if (!(hit && one.def.ammo && rn(3))) this.landItem(one, lx, ly);
      if (m.wield && !this.mweapon(m)) { const w = this.monsterDresses(m); if (w && this.sees(m.x, m.y)) this.msg(`The ${m.def.n} wields ${this.itemName(w, true)}!`); }
      this.emit({ t: "floor" });
      return true;
    },

    // A thing comes to rest on the floor, joining a like pile.
    landItem(it, x, y) {
      const L = this.level;
      if (it.def.ammo || it.def.stack) {
        const same = L.itemsAt(x, y).find((f) => !f.price && f.item.def === it.def && f.item.buc === it.buc && f.item.ench === it.ench);
        if (same) { same.item.qty += it.qty; return; }
      }
      L.items.push({ x, y, item: it, dropped: true });
    },

    // mpickstuff(): a monster with hands takes the weapons, armour and magic it can use.
    monsterPickup(m) {
      const L = this.level;
      if (m.tame || m.peaceful || m.shk || !m.inv || m.inv.length >= 10 || !this.usesItems(m) || this.shopAt(m.x, m.y)) return false;
      const want = (it) => {
        const d = it.def;
        if (d.artifact || d.relic || d.cat === "goal" || d.statue || d.corpse) return false;
        if (USEFUL.has(d.id)) return d.cat !== "wand" || it.charges > 0;
        if (!this.mfx(m).weapon) return false;
        return (d.cat === "weapon" && !!d.dmg) || (d.cat === "armor" && d.ac != null && !/dragon scale/.test(d.id));
      };
      const here = L.itemsAt(m.x, m.y).filter((f) => !f.price && want(f.item));
      if (!here.length) return false;
      const f = here[0];
      L.items = L.items.filter((o) => o !== f);
      m.inv.push(f.item);
      const seen = this.sees(m.x, m.y) && !m.invis;
      if (seen) this.msg(`The ${m.def.n} picks up ${this.itemName(f.item, true)}.`);
      const w = this.monsterDresses(m);
      if (w && seen) this.msg(`The ${m.def.n} wields ${this.itemName(w, true)}!`);
      this.emit({ t: "floor" });
      return true;
    },

    // lifesaved_monster(): an amulet of life saving works for them as it does for you.
    monLifesaved(m) {
      const am = (m.inv || []).find((it) => it.def.id === "amulet of life saving");
      if (!am || this.mfx(m).undead) return false;
      m.inv = m.inv.filter((o) => o !== am);
      m.hp = m.maxhp = Math.max(m.maxhp, 10);
      m.flee = 0;
      if (this.sees(m.x, m.y)) {
        this.msg(`But wait... The ${m.def.n}'s medallion begins to glow! The ${m.def.n} looks much better! The medallion crumbles to dust!`, "bad");
        this.identifyType("amulet of life saving");
      }
      this.emit({ t: "heal", who: m.uid });
      return true;
    },

    // What probing shows of a monster.
    monsterKit(m) {
      const inv = m.inv || [];
      if (!inv.length) return "";
      return inv.map((it) => this.itemName(it, true) + (it.uid === m.wield ? " (in hand)" : m.wears?.includes(it.uid) ? " (worn)" : "")).join(", ");
    },
  });
}
