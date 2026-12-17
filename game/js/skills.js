// Weight and encumbrance, weapon skills, two-weapon combat and volleys, after NetHack
// (hack.c weight_cap/calc_capacity, weapon.c, dothrow.c).
import { rnd, SKILL_MAX, SKILL_NAMES, SPELL_SCHOOLS } from "./data.js";

export const BURDEN = ["", "Burdened", "Stressed", "Strained", "Overtaxed", "Overloaded"];
const SPEED_FACTOR = [1, 3 / 4, 1 / 2, 1 / 4, 1 / 8, 1 / 8];
const HIT_PENALTY = [0, -1, -3, -5, -7, -9];
// successful uses needed to reach Basic, Skilled, Expert, Master, Grand Master
const NEED = [0, 20, 80, 180, 320, 500];
export const SKILL_LEVEL = ["Unskilled", "Basic", "Skilled", "Expert", "Master", "Grand Master"];
// to-hit and damage by skill level
const WEAPON_BONUS = [[-4, -2], [0, 0], [2, 1], [3, 2]];
const TWO_BONUS = [[-9, -3], [-7, -1], [-5, 0], [-3, 1]];
const BARE_BONUS = [[1, 0], [1, 1], [2, 1], [2, 2], [3, 2], [3, 3]];
const MARTIAL_BONUS = [[2, 1], [3, 3], [4, 4], [5, 6], [6, 7], [7, 9]];
const RIDE_BONUS = [[-2, 0], [-1, 0], [0, 1], [0, 2]];
const NON_WEAPON = new Set(["bare", "martial", "riding", ...SPELL_SCHOOLS]);

