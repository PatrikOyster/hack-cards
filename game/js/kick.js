// NetHack's dokick(): kicking monsters, the things on the floor and the furniture.
import { ITEM, ITEMS, rand, rn, rnd, dice, pick, weighted, shuffle } from "./data.js";
import { DIR8, TREE, BARS, WALL, ICE, FLYING } from "./dungeon.js";

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const TREE_FRUIT = ["apple", "orange", "pear", "banana", "eucalyptus leaf"];
// what it takes to buy off a soldier with kicked or thrown gold
const BRIBE = { soldier: 100, sergeant: 250, lieutenant: 500, captain: 750 };

// NetHack's size classes, read off the scale a monster is drawn at: 0 tiny ... 4 huge
export const msize = (d) => (d.s < 0.4 ? 0 : d.s < 0.62 ? 1 : d.s < 1.0 ? 2 : d.s < 1.3 ? 3 : 4);
export const thickSkinned = (d) => (d.b === "dragon" && !/^baby/.test(d.n)) || /mumak|xorn|crocodile|titanothere|baluchitherium|mastodon/.test(d.n);
export const noHands = (d) => d.b !== "humanoid" || /^(ghost|shade)$/.test(d.n);

export function installKick(Game) {
  Object.assign(Game.prototype, {
    martial() { return this.has("kick") || !!this.p.skills?.martial || this.polyIs?.("sasquatch"); },
    // NetHack's set_wounded_legs(): no kicking until they mend
    woundLegs(n) { this.p.legs = Math.max(this.p.legs || 0, n); },
    kickOuch(what) {
      const p = this.p;
      this.msg("Ouch! That hurts!", "bad");
      if (!rn(3)) this.woundLegs(5 + rnd(5));
      this.hurtPlayer(rnd(this.stat("con") > 15 ? 3 : 5), `kicking ${what}`);
      return true;
    },
    kickDumb() {
      if (this.martial() || this.stat("dex") >= 16 || rn(3)) this.msg("You kick at empty space.");
      else { this.msg("Dumb move! You strain a muscle.", "bad"); this.woundLegs(5 + rnd(5)); }
      return true;
    },

    kick(dir) {
      const p = this.p, L = this.level;
      let [dx, dy] = dir || [0, 0];
      if (!dx && !dy) return this.sinkAt(p.x, p.y) ? this.kickSink() : (this.msg("You cannot kick yourself."), false);
      if (p.poly && (noHands(p.poly.def) && /^(snake|worm|blob|fungus|vortex|eye|light|ghost|lizard)$/.test(p.poly.def.b) || msize(p.poly.def) === 0)) { this.msg(/^(snake|worm)$/.test(p.poly.def.b) ? "You have no legs to kick with." : "You are too small to do any kicking."); return false; }
      if (p.steed) { this.msg(`You kick your ${p.steed.def.n}. It snorts, and does not care.`); return true; }
      if (p.legs > 0) { this.msg("Your leg is in no shape for kicking."); return false; }
      if (this.burden() >= 2) { this.msg("Your load is too heavy to balance yourself for a kick."); return false; }
      if (p.trapped > 0) { this.msg(p.trapKind === "pit" ? "There's not enough room to kick down here." : "You can't move your leg!"); return false; }
      if (p.engulfed) { this.msg(pick(["You can't move your leg!", "It's too slippery to kick.", "Your kick sinks into something soft."])); return true; }
      if ((p.conf > 0 && rand() < 0.4) || p.stun > 0) [dx, dy] = pick(DIR8);
      p.faced = [dx, dy];
      const x = p.x + dx, y = p.y + dy, lev = this.has("levitation");
      this.attacked?.();
      const m = L.monsterAt(x, y);
      if (m) return this.kickMonster(m, dx, dy);
      if (this.has("fumble") && !rn(3)) { this.msg("Your clumsy kick misses."); return true; }
      if (L.boulderAt(x, y)) return this.kickOuch("a boulder");
      // a statue that was only waiting for this
      if (this.statueTrapAt?.(x, y)) { this.wakeStatue(this.statueTrapAt(x, y)); return true; }
      if (L.open(x, y) && !L.closedDoor(x, y) && (L.itemsAt(x, y).length || L.gold.some((g) => g.x === x && g.y === y))) {
        const r = this.kickObject(x, y, dx, dy);
        if (r !== "ouch") return r;
        return this.kickOuch("something heavy");
      }
      if (L.closedDoor(x, y)) return lev ? this.kickOuch("a door") : this.kickDoor(x, y);
      // a good kick at the right piece of wall lays bare what it hides
      if (L.in(x, y) && L.tile(x, y) === WALL && L.secret?.[L.idx(x, y)] && !lev && rn(30) < Math.floor((this.stat("str") + this.stat("dex") + this.stat("con")) / 3)) { this.revealSecret(L.idx(x, y), "kick"); return true; }
      const sink = this.sinkAt(x, y);
      if (sink) return lev ? this.kickDumb() : this.kickSink(sink);
      const throne = this.throneAt(x, y);
      if (throne) {
        if (lev) return this.kickDumb();
        if ((this.Luck < 0 || throne.looted) && !rn(3)) {
          L.thrones = L.thrones.filter((t) => t !== throne);
          L.gold.push({ x, y, amount: rnd(200) });
          this.msg("CRASH! You destroy the throne.");
          this.emit({ t: "map" });
          return true;
        }
        if (this.Luck > 0 && !rn(3) && !throne.looted) {
          L.gold.push({ x, y, amount: 300 + rn(201) });
          for (let i = Math.min(6, this.Luck + 1); i > 0; i--) L.items.push({ x, y, item: this.makeItem(weighted(ITEMS.filter((it) => it.gem))) });
          this.msg("You kick loose some ornamental coins and gems!", "gold");
          throne.looted = true;
          return true;
        }
        if (!rn(4) && this.canDigDown()) { this.msg("The floor gives way beneath you!", "bad"); this.fallThrough(); return true; }
        return this.kickOuch("a throne");
      }
      const altar = this.altarAt(x, y);
      if (altar) {
        if (lev) return this.kickDumb();
        this.msg("You kick the altar.");
        this.altarWrath(altar);
        return rn(3) ? true : this.kickOuch("an altar");
      }
      const fountain = this.fountainAt(x, y);
      if (fountain) {
        if (lev) return this.kickDumb();
        this.msg("You kick the fountain.");
        if (!rn(3)) return this.kickOuch("a fountain");
        if (this.gear.boots && rn(3)) this.msg("Your boots get wet.");
        return true;
      }
      const grave = this.graveAt(x, y);
      if (grave) {
        if (lev) return this.kickDumb();
        if (rn(4)) return this.kickOuch("a headstone");
        if (["archeologist", "samurai"].includes(this.char.role) || (this.char.align === "lawful" && p.alignRec > -10)) this.adjAlign(-1);
        L.graves = L.graves.filter((g) => g !== grave);
        // what lies below stays buried, out of reach
        L.items.push({ x, y, item: this.makeItem(ITEM.rock, { qty: 1 + rn(3) }) });
        this.msg("The headstone topples over and breaks!");
        this.emit({ t: "map" });
        return true;
      }
      if (L.tile(x, y) === TREE) return this.kickTree(x, y);
      if (L.tile(x, y) === WALL || L.tile(x, y) === BARS) return this.kickOuch(L.tile(x, y) === BARS ? "iron bars" : "a wall");
      return this.kickDumb();
    },

    // NetHack's altar_wrath()
    altarWrath(altar) {
      const p = this.p, own = altar.align === this.char.align;
      if (own && p.alignRec > -rn(4)) {
        this.msg(`You feel the wrath of ${this.godName()}: "How darest thou desecrate my altar!"`, "bad");
        this.changeAttr("wis", -1);
        this.adjAlign(-1);
      } else {
        this.msg(`A voice (could it be ${this.godName(altar.align)}?) whispers: "Thou shalt pay, infidel!"`, "bad");
        if (this.Luck > -5 && rn(this.Luck + 6)) this.changeLuck(rn(20) ? -1 : -2);
      }
    },

    // Three times in four nothing; else fruit, once, or the bees that lived there, once.
    kickTree(x, y) {
      const L = this.level, k = L.idx(x, y);
      L.treeLoot ||= {};
      const state = L.treeLoot[k] || 0;
      if (rn(3)) { if (!rn(6) && !this.genocided.has("killer bee")) this.msg("You hear a low buzzing."); return this.kickOuch("a tree"); }
      if (rn(15) && !(state & 1)) {
        const id = pick(TREE_FRUIT), n = 8 - this.rnl(7);
        const spots = shuffle(DIR8.map(([ax, ay]) => [x + ax, y + ay]).filter(([ax, ay]) => L.open(ax, ay) && !L.closedDoor(ax, ay)));
        if (spots.length) {
          for (let i = 0; i < n; i++) { const [ax, ay] = spots[i % spots.length]; const it = this.makeItem(ITEM[id], { buc: "u" }); const fi = L.itemsAt(ax, ay).find((f) => f.item.def === it.def && f.item.buc === it.buc && !f.price); if (fi) fi.item.qty = (fi.item.qty || 1) + 1; else L.items.push({ x: ax, y: ay, item: it }); }
          this.msg(n > 1 ? `Some ${ITEM[id].name}s fall from the tree!` : `${/^[aeiou]/.test(id) ? "An" : "A"} ${ITEM[id].name} falls from the tree!`, "good");
          L.treeLoot[k] = state | 1;
          return true;
        }
      }
      if (!(state & 2)) {
        L.treeLoot[k] = state | 2;
        const bees = this.genocided.has("killer bee") ? [] : this.spawnNear("killer bee", this.rnl(4) + 2);
        this.msg(bees.length ? "You've attracted the tree's former occupants!" : "You smell stale honey.", bees.length ? "bad" : "");
        return true;
      }
      return this.kickOuch("a tree");
    },

    // NetHack's kick_monster() and kickdmg()
    kickMonster(m, dx, dy) {
      const p = this.p, L = this.level, n = m.def.n, d = m.def, martial = this.martial();
      if (m.peaceful && !m.tame && this.interactive && p.attackAt !== m.uid && !(p.conf > 0) && !(p.stun > 0)) {
        p.attackAt = m.uid;
        this.msg(`Really kick the peaceful ${n}? Kick it again to do so.`, "hint");
        return false;
      }
      p.attackAt = null;
      this.emit({ t: "attack", who: "P", to: [m.x, m.y] });
      if (m.mimic) { m.mimic = false; this.msg(`Wait! That's a ${n}!`, "bad"); }
      const slept = m.asleep || m.sleepT > 0;
      if (m.peaceful && !m.tame) { if (m.shk) this.angerShopkeeper(m); else this.provoke(m); }
      m.asleep = false; m.aware = true;
      if (this.has("levitation") && !rn(3) && msize(d) === 0 && !d.fx?.fly) { this.msg("Floating in the air, you miss wildly!"); this.kickPassive(m, false); return true; }
      const room = this.capacity(), free = room - this.invWeight();
      let clumsy = false, sure = false;
      if (free < (room * 3) / 10) {
        if (!rn(free < room / 10 ? 2 : free < room / 5 ? 3 : 4)) {
          if (martial && !rn(2)) sure = true;
          else { this.msg("Your clumsy kick does no damage."); this.kickPassive(m, false); return true; }
        }
        if (!sure) { if (free < room / 10) clumsy = true; else if (!rn(free < room / 5 ? 2 : 3)) clumsy = true; }
      }
      if (!sure) {
        const body = this.gear.body;
        if (this.has("fumble")) clumsy = true;
        else if (body && (body.def.wt >= 350 || /dragon scale/.test(body.def.id)) && this.stat("dex") < rnd(25)) clumsy = true;
        else if (this.gear.shield?.def.big && this.stat("dex") < rnd(25)) clumsy = true;
      }
      this.msg(`You kick the ${n}.`);
      const big = msize(d) >= 3, thick = thickSkinned(d);
      if (!sure && !rn(clumsy ? 3 : 4) && (clumsy || !big) && !(m.blindT > 0) && !m.trappedT && !thick && !d.fx?.sea && !/^(blob|fungus|light|vortex|worm|cube|mimic)$/.test(d.b)
        && !slept && !(m.conf > 0) && !(m.paraT > 0) && d.sp >= 12) {
        if (!noHands(d) && !rn(martial ? 5 : 3)) { this.msg(`The ${n} blocks your ${clumsy ? "clumsy " : ""}kick.`); this.kickPassive(m, false); return true; }
        const over = this.overOf(m);
        const spots = shuffle(DIR8.filter(([ax, ay]) => L.canStep(m.x, m.y, ax, ay, true, over) && !this.occupied(m.x + ax, m.y + ay) && !L.closedDoor(m.x + ax, m.y + ay) && cheb(m.x + ax, m.y + ay, p.x, p.y) <= 1));
        if (spots.length) {
          const [ax, ay] = spots[0];
          this.emit({ t: "move", who: m.uid, from: [m.x, m.y], to: [m.x + ax, m.y + ay] });
          m.x += ax; m.y += ay;
          const how = d.fx?.teleport ? "teleports" : d.fx?.fly ? "swoops" : /^(snake|worm|blob)$/.test(d.b) ? "slides" : "jumps";
          this.msg(`The ${n} ${how}, ${clumsy ? "easily" : "nimbly"} evading your ${clumsy ? "clumsy " : ""}kick.`);
          this.kickPassive(m, false);
          return true;
        }
      }
      let dmg = Math.floor((this.stat("str") + this.stat("dex") + this.stat("con")) / 15);
      const boots = this.gear.boots;
      if (boots?.def.effect === "kick") dmg += 5;
      if (clumsy) dmg = Math.floor(dmg / 2);
      if (thick) dmg = 0;
      if (n === "shade" && !(boots?.buc === "b")) { this.msg("Your kick passes harmlessly through the shade."); return true; }
      if (m.tame) {
        // NetHack's abuse_dog(): a pet takes only so much
        m.abused = (m.abused || 0) + 1;
        if (m.abused >= (Game.DOMESTIC.includes(n) ? 10 : 5)) { m.tame = false; m.peaceful = false; m.wasTame = true; this.msg(`The ${n} growls! It has had enough of you.`, "bad"); }
        else { m.flee = Math.max(m.flee || 0, dmg ? rnd(dmg) : 1); this.msg(`The ${n} yelps!`); }
      }
      let train = false;
      if (dmg > 0) {
        dmg = rnd(dmg);
        if (martial) { if (dmg > 1) train = true; dmg += rn(Math.floor(this.stat("dex") / 2) + 1); }
      }
      if (boots?.buc === "b" && (this.mfx(m).undead || d.cls === "demon" || d.cls === "undead")) dmg += rnd(4);
      if (boots) dmg += boots.ench || 0;
      dmg += this.ringBonus("damage");
      if (dmg > 0) this.hurtMonster(m, dmg, "killed");
      if (train) this.trainSkill("martial");
      if (m.hp > 0 && martial && !big && !rn(3) && !(m.paraT > 0) && !m.trappedT && p.held !== m.uid && !m.shk) {
        if (L.canStep(m.x, m.y, dx, dy, true, this.overOf(m)) && !this.occupied(m.x + dx, m.y + dy) && !L.closedDoor(m.x + dx, m.y + dy)) {
          this.msg(`The ${n} reels from the blow.`);
          this.emit({ t: "move", who: m.uid, from: [m.x, m.y], to: [m.x + dx, m.y + dy] });
          m.x += dx; m.y += dy;
          const t = this.trapAt(m.x, m.y);
          if (t) this.monsterTrap(m, t);
        }
      }
      if (!this.over) this.kickPassive(m, true);
      return true;
    },
    // What kicking it does to you: stone through bare feet, a floating eye's gaze even when you miss.
    kickPassive(m, hit) {
      const pas = this.mfx(m).passive, n = m.def.n;
      if (!pas || this.over) return;
      if (pas === "stone") {
        if (hit && !this.gear.boots) { this.msg(`You kick the ${n} with your bare feet.`, "bad"); this.startStoning(`kicking a ${n} barefoot`); }
        return;
      }
      if (!hit && !(pas === "paralyze" && m.def.b === "eye")) return;
      if (m.hp > 0 || pas !== "paralyze") this.passive(m);
    },

    // NetHack's really_kick_object(). Returns true when the kick is done, "ouch" when it only hurt.
    kickObject(x, y, dx, dy) {
      const p = this.p, L = this.level, martial = this.martial();
      const stack = L.itemsAt(x, y), gold = L.gold.find((g) => g.x === x && g.y === y);
      if (!stack.length) return this.kickGold(gold, dx, dy);
      const fi = stack[stack.length - 1], it = fi.item, d = it.def;
      if (d.corpse?.fx?.stone && !this.gear.boots && !this.has("stoneres")) {
        this.msg(`You kick the ${d.name} with your bare feet.`, "bad");
        this.startStoning(`kicking a ${d.name} barefoot`);
        return true;
      }
      if (d.statue) { this.msg("Thump!"); return !rn(3) || martial ? true : "ouch"; }
      let range = Math.floor(this.stat("str") / 2 - this.itemWeight({ ...it, qty: 1, contents: it.contents }) / 40);
      if (martial) range += rnd(3);
      if (L.liquid(x, y)) range = Math.floor(range / 3) + 1;
      else if (L.tile(x, y) === ICE) range += rnd(3);
      if (!L.canStep(x, y, dx, dy, false, FLYING) || L.closedDoor(x + dx, y + dy)) range = 1;
      const shop = !!fi.price && this.shopAt(x, y), shk = shop ? this.shopkeeper() : null;
      const charge = () => {
        // you break it, you bought it
        if (!shk || !shk.peaceful) return;
        const cost = fi.price * (it.qty || 1);
        if (p.gold >= cost) { p.gold -= cost; shk.gold = (shk.gold || 0) + cost; this.msg(`${shk.shkName} makes you pay ${cost} gold for the damage.`, "bad"); }
        else this.angerShopkeeper(shk);
      };
      if (d.cat === "box") {
        const trapped = it.trap;
        if (range < 2) this.msg("THUD!");
        const broke = (it.contents || []).filter((c) => (c.def.cat === "potion" || c.def.id === "mirror" || c.def.id === "egg") && !rn(3));
        if (broke.length) { it.contents = it.contents.filter((c) => !broke.includes(c)); this.msg("You hear a muffled shatter."); if (broke.some((c) => c.def.id === "mirror")) this.changeLuck(-2); }
        const spring = () => { if (trapped) { this.boxTrap(it); it.trap = null; } };
        if (it.locked) {
          if (!rn(5) || (martial && !rn(2))) { this.msg("WHAMM! You break open the lock!"); it.locked = false; it.lockKnown = true; this.emit({ t: "door", x, y, kind: "break" }); spring(); return true; }
        } else if (!it.opened && (!rn(3) || (martial && !rn(2)))) { this.msg("The lid slams open, then falls shut."); it.lockKnown = true; spring(); return true; }
        if (range < 2) return true;
      }
      // fragile things should not be kicked
      if (d.cat === "potion" || d.id === "mirror" || d.id === "egg" || d.id === "melon" || d.id === "cream pie" || d.id === "lenses") {
        L.items = L.items.filter((f) => f !== fi);
        if (d.cat === "potion") { this.msg(`${cap(this.itemName(it, true))} shatter${(it.qty || 1) > 1 ? "" : "s"}!`); this.shatter({ ...it, qty: 1 }, [x, y], null); }
        else if (d.id === "mirror" || d.id === "lenses") { this.msg(`${cap(this.itemName(it, true))} shatter${(it.qty || 1) > 1 ? "" : "s"} into a thousand pieces!`, "bad"); if (d.id === "mirror") this.changeLuck(-2); }
        else this.msg(d.id === "cream pie" ? "What a mess!" : "Splat!");
        charge();
        return true;
      }
      if (range < 2) { if (d.cat !== "box") this.msg("Thump!"); return !rn(3) || martial ? true : "ouch"; }
      // one of a pile flies off
      let one = it;
      if ((it.qty || 1) > 1) { it.qty--; one = { ...it, uid: this.newUid(), qty: 1 }; }
      else L.items = L.items.filter((f) => f !== fi);
      const path = [];
      let cx = x, cy = y, target = null;
      for (let i = 1; i < range; i++) {
        if (!L.canStep(cx, cy, dx, dy, false, FLYING) || L.closedDoor(cx + dx, cy + dy)) break;
        cx += dx; cy += dy; path.push([cx, cy]);
        const m = L.monsterAt(cx, cy);
        if (m) { target = m; break; }
      }
      if (L.tile(x, y) === ICE) this.msg(`Whee! The ${this.baseName(one)} slides across the ice.`);
      let hit = false;
      if (target) {
        const dex = this.stat("dex");
        const tmp = -1 + this.Luck + this.mac(target) + p.lvl + this.ringBonus("accuracy") + (dex < 4 ? -3 : dex < 6 ? -2 : dex < 8 ? -1 : dex >= 14 ? dex - 14 : 0) + (target.asleep || target.sleepT > 0 ? 2 : 0);
        hit = tmp >= rnd(20);
        if (target.shk && target.peaceful && shop) hit = false;
      }
      this.emit({ t: "throw", uid: one.uid, item: one, from: [x, y], path, hit, shatter: false, fired: false, target: !!target, kicked: true });
      if (target && target.shk && target.peaceful && shop) this.msg(`${target.shkName} catches the ${this.baseName(one)} and puts it back.`);
      else if (target && hit) {
        const m = target;
        this.msg(`The ${this.baseName(one)} hits the ${m.def.n}.`);
        if (m.peaceful && !m.tame) this.provoke(m);
        m.asleep = false; m.aware = true;
        this.hurtMonster(m, Math.max(1, d.cat === "weapon" ? dice(...d.dmg) + (one.ench || 0) : rnd(2)), "killed");
      } else if (target) this.msg(`The ${this.baseName(one)} misses the ${target.def.n}.`);
      if (L.liquid(cx, cy) && !d.relic) { if (this.sees(cx, cy)) this.msg("It sinks without a trace."); this.emit({ t: "drop", uid: one.uid }); return true; }
      const landed = { x: cx, y: cy, item: one, dropped: !shop };
      if (shop) {
        if (this.shopAt(cx, cy)) landed.price = fi.price;
        else if (shk?.peaceful) { this.msg(`${shk.shkName} shouts: "Thief! That was mine!"`, "bad"); this.angerShopkeeper(shk); landed.dropped = true; }
      }
      L.items.push(landed);
      return true;
    },

    kickGold(g, dx, dy) {
      const p = this.p, L = this.level, martial = this.martial();
      if (!g) return true;
      const { x, y } = g;
      if (g.amount > 1 && rn(20)) {
        this.msg("Thwwpingg!");
        this.msg(`You ${pick(["scatter the coins", "knock coins all over the place", "send coins flying in all directions"])}!`);
        const spots = shuffle(DIR8.map(([ax, ay]) => [x + ax, y + ay]).filter(([ax, ay]) => L.open(ax, ay) && !L.closedDoor(ax, ay) && !(ax === p.x && ay === p.y))).slice(0, rn(3) + 1);
        if (!spots.length) return true;
        L.gold = L.gold.filter((o) => o !== g);
        let left = g.amount;
        spots.forEach(([ax, ay], i) => {
          const part = i === spots.length - 1 ? left : Math.max(1, Math.min(left, Math.floor(g.amount / spots.length) + rn(5) - 2));
          left -= part;
          if (part <= 0) return;
          const m = L.monsterAt(ax, ay);
          if (m && !m.asleep && !(m.sleepT > 0)) return void this.goldHits(m, part);
          const o = L.gold.find((q) => q.x === ax && q.y === ay);
          if (o) o.amount += part; else L.gold.push({ x: ax, y: ay, amount: part });
        });
        this.emit({ t: "map" });
        return true;
      }
      if (g.amount > 300) { this.msg("Thump!"); return !rn(3) || martial ? true : "ouch"; }
      let range = Math.floor(this.stat("str") / 2 - g.amount / 100 / 40) + (martial ? rnd(3) : 0);
      if (!L.canStep(x, y, dx, dy, false, FLYING) || L.closedDoor(x + dx, y + dy)) range = 1;
      if (range < 2) { this.msg("Thump!"); return true; }
      L.gold = L.gold.filter((o) => o !== g);
      let cx = x, cy = y, target = null;
      for (let i = 1; i < range; i++) {
        if (!L.canStep(cx, cy, dx, dy, false, FLYING) || L.closedDoor(cx + dx, cy + dy)) break;
        cx += dx; cy += dy;
        const m = L.monsterAt(cx, cy);
        if (m) { target = m; break; }
      }
      this.msg("The gold skitters across the floor.");
      if (target && !target.asleep && !(target.sleepT > 0)) this.goldHits(target, g.amount);
      else if (!L.liquid(cx, cy)) { const o = L.gold.find((q) => q.x === cx && q.y === cy); if (o) o.amount += g.amount; else L.gold.push({ x: cx, y: cy, amount: g.amount }); }
      this.emit({ t: "map" });
      return true;
    },
    // NetHack's ghitm(): whoever the gold reaches keeps it, and a soldier may take it as a bribe
    goldHits(m, amount) {
      const p = this.p, n = m.def.n;
      m.gold = (m.gold || 0) + amount;
      if (m.shk) { this.msg(m.peaceful ? `${m.shkName} catches the gold. "Thank you for your contribution!"` : `${m.shkName} snatches the gold.`); return; }
      this.msg(`The ${n} catches the gold.`);
      const need = BRIBE[n];
      if (need && !m.peaceful) {
        if (amount > need + Math.floor((p.gold + p.lvl * rn(5)) / Math.max(1, this.stat("cha")))) { m.peaceful = true; m.flee = 0; this.msg(`"That should do. Now beat it!"`, "good"); }
        else this.msg(`"That's not enough, coward!"`, "bad");
      } else if (m.priest && m.peaceful) this.msg(`"Thank you for your contribution."`);
    },
  });
}
