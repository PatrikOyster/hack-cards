// NetHack's extended commands: engraving (and Elbereth), #chat, #sit, #untrap, #turn, #invoke and #ride.
import { ITEM, ATTRS, rn, rnd, dice, pick } from "./data.js";

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
// NetHack's rubouts: what a scuffed letter turns into
const RUBOUT = {
  A: "^", B: "Pb[", C: "(", D: "|)[", E: "|FL[_", F: "|-", G: "C(", H: "|-", I: "|", K: "|<", L: "|_", M: "|", N: "|\\", O: "C(", P: "F", Q: "C(", R: "PF", T: "|", U: "J", V: "/\\", W: "V/\\", Z: "/",
  b: "|", d: "c|", e: "c", g: "c", h: "n", j: "i", k: "|", l: "|", m: "nr", n: "r", o: "c", q: "c", w: "v", y: "v", ":": ".", ";": ",:", ",": ".", "=": "-", "+": "-|", "*": "+", "@": "0", 0: "C(", 1: "|", 6: "o", 7: "/", 8: "3o",
};
const EDGED = new Set(["dagger", "knife", "axe", "short sword", "broadsword", "long sword", "two-handed sword", "scimitar", "saber"]);
const ENGR_TEXT = { dust: "Something is written here in the dust.", engrave: "Something is engraved here on the floor.", burn: "Some text has been burned into the floor here." };
// monsters of the @ kind (and a few others) do not care about Elbereth
const NO_ELBERETH = /(^|[ -])elf$|^elf-lord$|^Elvenking$|^(nurse|watchman|watch captain|soldier|sergeant|lieutenant|captain|priest|Oracle|shopkeeper|guard|doppelganger|human|minotaur)\b/i;
const STEEDS = new Set(["pony", "horse", "warhorse"]);