export function installSkills(Game) {
  Object.assign(Game.prototype, {
    // ------------------------------------------------------------ weight ----
    // One thing's weight; a bag weighs what is in it (a bag of holding much less).
    itemWeight(it) {
      const d = it.def;
      let w = (d.wt ?? 1) * (it.qty || 1);
      if (it.contents?.length) {
        const inside = it.contents.reduce((s, c) => s + this.itemWeight(c), 0);
        w += d.id !== "bag of holding" ? inside : it.buc === "c" ? inside * 2 : it.buc === "b" ? Math.ceil(inside / 4) : Math.ceil(inside / 2);
      }
      return w;
    },
    invWeight() { return this.inv.reduce((s, it) => s + this.itemWeight(it), 0) + Math.floor((this.p.gold + 50) / 100); },
    // 25 x (Str + Con) + 50, at most 1000; floating or riding you carry all you can
    capacity() {
      if (this.has("levitation") || this.p.steed) return 1000;
      let cap = 25 * (this.stat("str") + this.stat("con")) + 50;
      // weight_cap() in a monster's shape: a nymph carries anything, the rest by their build
      const form = this.p.poly?.def;
      if (form) {
        if (/nymph/.test(form.n)) return 1000;
        const size = this.heroSize();
        if (!(this.formStrong(form) && size <= 2)) cap = Math.floor(cap * [0.1, 0.4, 1, 1.5, 2.5, 4][size]);
      }
      return Math.max(1, Math.min(1000, cap));
    },
    // 0 unencumbered, 1 Burdened ... 5 Overloaded
    burdenAt(weight) {
      const cap = this.capacity(), over = weight - cap;
      return over <= 0 ? 0 : Math.min(5, Math.floor((over * 2) / cap) + 1);
    },
    burden() { return this.burdenAt(this.invWeight()); },
    burdenName() { return BURDEN[this.burden()]; },
    speedFactor() { return SPEED_FACTOR[this.burden()]; },
    burdenHit() { return HIT_PENALTY[this.burden()]; },
    // Overtaxed: too loaded to do anything strenuous.
    overtaxed(say = "You can't do that while carrying so much stuff.") {
      if (this.burden() < 4) return false;
      this.msg(say, "bad");
      return true;
    },
    // Tell the player when the load gets heavier or lighter (NetHack's encumber_msg).
    burdenMsg() {
      const p = this.p, b = this.burden(), was = p.burdenWas || 0;
      if (b === was) return;
      p.burdenWas = b;
      if (b > was) {
        this.msg(["", "Your movements are slowed slightly because of your load.", "You rebalance your load. Movement is difficult.", "You stagger under your heavy load. Movement is very hard.", "You can barely move a handspan with this load!", "You can't even move a handspan with this load!"][b], "bad");
      } else {
        this.msg(["Your movements are now unencumbered.", "Your movements are only slowed slightly by your load.", "You rebalance your load. Movement is still difficult.", "You stagger under your load. Movement is still very hard.", "You can barely move a handspan with this load!"][b]);
      }
    },

    // ------------------------------------------------------------ skills ----
    initSkills() {
      const p = this.p, max = SKILL_MAX[this.char.role] || {};
      p.skills = {}; p.skillSlots = 0;
      for (const name of Object.keys(max)) p.skills[name] = { lvl: 0, use: 0 };
      const basic = (name) => { const s = p.skills[name]; if (s && s.lvl < 1) { s.lvl = 1; s.use = NEED[1]; } };
      // Basic in what you start with, and in your fists if you can master them
      for (const it of this.inv) { const sk = this.skillOf(it); if (sk) basic(sk); if (it.def.spell) basic(it.def.school); }
      for (const sp of Object.keys(p.spells || {})) basic(this.spellDef(sp)?.school);
      if ((max.bare || 0) >= 3) basic("bare");
      if (max.martial) basic("martial");
    },
    // The skill a thing trains: arrows and bolts go by their launcher.
    skillOf(it) { return it?.def.sk || null; },
    // what your role allows, and what a crowning has opened to you
    skillMax(name) { return Math.max((SKILL_MAX[this.char.role] || {})[name] || 0, this.p.unrestricted?.[name] || 0); },
    // -1 restricted, 0 Unskilled, 1 Basic, 2 Skilled, 3 Expert, ...
    skillLevel(name) { const s = this.p.skills?.[name]; return s ? s.lvl : -1; },
    skillCost(name, lvl) { return NON_WEAPON.has(name) ? Math.floor((lvl + 1) / 2) : lvl; },
    canEnhance(name) {
      const s = this.p.skills?.[name];
      if (!s || s.lvl >= this.skillMax(name)) return false;
      return s.use >= NEED[s.lvl + 1] && this.p.skillSlots >= this.skillCost(name, s.lvl + 1);
    },
    anyEnhance() { return Object.keys(this.p.skills || {}).some((n) => this.canEnhance(n)); },
    // NetHack's #enhance: spend slots on a skill you have practised enough. Takes no time.
    enhance(name) {
      if (!this.canEnhance(name)) { this.msg("You cannot advance that skill yet."); return false; }
      const s = this.p.skills[name];
      s.lvl++;
      this.p.skillSlots -= this.skillCost(name, s.lvl);
      this.msg(`You are now ${s.lvl >= this.skillMax(name) ? "most" : "more"} skilled in ${SKILL_NAMES[name] || name}.`, "good");
      this.emit({ t: "skill", name });
      return false;
    },
    // A successful use. Says so once when the skill is ready to be advanced.
    trainSkill(name, n = 1) {
      const s = this.p.skills?.[name];
      if (!s) return;
      const ready = this.canEnhance(name);
      s.use += n;
      if (!ready && this.canEnhance(name)) this.msg(`You feel more confident in your ${NON_WEAPON.has(name) && name !== "bare" && name !== "martial" ? (name === "riding" ? "riding" : "spell casting") : "fighting"} skills. (Journal: advance ${SKILL_NAMES[name] || name}.)`, "good");
    },
    // [to-hit, damage] for striking or shooting with this thing (null: bare hands)
    weaponBonus(it) {
      if (!it) {
        if (this.p.skills?.martial) return MARTIAL_BONUS[Math.max(0, this.skillLevel("martial"))];
        return BARE_BONUS[Math.max(0, this.skillLevel("bare"))];
      }
      const sk = this.skillOf(it);
      if (!sk) return [0, 0];
      return WEAPON_BONUS[Math.max(0, Math.min(3, this.skillLevel(sk)))];
    },
    // Two weapons at once: each hand uses the lower of that weapon's skill and the two-weapon skill.
    twoWeaponBonus(it) {
      const lvl = Math.max(0, Math.min(this.skillLevel("twoweapon"), this.skillLevel(this.skillOf(it) || "") , 3));
      return TWO_BONUS[lvl];
    },
    rideBonus() { return this.p.steed ? RIDE_BONUS[Math.max(0, Math.min(3, this.skillLevel("riding")))] : [0, 0]; },
    twoWeapon() { const g = this.gear; return !!(g.weapon && g.shield && g.shield.def.cat === "weapon"); },
    canTwoWeapon() { return this.skillMax("twoweapon") > 0; },
    twoHanded(it) { return !!it?.def.two; },
    // How many missiles leave your hand at once (NetHack's multishot).
    volley(it, fired) {
      const d = it.def, role = this.char.role, race = this.char.race, p = this.p;
      const eligible = fired || /dagger|athame|knife|dart|shuriken|spear|javelin/.test(d.id);
      if (!eligible || d.cat !== "weapon" || p.conf > 0 || p.stun > 0) return 1;
      const lvl = this.skillLevel(this.skillOf(it) || "");
      const dagger = this.skillOf(it) === "dagger", knife = this.skillOf(it) === "knife";
      const barred = this.has("fumble") || this.stat("dex") < 7 || role === "wizard" || role === "priest" || (role === "healer" && !knife);
      let n = 1;
      if (lvl >= 2 && !barred) n++;
      if (lvl >= 3) n++;
      if (!barred) {
        const bow = this.gear.weapon?.def.id || "";
        if (race === "elf" && d.id === "elven arrow" && bow === "elven bow") n++;
        if (race === "orc" && d.id === "orcish arrow" && bow === "orcish bow") n++;
        if (race === "gnome" && d.ammo === "bolt" && fired) n++;
      }
      if (role === "rogue" && dagger) n++;
      if (role === "ranger" && !dagger) n++;
      if (role === "samurai" && d.ammo === "arrow" && fired) n++;
      if (d.ammo === "bolt" && fired && this.stat("str") < (race === "gnome" ? 16 : 18)) n = rnd(n);
      return Math.min(it.qty || 1, rnd(n));
    },
    // The journal's list: every skill you may learn, with how far along it is.
    skillRows() {
      const p = this.p;
      return Object.entries(p.skills || {}).map(([name, s]) => ({
        name, label: SKILL_NAMES[name] || name, lvl: s.lvl, level: SKILL_LEVEL[s.lvl], max: SKILL_LEVEL[this.skillMax(name)],
        use: s.use, need: s.lvl < this.skillMax(name) ? NEED[s.lvl + 1] : null, cost: this.skillCost(name, s.lvl + 1), can: this.canEnhance(name),
        spell: SPELL_SCHOOLS.includes(name),
      })).filter((r) => r.lvl > 0 || r.use > 0 || !r.spell || Object.values(p.spells || {}).length);
    },
  });
}
