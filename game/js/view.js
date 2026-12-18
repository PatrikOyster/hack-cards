// three.js view: the cave, the hero, monsters, items and effects.
import * as THREE from "three";
import { WALL, STAIRS, UPSTAIRS, DIR8, DOOR, WATER, LAVA, TREE, BARS, ICE, BRIDGE } from "./dungeon.js";
import { ROLES } from "./data.js";
import { makeMonster, makeHero, dressHero, makeItemModel, makeGold, makeStairs, makeUpStairs, makeTrap, makeFountain, makeAltar, makeSink, makeGrave, makeThrone, makeBoulder, makePortal, makeSigil, mat } from "./models.js";
import { TRAPS } from "./data.js";
import { Sight, buildTerrain, terrainKey, stoneGeometry, spikeGeometry } from "./terrain.js";
import { textures, surf } from "./surfaces.js";

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3(), tmpC = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const DIM = new THREE.Color(0.28, 0.3, 0.42);

function hash(x, y, k = 0) { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// Whatever is added to the scene throws a shadow in torchlight, unless it glows or is see-through.
const casts = (m) => !m.transparent && !(m.emissive && m.emissiveIntensity > 0.3 && m.emissive.getHex() !== 0);
function shadowed(obj) {
  obj.traverse((o) => { if (o.isMesh && !Array.isArray(o.material)) { o.castShadow = casts(o.material) && !o.userData.noCast; o.receiveShadow = !o.material.transparent; } });
  return obj;
}

export class View {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.append(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040306);
    this.scene.fog = new THREE.Fog(0x040306, 16, 30);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    this.zoom = 1;
    this.scene.add(new THREE.HemisphereLight(0x5a6a90, 0x1a1008, 0.75));
    // a faint cool light from where we look, so the faces turned our way are never pitch black
    const fill = new THREE.DirectionalLight(0x7f8fb4, 0.55); fill.position.set(0.15, 1, 1.1); this.scene.add(fill);
    // the hero's torch: the one light that throws shadows
    this.torch = new THREE.PointLight(0xffb478, 30, 14, 1.5);
    this.torch.castShadow = true; this.torch.shadow.mapSize.set(1024, 1024); this.torch.shadow.intensity = 0.85;
    this.torch.shadow.bias = -0.01; this.torch.shadow.normalBias = 0.03; this.torch.shadow.camera.near = 0.05; this.torch.shadow.camera.far = 14;
    this.scene.add(this.torch);
    // the nearest few wall torches are lights of their own (always the same number of lights, lit or not)
    this.wallLights = [0, 1, 2].map(() => { const light = new THREE.PointLight(0xffa050, 0, 7.5, 1.6); this.scene.add(light); return { light, at: null }; });
    this.wallTorches = []; this.torchRooms = new Set();
    // the ground and the walls, and what of them has been seen
    this.sight = new Sight();
    this.groundGroup = new THREE.Group(); this.scene.add(this.groundGroup);
    this.ground = null;
    // lights up the lit room the hero stands in
    this.roomLight = new THREE.PointLight(0xffd0a0, 0, 20, 1.2);
    this.scene.add(this.roomLight);
    this.roomLightPos = new THREE.Vector3();
    this.levelGroup = new THREE.Group(); this.scene.add(this.levelGroup);
    this.entityGroup = new THREE.Group(); this.scene.add(this.entityGroup);
    this.fxGroup = new THREE.Group(); this.scene.add(this.fxGroup);
    this.hero = makeHero(); this.entityGroup.add(this.hero);
    this.heroPos = new THREE.Vector3();
    this.mons = new Map();     // uid -> view record
    this.floorItems = new Map(); // key -> object
    this.effects = [];
    this.stoneGeos = [1, 2, 3].map(stoneGeometry); this.spikeGeo = spikeGeometry();
    this.floatLayer = document.getElementById("floaters");
    this.dirPicker = this.makeDirPicker();
    this.time = 0;
    this.shake = 0;
    addEventListener("resize", () => this.resize());
    this.resize();
  }

  resize() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------- level ----
  buildLevel(game) {
    const L = game.level;
    this.L = L;
    for (const c of [...this.levelGroup.children]) { c.removeFromParent(); if (c.isInstancedMesh) c.dispose(); }
    // the ground is drawn again only when the level's shape has changed
    const key = terrainKey(L);
    if (!this.ground || this.ground.of !== L || this.ground.key !== key) {
      for (const m of [...this.groundGroup.children]) { m.removeFromParent(); m.geometry.dispose(); }
      this.sight.watch(L);
      this.ground = { of: L, key, ...buildTerrain(L, this.sight) };
      for (const m of this.ground.meshes) this.groundGroup.add(m);
    }
    // anything that is not rock: floor, but also water, trees and the like
    const open = (x, y) => L.in(x, y) && L.tiles[L.idx(x, y)] !== WALL;
    const floors = [];
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (L.tile(x, y) !== WALL) floors.push([x, y]);
    // Walls with open floor just north of them are seen from behind: keep them
    // low so they never hide the hero.
    const cut = (x, y) => open(x, y - 1) || open(x - 1, y - 1) || open(x + 1, y - 1);
    const parts = [];   // instanced meshes, each with per-instance tiles

    // what stands on or lies in the ground (the ground itself is terrain.js's)
    const liquid = [], lava = [], ice = [], planks = [], trees = [], bars = [];
    for (const [x, y] of floors) {
      const t = L.tile(x, y);
      if (t === WATER) { liquid.push([x, y]); continue; }
      if (t === LAVA) { lava.push([x, y]); continue; }
      if (t === ICE) { ice.push([x, y]); continue; }
      if (t === BRIDGE) { planks.push([x, y]); continue; }
      if (t === TREE) trees.push([x, y]);
      if (t === BARS) bars.push([x, y]);
    }
    // water lies a little below the floor; lava glows; ice and the planks of a drawbridge lie level with it
    parts.push(this.instancedPart(new THREE.BoxGeometry(1, 0.1, 1), mat(0xffffff, { rough: 0.16, glow: 0x08224c, glowI: 0.28 }), liquid.map(([x, y]) => {
      const h = hash(x, y, 41);
      return { tile: [x, y], m: new THREE.Matrix4().makeTranslation(x, -0.3 - h * 0.012, y), c: new THREE.Color().setHSL(0.57 + h * 0.03, 0.55, 0.2 + h * 0.05) };
    })));
    parts.push(this.instancedPart(new THREE.BoxGeometry(1, 0.1, 1), mat(0xffffff, { glow: 0xc02a00, glowI: 0.35, rough: 0.7 }), lava.map(([x, y]) => {
      const h = hash(x, y, 42);
      return { tile: [x, y], m: new THREE.Matrix4().makeTranslation(x, -0.26 - h * 0.03, y), c: new THREE.Color().setHSL(0.03 + h * 0.05, 0.9, 0.24 + h * 0.12) };
    })));
    parts.push(this.instancedPart(new THREE.BoxGeometry(1, 0.12, 1), mat(0xffffff, { rough: 0.1, metal: 0.1 }), ice.map(([x, y]) => {
      const h = hash(x, y, 43);
      return { tile: [x, y], m: new THREE.Matrix4().makeTranslation(x, -0.08, y), c: new THREE.Color().setHSL(0.54, 0.3, 0.62 + h * 0.1) };
    })));
    const boards = [];
    for (const [x, y] of planks) for (let b = 0; b < 3; b++) {
      const h = hash(x, y, 44 + b);
      boards.push({ tile: [x, y], m: new THREE.Matrix4().compose(tmpP.set(x, -0.05, y - 0.33 + b * 0.33), tmpQ.identity(), tmpS.set(1, 0.1, 0.3)), c: new THREE.Color().setHSL(0.07, 0.45, 0.17 + h * 0.06) });
    }
    parts.push(this.instancedPart(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { rough: 0.85 }), boards));
    // trees: a trunk and a crown, kept low so they never hide the hero
    parts.push(this.instancedPart(new THREE.CylinderGeometry(0.1, 0.15, 0.7, 6), mat(0xffffff, { rough: 0.9 }), trees.map(([x, y]) => ({
      tile: [x, y], m: new THREE.Matrix4().makeTranslation(x + (hash(x, y, 45) - 0.5) * 0.2, 0.35, y + (hash(x, y, 46) - 0.5) * 0.2), c: new THREE.Color(0x4a3320) }))));
    parts.push(this.instancedPart(new THREE.IcosahedronGeometry(0.5, 0), mat(0xffffff, { rough: 0.9 }), trees.map(([x, y]) => {
      const h = hash(x, y, 47), s = 0.85 + h * 0.4;
      tmpQ.setFromEuler(new THREE.Euler(h * 3, h * 7, h * 5));
      return { tile: [x, y], m: new THREE.Matrix4().compose(tmpP.set(x + (hash(x, y, 45) - 0.5) * 0.2, 0.95, y + (hash(x, y, 46) - 0.5) * 0.2), tmpQ, tmpS.set(s, s * 1.1, s)), c: new THREE.Color().setHSL(0.3 + h * 0.06, 0.45, 0.16 + h * 0.08) };
    })));
    const rods = [];
    for (const [x, y] of bars) for (let b = -1; b <= 1; b++) rods.push({ tile: [x, y], m: new THREE.Matrix4().makeTranslation(x + b * 0.3, 0.55, y), c: new THREE.Color(0x3a3d44) });
    parts.push(this.instancedPart(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 5), mat(0xffffff, { metal: 0.7, rough: 0.4 }), rods));
    // loose stones and stalagmites lie where the ground put them
    const rockMat = surf(0xffffff, { map: "rock", bump: "rock", depth: 0.02, rough: 0.95 });
    for (let s = 0; s < 3; s++) parts.push(this.instancedPart(this.stoneGeos[s], rockMat, this.ground.stones.filter((e) => e.kind === s)));
    parts.push(this.instancedPart(this.spikeGeo, rockMat, this.ground.spikes));

    // doorways: wooden frames; the doors themselves are separate objects that swing on their hinges
    const posts = [], lintels = [];
    this.doorObjs = [];
    const plank = mat(0x6a4424, { rough: 0.85 }), iron = mat(0x2a2a2a, { metal: 0.6 }), brass = mat(0xd0a040, { metal: 0.8 });
    for (const [x, y] of floors) {
      if (L.tile(x, y) !== DOOR) continue;
      // passage runs north-south when the room lies north or south of the door
      const roomAt = (tx, ty) => L.in(tx, ty) && L.roomOf[L.idx(tx, ty)] >= 0;
      const alongX = roomAt(x, y - 1) || roomAt(x, y + 1) || (!roomAt(x - 1, y) && !roomAt(x + 1, y) && !open(x - 1, y) && !open(x + 1, y));
      const lowDoor = open(x, y - 1) && alongX; // a doorway in a south wall
      const ph = lowDoor ? 0.34 : 1.2;
      for (const s of [-1, 1]) {
        posts.push({ tile: [x, y], m: new THREE.Matrix4().compose(tmpP.set(alongX ? x + s * 0.44 : x, ph / 2, alongX ? y : y + s * 0.44), tmpQ.identity(), tmpS.set(0.12, ph, 0.16)), c: new THREE.Color(0x5a3a1e) });
      }
      if (!lowDoor) lintels.push({ tile: [x, y], m: new THREE.Matrix4().compose(tmpP.set(x, 1.24, y), tmpQ.identity(), tmpS.set(alongX ? 1.02 : 0.18, 0.14, alongX ? 0.18 : 1.02)), c: new THREE.Color(0x4a2e16) });
      // the door: hinged on one post, spanning the middle of the doorway when shut
      const h = lowDoor ? 0.36 : 1.1, w = 0.8;
      const pivot = new THREE.Group();
      pivot.position.set(alongX ? x - 0.4 : x, 0, alongX ? y : y - 0.4);
      const leaf = new THREE.Group(); pivot.add(leaf);
      const along = (lx, ly, lz, sx, sy, sz, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(alongX ? sx : sz, sy, alongX ? sz : sx), m); b.position.set(alongX ? lx : lz, ly, alongX ? lz : lx); b.castShadow = true; leaf.add(b); return b; };
      for (let i = 0; i < 4; i++) along(0.1 + i * 0.2, h / 2 + 0.02, 0, 0.19, h, 0.07, plank);
      for (const yy of [h * 0.22, h * 0.78]) along(w / 2, yy, 0.045, w * 0.96, 0.06, 0.02, iron);
      along(w * 0.84, h * 0.5, 0.06, 0.05, 0.05, 0.04, brass);
      const lock = along(w * 0.84, h * 0.38, 0.06, 0.07, 0.09, 0.03, brass);
      this.levelGroup.add(pivot);
      // doors swing into the room they belong to: rotation +90° turns the leaf to -z (north) or +x (east)
      const inRoom = (tx, ty) => L.in(tx, ty) && L.roomOf[L.idx(tx, ty)] >= 0;
      const sign = alongX ? (inRoom(x, y - 1) ? 1 : -1) : (inRoom(x + 1, y) ? 1 : -1);
      this.doorObjs.push({ x, y, k: L.idx(x, y), pivot, leaf, lock, sign, angle: null });
    }
    parts.push(this.instancedPart(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { rough: 0.8 }), [...posts, ...lintels]));

    // torches on the north walls of lit rooms: a stick in an iron holder, a flame, soot on the stone above
    const sticks = [], heads = [], holders = [], smears = [], lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.24, 0, 0)), flat = new THREE.Quaternion();
    this.wallTorches = []; this.torchRooms = new Set();
    this.flameMats ??= [[0.22, 0.36, 0.9], [0.11, 0.2, 1]].map(([w, h, opacity]) => ({ w, h, m: new THREE.SpriteMaterial({ map: textures().flame, blending: THREE.AdditiveBlending, depthWrite: false, opacity, toneMapped: false, fog: false }) }));
    for (const r of L.rooms) {
      if (!r.lit || r.cave) continue;
      for (let x = r.x + 1; x < r.x + r.w - 1; x += 3) {
        const y = r.y - 1;
        if (L.tile(x, y) !== WALL || cut(x, y)) continue;   // a wall cut low for the view carries no torch
        this.torchRooms.add(r);
        sticks.push({ tile: [x, y], m: new THREE.Matrix4().compose(tmpP.set(x, 0.9, y + 0.62), lean, tmpS.set(1, 1, 1)), c: new THREE.Color(0x4a3018) });
        heads.push({ tile: [x, y], m: new THREE.Matrix4().compose(tmpP.set(x, 1.085, y + 0.665), lean, tmpS.set(1, 1, 1)), c: new THREE.Color(0x17110c) });
        holders.push({ tile: [x, y], m: new THREE.Matrix4().compose(tmpP.set(x, 0.88, y + 0.56), flat, tmpS.set(0.05, 0.03, 0.14)), c: new THREE.Color(0x1c1b1a) });
        smears.push({ tile: [x, y], m: new THREE.Matrix4().compose(tmpP.set(x, 1.02, y + 0.504), flat, tmpS.set(0.5, 0.56, 1)), c: new THREE.Color(0xffffff) });
        const flames = this.flameMats.map(({ w, h, m }, i) => { const s = new THREE.Sprite(m); s.scale.set(w, h, 1); s.position.set(x, 1.24 - i * 0.03, y + 0.7); s.userData.s = [w, h]; s.visible = false; this.levelGroup.add(s); return s; });
        this.wallTorches.push({ x, z: y + 0.9, k: L.idx(x, y), flames, phase: hash(x, y, 77) * 40 });
      }
    }
    parts.push(this.instancedPart(new THREE.CylinderGeometry(0.014, 0.012, 0.36, 6), mat(0xffffff, { rough: 0.9 }), sticks));
    parts.push(this.instancedPart(new THREE.CylinderGeometry(0.03, 0.02, 0.1, 7), mat(0xffffff, { rough: 1 }), heads));
    parts.push(this.instancedPart(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { metal: 0.6, rough: 0.5 }), holders));
    parts.push(this.instancedPart(new THREE.PlaneGeometry(1, 1), this.sootMat ??= new THREE.MeshBasicMaterial({ map: textures().soot, transparent: true, depthWrite: false }), smears));
    for (const wl of this.wallLights) { wl.at = null; wl.light.intensity = 0; }

    this.instanced = parts;
    for (const m of this.instanced) {
      m.userData.shown = new Uint8Array(m.count);
      m.userData.state = new Int8Array(m.count).fill(-1);
      // instances appear over time, so a cached bounding sphere would be wrong
      m.frustumCulled = false;
      m.castShadow = casts(m.material); m.receiveShadow = !m.material.transparent;
    }

    // stairs
    this.stairs = null;
    if (L.tile(...L.stairs) === STAIRS) {
      this.stairs = shadowed(makeStairs()); this.stairs.position.set(L.stairs[0], 0, L.stairs[1]);
      this.stairs.visible = false;
      this.levelGroup.add(this.stairs);
    }
    this.branchStairs = null;
    if (L.branch) {
      this.branchStairs = shadowed(L.branch.up ? makeUpStairs() : makeStairs()); this.branchStairs.position.set(L.branch.x, 0, L.branch.y);
      this.branchStairs.visible = false;
      this.levelGroup.add(this.branchStairs);
    }
    this.upstairs = null;
    if (L.upstairs && L.tile(...L.upstairs) === UPSTAIRS) {
      this.upstairs = shadowed(makeUpStairs()); this.upstairs.position.set(L.upstairs[0], 0, L.upstairs[1]);
      this.upstairs.visible = false;
      this.levelGroup.add(this.upstairs);
    }
    // fountains
    this.fountains = new Map();
    for (const f of L.fountains || []) {
      const o = shadowed(makeFountain()); o.position.set(f.x, 0, f.y); o.visible = false;
      this.levelGroup.add(o); this.fountains.set(f, o);
    }
    // sinks and graves
    this.fixtures = new Map();
    for (const [list, make] of [[L.sinks, makeSink], [L.graves, makeGrave], [L.thrones, makeThrone]]) for (const f of list || []) {
      const o = shadowed(make()); o.position.set(f.x, 0, f.y); o.visible = false;
      this.levelGroup.add(o); this.fixtures.set(f, o);
    }
    // altars (rebuilt when one changes god)
    this.altars = new Map();
    // forget entities of the old level
    for (const [, r] of this.mons) r.obj.removeFromParent();
    this.mons.clear();
    for (const [, o] of this.floorItems) o.removeFromParent();
    this.floorItems.clear();
    this.heroPos.set(game.p.x, 0, game.p.y);
    this.snapCamera = true;
    this.refresh(game);
  }

  // An instanced mesh whose instances belong to tiles, shown once the tile is seen.
  instancedPart(geometry, material, entries) {
    const m = new THREE.InstancedMesh(geometry, material, Math.max(1, entries.length));
    m.count = entries.length;
    m.userData.tiles = entries.map((e) => e.tile);
    m.userData.mats = entries.map((e) => e.m.clone());
    m.userData.base = entries.map((e) => e.c.clone());
    entries.forEach((e, i) => { m.setMatrixAt(i, ZERO); m.setColorAt(i, e.c); });
    this.levelGroup.add(m);
    return m;
  }

  // Rebuild the hero model when the character (race, gender, role) changes.
  syncHero(game) {
    // in another shape, the hero is drawn as that monster
    const c = game.char, form = game.p.poly?.def || null, key = c.race + c.gender + c.role + (form ? "|" + form.n : "");
    if (this.heroKey === key) return;
    this.heroKey = key;
    this.heroForm = form;
    const old = this.hero;
    this.hero = shadowed(form ? makeMonster(form) : makeHero(heroLook(c)));
    this.hero.position.copy(old.position);
    old.removeFromParent(); this.entityGroup.add(this.hero);
    if (this._heroRec) this._heroRec.obj = this.hero;
    if (!form) shadowed(dressHero(this.hero, game.gear, game.looks) || this.hero);
  }

  // Show what the hero has seen; dim what is remembered.
  refresh(game) {
    const L = game.level;
    for (const m of this.instanced) {
      const { tiles, mats, base, shown, state } = m.userData;
      let dirtyM = false, dirtyC = false;
      for (let i = 0; i < tiles.length; i++) {
        const k = L.idx(tiles[i][0], tiles[i][1]);
        const s = L.lit[k] ? 2 : L.seen[k] ? 1 : 0;
        if (s === state[i]) continue;
        state[i] = s;
        if (s && !shown[i]) { m.setMatrixAt(i, mats[i]); shown[i] = 1; dirtyM = true; }
        if (s) { tmpC.copy(base[i]); if (s === 1) tmpC.multiply(DIM); m.setColorAt(i, tmpC); dirtyC = true; }
      }
      if (dirtyM) m.instanceMatrix.needsUpdate = true;
      if (dirtyC && m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    for (const w of this.wallTorches) for (const f of w.flames) f.visible = !!L.seen[w.k];
    if (this.stairs) this.stairs.visible = !!L.seen[L.idx(...L.stairs)];
    if (this.upstairs) this.upstairs.visible = !!L.seen[L.idx(...L.upstairs)];
    if (this.branchStairs) this.branchStairs.visible = !!L.seen[L.idx(L.branch.x, L.branch.y)];
    for (const a of L.altars || []) {
      let o = this.altars?.get(a);
      if (o && o.userData.align !== a.align) { o.removeFromParent(); this.altars.delete(a); o = null; }
      if (!o && this.altars) { o = shadowed(makeAltar(a.align)); o.userData.align = a.align; o.position.set(a.x, 0, a.y); this.levelGroup.add(o); this.altars.set(a, o); }
      if (o) o.visible = !!L.seen[L.idx(a.x, a.y)];
    }
    for (const [f, o] of this.fixtures || []) {
      if (!L.sinks?.includes(f) && !L.graves?.includes(f) && !L.thrones?.includes(f)) { o.removeFromParent(); this.fixtures.delete(f); continue; }
      o.visible = !!L.seen[L.idx(f.x, f.y)];
    }
    for (const [f, o] of this.fountains || []) {
      if (!L.fountains?.includes(f)) { o.removeFromParent(); this.fountains.delete(f); continue; }
      o.visible = !!L.seen[L.idx(f.x, f.y)];
      if (o.visible) { o.userData.jet.position.y = 0.66 + Math.abs(Math.sin(this.time * 3 + f.x)) * 0.06; o.userData.jet.scale.setScalar(0.9 + Math.sin(this.time * 5 + f.y) * 0.15); }
    }
    this.syncFloorItems(game);
  }

  syncFloorItems(game) {
    const L = game.level, keep = new Set();
    for (const fi of L.items) {
      const key = "i" + fi.item.uid; keep.add(key);
      let o = this.floorItems.get(key);
      if (!o) {
        o = shadowed(makeItemModel(fi.item.def, game.looks));
        o.position.set(fi.x + (hash(fi.x, fi.y, 3) - 0.5) * 0.3, 0.02, fi.y + (hash(fi.x, fi.y, 4) - 0.5) * 0.3);
        o.rotation.y = hash(fi.item.uid, 1) * 6.28;
        o.scale.setScalar(0.85);
        if (fi.item.def.cat === "goal") { o.userData.spin = true; o.scale.setScalar(1.6); }
        this.entityGroup.add(o); this.floorItems.set(key, o);
      }
      // as in NetHack, only what you have seen lying there (not what lands out of sight)
      o.visible = !!fi.seen && !!L.seen[L.idx(fi.x, fi.y)] && !(this.inFlight?.has(fi.item.uid));
    }
    // words on the floor, once you have seen their square
    for (const e of L.engravings || []) {
      if (!L.seen[L.idx(e.x, e.y)]) continue;
      const key = "e" + e.x + "," + e.y + e.type + e.text; keep.add(key);
      let o = this.floorItems.get(key);
      if (!o) { o = makeEngraving(e.text, e.type); o.position.set(e.x, 0.012, e.y); this.entityGroup.add(o); this.floorItems.set(key, o); }
      o.visible = true;
    }
    for (const t of L.traps || []) {
      if (!t.seen) continue;
      const key = "t" + t.x + "," + t.y + t.kind; keep.add(key);
      let o = this.floorItems.get(key);
      if (!o) { o = makeTrap(t.kind); o.position.set(t.x, 0, t.y); o.rotation.y = hash(t.x, t.y, 5) * 6.28; this.entityGroup.add(o); this.floorItems.set(key, o); }
      o.visible = true;
    }
    // boulders move when they are pushed
    for (const b of L.boulders || []) {
      b.id ??= Math.random();
      const key = "b" + b.id; keep.add(key);
      let o = this.floorItems.get(key);
      if (!o) { o = shadowed(makeBoulder(b.id)); this.entityGroup.add(o); this.floorItems.set(key, o); }
      o.position.set(b.x, 0, b.y);
      o.visible = !!L.seen[L.idx(b.x, b.y)];
    }
    // a magic portal, and the square where the ground trembles
    if (L.portal) {
      keep.add("portal");
      let o = this.floorItems.get("portal");
      if (!o) { o = makePortal(); o.position.set(L.portal.x, 0, L.portal.y); this.entityGroup.add(o); this.floorItems.set("portal", o); }
      o.visible = !!L.seen[L.idx(L.portal.x, L.portal.y)];
    }
    if (L.sigil) {
      keep.add("sigil");
      let o = this.floorItems.get("sigil");
      if (!o) { o = makeSigil(); o.position.set(L.sigil.x, 0, L.sigil.y); this.entityGroup.add(o); this.floorItems.set("sigil", o); }
      o.visible = true;
    }
    for (const g of L.gold) {
      g.id ??= Math.random();
      const key = "g" + g.id; keep.add(key);
      let o = this.floorItems.get(key);
      if (!o) { o = makeGold(); o.position.set(g.x, 0, g.y); this.entityGroup.add(o); this.floorItems.set(key, o); }
      o.visible = !!g.seen && !!L.seen[L.idx(g.x, g.y)];
    }
    for (const [key, o] of this.floorItems) if (!keep.has(key)) { o.removeFromParent(); this.floorItems.delete(key); }
  }

  // --------------------------------------------------------- entities ----
  monRecord(m) {
    let r = this.mons.get(m.uid);
    if (!r) {
      const obj = shadowed(makeMonster(m.def));
      obj.position.set(m.x, 0, m.y);
      this.entityGroup.add(obj);
      r = { obj, m, pos: new THREE.Vector3(m.x, 0, m.y), lunge: 0, lungeDir: new THREE.Vector3(), hurt: 0, dying: 0, phase: Math.random() * 6, moving: 0 };
      this.mons.set(m.uid, r);
    }
    return r;
  }

  handle(game, e) {
    const L = game.level;
    switch (e.t) {
      case "level": this.buildLevel(game); break;
      case "map": this.buildLevel(game); break;
      case "gear": this.syncHero(game); if (!this.heroForm) { dressHero(this.hero, game.gear, game.looks); shadowed(this.hero); } break;
      case "teleport":
        if (e.who === "P") { this.heroPos.set(game.p.x, 0, game.p.y); this.burst(game.p.x, game.p.y, 0xa080ff); }
        else { const r = this.mons.get(e.who); if (r) r.pos.set(r.m.x, 0, r.m.y); }
        break;
      case "attack": {
        const r = e.who === "P" ? this.heroRec() : this.mons.get(e.who);
        if (r) { r.lunge = 1; r.lungeDir.set(e.to[0], 0, e.to[1]).sub(r.pos).setY(0).normalize(); }
        break;
      }
      case "hurt": {
        const isP = e.who === "P";
        const r = isP ? this.heroRec() : this.mons.get(e.who);
        if (!r || (!isP && !r.obj.visible)) break; // no damage numbers from fights you cannot see
        r.hurt = 1;
        const pos = isP ? this.heroPos : r.pos;
        this.particles(pos.x, 0.6, pos.z, isP ? 0xff3030 : 0xc02020, 10);
        this.floater(pos, `-${e.amount}`, isP ? "hurt-p" : "hurt-m");
        if (isP) this.shake = Math.min(0.35, 0.08 + e.amount * 0.02);
        break;
      }
      case "heal": this.floater(this.heroPos, `+${e.amount}`, "heal"); this.particles(this.heroPos.x, 0.5, this.heroPos.z, 0x60ff90, 12, 0.5); break;
      case "miss": { const r = e.who === "P" ? this.heroRec() : this.mons.get(e.who); if (r && (e.who === "P" || r.obj.visible)) this.floater(e.who === "P" ? this.heroPos : r.pos, "miss", "miss"); break; }
      case "die": {
        const r = this.mons.get(e.who);
        if (r) { r.dying = 1; if (r.obj.visible) this.particles(r.pos.x, 0.4, r.pos.z, r.m.def.c, 18, 1.2); }
        break;
      }
      case "ray": this.ray(e); break;
      case "trap": {
        this.syncFloorItems(game);
        const c = TRAPS.find((t) => t.id === e.kind)?.color ?? 0xff50d0;
        if (e.sprung) { this.particles(e.x, 0.3, e.y, c, 16, 0.9); if (/fire|mine|magic|teleport|gas/.test(e.kind)) this.burst(e.x, e.y, c, 1.2); if (/mine/.test(e.kind)) this.shake = 0.5; }
        else this.burst(e.x, e.y, 0xff60e0, 0.5);
        break;
      }
      case "throw": this.throwFx(game, e); break;
      case "shatter": {
        const c = e.look?.hex ?? 0xffffff, [x, y] = e.at;
        setTimeout(() => {
          this.particles(x, 0.5, y, c, 22, 1.1);
          this.particles(x, 0.4, y, 0xe8f4ff, 8, 0.8);
          this.burst(x, y, c, 1.1);
        }, (this.lastThrowDur || 0) * 1000);
        break;
      }
      case "burst": this.burst(e.x, e.y, e.color, 1.6); break;
      case "glow": this.burst(game.p.x, game.p.y, e.color, 0.9); break;
      case "hunger": this.floater(this.heroPos, e.state.toUpperCase(), "hunger " + e.state.toLowerCase(), 2.2); break;
      case "levelup": this.burst(game.p.x, game.p.y, 0xffe070, 1.2); this.floater(this.heroPos, "LEVEL UP", "lvl"); break;
      case "gold": this.particles(this.heroPos.x, 0.3, this.heroPos.z, 0xffd040, 8, 0.6); this.floater(this.heroPos, `+${e.amount}g`, "gold"); break;
      case "won": this.burst(game.p.x, game.p.y, 0xffa020, 3); break;
    }
  }

  heroRec() {
    if (!this._heroRec) this._heroRec = { obj: this.hero, pos: this.heroPos, lunge: 0, lungeDir: new THREE.Vector3(), hurt: 0, phase: 0, moving: 0 };
    return this._heroRec;
  }

  // ----------------------------------------------------------- effects ----
  particles(x, y, z, color, n = 10, speed = 1) {
    const m = mat(color, { glow: color, glowI: 0.6 });
    for (let i = 0; i < n; i++) {
      const p = new THREE.Mesh(this._pgeo ??= new THREE.BoxGeometry(0.07, 0.07, 0.07), m);
      p.position.set(x, y, z);
      const v = new THREE.Vector3((Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 3).multiplyScalar(speed);
      this.fxGroup.add(p);
      this.effects.push({ obj: p, life: 0.7, max: 0.7, update: (e, dt) => { v.y -= 9 * dt; p.position.addScaledVector(v, dt); if (p.position.y < 0.03) { p.position.y = 0.03; v.set(0, 0, 0); } p.scale.setScalar(e.life / e.max); } });
    }
  }

  burst(x, z, color, size = 1) {
    const s = new THREE.Mesh(this._bgeo ??= new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.set(x, 0.5, z);
    this.fxGroup.add(s);
    const light = new THREE.PointLight(color, 20, 6 * size, 1.5); light.position.set(x, 1, z); this.fxGroup.add(light);
    this.effects.push({ obj: s, extra: light, life: 0.6, max: 0.6, update: (e) => { const k = 1 - e.life / e.max; s.scale.setScalar(0.2 + k * size * 1.6); s.material.opacity = 0.6 * (1 - k); light.intensity = 20 * (1 - k); } });
  }

  ray(e) {
    const color = { force: 0xffffff, magic: 0x80a0ff, fire: 0xff6020, cold: 0x9fe8ff, lightning: 0xffffa0, sleep: 0xd080ff, slow: 0x80ff80, teleport: 0xb080ff, dig: 0xc0a080 }[e.kind] || 0xffffff;
    if (e.kind === "dig") { for (const [x, y] of e.path) this.particles(x, 0.5, y, 0x8a7a6a, 6); return; }
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = e.path.length ? e.path : [];
    pts.forEach(([x, y], i) => {
      const b = new THREE.Mesh(this._rgeo ??= new THREE.IcosahedronGeometry(0.22, 0), m);
      b.position.set(x, 0.55, y); b.userData.i = i; g.add(b);
    });
    this.fxGroup.add(g);
    const light = new THREE.PointLight(color, 25, 7, 1.5); this.fxGroup.add(light);
    const n = Math.max(1, pts.length);
    this.effects.push({ obj: g, extra: light, life: 0.55, max: 0.55, update: (ef) => {
      const k = 1 - ef.life / ef.max;
      const head = k * 1.8 * n;
      g.children.forEach((b) => { const d = head - b.userData.i; b.visible = d > 0; b.scale.setScalar(Math.max(0, 1.2 - Math.max(0, d) * 0.12) * (0.8 + Math.random() * 0.4)); });
      const hi = Math.min(n - 1, Math.floor(head));
      if (pts[hi]) light.position.set(pts[hi][0], 1, pts[hi][1]);
      m.opacity = 0.9 * Math.min(1, ef.life / 0.2);
      light.intensity = 25 * Math.min(1, ef.life / 0.2);
    } });
  }

  // A thrown item flies along its path in an arc, spinning, then lands (or shatters).
  throwFx(game, e) {
    const o = makeItemModel(e.item.def, game.looks);
    o.scale.setScalar(0.9);
    const from = new THREE.Vector3(e.from[0], 0.9, e.from[1]);
    const last = e.path.length ? e.path[e.path.length - 1] : e.from;
    const to = new THREE.Vector3(last[0], e.shatter || !e.path.length ? 0.6 : 0.05, last[1]);
    const len = Math.max(1, e.path.length);
    const dur = 0.12 + len * 0.055;
    this.lastThrowDur = dur;
    (this.inFlight ??= new Set()).add(e.uid);
    const spinAxis = new THREE.Vector3(to.z - from.z, 0, from.x - to.x).normalize();
    if (!spinAxis.lengthSq()) spinAxis.set(1, 0, 0);
    const pointy = e.item.def.thrown;
    if (pointy) o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(to.x - from.x, 0, to.z - from.z).normalize());
    this.fxGroup.add(o);
    this.effects.push({ obj: o, life: dur, max: dur, update: (ef) => {
      const k = 1 - ef.life / ef.max;
      o.position.lerpVectors(from, to, k);
      o.position.y += Math.sin(k * Math.PI) * (0.25 + len * 0.06);
      if (!pointy) o.rotateOnWorldAxis(spinAxis, 0.35);
      if (ef.life <= 0.02) { this.inFlight.delete(e.uid); this.syncFloorItems(game); }
    } });
  }

  floater(pos, text, cls, life = 1.0) {
    const el = document.createElement("div");
    el.className = "floater " + cls; el.textContent = text;
    this.floatLayer.append(el);
    const p = pos.clone(); p.y = 1.3;
    const jitter = (Math.random() - 0.5) * 0.4;
    this.effects.push({ el, life, max: life, update: (e) => {
      const k = 1 - e.life / e.max;
      tmpP.set(p.x + jitter, p.y + k * 0.8, p.z).project(this.camera);
      el.style.transform = `translate(${(tmpP.x * 0.5 + 0.5) * innerWidth}px, ${(-tmpP.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -50%) scale(${1 + (1 - k) * 0.3})`;
      el.style.opacity = Math.min(1, e.life * 2.5);
    } });
  }

  makeDirPicker() {
    const g = new THREE.Group();
    for (const [dx, dy] of DIR8) {
      const m = new THREE.MeshBasicMaterial({ color: 0x80c0ff, transparent: true, opacity: 0.85, depthWrite: false });
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), m);
      c.userData.dir = [dx, dy];
      c.position.set(dx * 0.85, 0.12, dy * 0.85);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, 0, dy).normalize());
      g.add(c);
    }
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  // The iron ball of the punished: it lies where you left it until the chain pulls it along.
  ballAndChain(on, at) {
    if (!on) { if (this.ball) this.ball.visible = false; return; }
    const REACH = 0.7, LINKS = 6;
    if (!this.ball) {
      const iron = new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.55, metalness: 0.6, flatShading: true });
      this.ball = new THREE.Group();
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), iron);
      this.ball.add(b);
      this.ball.userData = { ball: b, links: [] };
      const geo = new THREE.BoxGeometry(0.05, 0.035, 0.09);
      for (let i = 0; i < LINKS; i++) { const l = new THREE.Mesh(geo, iron); this.ball.add(l); this.ball.userData.links.push(l); }
      this.scene.add(this.ball);
      this.ballPos = new THREE.Vector3(at.x + 0.45, 0, at.z + 0.3);
    }
    const u = this.ball.userData, bp = this.ballPos;
    if (!this.ball.visible || Math.hypot(at.x - bp.x, at.z - bp.z) > 3) bp.set(at.x + 0.45, 0, at.z + 0.3); // just chained, or a new place
    this.ball.visible = true;
    const dx = at.x - bp.x, dz = at.z - bp.z, d = Math.hypot(dx, dz);
    if (d > REACH) { const pull = (d - REACH) / d; bp.x += dx * pull; bp.z += dz * pull; u.ball.rotation.x += dz * pull * 5; u.ball.rotation.z -= dx * pull * 5; }
    u.ball.position.set(bp.x, 0.17, bp.z);
    // the chain: from the ankle to the ball, slack when you stand close to it
    const ax = at.x, az = at.z, ay = 0.14, slack = Math.max(0, 1 - d / REACH) * 0.1;
    u.links.forEach((l, i) => {
      const f = (i + 0.5) / LINKS;
      l.position.set(ax + (bp.x - ax) * f, Math.max(0.03, ay + (0.17 - ay) * f - Math.sin(f * Math.PI) * (0.06 + slack)), az + (bp.z - az) * f);
      l.rotation.set(0, Math.atan2(bp.x - ax, bp.z - az), i % 2 ? Math.PI / 2 : 0);
    });
  }

  // ------------------------------------------------------------- frame ----
  update(game, dt) {
    this.time += dt;
    const L = game.level, p = game.p, t = this.time;
    const k = 1 - Math.exp(-dt * 16);
    this.syncHero(game);

    // hero
    const hr = this.heroRec();
    const target = tmpP.set(p.x, 0, p.y);
    const dist = this.heroPos.distanceTo(target);
    hr.moving = Math.min(1, dist * 3);
    this.heroPos.lerp(target, k);
    this.animate(hr, p.faced, dt, t);
    this.hero.position.copy(this.heroPos).addScaledVector(hr.lungeDir, Math.sin(hr.lunge * Math.PI) * 0.35);
    if (this.heroForm) this.hero.position.y += (this.hero.userData.base || 0) + (this.hero.userData.fly ? Math.sin(t * 3) * 0.08 : 0);
    // invisible: you are a shimmer of yourself (clearer when you can see the invisible)
    this.ghost(this.hero, game.has("invis") && !game.over ? (game.has("seeinv") ? 0.6 : 0.4) + Math.sin(t * 2.6) * 0.07 : 1);
    if (game.over && !game.won) { this.hero.rotation.z = THREE.MathUtils.lerp(this.hero.rotation.z, Math.PI / 2, k * 0.3); this.hero.position.y = 0.15; }
    else this.hero.rotation.z = 0;
    // in the saddle: the steed walks under the hero
    const steed = game.p.steed || null;
    if (steed !== this.steedOf) {
      if (this.steedObj) { this.steedObj.removeFromParent(); this.steedObj = null; }
      this.steedOf = steed;
      if (steed) { this.steedObj = shadowed(makeMonster(steed.def)); this.entityGroup.add(this.steedObj); }
    }
    if (this.steedObj) {
      this.steedObj.position.copy(this.hero.position);
      this.steedObj.rotation.y = this.hero.rotation.y;
      this.hero.position.y += steed.def.s * 0.62;
    }

    // punished: a heavy iron ball drags along behind you on its chain
    this.ballAndChain(!!p.punished && !p.engulfed, this.steedObj ? this.steedObj.position : this.hero.position);

    // torch
    const flick = 0.85 + Math.sin(t * 13) * 0.05 + Math.sin(t * 7.3) * 0.06 + Math.random() * 0.04;
    this.sight.step(dt);
    this.torch.position.set(this.heroPos.x, 2.2, this.heroPos.z + 0.3);
    this.torch.intensity = (p.blind ? 5 : 22) * flick;
    this.torch.distance = p.blind ? 4 : 14;
    if (this.hero.userData.flame) this.hero.userData.flame.scale.set(1, 0.8 + flick * 0.4, 1);

    // room light: fades in when the hero is inside a lit room
    const rid = L.roomAt(p.x, p.y), room = rid >= 0 ? L.rooms[rid] : null;
    const wantRoom = room && room.lit && !p.blind;
    if (wantRoom && (room.cave || Math.max(room.w, room.h) > 22)) {
      // a lit cave or a great hall: the light goes with you
      this.roomLightPos.set(this.heroPos.x, 6, this.heroPos.z);
      if (this.roomLight.intensity < 0.5) this.roomLight.position.copy(this.roomLightPos);
      this.roomLight.distance = 26;
    } else if (wantRoom) {
      this.roomLightPos.set(room.x + (room.w - 1) / 2, 3.2 + Math.max(room.w, room.h) * 0.15, room.y + (room.h - 1) / 2);
      if (this.roomLight.intensity < 0.5) this.roomLight.position.copy(this.roomLightPos);
      this.roomLight.distance = Math.max(room.w, room.h) * 1.1 + 5;
    }
    this.roomLight.position.lerp(this.roomLightPos, k);
    // in a room with torches on the wall this is only what the stone throws back
    const torchlit = wantRoom && this.torchRooms.has(room) && Math.max(room.w, room.h) <= 22;
    this.roomLight.intensity += ((wantRoom ? (torchlit ? 4 : 9) : 0) - this.roomLight.intensity) * (1 - Math.exp(-dt * 4));
    // wall torches: flames flicker, and the nearest few light what is round them
    const nearest = p.blind ? [] : this.wallTorches.filter((w) => L.seen[w.k] && Math.abs(w.x - this.heroPos.x) < 11 && Math.abs(w.z - this.heroPos.z) < 9)
      .sort((a, b) => Math.hypot(a.x - this.heroPos.x, a.z - this.heroPos.z) - Math.hypot(b.x - this.heroPos.x, b.z - this.heroPos.z)).slice(0, this.wallLights.length);
    for (const wl of this.wallLights) if (wl.at && !nearest.includes(wl.at) && wl.light.intensity < 0.05) wl.at = null;
    for (const w of nearest) {
      if (this.wallLights.some((wl) => wl.at === w)) continue;
      const free = this.wallLights.find((wl) => !wl.at);
      if (free) { free.at = w; free.light.position.set(w.x, 1.45, w.z); }
    }
    for (const wl of this.wallLights) {
      const want = wl.at && nearest.includes(wl.at) ? 5.5 * (0.85 + Math.sin(t * 11 + wl.at.phase) * 0.06 + Math.sin(t * 6.1 + wl.at.phase * 2) * 0.07) : 0;
      wl.light.intensity += (want - wl.light.intensity) * (1 - Math.exp(-dt * 5));
    }
    for (const w of this.wallTorches) {
      if (!w.flames[0].visible) continue;
      w.flames.forEach((f, i) => { const kf = 0.86 + Math.sin(t * 12 + w.phase + i * 2) * 0.09 + Math.sin(t * 7.7 + w.phase * 3 + i) * 0.08; f.scale.set(f.userData.s[0] * (1.08 - (kf - 0.86) * 0.5), f.userData.s[1] * kf, 1); });
    }

    // teleport control: a glowing marker where you would land
    if (game.pendingTeleport) {
      if (!this.tpMark) { this.tpMark = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.05, 8, 24), mat(0xff60ff, { glow: 0xff40ff, glowI: 2 })); this.tpMark.rotation.x = Math.PI / 2; this.levelGroup.parent.add(this.tpMark); }
      this.tpMark.visible = true; this.tpMark.position.set(game.pendingTeleport[0], 0.08 + Math.sin(t * 6) * 0.03, game.pendingTeleport[1]);
    } else if (this.tpMark) this.tpMark.visible = false;
    // doors swing towards their state
    for (const d of this.doorObjs || []) {
      const st = L.doors[d.k];
      d.pivot.visible = !!L.seen[d.k] && st !== 0 && st !== 4;
      const want = st === 1 ? d.sign * Math.PI * 0.5 : 0;
      if (d.angle === null) d.angle = want;
      d.angle += (want - d.angle) * Math.min(1, dt * 8);
      d.pivot.rotation.y = d.angle;
      d.lock.visible = st === 3;
    }

    // monsters
    const alive = new Set();
    for (const m of L.monsters) {
      const r = this.monRecord(m);
      alive.add(m.uid);
      r.m = m;
      // polymorphed: rebuild the model
      if (r.def !== m.def) { if (r.def) { const old = r.obj; r.obj = shadowed(makeMonster(m.def)); r.obj.position.copy(old.position); this.entityGroup.remove(old); this.entityGroup.add(r.obj); } r.def = m.def; }
      // the one that has swallowed you is all around you
      const around = p.engulfed === m.uid;
      const tgt = around ? tmpP.set(p.x, 0, p.y) : tmpP.set(m.x, 0, m.y);
      const big = around ? 2.1 / Math.max(0.6, m.def.s) : 1;
      if (r.big !== big && !(r.dying < 1)) { r.big = big; r.obj.scale.setScalar(big); }
      r.moving = Math.min(1, r.pos.distanceTo(tgt) * 3);
      r.pos.lerp(tgt, k);
      // three.js hides only on a strict `false`: a 0 here would draw every monster on the level
      r.obj.visible = !!game.sees(m.x, m.y) || (p.blind > 0 && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 1);
      if ((m.invis || (m.def.fx?.invis && !m.cancelled)) && !game.has("seeinv")) r.obj.visible = false;
      if (around) r.obj.visible = true;
      // your pet wears a small floating heart
      if (m.tame && (!r.heart || r.heart.parent !== r.obj)) {
        const h = new THREE.Group(), red = mat(0xff3060, { glow: 0xff2050, glowI: 1.2 });
        for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), red); b.position.set(sx * 0.04, 0.03, 0); h.add(b); }
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.1, 8), red); tip.rotation.z = Math.PI; tip.position.y = -0.03; h.add(tip);
        h.position.y = 0.35 + m.def.s * 0.95;
        r.obj.add(h); r.heart = h;
      }
      if (r.heart) { r.heart.visible = !!m.tame; r.heart.rotation.y = t * 1.5; }
      this.animate(r, m.faced, dt, t, m);
      r.obj.position.copy(r.pos).addScaledVector(r.lungeDir, Math.sin(r.lunge * Math.PI) * 0.35);
      r.obj.position.y += r.obj.userData.base + (r.obj.userData.fly ? Math.sin(t * 3 + r.phase) * 0.08 : 0);
      if (m.asleep || m.sleepT) r.obj.userData.body.rotation.z = 0.25; else r.obj.userData.body.rotation.z = 0;
    }
    for (const [uid, r] of this.mons) {
      if (alive.has(uid)) continue;
      if (!r.dying) r.dying = 1;
      r.dying -= dt * 2.5;
      r.obj.scale.setScalar(Math.max(0.001, r.dying));
      r.obj.rotation.z += dt * 4;
      r.obj.position.y -= dt * 0.3;
      if (r.dying <= 0) { r.obj.removeFromParent(); this.mons.delete(uid); }
    }

    // items
    for (const [, o] of this.floorItems) { if (o.userData.spin) { o.rotation.y += dt; o.position.y = 0.2 + Math.sin(t * 2) * 0.08; } else if (o.userData.turn) o.rotation.y += dt * 0.7; }
    if (this.upstairs) this.upstairs.userData.beam.material.opacity = 0.13 + Math.sin(t * 1.7) * 0.04;
    for (const st of [this.stairs, this.branchStairs]) if (st) st.children[st.children.length - 9].material.emissiveIntensity = 1.2 + Math.sin(t * 3) * 0.5;

    // dir picker
    this.dirPicker.position.set(this.heroPos.x, 0, this.heroPos.z);
    this.dirPicker.children.forEach((c, i) => { c.material.opacity = 0.6 + Math.sin(t * 6 + i) * 0.25; });

    // effects
    for (const e of this.effects) { e.life -= dt; e.update(e, dt); }
    this.effects = this.effects.filter((e) => {
      if (e.life > 0) return true;
      if (e.obj) e.obj.removeFromParent();
      if (e.extra) e.extra.removeFromParent();
      if (e.el) e.el.remove();
      return false;
    });

    // camera
    const off = new THREE.Vector3(0, 10.5 * this.zoom, 7.2 * this.zoom);
    const look = new THREE.Vector3(this.heroPos.x, 0, this.heroPos.z - 0.6);
    const want = look.clone().add(off);
    if (this.snapCamera) { this.camera.position.copy(want); this.snapCamera = false; }
    else this.camera.position.lerp(want, 1 - Math.exp(-dt * 5));
    if (this.shake > 0) { this.camera.position.x += (Math.random() - 0.5) * this.shake; this.camera.position.y += (Math.random() - 0.5) * this.shake; this.shake = Math.max(0, this.shake - dt * 1.5); }
    this.camera.lookAt(this.camera.position.clone().sub(off));

    this.renderer.render(this.scene, this.camera);
  }

  animate(r, faced, dt, t, m) {
    const ud = r.obj.userData;
    if (faced && (faced[0] || faced[1])) {
      const want = Math.atan2(faced[0], faced[1]);
      let d = want - r.obj.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      r.obj.rotation.y += d * Math.min(1, dt * 14);
    }
    if (r.lunge > 0) r.lunge = Math.max(0, r.lunge - dt * 5);
    r.phase += dt * (4 + r.moving * 10);
    const swing = Math.sin(r.phase) * 0.6 * r.moving;
    ud.legs.forEach((l, i) => { l.rotation.x = (i % 2 ? swing : -swing); });
    ud.arms.forEach((a, i) => { if (!a.userData.fixed) { a.userData.base ??= a.rotation.x; a.rotation.x = a.userData.base + (i % 2 ? -swing : swing) * 0.6 - (i === 1 ? Math.sin(r.lunge * Math.PI) * 1.4 : 0); } });
    if (ud.spin) ud.spin.rotation.y += dt * 5;
    if (ud.sway) ud.sway.rotation.y = Math.sin(r.phase * 0.5) * 0.14 * r.moving;
    ud.wings.forEach((w, i) => { w.userData.base ??= w.rotation.z; w.rotation.z = w.userData.base + Math.sin(t * 18 + r.phase) * 0.5 * (i % 2 ? 1 : -1); });
    ud.body.position.y = Math.abs(Math.sin(r.phase)) * 0.04 * r.moving + Math.sin(t * 2 + r.phase) * 0.01;
    if (r.hurt > 0) { r.hurt = Math.max(0, r.hurt - dt * 4); const s = 1 + Math.sin(r.hurt * Math.PI) * 0.18; ud.body.scale.setScalar((m ? m.def.s : 1) * s); }
  }

  // Show the eight arrows around the hero; `hi` (a [dx, dy]) is drawn bigger and warmer.
  setDirPicker(on, hi = null, color = 0x80c0ff) {
    this.dirPicker.visible = !!on;
    for (const c of this.dirPicker.children) {
      const sel = hi && c.userData.dir[0] === hi[0] && c.userData.dir[1] === hi[1];
      c.material.color.set(sel ? 0xffb040 : color);
      c.material.opacity = hi && !sel ? 0.35 : 0.85;
      c.scale.setScalar(sel ? 1.8 : 1);
    }
  }

  // Draw a model see-through (a < 1), or solid again. Each mesh gets its own copy of its
  // material while it is a ghost, so nothing else that shares the material fades with it.
  ghost(obj, a) {
    obj.traverse((o) => {
      if (!(o.isMesh || o.isSprite) || Array.isArray(o.material)) return;
      if (a >= 1) { if (o.userData.solid) { o.material.dispose(); o.material = o.userData.solid; o.userData.solid = null; } return; }
      if (!o.userData.solid) { o.userData.solid = o.material; o.material = o.material.clone(); o.material.transparent = true; }
      o.material.opacity = a * (o.userData.solid.opacity ?? 1);
    });
  }

  // The monster drawn under a screen point (CSS px), or null: for naming it on hover.
  monsterAtScreen(cx, cy) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const sx = (v) => r.left + (v.x * 0.5 + 0.5) * r.width, sy = (v) => r.top + (-v.y * 0.5 + 0.5) * r.height;
    let best = null, bd = Infinity;
    for (const rec of this.mons.values()) {
      if (!rec.obj.visible || !rec.m || rec.m.hp <= 0) continue;
      const s = rec.m.def.s || 1, o = rec.obj.position;
      tmpP.set(o.x, o.y + 0.95 * s, o.z).project(this.camera); const top = sy(tmpP);
      tmpP.set(o.x + 0.5, o.y, o.z).project(this.camera); const edge = sx(tmpP);
      tmpP.set(o.x, o.y + 0.42 * s, o.z).project(this.camera);
      // generous for small things: most of the square it stands on counts
      const mx = sx(tmpP), my = sy(tmpP), rad = Math.max(Math.abs(edge - mx) * 0.85, Math.abs(my - top) * 1.25);
      const d = Math.hypot(cx - mx, cy - my);
      if (d < rad && d < bd) { bd = d; best = rec.m; }
    }
    return best;
  }

  // Screen position (CSS px) of a world tile.
  tileToScreen(x, y, h = 0.4) {
    const r = this.renderer.domElement.getBoundingClientRect();
    tmpP.set(x, h, y).project(this.camera);
    return { x: r.left + (tmpP.x * 0.5 + 0.5) * r.width, y: r.top + (-tmpP.y * 0.5 + 0.5) * r.height };
  }

  // The direction (of eight) from the hero towards a screen point, or null when close to the hero.
  dirToward(cx, cy, near = 70) {
    const h = this.tileToScreen(this.heroPos.x, this.heroPos.z);
    const vx = cx - h.x, vy = cy - h.y, len = Math.hypot(vx, vy);
    if (len < near) return null;
    let best = null, bd = -2;
    for (const [dx, dy] of DIR8) {
      const s = this.tileToScreen(this.heroPos.x + dx, this.heroPos.z + dy);
      const ux = s.x - h.x, uy = s.y - h.y, ul = Math.hypot(ux, uy) || 1;
      const dot = (ux * vx + uy * vy) / (ul * len);
      if (dot > bd) { bd = dot; best = [dx, dy]; }
    }
    return best;
  }

  wheel(dy) { this.zoom = THREE.MathUtils.clamp(this.zoom * (dy > 0 ? 1.1 : 0.9), 0.55, 1.7); }
}

