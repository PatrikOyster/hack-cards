// Autoplay bot: explores, fights, plays its cards and takes the stairs.
import { CORPSE_FX } from "./data.js";
import { DIR8, STAIRS, WALL, CORRIDOR } from "./dungeon.js";
import { rand, pick } from "./data.js";

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const avgDmg = (it) => (it.def.dmg[0] * (it.def.dmg[1] + 1)) / 2 + (it.enchKnown ? it.ench : 0);
const isEye = (m) => m.def.fx?.passive === "paralyze" && m.def.b === "eye";

export class Bot {
  constructor() { this.reset(); }
  reset() { this.banned = new Set(); this.levelTurns = 0; this.lastDepth = 0; this.lastPos = ""; this.still = 0; this.experimentCooldown = 8; this.hist = []; this.calm = 0; }

  // Wraps the real decision: a "use" that keeps failing (a cursed cloak over the armour
  // we want off, say) is given up on instead of tried forever.
  decide(game) {
    this.banned = this.banned || new Set();
    // swallowed: there is nothing to do but hit the thing from inside
    if (game.p.engulfed) return { kind: "move", dx: 1, dy: 0 };
    let a = this.think(game);
    // in a monster's shape some things cannot be done: fight on with what the shape has
    // (a thing the body cannot use is left out, and the bot thinks again)
    this.skip = null;
    for (let i = 0; i < 8 && game.p.poly; i++) {
      const b = this.inShape(game, a);
      if (b) { a = b; break; }
      (this.skip ||= new Set()).add(a.uid);
      a = this.think(game);
    }
    this.skip = null;
    if (a.kind === "use") {
      // the same use, giving the same message, again and again: it is not working
      const said = String(game.log.at(-1)?.text ?? game.log.at(-1) ?? "");
      this.useTries = this.lastUse === a.uid && this.lastSaid === said ? (this.useTries || 0) + 1 : 1;
      this.lastUse = a.uid; this.lastSaid = said;
      if (this.useTries > 6) this.banned.add(a.uid);
    }
    if (a.uid != null && this.banned.has(a.uid) && (a.kind === "use" || a.kind === "drop")) {
      const L = game.level, p = game.p;
      const free = DIR8.filter(([dx, dy]) => L.canStep(p.x, p.y, dx, dy) && !L.monsterAt(p.x + dx, p.y + dy));
      if (free.length) { const [dx, dy] = pick(free); a = { kind: "move", dx, dy }; } else a = { kind: "rest" };
    }
    // nothing has come of the last few tries: let time pass
    if (game.turn === this.seenTurn) { if (++this.idle > 3) { this.idle = 0; a = { kind: "rest" }; } } else { this.idle = 0; this.seenTurn = game.turn; }
    // whatever made it want to move: never into a magic portal off the main road
    if (a.kind === "move" && game.branch === "D") { const L = game.level, p = game.p; if (L.portal && L.portal.x === p.x + a.dx && L.portal.y === p.y + a.dy) a = { kind: "rest" }; }
    return a;
  }
  // What a body without hands, limbs or voice refuses is not tried: a shut door is kicked
  // in, and a foe that would have been shot at is closed with instead.
  inShape(game, a) {
    const L = game.level, p = game.p, f = game.formBody();
    if (!f) return a;
    if (a.kind === "move") {
      const nx = p.x + a.dx, ny = p.y + a.dy;
      if (L.closedDoor(nx, ny) && !L.monsterAt(nx, ny) && (f.nohands || f.tiny) && !(f.amorphous && !game.inv.length && !p.gold)) return f.nolimbs || f.tiny ? { kind: "rest" } : { kind: "kick", dir: [a.dx, a.dy] };
      return a;
    }
    const kind = a.kind === "cast" ? "castSpell" : a.kind;
    const it = a.uid != null ? game.inv.find((i) => i.uid === a.uid) : null;
    const worn = a.kind === "use" && it && ["weapon", "armor", "ring"].includes(it.def.cat) && !it.worn && game.formRefuses(it, it.def.cat === "weapon" ? "weapon" : it.def.slot || it.def.cat);
    if (!worn && !game.formBlocks(kind, [a.uid, a.dir])) return a;
    if (it && !this.skip?.has(a.uid)) return null;             // think again without it
    const foes = L.monsters.filter((m) => m.hp > 0 && !m.tame && !m.peaceful && game.sees(m.x, m.y));
    const near = foes.sort((x, y) => Math.max(Math.abs(x.x - p.x), Math.abs(x.y - p.y)) - Math.max(Math.abs(y.x - p.x), Math.abs(y.y - p.y)))[0];
    const free = DIR8.filter(([dx, dy]) => L.canStep(p.x, p.y, dx, dy) && !L.closedDoor(p.x + dx, p.y + dy));
    if (near) {
      const d = (x, y) => Math.max(Math.abs(near.x - x), Math.abs(near.y - y));
      if (d(p.x, p.y) === 1) return { kind: "move", dx: near.x - p.x, dy: near.y - p.y };
      const step = free.filter(([dx, dy]) => !L.monsterAt(p.x + dx, p.y + dy)).sort((s, t) => d(p.x + s[0], p.y + s[1]) - d(p.x + t[0], p.y + t[1]))[0];
      if (step && d(p.x + step[0], p.y + step[1]) < d(p.x, p.y)) return { kind: "move", dx: step[0], dy: step[1] };
    }
    const open = free.filter(([dx, dy]) => !L.monsterAt(p.x + dx, p.y + dy));
    if (open.length) { const [dx, dy] = pick(open); return { kind: "move", dx, dy }; }
    return { kind: "rest" };
  }
  think(game) {
    const p = game.p, L = game.level, inv = this.skip || this.banned?.size ? game.inv.filter((i) => !this.skip?.has(i.uid) && !this.banned?.has(i.uid)) : game.inv;
    if (game.levelKey() !== this.lastDepth) { this.lastDepth = game.levelKey(); this.levelTurns = 0; }
    this.levelTurns++;
    this.experimentCooldown--;
    const pos = p.x + "," + p.y;
    this.still = pos === this.lastPos ? this.still + 1 : 0;
    // pacing back and forth between two squares (a monster seen from one but not the other):
    // forget about hunting for a while and get on with the level
    this.hist = [...(this.hist || []).slice(-9), pos];
    if (this.calm > 0) this.calm--;
    else if (this.hist.length >= 10 && new Set(this.hist).size <= 3) { this.calm = 40; this.hist = []; }
    this.lastPos = pos;

    // an identify scroll waits for a choice: unknown kinds first, then gear
    if (game.pendingIdentify) {
      const c = game.identifiable();
      const best = c.find((i) => !game.isKnown(i) && i.def.cat === "wand") || c.find((i) => !game.isKnown(i)) || c.find((i) => i.worn) || c[0];
      if (best) return { kind: "pick", uid: best.uid };
    }

    const visible = L.monsters.filter((m) => m.hp > 0 && game.sees(m.x, m.y) && !m.peaceful && !m.mimic);
    // caught in the vault: do as the guard says, leave the gold and keep at his heels
    if (L.guard?.phase === "lead" && !visible.length) {
      const gd = game.vaultGuard();
      if (p.gold > 0) return { kind: "dropGold" };
      if (gd) { const s = Math.max(Math.abs(gd.x - p.x), Math.abs(gd.y - p.y)) > 1 && this.stepToward(game, [[gd.x, gd.y]], true); return s ? { kind: "move", dx: s[0], dy: s[1] } : { kind: "rest" }; }
    }
    // what would weigh us down is left where it lies; skills are advanced as soon as they can be
    const tooHeavy = (item) => !item.def.container && !item.def.corpse && game.burdenAt(game.invWeight() + game.itemWeight(item)) > game.burden();
    for (const name of Object.keys(p.skills || {})) if (game.canEnhance(name)) game.enhance(name);
    // NetHack players pray when their HP is very low (and the god has had time to calm down)
    if ((p.hp < 6 || p.hp * 7 < p.maxhp) && p.prayTimeout < 100 && !p.anger && game.Luck >= 0 && p.alignRec >= 0) return { kind: "pray" };
    const horn = inv.find((i) => i.def.id === "unicorn horn" && i.buc !== "c");
    if (horn && (p.conf > 0 || p.stun > 0 || (p.blind > 0 && !p.face))) return { kind: "use", uid: horn.uid };
    if (game.fountainAt(p.x, p.y) && !visible.length && p.hp > p.maxhp / 2 && !game.has("levitation") && this.drankAt !== game.turn - 1 && Math.random() < 0.5) { this.drankAt = game.turn; return { kind: "quaffFountain" }; }
    if (game.unpaid().length || (game.curShop()?.angry && game.p.gold > 1000 + game.depth * 100 && game.shopkeeper())) return { kind: "pay" };
    const adjacent = visible.filter((m) => cheb(m.x, m.y, p.x, p.y) === 1 && L.canStep(p.x, p.y, Math.sign(m.x - p.x), Math.sign(m.y - p.y)));
    const find = (pred) => inv.find(pred);

    // floating rings and the like keep us from the stairs and the floor
    const nuisance = inv.find((i) => i.worn && !i.botStuck && /levitation|aggravate|fumble|dunce|restful/.test(i.def.effect || ""));
    if (nuisance) { nuisance.botNo = true; if (nuisance.buc === "c" && nuisance.bucKnown) nuisance.botStuck = true; else return { kind: "use", uid: nuisance.uid }; }

    // emergencies
    if (p.strangle && game.gear.amulet) {
      if (game.gear.amulet.buc !== "c") return { kind: "use", uid: game.gear.amulet.uid };
      const rc = find((i) => i.def.cat === "scroll" && (!game.isKnown(i) || i.def.id === "scroll of remove curse"));
      if (rc) return { kind: "use", uid: rc.uid };
    }
    // spells: what we know well enough and have the power for
    const spell = (id) => { const s = p.spells?.[id], d = s && game.spellDef(id); return s && s.know > 0 && !(p.stun > 0) && !(p.conf > 0) && p.pw >= d.level * 5 && p.nutrition > 60 && game.burden() < 4 && game.spellFail(id) <= 35 ? id : null; };
    if (p.hp < p.maxhp * 0.5) { const h = spell("extra healing") || spell("healing"); if (h) return { kind: "cast", id: h, dir: [0, 0] }; }
    // badly hurt with something at our throat: write Elbereth in the dust, and stay on it while it holds
    const scared = adjacent.filter((m) => game.respectsElbereth(m));
    if (p.hp < p.maxhp * 0.6 && scared.length && game.elberethAt(p.x, p.y)) return { kind: "rest" };
    if (p.hp < p.maxhp * 0.4 && scared.length === adjacent.length && adjacent.length && !game.engravingAt(p.x, p.y) && !game.has("levitation") && !p.blind && ![2, 5].includes(L.tile(p.x, p.y)) && !game.featureAt(p.x, p.y) && this.wroteAt !== game.turn - 1) {
      this.wroteAt = game.turn;
      return { kind: "engrave" };
    }
    if (p.hp < p.maxhp * 0.4) {
      const heal = find((i) => game.isKnown(i) && /healing/.test(i.def.id)) || find((i) => i.def.cat === "potion" && !game.isKnown(i));
      if (heal) return { kind: "use", uid: heal.uid };
      const tele = find((i) => game.isKnown(i) && i.def.id === "scroll of teleportation");
      if (tele && adjacent.length) return { kind: "use", uid: tele.uid };
    }
    // food poisoning: any healing potion cures it
    if (p.sick) { const cure = find((i) => game.isKnown(i) && /healing/.test(i.def.id)) || find((i) => i.def.cat === "potion" && !game.isKnown(i)); if (cure) return { kind: "use", uid: cure.uid }; }
    // eat a safe, fresh corpse at our feet when peckish (or when it grants something)
    if (!adjacent.length) {
      const c = game.floorHere().map((f) => f.item).find((it) => {
        if (!it.def.corpse) return false;
        const fx = CORPSE_FX[it.def.corpse.n] || {};
        if (fx.tainted || fx.acid || fx.stone || /zombie|mummy|trice/.test(it.def.corpse.n) || game.freshness(it) !== "fresh" || (fx.poison && !game.poisonRes())) return false;
        return p.nutrition < 1300 || (fx.gift && p.nutrition < 1700);
      });
      if (c && !game.has("levitation")) return { kind: "eatFloor" };
    }
    if (["Hungry", "Weak", "Fainting"].includes(game.nutritionState())) {
      const food = find((i) => i.def.cat === "food" && !(i.def.corpse && game.freshness(i) !== "fresh"));
      if (food) return { kind: "use", uid: food.uid };
    }

    // fight
    const targets = adjacent.filter((m) => !isEye(m) || p.blind);
    if (targets.length) {
      const m = targets.sort((a, b) => a.hp - b.hp)[0];
      const bolt = m.hp > 3 && (spell("force bolt") || spell("drain life"));
      if (bolt) return { kind: "cast", id: bolt, dir: [m.x - p.x, m.y - p.y] };
      // with a bow in hand, shoot point blank instead of bashing
      const bow = game.gear.weapon?.def.launcher, ar = bow && inv.find((i) => i.def.ammo === bow);
      if (ar) return { kind: "throw", uid: ar.uid, dir: [m.x - p.x, m.y - p.y] };
      return { kind: "move", dx: m.x - p.x, dy: m.y - p.y };
    }
    // zap wands at dangerous monsters in a line
    for (const m of visible) {
      const dx = m.x - p.x, dy = m.y - p.y, d = cheb(m.x, m.y, p.x, p.y);
      if (d < 2 || d > 7 || isEye(m)) continue;
      if (!(dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy))) continue;
      if (m.def.lv < p.lvl - 1 && m.def.lv < 4) continue;
      const wand = find((i) => i.def.cat === "wand" && (i.charges > 0 || !game.isKnown(i)) && !(game.isKnown(i) && i.def.ray === "dig"));
      if (wand) return { kind: "use", uid: wand.uid, dir: [Math.sign(dx), Math.sign(dy)] };
    }

