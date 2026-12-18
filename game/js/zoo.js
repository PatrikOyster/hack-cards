// The figure gallery: the game's own hero and monsters, lit as in the game. Not part of the game;
// open zoo.html. ?b=<body type> shows every monster of that build, ?n=<part of a name> filters,
// ?b=items shows one item of every shape (?b=items&n=sword every item with "sword" in its name), ?b=fixtures the
// stairs, altars, fountains and traps. ?cam=game looks from where the game does, ?still stops them walking, ?as=corpse or ?as=statue shows them so.
import * as THREE from "three";
import { makeHero, makeMonster, dressHero, makeItemModel, makeGold, makeStairs, makeUpStairs, makeTrap, makeFountain, makeAltar, makeSink, makeGrave, makeThrone, makeBoulder, makePortal, makeSigil } from "./models.js";
import { MONSTERS, ITEM, ITEMS } from "./data.js";
import { surf } from "./surfaces.js";

const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.getElementById("stage").append(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x040306);
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
scene.add(new THREE.HemisphereLight(0x5a6a90, 0x1a1008, 0.75));
const fill = new THREE.DirectionalLight(0x7f8fb4, 0.55); fill.position.set(0.15, 1, 1.1); scene.add(fill);
const torch = new THREE.PointLight(0xffb478, 30, 30, 1.2); torch.castShadow = true; torch.shadow.mapSize.set(2048, 2048); torch.shadow.bias = -0.01; torch.shadow.normalBias = 0.03; scene.add(torch);

const TYPES = [...new Set(MONSTERS.map((m) => m.b))], b = params.get("b"), n = params.get("n"), game = params.get("cam") === "game";
const bar = document.getElementById("bar");
const link = (label, q, on) => { const el = document.createElement("button"); el.textContent = label; el.classList.toggle("on", on); el.onclick = () => { location.search = q; }; bar.append(el); };
link("Urval", game ? "cam=game" : "", !b && !n); link("hjälten", "b=hero" + (game ? "&cam=game" : ""), b === "hero");
link("föremål", "b=items" + (game ? "&cam=game" : ""), b === "items"); link("inredning", "b=fixtures" + (game ? "&cam=game" : ""), b === "fixtures");
for (const t of TYPES) link(t, `b=${t}${game ? "&cam=game" : ""}`, b === t);
link(game ? "Spelets kamera: på" : "Spelets kamera", (b ? `b=${b}&` : "") + (game ? "" : "cam=game"), game);

const gear = (names) => { const g = {}; for (const [slot, name] of Object.entries(names)) if (ITEM[name]) g[slot] = { def: ITEM[name] }; return g; };
const heroes = () => [
  ["human", "m", 0x2d5a8a, { weapon: "long sword" }], ["human", "f", 0x8a2d2d, { weapon: "dagger", cloak: "cloak of protection" }], ["elf", "f", 0x2d7a4a, { weapon: "elven dagger" }], ["elf", "m", 0x6a4a8a, {}],
  ["dwarf", "m", 0x7a5a2a, { weapon: "axe", head: "dwarvish iron helm", body: "dwarvish mithril-coat" }], ["dwarf", "f", 0x4a6a8a, {}], ["gnome", "m", 0x3a6a6a, {}], ["gnome", "f", 0x8a6a2a, {}],
  ["orc", "m", 0x5a3a2a, { weapon: "scimitar", shield: "small shield" }], ["human", "m", 0xb0b0b8, { weapon: "long sword", shield: "small shield", head: "helmet", body: "plate mail", cloak: "cloak of protection" }],
].map(([race, gender, tunic, g]) => { const h = makeHero({ race, gender, tunic }); dressHero(h, gear(g), {}); return [`${race} ${gender}`, h, 1]; });
const as = params.get("as");
const figure = (m) => as === "corpse" ? makeItemModel({ cat: "food", corpse: m }, {}) : as === "statue" ? makeItemModel({ cat: "tool", shape: "statue", statue: m }, {}) : makeMonster(m);
// what unidentified things look like here: a colour each, as the game deals them out
const PALETTE = [0xc03030, 0x3060c0, 0x30a050, 0xd0a020, 0x8040b0, 0xd06a20, 0x30a0a8, 0xd8d8d8, 0x503020, 0xe070a0];
const looks = Object.fromEntries(ITEMS.map((it, i) => [it.id, { hex: PALETTE[i % PALETTE.length] }]));
const TRAPS = ["arrow trap", "dart trap", "squeaky board", "bear trap", "pit", "land mine", "sleeping gas trap", "teleport trap", "magic trap", "hole", "trap door", "fire trap"];
let cast;
if (b === "items") {
  const seen = new Set();
  cast = ITEMS.filter((it) => n ? n.split(",").some((p) => it.id.includes(p)) : !seen.has(it.cat + it.shape + (it.cat === "potion" ? looks[it.id].hex % 3 : "")) && seen.add(it.cat + it.shape + (it.cat === "potion" ? looks[it.id].hex % 3 : ""))).map((it) => [it.id, makeItemModel(it, looks), 1]);
} else if (b === "fixtures") cast = [["stairs down", makeStairs()], ["stairs up", makeUpStairs()], ["fountain", makeFountain()], ["altar (lawful)", makeAltar("lawful")], ["altar (neutral)", makeAltar("neutral")], ["altar (chaotic)", makeAltar("chaotic")],
  ["throne", makeThrone()], ["sink", makeSink()], ["grave", makeGrave()], ["boulder", makeBoulder(1)], ["boulder", makeBoulder(2)], ["portal", makePortal()], ["sigil", makeSigil()], ["gold", makeGold()], ...TRAPS.map((t) => [t, makeTrap(t)])];
