// Art lab: a page for comparing today's look with two proposals. Not part of the game;
// open lab.html. ?v=hero|now|a|b picks the view, ?cam=game the game's own camera.
import * as THREE from "three";
import { makeHero, makeMonster, makeItemModel } from "./models.js";
import { MONSTERS, ITEM } from "./data.js";
import { voxelize, soften, heroVoxel, heroSoft, vnoise } from "./lab-kit.js";
import { envNow, envVoxel, envSoft, MAP } from "./lab-env.js";

const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.getElementById("stage").append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x040306);
scene.fog = new THREE.Fog(0x040306, 16, 30);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
const hemi = new THREE.HemisphereLight(0x5a6a90, 0x1a1008, 0.9); scene.add(hemi);
const torch = new THREE.PointLight(0xffa058, 22, 14, 1.5); scene.add(torch);        // the hero's own torch, as in the game
const key = new THREE.DirectionalLight(0xfff0e0, 1.3); key.position.set(1.5, 3, 4); scene.add(key);

// ---- the cast, in each look ----
const STYLES = {
  now: { title: "Idag", hero: () => makeHero(), restyle: (o) => o },
  a: { title: "A · Finvoxel", hero: () => heroVoxel(), restyle: (o) => voxelize(o) },
  b: { title: "B · Mjuk lågpoly", hero: () => heroSoft(), restyle: (o) => soften(o) },
};
const def = (n) => MONSTERS.find((m) => m.n === n);
function hero(style) {
  const h = STYLES[style].hero(), ud = h.userData;
  const sword = STYLES[style].restyle(makeItemModel(ITEM["long sword"], {}));
  // today the blade hangs point down from the hand; in the proposals it is held at the ready
  if (style === "now") sword.rotation.set(Math.PI / 2 + 0.3, 0, Math.PI / 2); else sword.rotation.set(-0.95, 0, 0);
  sword.position.set(0, style === "now" ? -0.42 : -0.38, 0.05); sword.scale.setScalar(0.85);
  ud.arms[1].add(sword);
  return h;
}
const monster = (style, name) => { const m = makeMonster(def(name)); const out = STYLES[style].restyle(m); if (out !== m) out.userData = { body: out, legs: [], arms: [], wings: [], still: true }; return out; };
const actors = [];   // { obj, phase, moving }
function act(obj, moving = 1) { actors.push({ obj, phase: Math.random() * 6, moving }); return obj; }
function animate(a, dt, t) {
  const ud = a.obj.userData;
  if (!ud || !ud.body) return;
  a.phase += dt * (4 + a.moving * 6);
  if (ud.still) { ud.body.position.y = Math.abs(Math.sin(a.phase)) * 0.03 * a.moving; return; }
  const swing = Math.sin(a.phase) * 0.6 * a.moving;
  ud.legs.forEach((l, i) => { l.rotation.x = i % 2 ? swing : -swing; });
  ud.arms.forEach((arm, i) => { if (arm.userData.fixed || i === 0) return; arm.userData.base ??= arm.rotation.x; arm.rotation.x = arm.userData.base + (i % 2 ? -swing : swing) * 0.6; });
  (ud.wings || []).forEach((w, i) => { w.userData.base ??= w.rotation.z; w.rotation.z = w.userData.base + Math.sin(t * 18 + a.phase) * 0.5 * (i % 2 ? 1 : -1); });
  ud.body.position.y = Math.abs(Math.sin(a.phase)) * 0.04 * a.moving + Math.sin(t * 2 + a.phase) * 0.01;
}

// ---- view 1: the figures side by side on turntables ----
const stage = new THREE.Group(); scene.add(stage);
const tables = [], tags = [];
Object.keys(STYLES).forEach((style, i) => {
  const t = new THREE.Group(); t.position.set((i - 1) * 1.95, 0, 0); stage.add(t);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.12, 28), new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: 0.95, flatShading: true })); disc.position.y = -0.06; t.add(disc);
  const h = act(hero(style)); h.position.set(0, 0, 0.28); t.add(h);
  const j = act(monster(style, "jackal"), 0.6); j.position.set(-0.56, 0, 0.12); j.rotation.y = 0.5; t.add(j);
  const gn = act(monster(style, "gnome lord"), 0.4); gn.position.set(0.56, 0, -0.05); gn.rotation.y = -0.4; t.add(gn);
  const eye = act(monster(style, "floating eye"), 0.3); eye.position.set(-0.42, 0.72, -0.5); t.add(eye);
  tables.push(t);
  const tag = document.createElement("div"); tag.className = "tag"; tag.innerHTML = `<b>${STYLES[style].title}</b>`; document.body.append(tag); tags.push(tag);
});

// ---- views 2 to 4: the same piece of dungeon in each look ----
const W = MAP[0].length, H = MAP.length;
const envs = {};
for (const [style, build] of [["now", envNow], ["a", envVoxel], ["b", envSoft]]) {
  const g = build(); g.visible = false; scene.add(g); envs[style] = g;
  const h = act(hero(style), 0.5); h.position.set(6.6, 0, 3.2); h.rotation.y = Math.PI / 2 - 0.3; g.add(h); g.userData.hero = h;
  const j = act(monster(style, "jackal"), 0.5); j.position.set(13, 0, 3.3); j.rotation.y = -1.9; g.add(j);
  const gn = act(monster(style, "gnome lord"), 0.4); gn.position.set(11, 0, 6.2); gn.rotation.y = -0.2; g.add(gn);
}

