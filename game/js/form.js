// Fighting in a monster's shape, after NetHack's uhitm.c: hmonas() makes every attack the
// shape has, in order; damageum() is what each kind of damage does to a monster; explum()
// is the sphere that goes off, gulpum() the vortex that swallows. The attacks themselves are
// monst.c's, in attacks.js. Breath, spit and gaze are not used in a fight: they are the
// #monster command (polyself.c: dobreathe, dospit, dogaze, domindblast, ...).
import { MONSTERS, rn, rnd, dice, pick } from "./data.js";
import { ATTACKS } from "./attacks.js";
import { msize, noHands } from "./kick.js";

const parsed = new Map();
const attacksOf = (d) => {
  if (!d) return null;
  const key = d.key || d.n;
  if (!parsed.has(key)) {
    const s = ATTACKS[key];
    parsed.set(key, s == null ? null : s.split("; ").filter(Boolean).map((a) => { const [at, ad, n, sides] = a.split(" "); return { at, ad, n: +n, d: +sides }; }));
  }
  return parsed.get(key);
};
const an = (s) => (/^[aeiou]/i.test(s) ? "an " : "a ") + s;
const VERB = { CLAW: "claw", TUCH: "touch", KICK: "kick", BUTT: "butt", STNG: "sting", BITE: "bite" };
// strongmonst(): the shapes that have a giant's strength.
const STRONG = /giant|ogre|troll|golem|dragon|minotaur|owlbear|yeti|sasquatch|ettin|titan|bugbear|dwarf|orc|uruk|olog|soldier|sergeant|lieutenant|captain|watchman|centaur|pony|horse|mumak|titanothere|baluchitherium|mastodon|elemental|vampire|purple worm|crocodile|winter wolf$|warg|hell hound$|umber hulk|xorn|lurker|trapper|jabberwock|stalker|wumpus|leocrotta|python|balrog|pit fiend|nalfeshnee|marilith|vrock|hezrou|ice devil|bone devil|horned devil/;
const GOLEM_HP = { "straw golem": 20, "paper golem": 20, "rope golem": 30, "gold golem": 40, "leather golem": 40, "wood golem": 50, "flesh golem": 40, "clay golem": 50, "stone golem": 60, "glass golem": 60, "iron golem": 80 };

