// DOM interface: the hand of item cards, the HUD, messages, minimap, overlays.
import { itemIcon } from "./view.js";
import { CATEGORY_LABEL, XP_LEVELS, MAX_DEPTH } from "./data.js";
import { WALL, STAIRS } from "./dungeon.js";

const CAT_ORDER = ["goal", "weapon", "armor", "ring", "amulet", "wand", "potion", "scroll", "food"];
const $ = (id) => document.getElementById(id);

// Equipment slots, laid out two by two like a paper doll.
const SLOTS = [
  ["head", "Helmet"], ["amulet", "Amulet"],
  ["weapon", "Weapon"], ["shield", "Shield"],
  ["body", "Armor"], ["cloak", "Cloak"],
  ["gloves", "Gloves"], ["boots", "Boots"],
  ["ringL", "Left ring"], ["ringR", "Right ring"],
];

// The card face, shared by the hand, drag ghosts and the slot preview.
function cardHTML(game, it, key = -1) {
  const info = game.cardInfo(it);
  const ench = info.ench !== null && info.ench !== 0 ? `<span class="ench">${info.ench > 0 ? "+" : ""}${info.ench}</span>` : "";
  return `
    <div class="card-frame">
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
}

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.hand = $("hand");
    this.cards = new Map();   // uid -> { el, sig }
    this.msgBox = $("messages");
    this.shownMsgs = 0;
    this.mini = $("minimap").getContext("2d");
    this.hover = null;
    this.drag = null;
    this.buildEquipPanel();
    addEventListener("pointermove", (e) => this.dragMove(e));
    addEventListener("pointerup", (e) => this.dragEnd(e));
    addEventListener("pointercancel", () => this.dragCancel());
  }

  // The backpack: everything not worn or wielded.
  sortedInv(game) {
    return game.inv.filter((i) => !i.worn).sort((a, b) => CAT_ORDER.indexOf(a.def.cat) - CAT_ORDER.indexOf(b.def.cat) || a.uid - b.uid);
  }

  // ------------------------------------------------------------- cards ----
  renderHand(game) {
    this.game = game;
    const inv = this.sortedInv(game);
    const keep = new Set();
    inv.forEach((it, i) => {
      keep.add(it.uid);
      const sig = JSON.stringify(game.cardInfo(it)) + i;
      let rec = this.cards.get(it.uid);
      if (!rec) {
        const el = document.createElement("div");
        el.className = "card enter";
        el.addEventListener("pointerdown", (e) => this.dragStart(e, it.uid, null));
        el.addEventListener("contextmenu", (e) => { e.preventDefault(); e.stopPropagation(); this.h.dropCard(it.uid); });
        el.addEventListener("pointerenter", () => { if (!this.drag?.started) { this.hover = it.uid; this.layout(); } });
        el.addEventListener("pointerleave", () => { if (this.hover === it.uid) this.hover = null; this.layout(); });
        setTimeout(() => el.classList.remove("enter"), 450);
        this.hand.append(el);
        rec = { el, sig: "" };
        this.cards.set(it.uid, rec);
      }
      if (rec.sig !== sig) {
        rec.sig = sig;
        styleCard(rec.el, game, it);
        rec.el.innerHTML = cardHTML(game, it, i < 10 ? i : -1);
      }
      rec.index = i;
    });
    for (const [uid, rec] of this.cards) if (!keep.has(uid)) { rec.el.remove(); this.cards.delete(uid); if (this.hover === uid) this.hover = null; }
    this.count = inv.length;
    this.layout();
    this.renderEquip(game);
  }

  // --------------------------------------------------------- equipment ----
  buildEquipPanel() {
    const panel = $("equip");
    panel.innerHTML = `<div class="eq-title">Equipment</div><div class="eq-grid">${SLOTS.map(([s, label]) => `
      <div class="eq-slot empty" data-slot="${s}">
        <div class="eq-icon"></div>
        <div class="eq-text"><div class="eq-label">${label}</div><div class="eq-name">—</div></div>
        <div class="eq-stat"></div>
      </div>`).join("")}</div>`;
    this.slotEls = {};
    this.preview = $("eq-preview");
    for (const el of panel.querySelectorAll(".eq-slot")) {
      const slot = el.dataset.slot;
      this.slotEls[slot] = el;
      el.addEventListener("pointerdown", (e) => { const it = this.game?.gear[slot]; if (it) this.dragStart(e, it.uid, slot); });
      el.addEventListener("contextmenu", (e) => { e.preventDefault(); const it = this.game?.gear[slot]; if (it) this.h.dropCard(it.uid); });
      el.addEventListener("pointerenter", () => this.showPreview(slot));
      el.addEventListener("pointerleave", () => this.showPreview(null));
    }
  }

  renderEquip(game) {
    for (const [slot, label] of SLOTS) {
      const el = this.slotEls[slot], it = game.gear[slot];
      const sig = it ? JSON.stringify(game.cardInfo(it)) : "";
      if (el.dataset.sig === sig) continue;
      el.dataset.sig = sig;
      el.classList.toggle("empty", !it);
      el.classList.remove("cursed", "blessed");
      if (!it) {
        delete el.dataset.cat;
        el.querySelector(".eq-icon").innerHTML = "";
        el.querySelector(".eq-name").textContent = "—";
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
    if (this.previewSlot) this.showPreview(this.previewSlot);
  }

  // Hovering a slot shows its item as a full card next to the panel.
  showPreview(slot) {
    this.previewSlot = slot;
    const it = slot && this.game?.gear[slot];
    if (!it || this.drag?.started) { this.preview.classList.remove("show"); return; }
    const r = this.slotEls[slot].getBoundingClientRect();
    const panel = $("equip").getBoundingClientRect();
    this.preview.className = "card preview show";
    styleCard(this.preview, this.game, it);
    this.preview.innerHTML = cardHTML(this.game, it);
    const h = this.preview.offsetHeight;
    this.preview.style.left = panel.right + 12 + "px";
    this.preview.style.top = Math.max(8, Math.min(innerHeight - h - 8, r.top + r.height / 2 - h / 2)) + "px";
  }

  // ------------------------------------------------------ drag and drop ----
  // Drag a card onto a slot to put it on (swapping what was there), a slot
  // back onto the hand to take it off, or anything out into the cave to drop it.
  dragStart(e, uid, fromSlot) {
    if (e.button !== 0 || !this.h.canAct()) return;
    e.preventDefault();
    this.drag = { uid, fromSlot, x0: e.clientX, y0: e.clientY, started: false };
  }

  dragMove(e) {
    const d = this.drag;
    if (!d) return;
    if (!d.started) {
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 8) return;
      const it = this.game.inv.find((i) => i.uid === d.uid);
      if (!it) { this.drag = null; return; }
      d.started = true;
      this.hover = null; this.layout(); this.showPreview(null);
      const g = d.ghost = document.createElement("div");
      g.className = "card dragghost";
      styleCard(g, this.game, it);
      g.innerHTML = cardHTML(this.game, it);
      document.body.append(g);
      const fits = this.game.slotsFor(it);
      for (const [s, el] of Object.entries(this.slotEls)) el.classList.toggle("valid", fits.includes(s) && s !== d.fromSlot);
      document.body.classList.add("dragging");
      if (d.fromSlot) document.body.classList.add("drag-from-slot");
      this.cards.get(d.uid)?.el.classList.add("lifted");
    }
    d.ghost.style.left = e.clientX + "px";
    d.ghost.style.top = e.clientY + "px";
    const target = this.dropTarget(e);
    for (const el of Object.values(this.slotEls)) el.classList.toggle("over", target.slot === el.dataset.slot);
    d.ghost.classList.toggle("todrop", target.kind === "drop");
    d.ghost.classList.toggle("toslot", target.kind === "slot" && this.slotEls[target.slot].classList.contains("valid"));
  }

  dropTarget(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const slotEl = el?.closest(".eq-slot");
    if (slotEl) return { kind: "slot", slot: slotEl.dataset.slot };
    if (el?.closest("#equip")) return { kind: "panel" };
    const handTop = innerHeight - this.hand.offsetHeight * 0.95;
    if (el?.closest("#hand") || e.clientY > handTop) return { kind: "hand" };
    return { kind: "drop" };
  }

  dragEnd(e) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (!d.started) {
      // a plain click
      if (d.fromSlot) this.h.useCard(d.uid); // takes it off
      else this.h.useCard(d.uid);
      return;
    }
    const t = this.dropTarget(e);
    this.dragCleanup(d);
    if (t.kind === "slot") {
      if (t.slot !== d.fromSlot) this.h.equipTo(d.uid, t.slot);
    } else if (t.kind === "panel") {
      if (!d.fromSlot) this.h.useCard(d.uid);
    } else if (t.kind === "hand") {
      if (d.fromSlot) this.h.useCard(d.uid);
    } else {
      this.h.dropCard(d.uid);
    }
  }

  dragCancel() { if (this.drag) { this.dragCleanup(this.drag); this.drag = null; } }

  dragCleanup(d) {
    d.ghost?.remove();
    document.body.classList.remove("dragging", "drag-from-slot");
    for (const el of Object.values(this.slotEls)) el.classList.remove("valid", "over");
    this.cards.get(d.uid)?.el.classList.remove("lifted");
  }

  // A card flies from the hand into its slot (clicks and the bot).
  flyToSlot(uid, slot) {
    const rec = this.cards.get(uid), target = this.slotEls[slot];
    if (!rec || !target) return;
    const a = rec.el.getBoundingClientRect(), b = target.getBoundingClientRect();
    const g = rec.el.cloneNode(true);
    g.className = rec.el.className + " flyer";
    Object.assign(g.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px", transform: "none" });
    document.body.append(g);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    g.animate([
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 60}px) scale(0.8) rotate(-6deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.25)`, opacity: 0.2 },
    ], { duration: 520, easing: "ease-in-out" }).onfinish = () => g.remove();
  }

  // Fan the cards like a hand, the hovered one lifted.
  layout() {
    const n = this.count || 0;
    const cardW = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--card-w")) || 130;
    const maxW = Math.min(innerWidth * 0.86, n * cardW * 0.82);
    const step = n > 1 ? Math.min(cardW * 0.82, maxW / (n - 1)) : 0;
    const spread = Math.min(4.5, 40 / Math.max(1, n));
    for (const [uid, rec] of this.cards) {
      const i = rec.index, c = i - (n - 1) / 2;
      const hov = this.hover === uid;
      const rot = hov ? 0 : c * spread;
      const y = hov ? -cardW * 0.62 : Math.abs(c) * Math.abs(c) * 1.6 * spread * 0.5;
      const s = hov ? 1.45 : 1;
      rec.el.style.transform = `translateX(${c * step}px) translateY(${y}px) rotate(${rot}deg) scale(${s})`;
      rec.el.style.zIndex = hov ? 100 : 10 + i;
    }
  }

  flyCard(uid, kind = "use") {
    const rec = this.cards.get(uid);
    if (!rec) return;
    const ghost = rec.el.cloneNode(true);
    const r = rec.el.getBoundingClientRect();
    ghost.classList.add("ghost", kind);
    ghost.style.left = r.left + "px"; ghost.style.top = r.top + "px";
    ghost.style.width = r.width + "px"; ghost.style.height = r.height + "px";
    ghost.style.transform = "none";
    document.body.append(ghost);
    setTimeout(() => ghost.remove(), 700);
  }

  pulseCard(uid) {
    const rec = this.cards.get(uid);
    if (!rec) return;
    rec.el.classList.remove("pulse"); void rec.el.offsetWidth; rec.el.classList.add("pulse");
  }

  // --------------------------------------------------------------- HUD ----
  renderHUD(game) {
    const p = game.p;
    const ac = game.ac();
    const lo = XP_LEVELS[p.lvl - 1] ?? 0, hi = XP_LEVELS[p.lvl] ?? lo + 1;
    $("hp-fill").style.width = `${Math.max(0, (p.hp / p.maxhp) * 100)}%`;
    $("hp-fill").classList.toggle("low", p.hp < p.maxhp / 3);
    $("hp-text").textContent = `${Math.max(0, p.hp)} / ${p.maxhp}`;
    $("xp-fill").style.width = `${Math.min(100, ((p.xp - lo) / (hi - lo)) * 100)}%`;
    $("lvl").textContent = p.lvl;
    $("stat-ac").textContent = ac;
    $("stat-depth").textContent = `${game.depth}/${MAX_DEPTH}`;
    $("stat-gold").textContent = p.gold;
    $("stat-turn").textContent = game.turn;
    const chips = [];
    const hs = game.nutritionState();
    if (hs) chips.push([hs, hs === "Satiated" ? "ok" : "bad"]);
    if (p.conf) chips.push(["Confused", "bad"]);
    if (p.blind) chips.push(["Blind", "bad"]);
    if (p.para) chips.push(["Can't move", "bad"]);
    if (p.held) chips.push(["Stuck", "bad"]);
    if (p.strangle) chips.push([`Choking ${p.strangle}`, "bad"]);
    if (game.speed() > 12) chips.push(["Fast", "ok"]);
    $("chips").innerHTML = chips.map(([t, c]) => `<span class="chip ${c}">${t}</span>`).join("");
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
    const L = game.level, ctx = this.mini, s = 4;
    ctx.clearRect(0, 0, L.w * s, L.h * s);
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const k = L.idx(x, y);
      if (!L.seen[k]) continue;
      const t = L.tiles[k];
      if (t === WALL) continue;
      ctx.fillStyle = t === STAIRS ? "#ff9a40" : L.lit[k] ? "#8a7a66" : "#4a4250";
      ctx.fillRect(x * s, y * s, s, s);
    }
    for (const it of L.items) if (L.seen[L.idx(it.x, it.y)]) { ctx.fillStyle = it.item.def.cat === "goal" ? "#ff4020" : "#7ad0ff"; ctx.fillRect(it.x * s + 1, it.y * s + 1, 2, 2); }
    for (const g of L.gold) if (L.seen[L.idx(g.x, g.y)]) { ctx.fillStyle = "#ffd040"; ctx.fillRect(g.x * s + 1, g.y * s + 1, 2, 2); }
    for (const m of L.monsters) if (L.lit[L.idx(m.x, m.y)]) { ctx.fillStyle = "#ff4040"; ctx.fillRect(m.x * s, m.y * s, s, s); }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(game.p.x * s - 1, game.p.y * s - 1, s + 2, s + 2);
  }

  render(game) {
    this.renderHUD(game);
    this.renderMessages(game);
    this.renderMinimap(game);
  }

  // ---------------------------------------------------------- overlays ----
  showOverlay(id, on) { $(id).classList.toggle("show", on); }
  setPrompt(text) { const el = $("prompt"); el.textContent = text || ""; el.classList.toggle("show", !!text); }

  showEnd(game) {
    $("end-title").textContent = game.won ? "Victory!" : "You died";
    $("end-reason").textContent = game.won ? "You carried the Ember Crown out of the deep." : `${cap(game.deathReason)} on cave level ${game.depth}.`;
    $("end-stats").innerHTML = `
      <div><b>${game.score()}</b><span>score</span></div>
      <div><b>${game.maxDepth}</b><span>deepest level</span></div>
      <div><b>${game.p.lvl}</b><span>experience level</span></div>
      <div><b>${game.p.kills}</b><span>monsters slain</span></div>
      <div><b>${game.p.gold}</b><span>gold</span></div>
      <div><b>${game.turn}</b><span>turns</span></div>`;
    this.showOverlay("end", true);
  }
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
