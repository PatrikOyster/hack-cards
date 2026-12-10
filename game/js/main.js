// Wires the rules, the 3D view, the cards and the input together.
import { Game } from "./game.js";
import { View } from "./view.js";
import { UI } from "./ui.js";
import { Bot } from "./bot.js";
import { DIRS } from "./dungeon.js";
import { setupCreator } from "./creator.js";

const autoplay = new URLSearchParams(location.search).get("autoplay") === "1";
if (autoplay) document.body.classList.add("autoplay");

const game = new Game();
const view = new View(document.getElementById("stage"));
const bot = new Bot();
window.__game = game; window.__view = view; // handy for debugging in the console
let started = autoplay;
let pendingWand = null;   // uid of a wand waiting for a direction
let pendingThrow = null;  // "card" while choosing what to throw, else the uid waiting for a direction
let endShown = false, endTimer = 0;
let botTimer = 0, botPending = null;
let paraTimer = 0;

const ui = new UI({
  useCard: (uid) => { if (!canAct()) return; if (pendingThrow === "card") chooseThrow(uid); else useCard(uid); },
  eatFloor: (uid) => { if (canAct()) { game.act("eatFloor", uid); after(); } },
  pickUp: (uid) => { if (canAct()) { game.act("pickUp", uid); after(); } },
  throwCard: (uid, dir) => { if (canAct()) throwCard(uid, dir); },
  throwDir: (x, y) => view.dirToward(x, y),
  aim: (dir) => view.setDirPicker(!!dir, dir),
  dropCard: (uid) => { if (canAct()) { ui.flyCard(uid, "drop"); game.act("drop", uid); after(); } },
  equipTo: (uid, slot) => { if (canAct()) { skipFly = uid; game.act("equipTo", uid, slot); after(); skipFly = null; } },
  canAct: () => canAct(),
  pick: (uid) => { if (!autoplay && game.pendingIdentify && game.identifyPick(uid)) after(); },
});
let skipFly = null; // a dragged card is already where it was dropped

function canAct() { return started && !autoplay && !game.over && game.p.para <= 0 && !journalOpen; }

function useCard(uid, dir) {
  const it = game.inv.find((i) => i.uid === uid);
  if (!it) return;
  if (it.def.cat === "wand" && !dir) {
    pendingWand = uid;
    document.body.classList.add("picking");
    view.setDirPicker(true);
    ui.setPrompt(`Zap the ${game.baseName(it)}: choose a direction (WASD / QEZX), Esc to cancel`);
    return;
  }
  const consumed = ["potion", "scroll", "food"].includes(it.def.cat) || (it.def.cat === "wand");
  if (consumed) ui.flyCard(uid, "use");
  game.act("use", uid, dir);
  after();
}

function throwCard(uid, dir) {
  cancelThrow();
  if (!game.inv.find((i) => i.uid === uid)) return;
  ui.flyCard(uid, "throw");
  game.act("throw", uid, dir);
  after();
}

function startThrow() {
  cancelWand();
  pendingThrow = "card";
  document.body.classList.add("picking");
  ui.setPrompt("Throw: pick a card from your backpack (click or 1–0), Esc to cancel");
}

function chooseThrow(uid) {
  const it = game.inv.find((i) => i.uid === uid);
  if (!it) return;
  pendingThrow = uid;
  view.setDirPicker(true, null, 0xffb040);
  ui.setPrompt(`Throw the ${game.baseName(it)}: choose a direction (WASD / QEZX), Esc to cancel`);
}

function cancelThrow() {
  if (pendingThrow === null) return;
  pendingThrow = null;
  document.body.classList.remove("picking");
  view.setDirPicker(false);
  ui.setPrompt("");
}

function cancelWand() {
  pendingWand = null;
  document.body.classList.remove("picking");
  view.setDirPicker(false);
  ui.setPrompt("");
}

// After anything happened: play the effects, update cards and HUD.
function after() {
  const fx = game.fx.splice(0);
  const pulses = [];
  for (const e of fx) {
    view.handle(game, e);
    if (e.t === "equip" && e.uid !== skipFly) ui.flyToSlot(e.uid, e.slot);
    if (e.t === "pickup" || e.t === "identify") pulses.push(e.uid ?? null);
    if (e.t === "identify" && e.id) for (const it of game.inv) if (it.def.id === e.id) pulses.push(it.uid);
  }
  view.refresh(game);
  ui.renderHand(game);
  updateIdentifyPrompt();
  for (const uid of pulses) if (uid) ui.pulseCard(uid);
  ui.render(game);
}

// While an identify scroll waits for a choice, say so above the cave.
let identifyPrompt = false;
function updateIdentifyPrompt() {
  const n = game.pendingIdentify;
  if (n > 0) {
    identifyPrompt = true;
    ui.setPrompt(`Identify: click ${n === 1 ? "the item" : n + " items"} you want to know more about (glowing cards). Esc lets the scroll choose.`);
  } else if (identifyPrompt) { identifyPrompt = false; ui.setPrompt(""); }
}

function restart() {
  // the bot plays a new character every game; players get the character screen again
  game.reset(autoplay ? Game.randomChar() : game.char);
  bot.reset();
  endShown = false; endTimer = 0;
  cancelWand(); cancelThrow();
  ui.showOverlay("end", false);
  after();
  if (!autoplay) { started = false; creator.render(); ui.showOverlay("start", true); }
}

