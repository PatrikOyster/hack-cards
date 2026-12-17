// Being swallowed, after NetHack's gulpmu() and expels() in mhitu.c.
//
// A fog cloud, a vortex, an air elemental, an ochre jelly, a trapper, a lurker above or a
// purple worm that hits you takes you inside itself. In there you see nothing, every blow
// of yours lands on it, and what you zap or throw goes no further than its insides. It
// hurts you in its own way each time it would have struck, and lets you go when its time
// is up, unless it is one that digests, and its time runs out first.
import { rn, rnd, dice } from "./data.js";

const cheb = (x0, y0, x1, y1) => Math.max(Math.abs(x0 - x1), Math.abs(y0 - y1));
const an = (s) => (/^[aeiou]/i.test(s) ? "an " : "a ") + s;

export function installEngulf(Game) {
  Object.assign(Game.prototype, {
    // The monster you are inside of, or null. Sets you free if it is gone or out of reach.
    engulfer() {
      const p = this.p;
      if (!p.engulfed) return null;
      const m = this.level.monsters.find((o) => o.uid === p.engulfed && o.hp > 0);
      if (m && cheb(m.x, m.y, p.x, p.y) <= 1 && this.mfx(m).engulf) return m;
      p.engulfed = null; p.swallowT = 0;
      if (m && !this.over) this.msg(`You are no longer inside the ${m.def.n}!`);
      this.emit({ t: "engulf", who: null });
      return null;
    },
    // is_animal(): the ones with a maw, which swallow and digest.
    swallows(m) { return this.mfx(m).engulf === "digest"; },

    // gulpmu(), first part: it takes you in. False if it cannot.
    gulp(m) {
      const p = this.p, n = m.def.n;
      if (p.engulfed) return false;
      if (this.heroSize?.() >= 4) return false;      // nothing swallows the huge
      if (p.steed && this.swallows(m)) { this.msg(`The ${n} lunges forward and plucks you off your steed!`, "bad"); this.dismount?.(true); }
      p.engulfed = m.uid; p.held = null;
      this.msg(`The ${n} ${this.swallows(m) ? "swallows you whole" : "engulfs you"}!`, "bad");
      if (p.trapped) { this.msg(`You are released from the ${p.trapKind === "pit" ? "pit" : "bear trap"}!`); p.trapped = 0; }
      // u.uswldtim: it takes longer to get through one of high level in good armour
      let tim = 25 - this.monLevel(m);
      tim = tim > 0 ? Math.floor(rnd(tim) / 2) : tim < 0 ? -Math.floor(rnd(-tim) / 3) : 0;
      tim += 10 - this.ac();
      p.swallowT = Math.max(0, tim) + 2;
      // one who is stone to the touch is a poor meal
      if (this.polyIs?.("cockatrice") || this.polyIs?.("chickatrice")) {
        this.stoneMonster(m, true);
        return true;
      }
      this.emit({ t: "engulf", who: m.uid });
      this.updateFOV();
      this.emit({ t: "map" });
      return true;
    },

    // gulpmu(), the rest: each time it would strike, what it does to you in there.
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
      const p = this.p;
      if (p.engulfed !== m.uid) return;
      p.engulfed = null; p.swallowT = 0;
      if (!pierced) {
        this.msg(`You get ${this.swallows(m) ? "regurgitated" : "expelled"}!`);
        if (this.swallows(m)) this.msg(`Obviously the ${m.def.n} doesn't like your taste.`);
      }
      this.emit({ t: "engulf", who: null });
      this.updateFOV();
      this.emit({ t: "map" });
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