export function installCommands(Game) {
  Object.assign(Game.prototype, {
    // --------------------------------------------------------- engraving ----
    engravingAt(x, y) { return (this.level.engravings || []).find((e) => e.x === x && e.y === y); },
    elberethAt(x, y) { const e = this.engravingAt(x, y); return !!e && e.text.trim().toLowerCase() === "elbereth"; },
    // What you could write with: your fingers, the weapon in your hand, any wand.
    engraveTools() {
      const out = [{ uid: 0, label: "your fingers (in the dust)" }];
      const w = this.gear.weapon;
      if (w) out.push({ uid: w.uid, label: `${this.itemName(w)} ${EDGED.has(w.def.sk) ? "(cuts into the floor, dulls the blade)" : "(in the dust)"}` });
      for (const it of this.inv) if (it.def.cat === "wand") out.push({ uid: it.uid, label: `${this.itemName(it)} (uses a charge)` });
      return out;
    },
    // E: write on the floor. Only the word Elbereth, alone, keeps monsters at bay.
    engrave(text, uid = 0) {
      const p = this.p, L = this.level;
      text = String(text || "").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 40);
      if (!text) return false;
      if (this.has("levitation")) { this.msg("You can't reach the floor!"); return false; }
      const tile = L.tile(p.x, p.y);
      const what = tile === 2 || tile === 5 ? "the stairs" : this.fountainAt(p.x, p.y) ? "the fountain" : this.altarAt(p.x, p.y) ? "the altar" : this.sinkAt(p.x, p.y) ? "the sink" : this.throneAt(p.x, p.y) ? "the throne" : this.graveAt(p.x, p.y) ? "the headstone" : "";
      if (what) { this.msg(`You can't write on ${what}.`); return false; }
      const it = uid ? this.inv.find((i) => i.uid === uid) : null;
      const old = this.engravingAt(p.x, p.y);
      let type = "dust", how = it ? `write in the dust with ${this.itemName(it, true)}` : "write in the dust with your fingertip", time = Math.floor(text.length / 10);
      const after = [];
      if (it?.def.cat === "wand" && it.charges > 0) {
        it.charges--;
        const k = it.def.ray || it.def.nodir, know = () => this.identifyType(it.def.id);
        switch (k) {
          case "fire": type = "burn"; know(); how = "burn into the floor"; after.push("Flames leap from the wand."); break;
          case "lightning":
            type = "burn"; know(); how = "burn into the floor"; after.push("Lightning arcs from the wand.");
            if (!this.has("shockres") && !(p.blind > 0)) { p.blind = Math.max(p.blind, rnd(50)); after.push("You are blinded by the flash!"); }
            break;
          case "dig": type = "engrave"; know(); how = "engrave in the floor"; after.push("Gravel flies up from the floor."); break;
          case "teleport": if (old) { this.eraseEngraving(old); this.msg("The engraving on the floor vanishes!"); } break;
          case "cancel": case "invis": if (old) { this.eraseEngraving(old); this.msg("The engraving on the floor vanishes!"); } break;
          case "poly": if (old) { old.text = pick(["Vlad was here", "ad aerarium", "X marks the spot", "They say that the owls are not what they seem", "Madam, in Eden, I'm Adam"]); this.msg("The engraving on the floor changes before your eyes!"); return true; } break;
          case "sleep": case "death": this.msg("The bugs on the floor stop moving!"); break;
          case "slow": this.msg("The bugs on the floor slow down!"); break;
          case "haste": this.msg("The bugs on the floor speed up!"); break;
          case "force": this.msg("The wand unsuccessfully fights your attempt to write."); break;
          case "magic": this.msg("The floor is riddled by bullet holes!"); break;
          case "cold": this.msg("A few ice cubes drop from the wand."); break;
          case "light": case "create": case "enlighten": case "detect": case "wish": this.zapNodir(it); if (this.pendingWish || this.over) return true; break;
          default: break;
        }
        if (type === "dust") how = `write in the dust with ${this.itemName(it, true)}`;
      } else if (it?.def.cat === "weapon" && EDGED.has(it.def.sk)) {
        // an edged weapon cuts the letters in, and gets duller for every two of them
        if (it.ench < -3) { this.msg(`Your ${this.baseName(it)} is too dull for engraving.`); return true; }
        type = "engrave"; how = `engrave in the floor with ${this.itemName(it, true)}`;
        if (it.def.id !== "athame" || it.buc === "c") {
          const max = (it.ench + 3) * 2 + 1, n = text.replace(/ /g, "").length;
          this.msg(`Your ${this.baseName(it)} gets dull.`, "bad");
          if (n > max) { text = text.slice(0, max); it.ench = -3; } else if (n > 1) it.ench -= n >> 1;
          time = text.length;
        }
      }
      if (old && this.engravingAt(p.x, p.y)) {
        if (type === "dust" && old.type !== "dust") { this.msg(`You cannot wipe out the message that is ${old.type === "burn" ? "burned into" : "engraved in"} the floor here.`); return true; }
        this.msg(old.type === "dust" ? "You wipe out the message that was written in the dust here." : "You will overwrite it.");
        this.eraseEngraving(old);
      }
      // a shaky hand: now and then a letter in the dust comes out wrong
      if (type === "dust") text = [...text].map((c) => (c !== " " && rn(25) === 0 ? String.fromCharCode(33 + rn(94)) : c)).join("");
      (L.engravings ||= []).push({ x: p.x, y: p.y, text, type });
      this.msg(`You ${how}: "${text}".`);
      for (const s of after) this.msg(s);
      if (text.trim().toLowerCase() !== "x") this.breakConduct("illiterate");
      if (time > 0) p.para += time;
      this.emit({ t: "engrave", x: p.x, y: p.y });
      return true;
    },
    eraseEngraving(e) { const L = this.level; L.engravings = (L.engravings || []).filter((o) => o !== e); this.emit({ t: "engrave", x: e.x, y: e.y }); },
    // Scuff `cnt` letters of the engraving here (walking off it, being hit on it).
    wipeEngraving(x, y, cnt) {
      const e = this.engravingAt(x, y);
      if (!e || e.type === "burn") return;
      if (e.type !== "dust") cnt = rn(1 + Math.floor(50 / (cnt + 1))) ? 0 : 1;
      if (cnt <= 0) return;
      const s = [...e.text];
      for (let i = 0; i < cnt; i++) {
        const k = rn(s.length), c = s[k];
        if (c === " ") continue;
        if ("?.,'`-|_".includes(c)) s[k] = " ";
        else if (rn(4) && RUBOUT[c]) s[k] = pick([...RUBOUT[c]]);
        else s[k] = "?";
      }
      e.text = s.join("");
      if (!e.text.trim()) this.eraseEngraving(e); else this.emit({ t: "engrave", x, y });
    },
    readEngraving() {
      const p = this.p, e = this.engravingAt(p.x, p.y);
      if (!e) return;
      if (p.blind > 0 && e.type === "dust") return;
      this.msg(`${p.blind > 0 ? "You feel words cut into the floor here." : ENGR_TEXT[e.type]} You read: "${e.text}".`, "hint");
    },
    respectsElbereth(m) { return !m.tame && !m.peaceful && !m.shk && !(m.blindT > 0) && !m.def.fx?.unique && !NO_ELBERETH.test(m.def.n); },
    // A monster next to you shrinks from the word. Returns true if it flees; the word may suffer for it.
    elberethScares(m) {
      const p = this.p;
      if (!this.elberethAt(p.x, p.y) || !this.respectsElbereth(m)) return false;
      const e = this.engravingAt(p.x, p.y);
      m.flee = Math.max(m.flee || 0, rn(7) ? rnd(10) : rnd(100));
      if (this.sees(m.x, m.y)) this.msg(`The ${m.def.n} turns to flee from the engraving.`);
      // each scare may rub out a letter: always in dust, seldom when cut or burned in
      if (rn(e.type === "dust" ? 1 : e.type === "engrave" ? 26 : 52) === 0) {
        const s = [...e.text], k = rn(s.length);
        s[k] = RUBOUT[s[k]] ? pick([...RUBOUT[s[k]]]) : "?";
        e.text = s.join("");
        this.msg("The engraving beneath you erodes.", "bad");
        this.emit({ t: "engrave", x: p.x, y: p.y });
      }
      return true;
    },
    // Fighting from the safety of the word breaks its power.
    attacked() {
      const p = this.p;
      if (!this.level.engravings?.length) return;
      if (this.elberethAt(p.x, p.y)) { this.eraseEngraving(this.engravingAt(p.x, p.y)); this.msg("The engraving beneath you fades.", "bad"); }
      else this.wipeEngraving(p.x, p.y, 2);
    },

    // -------------------------------------------------------------- #chat ----
    chat(dir) {
      const p = this.p, L = this.level;
      if (!dir) return false;
      if (p.strangle > 0) { this.msg("You can't speak. You're choking!"); return false; }
      if (dir[2]) { this.msg("They won't hear you down there."); return false; }
      if (!dir[0] && !dir[1]) { this.msg("Talking to yourself is a bad habit for a dungeoneer."); return false; }
      const m = L.monsterAt(p.x + dir[0], p.y + dir[1]);
      if (!m || m.mimic || m.hp <= 0) { this.msg("There is no one there to talk to."); return false; }
      const n = m.def.n, The = `The ${n}`;
      if (m.asleep || m.sleepT > 0) { this.msg(`${The} seems not to notice you.`); return true; }
      const says = (s) => this.msg(`${The} says: "${s}"`), does = (s) => this.msg(`${The} ${s}`);
      if (m.shk) {
        const s = this.shopOf(m), owe = this.unpaid().reduce((t, i) => t + i.unpaid * (i.qty || 1), 0);
        if (s?.angry) says("Thief! You will pay for this!");
        else if (owe) says(`You owe me ${owe} gold. Pay (P) before you leave, please.`);
        else if (this.shopAt(p.x, p.y)) says(`Welcome to my ${s?.name || "shop"}! Step on what you like and I will name my price.`);
        else says("Come in and look around!");
        return true;
      }
      if (this.questTalk(m)) return true;
      if (m.priest) { says(`Pilgrim, a gift of ${400 * p.lvl} gold would please ${this.godName(L.temple?.align || this.char.align)}.`); return true; }
      if (n === "Oracle") { says(`For 50 gold I will share a saying; for ${500 + 50 * p.lvl}, a secret of the dungeon.`); return true; }
      const hungry = m.tame && this.turn > (m.hungryAt || 0), fed = m.tame && (m.hungryAt || 0) > this.turn + 1000, upset = m.tame && (m.conf > 0 || m.flee > 0 || m.trappedT > 0);
      if (/dog|jackal|wolf|fox|coyote|warg|hound/.test(n)) { does(!m.peaceful ? "growls!" : upset || hungry ? "whines." : fed ? "yelps." : "barks."); return true; }
      if (/kitten|cat$|lynx|panther|jaguar|tiger/.test(n)) { does(!m.peaceful ? "hisses!" : upset ? "yowls." : hungry ? "meows." : fed ? "purrs." : "mews."); return true; }
      if (STEEDS.has(n)) { does(upset ? "neighs." : hungry ? "whinnies." : "whickers."); return true; }
      if (n === "nurse") {
        const g = this.gear;
        says(g.weapon ? "Put that weapon away before you hurt someone!" : g.body || g.cloak || g.head || g.shield || g.gloves || g.boots ? (this.char.role === "healer" ? "Doc, I can't help you unless you cooperate." : "Please undress so I can examine you.") : "Relax, this won't hurt a bit.");
        return true;
      }
      if (/kop/i.test(n)) { says(pick(["Anything you say can be used against you.", "You're under arrest!", "Stop in the name of the Law!"])); return true; }
      if (/watch|soldier|sergeant|lieutenant|captain/.test(n)) {
        says(m.peaceful ? pick(["What lousy pay we're getting here!", "The food's not fit for Orcs!", "My feet hurt, I've been on them all day!"]) : pick(["Resistance is useless!", "You're dog meat!", "Surrender!"]));
        return true;
      }
      if (/vampire/.test(n) && m.def.b === "humanoid") { says(m.peaceful ? "I only drink... potions." : "I vant to suck your blood!"); return true; }
      if (n === "skeleton") { does("rattles noisily. You freeze for a moment."); p.para += 2; return true; }
      if (/giant|titan/.test(n) && !m.peaceful) { does(pick(["boasts about its gem collection.", "complains about a diet of mutton.", 'shouts "Fee Fie Foe Foo!" and guffaws.'])); return true; }
      if (/leprechaun|gnome king|imp|nymph/.test(n) && !m.peaceful) { does(pick(["giggles.", "chuckles.", "snickers.", "laughs."])); return true; }
      if (/orc|Uruk/.test(n)) { does("grunts."); return true; }
      if (/demon|devil|fiend|balrog|marilith|vrock|hezrou/i.test(n) || m.def.cls === "demon") { does("curses you and all your kin."); return true; }
      if (/lich|mage|wizard|shaman/.test(n)) { does("seems to mutter a cantrip."); return true; }
      if (m.def.cls === "undead" || /zombie|mummy|ghoul|wraith|ghost|shade/.test(n)) { does(/ghost|shade|wraith/.test(n) ? "wails mournfully." : "mumbles incomprehensibly."); return true; }
      if (m.def.b === "humanoid") {
        if (!m.peaceful) { does("threatens you."); return true; }
        if (m.flee > 0) does("wants nothing to do with you.");
        else if (m.hp < m.maxhp / 4) does("moans.");
        else if (m.conf > 0) says(rn(3) ? (rn(2) ? "What?" : "Eh?") : "Huh?");
        else if (m.hp < m.maxhp / 2) does("asks for a potion of healing.");
        else if (hungry) says("I'm hungry.");
        else if (/elf/i.test(n)) does("curses orcs.");
        else if (/dwarf/.test(n)) does("talks about mining.");
        else if (n === "hobbit") does(m.maxhp - m.hp >= 10 ? "complains about unpleasant dungeon conditions." : "asks you about the One Ring.");
        else does("discusses dungeon exploration.");
        return true;
      }
      const noise = { dragon: "roars!", snake: "hisses!", lizard: "hisses!", insect: "buzzes.", spider: "hisses!", rodent: "squeaks.", bat: "squeaks.", bird: "squawks.", quad: m.peaceful ? "snarls." : "growls!", worm: "gurgles.", blob: "burbles.", eye: "stares at you." }[m.def.b];
      does(noise || "does not respond.");
      return true;
    },

    // --------------------------------------------------------------- #sit ----
    throneAt(x, y) { return (this.level.thrones || []).find((t) => t.x === x && t.y === y); },
    sit() {
      const p = this.p, L = this.level, throne = this.throneAt(p.x, p.y);
      if (p.steed) { this.msg(`You are already sitting on your ${p.steed.def.n}.`); return false; }
      if (this.has("levitation")) { this.msg("You tumble in place."); return true; }
      const trap = this.trapAt(p.x, p.y);
      if (!throne) {
        if (trap && !["teleport trap", "level teleporter", "magic trap"].includes(trap.kind)) { this.msg("You sit down. Not your best idea."); this.discoverTrap(trap, true); trap.seen = false; this.springTrap(trap); return true; }
        if (this.sinkAt(p.x, p.y)) this.msg("You sit on the sink. Your rump gets wet.");
        else if (this.fountainAt(p.x, p.y)) this.msg("You sit in the fountain. Your bottom gets wet.");
        else if (this.altarAt(p.x, p.y)) this.msg("You sit on the altar. You feel out of place.");
        else if (this.graveAt(p.x, p.y)) this.msg("You sit on the headstone.");
        else if (L.tile(p.x, p.y) === 2 || L.tile(p.x, p.y) === 5) this.msg("You sit on the stairs.");
        else this.msg("You sit on the floor. Having fun sitting on the floor?");
        return true;
      }
      // NetHack's throne: one sitting in three does something
      if (rnd(6) > 4) {
        switch (rnd(13)) {
          case 1: { const [k] = pick(ATTRS); this.changeAttr(k, -(3 + rn(4))); this.hurtPlayer(rnd(10), "a cursed throne"); break; }
          case 2: { const [k] = pick(ATTRS); this.changeAttr(k, 1); break; }
          case 3: this.msg(`A${this.has("shockres") ? "n" : " massive"} electric shock shoots through your body!`, "bad"); this.hurtPlayer(this.has("shockres") ? rnd(6) : rnd(30), "an electric chair"); break;
          case 4: this.msg("You feel much, much better!", "good"); if (p.hp >= p.maxhp - 5) p.maxhp += 4; p.hp = p.maxhp; p.blind = 0; p.sick = 0; this.emit({ t: "heal", who: "P", amount: p.maxhp }); break;
          case 5: if (p.gold > 0) { p.gold = 0; this.msg("You notice you have no gold!", "bad"); } else this.msg("You feel a strange sense of loss."); break;
          case 6:
            if (p.luck + rn(5) < 0) { this.msg("You feel your luck is changing."); p.luck = Math.min(10, p.luck + 1); }
            else { this.msg("A voice echoes: \"Thy wish is granted!\"", "good"); this.pendingWish = true; }
            break;
          case 7: {
            this.msg("A voice echoes: \"Thy audience hath been summoned!\"", "bad");
            for (let i = rnd(10); i > 0; i--) this.spawnRandomMonster(false, [p.x, p.y]);
            break;
          }
          case 8: this.msg("A voice echoes: \"By thine Imperious order, a creature kind shall be no more!\"", "good"); this.quiet("scroll of genocide", (it) => this.read(it)); break;
          case 9:
            this.msg("A voice echoes: \"A curse upon thee for sitting upon this most holy throne!\"", "bad");
            if (p.luck > 0) p.blind = Math.max(p.blind, 0) + 250 + rn(100);
            else { const c = this.inv.filter((i) => i.buc !== "c" && i.def.cat !== "goal"); for (const it of c.slice(0, rnd(6))) it.buc = "c"; }
            break;
          case 10:
            if (p.luck + rn(5) < 0) { this.msg("You feel threatened.", "bad"); for (const m of L.monsters) if (m.hp > 0 && !m.tame) { m.asleep = false; m.aware = true; } }
            else if (this.has("seeinv")) { this.msg("An image forms in your mind.", "good"); this.quiet("scroll of magic mapping", (it) => this.read(it)); }
            else { this.msg("Your vision becomes clear.", "good"); p.intr.push("seeinv"); }
            break;
          case 11:
            if (p.luck + rn(5) < 0) { this.msg("You feel threatened.", "bad"); for (const m of L.monsters) if (m.hp > 0 && !m.tame) { m.asleep = false; m.aware = true; } }
            else { this.msg("You feel a wrenching sensation."); this.teleportPlayer(); }
            break;
          case 12: this.msg("You are granted an insight.", "good"); this.quiet("scroll of identify", (it) => this.read(it), "b"); break;
          case 13: this.msg("Your mind turns into a pretzel!", "bad"); p.conf += 16 + rn(7); break;
        }
      } else this.msg("You feel somehow out of place...");
      if (!this.over && rn(3) === 0 && this.throneAt(p.x, p.y)) {
        L.thrones = L.thrones.filter((t) => t !== throne);
        this.msg("The throne vanishes in a puff of logic.");
        this.emit({ t: "map" });
      }
      return true;
    },

    // ------------------------------------------------------------ #untrap ----
    untrap(dir) {
      const p = this.p, L = this.level;
      if (!dir || dir[2]) return false;
      if (this.has("levitation")) { this.msg("You can't reach the floor."); return false; }
      if (this.burden() >= 3) { this.msg("You are carrying too much to attempt that."); return false; }
      const x = p.x + dir[0], y = p.y + dir[1], here = !dir[0] && !dir[1];
      const t = this.trapAt(x, y);
      if (t && t.seen) {
        const a = /^[aeiou]/.test(t.kind) ? "an" : "a";
        if (L.monsterAt(x, y)) { this.msg("Something is standing on it."); return false; }
        if (!["bear trap", "land mine", "squeaky board", "dart trap", "arrow trap"].includes(t.kind)) { this.msg(`You cannot disable ${t.kind === "pit" ? "that pit" : "this trap"}.`); return false; }
        if (t.kind === "squeaky board") {
          const oil = this.inv.find((i) => i.def.id === "potion of oil" && this.isKnown(i));
          if (!oil) { this.msg("You have nothing to oil the board with. (A potion of oil would do.)"); return false; }
          this.removeOne(oil); L.traps = L.traps.filter((o) => o !== t);
          this.msg("You oil the squeaky board. It is silent now.", "good"); this.emit({ t: "map" });
          return true;
        }
        // NetHack's untrap_prob(): one try in three works, fewer when you are impaired, more for a nimble Rogue
        let chance = 3;
        if (p.conf > 0) chance++;
        if (p.blind > 0) chance++;
        if (p.stun > 0) chance += 2;
        if (this.has("fumble")) chance *= 2;
        if (this.char.role === "rogue" && rn(60) < p.lvl) chance--;
        if (rn(Math.max(1, chance))) {
          if (rn(5)) {
            this.msg("Whoops...", "bad");
            if (!here && !L.closedDoor(x, y)) { this.emit({ t: "move", who: "P", from: [p.x, p.y], to: [x, y] }); p.x = x; p.y = y; }
            t.seen = false; this.springTrap(t);
            if (!this.over && L === this.level) this.arrive();
          } else this.msg(`This ${t.kind} is difficult to disarm.`);
          return true;
        }
        L.traps = L.traps.filter((o) => o !== t);
        this.msg(`You disarm the ${t.kind}.`, "good");
        if (t.kind === "dart trap" || t.kind === "arrow trap") {
          const it = this.makeItem(ITEM[t.kind === "dart trap" ? "dart" : "arrow"], { buc: "u" });
          it.qty = 50 - rn(50);
          L.items.push({ x, y, item: it });
          this.msg(`You find ${this.itemName(it, true)} inside.`);
        }
        this.emit({ t: "map" });
        return true;
      }
      // a box at your feet: look for a trap on it, and try to disarm it
      const box = here && this.floorHere().map((f) => f.item).find((i) => i.def.container && !i.opened);
      if (box) {
        if (!(box.trap && (p.conf > 0 ? rn(3) === 0 : rn(31 - p.lvl) < 10))) { this.msg(`You find no traps on the ${this.baseName(box)}.`); return true; }
        this.msg(`You find a trap on the ${this.baseName(box)}!`, "hint");
        let ch = this.stat("dex") + p.lvl;
        if (this.char.role === "rogue") ch *= 2;
        if (p.conf > 0 || this.has("fumble") || rnd(75 + Math.floor(this.depth / 3)) > ch) { this.msg("You set it off!", "bad"); this.boxTrap(box); box.trap = null; }
        else { this.msg("You disarm it!", "good"); box.trap = null; }
        return true;
      }
      this.msg(here ? "You know of no traps here." : "You know of no traps there.");
      return false;
    },

    // -------------------------------------------------------------- #turn ----
    turnUndead() {
      const p = this.p, L = this.level;
      if (this.char.role !== "priest") {
        if (p.spells?.["turn undead"]) { this.msg("You don't know how to turn undead by prayer. (Cast the spell instead.)"); return false; }
        this.msg("You don't know how to turn undead!");
        return false;
      }
      this.breakConduct("atheist");
      const god = this.godName(this.char.align);
      if (p.anger > 0 || p.luck < 0) {
        this.msg(`For some reason, ${god} seems to ignore you.`, "bad");
        for (const m of L.monsters) if (m.hp > 0 && !m.tame) { m.asleep = false; m.aware = true; }
        return true;
      }
      this.msg(`Calling upon ${god}, you chant an arcane formula.`);
      const range = 8 + Math.floor(p.lvl / 5);
      let once = false;
      for (const m of L.monsters.slice()) {
        if (m.hp <= 0 || m.tame || m.peaceful || !this.sees(m.x, m.y) || (m.x - p.x) ** 2 + (m.y - p.y) ** 2 > range * range) continue;
        const n = m.def.n, undead = m.def.cls === "undead" || this.mfx(m).undead || /zombie|mummy|lich|ghost|wraith|vampire|shade|ghoul/.test(n);
        if (!undead && !(m.def.cls === "demon" && p.lvl > 15)) continue;
        m.asleep = false; m.sleepT = 0;
        if (p.conf > 0) { if (!once) { once = true; this.msg("Unfortunately, your voice falters.", "bad"); } m.flee = 0; continue; }
        const resists = () => rn(100 + p.lvl - m.def.lv) < Math.min(90, m.def.lv * 3);
        if (resists()) continue;
        // liches are tougher than ghosts, ghosts than vampires, and so on down to zombies
        const need = /lich/.test(n) ? 16 : /ghost|shade/.test(n) ? 14 : /vampire/.test(n) ? 12 : /wraith|wight|barrow/.test(n) ? 10 : /mummy/.test(n) ? 8 : /zombie|ghoul/.test(n) ? 6 : 99;
        if (p.lvl >= need && !resists() && !m.def.fx?.unique) {
          if (this.char.align === "chaotic") { m.peaceful = true; this.msg(`The ${n} bows to you.`, "good"); }
          else { this.msg(`The ${n} is destroyed!`, "good"); this.hurtMonster(m, m.hp + 1, "destroyed"); }
        } else { m.flee = Math.max(m.flee || 0, 10 + rn(20)); this.msg(`The ${n} turns to flee!`); }
      }
      p.para += Math.max(1, 5 - Math.floor((p.lvl - 1) / 3));
      return true;
    },

    // ------------------------------------------------------------ #invoke ----
    invokable() { return this.inv.filter((i) => i.def.artifact); },
    invoke(uid) {
      const p = this.p, it = this.inv.find((i) => i.uid === uid);
      if (!it) return false;
      const power = it.def.art?.invoke;
      if (!power) { this.msg("Nothing happens."); return true; }
      if ((it.invokeAt || 0) > this.turn) {
        this.msg(`You feel that ${it.def.name} is ignoring you.`);
        it.invokeAt += dice(3, 10); // NetHack: asking too soon makes it sulk longer
        return true;
      }
      it.invokeAt = this.turn + this.rnz(100);
      switch (power) {
        case "healing": {
          const heal = Math.floor((p.maxhp + 1 - p.hp) / 2);
          if (heal > 0 || p.sick > 0 || p.blind > 0) { this.heal(heal); p.sick = 0; p.blind = 0; this.msg("You feel better.", "good"); }
          else { this.msg("Nothing happens."); it.invokeAt = 0; }
          break;
        }
        case "energy": {
          const gain = Math.min(120, Math.floor((p.maxpw + 1 - p.pw) / 2) || 0);
          if (gain > 0) { p.pw += gain; this.msg("You feel re-energized.", "good"); } else { this.msg("Nothing happens."); it.invokeAt = 0; }
          break;
        }
        case "conflict":
          p.tmp ||= {};
          if (p.tmp.conflict > 0) { p.tmp.conflict = 0; this.msg("The air around you calms down."); }
          else { p.tmp.conflict = 50 + rn(50); this.msg("You feel like a rabble-rouser.", "good"); }
          break;
        case "ammo": {
          const a = this.makeItem(ITEM.arrow, { buc: it.buc === "b" ? "b" : it.buc === "c" ? "c" : "u", ench: it.buc === "c" ? -rn(3) : rn(3) });
          a.qty = 10 + rnd(20);
          this.level.items.push({ x: p.x, y: p.y, item: a, mine: false });
          this.msg(`A sheaf of ${a.qty} arrows appears at your feet!`, "good");
          this.arrive();
          break;
        }
        case "levitation":
          p.tmp ||= {};
          if (p.tmp.levitation > 0) { p.tmp.levitation = 1; this.msg("You begin to sink."); }
          else { p.tmp.levitation = 50 + rn(100); this.msg("You float up, out of reach of the floor.", "good"); }
          break;
      }
      return true;
    },

    // -------------------------------------------------------------- #ride ----
    canSaddle(m) { return m && m.tame && STEEDS.has(m.def.n); },
    // Apply a saddle to the tame pony or horse next to you.
    saddle(it, dir) {
      const p = this.p;
      if (!dir || dir[2] || (!dir[0] && !dir[1])) return false;
      const m = this.level.monsterAt(p.x + dir[0], p.y + dir[1]);
      if (!m) { this.msg("There is nothing there to saddle."); return false; }
      if (m.saddled) { this.msg(`The ${m.def.n} is already saddled.`); return false; }
      if (!STEEDS.has(m.def.n)) { this.msg(`You can't saddle a ${m.def.n}. (Ponies and horses carry riders.)`); return false; }
      // NetHack's use_saddle(): Dexterity, Charisma, tameness, your level and your riding skill
      let chance = this.stat("dex") + Math.floor(this.stat("cha") / 2) + (m.tame ? 20 : 0) + p.lvl * (m.tame ? 20 : 5);
      if (p.conf > 0 || this.has("fumble")) chance -= 20;
      chance += [-20, 0, 15, 30][Math.max(0, Math.min(3, this.skillLevel("riding")))];
      if (it.buc === "c") chance -= 50;
      if (rn(100) < chance) {
        this.msg(`You put the saddle on the ${m.def.n}.`, "good");
        this.inv = this.inv.filter((o) => o !== it);
        m.saddled = it;
        this.emit({ t: "gear" });
      } else this.msg(`The ${m.def.n} resists!`);
      return true;
    },
    // #ride: climb onto the saddled steed next to you, or get off the one you are on.
    ride(dir) {
      const p = this.p, L = this.level;
      if (p.steed) return this.dismount();
      const near = L.monsters.filter((m) => m.hp > 0 && m.saddled && m.tame && cheb(m.x, m.y, p.x, p.y) === 1);
      const m = dir && (dir[0] || dir[1]) ? L.monsterAt(p.x + dir[0], p.y + dir[1]) : near[0];
      if (!m) { this.msg("There is no saddled steed next to you. (Tame a pony or horse and apply a saddle to it.)"); return false; }
      if (!m.tame || !m.saddled) { this.msg(m.tame ? `Your ${m.def.n} is not saddled.` : `The ${m.def.n} will not let you.`); return false; }
      if (this.has("levitation")) { this.msg("You can't reach the saddle while you float."); return false; }
      if (p.trapped > 0 || p.held) { this.msg("You are stuck and cannot mount."); return false; }
      if (this.burden() >= 2) { this.msg("You can't do that while carrying so much stuff."); return false; }
      // NetHack's mount_steed(): a low-level rider on a nervous mount slips
      if (p.conf > 0 || this.has("fumble") || m.saddled.buc === "c" || p.lvl + 10 < rnd(20)) {
        this.msg(`You slip while trying to get on the ${m.def.n}.`, "bad");
        this.hurtPlayer(10 + rn(5), `slipping while mounting a ${m.def.n}`);
        return true;
      }
      L.monsters = L.monsters.filter((o) => o !== m);
      this.emit({ t: "move", who: "P", from: [p.x, p.y], to: [m.x, m.y] });
      p.x = m.x; p.y = m.y; p.steed = m; p.rideSteps = 0;
      this.msg(`You mount the ${m.def.n}.`, "good");
      this.emit({ t: "steed" });
      this.arrive();
      return true;
    },
    dismount(thrown = false) {
      const p = this.p, m = p.steed;
      if (!m) return false;
      const spot = this.freeSpots(1)[0];
      if (!spot) { this.msg("You can't. There isn't anywhere for you to stand."); return false; }
      p.steed = null;
      m.x = p.x; m.y = p.y; m.energy = 0;
      this.emit({ t: "move", who: "P", from: [p.x, p.y], to: spot });
      p.x = spot[0]; p.y = spot[1];
      this.level.monsters.push(m);
      this.msg(thrown ? `You fall off your ${m.def.n}!` : `You dismount your ${m.def.n}.`, thrown ? "bad" : "");
      if (thrown) this.hurtPlayer(10 + rn(10), `falling off a ${m.def.n}`);
      this.emit({ t: "steed" });
      if (!this.over) this.arrive();
      return true;
    },
    // Each step in the saddle is practice: a hundred of them count as one use of the skill.
    rideStep() {
      const p = this.p;
      if (!p.steed) return;
      if (++p.rideSteps > 100) { p.rideSteps = 0; this.trainSkill("riding"); }
    },
  });
}