// ---------------------------------------------------------------- input ----
addEventListener("keydown", (e) => {
  if (autoplay) return;
  const k = e.key.toLowerCase();
  if (!started) { if (k === "enter") { e.preventDefault(); begin(); } return; }
  if (journalOpen) { if (k === "j" || k === "escape") toggleJournal(false); return; }
  if (k === "j" && !game.over) { toggleJournal(true); return; }
  if (game.over) { if (endShown && (k === "enter" || k === " ")) restart(); return; }
  if (game.pendingIdentify) {
    if (k === "escape") { game.identifyRandom(); after(); return; }
    if (/^[0-9]$/.test(k)) { const it = ui.sortedInv(game)[(parseInt(k, 10) + 9) % 10]; if (it && game.identifyPick(it.uid)) after(); }
    return;
  }
  if (game.p.para > 0) return;
  if (pendingThrow !== null) {
    if (k === "escape" || (k === "t" && pendingThrow === "card")) { cancelThrow(); return; }
    if (pendingThrow === "card") {
      if (/^[0-9]$/.test(k)) { const it = ui.sortedInv(game)[(parseInt(k, 10) + 9) % 10]; if (it) chooseThrow(it.uid); }
    } else if (DIRS[k]) throwCard(pendingThrow, DIRS[k]);
    return;
  }
  if (k === "t") { startThrow(); return; }
  if (k === "f") { game.act("eatFloor"); after(); return; }
  if (k === "g" || k === ",") { game.act("pickUp"); after(); return; }
  if (pendingWand) {
    if (k === "escape") { cancelWand(); return; }
    if (DIRS[k]) { const uid = pendingWand; cancelWand(); useCard(uid, DIRS[k]); }
    return;
  }
  if (DIRS[k]) { e.preventDefault(); game.act("move", ...DIRS[k]); after(); return; }
  if (k === " " || k === ".") { e.preventDefault(); game.act("rest"); after(); return; }
  if (k === "enter" || k === ">") { game.act("descend"); after(); return; }
  if (/^[0-9]$/.test(k)) {
    const idx = (parseInt(k, 10) + 9) % 10;
    const it = ui.sortedInv(game)[idx];
    if (it) useCard(it.uid);
  }
});
addEventListener("wheel", (e) => view.wheel(e.deltaY), { passive: true });
addEventListener("contextmenu", (e) => e.preventDefault());

let journalOpen = false;
function toggleJournal(on) {
  journalOpen = on;
  if (on) ui.renderJournal(game);
  ui.showOverlay("journal", on);
}
document.getElementById("journal-btn").addEventListener("click", () => { if (started && !autoplay && !game.over) toggleJournal(!journalOpen); });
document.getElementById("j-close").addEventListener("click", () => toggleJournal(false));
document.getElementById("journal").addEventListener("pointerdown", (e) => { if (e.target.id === "journal") toggleJournal(false); });

function begin() {
  started = true;
  ui.showOverlay("start", false);
}
document.getElementById("start-btn").addEventListener("click", begin);
const creator = setupCreator(game, (char) => { game.reset(char); bot.reset(); after(); });
document.getElementById("again-btn").addEventListener("click", restart);

// ------------------------------------------------------------ autoplay ----
function botTick() {
  if (botPending) {
    // the bot "hovers" a card before playing it, so viewers see the card
    const a = botPending; botPending = null; ui.hover = null;
    if (a.kind === "use") { const it = game.inv.find((i) => i.uid === a.uid); if (it && ["potion", "scroll", "food", "wand"].includes(it.def.cat)) ui.flyCard(a.uid, "use"); game.act("use", a.uid, a.dir); }
    if (a.kind === "drop") { ui.flyCard(a.uid, "drop"); game.act("drop", a.uid); }
    if (a.kind === "throw") { ui.flyCard(a.uid, "throw"); game.act("throw", a.uid, a.dir); }
    if (a.kind === "pick") game.identifyPick(a.uid);
    after();
    return 0.25;
  }
  const a = bot.decide(game);
  if (a.kind === "use" || a.kind === "drop" || a.kind === "pick" || a.kind === "throw") {
    botPending = a; ui.hover = a.uid; ui.layout();
    if (a.dir) { view.setDirPicker(true, a.kind === "throw" ? a.dir : null); setTimeout(() => view.setDirPicker(false), 450); }
    return 0.55;
  }
  if (a.kind === "move") game.act("move", a.dx, a.dy);
  else if (a.kind === "descend") game.act("descend");
  else if (a.kind === "eatFloor") game.act("eatFloor");
  else game.act("rest");
  after();
  const busy = game.level.monsters.some((m) => game.level.lit[game.level.idx(m.x, m.y)]);
  return busy ? 0.2 : 0.12;
}

// ----------------------------------------------------------------- loop ----
let last = performance.now(), firstFrame = true;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (started && !game.over) {
    if (game.p.para > 0) {
      paraTimer -= dt;
      if (paraTimer <= 0) { paraTimer = 0.18; game.passTurn(); after(); }
    } else if (autoplay) {
      botTimer -= dt;
      if (botTimer <= 0) botTimer = botTick();
    }
  }
  if (game.over) {
    endTimer += dt;
    if (!endShown && endTimer > 1.6) {
      endShown = true;
      ui.showEnd(game);
      parent.postMessage({ type: "jam-score", score: game.score(), final: true, scoreVersion: "v2" }, "*");
    }
    if (autoplay && endTimer > 6) restart();
  }
  view.update(game, dt);
  ui.renderMessages(game);
  if (firstFrame) {
    firstFrame = false;
    document.getElementById("loading").classList.remove("show");
    if (!autoplay) ui.showOverlay("start", true);
    requestAnimationFrame(() => parent.postMessage({ type: "jam-ready" }, "*"));
  }
  requestAnimationFrame(frame);
}

after();
requestAnimationFrame(frame);
