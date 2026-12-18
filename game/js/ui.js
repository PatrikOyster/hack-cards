// DOM interface: the backpack list, equipment panel, HUD, messages, minimap, overlays.
import { itemIcon } from "./view.js";
import { SPELL_TEXT, CATEGORY_LABEL, XP_LEVELS, RACES, ROLES, INTRINSICS, TRAPS, ITEMS, ATTRS, LEVEL_INTR } from "./data.js";
import { WALL, STAIRS, UPSTAIRS, DOOR, CORRIDOR, WATER, LAVA, TREE, BARS, ICE, BRIDGE } from "./dungeon.js";
import { MAX_INV } from "./game.js";

const CAT_ORDER = ["goal", "weapon", "armor", "ring", "amulet", "wand", "potion", "scroll", "spellbook", "tool", "food"];
const $ = (id) => document.getElementById(id);

// Equipment slots, laid out two by two like a paper doll.
const SLOTS = [
  ["head", "Helmet"], ["amulet", "Amulet"],
  ["weapon", "Weapon"], ["shield", "Shield"],
  ["body", "Armor"], ["cloak", "Cloak"],
  ["gloves", "Gloves"], ["boots", "Boots"],
  ["ringL", "Left ring"], ["ringR", "Right ring"],
];

// Faint outlines shown in empty equipment slots.
const P = (d) => `<svg viewBox="0 0 24 24" class="eq-ghost"><path d="${d}"/></svg>`;
const SLOT_GHOST = {
  head: P("M4 15c0-5 3.5-9 8-9s8 4 8 9v2H4zM10 17v3h4v-3"),
  amulet: P("M6 3c0 6 2 9 6 10 4-1 6-4 6-10M12 13v2M9.5 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0"),
  weapon: P("M19 3l-9 9M19 3h2v2l-9 9M8 12l4 4M6 18l2-2M4 20l3-3"),
  shield: P("M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"),
  body: P("M8 4l-4 3 2 4 2-1v10h8V10l2 1 2-4-4-3c-1 2-2 3-4 3S9 6 8 4z"),
  cloak: P("M9 4h6l1 3 3 13H5L8 7zM9 4c1 2 5 2 6 0"),
  gloves: P("M7 21v-9l-2-3 1-1 3 2V5h2v5V4h2v6V5h2v6l1-3h2l-2 7v6z"),
  boots: P("M8 3h5v11l6 2v4H6v-4l2-2z"),
  ringL: P("M7 15a5 5 0 1 0 10 0 5 5 0 1 0-10 0M10 7l2-3 2 3-2 2z"),
  ringR: P("M7 15a5 5 0 1 0 10 0 5 5 0 1 0-10 0M10 7l2-3 2 3-2 2z"),
};

// The card face, shared by the hand, drag ghosts and the slot preview.
function cardHTML(game, it, key = -1) {
  const info = game.cardInfo(it);
  const ench = info.ench !== null && info.ench !== 0 ? `<span class="ench">${info.ench > 0 ? "+" : ""}${info.ench}</span>` : "";
  return `
    <div class="card-frame${it.def.artifact ? " artifact" : ""}">
      <div class="card-name">${ench}${info.title}</div>
      <div class="card-art"><img src="${itemIcon(it.def, game.looks)}" alt="" draggable="false"></div>
      <div class="card-type">${CATEGORY_LABEL[it.def.cat]}${info.cursed ? " · cursed" : info.blessed ? " · blessed" : ""}</div>
      <div class="card-desc">${info.desc}</div>
      <div class="card-action">${info.action}</div>
      ${info.stat ? `<div class="card-stat">${info.stat}</div>` : ""}
      ${info.qty > 1 ? `<div class="card-qty">×${info.qty}</div>` : ""}
      ${key >= 0 ? `<div class="card-key">${(key + 1) % 10}</div>` : ""}
      ${!info.known ? `<div class="card-q">?</div>` : ""}
    </div>`;
}
function styleCard(el, game, it) {
  const info = game.cardInfo(it);
  el.dataset.cat = it.def.cat;
  el.classList.toggle("cursed", info.cursed);
  el.classList.toggle("blessed", info.blessed);
  el.classList.toggle("unknown", !info.known);
  el.classList.toggle("artifact", !!it.def.artifact);
}

function rowHTML(game, it, key) {
  const info = game.cardInfo(it);
  const ench = info.ench ? `<span class="ench">${info.ench > 0 ? "+" : ""}${info.ench}</span> ` : "";
  const sub = [info.cursed ? `<span class="bad">cursed</span>` : info.blessed ? `<span class="good">blessed</span>` : "", info.stat].filter(Boolean).join(" · ");
  return `
    <div class="inv-art"><img src="${itemIcon(it.def, game.looks)}" alt="" draggable="false">${!info.known ? `<span class="inv-q">?</span>` : ""}</div>
    <div class="inv-text"><div class="inv-name">${ench}${info.title}</div><div class="inv-sub">${sub || info.action}</div></div>
    ${info.qty > 1 ? `<div class="inv-qty">×${info.qty}</div>` : ""}
    ${key >= 0 ? `<div class="inv-key">${(key + 1) % 10}</div>` : ""}`;
}

