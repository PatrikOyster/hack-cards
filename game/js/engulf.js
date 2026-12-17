// Being swallowed, after NetHack's gulpmu() and expels() in mhitu.c.
//
// A fog cloud, a vortex, an air elemental, an ochre jelly, a trapper, a lurker above or a
// purple worm that hits you takes you inside itself: it moves onto your square, and where
// it goes you go. In there you see nothing, every blow of yours lands on it, and what you
// zap or throw goes no further than its insides. It hurts you in its own way each time it
// would have struck, and lets you go when its time is up, unless it is one that digests,
// and its time runs out first. Then it is the one that steps aside.
import { rand, rn, rnd, dice } from "./data.js";
import { DIR8 } from "./dungeon.js";

const cheb = (x0, y0, x1, y1) => Math.max(Math.abs(x0 - x1), Math.abs(y0 - y1));
const an = (s) => (/^[aeiou]/i.test(s) ? "an " : "a ") + s;

export function installEngulf(Game) {
  Object.assign(Game.prototype, {
    // The monster you are inside of, or null. Sets you free if it is gone or out of reach.
    engulfer() {
      const p = this.p;
      if (!p.engulfed) return null;
      const m = this.level.monsters.find((o) => o.uid === p.engulfed && o.hp > 0);
      if (m && this.mfx(m).engulf) {
        // rloc_to(): wherever it has been taken, you were taken along
        if (m.x !== p.x || m.y !== p.y) { p.x = m.x; p.y = m.y; }
        return m;
      }
      p.engulfed = null; p.swallowT = 0;
      if (m && !this.over) this.msg(`You are no longer inside the ${m.def.n}!`);
      this.emit({ t: "engulf", who: null });
      return null;
    },
    // is_animal(): the ones with a maw, which swallow and digest.
    swallows(m) { return this.mfx(m).engulf === "digest"; },
    whirly(m) { return m.def.b === "vortex" || m.def.n === "air elemental"; },
    // teleds(): the hero is whisked out of it
    unswallow() { const p = this.p; if (!p.engulfed) return; p.engulfed = null; p.swallowT = 0; this.emit({ t: "engulf", who: null }); },

    // gulpmu(), first part: it takes you in. False if it cannot.
    gulp(m) {
      const p = this.p, n = m.def.n;
      if (p.engulfed) return false;
      if (this.heroSize?.() >= 4) return false;      // nothing swallows the huge
      if (p.steed && this.swallows(m)) { this.msg(`The ${n} lunges forward and plucks you off your steed!`, "bad"); this.dismount?.(true); }
      this.msg(`The ${n} ${this.swallows(m) ? "swallows you whole" : "engulfs you"}!`, "bad");
      // one who is stone to the touch is a poor meal: it turns to stone where it stood
      if (this.polyIs?.("cockatrice") || this.polyIs?.("chickatrice")) {
        this.stoneMonster(m, true);
        return true;
      }
      p.engulfed = m.uid; p.held = null;
      if (p.trapped) { this.msg(`You are released from the ${p.trapKind === "pit" ? "pit" : "bear trap"}!`); p.trapped = 0; }
      // it comes onto your square, and you are inside it there
      const from = [m.x, m.y];
      m.x = p.x; m.y = p.y; m.trappedT = 0;
      this.emit({ t: "move", who: m.uid, from, to: [p.x, p.y] });
      // u.uswldtim: good armour and a strong constitution make you last longer in there
      let tim = 25 - this.monLevel(m);
      tim = tim > 0 ? Math.floor(rnd(tim) / 2) : tim < 0 ? -Math.floor(rnd(-tim) / 3) : 0;
      tim += 10 - this.ac() + Math.floor(this.stat("con") / 3) - 1;
      p.swallowT = Math.max(0, tim) + 2;
      this.emit({ t: "engulf", who: m.uid });
      this.updateFOV();
      this.emit({ t: "map" });
      return true;
    },

    // gulpmu(), the rest: each time it would strike, what it does to you in there.
    // dochug(): "a monster that's digesting you can move at the same time". It wanders only
    // when it flees, is confused, unseen or blind, and takes you with it.
    carry(m) {
      const p = this.p, L = this.level;
      if (!m.def.sp || !(m.flee > 0 || m.conf > 0 || (m.invis && !rn(3)) || (m.blindT > 0 && !rn(4)))) return;
      if (m.flee > 0) m.flee--;
      if (m.conf > 0) m.conf--;
      const from = [m.x, m.y];
      this.stepMonster(m, () => rand());
      if (m.hp <= 0 || !L.monsters.includes(m) || p.engulfed !== m.uid) return;
      if (m.x === from[0] && m.y === from[1]) return;
      p.x = m.x; p.y = m.y;
      this.emit({ t: "move", who: "P", from, to: [p.x, p.y] });
      this.updateFOV();
    },

    gulpTurn(m) {
      const p = this.p, n = m.def.n, fx = this.mfx(m), kind = fx.engulf;
      if (p.swallowT > 0) p.swallowT--;
      let dmg = dice(...(fx.gulp || m.def.at));
      switch (kind) {
        case "digest":
          if (this.has("slowdigest")) { p.swallowT = 0; dmg = 0; }
          else if (p.swallowT === 0) {
            this.msg(`The ${n} totally digests you!`, "bad");
            this.die(`digested by ${an(n)}`);
            if (this.over) return;
            dmg = 0;
          } else this.msg(`The ${n}${p.swallowT === 2 ? " thoroughly" : p.swallowT === 1 ? " utterly" : ""} digests you!`, "bad");
          break;
        case "phys":
          if (n === "fog cloud") {
            const breathless = this.has("breathing");
            this.msg(`You are laden with moisture and ${breathless ? "find it mildly uncomfortable." : "can barely breathe!"}`, breathless ? undefined : "bad");
            if (breathless) dmg = 0;
          } else this.msg("You are pummeled with debris!", "bad");
          break;
        case "acid":
          if (this.has("acidres")) { this.msg("You are covered with a seemingly harmless goo."); dmg = 0; }
          else this.msg("You are covered in slime! It burns!", "bad");
          break;
        case "blind":
          if (!p.blind) { this.msg("You can't see in here!", "bad"); p.blind = Math.max(p.blind, dmg); }
          else p.blind++;
          dmg = 0;
          break;
        case "shock":
          if (rn(2)) {
            this.msg("The air around you crackles with electricity.", "bad");
            if (this.has("shockres")) { this.msg("You seem unhurt."); dmg = 0; }
          } else dmg = 0;
          // an energy vortex also drains your power, three times in four (AD_DREN, drain_en)
          if (n === "energy vortex" && rn(4)) {
            let lose = dice(2, 6);
            if (!p.maxpw) this.msg("You feel momentarily lethargic.");
            else {
              if (lose > p.maxpw || lose > p.lvl) lose = rnd(lose);
              this.msg(`You feel your magical energy drain away${lose > p.pw ? "!" : "."}`, "bad");
              p.pw -= lose;
              if (p.pw < 0) { p.maxpw = Math.max(0, p.maxpw - rnd(-p.pw)); p.pw = 0; }
            }
          }
          break;
        case "disease":
          // diseasemu(): Juiblex's slime
          if (this.has("sickres") || this.formHas?.("sickres")) { this.msg("You feel a slight illness."); dmg = 0; }
          else {
            p.sick = p.sick ? Math.floor(p.sick / 3) + 1 : 20 + rn(Math.max(1, this.stat("con")));
            p.sickCause = `${n}'s slime`;
            this.msg("You feel very sick.", "bad");
          }
          break;
        case "cold":
          if (rn(2)) { if (this.has("coldres")) { this.msg("You feel mildly chilly."); dmg = 0; } else this.msg("You are freezing to death!", "bad"); }
          else dmg = 0;
          break;
        case "fire":
          if (rn(2)) {
            if (this.has("fireres")) { this.msg("You feel mildly hot."); dmg = 0; }
            else { this.msg("You are burning to a crisp!", "bad"); if (!rn(3)) this.burnScroll(); }
          } else dmg = 0;
          break;
        default: dmg = 0;
      }
      if (dmg > 0) this.hurtPlayer(dmg, an(n));
      if (this.over || p.engulfed !== m.uid) return;
      if (p.swallowT === 0) this.expel(m);
    },

    // expels(): out you come.
    expel(m, pierced = false) {
      const p = this.p, L = this.level, n = m.def.n;
      if (p.engulfed !== m.uid) return;
      p.engulfed = null; p.swallowT = 0;
      if (!pierced) {
        if (this.swallows(m)) { this.msg("You get regurgitated!"); this.msg(`Obviously the ${n} doesn't like your taste.`); }
        else this.msg(`You get expelled from the ${n}${this.whirly(m) && this.mfx(m).engulf === "shock" ? " in a shower of sparks" : this.whirly(m) && this.mfx(m).engulf === "cold" ? " in a blast of frost" : " with a squelch"}!`);
      }
      // mnexto(): you stay where it was, and it finds a square beside you
      if (m.hp > 0 && L.monsters.includes(m) && m.x === p.x && m.y === p.y) {
        const over = this.overOf(m);
        const near = DIR8.map(([dx, dy]) => [p.x + dx, p.y + dy]).filter(([x, y]) => L.in(x, y) && L.pass(x, y, over) && !L.closedDoor(x, y) && !this.occupied(x, y));
        const at = near.length ? near[rn(near.length)] : this.freeSpots(1)[0] || L.randomFloor((x, y) => !this.occupied(x, y));
        const from = [m.x, m.y];
        [m.x, m.y] = at;
        this.emit({ t: "move", who: m.uid, from, to: at });
        if (cheb(m.x, m.y, p.x, p.y) > 1 && !pierced) this.msg("Brrooaa... You land hard at some distance.");
      }
      this.emit({ t: "engulf", who: null });
      this.updateFOV();
      this.emit({ t: "map" });
      // spoteffects(): what is under you now that you are out
      if (this.over) return;
      if (L.liquid(p.x, p.y) && !this.has("levitation") && !this.flying()) { this.dunk(this.freeSpots(1)[0] || [p.x, p.y]); return; }
      const trap = this.trapAt(p.x, p.y);
      if (trap && !this.has("levitation") && !this.flying()) { const l0 = this.level; this.springTrap(trap); if (this.over || this.level !== l0) return; }
      this.arrive();
    },

    // A wand of digging zapped from inside (zap_dig): through the wall of its stomach.
    pierceEngulfer(m) {
      if (!this.swallows(m) && m.def.b !== "blob") { this.msg(`The ${m.def.n} seems to have no walls to dig through.`); return; }
      this.msg(`You pierce the ${m.def.n}'s ${this.swallows(m) ? "stomach" : "body"} wall!`, "good");
      if (m.hp > 1) m.hp = 1;
      this.expel(m, true);
      this.msg("You get out!");
    },
  });
}
