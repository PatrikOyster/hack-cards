// Polymorph and lycanthropy, after NetHack's polyself.c (polyself, polymon, newman,
// rehumanize, break_armor, dobreathe, dosummon) and were.c (you_were, you_unwere).
//
// p.poly = { def, t, ownHp, ownMax, lvl0, skin } while you wear another shape: the shape's
// hit points are p.hp and p.maxhp, your own wait in ownHp and ownMax. At 0 hit points, or
// when the time runs out, you are yourself again. p.were names the beast a lycanthrope turns
// into.
import { MONSTERS, CORPSE_FX, XP_LEVELS, ATTRS, rn, rnd, dice, pick } from "./data.js";
import { noHands, msize } from "./kick.js";

const an = (s) => (/^[aeiou]/i.test(s) ? "an " : "a ") + s;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
// polyok(): no humans, no were-creatures, nothing there is only one of.
const NOPOLY = /^(human|elf|shopkeeper|guard|prisoner|Oracle|priest|high priest|watchman|watch captain|nurse|doppelganger|were\w+|long worm tail)$/;
const WERE_HELP = { werejackal: "jackal", wererat: "rat", werewolf: "wolf" };
// were_summon(): what answers each kind's call
const wereKin = (n) => (n === "wererat" ? (rn(3) ? "sewer rat" : rn(3) ? "giant rat" : "wererat") : n === "werejackal" ? (rn(7) ? "jackal" : rn(3) ? "coyote" : "werejackal") : rn(5) ? "wolf" : rn(2) ? "warg" : "winter wolf");

