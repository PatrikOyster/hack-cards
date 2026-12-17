// What an ordinary level hides: doors and stretches of corridor that look like wall until they
// are found, doors rigged to blow up, the closets behind the walls, and the vault of gold with
// the guard who comes for whoever gets into it.
import { ITEM, MONSTERS, rn, rnd, pick } from "./data.js";
import { WALL, DOOR, CORRIDOR, DIR8, D_NONE, D_OPEN, D_LOCKED, openSecret } from "./dungeon.js";

const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// What is scratched in the dust in front of a closet with a trap in it.
const WARNINGS = { "trap door": "mind the drop", "level teleporter": "far away from here", "teleport trap": "to the treasury" };

export function installSecrets(Game, { corpseDef }) {
  Object.assign(Game.prototype, {
    // ----------------------------------------- what the level builder left ----
    // The builder only shapes the rock. The traps in the closets, the things walled up in them,
    // the mimics in the doorways and the gold in the vault are put there here.
    applyPlan() {
      const L = this.level, plan = L.plan;
      if (!plan) return;
      L.plan = null;
      for (const t of plan.traps) {
        if (t.kind === "trap door" ? !this.canDigDown() : L.noTele) continue;
        L.traps.push({ x: t.x, y: t.y, kind: t.kind, seen: false, once: true });
        L.engravings.push({ x: t.mark[0], y: t.mark[1], type: "dust", text: WARNINGS[t.kind] });
      }
      for (const f of plan.items) {
        let item = null;
        if (f.what === "prisoner") {
          // whoever was shut in behind the bars
          const who = MONSTERS.filter((d) => /^(soldier|sergeant|watchman|nurse|elf-lord|\w+-elf)$/.test(d.n));
          if (who.length) { item = this.makeItem(corpseDef(pick(who)), { buc: "u" }); item.born = this.turn; }
        } else if (f.what === "random") item = this.randomItem();
        else if (ITEM[f.what] && !(f.what === "scroll of teleportation" && L.noTele)) item = this.makeItem(ITEM[f.what]);
        if (item) L.items.push({ x: f.x, y: f.y, item });
      }
      for (const [x, y] of plan.mimics) {
        const kinds = MONSTERS.filter((d) => /mimic$/.test(d.n) && d.lv <= this.depth + 2 && !this.genocided?.has(d.n));
        if (kinds.length && !L.monsterAt(x, y)) this.spawnMonster(pick(kinds), x, y);
      }
      // the vault: a heap on each of its four squares, richer the deeper it lies
      const v = this.vaultRoom();
      if (v) for (let y = v.y; y < v.y + v.h; y++) for (let x = v.x; x < v.x + v.w; x++) L.gold.push({ x, y, amount: 51 + rn(Math.abs(this.depth) * 100) });
    },

    // ------------------------------------------------------ hidden things ----
    // Searching: each hidden door or corridor next to you has one chance in seven of being
    // found, better with luck, with lenses on your nose, or with a blade that searches for you.
    findSecrets() {
      const L = this.level, p = this.p;
      if (!L.secret) return;
      const blade = this.gear?.weapon, lenses = p.face?.def.id === "lenses" && !(p.blind > 0);
      const help = Math.min(5, (blade?.def.effect === "searching" ? Math.max(0, blade.ench || 0) : 0) + (lenses ? 2 : 0));
      for (const [dx, dy] of DIR8) {
        const x = p.x + dx, y = p.y + dy;
        if (L.in(x, y) && L.secret[L.idx(x, y)] && this.rnl(7 - help) === 0) this.revealSecret(L.idx(x, y), "search");
      }
    },
    // What was hidden at square k comes to light. `how`: search, kick, wand or quiet.
    revealSecret(k, how = "search") {
      const L = this.level, x = k % L.w, y = (k / L.w) | 0;
      // dug through or built over since: nothing is left to find
      if (L.tiles[k] !== WALL) { if (L.secret) delete L.secret[k]; return null; }
      const s = openSecret(L, k);
      if (!s) return null;
      L.seen[k] = 1;
      if (how === "search") this.msg(s.t === "door" ? "You find a door hidden in the wall!" : "You find a hidden stretch of corridor!", "good");
      else if (how === "wand" && s.t === "door" && this.sees(x, y)) this.msg("A door shows itself in the wall.");
      else if (how === "kick") {
        if (s.t !== "door") this.msg("WHAMM! Your kick breaks through into a hidden corridor!", "good");
        else if (this.doorTrapped(x, y)) { this.msg("WHAMM! A hidden door flies open..."); this.doorBoom(x, y); }
        else if (L.doors[k] === D_LOCKED) this.msg("WHAMM! Your kick lays bare a hidden door. It is locked.", "good");
        else { L.doors[k] = D_OPEN; this.msg("WHAMM! A hidden door flies open!", "good"); }
      }
      if (how !== "quiet") { this.updateFOV(); this.emit({ t: "map" }); }
      return s;
    },
    // The wand that finds what is hidden: everything within eight squares of you. Returns how many.
    findHidden() {
      const L = this.level, p = this.p;
      let n = 0;
      for (const key of Object.keys(L.secret || {})) {
        const k = +key;
        if ((k % L.w - p.x) ** 2 + (((k / L.w) | 0) - p.y) ** 2 <= 64 && this.revealSecret(k, "quiet")) n++;
      }
      if (n) { this.updateFOV(); this.emit({ t: "map" }); }
      return n;
    },
    // A map shows the corridors that were hidden, but not the hidden doors.
    mapSecretCorridors() {
      const L = this.level;
      for (const key of Object.keys(L.secret || {})) if (L.secret[key].t === "corr") this.revealSecret(+key, "quiet");
    },

    // ------------------------------------------------------- rigged doors ----
    doorTrapped(x, y) { return !!this.level.doorTraps?.includes(this.level.idx(x, y)); },
    disarmDoor(x, y) { const L = this.level, k = L.idx(x, y); if (L.doorTraps) L.doorTraps = L.doorTraps.filter((o) => o !== k); },
    // You set it off: the door is gone, you are hurt and dazed, and everything near has heard.
    doorBoom(x, y) {
      const L = this.level, p = this.p, k = L.idx(x, y), d = this.depth;
      this.disarmDoor(x, y);
      L.doors[k] = D_NONE;
      const dmg = rnd(5 + (d < 5 ? d : 2 + (d >> 1)));
      this.msg("BOOM! The door was rigged to blow up!", "bad");
      this.emit({ t: "door", x, y, kind: "break" });
      for (const m of L.monsters) if (cheb(m.x, m.y, p.x, p.y) < p.lvl * 20) m.asleep = false;
      this.hurtPlayer(dmg, "an exploding door");
      if (!this.over) p.stun = (p.stun || 0) + dmg;
      this.shopDoorBroken?.(x, y);
      this.updateFOV();
    },
    // A monster set it off.
    doorBoomMonster(m, x, y) {
      const L = this.level;
      this.disarmDoor(x, y);
      L.doors[L.idx(x, y)] = D_NONE;
      this.msg(this.sees(m.x, m.y) ? "BOOM! A door blows apart." : "You hear a muffled blast.");
      this.emit({ t: "door", x, y, kind: "break" });
      for (const o of L.monsters) if ((o.x - m.x) ** 2 + (o.y - m.y) ** 2 < 49) o.asleep = false;
      m.conf = Math.max(m.conf || 0, 6);
      const was = this.notMine;
      this.notMine = true;
      try { this.hurtMonster(m, rnd(15), "killed"); } finally { this.notMine = was; }
      this.updateFOV();
    },

    // ---------------------------------------------------------- the vault ----
    vaultRoom() { const L = this.level; return L.vault ? L.rooms[L.vault.room] : null; },
    inVault(x = this.p.x, y = this.p.y) { const L = this.level; return !!L.vault && L.roomOf[L.idx(x, y)] === L.vault.room; },
    // The one-time magic trap in a closet: it sets you down among the gold. False: no vault here.
    vaultTele() {
      const L = this.level, r = this.vaultRoom(), p = this.p;
      if (!r) return false;
      const spots = [];
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (!this.occupied(x, y)) spots.push([x, y]);
      if (!spots.length) return false;
      const [x, y] = pick(spots);
      this.emit({ t: "teleport", who: "P" });
      p.x = x; p.y = y; p.held = null; p.trapped = 0;
      this.updateFOV(); this.emit({ t: "map" });
      this.msg("The world lurches. You stand in a small room with no door, ankle-deep in gold.", "hint");
      this.arrive();
      return true;
    },
    // Put down all the gold you carry.
    dropGold() {
      const p = this.p, L = this.level;
      if (!(p.gold > 0)) { this.msg("You have no gold to put down."); return false; }
      if (L.liquid(p.x, p.y)) { this.msg("It would be gone for good here."); return false; }
      const amount = p.gold, pile = L.gold.find((g) => g.x === p.x && g.y === p.y);
      p.gold = 0;
      if (pile) pile.amount += amount; else L.gold.push({ x: p.x, y: p.y, amount });
      this.msg(`You put down ${amount} gold piece${amount === 1 ? "" : "s"}.`, "gold");
      this.emit({ t: "map" }); this.emit({ t: "hud" });
      return true;
    },

    // ---------------------------------------------------- the vault guard ----
    // Stay among the gold for thirty turns and a guard steps out of the wall and asks who you
    // are. The Gold Baron's name sends him away (while the Baron lives). Anyone else is told to
    // leave the gold and follow: he opens a way through the rock, one square at a time, to the
    // nearest corridor, and the rock closes again behind you. Keep the gold, or keep him
    // waiting, and he draws his sword.
    vaultGuard() { const st = this.level.guard; return st ? this.level.monsters.find((m) => m.uid === st.uid && m.hp > 0) || null : null; },
    // The way out he will open: from a square of the vault's wall through solid rock to the
    // first square that touches a corridor. Null when the vault is hemmed in.
    guardPath() {
      const L = this.level, r = this.vaultRoom(), p = this.p;
      const rock = (x, y) => { const k = L.idx(x, y); return x > 0 && y > 0 && x < L.w - 1 && y < L.h - 1 && L.tiles[k] === WALL && L.wallOf[k] < 0 && L.roomOf[k] < 0; };
      const prev = new Map(), q = [];
      // the wall squares, the ones nearest you first
      const walls = [];
      for (let i = 0; i < r.w; i++) walls.push([r.x + i, r.y - 1, 0, -1], [r.x + i, r.y + r.h, 0, 1]);
      for (let i = 0; i < r.h; i++) walls.push([r.x - 1, r.y + i, -1, 0], [r.x + r.w, r.y + i, 1, 0]);
      walls.sort((a, b) => cheb(a[0], a[1], p.x, p.y) - cheb(b[0], b[1], p.x, p.y));
      for (const [wx, wy, dx, dy] of walls) {
        if (L.tiles[L.idx(wx, wy)] !== WALL || !rock(wx + dx, wy + dy)) continue;
        const k = L.idx(wx + dx, wy + dy);
        if (!prev.has(k)) { prev.set(k, L.idx(wx, wy)); prev.set(L.idx(wx, wy), -1); q.push(k); }
      }
      for (let h = 0; h < q.length; h++) {
        const k = q[h], x = k % L.w, y = (k / L.w) | 0;
        if (DIR4.some(([dx, dy]) => L.tile(x + dx, y + dy) === CORRIDOR)) {
          const path = [];
          for (let c = k; c !== -1; c = prev.get(c)) path.push(c);
          return path.reverse();
        }
        for (const [dx, dy] of DIR4) {
          const nk = L.idx(x + dx, y + dy);
          if (rock(x + dx, y + dy) && !prev.has(nk)) { prev.set(nk, k); q.push(nk); }
        }
      }
      return null;
    },
    // Once a turn.
    vaultTick() {
      const L = this.level, p = this.p;
      if (L.guard) { this.guardTurn(); return; }
      if (!this.inVault()) { p.vaultTurns = 0; return; }
      p.vaultTurns = (p.vaultTurns || 0) + 1;
      if (p.vaultTurns % 30 !== 0) return;
      const path = this.guardPath(), def = MONSTERS.find((d) => d.n === "guard");
      if (!path || !def || this.occupied(path[0] % L.w, (path[0] / L.w) | 0)) return;
      const way = path.map((k) => ({ k, tile: L.tiles[k], door: L.doors[k], wallOf: L.wallOf[k], hid: L.secret?.[k] || null }));
      const k0 = path[0];
      L.tiles[k0] = DOOR; L.doors[k0] = D_NONE;
      const g = this.spawnMonster(def, k0 % L.w, (k0 / L.w) | 0);
      g.guard = true; g.peaceful = true; g.asleep = false; g.aware = true;
      L.guard = { uid: g.uid, way, open: 1, shut: 0, at: 0, phase: "ask", nag: 0, wait: 0 };
      this.updateFOV(); this.emit({ t: "map" });
      this.msg("A slab of the wall swings aside, and a guard in the Baron's colours steps through!", "bad");
      if (p.engulfed || p.para > 0) { this.msg('"Not fit to answer? I shall be back."'); this.guardLeaves(false); return; }
      this.pendingAsk = { kind: "vault", q: '"You there! Your name?"', text: true };
      if (!this.interactive) this.answerGuard("");
    },
    // What you tell him.
    answerGuard(text) {
      const L = this.level, p = this.p, st = L.guard, g = this.vaultGuard();
      this.pendingAsk = null;
      if (!st || !g) return;
      const name = String(text || "").trim().replace(/\s+/g, " "), me = (this.char.name || "").trim();
      // the lawful do not give false names
      if (this.char.align === "lawful" && name && me && name.toLowerCase() !== me.toLowerCase()) this.adjAlign(-1);
      if (/^(the )?gold baron$|^croesus$/i.test(name)) {
        if (!this.dungeon?.fallen?.["Gold Baron"]) { this.msg('"My lord! Forgive me. I did not know you in this light."'); this.guardLeaves(false); }
        else { this.msg('"The Baron is dead. And you are a liar and a thief!"', "bad"); this.guardAngry(); }
        return;
      }
      this.msg(`"${name ? name + "? " : ""}Never heard of you."`);
      this.msg(p.gold > 0 ? '"That gold belongs to this vault. Put it down, all of it, and come with me." (Commands: Drop gold.)' : '"Come with me. I will show you out."', "hint");
      st.phase = "lead";
      this.emit({ t: "hud" });
    },
    // He is gone, and the rock closes: at once where nobody stands.
    guardLeaves(seen = true) {
      const L = this.level, st = L.guard, g = this.vaultGuard();
      if (g) { if (seen && this.sees(g.x, g.y)) this.msg("The guard steps back into the rock and is gone."); L.monsters = L.monsters.filter((m) => m !== g); }
      if (st) st.phase = "done";
      this.closeWay();
    },
    guardAngry() {
      const st = this.level.guard, g = this.vaultGuard();
      if (st) st.phase = "angry";
      if (g) { g.peaceful = false; g.aware = true; g.guard = false; }
    },
    onWay(x, y) { const L = this.level, st = L.guard; return st ? st.way.findIndex((s, i) => i >= st.shut && i < st.open && s.k === L.idx(x, y)) : -1; },
    // The rock grows back over the way he opened: behind you as you walk it, and all of it once
    // you are out, or once he has gone and left you where you were.
    closeWay() {
      const L = this.level, p = this.p, st = L.guard;
      if (!st) return;
      const g = this.vaultGuard(), mine = this.onWay(p.x, p.y);
      const leading = st.phase === "lead" || st.phase === "ask";
      // how far it may close: up to you if you are on it; nothing while he waits for you in the vault
      const upto = mine >= 0 ? (leading || st.out ? mine : st.shut) : leading && this.inVault() ? st.shut : st.open;
      let changed = false;
      while (st.shut < upto) {
        const s = st.way[st.shut], x = s.k % L.w, y = (s.k / L.w) | 0;
        const m = L.monsterAt(x, y);
        if (m && m === g) break;
        if (m) { const to = L.randomFloor((fx, fy) => !this.occupied(fx, fy)); if (!to) break; m.x = to[0]; m.y = to[1]; }
        L.tiles[s.k] = s.tile; L.doors[s.k] = s.door; L.wallOf[s.k] = s.wallOf;
        if (s.hid) L.secret[s.k] = s.hid;
        L.gold = L.gold.filter((o) => !(o.x === x && o.y === y));
        L.items = L.items.filter((o) => !(o.x === x && o.y === y));
        st.shut++; changed = true;
      }
      if (changed) { if (mine < 0 && st.shut >= st.open && !this.inVault()) this.msg("Behind you the rock is whole again, as if no way had ever been there."); this.updateFOV(); this.emit({ t: "map" }); }
      if (st.shut >= st.open && st.phase === "done") L.guard = null;
    },
    // The guard's turn, while he is on duty. (Roused to anger he fights like anyone else.)
    guardTurn() {
      const L = this.level, p = this.p, st = L.guard, g = this.vaultGuard();
      if (!g && st.phase !== "done") {
        // he is dead: if you stand in his passage, the rest of the way falls open
        if (this.onWay(p.x, p.y) >= 0) {
          for (let i = st.open; i < st.way.length; i++) { const s = st.way[i]; if (L.secret?.[s.k]) delete L.secret[s.k]; L.tiles[s.k] = CORRIDOR; }
          if (st.open < st.way.length) this.msg("With the guard gone, the rock ahead of you crumbles open.");
          st.open = st.way.length; st.out = true;
          this.emit({ t: "map" });
        }
        st.phase = "done";
      }
      if (!g || st.phase === "done" || st.phase === "angry") { this.closeWay(); return; }
      if (st.phase === "ask") return;
      const say = (t, cls = "") => this.msg(`"${t}"`, cls);
      const mine = this.onWay(p.x, p.y), inside = this.inVault(), near = cheb(g.x, g.y, p.x, p.y) <= 1;
      // gold left lying in his passage goes back where it belongs
      for (let i = st.shut; i < st.open; i++) {
        const s = st.way[i], pile = L.gold.find((o) => L.idx(o.x, o.y) === s.k);
        if (pile) { L.gold = L.gold.filter((o) => o !== pile); if (this.sees(pile.x, pile.y)) this.msg("The guard gathers up the gold."); this.emit({ t: "map" }); return; }
      }
      if (!inside && mine < 0) {
        // you are out of his sight: by some way of your own, or at the end of his
        if (p.gold > 0 && !st.out) { say("Thief! Stop the thief!", "bad"); this.guardAngry(); const to = this.freeSpots(1)[0]; if (to) { g.x = to[0]; g.y = to[1]; } this.closeWay(); return; }
        this.guardLeaves();
        return;
      }
      if (p.gold > 0) {
        st.nag++;
        if (st.nag === 2) say("Put the gold down. All of it.");
        else if (st.nag === 5) say("I will not ask again: the gold stays here.", "bad");
        else if (st.nag >= 8) { say("Have it your way, thief!", "bad"); this.guardAngry(); }
        return;
      }
      if (!near) {
        st.wait++;
        if (st.wait === 3) say("This way. Keep close.");
        else if (st.wait === 8) say("I shall not wait much longer.", "bad");
        else if (st.wait >= 12) { say("Then you can rot in here. Or answer to me!", "bad"); this.guardAngry(); }
        return;
      }
      st.wait = 0;
      // on he goes, opening the next square of rock
      if (st.at + 1 >= st.way.length) {
        say("Out you go. And stay away from the Baron's gold.");
        st.out = true;
        this.guardLeaves();
        return;
      }
      const next = st.way[st.at + 1], nx = next.k % L.w, ny = (next.k / L.w) | 0;
      if (p.x === nx && p.y === ny) return;
      const other = L.monsterAt(nx, ny);
      if (other) { const to = this.freeSpots(1, nx, ny)[0]; if (!to) return; other.x = to[0]; other.y = to[1]; }
      if (L.secret?.[next.k]) delete L.secret[next.k];
      L.tiles[next.k] = CORRIDOR; L.seen[next.k] = 1;
      st.open = Math.max(st.open, st.at + 2); st.at++;
      this.emit({ t: "move", who: g.uid, from: [g.x, g.y], to: [nx, ny] });
      g.x = nx; g.y = ny;
      this.updateFOV(); this.emit({ t: "map" });
      this.closeWay();
    },
  });
}
