// Monsters that leave the level, after NetHack's migrate_to_level() and losedogs(): one that
// falls through a trap door, digs through the floor or flees by the stairs is not gone. It
// waits on the level it went to, and is there when you arrive.
import { STAIRS, UPSTAIRS, DIR8 } from "./dungeon.js";
import { rn } from "./data.js";

// find_defensive(): animals and the mindless have no plan of escape
const NO_PLAN = ["bat", "bird", "insect", "lizard", "quad", "rodent", "snake", "spider", "worm", "eye", "mimic"];

export function installMigrate(Game) {
  Object.assign(Game.prototype, {
    plans(m) { return !this.mindless(m) && !NO_PLAN.includes(m.def.b); },
    // may it leave the level at all (isshk, isgd, ispriest and the ones the story needs stay)
    mayLeave(m) { return this.p.engulfed !== m.uid && !m.shk && !m.priest && !m.tame && !m.watch && !m.stay && !m.def.fx?.unique && !m.def.nogen && m.def.sp > 0 && !this.level.puzzle; },
    // where the stairs under a square lead (null: nowhere a monster goes)
    wayAt(x, y) {
      const L = this.level, t = L.tile(x, y);
      if (t !== STAIRS && t !== UPSTAIRS) return null;
      const ways = this.exits(), side = L.branch && L.branch.x === x && L.branch.y === y;
      const way = (side ? ways.side : t === STAIRS ? ways.down : ways.up) || null;
      return way && !"PSQF".includes(way.branch) ? way : null;
    },

    // migrate_to_level(): off this level, and onto the list of those on their way
    migrate(m, to, how = to.how) {
      const L = this.level, p = this.p;
      L.monsters = L.monsters.filter((o) => o !== m);
      if (p.held === m.uid) p.held = null;
      if (p.engulfed === m.uid) { p.engulfed = null; p.swallowT = 0; }
      m.flee = 0; m.trappedT = 0; m.foe = null;
      (this.migrants ||= []).push({ key: this.levelKey(to.branch, to.depth), how, left: this.turn, m });
      this.emit({ t: "die", who: m.uid, n: m.def.n, gone: true });
    },

    // losedogs() and mon_arrive(): those who came here before you are waiting
    arriveMigrants() {
      const L = this.level, key = this.levelKey(), here = (this.migrants || []).filter((g) => g.key === key);
      if (!here.length) return;
      this.migrants = this.migrants.filter((g) => g.key !== key);
      for (const g of here) {
        const m = g.m, over = this.overOf(m);
        let at = this.arrivalSpot(L, g.how);
        if (!at || this.occupied(...at) || !L.pass(...at, over)) {
          // next to where it came in, or anywhere at all
          const near = at ? DIR8.map(([dx, dy]) => [at[0] + dx, at[1] + dy]).filter(([x, y]) => L.in(x, y) && L.pass(x, y, over) && !L.closedDoor(x, y) && !this.occupied(x, y)) : [];
          at = near.length ? near[rn(near.length)] : L.randomFloor((x, y) => !this.occupied(x, y));
        }
        if (!at) continue;
        [m.x, m.y] = at;
        // mon_catchup_elapsed_time(): it has rested while you were away
        const away = Math.max(0, this.turn - g.left);
        m.hp = Math.min(m.maxhp, m.hp + (this.mfx(m).regen ? away : Math.floor(away / 20)));
        m.sleepT = 0; m.blindT = 0; m.conf = 0; m.energy = 0;
        L.monsters.push(m);
        this.emit({ t: "spawn", who: m.uid });
      }
    },

    // mlevel_tele_trap(): a trap door, a hole or a level teleporter takes a monster away
    monsterFalls(m, t, seen) {
      if (!this.mayLeave(m)) return false;
      let to = null;
      if (t.kind === "level teleporter") {
        const r = this.levelRange();
        if (!r) return false;
        const depth = r[0] + rn(r[1] - r[0] + 1);
        if (depth === this.depth) { if (seen) this.msg(`The ${m.def.n} shudders for a moment.`); return false; }
        to = { branch: this.branch, depth, how: "fall" };
      } else to = this.fallTarget();
      if (!to) return false;
      if (seen) { this.msg(`Suddenly, the ${m.def.n} disappears out of sight.`); this.discoverTrap(t, true); }
      this.migrate(m, to, t.kind === "level teleporter" ? "fall" : to.how);
      return true;
    },

    // find_defensive(): the stairs it stands on, or a trap door or hole within a step
    escapeRoute(m) {
      const L = this.level, p = this.p, fly = !!this.mfx(m).fly;
      if (!this.mayLeave(m) || !this.plans(m)) return null;
      const t = L.tile(m.x, m.y);
      if (t === UPSTAIRS || (t === STAIRS && !fly)) {
        const way = this.wayAt(m.x, m.y);
        if (way) return { kind: "stairs", way, up: t === UPSTAIRS };
        if (t === UPSTAIRS && this.branch === "D" && this.depth === 1) return { kind: "out" };
      }
      if (fly || !this.fallTarget()) return null;
      for (const [dx, dy] of [[0, 0], ...DIR8]) {
        const x = m.x + dx, y = m.y + dy, trap = L.in(x, y) ? this.trapAt(x, y) : null;
        if (!trap || (trap.kind !== "trap door" && trap.kind !== "hole")) continue;
        if ((x === p.x && y === p.y) || ((dx || dy) && (L.monsterAt(x, y) || !L.canStep(m.x, m.y, dx, dy, true, this.overOf(m))))) continue;
        if (L.boulderAt(x, y) || this.scaryAt(x, y)) continue;
        return { kind: "trap", trap, x, y };
      }
      return null;
    },
    // use_defensive(): MUSE_UPSTAIRS, MUSE_DOWNSTAIRS, MUSE_SSTAIRS and MUSE_TRAPDOOR
    useEscape(m, r) {
      const n = m.def.n, seen = this.sees(m.x, m.y);
      if (r.kind === "out") {
        if (seen) this.msg(`The ${n} escapes the dungeon!`);
        this.level.monsters = this.level.monsters.filter((o) => o !== m);
        if (this.p.held === m.uid) this.p.held = null;
        m.hp = 0; m.escaped = true;
        this.emit({ t: "die", who: m.uid, n, gone: true });
        return true;
      }
      if (r.kind === "stairs") {
        if (seen) this.msg(`The ${n} escapes ${r.up ? "up" : "down"}stairs!`);
        this.migrate(m, r.way);
        return true;
      }
      if (seen) { this.msg(`The ${n} jumps into a ${r.trap.kind}!`); this.discoverTrap(r.trap, true); }
      m.x = r.x; m.y = r.y;
      this.migrate(m, this.fallTarget());
      return true;
    },
  });
}
