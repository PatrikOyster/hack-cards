// Save files, bones and conducts.
//
// Storage can be missing (a sandboxed iframe, private browsing, a full disk): every access is
// wrapped, and the game carries on without it.
import { ITEMS, MONSTERS, BOSS, rn, ATTRS, INTRINSICS } from "./data.js";
import { Level, FLOOR } from "./dungeon.js";

const VERSION = 2;   // 2: the dungeon below level 20, and its branches
const SAVE = "hackcards.save", INFO = "hackcards.save.info", BONES = "hackcards.bones.";

export const store = {
  get(k) { try { return globalThis.localStorage?.getItem(k) ?? null; } catch { return null; } },
  set(k, v) { try { if (!globalThis.localStorage) return false; globalThis.localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { globalThis.localStorage?.removeItem(k); } catch { /* no storage */ } },
};

// ------------------------------------------------------------ packing ----
// The game state is a graph: the same item hangs in the backpack and in a gear slot, a monster
// is on the level and under the saddle. pack() writes every object once into a table and refers
// to it by number; item and monster definitions are written by name, so a save survives them
// being rebalanced.
const DEFS = new Map(), BYKEY = new Map();
const reg = (k, o) => { DEFS.set(o, k); BYKEY.set(k, o); };
for (const i of ITEMS) reg("I:" + i.id, i);
for (const m of MONSTERS) reg("M:" + (m.key || m.n), m);
reg("B", BOSS);

const TYPED = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array };
const b64 = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode(...bytes.subarray(i, i + 4096)); return btoa(s); };
const unb64 = (str) => { const s = atob(str), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
// level maps are long runs of the same value: (count, value) pairs, when that is shorter
function squeeze(bytes) {
  const out = [];
  for (let i = 0; i < bytes.length;) {
    let n = 1;
    while (n < 255 && i + n < bytes.length && bytes[i + n] === bytes[i]) n++;
    out.push(n, bytes[i]); i += n;
  }
  return out.length < bytes.length ? ["r", b64(Uint8Array.from(out))] : ["b", b64(bytes)];
}
function unsqueeze(how, str, size) {
  const raw = unb64(str);
  if (how === "b") return raw;
  const out = new Uint8Array(size);
  for (let i = 0, k = 0; i < raw.length; i += 2) { out.fill(raw[i + 1], k, k + raw[i]); k += raw[i]; }
  return out;
}

export function pack(root) {
  const ids = new Map(), table = [];
  const enc = (v) => {
    if (v === null || v === undefined) return null;
    const t = typeof v;
    if (t === "number") return Number.isFinite(v) ? v : { n: String(v) };
    if (t === "string" || t === "boolean") return v;
    if (t !== "object") return null;
    const def = DEFS.get(v);
    if (def) return { d: def };
    if (v.shape === "corpse" && v.corpse && DEFS.has(v.corpse)) return { c: DEFS.get(v.corpse) };
    if (v.shape === "statue" && v.statue && DEFS.has(v.statue)) return { st: DEFS.get(v.statue) };
    let id = ids.get(v);
    if (id === undefined) {
      id = table.length; ids.set(v, id); table.push(null);
      table[id] = shell(v);
    }
    return { r: id };
  };
  const shell = (v) => {
    if (Array.isArray(v)) return ["a", v.map(enc)];
    if (v instanceof Set) return ["s", [...v].map(enc)];
    if (v instanceof Map) return ["m", [...v].map(([k, x]) => [enc(k), enc(x)])];
    if (ArrayBuffer.isView(v)) { const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); return ["t", v.constructor.name, bytes.length, ...squeeze(bytes)]; }
    const o = {};
    for (const k of Object.keys(v)) { const x = v[k]; if (x !== undefined && typeof x !== "function") o[k] = enc(x); }
    return [v instanceof Level ? "L" : "o", o];
  };
  return { root: enc(root), table };
}

export function unpack({ root, table }, corpseDef) {
  const objs = table.map((e) => {
    switch (e[0]) {
      case "a": return [];
      case "s": return new Set();
      case "m": return new Map();
      case "t": { const bytes = unsqueeze(e[3], e[4], e[2]); return new TYPED[e[1]](bytes.buffer, 0, bytes.length / TYPED[e[1]].BYTES_PER_ELEMENT); }
      case "L": return Object.create(Level.prototype);
      default: return {};
    }
  });
  const dec = (v) => {
    if (v === null || typeof v !== "object") return v;
    if ("r" in v) return objs[v.r];
    if ("d" in v) { const d = BYKEY.get(v.d); if (!d) throw new Error("unknown thing in the save: " + v.d); return d; }
    if ("c" in v) { const m = BYKEY.get(v.c); if (!m) throw new Error("unknown corpse in the save: " + v.c); return corpseDef(m); }
    if ("st" in v) { const m = BYKEY.get(v.st); if (!m) throw new Error("unknown statue in the save: " + v.st); return corpseDef.statue(m); }
    if ("n" in v) return Number(v.n);
    return null;
  };
  table.forEach((e, i) => {
    const o = objs[i];
    if (e[0] === "a") for (const x of e[1]) o.push(dec(x));
    else if (e[0] === "s") for (const x of e[1]) o.add(dec(x));
    else if (e[0] === "m") for (const [k, x] of e[1]) o.set(dec(k), dec(x));
    else if (e[0] === "o" || e[0] === "L") for (const k of Object.keys(e[1])) o[k] = dec(e[1][k]);
  });
  return dec(root);
}

