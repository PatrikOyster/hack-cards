// Wires the rules, the 3D view, the cards and the input together.
import { Game } from "./game.js";
import { View } from "./view.js";
import { UI } from "./ui.js";
import { Bot } from "./bot.js";
import { DIRS, DOOR, CORRIDOR } from "./dungeon.js";
import { setupCreator } from "./creator.js";
import { ITEM } from "./data.js";
import { Sound, weaponKind, monsterSound } from "./audio.js";

const autoplay = new URLSearchParams(location.search).get("autoplay") === "1";
if (autoplay) document.body.classList.add("autoplay");

const game = new Game();
game.interactive = !autoplay; // teleport control asks the player
game.persist = !autoplay;     // save files and bones: never for the bot
// teleport control: click the minimap to pick the spot
document.getElementById("minimap").addEventListener("click", (e) => {
  if (!game.pendingTeleport) return;
  const r = e.currentTarget.getBoundingClientRect(), L = game.level;
  game.finishTeleport([Math.floor(((e.clientX - r.left) / r.width) * L.w), Math.floor(((e.clientY - r.top) / r.height) * L.h)]);
  after();
});
const view = new View(document.getElementById("stage"));
const bot = new Bot();
window.__game = game; window.__view = view; window.__sound = null; // handy for debugging in the console
let started = autoplay;
let pendingWand = null;   // uid of a wand waiting for a direction
let pendingThrow = null;  // "card" while choosing what to throw, else the uid waiting for a direction
let endShown = false, endTimer = 0;
let botTimer = 0, botPending = null;
let paraTimer = 0;