const CAT_HEADINGS = { goal: "Relic", weapon: "Weapons", armor: "Armor", ring: "Rings", amulet: "Amulets", wand: "Wands", potion: "Potions", scroll: "Scrolls", spellbook: "Spellbooks", tool: "Tools", food: "Food" };

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.list = $("inv-list");
    this.rows = new Map();    // uid -> { el, sig }
    this.msgBox = $("messages");
    this.mini = $("minimap").getContext("2d");
    this.hover = null;        // uid of a highlighted backpack card (mouse or bot)
    this.drag = null;
    this.preview = $("eq-preview");
    this.buildEquipPanel();
    addEventListener("pointermove", (e) => this.dragMove(e));
    addEventListener("pointerup", (e) => this.dragEnd(e));
    addEventListener("pointercancel", () => this.dragCancel());
  }

  // The backpack: everything not worn or wielded.
  sortedInv(game) {
    return game.inv.filter((i) => !i.worn).sort((a, b) => CAT_ORDER.indexOf(a.def.cat) - CAT_ORDER.indexOf(b.def.cat) || a.uid - b.uid);
  }

  // ---------------------------------------------------------- backpack ----
  renderHand(game) {
    this.game = game;
    const inv = this.sortedInv(game);
    const keep = new Set(), nodes = [];
    let lastCat = null;
    inv.forEach((it, i) => {
      keep.add(it.uid);
      if (it.def.cat !== lastCat) {
        lastCat = it.def.cat;
        const h = document.createElement("div");
        h.className = "inv-head"; h.textContent = CAT_HEADINGS[lastCat];
        nodes.push(h);
      }
      let rec = this.rows.get(it.uid);
      if (!rec) {
        const el = document.createElement("div");
        el.className = "inv-row enter";
        el.addEventListener("pointerdown", (e) => this.dragStart(e, it.uid, null));
        el.addEventListener("contextmenu", (e) => { e.preventDefault(); this.h.dropCard(it.uid); });
        el.addEventListener("pointerenter", () => { if (!this.drag?.started) { this.hover = it.uid; this.layout(); } });
        el.addEventListener("pointerleave", () => { if (this.hover === it.uid) { this.hover = null; this.layout(); } });
        setTimeout(() => el.classList.remove("enter"), 500);
        rec = { el, sig: "" };
        this.rows.set(it.uid, rec);
      }
      const sig = JSON.stringify(game.cardInfo(it)) + i;
      if (rec.sig !== sig) { rec.sig = sig; styleCard(rec.el, game, it); rec.el.innerHTML = rowHTML(game, it, i < 10 ? i : -1); }
      rec.el.classList.toggle("pickable", !!game.pendingIdentify && game.canIdentify(it));
      nodes.push(rec.el);
    });
    for (const [uid] of this.rows) if (!keep.has(uid)) { this.rows.delete(uid); if (this.hover === uid) this.hover = null; }
    if (!inv.length) { const e = document.createElement("div"); e.className = "inv-empty"; e.textContent = "Your backpack is empty."; nodes.push(e); }
    this.list.replaceChildren(...nodes);
    const load = game.invWeight(), cap = game.capacity();
    $("inv-count").textContent = `${game.inv.length}/${MAX_INV} · ${load}/${cap} wt`;
    $("inv-count").title = `You carry ${load} of the ${cap} you can bear without being slowed (25 × (Strength + Constitution) + 50).`;
    $("inv-count").classList.toggle("full", game.inv.length >= MAX_INV || load > cap);
    this.renderFloor(game);
    document.body.classList.toggle("picking-id", !!game.pendingIdentify);
    this.layout();
    this.renderEquip(game);
  }

  // Highlight the hovered backpack card and show it as a full card.
  layout() {
    for (const [uid, rec] of this.rows) rec.el.classList.toggle("hovered", uid === this.hover);
    if (this.hover && this.rows.has(this.hover)) {
      const rec = this.rows.get(this.hover);
      rec.el.scrollIntoView({ block: "nearest" });
      this.showPreview(this.hover, rec.el, "left");
    } else if (!this.previewSlot) this.hidePreview();
  }

  // --------------------------------------------------------- equipment ----
  // What lies under the hero (corpses mostly): eat it there or pick it up.
  renderFloor(game) {
    const el = $("floor"), here = game.over ? [] : game.floorHere();
    const ftn = !game.over && game.fountainAt(game.p.x, game.p.y);
    const snk = !game.over && game.sinkAt(game.p.x, game.p.y), grv = !game.over && game.graveAt(game.p.x, game.p.y);
    const alt = !game.over && game.altarAt(game.p.x, game.p.y), bag = !game.over && game.openBag;
    const temple = !game.over && game.inTemple(), oracle = !game.over && game.oracleNear();
    const thr = !game.over && game.throneAt(game.p.x, game.p.y), eng = !game.over && game.engravingAt(game.p.x, game.p.y);
    const extra = (thr ? "R" : "") + (eng ? "E" + eng.text + eng.type : "") + (temple ? "T" + game.p.lvl : "") + (oracle ? "O" + game.p.lvl : "") + (snk ? "S" + game.has("levitation") : "") + (grv ? "G" : "") + (alt ? "A" + alt.align : "") + (bag ? "B" + bag.uid + ":" + bag.contents.map((i) => i.uid + "x" + i.qty + i.buc + i.bucKnown).join(".") : "");
    const sig = here.map((f) => f.item.uid + (f.item.def.corpse ? game.freshness(f.item) : "") + (f.price || "") + (f.item.opened ? "o" : "") + (f.item.lockKnown ? "l" : "")).join() + "|" + game.inv.length + "|" + game.p.gold;
    if (el.dataset.sig === sig + (ftn ? "F" + game.has("levitation") : "") + extra) return;
    el.dataset.sig = sig + (ftn ? "F" + game.has("levitation") : "") + extra;
    const any = here.length > 0 || !!ftn || !!alt || !!bag || !!snk || !!grv || !!temple || !!oracle || !!thr || !!eng;
    el.classList.toggle("show", any);
    if (!any) { el.replaceChildren(); return; }
    const head = document.createElement("div");
    head.className = "inv-title"; head.textContent = "On the floor";
    const more = here.length > 5 ? here.length - 5 : 0;
    const rows = here.slice(0, 5).map((f) => {
      const it = f.item, info = game.cardInfo(it);
      const row = document.createElement("div");
      row.className = "floor-row"; row.dataset.cat = it.def.cat;
      const fresh = it.def.corpse ? game.freshness(it) : "";
      row.innerHTML = `<img class="inv-art" src="${itemIcon(it.def, game.looks)}" alt=""><div class="inv-text"><div class="inv-name">${info.full}</div><div class="inv-sub ${fresh}">${f.price ? `<b class="price">${f.price} gold</b> · ` : ""}${info.stat || ""}${game.heavy(it) && !it.def.container ? " · too heavy to lift" : ""}</div></div>`;
      if (alt && it.def.corpse) { const b = document.createElement("button"); b.textContent = "Offer"; b.title = "Sacrifice it on the altar"; b.onclick = () => this.h.offer(it.uid); row.append(b); }
      if (it.def.cat === "food") { const b = document.createElement("button"); b.textContent = "Eat"; b.title = "F"; b.onclick = () => this.h.eatFloor(it.uid); row.append(b); }
      if (it.def.container && !it.opened && !f.price) { const b = document.createElement("button"); b.textContent = it.locked && it.lockKnown ? "Force" : "Open"; b.title = "O"; b.onclick = () => this.h.openBox(it.uid); row.append(b); }
      if (f.price) { const b = document.createElement("button"); b.textContent = "Buy"; b.title = "B"; b.disabled = game.p.gold < f.price || !game.canCarry(it); b.onclick = () => this.h.buy(it.uid); row.append(b); }
      if (!game.heavy(it)) { const b = document.createElement("button"); b.textContent = "Take"; b.title = "G"; b.className = "ghost"; b.disabled = !game.canCarry(it); b.onclick = () => this.h.pickUp(it.uid); row.append(b); }
      return row;
    });
    if (more) { const m = document.createElement("div"); m.className = "inv-sub"; m.textContent = `…and ${more} more`; rows.push(m); }
    if (alt) {
      const row = document.createElement("div");
      row.className = "floor-row"; row.dataset.cat = "scroll";
      row.innerHTML = `<img class="inv-art" src="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%3E%3Crect%20x%3D%225%22%20y%3D%2214%22%20width%3D%2222%22%20height%3D%2213%22%20fill%3D%22%238a8290%22%2F%3E%3Crect%20x%3D%223%22%20y%3D%2211%22%20width%3D%2226%22%20height%3D%224%22%20fill%3D%22%23b0a8b8%22%2F%3E%3Crect%20x%3D%2213%22%20y%3D%224%22%20width%3D%226%22%20height%3D%227%22%20fill%3D%22%23f0e0a0%22%2F%3E%3Ccircle%20cx%3D%2216%22%20cy%3D%227%22%20r%3D%222%22%20fill%3D%22%23fff8d0%22%2F%3E%3C%2Fsvg%3E" alt=""><div class="inv-text"><div class="inv-name">Altar to ${game.godName(alt.align)} (${alt.align})</div><div class="inv-sub">${alt.align === game.char.align ? "Your god's altar." : "Not your god's altar."} Drop things to see if they are cursed; offer fresh corpses.</div></div>`;
      const b = document.createElement("button"); b.textContent = "Pray"; b.onclick = () => this.h.pray(); row.append(b);
      rows.unshift(row);
    }
    if (bag) {
      const top = document.createElement("div");
      top.className = "floor-row"; top.dataset.cat = "tool";
      top.innerHTML = `<img class="inv-art" src="${itemIcon(bag.def, game.looks)}" alt=""><div class="inv-text"><div class="inv-name">${cap(game.itemName(bag))}</div><div class="inv-sub">${bag.contents.length ? bag.contents.length + " kind" + (bag.contents.length > 1 ? "s" : "") + " of things inside" : "Empty"}${game.isKnown(bag) ? " (room for " + bag.def.bag + ")" : ""}</div></div>`;
      const put = document.createElement("button"); put.textContent = "Put in…"; put.onclick = () => this.h.bagPut(); top.append(put);
      const cl = document.createElement("button"); cl.textContent = "Close"; cl.className = "ghost"; cl.onclick = () => this.h.bagClose(); top.append(cl);
      const inside = bag.contents.map((it) => {
        const r = document.createElement("div");
        r.className = "floor-row"; r.dataset.cat = it.def.cat;
        r.innerHTML = `<img class="inv-art" src="${itemIcon(it.def, game.looks)}" alt=""><div class="inv-text"><div class="inv-name">${game.cardInfo(it).full}</div><div class="inv-sub">in the bag</div></div>`;
        const t = document.createElement("button"); t.textContent = "Take out"; t.disabled = !game.canCarry(it); t.onclick = () => this.h.bagTake(it.uid); r.append(t);
        return r;
      });
      rows.unshift(top, ...inside);
    }
    if (ftn) {
      const row = document.createElement("div");
      row.className = "floor-row"; row.dataset.cat = "potion";
      row.innerHTML = `<img class="inv-art" src="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%3E%3Cellipse%20cx%3D%2216%22%20cy%3D%2224%22%20rx%3D%2213%22%20ry%3D%225%22%20fill%3D%22%236a6470%22%2F%3E%3Cellipse%20cx%3D%2216%22%20cy%3D%2222.5%22%20rx%3D%2210.5%22%20ry%3D%223.4%22%20fill%3D%22%233a8ce0%22%2F%3E%3Crect%20x%3D%2214%22%20y%3D%2210%22%20width%3D%224%22%20height%3D%2212%22%20fill%3D%22%23857a80%22%2F%3E%3Cpath%20d%3D%22M16%204c-4%203-6%206-6%209M16%204c4%203%206%206%206%209%22%20stroke%3D%22%238fd0ff%22%20stroke-width%3D%222%22%20fill%3D%22none%22%2F%3E%3Ccircle%20cx%3D%2216%22%20cy%3D%229%22%20r%3D%222.5%22%20fill%3D%22%23bfe4ff%22%2F%3E%3C%2Fsvg%3E" alt=""><div class="inv-text"><div class="inv-name">Fountain</div><div class="inv-sub">Drink, or dip a card into it. Anything can happen.</div></div>`;
      const dr = document.createElement("button"); dr.textContent = "Drink"; dr.disabled = game.has("levitation"); dr.onclick = () => this.h.drinkFountain(); row.append(dr);
      const dp = document.createElement("button"); dp.textContent = "Dip…"; dp.className = "ghost"; dp.disabled = game.has("levitation"); dp.onclick = () => this.h.dipFountain(); row.append(dp);
      rows.unshift(row);
    }
    // someone to talk to: the temple priest, the Oracle
    const talk = (title, sub, buttons) => {
      const row = document.createElement("div");
      row.className = "floor-row"; row.dataset.cat = "scroll";
      const text = document.createElement("div"); text.className = "inv-text";
      const name = document.createElement("div"); name.className = "inv-name"; name.textContent = title;
      const s2 = document.createElement("div"); s2.className = "inv-sub"; s2.textContent = sub;
      text.append(name, s2); row.append(text);
      for (const [label, cost, fn] of buttons) { const b = document.createElement("button"); b.textContent = label; b.disabled = game.p.gold < cost; b.onclick = fn; row.append(b); }
      rows.unshift(row);
    };
    if (eng) talk(eng.type === "dust" ? "Written in the dust" : eng.type === "burn" ? "Burned into the floor" : "Engraved in the floor", `"${eng.text}"`, [["Write", 0, () => this.h.engrave()]]);
    if (thr) talk("Opulent throne", "Sit on it, if you dare.", [["Sit", 0, () => this.h.sit()]]);
    if (alt && game.hasCrown()) talk(`Altar of ${game.godName(alt.align)}`, alt.high ? "Lay the Ember Crown here, if this is your god." : "The Crown wants an altar far above.", [["Offer the Crown", 0, () => this.h.offerCrown()]]);
    if (temple) { const fee = 400 * game.p.lvl; talk(`Priest of ${game.godName(temple.align)}`, "A gift may win you protection.", [[`Give ${fee}`, fee, () => this.h.donate()]]); }
    if (oracle) { const big = 500 + 50 * game.p.lvl; talk("The Oracle", `A saying for 50 gold, a secret for ${big}.`, [["Saying", 50, () => this.h.consult(false)], ["Secret", big, () => this.h.consult(true)]]); }
    if (snk) {
      const row = document.createElement("div");
      row.className = "floor-row"; row.dataset.cat = "tool";
      row.innerHTML = `<img class="inv-art" src="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%3E%3Crect%20x%3D%224%22%20y%3D%2214%22%20width%3D%2224%22%20height%3D%2212%22%20rx%3D%222%22%20fill%3D%22%23c8ccd4%22%2F%3E%3Crect%20x%3D%227%22%20y%3D%2216%22%20width%3D%2218%22%20height%3D%227%22%20rx%3D%222%22%20fill%3D%22%236a7684%22%2F%3E%3Crect%20x%3D%2215%22%20y%3D%226%22%20width%3D%222%22%20height%3D%229%22%20fill%3D%22%239aa0a8%22%2F%3E%3Crect%20x%3D%2215%22%20y%3D%226%22%20width%3D%227%22%20height%3D%222%22%20fill%3D%22%239aa0a8%22%2F%3E%3Ccircle%20cx%3D%2216%22%20cy%3D%2220%22%20r%3D%221.3%22%20fill%3D%22%2320242a%22%2F%3E%3C%2Fsvg%3E" alt=""><div class="inv-text"><div class="inv-name">Kitchen sink</div><div class="inv-sub">Drink, kick it, or drop a ring down the drain to learn what it is.</div></div>`;
      const dr = document.createElement("button"); dr.textContent = "Drink"; dr.disabled = game.has("levitation"); dr.onclick = () => this.h.drinkSink(); row.append(dr);
      const ki = document.createElement("button"); ki.textContent = "Kick"; ki.className = "ghost"; ki.onclick = () => this.h.kickSink(); row.append(ki);
      rows.unshift(row);
    }
    if (grv) {
      const row = document.createElement("div");
      row.className = "floor-row"; row.dataset.cat = "scroll";
      const text = document.createElement("div"); text.className = "inv-text";
      const name = document.createElement("div"); name.className = "inv-name"; name.textContent = "Grave";
      const sub = document.createElement("div"); sub.className = "inv-sub"; sub.textContent = `"${grv.text}" · dig down to open it.`;
      text.append(name, sub);
      const img = document.createElement("img"); img.className = "inv-art"; img.alt = ""; img.src = "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2032%2032%22%3E%3Cellipse%20cx%3D%2216%22%20cy%3D%2226%22%20rx%3D%2212%22%20ry%3D%223.5%22%20fill%3D%22%235a4630%22%2F%3E%3Cpath%20d%3D%22M9%2026V12a7%207%200%200%201%2014%200v14z%22%20fill%3D%22%238a8690%22%2F%3E%3Crect%20x%3D%2212%22%20y%3D%2213%22%20width%3D%228%22%20height%3D%221.6%22%20fill%3D%22%234a4650%22%2F%3E%3Crect%20x%3D%2212%22%20y%3D%2217%22%20width%3D%228%22%20height%3D%221.6%22%20fill%3D%22%234a4650%22%2F%3E%3C%2Fsvg%3E";
      row.append(img, text);
      rows.unshift(row);
    }
    const s = game.shopAt(game.p.x, game.p.y);
    if (s && !s.dead) head.textContent = s.name;
    el.replaceChildren(head, ...rows);
  }

  buildEquipPanel() {
    const panel = $("equip");
    panel.innerHTML = `<div class="eq-title">Equipment</div><div class="eq-grid">${SLOTS.map(([s, label]) => `
      <div class="eq-slot empty" data-slot="${s}">
        <div class="eq-icon">${SLOT_GHOST[s]}</div>
        <div class="eq-text"><div class="eq-top"><span class="eq-label">${label}</span><span class="eq-stat"></span></div><div class="eq-name"></div></div>
      </div>`).join("")}</div>`;
    this.slotEls = {};
    for (const el of panel.querySelectorAll(".eq-slot")) {
      const slot = el.dataset.slot;
      this.slotEls[slot] = el;
      el.addEventListener("pointerdown", (e) => { const it = this.game?.gear[slot]; if (it) this.dragStart(e, it.uid, slot); });
      el.addEventListener("contextmenu", (e) => { e.preventDefault(); const it = this.game?.gear[slot]; if (it) this.h.dropCard(it.uid); });
      el.addEventListener("pointerenter", () => { this.previewSlot = slot; const it = this.game?.gear[slot]; if (it && !this.drag?.started) this.showPreview(it.uid, el, "right"); });
      el.addEventListener("pointerleave", () => { this.previewSlot = null; this.layout(); });
    }
  }

  renderEquip(game) {
    for (const [slot] of SLOTS) {
      const el = this.slotEls[slot], it = game.gear[slot];
      el.classList.toggle("pickable", !!(it && game.pendingIdentify && game.canIdentify(it)));
      const sig = it ? JSON.stringify(game.cardInfo(it)) : "";
      if (el.dataset.sig === sig) continue;
      el.dataset.sig = sig;
      el.classList.toggle("empty", !it);
      el.classList.remove("cursed", "blessed");
      el.classList.toggle("artifact", !!it?.def.artifact);
      if (!it) {
        delete el.dataset.cat;
        el.querySelector(".eq-icon").innerHTML = SLOT_GHOST[slot];
        el.querySelector(".eq-name").textContent = "";
        el.querySelector(".eq-stat").textContent = "";
        continue;
      }
      const info = game.cardInfo(it);
      el.dataset.cat = it.def.cat;
      el.classList.toggle("cursed", info.cursed);
      el.classList.toggle("blessed", info.blessed);
      el.querySelector(".eq-icon").innerHTML = `<img src="${itemIcon(it.def, game.looks)}" alt="" draggable="false">`;
      el.querySelector(".eq-name").textContent = (info.ench ? (info.ench > 0 ? "+" : "") + info.ench + " " : "") + info.title;
      el.querySelector(".eq-stat").textContent = info.stat;
      el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
    }
    if (this.previewSlot) { const it = game.gear[this.previewSlot]; if (it) this.showPreview(it.uid, this.slotEls[this.previewSlot], "right"); else this.hidePreview(); }
  }

  // A full-size card next to a panel row: side "left" or "right" of the anchor's panel.
  showPreview(uid, anchor, side) {
    const it = this.game?.inv.find((i) => i.uid === uid);
    if (!it || this.drag?.started) return this.hidePreview();
    this.preview.className = "card preview show";
    styleCard(this.preview, this.game, it);
    this.preview.innerHTML = cardHTML(this.game, it);
    const r = anchor.getBoundingClientRect();
    const panel = anchor.closest(".side-panel").getBoundingClientRect();
    const w = this.preview.offsetWidth, h = this.preview.offsetHeight;
    this.preview.style.left = (side === "left" ? panel.left - w - 14 : panel.right + 14) + "px";
    this.preview.style.top = Math.max(8, Math.min(innerHeight - h - 8, r.top + r.height / 2 - h / 2)) + "px";
  }
  hidePreview() { this.preview.classList.remove("show"); }

  // ------------------------------------------------------ drag and drop ----
  // Drag a card onto a slot to put it on (swapping what was there), a slot
  // onto the backpack to take it off, or anything out into the cave to drop it.
  dragStart(e, uid, fromSlot) {
    if (e.button !== 0) return;
    e.preventDefault();
    this.drag = { uid, fromSlot, x0: e.clientX, y0: e.clientY, started: false };
  }

  dragMove(e) {
    const d = this.drag;
    if (!d) return;
    if (!d.started) {
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 8 || !this.h.canAct() || this.game.pendingIdentify) return;
      const it = this.game.inv.find((i) => i.uid === d.uid);
      if (!it) { this.drag = null; return; }
      d.started = true;
      this.hover = null; this.previewSlot = null; this.layout(); this.hidePreview();
      const g = d.ghost = document.createElement("div");
      g.className = "card dragghost";
      styleCard(g, this.game, it);
      g.innerHTML = cardHTML(this.game, it);
      document.body.append(g);
      const fits = this.game.slotsFor(it);
      for (const [s, el] of Object.entries(this.slotEls)) el.classList.toggle("valid", fits.includes(s) && s !== d.fromSlot);
      document.body.classList.add("dragging");
      if (d.fromSlot) document.body.classList.add("drag-from-slot");
      this.rows.get(d.uid)?.el.classList.add("lifted");
    }
    d.ghost.style.left = e.clientX + "px";
    d.ghost.style.top = e.clientY + "px";
    const target = this.dropTarget(e);
    for (const el of Object.values(this.slotEls)) el.classList.toggle("over", target.slot === el.dataset.slot);
    $("inventory").classList.toggle("over", target.kind === "pack" && !!d.fromSlot);
    d.ghost.classList.toggle("todrop", target.kind === "drop");
    d.ghost.classList.toggle("tothrow", target.kind === "throw");
    this.h.aim?.(target.kind === "throw" ? target.dir : null);
    d.ghost.classList.toggle("toslot", target.kind === "slot" && this.slotEls[target.slot].classList.contains("valid"));
  }

  dropTarget(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const slotEl = el?.closest(".eq-slot");
    if (slotEl) return { kind: "slot", slot: slotEl.dataset.slot };
    if (el?.closest("#equip") || el?.closest("#hud")) return { kind: "panel" };
    if (el?.closest("#rightcol")) return { kind: "pack" };
    // out in the dungeon: near the hero drops it, farther away throws it that way
    const dir = this.h.throwDir?.(e.clientX, e.clientY);
    return dir ? { kind: "throw", dir } : { kind: "drop" };
  }

  dragEnd(e) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (!d.started) {
      // a plain click: pick it for identification, or use it
      if (this.game?.pendingIdentify) this.h.pick(d.uid);
      else this.h.useCard(d.uid);
      return;
    }
    const t = this.dropTarget(e);
    this.dragCleanup(d);
    if (t.kind === "slot") { if (t.slot !== d.fromSlot) this.h.equipTo(d.uid, t.slot); }
    else if (t.kind === "panel") { if (!d.fromSlot) this.h.useCard(d.uid); }
    else if (t.kind === "pack") { if (d.fromSlot) this.h.useCard(d.uid); }
    else if (t.kind === "throw") this.h.throwCard(d.uid, t.dir);
    else this.h.dropCard(d.uid);
  }

  dragCancel() { if (this.drag) { if (this.drag.started) this.dragCleanup(this.drag); this.drag = null; } }

  dragCleanup(d) {
    d.ghost?.remove();
    this.h.aim?.(null);
    document.body.classList.remove("dragging", "drag-from-slot");
    $("inventory").classList.remove("over");
    for (const el of Object.values(this.slotEls)) el.classList.remove("valid", "over");
    this.rows.get(d.uid)?.el.classList.remove("lifted");
  }

  // ---------------------------------------------------------- animation ----
  // A small copy of a backpack row flies to a slot (clicks and the bot).
  flyToSlot(uid, slot) {
    const rec = this.rows.get(uid), target = this.slotEls[slot];
    if (!rec || !target) return;
    const a = rec.el.getBoundingClientRect(), b = target.getBoundingClientRect();
    const g = rec.el.cloneNode(true);
    g.classList.add("flyer");
    Object.assign(g.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px" });
    document.body.append(g);
    const dx = b.left - a.left, dy = b.top - a.top;
    g.animate([
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 50}px) scale(0.9) rotate(-4deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(${b.width / a.width})`, opacity: 0.3 },
    ], { duration: 600, easing: "ease-in-out" }).onfinish = () => g.remove();
  }

  // Using or dropping a card: the full card pops out of the backpack.
  flyCard(uid, kind = "use") {
    const rec = this.rows.get(uid);
    const it = this.game?.inv.find((i) => i.uid === uid);
    if (!rec || !it) return;
    const r = rec.el.getBoundingClientRect();
    const g = document.createElement("div");
    g.className = "card flyer";
    styleCard(g, this.game, it);
    g.innerHTML = cardHTML(this.game, it);
    document.body.append(g);
    const w = g.offsetWidth, h = g.offsetHeight;
    g.style.left = r.left - w * 0.6 + "px"; g.style.top = r.top + r.height / 2 - h / 2 + "px";
    const frames = kind === "throw"
      ? [{ transform: "scale(.5) rotate(0)", opacity: 0 }, { transform: "scale(.9) rotate(4deg)", opacity: 1, offset: 0.25 }, { transform: "translate(-260px, -60px) scale(.3) rotate(40deg)", opacity: 0 }]
      : kind === "drop"
      ? [{ transform: "scale(.5) rotate(0)", opacity: 0 }, { transform: "scale(.9) rotate(-4deg)", opacity: 1, offset: 0.25 }, { transform: "translate(-80px, 220px) scale(.5) rotate(-30deg)", opacity: 0 }]
      : [{ transform: "scale(.5)", opacity: 0 }, { transform: "translate(-40px, -10px) scale(1)", opacity: 1, offset: 0.3 }, { transform: "translate(-120px, -10px) scale(1.05)", opacity: 1, filter: "brightness(1.8)", offset: 0.6 }, { transform: "translate(-200px, -40px) scale(.4)", opacity: 0 }];
    g.animate(frames, { duration: 800, easing: "ease-out" }).onfinish = () => g.remove();
  }

  pulseCard(uid) {
    const rec = this.rows.get(uid);
    const el = rec?.el || Object.values(this.slotEls).find((s) => this.game?.gear[s.dataset.slot]?.uid === uid);
    if (!el) return;
    el.classList.remove("pulse"); void el.offsetWidth; el.classList.add("pulse");
  }

  // --------------------------------------------------------------- HUD ----
  renderHUD(game) {
    const p = game.p;
    const ac = game.ac();
    const lo = XP_LEVELS[p.lvl - 1] ?? 0, hi = XP_LEVELS[p.lvl] ?? lo + 1;
    $("hp-fill").style.width = `${Math.max(0, (p.hp / p.maxhp) * 100)}%`;
    $("hp-fill").classList.toggle("low", p.hp < p.maxhp / 3);
    $("hp-text").textContent = `${Math.max(0, p.hp)} / ${p.maxhp}`;
    $("pw-fill").style.width = `${p.maxpw > 0 ? Math.max(0, (p.pw / p.maxpw) * 100) : 0}%`;
    $("pw-text").textContent = `${p.pw} / ${p.maxpw} Pw`;
    this.renderSpells(game);
    $("xp-fill").style.width = `${Math.min(100, ((p.xp - lo) / (hi - lo)) * 100)}%`;
    $("lvl").textContent = p.lvl;
    $("stat-ac").textContent = ac;
    $("stat-depth").textContent = game.placeLabel();
    $("stat-gold").textContent = p.gold;
    $("stat-turn").textContent = game.turn;
    // attributes: gold when raised by gear, red when below your best
    $("attrs").innerHTML = ATTRS.map(([k, ab, name, what]) => {
      const v = game.stat(k), base = p.attr[k], cls = v > base ? "up" : base < p.attrMax[k] || v < base ? "down" : "";
      return `<div class="${cls}" title="${name} ${v}: ${what}"><i>${ab}</i><b>${v}</b></div>`;
    }).join("");
    const chips = [];
    // hunger: its own chip, louder the worse it is, and the food in the backpack lights up
    const hs = game.nutritionState(), out = !game.over && p.fainted && p.para > 0;
    const HUNGER_TIP = { Hungry: "Hungry: eat something before it gets worse.", Weak: "Weak from hunger: you are less strong and hit less hard. Eat soon!", Fainting: "Fainting: you pass out without warning, and you will starve. Eat now!" };
    if (hs === "Satiated") chips.push([hs, "ok"]);
    else if (hs) chips.push([out ? "Fainted" : hs, `hunger h-${hs.toLowerCase()}`, HUNGER_TIP[hs]]);
    document.body.classList.toggle("hungry", !!HUNGER_TIP[hs] && !game.over);
    const veil = $("hunger-veil");
    if (veil) veil.className = game.over ? "" : out ? "out" : hs === "Fainting" ? "fainting" : hs === "Weak" ? "weak" : "";
    const burden = game.burdenName();
    if (burden) chips.push([burden, "bad"]);
    if (p.poly) chips.push([cap(p.poly.def.n), "ok"]);
    if (p.were) chips.push(["Lycanthrope", "bad"]);
    if (p.engulfed) chips.push(["Swallowed", "bad"]);
    if (p.conf) chips.push(["Confused", "bad"]);
    if (p.blind) chips.push(["Blind", "bad"]);
    if (p.stun) chips.push(["Stunned", "bad"]);
    if (p.tmp?.halluc) chips.push(["Hallucinating", "bad"]);
    if (game.has("levitation")) chips.push(["Levitating", "ok"]);
    if (p.steed) chips.push([`Riding a ${p.steed.def.n}`, "ok"]);
    if (p.spellProt > 0) chips.push([`Haze ${p.spellProt}`, "ok"]);
    if (!game.over && game.elberethAt(p.x, p.y)) chips.push(["Elbereth", "ok"]);
    if (game.has("invis")) chips.push(["Invisible", "ok"]);
    if (p.para) chips.push(["Can't move", "bad"]);
    if (p.held) chips.push(["Stuck", "bad"]);
    if (p.punished) chips.push(["Ball and chain", "bad"]);
    if (p.strangle) chips.push([`Choking ${p.strangle}`, "bad"]);
    if (p.sick) chips.push([`Food poisoning ${p.sick}`, "bad"]);
    if (game.speed() > 12) chips.push(["Fast", "ok"]);
    // written only when it changes, so that a pulsing chip keeps its beat
    const html = chips.map(([t, c, tip]) => `<span class="chip ${c}"${tip ? ` title="${tip}"` : ""}>${t}</span>`).join("");
    if (html !== this.chipsHtml) { this.chipsHtml = html; $("chips").innerHTML = html; }
  }

  // The spells you know: click one (or Shift+Z, then its letter) to cast it.
  renderSpells(game) {
    const rows = game.spellRows(), el = $("spells");
    const sig = JSON.stringify(rows) + (game.p.spellProt || 0);
    if (el.dataset.sig === sig) return;
    el.dataset.sig = sig;
    if (!rows.length) { el.innerHTML = ""; return; }
    el.innerHTML = `<div class="sp-title">Spells <kbd>Shift+Z</kbd></div>` + rows.map((r, i) => `
      <div class="sp-row${r.can ? "" : " off"}${r.forgotten ? " forgot" : ""}" data-spell="${r.id}" title="${cap(r.id)}: ${SPELL_TEXT[r.id] || ""} Level ${r.level} ${r.school} spell, ${r.cost} Pw, ${r.fail}% chance to fail. ${r.forgotten ? "You have forgotten it: read the book again." : `Memory ${r.memory}%.`}">
        <div class="sp-key">${String.fromCharCode(97 + i)}</div>
        <div class="sp-text"><div class="sp-name">${r.id}</div><div class="sp-sub">Lv ${r.level} ${r.school} · ${r.cost} Pw${r.forgotten ? " · forgotten" : r.memory <= 10 ? " · fading" : ""}</div></div>
        <div class="sp-fail ${r.fail >= 50 ? "bad" : r.fail >= 20 ? "mid" : ""}">${r.fail}%</div>
      </div>`).join("");
    for (const row of el.querySelectorAll(".sp-row")) row.onclick = () => this.h.cast(row.dataset.spell);
  }

  renderMessages(game) {
    const log = game.log;
    const now = performance.now();
    const recent = log.slice(-6);
    const html = recent.map((m, i) => {
      const age = (now - m.t) / 1000;
      const fresh = age < 0.4 ? " fresh" : "";
      const old = i < recent.length - 3 || age > 8 ? " old" : "";
      return `<div class="msg ${m.kind}${fresh}${old}">${m.text}</div>`;
    }).join("");
    if (html !== this.lastMsgHtml) { this.msgBox.innerHTML = html; this.lastMsgHtml = html; }
  }

  renderMinimap(game) {
    const L = game.level, ctx = this.mini, s = 4, c = ctx.canvas;
    // the map is as big as the level (a level from an old save may have another shape)
    if (c.width !== L.w * s || c.height !== L.h * s) { c.width = L.w * s; c.height = L.h * s; }
    ctx.clearRect(0, 0, L.w * s, L.h * s);
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const k = L.idx(x, y);
      if (!L.seen[k]) continue;
      const t = L.tiles[k];
      if (t === WALL) continue;
      ctx.fillStyle = L.thrones?.some((a) => a.x === x && a.y === y) ? "#f0c040" : L.sinks?.some((a) => a.x === x && a.y === y) ? "#c8d0dc" : L.graves?.some((a) => a.x === x && a.y === y) ? "#8a8690" : L.altars?.some((a) => a.x === x && a.y === y) ? "#f0e8ff" : L.fountains?.some((f) => f.x === x && f.y === y) ? "#4aa8ff" : t === STAIRS ? (L.branch && L.branch.x === x && L.branch.y === y ? "#ffe060" : "#ff9a40") : t === UPSTAIRS ? "#a0ff80" : t === DOOR ? "#b0702a" : t === WATER ? "#2a5ab8" : t === LAVA ? "#e0501a" : t === ICE ? "#b8e0f0" : t === BRIDGE ? "#8a5a2a" : t === TREE ? "#2e6a34" : t === BARS ? "#7a8088" : t === CORRIDOR ? (L.lit[k] ? "#6a5e52" : "#38323c") : L.lit[k] ? "#9a8a74" : "#4e4656";
      ctx.fillRect(x * s, y * s, s, s);
    }
    for (const b of L.boulders || []) if (L.seen[L.idx(b.x, b.y)]) { ctx.fillStyle = "#c8c0b4"; ctx.beginPath(); ctx.arc(b.x * s + s / 2, b.y * s + s / 2, s / 2, 0, 6.3); ctx.fill(); }
    if (L.portal && L.seen[L.idx(L.portal.x, L.portal.y)]) { ctx.fillStyle = "#c090ff"; ctx.fillRect(L.portal.x * s, L.portal.y * s, s, s); }
    for (const it of L.items) if (it.seen && L.seen[L.idx(it.x, it.y)]) { ctx.fillStyle = it.item.def.cat === "goal" ? "#ff4020" : "#7ad0ff"; ctx.fillRect(it.x * s + 1, it.y * s + 1, 2, 2); }
    for (const t of L.traps || []) if (t.seen) { ctx.strokeStyle = "#ff50d0"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(t.x * s, t.y * s); ctx.lineTo(t.x * s + s, t.y * s + s); ctx.moveTo(t.x * s + s, t.y * s); ctx.lineTo(t.x * s, t.y * s + s); ctx.stroke(); }
    for (const g of L.gold) if (L.seen[L.idx(g.x, g.y)]) { ctx.fillStyle = "#ffd040"; ctx.fillRect(g.x * s + 1, g.y * s + 1, 2, 2); }
    const tele = game.has("telepathy"), warn = game.has("warning"), p = game.p;
    for (const m of L.monsters) {
      if (m.mimic) continue;
      const seen = game.sees(m.x, m.y) && !((m.invis || m.def.fx?.invis) && !game.has("seeinv"));
      const sensed = (tele && !game.mindless(m)) || (warn && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 10);
      if (!seen && !sensed) continue;
      ctx.fillStyle = m.tame ? "#60ff80" : m.peaceful ? (m.shk ? "#ffd040" : "#60c0ff") : seen ? "#ff4040" : warn && !tele ? "#ff9040" : "#c060ff";
      ctx.fillRect(m.x * s, m.y * s, s, s);
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(game.p.x * s - 1, game.p.y * s - 1, s + 2, s + 2);
    // teleport control cursor
    if (game.pendingTeleport) { const [tx, ty] = game.pendingTeleport; ctx.strokeStyle = "#ff60ff"; ctx.lineWidth = 2; ctx.strokeRect(tx * s - 2, ty * s - 2, s + 4, s + 4); }
  }

  render(game) {
    this.renderHUD(game);
    this.renderMessages(game);
    this.renderMinimap(game);
  }

  // ---------------------------------------------------------- overlays ----
  // The journal: what you are (abilities), what you have learned (discoveries, traps).
  renderJournal(game) {
    const p = game.p, race = RACES.find((r) => r.id === game.char.race), role = ROLES.find((r) => r.id === game.char.role);
    $("j-title").textContent = `${game.title()}${p.crowned ? ", " + game.crownTitle() : ""} · ${game.char.align}, follower of ${game.godName()} · level ${p.lvl} · ${game.where()} · ${p.kills} slain`;
    const base = new Set([...race.intr, ...role.intr]);
    const intr = [...new Set(p.intr)];
    const rows = intr.map((id) => { const [name, desc] = INTRINSICS[id] || [id, ""]; const src = p.lvIntr?.[id] ? `${p.lvIntr[id] > 1 ? "level " + p.lvIntr[id] : (LEVEL_INTR[race.id] || []).some(([, i]) => i === id) ? race.name : (game.char.gender === "f" && role.fem ? role.fem : role.name)}` : race.intr.includes(id) ? race.name : role.intr.includes(id) ? (game.char.gender === "f" && role.fem ? role.fem : role.name) : "eaten"; return `<div class="j-item"><div><b>${name}</b><small>${desc}</small></div><span class="src">${src}</span></div>`; });
    // abilities from worn things
    const worn = Object.values(game.gear).filter((it) => it && it.def.effect && game.isKnown(it) && !it.def.bad);
    for (const it of worn) rows.push(`<div class="j-item"><img src="${itemIcon(it.def, game.looks)}" alt=""><div><b>${cap(game.baseName(it))}</b><small>${(game.cardInfo(it).desc || "").split(".")[0]}.</small></div><span class="src">worn</span></div>`);
    const bonus = (n) => (n >= 0 ? "+" : "") + n;
    rows.unshift(...ATTRS.map(([k, ab, name, what]) => {
      const v = game.stat(k);
      const eff = k === "str" ? `To-hit ${bonus(game.hitBonus())} (with Dx), damage ${bonus(game.dmgBonus())}.` : k === "con" ? `${bonus(game.conHp())} HP each level.` : k === "cha" ? `Prices ×${({ 0.5: "½", 0.67: "⅔", 0.75: "¾", 1: "1", 1.33: "1⅓", 1.5: "1½", 2: "2" })[v > 18 ? 0.5 : v === 18 ? 0.67 : v >= 16 ? 0.75 : v <= 5 ? 2 : v <= 7 ? 1.5 : v <= 10 ? 1.33 : 1]}.` : k === "int" ? `Wands ${bonus(Math.max(0, game.intBonus()))} damage.` : k === "wis" ? (v >= 15 ? "Bad spells wear off sooner." : v <= 6 ? "Bad spells last longer." : "No effect at this level.") : what;
      return `<div class="j-item j-attr"><span class="j-attr-v">${v}</span><div><b>${name}</b><small>${eff}</small></div>${p.attr[k] < p.attrMax[k] ? `<span class="src down">lost ${p.attrMax[k] - p.attr[k]}</span>` : ""}</div>`;
    }));
    // what enlightenment last showed of fortune and faith
    if (p.insight) rows.unshift(`<div class="j-item"><div><b>Fortune and faith</b><small>${p.insight.lines.join(" ")}</small></div><span class="src">turn ${p.insight.turn}</span></div>`);
    if (p.crowned) rows.unshift(`<div class="j-item"><div><b>${cap(game.crownTitle())}</b><small>Crowned by ${game.godName()}: you resist fire, cold, shock, sleep and poison, and see the invisible. Your god hears your prayers less often.</small></div><span class="src">crowned</span></div>`);
    if (p.natAC) rows.push(`<div class="j-item"><div><b>Thick skin</b><small>Your armor class is ${p.natAC} better.</small></div><span class="src">${race.name}</span></div>`);
    $("j-intr").innerHTML = rows.join("") || `<div class="j-empty">No special abilities yet. Some monsters grant them when eaten…</div>`;
    // skills: how good you are, how far you can get, and what is ready to be advanced
    const skills = game.skillRows();
    $("j-slots").textContent = `${p.skillSlots || 0} slot${p.skillSlots === 1 ? "" : "s"} free`;
    $("j-skills").innerHTML = skills.map((r) => {
      const prog = r.need == null ? "at its best" : `${Math.min(r.use, r.need)}/${r.need} practice`;
      const btn = r.can ? `<button class="j-enhance" data-skill="${r.name}">Advance (${r.cost})</button>` : `<span class="src">${r.need == null ? "max" : "to " + r.max}</span>`;
      return `<div class="j-item j-skill${r.lvl ? "" : " dim"}"><div><b>${cap(r.label)}</b><small>${r.level} · ${prog}</small></div>${btn}</div>`;
    }).join("") || `<div class="j-empty">No skills.</div>`;
    for (const b of $("j-skills").querySelectorAll(".j-enhance")) b.onclick = () => this.h.enhance(b.dataset.skill);
    const traps = TRAPS.filter((t) => game.knownTraps.has(t.id));
    $("j-conduct").innerHTML = game.conductRows().map((r) => `<div class="j-conduct${r.kept ? "" : " broken"}"><b>${r.kept ? "✓" : "✗"} ${r.name}.</b> ${r.text}</div>`).join("");
    $("j-traps").innerHTML = traps.map((t) => `<div class="j-item"><span class="j-trap-dot" style="background:#${t.color.toString(16).padStart(6, "0")}"></span><div><b>${cap(t.id)}</b><small>${t.desc}</small></div></div>`).join("") || `<div class="j-empty">None found yet. Wait (Space) next to suspicious spots to search.</div>`;
    const cats = [["potion", "Potions"], ["scroll", "Scrolls"], ["spellbook", "Spellbooks"], ["ring", "Rings"], ["wand", "Wands"], ["amulet", "Amulets"]];
    $("j-disc").innerHTML = cats.map(([cat, label]) => {
      const all = ITEMS.filter((i) => i.cat === cat);
      const known = all.filter((i) => game.known.has(i.id));
      const list = known.map((i) => { const look = game.looks[i.id]?.name; const lk = cat === "scroll" ? `scroll "${look}"` : `${look} ${cat}`; return `<div class="j-item"><img src="${itemIcon(i, game.looks)}" alt=""><div><b>${cap(i.name)}</b><small>${look ? lk : ""}</small></div></div>`; }).join("");
      return `<div class="j-cat">${label} <span>${known.length} of ${all.length} known</span></div>${list || `<div class="j-empty">Nothing identified yet.</div>`}`;
    }).join("");
  }

  showOverlay(id, on) { $(id).classList.toggle("show", on); }
  setPrompt(text) { const el = $("prompt"); el.textContent = text || ""; el.classList.toggle("show", !!text); }

  // When the game is over you are asked, one thing at a time, whether you want to see what you
  // carried, what you were and what you slew; then come the score and the way back.
  showEnd(game, ask = true) {
    const plural = (n, s) => `${n} ${s}${n === 1 ? "" : "s"}`;
    const row = (r, img) => `<div class="j-item"${r.depth ? ` style="margin-left:${r.depth * 26}px"` : ""}>${img ? `<img src="${img}" alt="">` : ""}<div><b>${cap(r.name)}</b>${r.text ? `<small>${r.text}</small>` : ""}</div>${r.src ? `<span class="src">${r.src}</span>` : ""}</div>`;
    this.endSteps = !ask ? [] : [
      ["Do you want to know what your belongings really were?", () => {
        const rows = game.disclosePossessions().map((r) => row(r, itemIcon(r.def, game.looks)));
        if (game.p.gold > 0) rows.push(row({ name: plural(game.p.gold, "gold piece") }));
        return rows.join("") || `<div class="j-empty">You carried nothing at all.</div>`;
      }],
      ["Do you want to see your attributes and abilities?", () => game.discloseAttributes().map((r) => row(r)).join("")],
      ["Do you want the list of creatures you vanquished?", () => {
        const v = game.vanquished(), total = v.reduce((s, r) => s + r.count, 0);
        if (!v.length) return `<div class="j-empty">${game.p.kills ? "No list was kept in this game." : "You vanquished no creatures."}</div>`;
        return v.map((r) => row({ name: r.count > 1 ? `${r.count} ${/s$/.test(r.n) ? r.n : r.n + "s"}` : r.n, src: "level " + r.lv })).join("") + `<div class="j-empty">${plural(total, "creature")} vanquished.</div>`;
      }],
    ];
    this.endStep = 0; this.endGame = game;
    this.endRender();
    $("end-title").textContent = game.won ? "Victory!" : "You died";
    $("end-reason").textContent = game.won ? "You carried the Ember Crown out of the deep." : `${cap(game.deathReason)} on ${game.where()}.`;
    $("end-stats").innerHTML = `
      <div><b>${game.score()}</b><span>score</span></div>
      <div><b>${game.maxDepth}</b><span>deepest level</span></div>
      <div><b>${game.p.lvl}</b><span>experience level</span></div>
      <div><b>${game.p.kills}</b><span>monsters slain</span></div>
      <div><b>${game.p.gold}</b><span>gold</span></div>
      <div><b>${game.turn}</b><span>turns</span></div>`;
    const kept = game.conductsKept();
    $("end-conducts").textContent = kept.length ? "Conducts kept: " + kept.map((r) => r.name.toLowerCase()).join(", ") + "." : "";
    this.showOverlay("end", true);
  }
  // True while a question, or its answer, is still on the end screen.
  endAsking() { return !!this.endSteps && this.endStep < this.endSteps.length; }
  endShowing() { return this.endAsking() && !$("end-list").hidden; }
  endRender() {
    const asking = this.endAsking();
    $("end-ask").hidden = !asking; $("end-summary").hidden = asking;
    if (!asking) return;
    $("end-q").textContent = this.endSteps[this.endStep][0];
    $("end-list").hidden = true; $("end-list").innerHTML = "";
    $("end-answers").hidden = false; $("end-next").hidden = true;
  }
  // Yes: show it, and wait. No: on to the next question.
  endAnswer(yes) {
    if (!this.endAsking()) return;
    if (this.endShowing() || !yes) { this.endStep++; this.endRender(); return; }
    const list = $("end-list");
    list.innerHTML = this.endSteps[this.endStep][1]();
    list.hidden = false; list.scrollTop = 0;
    $("end-answers").hidden = true; $("end-next").hidden = false;
  }
  endSkip() { if (this.endSteps) { this.endStep = this.endSteps.length; this.endRender(); } }
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