// Every object under `root` that carries a number as its uid.
function withUids(root) {
  const seen = new Set(), out = [];
  const walk = (v) => {
    if (v === null || typeof v !== "object" || seen.has(v) || DEFS.has(v) || ArrayBuffer.isView(v)) return;
    seen.add(v);
    if (typeof v.uid === "number") out.push(v);
    if (v instanceof Set || v instanceof Map) { for (const x of v.values()) walk(x); return; }
    for (const k of Object.keys(v)) if (k !== "def") walk(v[k]);
  };
  walk(root);
  return out;
}

// What is never written to a save: this turn's effects, and switches the page sets.
const SKIP = new Set(["fx", "interactive", "persist", "casting", "spellDice", "chargeBuc"]);

// NetHack's voluntary challenges, with the words of #conduct.
const CONDUCTS = [
  ["foodless", "You have gone without food.", "Foodless", "You have eaten"],
  ["vegan", "You have followed a strict vegan diet.", "Vegan", "You have eaten animal products"],
  ["vegetarian", "You have been vegetarian.", "Vegetarian", "You have eaten meat"],
  ["atheist", "You have been an atheist.", "Atheist", "You have turned to the gods"],
  ["weaponless", "You have never hit with a wielded weapon.", "Weaponless", "You have hit with a wielded weapon"],
  ["pacifist", "You have been a pacifist.", "Pacifist", "You have killed"],
  ["illiterate", "You have been illiterate.", "Illiterate", "You have read or written"],
  ["genocideless", "You have never genocided any monsters.", "Genocideless", "You have genocided"],
  ["wishless", "You have used no wishes.", "Wishless", "You have wished"],
];
const MEAT = new Set(["tripe ration", "egg", "meatball", "meat stick", "meat ring", "huge chunk of meat"]);
const ANIMAL = new Set(["pancake", "fortune cookie", "cream pie", "candy bar", "lump of royal jelly"]);
const veganBody = (m) => (["blob", "jelly", "fungus", "vortex", "light", "elemental", "ghost"].includes(m.b) && m.n !== "stalker") || (/golem/.test(m.n) && !/flesh|leather/.test(m.n)) || /lichen|mold|shrieker/.test(m.n);
const vegetarianBody = (m) => veganBody(m) || (/pudding|ooze/.test(m.n) && m.n !== "black pudding");