const ui = new UI({
  useCard: (uid) => { if (!canAct()) return; if (pendingThrow === "card") chooseThrow(uid); else useCard(uid); },
  openBox: (uid) => { if (canAct()) { game.act("openBox", uid); after(); } },
  buy: (uid) => { if (canAct()) { game.act("buy", uid); after(); } },
  bagPut: () => { if (canAct() && game.openBag && !game.pendingIdentify) { game.pickMode = "bag"; game.pendingIdentify = 1; after(); } },
  bagTake: (uid) => { if (canAct()) { game.bagTake(uid); after(); } },
  bagClose: () => { game.openBag = null; after(); },
  offer: (uid) => { if (canAct()) { game.act("offer", uid); after(); } },
  pray: () => askPray(),
  drinkFountain: () => { if (canAct()) { game.act("quaffFountain"); after(); } },
  cast: (id) => { if (canAct()) castSpell(id); },
  sit: () => { if (canAct()) { game.act("sit"); after(); } },
  offerCrown: () => { if (canAct()) { game.act("offerCrown"); after(); } },
  engrave: () => { if (canAct()) openEngrave(); },
  enhance: (name) => { if (!game.over) { game.enhance(name); after(); ui.renderJournal(game); } },
  donate: () => { if (canAct()) { game.act("donate"); after(); } },
  consult: (major) => { if (canAct()) { game.act("consult", major); after(); } },
  drinkSink: () => { if (canAct()) { game.act("quaffSink"); after(); } },
  kickSink: () => { if (canAct()) { game.act("kickSink"); after(); } },
  dipFountain: () => { if (canAct() && !game.pendingIdentify) { game.startDip(); after(); } },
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
let skipFly = null;
// sound: never in autoplay; starts with the first click or key press
const sound = new Sound();
window.__sound = sound;
function startSound() { if (!autoplay) { sound.start(); syncMusic(); } }
function syncMusic() { sound.setDepth(game.depth, game.finalStretch()); }
addEventListener("pointerdown", startSound, { capture: true });
const soundBtn = document.getElementById("sound-btn");
function toggleSound() { sound.setMuted(!sound.muted); soundBtn.classList.toggle("off", sound.muted); soundBtn.textContent = sound.muted ? "🔇" : "🔊"; }
soundBtn.addEventListener("click", toggleSound);

// Which sound goes with which event. Melee and thrown hits are matched to the
// weapon that made them; a thrown hit lands when the missile arrives.
let blowKind = null, blowDelay = 0, shots = 0, lastAttacker = null;
function playSound(e) {
  const d = blowDelay;
  switch (e.t) {
    case "move":
      if (e.who === "P") {
        const tile = game.level.tile(e.to[0], e.to[1]);
        sound.play("step", { surface: tile === CORRIDOR ? "gravel" : tile === DOOR ? "wood" : "stone" });
      }
      break;
    case "attack":
      if (e.who === "P") { blowKind = weaponKind(game.gear.weapon?.def); blowDelay = 0; sound.play("swing", { kind: blowKind }); }
      else { lastAttacker = e.n; sound.play("mattack", { n: e.n }); }
      break;
    case "hurt":
      if (e.who === "P") sound.play("hurt", { n: lastAttacker, delay: 0.08 });
      else if (blowKind) sound.play("impact", { kind: blowKind, body: monsterSound(e.n).body, delay: d });
      break;
    case "miss": if (blowKind === "arrow" || blowKind === "thrown") sound.play("clatter", { kind: blowKind, delay: d }); break;
    case "die": sound.play("die", { n: e.n, delay: d }); break;
    case "dead": sound.play("dead"); break;
    case "won": sound.play("won"); break;
    case "gold": sound.play("gold"); break;
    case "pickup": sound.play("pickup"); break;
    case "equip": sound.play("equip", { cat: game.inv.find((i) => i.uid === e.uid)?.def.cat }); break;
    case "unequip": sound.play("unequip"); break;
    case "drop": sound.play("drop", { cat: game.level.items.find((f) => f.item.uid === e.uid)?.item.def.cat }); break;
    case "cardUse": if (e.cat === "potion") sound.play("potion"); else if (e.cat === "scroll") sound.play("scroll"); else if (e.cat === "food") sound.play("eat"); break;
    case "floor": sound.play("eat"); break;
    case "identify": sound.play("identify"); break;
    case "heal": sound.play("heal"); break;
    case "levelup": sound.play("levelup"); break;
    case "throw": {
      const flight = 0.12 + Math.max(1, e.path.length) * 0.055;
      const kind = e.item.def.cat === "potion" ? "potion" : e.item.def.ammo && e.fired ? "arrow" : "thrown";
      const off = shots++ * 0.16; // more arrows from one shot follow each other
      sound.play("throw", { kind, fired: e.fired, flight, delay: off });
      blowKind = kind; blowDelay = off + flight;
      if (!e.target && kind !== "potion") sound.play("clatter", { kind, delay: blowDelay });
      break;
    }
    case "shatter": sound.play("shatter", { delay: blowDelay || 0.25 }); break;
    case "ray": sound.play("zap", { kind: e.kind }); break;
    case "cast": case "spell": sound.play("magic"); break;
    case "teleport": if (e.who === "P") sound.play("teleport"); break;
    case "glow": case "burst": sound.play("magic"); break;
    case "trap": sound.play(e.sprung ? "trap" : "found", { kind: e.kind }); break;
    case "door": sound.play("door", { kind: e.kind }); break;
    case "box": sound.play("door", { kind: "open" }); break;
    case "level": if (started) sound.play("descend"); syncMusic(); break;
  }
}

function canAct() { return started && !autoplay && !game.over && game.p.para <= 0 && !journalOpen && !game.pendingWish && !game.pendingPoly && !game.pendingAsk && !game.pendingWrite && !menuOpen && !engraveOpen; }
// NetHack asks "Are you sure you want to pray?": a second press (or click) does it.
let prayArmed = false;
function askPray() {
  if (!canAct()) return;
  if (!prayArmed) { prayArmed = true; ui.setPrompt("Are you sure you want to pray? Press Shift+P (or click Pray) again to pray, anything else to cancel."); return; }
  prayArmed = false; ui.setPrompt(""); game.act("pray"); after();
}
// A magic marker: pick a scroll you know to write on blank paper.
function showWrite() {
  const el = document.getElementById("write");
  if (!game.pendingWrite) { el.classList.remove("show"); return; }
  if (el.classList.contains("show")) return;
  const list = document.getElementById("write-list");
  list.innerHTML = "";
  for (const id of game.writable()) {
    const b = document.createElement("button");
    const c = game.inkCost(id);
    b.innerHTML = `${id.replace("scroll of ", "")}<small> · ink ${Math.floor(c / 2)}–${c - 1}</small>`;
    b.onclick = () => { el.classList.remove("show"); game.act("writeScroll", id); after(); };
    list.appendChild(b);
  }
  el.classList.add("show");
}
document.getElementById("write-cancel").addEventListener("click", () => { game.pendingWrite = null; document.getElementById("write").classList.remove("show"); after(); });
document.getElementById("pray-btn").addEventListener("click", () => askPray());

function useCard(uid, dir) {
  const it = game.inv.find((i) => i.uid === uid);
  if (!it) return;
  if (((it.def.cat === "wand" && !it.def.nodir) || it.def.dir) && !dir) {
    pendingWand = uid;
    document.body.classList.add("picking");
    view.setDirPicker(true);
    const verb = it.def.id === "saddle" ? "Put on" : it.def.id === "pick-axe" ? "Dig with" : it.def.id === "mirror" ? "Hold up" : it.def.id === "stethoscope" ? "Listen with" : "Zap";
    ui.setPrompt(`${verb} the ${game.baseName(it)}: choose a direction (${dirKeys()}, . at yourself, > down), Esc to cancel`);
    return;
  }
  if (it.def.ammo && game.gear.weapon?.def.launcher === it.def.ammo && !dir) { fire(uid); return; }
  const consumed = ["potion", "scroll", "food"].includes(it.def.cat) || (it.def.cat === "wand");
  if (consumed) ui.flyCard(uid, "use");
  game.act("use", uid, dir);
  after();
}

// Cast a spell: those that fly somewhere ask for a direction first, like a wand.
function castSpell(id, dir) {
  const d = game.spellDef(id);
  if (!d || !game.p.spells[id]) return;
  cancelThrow();
  if (d.dir && !dir) {
    pendingWand = (dir2) => castSpell(id, dir2);
    document.body.classList.add("picking");
    view.setDirPicker(true, null, 0xa090ff);
    ui.setPrompt(`Cast ${id}: choose a direction (${dirKeys()}, . at yourself, > down), Esc to cancel`);
    return;
  }
  game.act("castSpell", id, dir);
  after();
}
// Shift+Z: pick a spell by its letter.
let pendingSpell = false;
function askSpell() {
  const rows = game.spellRows();
  if (!rows.length) { game.msg("You don't know any spells."); after(); return; }
  cancelWand(); cancelThrow();
  pendingSpell = true;
  ui.setPrompt("Cast which spell? " + rows.map((r, i) => `${String.fromCharCode(97 + i)}) ${r.id}`).join("  ") + "  (Esc to cancel)");
}
// ---- "#": NetHack's extended commands, as a menu ----
let menuOpen = false, menuEntries = [];
function showMenu(title, entries) {
  cancelWand(); cancelThrow();
  menuEntries = entries; menuOpen = true;
  document.getElementById("cmd-title").textContent = title;
  const list = document.getElementById("cmd-list");
  list.innerHTML = "";
  for (const [key, label, desc, fn] of entries) {
    const b = document.createElement("button");
    const k = document.createElement("kbd"); k.textContent = key;
    const t = document.createElement("span"); const n = document.createElement("b"); n.textContent = label; const d = document.createElement("small"); d.textContent = desc; t.append(n, d);
    b.append(k, t);
    b.onclick = () => { closeMenu(); fn(); };
    list.appendChild(b);
  }
  ui.showOverlay("cmd", true);
}
function closeMenu() { menuOpen = false; ui.showOverlay("cmd", false); }
// Ask for a direction, then do something with it (shares the wand prompt).
function askDir(label, fn, self = true) {
  cancelThrow();
  pendingWand = fn;
  document.body.classList.add("picking");
  view.setDirPicker(true, null, 0xf0d080);
  ui.setPrompt(`${label}: choose a direction (${dirKeys()}${self ? ", . here" : ""}), Esc to cancel`);
}
// m, then a direction: that one step picks nothing up and starts no fight (NetHack's m prefix).
function askStep() { if (canAct()) askDir("Step without picking up", (d) => { game.act("move", d[0], d[1], true); after(); }, false); }
function askKick() { if (canAct()) askDir("Kick", (d) => { game.act("kick", d); after(); }, false); }
// #monster: the power of the shape you are in. A breath needs a direction.
function monsterPower() {
  if (!canAct()) return;
  if (game.needsDirPower()) askDir("Breathe", (d) => { game.act("monsterPower", d); after(); }, false);
  else { game.act("monsterPower"); after(); }
}
function invokeArtifact() {
  const arts = game.invokable();
  if (!arts.length) { game.msg("You carry no artifact to invoke."); after(); return; }
  if (arts.length === 1) { game.act("invoke", arts[0].uid); after(); return; }
  showMenu("Invoke which artifact?", arts.map((it, i) => [String.fromCharCode(97 + i), it.def.name, it.def.desc || "", () => { game.act("invoke", it.uid); after(); }]));
}
function showCommands() {
  if (!canAct()) return;
  showMenu("What do you want to do?", [
    ["c", "Chat", "Talk to the creature next to you", () => askDir("Chat", (d) => { game.act("chat", d); after(); }, false)],
    ["k", "Kick", "Kick a monster, a thing on the floor, a door or the furniture", () => askKick()],
    ["m", "Monster power", "In a monster's shape: breathe, spit, gaze, call your kin, or whatever else the shape can do", () => monsterPower()],
    ["e", "Engrave", "Write on the floor. Elbereth scares monsters", () => openEngrave()],
    ["s", "Sit", "Sit down: on a throne, if you dare", () => { game.act("sit"); after(); }],
    ["u", "Untrap", "Disarm a trap next to you, or a box at your feet", () => askDir("Untrap", (d) => { game.act("untrap", d); after(); })],
    ["t", "Turn undead", "A priest's chant against the undead", () => { game.act("turnUndead"); after(); }],
    ["g", "Drop gold", "Put down all the gold you carry", () => { game.act("dropGold"); after(); }],
    ["i", "Invoke", "Call on the power of an artifact", () => invokeArtifact()],
    ["r", "Ride", game.p.steed ? "Get off your steed" : "Mount the saddled steed next to you", () => { game.act("ride"); after(); }],
    ["z", "Cast", "Cast a spell you know (Shift+Z)", () => askSpell()],
    ["a", "Skills", "Advance the skills you have practised (journal)", () => toggleJournal(true)],
  ]);
}
document.getElementById("cmd-btn").addEventListener("click", () => showCommands());
document.getElementById("cmd-cancel").addEventListener("click", () => closeMenu());
// E: write on the floor.
let engraveOpen = false, engraveWith = 0;
function openEngrave() {
  if (!canAct()) return;
  cancelWand(); cancelThrow();
  engraveOpen = true; engraveWith = 0;
  const box = document.getElementById("engrave-with");
  box.innerHTML = "";
  for (const t of game.engraveTools()) {
    const b = document.createElement("button");
    b.textContent = t.label; b.classList.toggle("on", t.uid === engraveWith);
    b.onclick = () => { engraveWith = t.uid; for (const o of box.children) o.classList.toggle("on", o === b); input.focus(); };
    box.appendChild(b);
  }
  const input = document.getElementById("engrave-text");
  ui.showOverlay("engrave", true);
  input.focus(); input.select();
}
function closeEngrave() { engraveOpen = false; ui.showOverlay("engrave", false); document.getElementById("engrave-text").blur(); }
function submitEngrave() {
  const text = document.getElementById("engrave-text").value;
  closeEngrave();
  if (text.trim()) { game.act("engrave", text, engraveWith); after(); }
}
document.getElementById("engrave-ok").addEventListener("click", () => submitEngrave());
document.getElementById("engrave-cancel").addEventListener("click", () => closeEngrave());

// A direction was chosen for the waiting wand, tool or spell.
function aimWand(dir) { const w = pendingWand; cancelWand(); if (typeof w === "function") w(dir); else useCard(w, dir); }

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

// Shoot arrows from the wielded bow: V, or click the arrows.
function fire(uid) {
  const bow = game.gear.weapon;
  if (!uid) uid = game.inv.find((i) => i.def.ammo && bow?.def.launcher === i.def.ammo)?.uid;
  if (!uid) { game.msg(bow?.def.launcher ? "You have no arrows." : "You are not wielding a bow."); after(); return; }
  cancelWand();
  pendingThrow = uid;
  document.body.classList.add("picking");
  view.setDirPicker(true, null, 0x90d060);
  ui.setPrompt(`Shoot: choose a direction (${dirKeys()}), Esc to cancel`);
}

function chooseThrow(uid) {
  const it = game.inv.find((i) => i.uid === uid);
  if (!it) return;
  pendingThrow = uid;
  view.setDirPicker(true, null, 0xffb040);
  ui.setPrompt(`Throw the ${game.baseName(it)}: choose a direction (${dirKeys()}), Esc to cancel`);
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
  document.body.classList.toggle("halluc", game.p.tmp?.halluc > 0);
  const fx = game.fx.splice(0);
  blowKind = null; blowDelay = 0; shots = 0; lastAttacker = null;
  const pulses = [];
  for (const e of fx) {
    view.handle(game, e);
    playSound(e);
    if (e.t === "equip" && e.uid !== skipFly) ui.flyToSlot(e.uid, e.slot);
    if (e.t === "pickup" || e.t === "identify") pulses.push(e.uid ?? null);
    if (e.t === "identify" && e.id) for (const it of game.inv) if (it.def.id === e.id) pulses.push(it.uid);
  }
  view.refresh(game);
  ui.renderHand(game);
  updateIdentifyPrompt();
  if (fx.some((e) => e.t === "journal") && !autoplay) toggleJournal(true);
  showWish();
  showAsk();
  showWrite();
  for (const uid of pulses) if (uid) ui.pulseCard(uid);
  ui.render(game);
  if (fx.some((e) => e.t === "level") || game.turn - lastSave >= 40) saveNow();
  const L = game.level, near = L.monsters.filter((m) => game.sees(m.x, m.y) && !m.tame && !m.peaceful).length;
  sound.setDanger(Math.min(1, near / 3));
}

// ---- save file: written as you play, gone when you die ----
let lastSave = 0;
function saveNow() {
  if (!game.persist || !started || game.over || game.turn < 1) return;
  if (game.saveGame()) lastSave = game.turn;
}
document.addEventListener("visibilitychange", () => { if (document.hidden) saveNow(); });
window.addEventListener("pagehide", saveNow);
function showContinue() {
  const info = game.persist && !autoplay ? Game.savedInfo() : null;
  document.getElementById("continue-row").hidden = !info;
  document.getElementById("start-btn").textContent = info ? "Begin a new adventure" : "Begin the adventure";
  if (info) document.getElementById("continue-info").textContent = `Your ${info.title} waits on ${info.where}: level ${info.lvl}, turn ${info.turn}. A new adventure replaces this one.`;
}
function continueGame() {
  if (!game.loadGame()) { game.msg("The saved game could not be read."); showContinue(); return; }
  bot.reset();
  endShown = false; endTimer = 0; lastSave = game.turn;
  startSound();
  started = true;
  ui.showOverlay("start", false);
  game.msg(`Welcome back, ${game.title()}!`, "good");
  after();
}

// While an identify scroll waits for a choice, say so above the cave.
let identifyPrompt = false;
// A wand of wishing: pick one of the best things in the game.
// A yes-or-no question from the game ("Do you want to change into a wolf?").
function showAsk() {
  const el = document.getElementById("ask");
  if (!game.pendingAsk) { el.classList.remove("show"); return; }
  if (autoplay) { game.answerAsk(false); return; }
  document.getElementById("ask-title").textContent = game.pendingAsk.q;
  // a question that wants words for an answer (the vault guard asks your name)
  const words = !!game.pendingAsk.text, box = document.getElementById("ask-text");
  document.getElementById("ask-yn").hidden = words; document.getElementById("ask-say").hidden = !words;
  if (words && !el.classList.contains("show")) { box.value = ""; setTimeout(() => box.focus(), 0); }
  el.classList.add("show");
}
function sayAsk() {
  if (!game.pendingAsk?.text) return;
  const box = document.getElementById("ask-text");
  game.answerGuard(box.value);
  box.blur();
  document.getElementById("ask").classList.remove("show");
  after();
}
document.getElementById("ask-ok").addEventListener("click", sayAsk);
function answerAsk(yes) {
  if (!game.pendingAsk) return;
  game.answerAsk(yes);
  document.getElementById("ask").classList.remove("show");
  after();
}
document.getElementById("ask-yes").addEventListener("click", () => answerAsk(true));
document.getElementById("ask-no").addEventListener("click", () => answerAsk(false));
function showWish() {
  const el = document.getElementById("wish");
  const poly = !game.pendingWish && !!game.pendingPoly;
  if (!game.pendingWish && !poly) { el.classList.remove("show"); return; }
  if (autoplay) { if (poly) game.choosePoly(""); else game.grantWish(game.wishOptions()[0]); return; }
  if (el.classList.contains("show")) return;
  // the same box asks what to become, for one with polymorph control
  document.getElementById("wish-title").textContent = poly ? "Become what kind of monster?" : "You may wish for an object";
  document.getElementById("wish-sub").innerHTML = poly ? "You control the change. Name a monster, as in NetHack: <b>xorn</b>, <b>vampire lord</b>, <b>red dragon</b>. Your own kind makes a new you." : "Say what you want, as in NetHack: <b>2 blessed scrolls of charging</b>, <b>blessed +2 speed boots</b>. Ask for more than +3 and you will often get +0.";
  document.getElementById("wish-text").placeholder = poly ? "xorn" : "blessed +2 speed boots";
  document.getElementById("wish-ok").firstChild.textContent = poly ? "Become " : "Wish ";
  const list = document.getElementById("wish-list");
  list.innerHTML = "";
  const input = document.getElementById("wish-text");
  input.value = ""; document.getElementById("wish-note").textContent = "";
  for (const id of poly ? game.polyOptions().map((d) => d.n) : game.wishOptions()) {
    const b = document.createElement("button");
    b.textContent = id;
    b.onclick = () => { input.value = poly ? id : `blessed ${ITEM[id]?.cat === "armor" ? "+2 " : ""}${id}`; input.focus(); };
    list.appendChild(b);
  }
  el.classList.add("show");
  setTimeout(() => input.focus(), 0);
}
// Speak the wish. An empty one leaves the choice to chance, as in NetHack.
function submitWish(chance = false) {
  const input = document.getElementById("wish-text"), note = document.getElementById("wish-note");
  if (game.pendingPoly && !game.pendingWish) {
    if (!document.getElementById("wish").classList.contains("show")) return;
    if (!chance && !input.value.trim()) { note.textContent = "Name a monster, or leave it to chance."; input.focus(); return; }
    if (game.choosePoly(chance ? "" : input.value)) { input.blur(); document.getElementById("wish").classList.remove("show"); after(); return; }
    note.textContent = game.pendingPoly?.note || "Try another."; input.select(); return;
  }
  if (!game.pendingWish || !document.getElementById("wish").classList.contains("show")) return;
  if (!chance && !input.value.trim()) { note.textContent = "Write what you wish for, or leave it to chance."; input.focus(); return; }
  if (game.wish(chance ? "" : input.value)) { input.blur(); document.getElementById("wish").classList.remove("show"); after(); return; }
  note.textContent = "Nothing fitting that description exists in the game. Try other words.";
  input.select();
  after();
}
document.getElementById("wish-ok").addEventListener("click", () => submitWish());
document.getElementById("wish-random").addEventListener("click", () => submitWish(true));

function updateIdentifyPrompt() {
  const n = game.pendingIdentify;
  if (n > 0) {
    identifyPrompt = true;
    ui.setPrompt(game.pickMode === "bag" ? `Put in: click the card you want to put into the ${game.openBag ? game.baseName(game.openBag) : "bag"}. Esc: never mind.` : game.pickMode === "dip" ? "Dip: click the card you want to dip into the fountain. Esc: never mind." : game.pickMode === "charge" ? "Charging: click the wand or ring you want to charge (glowing cards)." : `Identify: click ${n === 1 ? "the item" : n + " items"} you want to know more about (glowing cards). Esc lets the scroll choose.`);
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
  if (!autoplay) { started = false; creator.render(); ui.showOverlay("start", true); showContinue(); }
}

// ---------------------------------------------------------------- input ----
// Keys: WASD + QEZX, or NetHack's vi-keys HJKL + YUBN. Arrow keys work in both.
// The WASD block is read by where the keys sit, not by the letters on them, so it is the same block
// of keys on a French keyboard (where it reads ZQSD + AEWX) or a German one (QEYX); the texts on
// screen show the letters of the keyboard in use. The number row works the same way: on a French
// keyboard it gives the digits only with Shift, and here it uses a card without.
const MOVE_CODES = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyQ: [-1, -1], KeyE: [1, -1], KeyZ: [-1, 1], KeyX: [1, 1] };
const QWERTY = { KeyQ: "Q", KeyW: "W", KeyA: "A", KeyZ: "Z" }, AZERTY = { KeyQ: "A", KeyW: "Z", KeyA: "Q", KeyZ: "W" }, QWERTZ = { KeyZ: "Y" };
const keyCaps = { KeyW: "W", KeyA: "A", KeyS: "S", KeyD: "D", KeyQ: "Q", KeyE: "E", KeyZ: "Z", KeyX: "X" };
const caps = (...codes) => codes.map((c) => keyCaps[c]).join("");
function setCaps(next) {
  let changed = false;
  for (const c in next) if (c in keyCaps && /^[A-Z]$/.test(next[c]) && keyCaps[c] !== next[c]) { keyCaps[c] = next[c]; changed = true; }
  if (changed) setKeys(viKeys);
}
// One key of the block, pressed, tells which keyboard this is.
function learnKey(e) {
  if (!(e.code in MOVE_CODES) || e.ctrlKey || e.altKey || e.metaKey || e.key.length !== 1) return;
  const ch = e.key.toUpperCase();
  setCaps(ch === AZERTY[e.code] ? { ...QWERTY, ...AZERTY }
    : ch === QWERTZ[e.code] ? { ...QWERTY, ...QWERTZ }
    : ch === QWERTY[e.code] ? { ...QWERTY, KeyZ: e.code !== "KeyZ" && keyCaps.KeyZ === "Y" ? "Y" : "Z" }
    : { [e.code]: ch });
}
// A digit: typed, or the key of the number row where another keyboard has it.
const digitOf = (k, e) => /^[0-9]$/.test(k) ? k : e.shiftKey || e.ctrlKey || e.altKey || e.metaKey ? null : /^Digit([0-9])$/.exec(e.code || "")?.[1] ?? null;
let viKeys = false;
try { viKeys = localStorage.getItem("hackcards-keys") === "vi"; } catch { /* no storage in the sandbox */ }
const VI = { h: [-1, 0], j: [0, 1], k: [0, -1], l: [1, 0], y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1] };
const ARROWS = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
// (an event that names no key position, such as one made in a test, is read by its letter)
const dirOf = (k, e) => (viKeys ? VI[k] : e?.code ? MOVE_CODES[e.code] : DIRS[k]) || ARROWS[k];
const wasd = () => caps("KeyW", "KeyA", "KeyS", "KeyD"), diag = () => caps("KeyQ", "KeyE", "KeyZ", "KeyX");
const dirKeys = () => (viKeys ? "HJKL / YUBN" : `${wasd()} / ${diag()}`);
function setKeys(vi) {
  viKeys = vi;
  try { localStorage.setItem("hackcards-keys", vi ? "vi" : "wasd"); } catch { /* fine */ }
  for (const b of document.querySelectorAll("#cc-keys button")) b.classList.toggle("on", (b.dataset.keys === "vi") === vi);
  const jk = vi ? "I" : "J";
  document.querySelector("#journal-btn kbd").textContent = jk;
  document.getElementById("journal-btn").title = `Journal (${jk})`;
  document.getElementById("j-close").title = `Close (${jk} or Esc)`;
  const move = vi ? "<b>HJKL</b> moves, <b>Y U B N</b> diagonally" : `<b>${wasd()}</b> moves, <b>${[...diag()].join(" ")}</b> diagonally`;
  document.querySelector('#cc-keys [data-keys="wasd"]').textContent = `${wasd()} + ${diag()}`;
  document.getElementById("cc-move").innerHTML = move;
  document.getElementById("help").textContent = (vi
    ? "HJKL + YUBN move/attack · Space wait · Enter use stairs (< up) · 1–0 or click: use a backpack card · drag onto equipment to wear, next to you to drop, farther out to throw (T) · F shoot a bow · Ctrl+D kick · C close a door · O open a box · Shift+B buy · P pay · drop in a shop to sell · E eat / G pick up what you stand on · I journal · M, then a step: walk onto things without picking them up · Shift+M sound · wheel: zoom"
    : wasd() + " + " + diag() + " move/attack · Space wait · Enter use stairs (< up) · 1–0 or click: use a backpack card · drag onto equipment to wear, next to you to drop, farther out to throw (T) · V shoot a bow · K kick · C close a door · O open a box · B buy · P pay · drop in a shop to sell · F eat / G pick up what you stand on · J journal · M, then a step: walk onto things without picking them up · Shift+M sound · wheel: zoom");
}
for (const b of document.querySelectorAll("#cc-keys button")) b.addEventListener("click", () => setKeys(b.dataset.keys === "vi"));
setKeys(viKeys);
// which keyboard: the browser says, where it can; else a guess from its language, put right by the first key pressed
{
  const guess = () => { const l = navigator.language || ""; if (/^fr(-(fr|be))?$/i.test(l)) setCaps(AZERTY); else if (/^de(-|$)/i.test(l)) setCaps(QWERTZ); };
  try { navigator.keyboard.getLayoutMap().then((m) => setCaps(Object.fromEntries(Object.keys(MOVE_CODES).map((c) => [c, (m.get(c) || "").toUpperCase()]))), guess); } catch { guess(); }
}

addEventListener("keydown", (e) => {
  if (autoplay) return;
  startSound();
  // typing in a text box is not playing
  if (e.target?.id === "wish-text") { if (e.key === "Enter") { e.preventDefault(); submitWish(); } return; }
  if (game.pendingAsk?.text) { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); sayAsk(); } else if (e.target?.id !== "ask-text") document.getElementById("ask-text").focus(); return; }
  if (e.target?.id === "engrave-text") { if (e.key === "Escape") closeEngrave(); else if (e.key === "Enter") { e.preventDefault(); submitEngrave(); } return; }
  const k = e.key.toLowerCase(), digit = digitOf(k, e);
  learnKey(e);
  if (!started) { if (k === "enter") { e.preventDefault(); begin(); } return; }
  const journalKey = viKeys ? "i" : "j";
  if (journalOpen) { if (k === journalKey || k === "escape") toggleJournal(false); return; }
  if (k === journalKey && !game.over) { toggleJournal(true); return; }
  if (e.key === "M") { toggleSound(); return; }
  if (game.over) {
    if (!endShown) return;
    if (ui.endAsking()) {
      // the questions at the end: Y, N, and Q or Esc to skip the rest
      if (ui.endShowing()) { if (k === "enter" || k === " " || k === "y" || k === "n") { e.preventDefault(); ui.endAnswer(true); } else if (k === "q" || k === "escape") ui.endSkip(); }
      else if (k === "y" || k === "enter") { e.preventDefault(); ui.endAnswer(true); }
      else if (k === "n" || k === " ") { e.preventDefault(); ui.endAnswer(false); }
      else if (k === "q" || k === "escape") ui.endSkip();
      return;
    }
    if (k === "enter" || k === " ") restart();
    return;
  }
  if (engraveOpen) { if (k === "escape") closeEngrave(); else if (k === "enter") { e.preventDefault(); submitEngrave(); } return; }
  if (menuOpen) {
    e.preventDefault();
    const ent = menuEntries.find((x) => x[0] === k);
    closeMenu();
    if (ent) ent[3]();
    return;
  }
  if (game.pendingWish || game.pendingPoly) { showWish(); document.getElementById("wish-text").focus(); return; }
  if (game.pendingAsk) { e.preventDefault(); if (k === "y") answerAsk(true); else if (k === "n" || k === "escape") answerAsk(false); else showAsk(); return; }
  // teleport control: pick a spot with the cursor, or a level by number
  if (game.pendingTeleport) {
    e.preventDefault();
    const d = dirOf(k, e);
    if (d) { const t = game.pendingTeleport, L = game.level; t[0] = Math.max(1, Math.min(L.w - 2, t[0] + d[0] * (e.shiftKey ? 8 : 1))); t[1] = Math.max(1, Math.min(L.h - 2, t[1] + d[1] * (e.shiftKey ? 8 : 1))); after(); }
    else if (k === "enter" || k === "." || k === ",") { game.finishTeleport(game.pendingTeleport); after(); }
    else if (k === "escape") { game.finishTeleport(null); after(); }
    return;
  }
  if (game.pendingLevel != null) {
    e.preventDefault();
    if (digit && game.pendingLevel.length < 2) { game.pendingLevel += digit; ui.setPrompt(`Teleport to level: ${game.pendingLevel}`); }
    else if (k === "backspace") { game.pendingLevel = game.pendingLevel.slice(0, -1); ui.setPrompt(`Teleport to level: ${game.pendingLevel}`); }
    else if (k === "enter") { const n = parseInt(game.pendingLevel, 10); ui.setPrompt(""); game.finishLevelTeleport(Number.isFinite(n) ? n : null); after(); }
    else if (k === "escape") { ui.setPrompt(""); game.finishLevelTeleport(null); after(); }
    return;
  }
  if (game.pendingIdentify) {
    if (k === "escape") { game.identifyRandom(); after(); return; }
    if (digit) { const it = ui.sortedInv(game)[(parseInt(digit, 10) + 9) % 10]; if (it && game.identifyPick(it.uid)) after(); }
    return;
  }
  if (game.p.para > 0) return;
  if (pendingThrow !== null) {
    if (k === "escape" || (k === "t" && pendingThrow === "card")) { cancelThrow(); return; }
    if (pendingThrow === "card") {
      if (digit) { const it = ui.sortedInv(game)[(parseInt(digit, 10) + 9) % 10]; if (it) chooseThrow(it.uid); }
    } else if (dirOf(k, e)) throwCard(pendingThrow, dirOf(k, e));
    return;
  }
  if (pendingSpell) {
    pendingSpell = false; ui.setPrompt("");
    const row = /^[a-z]$/.test(k) ? game.spellRows()[k.charCodeAt(0) - 97] : null;
    if (row) castSpell(row.id);
    return;
  }
  if (e.key === "Z") { askSpell(); return; }
  if (e.key === "#") { showCommands(); return; }
  if (e.key === "E") { e.preventDefault(); openEngrave(); return; }
  if (e.ctrlKey && k === "d") { e.preventDefault(); askKick(); return; }
  if (!viKeys && k === "k" && !e.ctrlKey) { askKick(); return; }
  if (k === "m" && !e.ctrlKey) { askStep(); return; }
  if (k === "t") { startThrow(); return; }
  if (k === (viKeys ? "f" : "v")) { fire(); return; }
  if (k === "c") { if (game.act("close")) after(); else after(); return; }
  if (k === (viKeys ? "e" : "f")) { game.act("eatFloor"); after(); return; }
  if (k === "o") { game.act("openBox"); after(); return; }
  if (viKeys ? e.key === "B" : k === "b") { game.act("buy"); after(); return; }
  if (e.key === "P") { askPray(); return; }
  if (prayArmed) { prayArmed = false; ui.setPrompt(""); }
  if (k === "p") { game.act("pay"); after(); return; }
  if (k === "g" || k === ",") { game.act("pickUp"); after(); return; }
  if (pendingWand) {
    if (k === "escape") { cancelWand(); return; }
    if (dirOf(k, e)) aimWand(dirOf(k, e));
    else if (k === ".") aimWand([0, 0]);
    else if (k === ">") aimWand([0, 0, 1]);
    return;
  }
  if (dirOf(k, e)) { e.preventDefault(); game.act("move", ...dirOf(k, e)); after(); return; }
  if (k === " " || k === ".") { e.preventDefault(); game.act("rest"); after(); return; }
  if (k === "enter" || k === ">") { game.act("descend"); after(); return; }
  if (k === "<") { game.act("ascend"); after(); return; }
  if (digit) {
    const idx = (parseInt(digit, 10) + 9) % 10;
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
  startSound();
  Game.forgetSave(); lastSave = 0;
  started = true;
  ui.showOverlay("start", false);
}
document.getElementById("start-btn").addEventListener("click", begin);
document.getElementById("continue-btn").addEventListener("click", continueGame);
showContinue();
const creator = setupCreator(game, (char) => { game.reset(char); bot.reset(); after(); });
document.getElementById("again-btn").addEventListener("click", restart);
document.getElementById("end-yes").addEventListener("click", () => ui.endAnswer(true));
document.getElementById("end-no").addEventListener("click", () => ui.endAnswer(false));
document.getElementById("end-next").addEventListener("click", () => ui.endAnswer(true));
document.getElementById("end-skip").addEventListener("click", () => ui.endSkip());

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
  // a bot that has wandered a level for far too long starts over, so the show goes on
  if (bot.levelTurns > 3000) { restart(); return 0.5; }
  const a = bot.decide(game);
  if (a.kind === "use" || a.kind === "drop" || a.kind === "pick" || a.kind === "throw") {
    botPending = a; ui.hover = a.uid; ui.layout();
    if (a.dir) { view.setDirPicker(true, a.kind === "throw" ? a.dir : null); setTimeout(() => view.setDirPicker(false), 450); }
    return 0.55;
  }
  if (a.kind === "move") game.act("move", a.dx, a.dy);
  else if (a.kind === "cast") game.act("castSpell", a.id, a.dir);
  else if (a.kind === "engrave") game.act("engrave", "Elbereth");
  else if (a.kind === "kick") game.act("kick", a.dir);
  else if (a.kind === "descend") game.act("descend");
  else if (a.kind === "eatFloor") game.act("eatFloor");
  else if (a.kind === "openBox" || a.kind === "pay" || a.kind === "buy" || a.kind === "quaffFountain" || a.kind === "pray" || a.kind === "dropGold") game.act(a.kind);
  else game.act("rest");
  after();
  const busy = game.level.monsters.some((m) => game.sees(m.x, m.y) && !m.tame);
  return busy ? 0.2 : 0.12;
}