const NOTES = {
  hero: "<b>Figurer.</b> Klicka på en platta för närbild. Samma äventyrare, schakal, gnomherre och flytande öga i tre utföranden. Hjältarna i A och B är byggda för hand. Monstren och svärdet i A och B är dagens modeller som körts genom en omvandlare, alltså inte omritade.",
  now: "<b>Idag.</b> Ett upplyst rum, en gång genom berget och en grotta, ritade som spelet gör nu.",
  a: "<b>Miljö A: finvoxel.</b> Små tegelstenar i förband, golv av småplattor, berg i trappsteg med skikt. Facklorna lyser själva upp rummet; svamp och kristaller glöder i grottan.",
  b: "<b>Miljö B: mjuk lågpoly.</b> Rundade stenar med täcksten och hörnstolpar, nött stengolv, berg i liggande lager, stalagmiter, mossa. Samma ljuskällor som i A.",
};
let view = "hero", gameCam = params.get("cam") === "game", paused = params.has("still"), time = +(params.get("t") || 0);
let focus = params.has("focus") ? +params.get("focus") : null;   // one turntable up close (click it)
renderer.domElement.addEventListener("click", (e) => { if (view !== "hero" || gameCam) return; const i = Math.floor(e.clientX / (innerWidth / 3)); focus = focus === null ? i : null; });
function show(v) {
  view = v;
  stage.visible = v === "hero";
  for (const [k, g] of Object.entries(envs)) g.visible = k === v;
  tags.forEach((t) => { t.style.display = v === "hero" ? "" : "none"; });
  document.querySelectorAll("#bar button[data-v]").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  document.getElementById("cam").style.display = v === "hero" ? "" : "none";
  document.getElementById("cam").classList.toggle("on", gameCam);
  document.getElementById("note").innerHTML = NOTES[v];
  key.intensity = v === "hero" && !gameCam ? 1.3 : 0;
  hemi.intensity = v === "a" || v === "b" ? 0.7 : 0.9;      // the proposals lean more on their own lights
}
document.querySelectorAll("#bar button[data-v]").forEach((b) => b.addEventListener("click", () => show(b.dataset.v)));
document.getElementById("cam").addEventListener("click", () => { gameCam = !gameCam; show(view); });
document.getElementById("spin").addEventListener("click", (e) => { paused = !paused; e.target.classList.toggle("on", paused); });
addEventListener("keydown", (e) => { const v = { 1: "hero", 2: "now", 3: "a", 4: "b" }[e.key]; if (v) show(v); });
show(["hero", "now", "a", "b"].includes(params.get("v")) ? params.get("v") : "hero");

function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();

const clock = new THREE.Clock(), v3 = new THREE.Vector3();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  if (!paused) time += dt;
  const t = time, flick = 0.9 + 0.2 * vnoise(t * 8, 1);
  if (!paused) for (const a of actors) animate(a, dt, t);
  if (view === "hero") {
    tables.forEach((tb, i) => { tb.rotation.y = 0.3 + Math.sin(t * 0.45) * 1.0; });
    if (gameCam) { camera.fov = 45; camera.position.set(0, 10.5, 7.2 - 0.6); camera.lookAt(0, 0, -0.6); }
    else if (focus !== null) { const x = tables[focus].position.x; camera.fov = 26; camera.position.set(x, 1.15, 3.5); camera.lookAt(x, 0.56, 0); }
    else { const d = Math.max(6.4, 3.0 / (Math.tan(13 * Math.PI / 180) * camera.aspect)); camera.fov = 26; camera.position.set(0, 0.5 + d * 0.16, d); camera.lookAt(0, 0.5, 0); }
    camera.updateProjectionMatrix();
    torch.position.set(focus === null ? 0 : tables[focus].position.x, 2.4, 1.4); torch.intensity = 26 * flick;
    tables.forEach((tb, i) => { v3.set(tb.position.x, -0.2, 0.9).project(camera); tags[i].style.left = `${(v3.x * 0.5 + 0.5) * innerWidth}px`; tags[i].style.top = `${(-v3.y * 0.5 + 0.5) * innerHeight + 6}px`; });
  } else {
    const g = envs[view], h = g.userData.hero, zoom = Math.max(0.72, Math.min(1.05, 1150 / innerWidth * 0.8));
    camera.fov = 45; camera.updateProjectionMatrix();
    const look = v3.set((W - 1) / 2, 0, (H - 1) / 2 - 0.3);
    camera.position.set(look.x, 10.5 * zoom, look.z + 7.2 * zoom); camera.lookAt(look);
    torch.position.set(h.position.x, 2.2, h.position.z + 0.3); torch.intensity = 22 * flick;
    g.userData.tick?.(t);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