export function installSave(Game, { corpseDef, getUid, setUid }) {
  // The few facts the title screen shows about a waiting save, without reading the save itself.
  Game.savedInfo = () => {
    try { const i = JSON.parse(store.get(INFO) || "null"); return i && i.v === VERSION && store.get(SAVE) ? i : null; } catch { return null; }
  };
  Game.forgetSave = () => { store.del(SAVE); store.del(INFO); };

  Object.assign(Game.prototype, {
    // ---------------------------------------------------------- saving ----
    saveState() {
      const g = {};
      for (const k of Object.keys(this)) if (!SKIP.has(k) && typeof this[k] !== "function") g[k] = this[k];
      const log = this.log; g.log = log.slice(-80);
      return JSON.stringify({ v: VERSION, uid: getUid(), g: pack(g) });
    },
    loadState(text) {
      let data;
      try { data = JSON.parse(text); } catch { return false; }
      if (!data || data.v !== VERSION) return false;
      let g;
      try { g = unpack(data.g, corpseDef); } catch { return false; }
      if (!g?.p || !g.level || !g.char) return false;
      for (const k of Object.keys(this)) if (!SKIP.has(k) && typeof this[k] !== "function") delete this[k];
      Object.assign(this, g);
      setUid(Math.max(getUid(), data.uid | 0));
      this.fx = [];
      this.emit({ t: "level" });
      return true;
    },
    // Write the game to the browser's storage. Says whether it worked.
    saveGame() {
      if (!this.persist || this.over) return false;
      let text;
      try { text = this.saveState(); } catch { return false; }
      if (!store.set(SAVE, text)) return false;
      store.set(INFO, JSON.stringify({ v: VERSION, title: this.title(), lvl: this.p.lvl, where: this.where(), turn: this.turn }));
      return true;
    },
    loadGame() {
      const text = this.persist ? store.get(SAVE) : null;
      if (!text) return false;
      if (!this.loadState(text)) { Game.forgetSave(); return false; }
      this.afterLoad?.();
      return true;
    },
    // Death and victory are final: the save goes, and the dead may leave their bones.
    gameEnded() {
      if (!this.persist) return;
      Game.forgetSave();
      if (!this.won) { try { this.leaveBones(); } catch { /* no bones, then */ } }
    },

    // ----------------------------------------------------------- bones ----
    // NetHack's can_make_bones(): never on the first levels, and the deeper the likelier:
    // 1 in 2 on levels 4-7, 2 in 3 on 8-11, 3 in 4 on 12-15... One bones file per level.
    leaveBones(force = false) {
      const p = this.p, L = this.level, d = this.depth, key = BONES + this.levelKey();
      if (this.noBones() || L.branch || L.portal || L.monsters.some((m) => m.def === BOSS)) return false;
      if (!force && (rn(1 + (d >> 2)) === 0 || store.get(key))) return false;
      // work on a copy: the dead hero's last view of the level stays as it was
      const c = unpack(pack({ L, inv: this.inv }), corpseDef), B = c.L;
      B.monsters = B.monsters.filter((m) => m.hp > 0);
      for (const m of B.monsters) {
        if (m.tame) { m.tame = false; m.peaceful = false; }   // pets go wild
        if (m.shk || m.priest) m.peaceful = true;
        m.aware = false; m.flee = 0;
      }
      for (const s of B.shops || (B.shop ? [B.shop] : [])) { s.angry = false; s.greeted = false; }
      // everything the hero carried lies where they fell, four things in five cursed.
      // One who was turned to stone stands there still, with it all inside.
      const stoned = /turned to stone/.test(this.deathReason || "");
      if (stoned) B.heroStatue = [];
      for (const it of c.inv) {
        if (it.def.cat === "goal" || it.def.relic) continue;
        it.worn = null; delete it.unpaid; delete it.invokeAt;
        if (rn(5)) it.buc = "c";
        it.bucKnown = false; it.enchKnown = false;
        if (stoned) B.heroStatue.push(it); else B.items.push({ x: p.x, y: p.y, item: it });
      }
      if (p.gold > 0) B.gold.push({ x: p.x, y: p.y, amount: p.gold });
      const text = JSON.stringify({ v: VERSION, kind: L.kind || "", key: this.levelKey(), at: [p.x, p.y], who: this.title(), how: this.deathReason, L: pack(B) });
      return store.set(key, text);
    },
    // A new level may turn out to be someone's grave (1 time in 3, when bones wait for it).
    loadBones(branch, depth, kind, force = false) {
      if (!this.persist) return false;
      const key = BONES + branch + depth, text = store.get(key);
      if (!text || (!force && rn(3))) return false;
      let data, L;
      try { data = JSON.parse(text); if (data.v !== VERSION) throw new Error("old bones"); L = unpack(data.L, corpseDef); } catch { store.del(key); return false; }
      // the dungeon is laid out anew each game: bones only fit a level of the same kind
      if ((data.kind || "") !== (kind || "") || this.noBones(branch, depth)) return false;
      store.del(key);
      let uid = getUid();
      for (const o of withUids(L)) o.uid = uid++;
      setUid(uid);
      L.seen.fill(0); L.lit.fill(0);
      for (const t of L.traps || []) t.seen = false;
      this.level = L;
      const [x, y] = data.at, an = /^[AEIOU]/.test(data.who) ? "an" : "a";
      if (L.heroStatue) {
        // no ghost walks where a statue stands
        const body = MONSTERS.find((m) => m.n === "watchman") || MONSTERS.find((m) => m.b === "humanoid");
        this.makeStatue(body, x, y, { contents: L.heroStatue, label: `statue of ${an} ${data.who}` });
        delete L.heroStatue;
        return true;
      }
      const ghost = MONSTERS.find((m) => m.n === "ghost");
      if (ghost && !L.monsterAt(x, y)) {
        const m = this.spawnMonster({ ...ghost, n: `ghost of ${an} ${data.who}` }, x, y);
        m.asleep = true;
      }
      if (L.tile(x, y) === FLOOR && !this.featureAt(x, y)) L.graves.push({ x, y, text: `Here lies ${an} ${data.who}, ${data.how}`, items: [] });
      return true;
    },
    bonesWaiting() {
      const out = [];
      try { for (let i = 0; i < globalThis.localStorage.length; i++) { const k = globalThis.localStorage.key(i); if (k.startsWith(BONES)) out.push(k.slice(BONES.length)); } } catch { /* no storage */ }
      return out;
    },

    // -------------------------------------------------------- conducts ----
    breakConduct(name) { this.conduct[name] = (this.conduct[name] || 0) + 1; },
    // Eating: any food ends foodless; flesh ends all three diets, eggs-and-milk fare only veganism.
    ateConduct(def) {
      this.breakConduct("foodless");
      const m = def.corpse;
      const meat = m ? !vegetarianBody(m) : MEAT.has(def.id), animal = meat || (m ? !veganBody(m) : ANIMAL.has(def.id));
      if (animal) this.breakConduct("vegan");
      if (meat) this.breakConduct("vegetarian");
    },
    // [{ id, name, text, kept, times }]: what you have kept to, and what you have not.
    conductRows() {
      const c = this.conduct || {};
      return CONDUCTS.map(([id, text, name, broken]) => ({ id, name, kept: !c[id], times: c[id] || 0, text: c[id] ? `${broken} (${c[id]} time${c[id] === 1 ? "" : "s"}).` : text }));
    },
    // As at the end of a NetHack game: only the ones that still stand, the strictest diet only.
    conductsKept() {
      const kept = this.conductRows().filter((r) => r.kept);
      const diet = kept.find((r) => ["foodless", "vegan", "vegetarian"].includes(r.id));
      return kept.filter((r) => !["foodless", "vegan", "vegetarian"].includes(r.id) || r === diet);
    },

    // ---- told when the game is over, to those who ask ----
    // All you carried, named for what it really was; what was in a bag follows the bag.
    disclosePossessions() {
      const out = [], g = this.gear || {};
      const tell = (it, depth) => {
        this.known.add(it.def.id); it.bucKnown = true; it.enchKnown = true;
        let name = this.itemName(it, true);
        if (it.def.cat === "wand" && it.charges != null) name += ` (${it.charges} charge${it.charges === 1 ? "" : "s"} left)`;
        if (g.weapon === it) name += " (in hand)";
        else if (Object.values(g).includes(it) || this.p.face === it) name += " (worn)";
        out.push({ name, depth, def: it.def });
        for (const c of it.contents || []) tell(c, depth + 1);
      };
      for (const it of this.inv) tell(it, 0);
      return out;
    },
    // What you were: your attributes, your standing with your god and your luck, and every
    // ability you had, whether or not you knew of it.
    discloseAttributes() {
      const p = this.p, out = [];
      out.push({ name: ATTRS.map(([k, ab]) => `${ab} ${this.stat(k)}`).join(" · "), text: `Level ${p.lvl}, ${p.maxhp} hit points at most, armor class ${this.ac()}.` });
      const past = (s) => s.replace(/^You are /, "You were ").replace(/^You have /, "You had ").replace(/^You can /, "You could ").replace(/ is (extremely |very )?angry/, " was $1angry")
        .replace("does not time out", "did not time out").replace("times out", "timed out");
      out.push({ name: "Fortune and faith", text: this.insight().map(past).join(" ") });
      if (p.poly) out.push({ name: `In the shape of a ${p.poly.def.n}`, text: "You were not in your own body." });
      if (p.were) out.push({ name: "Lycanthropy", text: `You were a ${p.were}.` });
      const ills = [p.punished && "chained to an iron ball", p.sick > 0 && "deathly sick", p.stoned > 0 && "turning to stone", p.blind > 0 && "blind", p.conf > 0 && "confused", p.stun > 0 && "stunned", p.tmp?.halluc > 0 && "hallucinating"].filter(Boolean);
      if (ills.length) out.push({ name: "Afflictions", text: `You were ${ills.join(", ")}.` });
      const seen = new Set(), add = (id, src) => {
        if (!id || seen.has(id)) return;
        seen.add(id);
        const [name, text] = INTRINSICS[id] || [id.charAt(0).toUpperCase() + id.slice(1), ""];
        out.push({ name, text, src });
      };
      for (const id of p.intr || []) add(id, "your own");
      for (const it of [...Object.values(this.gear || {}), p.face]) if (it?.def.effect) add(it.def.effect, this.baseName(it));
      for (const [id, n] of Object.entries(p.tmp || {})) if (n > 0) add(id, "for a time");
      return out;
    },
    // The creatures you slew, the mightiest first. (Games saved before this was kept have none.)
    vanquished() {
      const rows = Object.entries(this.p.vanq || {}).map(([n, count]) => ({ n, count, lv: MONSTERS.find((d) => d.n === n)?.lv ?? 0 }));
      rows.sort((a, b) => b.lv - a.lv || a.n.localeCompare(b.n));
      return rows;
    },
  });
}
