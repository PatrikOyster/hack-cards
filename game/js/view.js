// three.js view: the cave, the hero, monsters, items and effects.
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { WALL, STAIRS, DIR8 } from "./dungeon.js";
import { makeMonster, makeHero, dressHero, makeItemModel, makeGold, makeStairs, mat } from "./models.js";

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3(), tmpC = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const DIM = new THREE.Color(0.28, 0.3, 0.42);

function hash(x, y, k = 0) { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

function rockGeometry(seed) {
  let g = new THREE.IcosahedronGeometry(0.62, 1);
  g.deleteAttribute("normal"); g.deleteAttribute("uv");
  g = mergeVertices(g);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = tmpP.fromBufferAttribute(p, i);
    const n = 0.78 + 0.4 * hash(i, seed, 7);
    v.multiplyScalar(n);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g = g.toNonIndexed(); g.computeVertexNormals();
  return g;
}

export class View {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.append(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040306);
    this.scene.fog = new THREE.Fog(0x040306, 16, 30);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    this.zoom = 1;
    this.scene.add(new THREE.HemisphereLight(0x5a6a90, 0x1a1008, 0.9));
    this.torch = new THREE.PointLight(0xffa058, 30, 14, 1.5);
    this.scene.add(this.torch);
    this.levelGroup = new THREE.Group(); this.scene.add(this.levelGroup);
    this.entityGroup = new THREE.Group(); this.scene.add(this.entityGroup);
    this.fxGroup = new THREE.Group(); this.scene.add(this.fxGroup);
    this.hero = makeHero(); this.entityGroup.add(this.hero);
    this.heroPos = new THREE.Vector3();
    this.mons = new Map();     // uid -> view record
    this.floorItems = new Map(); // key -> object
    this.effects = [];
    this.rockGeos = [0, 1, 2].map(rockGeometry);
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
    const floors = [], walls = [];
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const t = L.tile(x, y);
      if (t !== WALL) floors.push([x, y]);
      else {
        let edge = false;
        for (const [dx, dy] of DIR8) if (L.open(x + dx, y + dy)) edge = true;
        if (edge) walls.push([x, y]);
      }
    }
    // floor slabs
    const fgeo = new THREE.BoxGeometry(0.98, 0.3, 0.98);
    const floor = new THREE.InstancedMesh(fgeo, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.95 }), floors.length);
    floor.userData.tiles = floors; floor.userData.base = [];
    floors.forEach(([x, y], i) => {
      const h = hash(x, y), moss = hash(x, y, 3) < 0.12;
      const c = new THREE.Color().setHSL(moss ? 0.25 : 0.07 + h * 0.03, moss ? 0.25 : 0.12, 0.17 + h * 0.07);
      floor.userData.base.push(c);
      floor.userData.mats = floor.userData.mats || [];
      tmpQ.setFromEuler(new THREE.Euler((hash(x, y, 1) - 0.5) * 0.06, 0, (hash(x, y, 2) - 0.5) * 0.06));
      floor.userData.mats.push(new THREE.Matrix4().compose(tmpP.set(x, -0.15 - h * 0.05, y), tmpQ.clone(), tmpS.set(1, 1, 1)));
      floor.setMatrixAt(i, ZERO); floor.setColorAt(i, c);
    });
    this.levelGroup.add(floor);
    this.floor = floor;

    // pebbles on the floor
    const pebbles = [];
    floors.forEach(([x, y]) => { if (hash(x, y, 9) < 0.25) pebbles.push([x, y]); });
    const pmesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.07, 0), mat(0x5a5048), pebbles.length);
    pmesh.userData.tiles = pebbles; pmesh.userData.mats = []; pmesh.userData.base = [];
    pebbles.forEach(([x, y], i) => {
      const s = 0.6 + hash(x, y, 10) * 1.2;
      pmesh.userData.mats.push(new THREE.Matrix4().compose(tmpP.set(x + (hash(x, y, 11) - 0.5) * 0.7, 0.02, y + (hash(x, y, 12) - 0.5) * 0.7), tmpQ.identity().clone(), tmpS.set(s, s * 0.6, s)));
      pmesh.userData.base.push(new THREE.Color(0xffffff));
      pmesh.setMatrixAt(i, ZERO); pmesh.setColorAt(i, new THREE.Color(0xffffff));
    });
    this.levelGroup.add(pmesh);

    // rocks: two per wall tile, three shapes
    const rockLists = [[], [], []];
    walls.forEach(([x, y]) => {
      rockLists[Math.floor(hash(x, y, 4) * 3)].push([x, y, 0]);
      if (hash(x, y, 5) < 0.6) rockLists[Math.floor(hash(x, y, 6) * 3)].push([x, y, 1]);
    });
    this.rocks = rockLists.map((list, gi) => {
      const rm = new THREE.InstancedMesh(this.rockGeos[gi], new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 }), list.length);
      rm.userData.tiles = list; rm.userData.mats = []; rm.userData.base = [];
      list.forEach(([x, y, k], i) => {
        const h = hash(x, y, 20 + k);
        const sx = 0.9 + h * 0.5, sy = k ? 0.8 + h * 0.6 : 1.1 + h * 0.9, sz = 0.9 + hash(x, y, 30 + k) * 0.5;
        tmpQ.setFromEuler(new THREE.Euler(hash(x, y, 40 + k) * 0.6, hash(x, y, 50 + k) * 6.28, hash(x, y, 60 + k) * 0.4));
        rm.userData.mats.push(new THREE.Matrix4().compose(
          tmpP.set(x + (hash(x, y, 70 + k) - 0.5) * 0.4, k ? 0.2 : sy * 0.3, y + (hash(x, y, 80 + k) - 0.5) * 0.4),
          tmpQ.clone(), tmpS.set(sx, sy, sz)));
        const c = new THREE.Color().setHSL(0.06 + h * 0.04, 0.1 + h * 0.06, 0.2 + hash(x, y, 90 + k) * 0.1);
        rm.userData.base.push(c);
        rm.setMatrixAt(i, ZERO); rm.setColorAt(i, c);
      });
      this.levelGroup.add(rm);
      return rm;
    });

    // glowing crystals in some walls
    const crystals = walls.filter(([x, y]) => hash(x, y, 99) < 0.05);
    const hue = [0x50e0ff, 0xb070ff, 0x60ffa0][L.depth % 3];
    const cm = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.16, 0), mat(hue, { glow: hue, glowI: 2.2, rough: 0.2 }), crystals.length * 3);
    cm.userData.tiles = []; cm.userData.mats = []; cm.userData.base = [];
    crystals.forEach(([x, y]) => {
      // lean towards the nearest open tile
      let ox = 0, oy = 0;
      for (const [dx, dy] of DIR8) if (L.open(x + dx, y + dy)) { ox += dx; oy += dy; }
      const len = Math.hypot(ox, oy) || 1; ox /= len; oy /= len;
      for (let k = 0; k < 3; k++) {
        const s = 0.6 + hash(x, y, 100 + k) * 0.9;
        tmpQ.setFromEuler(new THREE.Euler(oy * 0.7 + (hash(x, y, 110 + k) - 0.5), 0, -ox * 0.7 + (hash(x, y, 120 + k) - 0.5)));
        cm.userData.tiles.push([x, y]);
        cm.userData.mats.push(new THREE.Matrix4().compose(tmpP.set(x + ox * 0.45 + (k - 1) * 0.12, 0.25 + k * 0.12, y + oy * 0.45), tmpQ.clone(), tmpS.set(s * 0.6, s * 1.6, s * 0.6)));
        cm.userData.base.push(new THREE.Color(0xffffff));
      }
    });
    for (let i = 0; i < cm.count; i++) { cm.setMatrixAt(i, ZERO); cm.setColorAt(i, new THREE.Color(0xffffff)); }
    this.levelGroup.add(cm);

    this.instanced = [floor, pmesh, ...this.rocks, cm];
    for (const m of this.instanced) {
      m.userData.shown = new Uint8Array(m.count);
      m.userData.state = new Int8Array(m.count).fill(-1);
      // instances appear over time, so a cached bounding sphere would be wrong
      m.frustumCulled = false;
    }

    // stairs
    this.stairs = null;
    if (L.tile(...L.stairs) === STAIRS) {
      this.stairs = makeStairs(); this.stairs.position.set(L.stairs[0], 0, L.stairs[1]);
      this.stairs.visible = false;
      this.levelGroup.add(this.stairs);
    }
    // forget entities of the old level
    for (const [, r] of this.mons) r.obj.removeFromParent();
    this.mons.clear();
    for (const [, o] of this.floorItems) o.removeFromParent();
    this.floorItems.clear();
    this.heroPos.set(game.p.x, 0, game.p.y);
    this.snapCamera = true;
    this.refresh(game);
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
    if (this.stairs) this.stairs.visible = !!L.seen[L.idx(...L.stairs)];
    this.syncFloorItems(game);
  }

  syncFloorItems(game) {
    const L = game.level, keep = new Set();
    for (const fi of L.items) {
      const key = "i" + fi.item.uid; keep.add(key);
      let o = this.floorItems.get(key);
      if (!o) {
        o = makeItemModel(fi.item.def, game.looks);
        o.position.set(fi.x + (hash(fi.x, fi.y, 3) - 0.5) * 0.3, 0.02, fi.y + (hash(fi.x, fi.y, 4) - 0.5) * 0.3);
        o.rotation.y = hash(fi.item.uid, 1) * 6.28;
        o.scale.setScalar(0.85);
        if (fi.item.def.cat === "goal") { o.userData.spin = true; o.scale.setScalar(1.6); }
        this.entityGroup.add(o); this.floorItems.set(key, o);
      }
      o.visible = !!L.seen[L.idx(fi.x, fi.y)];
    }
    for (const g of L.gold) {
      g.id ??= Math.random();
      const key = "g" + g.id; keep.add(key);
      let o = this.floorItems.get(key);
      if (!o) { o = makeGold(); o.position.set(g.x, 0, g.y); this.entityGroup.add(o); this.floorItems.set(key, o); }
      o.visible = !!L.seen[L.idx(g.x, g.y)];
    }
    for (const [key, o] of this.floorItems) if (!keep.has(key)) { o.removeFromParent(); this.floorItems.delete(key); }
  }

  // --------------------------------------------------------- entities ----
  monRecord(m) {
    let r = this.mons.get(m.uid);
    if (!r) {
      const obj = makeMonster(m.def);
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
      case "gear": dressHero(this.hero, game.gear, game.looks); break;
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
        if (!r) break;
        r.hurt = 1;
        const pos = isP ? this.heroPos : r.pos;
        this.particles(pos.x, 0.6, pos.z, isP ? 0xff3030 : 0xc02020, 10);
        this.floater(pos, `-${e.amount}`, isP ? "hurt-p" : "hurt-m");
        if (isP) this.shake = Math.min(0.35, 0.08 + e.amount * 0.02);
        break;
      }
      case "heal": this.floater(this.heroPos, `+${e.amount}`, "heal"); this.particles(this.heroPos.x, 0.5, this.heroPos.z, 0x60ff90, 12, 0.5); break;
      case "miss": { const r = e.who === "P" ? this.heroRec() : this.mons.get(e.who); if (r) this.floater(e.who === "P" ? this.heroPos : r.pos, "miss", "miss"); break; }
      case "die": {
        const r = this.mons.get(e.who);
        if (r) { r.dying = 1; this.particles(r.pos.x, 0.4, r.pos.z, r.m.def.c, 18, 1.2); }
        break;
      }
      case "ray": this.ray(e); break;
      case "burst": this.burst(e.x, e.y, e.color, 1.6); break;
      case "glow": this.burst(game.p.x, game.p.y, e.color, 0.9); break;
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

  floater(pos, text, cls) {
    const el = document.createElement("div");
    el.className = "floater " + cls; el.textContent = text;
    this.floatLayer.append(el);
    const p = pos.clone(); p.y = 1.3;
    const jitter = (Math.random() - 0.5) * 0.4;
    this.effects.push({ el, life: 1.0, max: 1.0, update: (e) => {
      const k = 1 - e.life / e.max;
      tmpP.set(p.x + jitter, p.y + k * 0.8, p.z).project(this.camera);
      el.style.transform = `translate(${(tmpP.x * 0.5 + 0.5) * innerWidth}px, ${(-tmpP.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -50%) scale(${1 + (1 - k) * 0.3})`;
      el.style.opacity = Math.min(1, e.life * 2.5);
    } });
  }

  makeDirPicker() {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: 0x80c0ff, transparent: true, opacity: 0.85, depthWrite: false });
    for (const [dx, dy] of DIR8) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), m);
      c.position.set(dx * 0.85, 0.12, dy * 0.85);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, 0, dy).normalize());
      g.add(c);
    }
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  // ------------------------------------------------------------- frame ----
  update(game, dt) {
    this.time += dt;
    const L = game.level, p = game.p, t = this.time;
    const k = 1 - Math.exp(-dt * 16);

    // hero
    const hr = this.heroRec();
    const target = tmpP.set(p.x, 0, p.y);
    const dist = this.heroPos.distanceTo(target);
    hr.moving = Math.min(1, dist * 3);
    this.heroPos.lerp(target, k);
    this.animate(hr, p.faced, dt, t);
    this.hero.position.copy(this.heroPos).addScaledVector(hr.lungeDir, Math.sin(hr.lunge * Math.PI) * 0.35);
    if (game.over && !game.won) { this.hero.rotation.z = THREE.MathUtils.lerp(this.hero.rotation.z, Math.PI / 2, k * 0.3); this.hero.position.y = 0.15; }
    else this.hero.rotation.z = 0;

    // torch
    const flick = 0.85 + Math.sin(t * 13) * 0.05 + Math.sin(t * 7.3) * 0.06 + Math.random() * 0.04;
    this.torch.position.set(this.heroPos.x, 2.2, this.heroPos.z + 0.3);
    this.torch.intensity = (p.blind ? 5 : 22) * flick;
    this.torch.distance = p.blind ? 4 : 14;
    if (this.hero.userData.flame) this.hero.userData.flame.scale.set(1, 0.8 + flick * 0.4, 1);

    // monsters
    const alive = new Set();
    for (const m of L.monsters) {
      const r = this.monRecord(m);
      alive.add(m.uid);
      r.m = m;
      const tgt = tmpP.set(m.x, 0, m.y);
      r.moving = Math.min(1, r.pos.distanceTo(tgt) * 3);
      r.pos.lerp(tgt, k);
      r.obj.visible = !!L.lit[L.idx(m.x, m.y)] && !p.blind || (p.blind && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 1);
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
    for (const [, o] of this.floorItems) if (o.userData.spin) { o.rotation.y += dt; o.position.y = 0.2 + Math.sin(t * 2) * 0.08; }
    if (this.stairs) this.stairs.children[this.stairs.children.length - 9].material.emissiveIntensity = 1.2 + Math.sin(t * 3) * 0.5;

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
    ud.wings.forEach((w, i) => { w.userData.base ??= w.rotation.z; w.rotation.z = w.userData.base + Math.sin(t * 18 + r.phase) * 0.5 * (i % 2 ? 1 : -1); });
    ud.body.position.y = Math.abs(Math.sin(r.phase)) * 0.04 * r.moving + Math.sin(t * 2 + r.phase) * 0.01;
    if (r.hurt > 0) { r.hurt = Math.max(0, r.hurt - dt * 4); const s = 1 + Math.sin(r.hurt * Math.PI) * 0.18; ud.body.scale.setScalar((m ? m.def.s : 1) * s); }
  }

  setDirPicker(on) { this.dirPicker.visible = on; }

  // Screen position of a tile (for the bot's fake cursor etc.)
  wheel(dy) { this.zoom = THREE.MathUtils.clamp(this.zoom * (dy > 0 ? 1.1 : 0.9), 0.55, 1.7); }
}

// ------------------------------------------------------------- card art ----
// Renders item models to images for the cards, once per look.
let iconRenderer, iconScene, iconCam, iconRoot;
const iconCache = new Map();
export function itemIcon(def, looks) {
  const key = def.id + "|" + (looks[def.id]?.hex ?? "");
  if (iconCache.has(key)) return iconCache.get(key);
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