else if (b === "hero") cast = heroes();
else if (b || n) cast = MONSTERS.filter((m) => (!b || b.split(",").includes(m.b)) && (!n || n.split(",").some((p) => m.n.includes(p)))).slice(+(params.get("from") || 0), +(params.get("from") || 0) + +(params.get("count") || 60)).map((m) => [m.n, figure(m), m.s]);
else cast = [...heroes().slice(0, 2), ...TYPES.flatMap((t) => { const all = MONSTERS.filter((m) => m.b === t); return [all[0], all[Math.floor(all.length / 2)]].filter((m, i, a) => a.indexOf(m) === i); }).map((m) => [m.n, figure(m), m.s])];

if (!b || ["hero", "items", "fixtures"].includes(b)) { const f = +(params.get("from") || 0); cast = cast.slice(f, f + +(params.get("count") || 80)); }
const cols = Math.max(1, Math.ceil(Math.sqrt(cast.length * 1.9))), rows = Math.ceil(cast.length / cols), GAP = +(params.get("gap") || (b === "items" ? 0.8 : b === "fixtures" ? 1.2 : 1.45));
const floor = new THREE.Mesh(new THREE.PlaneGeometry(cols * GAP + 4, rows * GAP + 4), surf(0xffffff, { map: "flags", bump: "flags", depth: 0.03, rough: 0.86 }));
floor.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * (i % 2 ? rows * GAP + 4 : cols * GAP + 4) / 2; });
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const actors = [];
cast.forEach(([name, obj], i) => {
  const x = (i % cols - (cols - 1) / 2) * GAP, z = (Math.floor(i / cols) - (rows - 1) / 2) * GAP;
  obj.position.set(x, 0, z); obj.rotation.y = 0.5;
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.noCast && !o.material.transparent && !(o.material.emissiveIntensity > 0.3 && o.material.emissive.getHex()); o.receiveShadow = !o.material.transparent; } });
  scene.add(obj);
  const tag = document.createElement("div"); tag.className = "tag"; tag.textContent = name; document.body.append(tag);
  actors.push({ obj, tag, x, z, phase: i * 1.7, turn: 0.5 });
});

function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();
const clock = new THREE.Clock(), v3 = new THREE.Vector3(), still = params.has("still");
let time = +(params.get("t") || 0);
function frame() {
  const dt = Math.min(0.05, clock.getDelta()); if (!still) time += dt;
  const t = time, moving = still ? 0 : 0.5 + 0.5 * Math.sin(t * 0.5);
  for (const a of actors) {
    const ud = a.obj.userData; if (!still) a.phase += dt * (4 + moving * 10);
    a.obj.rotation.y = (ud.body ? 0.5 : 0.9) + Math.sin(t * 0.4) * 1.2;
    v3.set(a.x, -0.05, a.z + GAP * 0.38).project(camera); a.tag.style.left = `${(v3.x * 0.5 + 0.5) * innerWidth}px`; a.tag.style.top = `${(-v3.y * 0.5 + 0.5) * innerHeight}px`;
    if (!ud.body) continue;
    const swing = Math.sin(a.phase) * 0.6 * moving;
    ud.legs.forEach((l, i) => { l.rotation.x = i % 2 ? swing : -swing; });
    ud.arms.forEach((arm, i) => { if (!arm.userData.fixed) { arm.userData.base ??= arm.rotation.x; arm.rotation.x = arm.userData.base + (i % 2 ? -swing : swing) * 0.6; } });
    if (ud.spin) ud.spin.rotation.y += dt * 5;
    if (ud.sway) ud.sway.rotation.y = Math.sin(a.phase * 0.5) * 0.14 * moving;
    ud.wings.forEach((w, i) => { w.userData.base ??= w.rotation.z; w.rotation.z = w.userData.base + Math.sin(t * 18 + a.phase) * 0.5 * (i % 2 ? 1 : -1); });
    ud.body.position.y = Math.abs(Math.sin(a.phase)) * 0.04 * moving;
    a.obj.position.y = (ud.base || 0) + (ud.fly ? Math.sin(t * 3 + a.x) * 0.08 : 0);
    if (ud.flame) ud.flame.scale.set(1, 0.9 + Math.sin(t * 13 + a.x) * 0.15, 1);
  }
  const w = cols * GAP, h = rows * GAP;
  if (game) { camera.fov = 45; camera.position.set(0, 10.5, 7.2 - 0.6); camera.lookAt(0, 0, -0.6); }
  else { camera.fov = 30; const d = Math.max(w / (2 * Math.tan(15 * Math.PI / 180) * camera.aspect), h * 1.25) * 0.92 + 0.6; camera.position.set(0, 0.45 + d * 0.5, d * 0.87); camera.lookAt(0, 0.45, 0); }
  camera.updateProjectionMatrix();
  const ty = game ? 2.2 : 2.6 + w * 0.3;
  torch.position.set(0, ty, game ? 0.3 : 1.5 + h * 0.3); torch.intensity = (game ? 26 : 9 * Math.pow(ty, 1.2)) * (0.92 + Math.sin(t * 13) * 0.04); torch.distance = game ? 14 : 60;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