export function installForm(Game) {
  Object.assign(Game.prototype, {
    formAttacks() { return attacksOf(this.heroForm()); },
    formStrong(d) { return STRONG.test(d.n); },
    // polymon(): the hit points of the new body.
    formHp(d) {
      if (GOLEM_HP[d.n]) return GOLEM_HP[d.n];
      if (d.cls === "dragon" || / dragon$/.test(d.n)) return 4 * d.lv + dice(d.lv, 4);
      return d.lv === 0 ? rnd(4) : dice(d.lv, 8);
    },
    // "Use the command #monster to ..." for a shape with something to use it for.
    formHints(d) {
      const a = attacksOf(d) || [], has = (at) => a.some((x) => x.at === at);
      const hint = (what) => this.msg(`Use the Monster power command to ${what}.`, "hint");
      if (d.fx?.breath || has("BREA")) hint("use your breath weapon");
      else if (has("SPIT")) hint("spit venom");
      else if (has("GAZE")) hint("gaze at monsters");
      else if (d.alt || /^were/.test(d.n)) hint("summon help");
      else if (/mind flayer/.test(d.n)) hint("emit a mental blast");
      else if (d.n === "gremlin") hint("multiply in a fountain");
      else if (/unicorn/.test(d.n)) hint("use your horn");
      else if (d.n === "shrieker") hint("shriek");
      else if (/^vampire/.test(d.n)) hint("change shape");
    },
    // What a monster does not mind (resists_fire() and its kin), as far as the game knows it.
    mres(m, kind) {
      const d = m.def, fx = d.fx || {}, n = d.n;
      const el = { fire: /fire|flam|red dragon|hell hound|salamander|pyrolisk|balrog|pit fiend|red mold|steam vortex|efreet|lava/, cold: /ice|frost|winter|white dragon|blue jelly|brown mold|freezing|yeti|silver dragon/, shock: /electric|energy|blue dragon|shocking|storm giant|lightning/, acid: /acid|yellow dragon|ochre jelly|green mold|spotted jelly|black pudding/ }[kind];
      if (kind === "poison") return !!fx.poison || fx.undead || /zombie|mummy|golem|skeleton|vampire|lich|ghost|wraith|demon|devil|green dragon|mold|jelly|fungus|lichen|snake|cobra|scorpion|spider|soldier ant|bee|centipede|elemental|vortex/.test(n) || d.cls === "demon";
      if (kind === "drain") return !!fx.undead || /zombie|mummy|vampire|lich|ghost|wraith|shade|demon|devil|were|Death/.test(n) || d.cls === "demon";
      if (kind === "sleep") return /elf|elven|Elven|orange dragon|golem|zombie|mummy|vampire|lich|ghost|demon/.test(n) || this.mindless(m);
      const mine = { fire: "fire", cold: "cold", shock: "shock" }[kind];
      if (mine && (fx.el === mine || fx.passive === mine || fx.breath === (mine === "shock" ? "lightning" : mine))) return true;
      if (kind === "acid" && (fx.passive === "acid" || fx.breath === "acid")) return true;
      return !!el && el.test(n);
    },
    noHead(m) { return ["blob", "fungus", "vortex", "light", "cube", "elemental", "eye", "ghost"].includes(m.def.b) || /jelly|pudding|ooze|slime|mold|lichen|trapper|lurker/.test(m.def.n); },

    // find_roll_to_hit(), for one attack of the shape. Its level counts, not yours.
    formToHit(m, a, w, asleep = false) {
      const p = this.p, d = p.poly.def;
      let tmp = 1 + this.Luck + this.hitBonus() + this.mac(m) + this.ringBonus("accuracy") + d.lv;
      if (m.flee) tmp += 2;
      if (asleep) tmp += 2;
      if (m.sleepT > 0 || m.trappedT > 0) tmp += 4;
      tmp += this.burdenHit() + (p.trapped ? -3 : 0);
      if (w && (a.at === "WEAP" || a.at === "CLAW")) tmp += w.ench + this.weaponBonus(w)[0];
      return tmp;
    },

    // hmonas(): one round of everything the shape has.
    formAttack(m, asleep = false) {
      const p = this.p, list = this.formAttacks();
      const sum = [];
      let weaponUsed = false;
      for (let i = 0; i < list.length; i++) {
        const a = list[i], w = this.gear.weapon, f = this.formBody();
        if (m.hp <= 0 || this.over || !p.poly) break;
        if (cheb2(m, p) > 1 && p.engulfed !== m.uid) break;       // it was sent away, or carried you off
        let res = 0;                        // 0 missed, 1 hit, 2 dead
        const armed = a.at === "WEAP" || (a.at === "CLAW" && w && !f.cantwield && !weaponUsed) || (a.at === "TUCH" && w && /lich/.test(p.poly.def.n) && !weaponUsed);
        if (armed) {
          // with what you hold, or the bare hand: the shape's own dice are not rolled
          weaponUsed = true;
          res = this.strike(m, { lvl: p.poly.def.lv, asleep });
          if (res === 3) return;
          if (res === 1 && a.ad !== "PHYS" && a.ad !== "SPEL" && m.hp > 0) res = this.damageum(m, a, 0, true);
        } else switch (a.at) {
          case "CLAW": case "TUCH": case "KICK": case "BITE": case "STNG": case "BUTT": case "TENT": {
            if (a.at === "KICK" && (p.trapped || f.nolimbs)) continue;
            const hit = this.formToHit(m, a, null, asleep) > rnd(20) || p.engulfed === m.uid;
            if (!hit) { this.msg(`You miss the ${m.def.n}.`); this.emit({ t: "miss", who: m.uid, n: m.def.n }); break; }
            this.msg(a.at === "TENT" ? `Your tentacles suck the ${m.def.n}.` : `You ${VERB[a.at]} the ${m.def.n}.`);
            res = this.damageum(m, a, 0);
            break;
          }
          case "HUGS": {
            // automatic once the two attacks before it have hit, or if you hold it already
            if (m.def.fx?.hold || m.def.fx?.stick || p.engulfed) continue;
            if (p.grab === m.uid) { this.msg(`The ${m.def.n} is being crushed.`); res = this.damageum(m, a, 0); }
            else if (i >= 2 && sum[i - 1] && sum[i - 2]) {
              this.msg(`You grab the ${m.def.n}!`);
              p.grab = m.uid;
              res = this.damageum(m, a, 0);
            }
            break;
          }
          case "EXPL":
            res = this.explum(m, a);
            sum[i] = res;
            // dead in this shape
            if (p.poly) this.rehumanize();
            this.passiveFor(m, a.at, res);
            return;
          case "ENGL":
            if (this.formToHit(m, a, null, asleep) > rnd(20 + i)) {
              if (m.def.n === "shade") this.msg(`Your attempt to surround the ${m.def.n} is harmless.`);
              else res = this.gulpum(m, a);
            } else this.msg(`You miss the ${m.def.n}.`);
            break;
          // breath, spit and gaze are the Monster power; what waits to be touched does nothing
          default: continue;
        }
        sum[i] = res;
        this.passiveFor(m, a.at, res);
        if (p.para > 0) break;              // frozen by a floating eye
      }
    },
    passiveFor(m, at, res) {
      if (this.over) return;
      // what was swallowed whole or blown apart does not answer
      if (res === 2 && at !== "BITE" && at !== "STNG" && at !== "CLAW" && at !== "TUCH" && at !== "KICK" && at !== "BUTT" && at !== "TENT" && at !== "WEAP") return;
      this.passive(m, at, res > 0);
    },

    // damageum(): what one landed attack does. 1: it stands, 2: it is dead.
    damageum(m, a, special = 0, weapon = false) {
      const p = this.p, n = m.def.n, me = p.poly?.def, seen = !p.blind;
      let tmp = dice(a.n, a.d);
      const dead = () => (m.hp <= 0 ? 2 : 1);
      // a demon in a fight may get help instead (demonpet)
      if (me?.cls === "demon" && !this.gear.weapon && !/succubus|incubus|balrog/.test(me.n) && !rn(13)) { this.demonPet(me); return 0; }
      switch (a.ad) {
        case "STUN": if (seen) this.msg(`The ${n} staggers for a moment.`); m.conf = Math.max(m.conf || 0, 2); break;
        case "LEGS": case "WERE": case "HEAL": case "PHYS": break;
        case "FIRE":
          if (seen) this.msg(`The ${n} is on fire!`);
          if (/^(paper|straw) golem$/.test(n)) { if (seen) this.msg(`The ${n} burns completely!`); m.noCorpse = true; this.hurtMonster(m, m.hp + 999, "killed"); return 2; }
          if (this.mres(m, "fire")) { if (seen) this.msg(`The fire doesn't heat the ${n}!`); tmp = 0; }
          break;
        case "COLD":
          if (seen) this.msg(`The ${n} is covered in frost!`);
          if (this.mres(m, "cold")) { if (seen) this.msg(`The frost doesn't chill the ${n}!`); tmp = 0; }
          break;
        case "ELEC":
          if (seen) this.msg(`The ${n} is zapped!`);
          if (this.mres(m, "shock")) { if (seen) this.msg(`The zap doesn't shock the ${n}!`); tmp = 0; }
          break;
        case "ACID": if (this.mres(m, "acid")) tmp = 0; break;
        case "STON":
          tmp = 0;
          if (!m.def.fx?.stone && m.def.fx?.passive !== "stone" && !/golem|gargoyle|xorn|Medusa/.test(n)) { this.stoneMonster(m, true); return 2; }
          break;
        case "SSEX": case "SEDU": case "SITM": this.formSteal(m); tmp = 0; break;
        case "SGLD":
          if (m.gold > 0) { p.gold += m.gold; this.emit({ t: "gold", amount: m.gold }); m.gold = 0; this.msg("Your purse feels heavier.", "gold"); }
          tmp = 0; break;
        case "TLPT": {
          tmp = Math.max(1, tmp);
          const [tx, ty] = this.level.randomFloor((x, y) => !this.occupied(x, y));
          m.x = tx; m.y = ty; this.emit({ t: "teleport", who: m.uid });
          if (!this.sees(tx, ty)) this.msg(`The ${n} suddenly disappears!`);
          if (tmp >= m.hp) { if (m.hp === 1) m.hp++; tmp = m.hp - 1; }
          break;
        }
        case "BLND":
          if (!this.noHead(m) && m.def.b !== "eye") { if (seen && !(m.blindT > 0)) this.msg(`The ${n} is blinded.`); m.blindT = Math.min(127, (m.blindT || 0) + tmp); m.aware = false; }
          tmp = 0; break;
        case "CURS":
          if (this.night() && !rn(10) && !m.cancelled) {
            if (n === "clay golem") { if (seen) this.msg("Some writing vanishes from the clay golem's head!"); this.hurtMonster(m, m.hp + 999, "killed"); return 2; }
            m.cancelled = true; this.msg("You chuckle.");
          }
          tmp = 0; break;
        case "DRLI":
          if (!rn(3) && !this.mres(m, "drain")) {
            const x = dice(2, 6);
            this.msg(`The ${n} suddenly seems weaker!`);
            m.maxhp = Math.max(1, m.maxhp - x);
            if (m.hp - x <= 0 || this.monLevel(m) <= 0) { this.msg(`The ${n} dies!`); this.hurtMonster(m, m.hp + 999, "killed"); return 2; }
            m.hp -= x; m.lvUp = (m.lvUp || 0) - 1;
            tmp = 0;
          }
          break;
        case "RUST": if (n === "iron golem") { this.msg(`The ${n} falls to pieces!`); this.hurtMonster(m, m.hp + 999, "killed"); return 2; } tmp = 0; break;
        case "CORR": tmp = 0; break;
        case "DCAY": if (/^(wood|leather) golem$/.test(n)) { this.msg(`The ${n} falls to pieces!`); this.hurtMonster(m, m.hp + 999, "killed"); return 2; } tmp = 0; break;
        case "DREN": tmp = 0; break;
        case "DRST": case "DRDX": case "DRCO":
          if (!rn(8)) {
            this.msg(`Your ${{ BITE: "bite", STNG: "sting", TUCH: "touch", CLAW: "claw" }[a.at] || "attack"} was poisoned!`);
            if (this.mres(m, "poison")) this.msg(`The poison doesn't seem to affect the ${n}.`);
            else if (!rn(10)) { this.msg("Your poison was deadly..."); tmp = m.hp; }
            else tmp += 6 + rn(10);
          }
          break;
        case "DRIN": {
          if (this.noHead(m)) { this.msg(`The ${n} doesn't seem harmed.`); tmp = 0; break; }
          const helm = (m.inv || []).find((it) => m.wears?.includes(it.uid) && it.def.slot === "head");
          if (helm && rn(8)) { this.msg(`The ${n}'s ${this.baseName(helm)} blocks your attack to its head.`); tmp = 0; break; }
          if (m.def.b === "ghost") { this.msg(`The ${n}'s brain is unharmed.`); tmp = 0; break; }
          this.msg(`You eat the ${n}'s brain!`);
          if (m.def.fx?.stone || m.def.fx?.passive === "stone") this.startStoning(`eating the brain of ${an(n)}`);
          p.nutrition += rnd(30);
          tmp += rnd(10);
          break;
        }
        case "STCK": if (!m.def.fx?.hold && !m.def.fx?.stick) p.grab = m.uid; break;
        case "WRAP":
          if (m.def.fx?.hold || m.def.fx?.stick) { tmp = 0; break; }
          if (!p.grab && !rn(10)) { this.msg(`You swing yourself around the ${n}!`); p.grab = m.uid; }
          else if (p.grab === m.uid) {
            if (this.level.liquid?.(p.x, p.y) && !m.def.fx?.swim && !m.def.fx?.sea && !m.def.fx?.fly) { this.msg(`You drown the ${n}...`); tmp = m.hp; }
            else if (a.at === "HUGS") this.msg(`The ${n} is being crushed.`);
          } else { tmp = 0; this.msg(`You brush against the ${n}.`); }
          break;
        case "PLYS": if (!(m.sleepT > 0) && !rn(3) && tmp < m.hp) { if (seen) this.msg(`The ${n} is frozen by you!`); m.sleepT = rnd(10); } break;
        case "SLEE": if (!m.asleep && !(m.sleepT > 0) && !this.mres(m, "sleep")) { if (seen) this.msg(`The ${n} is put to sleep by you!`); m.sleepT = rnd(10); } break;
        case "SLIM":
          if (!rn(4) && n !== "green slime" && !this.mres(m, "fire") && m.def.b !== "ghost" && !m.def.fx?.unique) {
            const slime = MONSTERS.find((d) => d.n === "green slime");
            if (slime) { this.msg(`You turn the ${n} into slime.`); m.def = slime; m.maxhp = Math.max(1, dice(slime.lv, 8)); m.hp = Math.min(m.hp, m.maxhp); this.emit({ t: "poly", who: m.uid }); }
            tmp = 0;
          }
          break;
        case "ENCH": break;
        case "SLOW": if (!m.slow) { m.slow = true; m.hasted = false; if (this.sees(m.x, m.y)) this.msg(`The ${n} slows down.`); } break;
        case "CONF": if (!(m.conf > 0)) { if (this.sees(m.x, m.y)) this.msg(`The ${n} looks confused.`); m.conf = 10 + rn(10); } break;
        default: tmp = 0;
      }
      // a thick hide takes the edge off claws; rings of increase damage add to them
      if (!weapon && ["KICK", "CLAW", "TUCH", "HUGS"].includes(a.at) && ["PHYS", "STUN", "LEGS", "WERE", "HEAL"].includes(a.ad)) {
        if (/dragon|xorn|golem|crocodile|mumak|baluchitherium|titanothere|mastodon/.test(n)) tmp = a.at === "KICK" ? 0 : Math.floor((tmp + 1) / 2);
        const inc = this.ringBonus("damage");
        if (inc > 0) tmp += inc; else if (tmp > 0) tmp = Math.max(1, tmp + inc);
      }
      if (m.def.n === "shade" && ["PHYS", "STUN", "LEGS", "WERE"].includes(a.ad)) tmp = 0;
      if (tmp > 0) this.hurtMonster(m, tmp, "killed");
      return dead();
    },
    // The one in your grip (u.ustuck, for a shape that holds): gone when it is dead or away,
    // let go when you move off.
    checkGrab(kind, args) {
      const p = this.p, m = this.level.monsters.find((o) => o.uid === p.grab && o.hp > 0);
      if (!m || !p.poly || cheb2(m, p) > 1) { p.grab = null; return; }
      if (kind === "move" && (p.x + args[0] !== m.x || p.y + args[1] !== m.y)) { this.msg(`You release the ${m.def.n}.`); p.grab = null; }
    },
    // steal_it(): one thing out of its pack.
    formSteal(m) {
      const it = (m.inv || [])[0];
      if (!it) return;
      m.inv = m.inv.filter((o) => o !== it);
      if (m.wield === it.uid) m.wield = null;
      if (m.wears?.includes(it.uid)) m.wears = m.wears.filter((u) => u !== it.uid);
      this.msg(`You steal: ${this.itemName(it, true)}.`, "good");
      if (!this.addToInv(it, true)) this.level.items.push({ x: this.p.x, y: this.p.y, item: it, dropped: true });
      this.emit({ t: "inv" });
    },
    // demonpet(): "Some hell-p has arrived!"
    demonPet(def) {
      const [at] = this.freeSpots(1, this.p.x, this.p.y);
      this.msg("Some hell-p has arrived!", "good");
      if (!at) return;
      const o = this.spawnMonster(def, ...at);
      if (!this.tame(o, false)) o.peaceful = true;
    },

    // explum(): a sphere or a light goes off against it.
    explum(m, a) {
      const n = m.def.n, tmp = dice(a.n, a.d);
      this.msg("You explode!");
      this.emit({ t: "burst", x: this.p.x, y: this.p.y, color: { FIRE: 0xff7030, COLD: 0x90d0ff, ELEC: 0xfff070 }[a.ad] || 0xffffff });
      if (a.ad === "BLND") {
        if (m.def.b !== "eye" && !this.noHead(m)) { this.msg(`The ${n} is blinded by your flash of light!`); m.blindT = Math.min(127, tmp); m.aware = false; }
      } else if (a.ad === "HALU") {
        if (!this.noHead(m) && !(m.blindT > 0)) { this.msg(`The ${n} is affected by your flash of light!`); m.conf = 10 + rn(10); }
      } else if (a.ad === "FIRE" || a.ad === "COLD" || a.ad === "ELEC") {
        if (!this.mres(m, { FIRE: "fire", COLD: "cold", ELEC: "shock" }[a.ad])) { this.msg(`The ${n} gets blasted!`); this.hurtMonster(m, tmp, "killed"); if (m.hp <= 0) return 2; }
        else this.msg(`The blast doesn't seem to affect the ${n}.`);
      }
      return 1;
    },

    // gulpum(): you swallow it. It is digested at once or let go after one round, since a
    // monster cannot fight from inside you.
    gulpum(m, a) {
      const p = this.p, n = m.def.n, me = p.poly.def, animal = !["vortex", "elemental", "light", "ghost"].includes(me.b) && me.n !== "fog cloud";
      let dam = dice(a.n, a.d);
      // engulf_target(): nothing huge, nothing bigger than you unless you are a whirlwind
      const whirly = me.b === "vortex" || me.n === "air elemental";
      if (msize(m.def) >= 4 || (msize(me) < msize(m.def) && !whirly)) return 0;
      if (p.nutrition >= 1500 || p.engulfed) return 0;
      const stony = !!(m.def.fx?.stone || m.def.fx?.passive === "stone");
      if (stony && !this.stoneProof()) {
        this.msg(`You englut the ${n}.`, "bad");
        this.startStoning(`swallowing ${an(n)} whole`);
        return 1;
      }
      this.msg(`You engulf the ${n}!`);
      switch (a.ad) {
        case "DGST": {
          if (/^Rider of/.test(n)) { this.msg("Unfortunately, digesting any of it is fatal.", "bad"); this.die(`unwisely tried to eat ${n}`); return 0; }
          if (this.has("slowdigest")) { dam = 0; break; }
          m.noCorpse = true;
          this.hurtMonster(m, m.hp + 999, "killed");
          if (m.hp > 0) { this.msg("You hurriedly regurgitate the sizzling in your stomach."); return 1; }
          const turns = 1 + Math.floor(msize(m.def) * 1.5);
          if (!m.def.fx?.nocorpse) {
            p.nutrition += Math.floor((this.corpseNutrition?.(m.def) ?? 50 + m.def.lv * 30) / 2);
            this.msg(`You digest the ${n}.`);
            p.para += turns;
            this.msg(`You totally digest the ${n}.`);
          } else this.msg(`You totally digest the ${n}.`);
          return 2;
        }
        case "PHYS":
          if (me.n === "fog cloud") { this.msg(`The ${n} is laden with your moisture.`); if (m.def.fx?.swim || m.def.fx?.sea) { dam = 0; this.msg(`The ${n} seems unharmed.`); } }
          else this.msg(`The ${n} is pummeled with your debris!`);
          break;
        case "ACID": this.msg(`The ${n} is covered with your goo!`); if (this.mres(m, "acid")) { this.msg(`It seems harmless to the ${n}.`); dam = 0; } break;
        case "BLND": if (!this.noHead(m)) { if (!(m.blindT > 0)) this.msg(`The ${n} can't see in there!`); m.blindT = Math.min(127, (m.blindT || 0) + dam); m.aware = false; } dam = 0; break;
        case "ELEC": if (rn(2)) { this.msg(`The air around the ${n} crackles with electricity.`); if (this.mres(m, "shock")) { this.msg(`The ${n} seems unhurt.`); dam = 0; } } else dam = 0; break;
        case "COLD": if (rn(2)) { if (this.mres(m, "cold")) { this.msg(`The ${n} seems mildly chilly.`); dam = 0; } else this.msg(`The ${n} is freezing to death!`); } else dam = 0; break;
        case "FIRE": if (rn(2)) { if (this.mres(m, "fire")) { this.msg(`The ${n} seems mildly hot.`); dam = 0; } else this.msg(`The ${n} is burning to a crisp!`); } else dam = 0; break;
        default: dam = 0;
      }
      if (dam > 0) this.hurtMonster(m, dam, "killed");
      if (m.hp <= 0) return 2;
      this.msg(`You ${animal ? "regurgitate" : "expel"} the ${n}!`);
      if (this.has("slowdigest") || animal) this.msg(`Obviously, you didn't like the ${n}'s taste.`);
      return 0;
    },

    // ------------------------------------------------- the #monster command ----
    // dospit(): venom, at the first thing in its way.
    formSpit(dir, a) {
      const p = this.p, L = this.level;
      let x = p.x, y = p.y, m = null;
      const path = [];
      for (let i = 0; i < 8 && !m; i++) {
        x += dir[0]; y += dir[1];
        if (!L.in(x, y) || !L.pass?.(x, y) && !L.open(x, y) || L.closedDoor(x, y)) break;
        path.push([x, y]);
        m = L.monsterAt(x, y);
      }
      this.msg("You spit venom!");
      this.emit({ t: "ray", kind: "acid", from: [p.x, p.y], path });
      this.attacked?.();
      if (!m) return true;
      m.asleep = false; m.aware = true;
      if (m.peaceful) this.provoke(m);
      const tmp = -1 + this.Luck + this.mac(m) + this.ringBonus("accuracy") + p.poly.def.lv + this.hitBonus();
      if (tmp < rnd(20)) { this.msg(`The splash of venom misses the ${m.def.n}.`); return true; }
      if (a.ad === "BLND" || a.ad === "DRST") {
        if (!this.noHead(m)) { this.msg(`The venom blinds the ${m.def.n}${m.blindT > 0 ? " further" : ""}!`); m.blindT = Math.min(127, (m.blindT || 0) + 21 + rn(25)); m.aware = false; }
        else this.msg("Splash!");
      } else if (this.mres(m, "acid")) this.msg(`Your venom hits the ${m.def.n} harmlessly.`);
      else { this.msg(`Your venom burns the ${m.def.n}!`); this.hurtMonster(m, rnd(6), "killed"); }
      return true;
    },
    // dogaze(): every monster you can see, that can see you.
    formGaze(a) {
      const p = this.p, L = this.level;
      if (p.blind > 0) { this.msg("You can't see anything to gaze at."); return false; }
      if (p.tmp?.halluc > 0) { this.msg("You can't gaze at anything you can recognize."); return false; }
      if ((p.pw ?? 0) < 15) { this.msg("You lack the energy to use your special gaze!"); return false; }
      p.pw -= 15;
      let looked = 0;
      for (const m of [...L.monsters]) {
        if (m.hp <= 0 || !this.sees(m.x, m.y) || (m.invis && !this.has("seeinv")) || m.mimic) continue;
        looked++;
        if (this.has("invis") && !m.def.fx?.seeinv) { this.msg(`The ${m.def.n} seems not to notice your gaze.`); continue; }
        if (m.tame) { this.msg(`You avoid gazing at the ${m.def.n}.`); continue; }
        if (m.peaceful) continue;           // "Really attack?" No.
        m.aware = true;
        if (m.asleep || m.sleepT > 0 || m.blindT > 0 || this.noHead(m)) { looked--; continue; }
        if (a.ad === "CONF") {
          this.msg(m.conf > 0 ? `The ${m.def.n} is getting more and more confused.` : `Your gaze confuses the ${m.def.n}!`);
          m.conf = Math.max(m.conf || 0, 10 + rn(10));
        } else if (a.ad === "FIRE") {
          let dmg = dice(2, 6);
          this.msg(`You attack the ${m.def.n} with a fiery gaze!`);
          if (this.mres(m, "fire")) { this.msg(`The fire doesn't burn the ${m.def.n}!`); dmg = 0; }
          if (dmg) this.hurtMonster(m, dmg, "killed");
        }
        if (m.hp <= 0) continue;
        if (m.def.n === "floating eye" && !m.cancelled) {
          if (this.has("freeaction")) this.msg("You stiffen momentarily under the floating eye's gaze.");
          else { this.msg("You are frozen by the floating eye's gaze!", "bad"); p.para += p.lvl > 6 || rn(4) ? dice(this.monLevel(m) + 1, 70) : 200; return true; }
        }
        if (m.def.fx?.gaze === "stone" && !m.cancelled) {
          this.msg(`Gazing at the awake ${m.def.n} is not a very good idea.`, "bad");
          if (!this.stoneProof()) { this.msg("You turn to stone..."); this.die("deliberately meeting Medusa's gaze"); return true; }
        }
      }
      if (!looked) this.msg("You gaze at no place in particular.");
      return true;
    },
    // domindblast()
    formMindBlast() {
      const p = this.p;
      if ((p.pw ?? 0) < 10) { this.msg("You concentrate but lack the energy to maintain doing so."); return false; }
      p.pw -= 10;
      this.msg("You concentrate.");
      this.msg("A wave of psychic energy pours out.");
      for (const m of [...this.level.monsters]) {
        if (m.hp <= 0 || m.peaceful || m.tame) continue;
        if ((m.x - p.x) ** 2 + (m.y - p.y) ** 2 > 64) continue;
        const tele = /mind flayer|floating eye/.test(m.def.n), sen = tele && m.blindT > 0;
        if (sen || (tele && rn(2)) || !rn(10)) {
          this.msg(`You lock in on the ${m.def.n}'s ${sen ? "telepathy" : tele ? "latent telepathy" : "mind"}.`);
          this.hurtMonster(m, rnd(15), "killed");
        }
      }
      return true;
    },
    // A gremlin in a fountain (split_mon, cloneu).
    formMultiply() {
      const p = this.p, f = this.fountainAt(p.x, p.y);
      if (!f) { this.msg("There is no fountain here."); return false; }
      if (p.hp <= 1) return true;
      const [at] = this.freeSpots(1, p.x, p.y);
      if (!at) return true;
      const m = this.spawnMonster(p.poly.def, ...at);
      m.maxhp = p.maxhp; m.hp = Math.max(1, Math.floor(p.hp / 2)); p.hp -= m.hp;
      if (!this.tame(m, false)) m.peaceful = true;
      this.msg("You multiply!");
      this.dryUp(f);
      return true;
    },
    // A vampire's own shapes (dopoly()).
    formShift() {
      const me = this.p.poly.def, names = ["fog cloud", "vampire bat"].concat(me.n === "vampire" ? [] : ["wolf"]);
      const name = pick(names), def = MONSTERS.find((d) => d.n === name);
      if (!def) return false;
      this.polymon(def);
      if (this.p.poly?.def === def) this.msg(`You transform into ${an(def.n)}.`);
      return true;
    },
  });
}
const cheb2 = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