export function installPoly(Game) {
  Object.assign(Game.prototype, {
    polyOk(d) { return !!d && !d.fx?.unique && !d.nogen && !NOPOLY.test(d.n) && !d.fx?.sea; },
    heroForm() { return this.p.poly?.def || null; },
    polyIs(name) { return this.p.poly?.def.n === name; },
    heroSize() { const f = this.heroForm(); return f ? msize(f) : 2; },
    flying() { return !!this.heroForm()?.fx?.fly; },
    // What your shape lets you do without: a red dragon does not burn.
    formHas(effect) {
      const d = this.heroForm();
      if (!d) return false;
      const fx = d.fx || {}, el = { fire: "fireres", cold: "coldres", shock: "shockres", lightning: "shockres", sleep: "sleepres", poison: "poisonres", acid: "acidres", disint: "disintres" };
      if (el[fx.el] === effect || el[fx.breath] === effect || el[fx.passive] === effect) return true;
      if (effect === "poisonres" && fx.poison) return true;
      if (effect === "regen") return !!fx.regen;
      if (effect === "seeinv") return !!fx.seeinv;
      if (effect === "breathing") return !!fx.swim || d.b === "vortex" || d.b === "elemental" || d.b === "ghost";
      return CORPSE_FX[d.n]?.gift?.[0] === effect;
    },
    stoneProof() { const d = this.heroForm(); return !!d && (!!d.fx?.stone || d.fx?.passive === "stone" || /golem|gargoyle|xorn/.test(d.n)); },
    // night(), as the lycanthrope's hour: from ten in the evening to six in the morning.
    night() { const h = Game.clock().getHours(); return h < 6 || h > 21; },

    // polyself(): a change comes over you.
    polyself(o = {}) {
      const p = this.p;
      if (this.has("unchanging")) { this.msg("You feel a little strange."); return false; }
      const control = this.has("polycontrol");
      const scales = this.gear.body && /dragon scale/.test(this.gear.body.def.id) ? MONSTERS.find((d) => d.n === this.gear.body.def.id.replace(/ scale mail| scales/, "")) : null;
      if (!control && !scales && !o.were) {
        if (rn(20) > this.stat("con")) {
          this.msg("You shudder for a moment.", "bad");
          this.hurtPlayer(rnd(30), "a system shock");
          return true;
        }
      }
      if (control && !o.def) {
        if (this.interactive && !this.autoplay) { this.pendingPoly = { tries: 0 }; this.emit({ t: "hud" }); return true; }
        return this.polymon(pick(this.polyOptions()));
      }
      if (scales && !o.def) {
        this.msg("You merge with your scaly armor.");
        return this.polymon(scales, { skin: this.gear.body.uid });
      }
      if (o.def) return this.polymon(o.def);
      let def = null;
      for (let i = 0; i < 200 && !def; i++) { const d = pick(MONSTERS); if (this.polyOk(d)) def = d; }
      if (!def || !rn(5)) { this.newman(); return true; }
      return this.polymon(def);
    },
    // The few strongest shapes, for the one who may choose.
    polyOptions() {
      return MONSTERS.filter((d) => this.polyOk(d) && d.sp > 0).sort((a, b) => Game.difficulty(b) - Game.difficulty(a)).slice(0, 8);
    },
    // "Become what kind of monster?" False to ask again; five bad answers and chance decides.
    choosePoly(text) {
      const p = this.p, ask = this.pendingPoly;
      if (!ask) return true;
      const t = String(text || "").trim().toLowerCase().replace(/^(an?|the)\s+/, "");
      let def = t ? MONSTERS.find((d) => d.n.toLowerCase() === t) || MONSTERS.find((d) => d.n.toLowerCase() === t.replace(/s$/, "")) : null;
      if (t && (!def || !this.polyOk(def))) {
        if (def && def.n === this.char.race) { this.pendingPoly = null; this.newman(); return true; }
        if (++ask.tries < 5) { ask.note = def ? "You cannot polymorph into that." : "I've never heard of such monsters."; return false; }
        def = null;
      }
      this.pendingPoly = null;
      if (!def) {
        for (let i = 0; i < 200 && !def; i++) { const d = pick(MONSTERS); if (this.polyOk(d)) def = d; }
        if (!def) { this.newman(); return true; }
      }
      this.polymon(def);
      if (p.hp > 0) this.endTurn?.();
      return true;
    },

    // polymon(): you take the shape.
    polymon(def, o = {}) {
      const p = this.p;
      if (this.genocided?.has(def.n)) { this.msg(`You feel rather ${def.n}-ish.`); return false; }
      const was = p.poly;
      const own = was ? { ownHp: was.ownHp, ownMax: was.ownMax, lvl0: was.lvl0 } : { ownHp: p.hp, ownMax: p.maxhp, lvl0: p.lvl };
      if (p.engulfed) this.expel(this.engulfer() || { uid: p.engulfed, def: { n: "monster" } }, true);
      this.msg(`You turn into ${an(def.n)}!`, was?.def === def ? undefined : "good");
      let t = 500 + rn(500);
      if (def.lv > p.lvl) t = Math.floor((t * p.lvl) / def.lv);
      const hp = this.formHp(def);
      p.poly = { def, t: Math.max(1, t), ...own, ownStr: was ? was.ownStr : p.attr.str, skin: o.skin || null };
      p.hp = p.maxhp = hp;
      p.grab = null;
      // strongmonst(): a giant's body has a giant's strength (18/100)
      if (this.formStrong(def)) p.attr.str = 25;
      // what has no stone in it cannot stay half turned to it; what is stone already does not mind
      if (p.stoned && this.stoneProof()) { p.stoned = 0; this.msg("You no longer seem to be petrifying."); }
      if (p.steed && (noHands(def) || msize(def) !== 2)) { this.msg("You can no longer ride your steed."); this.dismount?.(false); }
      if (p.trapped && (def.fx?.fly || msize(def) >= 4)) { p.trapped = 0; }
      if (p.held) p.held = null;
      this.breakArmor(def);
      this.emit({ t: "gear" });
      this.emit({ t: "glow", color: 0x60e0a0 });
      this.updateFOV();
      if (this.interactive) this.formHints(def);
      return true;
    },

    // break_armor(): what the new body bursts, slips out of or cannot hold.
    breakArmor(def) {
      const p = this.p, g = this.gear, size = msize(def), handless = noHands(def) || size === 0;
      const humanoid = def.b === "humanoid";
      const bursts = size >= 3 || (size === 2 && !humanoid);
      const slips = size <= 1 || def.b === "vortex" || def.b === "ghost" || def.b === "elemental" || def.b === "light";
      const off = (it) => { this.unwearSilently(it); };
      const gone = (it) => { off(it); this.inv = this.inv.filter((o) => o !== it); };
      const fall = (it) => { gone(it); this.level.items.push({ x: p.x, y: p.y, item: it, dropped: true }); };
      if (bursts) {
        if (g.body && g.body.uid !== p.poly?.skin) { this.msg("You break out of your armor!", "bad"); gone(g.body); }
        if (g.cloak) { this.msg(`Your ${this.baseName(g.cloak)} tears apart!`, "bad"); gone(g.cloak); }
        if (g.shirt) { this.msg("Your shirt rips to shreds!", "bad"); gone(g.shirt); }
      } else if (slips) {
        if (g.body && g.body.uid !== p.poly?.skin) { this.msg("Your armor falls around you!"); fall(g.body); }
        if (g.cloak) { this.msg(`You shrink out of your ${this.baseName(g.cloak)}!`); fall(g.cloak); }
        if (g.shirt) { this.msg("You become much too small for your shirt!"); fall(g.shirt); }
      }
      if (handless) {
        if (g.gloves) { this.msg("You drop your gloves!"); fall(g.gloves); }
        if (g.shield) { this.msg(g.shield.def.cat === "weapon" ? "You find you must drop your second weapon!" : "You can no longer hold your shield!"); fall(g.shield); }
        if (g.head) { this.msg("Your helmet falls to the floor!"); fall(g.head); }
        if (g.weapon) { this.msg("You find you must drop your weapon!"); fall(g.weapon); }
      }
      if ((handless || /^(snake|worm)$/.test(def.b)) && g.boots) { this.msg(`Your boots ${size >= 3 ? "are pushed from" : "slip off"} your feet!`); fall(g.boots); }
      this.emit({ t: "floor" });
    },
    // canwearobj() and the wield check, for the shape you are in. A reason, or null.
    formRefuses(it, slot) {
      const def = this.heroForm();
      if (!def) return null;
      const size = msize(def), handless = noHands(def) || size === 0, c = it.def.cat;
      if (slot === "weapon" || (slot === "shield" && c === "weapon")) return handless ? "Don't be ridiculous!" : null;
      // doputon(): a ring needs a limb to sit on
      if (c === "ring") return this.formBody().nolimbs ? "You cannot make the ring stick to your body." : null;
      if (c !== "armor") return null;
      if (handless) return "Don't even bother.";
      if ((slot === "body" || slot === "cloak" || slot === "shirt") && (size >= 3 || size <= 1 || def.b !== "humanoid")) return `The ${this.baseName(it)} will not fit on your body.`;
      if (slot === "boots" && /^(snake|worm)$/.test(def.b)) return "You have no feet...";
      return null;
    },

    // The body you wear, as NetHack's mondata.h sorts them.
    formBody() {
      const d = this.heroForm();
      if (!d) return null;
      const size = msize(d), nohands = noHands(d);
      return {
        d, size, nohands, tiny: size === 0, cantwield: nohands || size === 0,
        notake: ["fungus", "light"].includes(d.b) || /jelly|piercer/.test(d.n),
        nolimbs: ["snake", "worm", "blob", "fungus", "vortex", "eye", "light", "cube"].includes(d.b),
        amorphous: ["blob", "cube"].includes(d.b) || d.n === "fog cloud" || /pudding|ooze|slime/.test(d.n),
        silent: ["insect", "blob", "cube", "fungus", "worm", "spider", "light", "eye", "vortex", "mimic", "elemental", "lizard"].includes(d.b),
      };
    },
    // What that body cannot do, in NetHack's words (null: go ahead). Zapping a wand, reading,
    // drinking and eating take no hands there, and none here.
    formBlocks(kind, args = []) {
      const f = this.formBody();
      if (!f) return null;
      switch (kind) {
        case "throw":
          if (f.notake) return "You are physically incapable of throwing or shooting anything.";
          return f.nohands ? "You can't throw or shoot without hands." : null;
        case "pickUp": return f.notake ? "You are physically incapable of picking anything up." : null;
        case "close": return f.nohands ? "You can't close anything -- you have no hands!" : f.tiny ? "You're too small to push the door closed." : null;
        case "openBox": return f.nohands ? "You have no hands!" : null;
        case "untrap": return f.nohands || !f.d.sp ? "And just how do you expect to do that?" : null;
        case "engrave": return f.cantwield ? "You can't even hold anything!" : null;
        case "castSpell": return f.silent ? "You are unable to chant the incantation." : null;
        case "ride": return f.d.b !== "humanoid" || f.size !== 2 ? "You won't fit on a saddle." : null;
        case "use": {
          const it = this.inv.find((i) => i.uid === args[0]), d = it?.def;
          if (!d) return null;
          if (d.bag || d.id === "stethoscope" || d.id === "saddle") return f.nohands ? "You have no hands!" : null;
          if (["skeleton key", "lock pick", "credit card"].includes(d.id)) return f.nohands ? `You can't hold the ${d.name} -- you have no hands!` : null;
          if (d.id === "pick-axe") return f.cantwield ? "You can't hold it strongly enough." : null;
          if (d.id === "magic marker") return f.nohands ? "You need hands to be able to write!" : null;
          if (d.id === "tin") return f.cantwield ? "You cannot handle the tin properly to open it." : null;
          return null;
        }
      }
      return null;
    },
    // A shut door, for one in a body not its own (test_move, doopen_indir). True if dealt with.
    formAtDoor(nx, ny) {
      const f = this.formBody(), p = this.p;
      if (!f) return false;
      if (f.amorphous) {
        // can_ooze(): under the door, if you carry nothing
        if (!this.inv.length && !p.gold) {
          this.msg("You ooze under the door.");
          this.emit({ t: "move", who: "P", from: [p.x, p.y], to: [nx, ny] });
          p.x = nx; p.y = ny;
          this.arrive();
          return "moved";
        }
        this.msg("You try to ooze under the door, but can't squeeze your possessions through.");
      }
      if (f.nohands) { this.msg("You can't open anything -- you have no hands!"); return "no"; }
      if (f.tiny) { this.msg("You're too small to pull the door open."); return "no"; }
      return false;
    },

    // rehumanize(): you are yourself again.
    rehumanize(silent = false) {
      const p = this.p, was = p.poly;
      if (!was) return;
      p.poly = null;
      p.grab = null;
      if (was.ownStr != null) p.attr.str = was.ownStr;
      if (!silent) this.msg(`You return to ${this.char.race === "human" ? "human" : this.raceAdj()} form!`);
      p.maxhp = was.ownMax + Math.max(0, p.lvl - was.lvl0) * rnd(8);
      p.hp = Math.max(1, Math.min(p.maxhp, was.ownHp));
      if (was.skin) this.msg("Your skin returns to its original form.");
      if (p.engulfed) this.engulfer();
      this.emit({ t: "gear" });
      this.updateFOV();
    },
    raceAdj() { return { elf: "elven", dwarf: "dwarven", gnome: "gnomish", orc: "orcish" }[this.char.race] || this.char.race; },

    // newman(): the same kind of creature, but not the same one.
    newman() {
      const p = this.p, c = this.char;
      if (p.poly) this.rehumanize(true);
      const oldLvl = p.lvl, oldMax = p.maxhp, oldPw = p.maxpw ?? 0;
      let lvl = oldLvl + rn(5) - 2;
      const dead = () => { this.msg("Your new form doesn't seem healthy enough to survive.", "bad"); this.die("an unsuccessful polymorph"); };
      if (lvl < 1) return dead();
      lvl = Math.min(30, lvl);
      p.lvl = lvl;
      p.xp = lvl > 1 ? XP_LEVELS[lvl - 1] : 0;
      if (!rn(10)) c.gender = c.gender === "f" ? "m" : "f";
      p.maxhp = Math.floor(((oldMax - 10) * lvl) / oldLvl) + 10 + (9 - rn(19));
      p.hp = Math.floor((p.hp * p.maxhp) / Math.max(1, oldMax));
      if (p.maxpw != null) {
        p.maxpw = Math.max(0, Math.floor((oldPw * lvl) / oldLvl) + 9 - rn(19));
        p.pw = oldPw ? Math.floor((p.pw * p.maxpw) / oldPw) : p.maxpw;
      }
      // redist_attr(): everything but your wits shifts a little
      for (const [k] of ATTRS) {
        if (k === "int" || k === "wis") continue;
        p.attr[k] = Math.max(3, Math.min(this.attrMax?.(k) ?? 18, p.attr[k] + rn(5) - 2));
      }
      p.nutrition = 500 + rn(500);
      p.sick = 0; p.stoned = 0;
      if (p.hp <= 0 || p.maxhp <= 0) {
        if (this.has("polycontrol")) { p.hp = Math.max(1, p.hp); p.maxhp = Math.max(1, p.maxhp); }
        else return dead();
      }
      this.msg(`You feel like a new ${c.race === "human" ? (c.gender === "f" ? "woman" : "man") : c.race}!`, "good");
      this.emit({ t: "gear" });
      this.emit({ t: "glow", color: 0x60e0a0 });
    },

    // Once a turn: the shape wears off, the ring of polymorph stirs, the beast in you wakes.
    polyTick() {
      const p = this.p;
      if (this.over) return;
      if (p.poly) {
        if (--p.poly.t <= 0) {
          if (this.has("unchanging")) p.poly.t = rnd(100 * p.poly.def.lv + 1);
          else this.rehumanize();
        }
      } else if (p.were && !rn(80 - (this.night() ? 20 : 0))) this.youWere();
      if (this.has("polymorph") && !this.pendingPoly && !rn(100)) this.polyself();
    },

    // you_were(): the beast comes out. One with polymorph control is asked first.
    youWere() {
      const p = this.p, def = MONSTERS.find((d) => d.n === p.were);
      if (!def || this.has("unchanging") || this.polyIs(p.were)) return;
      if (this.has("polycontrol") && !(p.stun > 0) && !(p.para > 0)) {
        if (this.interactive && !this.autoplay) this.pendingAsk = { kind: "were", q: `Do you want to change into ${an(WERE_HELP[p.were])}?` };
        return;                              // the bot says no
      }
      this.polymon(def);
    },
    // The answer to a yes-or-no question (paranoid_query).
    answerAsk(yes) {
      const ask = this.pendingAsk, p = this.p;
      if (ask?.kind === "vault") { this.answerGuard(""); return; }   // no words: you say nothing
      this.pendingAsk = null;
      if (!ask) return;
      if (ask.kind === "were" && yes) { const def = MONSTERS.find((d) => d.n === p.were); if (def && !p.poly) this.polymon(def); }
      if (ask.kind === "unwere" && !yes && p.poly) this.rehumanize();
      this.emit({ t: "hud" });
    },

    // were_change(): once a turn a were-creature may turn, by night and by the moon.
    wereChange(m) {
      const d = m.def;
      if (!d.alt || m.cancelled) return;
      if (d.b === "humanoid") {
        const full = this.sky?.moon === 4;
        if (rn(this.night() ? (full ? 3 : 30) : (full ? 10 : 50))) return;
        this.newWere(m);
        if (!this.sees(m.x, m.y) && m.def.n !== "wererat") this.msg(`You hear a ${WERE_HELP[m.def.n]} howling at the moon.`);
      } else if (!rn(30)) this.newWere(m);
    },
    // new_were(): into the other shape, a quarter of its wounds closing as it turns.
    newWere(m) {
      const to = m.def.alt, L = this.level;
      if (!to) return;
      const seen = this.sees(m.x, m.y) && !(m.invis && !this.has("seeinv"));
      if (seen) this.msg(`The ${m.def.n} changes into a ${to.b === "humanoid" ? "human" : WERE_HELP[to.n]}.`);
      m.def = to;
      m.hp += Math.floor((m.maxhp - m.hp) / 4);
      if (to.b !== "humanoid") {
        // mon_break_armor() and possibly_unwield(): a beast holds and wears nothing
        const off = (m.inv || []).filter((it) => it.uid === m.wield || (m.wears || []).includes(it.uid));
        for (const it of off) {
          m.inv = m.inv.filter((o) => o !== it);
          if (seen) this.msg(`The ${to.n} drops ${this.itemName(it, true)}.`);
          L.items.push({ x: m.x, y: m.y, item: it, dropped: true });
        }
        m.wield = null; m.wears = [];
        if (off.length) this.emit({ t: "floor" });
      } else this.monsterDresses(m);
      this.emit({ t: "map" });
    },
    // The lycanthrope's part of mattacku(): next to you it may turn, and may call for help.
    wereAttack(m) {
      if (!m.def.alt || m.cancelled) return;
      if (m.def.b === "humanoid" ? !rn(5 - (this.night() ? 2 : 0)) : !rn(30)) this.newWere(m);
      if (rn(10)) return;
      const seen = this.sees(m.x, m.y), n = m.def.n;
      if (seen) this.msg(`The ${n} summons help!`, "bad");
      const got = this.wereSummon(n, false);
      if (seen) { if (!got.total) this.msg("But none comes."); else if (!got.seen) this.msg("You feel hemmed in."); }
      else if (got.total) this.msg(got.seen ? `${got.seen > 1 ? "Some" : "A"} ${WERE_HELP[n]}${got.seen > 1 ? "s appear" : " appears"}!` : "You feel hemmed in.");
    },
    // were_summon(): one to five of its kin, next to you. Yours come tame.
    wereSummon(name, yours) {
      const p = this.p, got = { total: 0, seen: 0 };
      for (let i = rnd(5); i > 0; i--) {
        const kin = MONSTERS.find((d) => d.n === wereKin(name));
        if (!kin || this.genocided?.has(kin.n)) continue;
        const [at] = this.freeSpots(1, p.x, p.y);
        if (!at) break;
        const o = this.spawnMonster(kin, ...at);
        o.aware = true;
        if (yours && !this.tame(o, false)) o.peaceful = true;
        got.total++;
        if (this.sees(o.x, o.y)) got.seen++;
      }
      return got;
    },
    catchLycanthropy(name, silent = false) {
      const p = this.p;
      if (p.were || !WERE_HELP[name]) return false;
      p.were = name;
      if (!silent) this.msg("You feel feverish.", "bad");
      return true;
    },
    cureLycanthropy() {
      const p = this.p;
      if (!p.were) return false;
      this.msg("You feel purified.", "good");
      const beast = this.polyIs(p.were);
      p.were = null;
      // you_unwere(): one who controls the change may stay as it is
      if (beast && !this.has("unchanging")) {
        if (this.has("polycontrol") && this.interactive && !this.autoplay && !(p.stun > 0)) this.pendingAsk = { kind: "unwere", q: "Remain in beast form?" };
        else this.rehumanize();
      }
      return true;
    },

    // What your own blow does on top of its damage, in a shape with teeth of its own.
    formHit(m) {
      const def = this.heroForm(), fx = def?.fx || {};
      if (!def || m.hp <= 0) return 0;
      if ((fx.stone || fx.passive === "stone") && !m.def.fx?.stone && m.def.fx?.passive !== "stone" && !/golem|gargoyle|xorn|Medusa/.test(m.def.n)) { this.stoneMonster(m, true); return 0; }
      let extra = 0;
      if (fx.el && def.lv >= 2) extra += rnd(Math.min(6, def.lv));
      if (fx.poison && !m.def.fx?.poison && !rn(4)) { this.msg(`Your poison seeps into the ${m.def.n}.`); extra += rnd(6); }
      return extra;
    },

    // #monster (domonability): breathe, spit, gaze, call your kin, and the rest, in NetHack's order.
    monsterPower(dir) {
      const p = this.p, def = this.heroForm();
      if (!def) { this.msg("You don't have a special ability in your normal form!"); return false; }
      const fx = def.fx || {}, list = this.formAttacks() || [];
      const spit = list.find((a) => a.at === "SPIT"), gaze = list.find((a) => a.at === "GAZE");
      if (fx.breath) {
        if (!dir) return false;
        if ((p.pw ?? 0) < 15) { this.msg("You don't have enough energy to breathe!"); return false; }
        p.pw -= 15;
        const what = { lightning: "lightning", disint: "a disintegration blast", magic: "magic missiles", acid: "acid", poison: "poison gas", sleep: "sleep gas" }[fx.breath] || fx.breath;
        this.msg(`You breathe ${what}!`);
        this.ray(p, dir, fx.breath, "P");
        return true;
      }
      if (spit) return dir ? this.formSpit(dir, spit) : false;
      if (gaze) return this.formGaze(gaze);
      if (WERE_HELP[def.n]) {
        if ((p.pw ?? 0) < 10) { this.msg("You lack the energy to send forth a call for help!"); return false; }
        p.pw -= 10;
        this.msg("You call upon your brethren for help!");
        if (!this.wereSummon(def.n, true).total) this.msg("But none arrive.");
        return true;
      }
      if (/mind flayer/.test(def.n)) return this.formMindBlast();
      if (def.n === "gremlin") return this.formMultiply();
      if (/unicorn/.test(def.n)) { this.unicornHorn({ buc: "u", def: { id: "unicorn horn", name: "unicorn horn" } }); return true; }
      if (def.n === "shrieker") {
        this.msg("You shriek.");
        for (const m of this.level.monsters) if (!m.tame) { m.asleep = false; m.sleepT = 0; m.aware = true; }
        return true;
      }
      if (/^vampire/.test(def.n) || def.n === "Vlad the Impaler") return this.formShift();
      this.msg("Any special ability you may have is purely reflexive.");
      return false;
    },
    needsDirPower() { const d = this.heroForm(); return !!d?.fx?.breath || !!(this.formAttacks() || []).some((a) => a.at === "SPIT"); },
  });
}
