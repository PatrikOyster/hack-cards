// Spellbooks, spell memory, power (Pw) and casting, after NetHack's spell.c.
import { ITEM, MONSTERS, SPELL_ROLE, ENERGY_ROLE, ENERGY_RACE, rn, rnd, dice, pick } from "./data.js";

export const KEEN = 20000; // turns a spell stays in memory
const EMERGENCY = new Set(["healing", "extra healing", "cure blindness", "cure sickness", "restore ability", "remove curse"]);
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// spells that work like a wand zapped in that direction
const AS_WAND = {
  "force bolt": "wand of striking", "magic missile": "wand of magic missile", "cone of cold": "wand of cold", fireball: "wand of fire", "finger of death": "wand of death",
  sleep: "wand of sleep", "slow monster": "wand of slow monster", "turn undead": "wand of undead turning", "teleport away": "wand of teleportation",
  knock: "wand of opening", "wizard lock": "wand of locking", dig: "wand of digging", polymorph: "wand of polymorph", cancellation: "wand of cancellation",
};

export function installSpells(Game) {
  Object.assign(Game.prototype, {
    // ------------------------------------------------------------ power ----
    initEnergy() {
      const p = this.p, r = ENERGY_ROLE[this.char.role] || [1, 0, 0, 1, 0, 1, 10], c = ENERGY_RACE[this.char.race] || [1, 2, 2];
      p.maxpw = r[0] + c[0] + (r[1] ? rnd(r[1]) : 0);
      p.pw = p.maxpw; p.spells = {}; p.spellProt = 0; p.spellProtT = 0;
    },
    // What starting spellbooks teach is known from the first turn.
    initSpells() {
      for (const it of this.inv) if (it.def.spell) { this.p.spells[it.def.spell] = { know: KEEN }; it.studied = 1; }
    },
    // NetHack's newpw(): Wisdom and role decide how much power a level brings.
    gainEnergyLevel() {
      const p = this.p, role = this.char.role, r = ENERGY_ROLE[role] || [1, 0, 0, 1, 0, 1, 10], c = ENERGY_RACE[this.char.race] || [1, 2, 2];
      const lo = p.lvl < r[6];
      const enrnd = Math.floor(this.stat("wis") / 2) + (lo ? r[3] : r[5]), enfix = (lo ? r[2] : r[4]) + (lo ? c[1] : c[2]);
      let en = rn(Math.max(1, enrnd)) + enfix;
      if (role === "priest" || role === "wizard") en *= 2;
      else if (role === "healer") en = Math.floor((en * 3) / 2);
      else if (role === "barbarian" || role === "valkyrie") en = Math.floor((en * 3) / 4);
      en = Math.max(1, en);
      p.maxpw = (p.maxpw || 0) + en; p.pw = (p.pw || 0) + en;
    },
    loseEnergyLevel() { const p = this.p, n = Math.min(p.maxpw || 0, rnd(4)); p.maxpw -= n; p.pw = Math.min(p.pw, p.maxpw); },
    // Called every turn: power trickles back, spells fade from memory, the golden haze thins.
    regenEnergy(load) {
      const p = this.p;
      if (p.spells) for (const s of Object.values(p.spells)) if (s.know > 0) s.know--;
      if (p.spellProtT > 0 && --p.spellProtT === 0 && p.spellProt > 0) {
        p.spellProt--;
        p.spellProtT = p.spellProt ? p.spellProtEvery || 10 : 0;
        this.msg(`The golden haze around you ${p.spellProt ? "becomes less dense" : "disappears"}.`);
      }
      if (p.pw >= p.maxpw || load >= 2) return;
      const every = Math.max(1, Math.floor(((38 - p.lvl) * (this.char.role === "wizard" ? 3 : 4)) / 6));
      if (this.turn % every === 0 || this.has("energyregen")) p.pw = Math.min(p.maxpw, p.pw + 1 + rn(Math.floor((this.stat("wis") + this.stat("int")) / 15) + 1));
    },

    // ----------------------------------------------------------- learning ----
    spellDef(id) { return ITEM["spellbook of " + id]; },
    // Reading a spellbook: it takes level x delay turns, and a book too hard for you bites back.
    study(it) {
      const p = this.p, d = it.def;
      if (p.blind > 0) { this.msg("You can't see to read."); return false; }
      this.breakConduct("illiterate");
      if (d.id === "spellbook of blank paper") { this.identifyType(d.id); this.msg("This spellbook is all blank."); return true; }
      const known = p.spells[d.spell];
      if (it.studyLeft > 0) {
        this.msg("You continue your efforts to memorize the spell.");
        p.para = it.studyLeft; it.studyLeft = 0; p.study = { uid: it.uid };
        return true;
      }
      if (known && known.know > KEEN / 10 && this.isKnown(it)) { this.msg(`You know ${d.spell} quite well already.`); return false; }
      const delay = d.level * d.delay;
      // blessed books always work, cursed ones never do
      let hard = it.buc === "c";
      if (it.buc === "u") {
        const ability = this.stat("int") + 4 + Math.floor(p.lvl / 2) - 2 * d.level + (p.face?.def.id === "lenses" ? 2 : 0);
        // only wizards can tell that a book is beyond them
        if (this.char.role === "wizard" && ability < 20 && !(p.conf > 0) && this.interactive && it.warned !== this.turn) {
          it.warned = this.turn;
          this.msg(`This spellbook is ${ability < 12 ? "very " : ""}difficult to comprehend. Click it again to read it anyway.`, "hint");
          return false;
        }
        if (rnd(20) > ability) hard = true;
      }
      if (hard) {
        const gone = this.bookBackfire(it);
        if (this.over) return true;
        p.para += delay;
        if (gone || rn(3) === 0) {
          if (!gone) this.msg("The spellbook crumbles to dust!", "bad");
          this.inv = this.inv.filter((o) => o !== it);
        }
        return true;
      }
      if (p.conf > 0) {
        if (rn(3) === 0) { this.msg("Being confused you have difficulties in controlling your actions. You accidentally tear the spellbook to pieces.", "bad"); this.inv = this.inv.filter((o) => o !== it); }
        else this.msg("You find yourself reading the first line over and over again.");
        p.para += delay;
        return true;
      }
      this.msg("You begin to memorize the runes.");
      p.para = Math.max(p.para, delay); p.study = { uid: it.uid };
      return true;
    },
    // NetHack's cursed_book(): the higher the spell's level, the worse it can get. Returns true if the book is destroyed.
    bookBackfire(it) {
      const p = this.p;
      switch (rn(it.def.level)) {
        case 0: this.msg("You feel a wrenching sensation.", "bad"); this.teleportPlayer(); break;
        case 1: this.msg("You feel threatened.", "bad"); for (const m of this.level.monsters) if (m.hp > 0 && !m.tame) { m.asleep = false; m.aware = true; } break;
        case 2: p.blind = Math.max(p.blind, 0) + 250 + rn(100); this.msg("A cloud of dust from the pages blinds you!", "bad"); break;
        case 3: if (p.gold > 0) { p.gold = 0; this.msg("You notice you have no gold!", "bad"); } else this.msg("You feel a strange sense of loss."); break;
        case 4: this.msg("These runes were just too much to comprehend.", "bad"); p.conf += 16 + rn(7); break;
        case 5:
          this.msg("The book was coated with contact poison!", "bad");
          if (this.gear.gloves) { const g = this.gear.gloves; if (g.ench > -3) { g.ench--; this.msg(`Your ${this.baseName(g)} corrode!`, "bad"); } }
          else { this.changeAttr("str", -(this.poisonRes() ? 1 + rn(2) : 3 + rn(4))); this.hurtPlayer(rnd(this.poisonRes() ? 6 : 10), "a contact-poisoned spellbook"); }
          break;
        case 6:
          if (this.has("magicres")) this.msg("The book radiates explosive energy, but you are unharmed!");
          else { this.msg("As you read the book, it radiates explosive energy in your face!", "bad"); this.hurtPlayer(2 * rnd(10) + 5, "an exploding rune"); }
          return true;
        default: {
          const c = this.inv.filter((i) => i.buc !== "c" && i.def.cat !== "goal");
          if (c.length) { const v = pick(c); v.buc = "c"; }
          this.msg("You feel a malignant aura around you.", "bad");
        }
      }
      return false;
    },
    // The reading is done (called when the study time has run out).
    finishStudy() {
      const p = this.p, it = this.inv.find((i) => i.uid === p.study?.uid);
      p.study = null;
      if (!it) return;
      const d = it.def, known = p.spells[d.spell];
      this.identifyType(d.id);
      if ((it.studied || 0) > 3) {
        this.msg("This spellbook is too faint to be read any more.", "bad");
        it.def = ITEM["spellbook of blank paper"]; it.studied = 0;
        return;
      }
      it.studied = (it.studied || 0) + 1;
      if (known) {
        if (known.know > KEEN / 10) { this.msg(`You know ${d.spell} quite well already.`); return; }
        known.know = KEEN;
        this.msg(`Your knowledge of ${d.spell} is keener.`, "good");
      } else {
        p.spells[d.spell] = { know: KEEN };
        this.msg(Object.keys(p.spells).length > 1 ? `You add ${d.spell} to your repertoire.` : `You learn ${d.spell}.`, "good");
        const s = p.skills?.[d.school];
        if (!s) this.msg(`(${d.school[0].toUpperCase() + d.school.slice(1)} spells are not your calling: it will often fail.)`, "hint");
      }
      this.emit({ t: "spell", id: d.spell });
    },
    // A hostile creature in sight breaks your concentration; pick the book up again later.
    studyWatch() {
      const p = this.p;
      if (!p.study || p.para <= 1) return;
      const it = this.inv.find((i) => i.uid === p.study.uid);
      if (!it) { p.study = null; return; }
      const foe = this.level.monsters.find((m) => m.hp > 0 && !m.tame && !m.peaceful && !m.mimic && this.sees(m.x, m.y));
      if (!foe) return;
      it.studyLeft = p.para - 1; p.para = 0; p.study = null;
      this.msg(`You stop studying: a ${foe.def.n} comes into view.`, "hint");
    },
    // The scroll of amnesia also takes spells.
    loseSpells() {
      let n = 0;
      for (const s of Object.values(this.p.spells || {})) if (s.know > 0 && rn(3) === 0) { s.know = 0; n++; }
      if (n) this.msg("Your spells slip from your mind.", "bad");
    },

    // ------------------------------------------------------------ casting ----
    // Chance in a hundred that the spell fails (NetHack's percent_success()).
    spellFail(id) {
      const d = this.spellDef(id), role = SPELL_ROLE[this.char.role] || SPELL_ROLE.barbarian, g = this.gear, p = this.p;
      const shield = g.shield?.def.cat === "armor" ? g.shield : null;
      let pen = role.base;
      if (shield) pen += role.shield;
      const robe = g.cloak?.def.id === "robe";
      if (g.body?.def.metal) pen += robe ? Math.floor(role.suit / 2) : role.suit;
      else if (robe) pen -= role.suit;
      if (g.head?.def.metal) pen += 4;
      if (g.gloves?.def.metal) pen += 6;
      if (g.boots?.def.metal) pen += 2;
      if (id === role.special) pen -= 4;
      if (EMERGENCY.has(id)) pen += role.emerg;
      pen = Math.min(20, pen);
      let chance = Math.floor((11 * this.stat(role.stat)) / 2);
      const skill = Math.max(0, this.skillLevel(d.school));
      const difficulty = (d.level - 1) * 4 - (skill * 6 + Math.floor(p.lvl / 3) + 1);
      if (difficulty > 0) chance -= Math.floor(Math.sqrt(900 * difficulty + 2000));
      else chance += Math.min(20, Math.floor((15 * -difficulty) / d.level));
      chance = clamp(chance, 0, 120);
      if (shield && shield.def.wt > 30) chance = Math.floor(chance / (id === role.special ? 2 : 4));
      chance = Math.floor((chance * (20 - pen)) / 15) - pen;
      return 100 - clamp(chance, 0, 100);
    },
    // The list the spell panel shows.
    spellRows() {
      const p = this.p;
      return Object.entries(p.spells || {}).map(([id, s]) => {
        const d = this.spellDef(id);
        return { id, level: d.level, school: d.school, cost: d.level * 5, fail: this.spellFail(id), memory: Math.ceil((s.know * 100) / KEEN), dir: !!d.dir, can: p.pw >= d.level * 5 && s.know > 0, forgotten: s.know <= 0 };
      });
    },
    // Use `fn` with a make-believe potion, scroll or wand without the hero learning what the real thing looks like.
    quiet(id, fn, buc = "u") {
      const had = this.known.has(id);
      this.known.add(id); this.casting = true;
      try { fn({ def: ITEM[id], buc, qty: 1, charges: 1, bucKnown: true, uid: -1 }); }
      finally { this.casting = false; if (!had) this.known.delete(id); }
    },
    // The first creature along a line.
    firstInLine([dx, dy], range = 8) {
      const L = this.level;
      let x = this.p.x, y = this.p.y;
      if (this.p.engulfed) { const e = this.engulfer(); if (e) return e; }
      for (let i = 0; i < range; i++) {
        x += dx; y += dy;
        if (!L.in(x, y) || !L.open(x, y) || L.closedDoor(x, y)) return null;
        const m = L.monsterAt(x, y);
        if (m && m.hp > 0) return m;
      }
      return null;
    },
    // Z: cast a spell you know. Returns true when it took your turn.
    castSpell(id, dir) {
      const p = this.p, d = this.spellDef(id), s = p.spells?.[id];
      if (!d || !s) return false;
      if (d.dir && !dir) return false;
      if (s.know <= 0) {
        // NetHack's spell_backfire(): a forgotten spell scrambles your mind
        this.msg("Your knowledge of this spell is twisted. It invokes nightmarish images in your mind...", "bad");
        const dur = (d.level + 1) * 3, r = rn(10);
        if (r < 4) p.conf += dur;
        else if (r < 7) { p.conf += Math.floor((2 * dur) / 3); p.stun = (p.stun || 0) + Math.floor(dur / 3); }
        else if (r < 9) { p.stun = (p.stun || 0) + Math.floor((2 * dur) / 3); p.conf += Math.floor(dur / 3); }
        else p.stun = (p.stun || 0) + dur;
        return true;
      }
      if (s.know <= KEEN / 200) this.msg("You strain to recall the spell.");
      else if (s.know <= KEEN / 40) this.msg("You have difficulty remembering the spell.");
      else if (s.know <= KEEN / 20) this.msg("Your knowledge of this spell is growing faint.");
      else if (s.know <= KEEN / 10) this.msg("Your recall of this spell is gradually fading.");
      const energy = d.level * 5;
      if (p.nutrition <= 10 && id !== "detect food") { this.msg("You are too hungry to cast that spell."); return false; }
      if (this.stat("str") < 4 && id !== "restore ability") { this.msg("You lack the strength to cast spells."); return false; }
      if (p.stun > 0) { this.msg("You are too impaired to cast it."); return false; }
      if (energy > p.pw) { this.msg("You don't have enough energy to cast that spell."); return false; }
      if (id !== "detect food") {
        // casting makes you hungry; a clever wizard much less so
        let hungr = energy * 2;
        if (this.char.role === "wizard") { const i = this.stat("int"); hungr = i >= 17 ? 0 : i === 16 ? Math.floor(hungr / 4) : i === 15 ? Math.floor(hungr / 2) : hungr; }
        p.nutrition -= Math.max(0, Math.min(hungr, p.nutrition - 3));
      }
      this.emit({ t: "cast", id });
      if (d.dir && dir && (dir[0] || dir[1]) && d.school !== "healing") this.attacked();
      if (p.conf > 0 || rnd(100) <= this.spellFail(id)) {
        this.msg("You fail to cast the spell correctly.", "bad");
        p.pw -= Math.floor(energy / 2);
        return true;
      }
      p.pw -= energy;
      const skill = Math.max(0, this.skillLevel(d.school));
      this.spellEffect(id, dir || [0, 0], skill);
      this.trainSkill(d.school, d.level);
      return true;
    },
    spellEffect(id, dir, skill) {
      const p = this.p, L = this.level, self = !dir[0] && !dir[1] && !dir[2];
      const good = skill >= 2 ? "b" : "u";
      const potion = (pid, buc = "u") => this.quiet(pid, (it) => this.quaff(it), buc);
      const scroll = (sid, buc = "u") => this.quiet(sid, (it) => this.read(it), buc);
      if (AS_WAND[id]) {
        // level-dependent rays: (XL / 2 + 1)d6
        if (["magic missile", "cone of cold", "fireball"].includes(id)) this.spellDice = [Math.floor(p.lvl / 2) + 1, 6];
        try {
          this.quiet(AS_WAND[id], (it) => {
            it.def = { ...it.def, name: "spell of " + id };
            if (dir[2]) this.zapDown(it); else if (self) this.zapSelf(it); else this.ray(p, dir, it.def.ray, "P");
          });
        } finally { this.spellDice = null; }
        return;
      }
      switch (id) {
        case "drain life": {
          if (self) { this.msg("You feel your life force draining away...", "bad"); this.loseLevel(); break; }
          const m = dir[2] ? null : this.firstInLine(dir);
          if (!m) { this.msg("Nothing seems to happen."); break; }
          m.asleep = false; m.aware = true;
          if (m.peaceful) this.provoke(m);
          if (this.mfx(m).undead || /zombie|mummy|lich|ghost|wraith|vampire|demon|golem|Hollow/.test(m.def.n)) { this.msg(`The ${m.def.n} seems unaffected.`); break; }
          const dmg = rnd(8) + Math.max(0, this.intBonus());
          m.maxhp = Math.max(1, m.maxhp - dmg); m.drained = (m.drained || 0) + 1;
          if (m.hp - dmg > 0) this.msg(`The ${m.def.n} suddenly seems weaker!`);
          this.hurtMonster(m, dmg, "killed");
          break;
        }
        case "healing": case "extra healing": {
          const n = dice(Math.floor(p.lvl / 3) + 1, id === "healing" ? 4 : 8);
          if (self || dir[2]) {
            this.heal(n);
            if (id === "extra healing") p.blind = 0;
            this.msg(id === "healing" ? "You feel better." : "You feel much better.", "good");
            break;
          }
          const m = this.firstInLine(dir);
          if (!m) { this.msg("Nothing seems to happen. (Aim at yourself with . to heal yourself.)"); break; }
          m.hp = Math.min(m.maxhp, m.hp + n);
          this.emit({ t: "heal", who: m.uid, amount: n });
          this.msg(`The ${m.def.n} looks ${id === "healing" ? "better" : "much better"}.`);
          break;
        }
        case "stone to flesh":
          if (self && p.stoned > 0) { p.stoned = 0; this.msg("You feel limber!", "good"); }
          else if (!self && !dir[2] && this.stoneToFlesh(dir)) { /* a statue lives again */ }
          else this.msg(self ? "You feel no different." : "Nothing seems to happen.");
          break;
        case "cure blindness":
          if (p.blind > 0 && !(p.face && p.face.def.id !== "lenses")) { p.blind = 0; this.msg("Your vision clears.", "good"); this.updateFOV(); }
          else this.msg(p.blind > 0 ? "You still can't see through what covers your eyes." : "You feel no different.");
          break;
        case "cure sickness":
          if (p.sick > 0) { p.sick = 0; this.msg("What a relief! You are no longer ill.", "good"); }
          else this.msg("You feel no different.");
          break;
        case "restore ability": potion("potion of restore ability", good); break;
        case "detect monsters": potion("potion of monster detection", good); break;
        case "detect treasure": potion("potion of object detection", good); break;
        case "haste self": potion("potion of speed", good); break;
        case "invisibility": potion("potion of invisibility"); break;
        case "levitation": potion("potion of levitation", good); break;
        case "detect food": scroll("scroll of food detection"); break;
        case "identify": scroll("scroll of identify", good); break;
        case "magic mapping": scroll("scroll of magic mapping"); break;
        case "confuse monster": scroll("scroll of confuse monster", good); break;
        case "cause fear": scroll("scroll of scare monster"); break;
        case "charm monster": scroll("scroll of taming", good); break;
        case "remove curse": scroll("scroll of remove curse", good); break;
        case "light": this.quiet("wand of light", (it) => this.zapNodir(it)); break;
        case "create monster": this.quiet("wand of create monster", (it) => this.zapNodir(it)); break;
        case "detect unseen": {
          this.quiet("wand of secret door detection", (it) => this.zapNodir(it));
          let n = 0;
          for (const m of L.monsters) if (m.hp > 0 && cheb(m.x, m.y, p.x, p.y) <= 8 && (m.invis || m.mimic)) { m.invis = false; m.mimic = false; n++; }
          p.tmp ||= {}; p.tmp.seeinv = Math.max(p.tmp.seeinv || 0, 50 + rn(50));
          if (n) this.msg("You see what was hidden!", "good");
          break;
        }
        case "clairvoyance": {
          for (let y = p.y - 5; y <= p.y + 5; y++) for (let x = p.x - 9; x <= p.x + 9; x++) if (L.in(x, y)) L.seen[L.idx(x, y)] = 1;
          this.msg("You have a vision of the cave around you.", "good"); this.emit({ t: "map" });
          break;
        }
        case "protection": {
          // the more haze you already have, and the better your own AC, the less you gain
          let loglev = 0; for (let l = p.lvl; l; l = Math.floor(l / 2)) loglev++;
          const natac = Math.trunc((10 - (this.ac() + (p.spellProt || 0))) / 10);
          const gain = loglev - Math.trunc((p.spellProt || 0) / (4 - Math.min(3, natac)));
          if (gain > 0) {
            this.msg(`The ${p.spellProt ? "golden haze around you becomes more dense" : "air around you begins to shimmer with a golden haze"}.`, "good");
            p.spellProt = (p.spellProt || 0) + gain;
            p.spellProtEvery = skill >= 3 ? 20 : 10;
            if (!p.spellProtT) p.spellProtT = p.spellProtEvery;
          } else this.msg("Your skin feels warm for a moment.");
          break;
        }
        case "create familiar": {
          const small = rn(3) === 0 ? MONSTERS.find((o) => o.n === pick(["kitten", "little dog"])) : null;
          let m = null;
          if (small) { const spot = this.freeSpots(1)[0]; if (spot) m = this.spawnMonster(small, ...spot); }
          else m = this.spawnRandomMonster(false, [p.x, p.y]);
          if (!m) { this.msg("You feel lonely."); break; }
          if (this.tame(m, false)) this.msg(`A ${m.def.n} appears and looks at you adoringly.`, "good");
          else this.msg(`A ${m.def.n} appears. It does not look friendly.`, "bad");
          break;
        }
        case "jumping": {
          if (self || dir[2]) { this.msg("You bounce on the spot."); break; }
          if (p.trapped > 0 || p.held) { this.msg("You are stuck and cannot jump."); break; }
          const max = dir[0] && dir[1] ? 2 : 3;
          let n = 0;
          const from = [p.x, p.y];
          while (n < max && L.canStep(p.x, p.y, dir[0], dir[1]) && !L.monsterAt(p.x + dir[0], p.y + dir[1]) && !L.closedDoor(p.x + dir[0], p.y + dir[1])) { p.x += dir[0]; p.y += dir[1]; n++; }
          if (!n) { this.msg("There is no room to jump there."); break; }
          this.emit({ t: "move", who: "P", from, to: [p.x, p.y] });
          this.msg("You leap through the air!");
          const trap = this.trapAt(p.x, p.y);
          if (trap) { const d0 = this.depth; this.springTrap(trap); if (this.over || this.depth !== d0) break; }
          this.arrive();
          break;
        }
      }
    },
  });
}