// ----------------------------------------------------------------- loop ----
let last = performance.now(), firstFrame = true;
// Hover a monster to see what it is (NetHack's ; look).
const lookTip = document.createElement("div");
lookTip.id = "look";
document.body.append(lookTip);
let mouse = null, lookAt = null;
addEventListener("pointermove", (e) => { mouse = e.pointerType === "mouse" && e.target.closest?.("#stage") && !e.buttons ? [e.clientX, e.clientY] : null; });
addEventListener("pointerleave", () => { mouse = null; });
document.addEventListener("mouseleave", () => { mouse = null; });
function updateLook() {
  const m = mouse && started && !autoplay && !game.over ? view.monsterAtScreen(...mouse) : null;
  if (m !== lookAt) { lookAt = m; lookTip.textContent = m ? game.describeMonster(m) : ""; lookTip.className = m ? (m.tame ? "show tame" : m.peaceful ? "show peaceful" : "show") : ""; }
  if (m) { lookTip.style.left = `${Math.min(mouse[0] + 16, innerWidth - lookTip.offsetWidth - 8)}px`; lookTip.style.top = `${Math.max(8, mouse[1] - 34)}px`; }
}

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
      ui.showEnd(game, !autoplay);
      parent.postMessage({ type: "jam-score", score: game.score(), final: true, scoreVersion: "v2" }, "*");
    }
    if (autoplay && endTimer > 6) restart();
  }
  view.update(game, dt);
  updateLook();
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
