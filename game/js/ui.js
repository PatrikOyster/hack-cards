// DOM interface: the hand of item cards, the HUD, messages, minimap, overlays.
import { itemIcon } from "./view.js";
import { CATEGORY_LABEL, XP_LEVELS, MAX_DEPTH } from "./data.js";
import { WALL, STAIRS } from "./dungeon.js";

const CAT_ORDER = ["goal", "weapon", "armor", "ring", "amulet", "wand", "potion", "scroll", "food"];
const $ = (id) => document.getElementById(id);

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.hand = $("hand");
    this.cards = new Map();   // uid -> { el, sig }
    this.msgBox = $("messages");
    this.shownMsgs = 0;
    this.mini = $("minimap").getContext("2d");
    this.hover = null;
  }

  sortedInv(game) {
    return game.inv.slice().sort((a, b) => CAT_ORDER.indexOf(a.def.cat) - CAT_ORDER.indexOf(b.def.cat) || a.uid - b.uid);
  }

  // ------------------------------------------------------------- cards ----
  renderHand(game) {
    const inv = this.sortedInv(game);
    const keep = new Set();
    inv.forEach((it, i) => {
      keep.add(it.uid);
      const info = game.cardInfo(it);
      const sig = JSON.stringify(info) + i;
      let rec = this.cards.get(it.uid);
      if (!rec) {
        const el = document.createElement("div");
        el.className = "card enter";
        el.addEventListener("click", (e) => { e.stopPropagation(); this.h.useCard(it.uid); });
        el.addEventListener("contextmenu", (e) => { e.preventDefault(); e.stopPropagation(); this.h.dropCard(it.uid); });
        el.addEventListener("pointerenter", () => { this.hover = it.uid; this.layout(); });
        el.addEventListener("pointerleave", () => { if (this.hover === it.uid) this.hover = null; this.layout(); });
        setTimeout(() => el.classList.remove("enter"), 450);
        this.hand.append(el);
        rec = { el, sig: "" };
        this.cards.set(it.uid, rec);
      }
      if (rec.sig !== sig) {
        rec.sig = sig;
        rec.el.dataset.cat = it.def.cat;
        rec.el.classList.toggle("worn", info.worn);
        rec.el.classList.toggle("cursed", info.cursed);
        rec.el.classList.toggle("blessed", info.blessed);
        rec.el.classList.toggle("unknown", !info.known);
        const ench = info.ench !== null && info.ench !== 0 ? `<span class="ench">${info.ench > 0 ? "+" : ""}${info.ench}</span>` : "";
        rec.el.innerHTML = `
          <div class="card-frame">
            <div class="card-name">${ench}${info.title}</div>
            <div class="card-art"><img src="${itemIcon(it.def, game.looks)}" alt=""></div>
            <div class="card-type">${CATEGORY_LABEL[it.def.cat]}${info.cursed ? " · cursed" : info.blessed ? " · blessed" : ""}</div>
            <div class="card-desc">${info.desc}</div>
            <div class="card-action">${info.action}</div>
            ${info.stat ? `<div class="card-stat">${info.stat}</div>` : ""}
            ${info.qty > 1 ? `<div class="card-qty">×${info.qty}</div>` : ""}
            ${i < 10 ? `<div class="card-key">${(i + 1) % 10}</div>` : ""}
            ${info.worn ? `<div class="card-worn">${it.worn === "weapon" ? "WIELDED" : "WORN"}</div>` : ""}
            ${!info.known ? `<div class="card-q">?</div>` : ""}
          </div>`;
      }
      rec.index = i;
    });
    for (const [uid, rec] of this.cards) if (!keep.has(uid)) { rec.el.remove(); this.cards.delete(uid); if (this.hover === uid) this.hover = null; }
    this.count = inv.length;
    this.layout();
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