// ------------------------------------------------------------- card art ----
// Renders item models to images for the cards, once per look.
let iconRenderer, iconScene, iconCam, iconRoot;
const iconCache = new Map();
function ensureIconRenderer() {
  if (!iconRenderer) {
    iconRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    iconRenderer.setSize(200, 200);
    iconRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    iconScene = new THREE.Scene();
    iconScene.add(new THREE.HemisphereLight(0xffffff, 0x302018, 1.6));
    const d = new THREE.DirectionalLight(0xfff0d8, 2.4); d.position.set(2, 4, 3); iconScene.add(d);
    const r = new THREE.DirectionalLight(0x80a0ff, 1.2); r.position.set(-3, 1, -2); iconScene.add(r);
    iconCam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
    iconRoot = new THREE.Group(); iconScene.add(iconRoot);
  }
}

// Words written on the floor: pale in the dust, grey when cut in, glowing when burned.
function makeEngraving(text, type) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 64;
  const ctx = c.getContext("2d");
  ctx.font = `bold ${text.length > 12 ? 20 : 30}px "IBM VGA", Consolas, "Cascadia Mono", "Lucida Console", Menlo, "DejaVu Sans Mono", "Courier New", monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = type === "burn" ? "#ff9a40" : type === "engrave" ? "#c8c8d0" : "#e8d8a8";
  if (type === "burn") { ctx.shadowColor = "#ff4000"; ctx.shadowBlur = 8; }
  ctx.fillText(text.length > 22 ? text.slice(0, 21) + "…" : text, 128, 32, 248);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.23), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: type === "dust" ? 0.75 : 1 }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

export function itemIcon(def, looks) {
  const key = def.id + "|" + (looks[def.id]?.hex ?? "");
  if (iconCache.has(key)) return iconCache.get(key);
  ensureIconRenderer();
  iconRoot.clear();
  const obj = makeItemModel(def, looks);
  // long things are shown diagonally, upright things a bit from above
  if (def.cat === "weapon" || def.cat === "wand") { obj.rotation.set(0, Math.PI / 2, 0); const w = new THREE.Group(); w.add(obj); w.rotation.set(0, 0, Math.PI / 4); w.rotation.x = 0.6; iconRoot.add(w); }
  else if (def.cat === "scroll" || def.cat === "food" || def.cat === "gloves") { obj.rotation.set(0.7, 0.4, 0); iconRoot.add(obj); }
  else { obj.rotation.set(0.25, -0.5, 0); iconRoot.add(obj); }
  const box = new THREE.Box3().setFromObject(iconRoot);
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  iconCam.position.set(c.x, c.y + size * 0.15, c.z + size * 1.75);
  iconCam.lookAt(c);
  iconRenderer.render(iconScene, iconCam);
  const url = iconRenderer.domElement.toDataURL();
  iconCache.set(key, url);
  return url;
}

export function heroLook(c) { return { race: c.race, gender: c.gender, tunic: ROLES.find((r) => r.id === c.role)?.color }; }

// A portrait of a character in its starting gear, for the character screen.
const portraitCache = new Map();
// bare: without what the hero wears and wields (the character screen gives the kit away to nobody).
export function heroPortrait(game, bare = false) {
  const c = game.char, key = c.race + c.gender + c.role + (bare ? "bare" : Object.values(game.gear).map((i) => i?.def.id).join());
  if (portraitCache.has(key)) return portraitCache.get(key);
  ensureIconRenderer();
  iconRoot.clear();
  const h = makeHero(heroLook(c));
  if (!bare) dressHero(h, game.gear, game.looks);
  h.rotation.y = -0.45;
  const torch = h.userData.flame; if (torch) torch.parent.visible = false;
  iconRoot.add(h);
  iconCam.position.set(0, 0.75, 2.6); iconCam.lookAt(0, 0.55, 0);
  iconRenderer.render(iconScene, iconCam);
  const url = iconRenderer.domElement.toDataURL();
  portraitCache.set(key, url);
  return url;
}