    // throw daggers, spears and nasty flasks at monsters coming down a clear line
    const clear = (m, dx, dy) => { let x = p.x, y = p.y; while (x !== m.x || y !== m.y) { if (!L.canStep(x, y, dx, dy)) return false; x += dx; y += dy; if ((x !== m.x || y !== m.y) && L.monsterAt(x, y)) return false; } return true; };
    for (const m of visible) {
      const dx = m.x - p.x, dy = m.y - p.y, d = cheb(m.x, m.y, p.x, p.y);
      const bow = game.gear.weapon?.def.launcher, arrows = bow && find((i) => i.def.ammo === bow);
      if (d < (arrows ? 1 : 2) || d > (arrows ? 10 : 6) || isEye(m) || (m.def.sp === 0 && !arrows)) continue;
      if (!(dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy))) continue;
      const dir = [Math.sign(dx), Math.sign(dy)];
      if (!clear(m, ...dir)) continue;
      const flask = m.def.lv >= 2 && !m.sleepT && find((i) => i.def.cat === "potion" && game.isKnown(i) && ["potion of sleeping", "potion of confusion", "potion of blindness", "potion of sickness"].includes(i.def.id));
      if (flask) return { kind: "throw", uid: flask.uid, dir };
      if (arrows) return { kind: "throw", uid: arrows.uid, dir };
      const missile = d <= 6 && find((i) => i.def.cat === "weapon" && i.def.thrown && !i.def.ammo && !i.worn);
      if (missile) return { kind: "throw", uid: missile.uid, dir };
    }

    // study the spellbooks we carry when it is quiet
    if (!visible.length && !p.blind && p.hp > p.maxhp * 0.7) {
      const book = find((i) => i.def.cat === "spellbook" && i.def.spell && !(i.bucKnown && i.buc === "c") && !(game.isKnown(i) && (p.spells[i.def.spell]?.know > 2000 || i.def.level > 2 + Math.floor(p.lvl / 2))));
      if (book) return { kind: "use", uid: book.uid };
    }
    // gear up when nothing is next to us
    if (!adjacent.length) {
      const g = game.gear;
      // a bow counts as good as its arrows while we have plenty of them
      const score = (i) => i.def.launcher ? (inv.some((a) => a.def.ammo === i.def.launcher && a.qty >= 5) ? 6 : 0) : avgDmg(i);
      const bestW = inv.filter((i) => i.def.cat === "weapon" && !i.def.ammo).sort((a, b) => score(b) - score(a))[0];
      if (bestW && bestW !== g.weapon && (!g.weapon || (g.weapon.buc !== "c" && score(bestW) > score(g.weapon) + 0.4))) return { kind: "use", uid: bestW.uid };
      for (const a of inv.filter((i) => i.def.cat === "armor" && !i.worn)) {
        const cur = g[a.def.slot];
        if (!cur || (cur.buc !== "c" && a.def.ac > cur.def.ac + (cur.enchKnown ? cur.ench : 0))) return { kind: "use", uid: a.uid };
      }
      if (this.experimentCooldown <= 0 && !visible.length) {
        const ring = find((i) => i.def.cat === "ring" && !i.worn && !i.botNo && (!g.ringL || !g.ringR) && !(game.isKnown(i) && (i.def.bad || /levitation|aggravate|teleportitis|hunger|polymorph/.test(i.def.effect || ""))));
        const amu = !g.amulet && find((i) => i.def.cat === "amulet" && !(game.isKnown(i) && i.def.bad));
        const scroll = find((i) => i.def.cat === "scroll" && (!game.isKnown(i) || ["scroll of identify", "scroll of enchant weapon", "scroll of enchant armor", "scroll of magic mapping"].includes(i.def.id)));
        const potion = p.hp >= p.maxhp * 0.8 && find((i) => i.def.cat === "potion" && !game.isKnown(i));
        const choice = pick([ring, amu, scroll, potion].filter(Boolean));
        if (choice) { this.experimentCooldown = 10 + Math.floor(rand() * 10); return { kind: "use", uid: choice.uid }; }
      }
      // keep the hand readable: drop spare gear
      if (inv.length > 12) {
        const junk = inv.find((i) => !i.worn && !i.def.ammo && !i.def.launcher && (i.def.cat === "weapon" || i.def.cat === "armor"));
        if (junk) return { kind: "drop", uid: junk.uid };
      }
      // take off a known bad ring
      const bad = [g.ringL, g.ringR].find((r) => r && game.isKnown(r) && r.def.bad && r.buc !== "c");
      if (bad) return { kind: "use", uid: bad.uid };
    }

    // rest up when nothing is around
    if (!visible.length && p.hp < p.maxhp * 0.65 && game.nutritionState() !== "Weak" && this.still < 60) return { kind: "rest" };

    // boxes at your feet
    const boxHere = game.floorHere().find((f) => f.item.def.container && !f.item.opened && !f.price && (f.item.forceTries || 0) < 8);
    if (boxHere && !visible.length && !game.has("levitation")) { boxHere.item.forceTries = (boxHere.item.forceTries || 0) + (boxHere.item.locked ? 0 : 0.5); return { kind: "openBox" }; }

    // stairs
    const onStairs = L.tile(p.x, p.y) === STAIRS && !(L.branch && L.branch.x === p.x && L.branch.y === p.y); // the bot keeps to the main dungeon
    // what can be walked to from here (doors open or not): the rest is no goal
    const reach = this.reachMap(game), can = ([x, y]) => reach[L.idx(x, y)] >= 0;
    const explored = this.frontier(game).filter(can).length === 0;
    if (onStairs && !game.has("levitation") && (explored || this.levelTurns > 350 || p.hp > p.maxhp * 0.7 && this.levelTurns > 200)) return { kind: "descend" };

    // where to go
    const goals = [];
    const hunt = visible.filter((m) => !isEye(m) && cheb(m.x, m.y, p.x, p.y) <= (this.calm > 0 ? 1 : 8));
    if (hunt.length) goals.push(...hunt.map((m) => [m.x, m.y]));
    else {
      for (const it of L.items) if (L.seen[L.idx(it.x, it.y)] && can([it.x, it.y]) && !it.dropped && !it.price && it.item.def.id !== "scroll of scare monster" && !tooHeavy(it.item) && !(it.item.def.container && (it.item.opened || (it.item.forceTries || 0) >= 8))) goals.push([it.x, it.y]);
      // (the vault's gold is not worth the guard's attention)
      for (const g of L.gold) if (L.seen[L.idx(g.x, g.y)] && can([g.x, g.y]) && !game.inVault(g.x, g.y)) goals.push([g.x, g.y]);
      if (!goals.length) {
        const fr = this.frontier(game).filter(can);
        // off the main road (a fort, a plane): the portal is the way on
        if (L.portal && game.branch !== "D" && L.seen[L.idx(L.portal.x, L.portal.y)] && (!fr.length || this.levelTurns > 150)) goals.push([L.portal.x, L.portal.y]);
        else if (fr.length && this.levelTurns < 350) goals.push(...fr);
        else if (L.seen[L.idx(...L.stairs)] && L.tile(...L.stairs) === STAIRS && can(L.stairs)) goals.push(L.stairs);
        else if (fr.length) goals.push(...fr);
        else {
          // nowhere left to go: the way on is hidden. Search the dead ends, then the walls.
          const s = this.searchSpot(game, reach);
          if (s === "here") return { kind: "rest" };
          if (s) goals.push(s);
        }
      }
    }
    // known traps are walked around, unless there is no other way
    const step = this.stepToward(game, goals) || this.stepToward(game, goals, true);
    if (step && this.still < 14) return { kind: "move", dx: step[0], dy: step[1] };
    const free = DIR8.filter(([dx, dy]) => L.canStep(p.x, p.y, dx, dy) && !L.monsterAt(p.x + dx, p.y + dy));
    if (free.length) { const [dx, dy] = pick(free); return { kind: "move", dx, dy }; }
    return { kind: "rest" };
  }

  // How far each square is from the hero on foot, through doors (-1: no way there).
  reachMap(game) {
    const L = game.level, p = game.p, dist = new Int32Array(L.w * L.h).fill(-1), q = [[p.x, p.y]], wide = !!game.tooWide();
    dist[L.idx(p.x, p.y)] = 0;
    for (let h = 0; h < q.length; h++) {
      const [cx, cy] = q[h];
      for (const [dx, dy] of DIR8) {
        const nx = cx + dx, ny = cy + dy;
        if (!L.canStep(cx, cy, dx, dy, true, 0, wide)) continue;
        const k = L.idx(nx, ny);
        if (dist[k] < 0) { dist[k] = dist[L.idx(cx, cy)] + 1; q.push([nx, ny]); }
      }
    }
    return dist;
  }
  // Where to look for a hidden door or corridor: the end of a blind corridor first, then along
  // the walls of the rooms. "here" when this is the place (search by resting), null when the
  // whole level has been gone over.
  searchSpot(game, reach) {
    const L = game.level, p = game.p, key = game.levelKey();
    if (this.searchKey !== key) { this.searchKey = key; this.searched = {}; this.swept = {}; }
    const here = L.idx(p.x, p.y);
    let best = null, bs = -Infinity;
    for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) {
      const k = L.idx(x, y);
      if (reach[k] < 0 || (this.searched[k] || 0) >= 15) continue;
      let walls = 0, open = 0;
      for (const [dx, dy] of DIR8) {
        const nk = L.idx(x + dx, y + dy);
        if (L.tiles[nk] === WALL) { if (!this.swept[nk]) walls++; } else if (!dx || !dy) open++;
      }
      if (!walls) continue;
      const corr = L.tiles[k] === CORRIDOR;
      const score = (corr && open <= 1 ? 1000 : corr ? 0 : 300) + walls * 10 - reach[k] * 2;
      if (score > bs) { bs = score; best = [x, y, k]; }
    }
    if (!best) { this.searched = {}; this.swept = {}; return null; }
    if (best[2] !== here) return [best[0], best[1]];
    this.searched[here] = (this.searched[here] || 0) + 1;
    if (this.searched[here] >= 15) for (const [dx, dy] of DIR8) this.swept[L.idx(p.x + dx, p.y + dy)] = true;
    return "here";
  }

  // Seen floor tiles that touch unseen ones.
  frontier(game) {
    const L = game.level, out = [];
    for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) {
      if (!L.open(x, y) || !L.seen[L.idx(x, y)]) continue;
      for (const [dx, dy] of DIR8) if (!L.seen[L.idx(x + dx, y + dy)]) { out.push([x, y]); break; }
    }
    return out;
  }

  // One step along the shortest path to the nearest goal, around floating eyes.
  stepToward(game, goals, overTraps = false) {
    const L = game.level, p = game.p, wide = !!game.tooWide();   // (too loaded to squeeze between corners?)
    if (!goals.length) return null;
    const blocked = new Set(L.monsters.filter(isEye).map((m) => L.idx(m.x, m.y)));
    // the bot keeps to the main dungeon: it never steps into a portal there
    const never = L.portal && game.branch === "D" ? L.idx(L.portal.x, L.portal.y) : -1;
    blocked.add(never);
    if (!overTraps) for (const t of L.traps || []) if (t.seen && t.kind !== "trap door") blocked.add(L.idx(t.x, t.y)); // walk around known traps
    const dist = new Int32Array(L.w * L.h).fill(-1);
    const q = [];
    for (const [x, y] of goals) { const k = L.idx(x, y); if (dist[k] < 0) { dist[k] = 0; q.push([x, y]); } }
    for (let h = 0; h < q.length; h++) {
      const [cx, cy] = q[h];
      for (const [dx, dy] of DIR8) {
        const nx = cx + dx, ny = cy + dy, k = L.idx(nx, ny);
        if (!L.canStep(cx, cy, dx, dy, true, 0, wide) || dist[k] >= 0 || blocked.has(k)) continue;
        dist[k] = dist[L.idx(cx, cy)] + 1; q.push([nx, ny]);
      }
    }
    let best = null, bd = dist[L.idx(p.x, p.y)];
    if (bd < 0) bd = Infinity;
    for (const [dx, dy] of DIR8) {
      const nx = p.x + dx, ny = p.y + dy, k = L.idx(nx, ny);
      if (!L.canStep(p.x, p.y, dx, dy, true, 0, wide) || dist[k] < 0) continue;
      const m = L.monsterAt(nx, ny);
      if (m?.peaceful && !m.shk && !m.tame) continue;
      if (m && isEye(m)) continue;
      if ((blocked.has(k) && !m) || k === never) continue;
      if (dist[k] < bd) { bd = dist[k]; best = [dx, dy]; }
    }
    return best;
  }
}
