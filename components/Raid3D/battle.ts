// @ts-nocheck
// components/Raid3D/battle.ts — The Raid as a real field battle: your 20 ants against theirs, in front of their fortress.
// A replay: every outcome comes in with the slots (slots[i].survived). Nothing here changes a result.
// One axis runs from your side (-z) to their gate (+z); the camera watches from the flank (-x).
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { loader, normSword } from "../SiegeWar/rig";
import { buildWorld, groundY, U } from "../SiegeWar/world";
import { Particles, Rings } from "../SiegeWar/fx";
import { CHAMPS } from "../SiegeWar/kits";
import { Army } from "./army";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), cl = (v, a, b) => Math.max(a, Math.min(b, v));
const cache = new Map(); const load = (u) => { if (!cache.has(u)) { const p = loader.loadAsync(u); p.catch(() => cache.delete(u)); cache.set(u, p); } return cache.get(u); };
const armyUrl = (f) => (CHAMPS[f] ? `/raid3d/army_${f}.glb` : "/siege-war/m/grunt_near.glb");
export const preloadRaid = (f) => Promise.all([load("/raid3d/army_clips.glb"), load("/siege-war/m/stormbringer_blade_drawn.glb"), load(armyUrl(f))]);

const GATE = 8.2, SPEED = { scout: 8.4, soldier: 7, carrier: 7.2, guard: 6.2, bomber: 6.6 }, SIZE = { scout: 0.94, soldier: 1, carrier: 1, guard: 1.09, bomber: 1 };

/** the wall flies the colours of whoever you are raiding */
async function banner(f) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 640; const g = c.getContext("2d");
  g.fillStyle = "#17141a"; g.fillRect(0, 0, 256, 640); g.strokeStyle = "#b28a45"; g.lineWidth = 7; g.strokeRect(12, 5, 232, 622); g.fillStyle = f.colors.primary; g.fillRect(40, 70, 176, 15); g.fillRect(40, 540, 176, 15);
  await new Promise((done) => { const im = new Image(); im.onload = () => { g.save(); g.beginPath(); g.arc(128, 300, 88, 0, 7); g.clip(); const k = 176 / Math.min(im.width, im.height); g.drawImage(im, 128 - (im.width * k) / 2, 300 - (im.height * k) / 2, im.width * k, im.height * k); g.restore(); done(); }; im.onerror = () => done(); setTimeout(done, 4000); im.src = `/factions/${f.id}-symbol.${f.id === "bushi" ? "jpg" : "PNG"}`; });
  return new THREE.CanvasTexture(c);
}

/** @param o slots, faction, enemy, stepMs, on(event) — events: hud, feed, unit, done, sfx */
export async function createBattle(canvas, o) {
  const low = matchMedia("(pointer:coarse)").matches || innerWidth < 760;
  const [clips, swd, ga, ge, sym] = await Promise.all([load("/raid3d/army_clips.glb"), load("/siege-war/m/stormbringer_blade_drawn.glb"), load(armyUrl(o.faction.id)), load(armyUrl(o.enemy.id)), banner(o.enemy)]);
  const ren = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.25;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.1, 900); sym.colorSpace = THREE.SRGBColorSpace;
  const world = buildWorld(scene, ren, low, sym); scene.fog.density = 0.011;
  const fill = new THREE.DirectionalLight(0xffd9b0, 1.5); fill.position.set(-14, 9, -5); scene.add(fill);
  const comp = new EffectComposer(ren, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: low ? 2 : 4 })); comp.addPass(new RenderPass(scene, cam)); const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 1.0); comp.addPass(bloom); comp.addPass(new OutputPass());
  const sparks = new Particles(scene, low ? 500 : 1100, true), smoke = new Particles(scene, low ? 160 : 380, false), rings = new Rings(scene, 6);
  const blast = new THREE.PointLight(0xff8a3c, 0, 16, 1.6); scene.add(blast);
  const R = Math.random, sword = normSword(swd, 1.0).geometry, N = o.slots.length;
  const cA = new THREE.Color(o.faction.colors.primary), cE = new THREE.Color(o.enemy.colors.primary);
  const armyOf = (g, f, c, n) => new Army(scene, { scene: g.scene }, clips.animations, sword, n, { tint: CHAMPS[f.id] ? null : c, side: c, shadow: !low });
  const same = ga === ge; if (same) ge.scene = ga.scene; // a mirror match shares one model; the rim light tells the sides apart
  const army = { ally: armyOf(ga, o.faction, cA, N), enemy: armyOf(ge, o.enemy, cE, N) };

  // gear, strapped to bones: a guard's shield, a carrier's sack (full once the loot is in it), a bomber's keg
  const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = !low; m.frustumCulled = false; m.count = 0; scene.add(m); return m; };
  const std = (color, r = 0.75, m = 0.05, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, ...extra });
  const shieldG = new THREE.CylinderGeometry(0.3, 0.27, 0.05, 20), bossG = new THREE.SphereGeometry(0.085, 14, 8), sackG = new THREE.SphereGeometry(0.2, 14, 10); { const p = sackG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * (1 - Math.max(0, y) * 2.6), y * 1.25, p.getZ(i) * (1 - Math.max(0, y) * 2.6)); } sackG.computeVertexNormals(); }
  const kegG = new THREE.CylinderGeometry(0.13, 0.13, 0.34, 14); { const p = kegG.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.0 * i; p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); } }
  const gear = { shieldA: inst(shieldG, std(cA.clone().multiplyScalar(0.55), 0.5, 0.3), N), shieldE: inst(shieldG, std(cE.clone().multiplyScalar(0.55), 0.5, 0.3), N), boss: inst(bossG, std("#c9a45a", 0.35, 0.7), N * 2), sack: inst(sackG, std("#8a6a3e", 0.9), N * 2), gold: inst(sackG, std("#ffc84a", 0.4, 0.4, { emissive: new THREE.Color("#ff9a1a"), emissiveIntensity: 0.9 }), N), keg: inst(kegG, std("#6b3b1c", 0.8), N * 2) };
  const flying = []; // kegs in the air

  // ── the two armies
  const eRoles = Array.from({ length: N }, () => { const r = R(); return r < 0.4 ? "soldier" : r < 0.7 ? "guard" : r < 0.85 ? "scout" : r < 0.95 ? "bomber" : "carrier"; });
  const spot = (i) => { const k = N > 1 ? i / (N - 1) : 0; return V(-6 + k * 13.5, 0, -2.6 + Math.sin(i * 2.4) * 3.6); }; // near fights are settled first, so nothing blocks the view
  const mk = (side, role, i) => { const s = side === "ally" ? -1 : 1, row = i % 5, col = Math.floor(i / 5); return { side, role, i, p: V(-6.5 + row * 3.1 + (col % 2) * 1.2 + R() * 0.5, 0, s < 0 ? -21 - col * 1.9 - R() : 1.2 + col * 1.5 + R() * 0.5), v: V(), yaw: s < 0 ? 0 : Math.PI, to: null, clip: "idle", t: R() * 2, until: 0, alive: true, dead: 0, foe: null, next: 0, seed: R() * 10, k: SIZE[role] * (0.97 + R() * 0.07), gone: false, settled: side === "enemy", gold: false, home: false, sp: SPEED[role] * (0.93 + R() * 0.14) }; };
  const A = o.slots.map((s, i) => mk("ally", s.role, i)), E = eRoles.map((r, i) => mk("enemy", r, i)), all = [...A, ...E];
  A.forEach((u, i) => { u.foe = E[i]; E[i].foe = u; u.spot = E[i].spot = spot(i); });
  const act = o.slots.map(() => ({ on: false, wind: false, hit: false, done: false, foe: null }));

  // ── timeline (ms), the same rhythm as before
  const MARCH = 2900, STEP = o.stepMs || 1150, FIN = 3200, st = (i) => MARCH + i * STEP, END = st(N - 1) + STEP; let T = 0, stop = 0, slow = 1, slowT = 0, shake = 0, fin = false, completed = false, horn = false, clash = false, homeN = 0;
  const label = (u) => `${o.faction.roles[u.role]?.label || u.role} #${u.i + 1}`, elabel = (u) => `${o.enemy.name} ${o.enemy.roles[u.role]?.label || u.role}`;
  const sfx = (n, v = 1, r = 1) => o.on({ k: "sfx", n, v, r }), feed = (text, tone) => o.on({ k: "feed", text, tone });
  const hud = (x = {}) => o.on({ k: "hud", ally: A.filter((u) => u.alive).length, enemy: E.filter((u) => u.alive).length, home: homeN, ...x });
  const play = (u, clip, sec = 0, from = 0, sp = 1) => { u.clip = clip; u.t = from; u.until = sec; u.sp2 = sp; };
  const spark = (p, d, k = 1, c = [4, 2.4, 1]) => { for (let i = 0; i < 12 * k; i++) { const s = 2 + R() * 7 * k; sparks.emit(p.x, p.y, p.z, d.x * s + (R() - 0.5) * 5, R() * 5 * k, d.z * s + (R() - 0.5) * 5, ...c, 1, 0.026 + R() * 0.028, 0.2 + R() * 0.35, { st: 0.026, gr: 13, dr: 1.6 }); } sparks.emit(p.x, p.y, p.z, 0, 0, 0, c[0] * 0.8, c[1] * 0.8, c[2], 0.8, 0.7 * k, 0.1); };
  const dust = (p, n, s = 1) => { for (let i = 0; i < n; i++) { const a = R() * 6.28, v = (1.2 + R() * 2.4) * s; smoke.emit(p.x, p.y + 0.12, p.z, Math.cos(a) * v, 0.4 + R() * 0.8 * s, Math.sin(a) * v, 0.17, 0.13, 0.11, 0.4, 0.45 * s, 0.7 + R() * 0.6, { dr: 2.6, grow: 1.4 * s }); } };
  const pay = (u, d, pow = 1) => { // cut down
    if (!u.alive) return; u.alive = false; if (u.foe) { u.foe.foe = null; u.foe = null; } play(u, "die", 99, 0.22, 1.15); u.v.copy(d).multiplyScalar(3.4 * pow).setY(1.5 * pow); u.yaw = Math.atan2(-d.x, -d.z); u.dead = 0.001; dust(u.p, 6);
    const c = u.side === "ally" ? cA : cE; for (let i = 0; i < 12; i++) sparks.emit(u.p.x, u.p.y + 0.6 + R(), u.p.z, (R() - 0.5) * 3, 1 + R() * 3, (R() - 0.5) * 3, c.r * 3 + 0.4, c.g * 3 + 0.4, c.b * 3 + 0.4, 0.9, 0.03 + R() * 0.03, 0.5 + R() * 0.6, { dr: 1, gr: 2 });
    sfx("body_fall_1", 0.5);
  };
  const boom = (p) => { sfx("explosion_1", 0.85); rings.fire(p, 5.5, [3.6, 1.4, 0.4], 0.55); dust(p, 20, 1.7); blast.position.copy(p).setY(p.y + 1.4); blast.intensity = 90; shake = Math.max(shake, 0.75);
    for (let i = 0; i < 60; i++) { const a = R() * 6.28, s = 3 + R() * 11; sparks.emit(p.x, p.y + 0.3, p.z, Math.cos(a) * s, 3 + R() * 8, Math.sin(a) * s, 4.4, 1.5, 0.3, 1, 0.04 + R() * 0.05, 0.5 + R() * 0.8, { st: 0.02, gr: 11, dr: 0.9 }); }
    for (let i = 0; i < 9; i++) sparks.emit(p.x + (R() - 0.5), p.y + 0.6 + R(), p.z + (R() - 0.5), (R() - 0.5) * 3, 1 + R() * 3, (R() - 0.5) * 3, 3.2, 1.05, 0.2, 0.9, 1.3, 0.25 + R() * 0.25, { grow: 3 }); };
  const dirTo = (a, b) => { const d = V(b.p.x - a.p.x, 0, b.p.z - a.p.z); const l = d.length() || 1; return d.multiplyScalar(1 / l); };
  const nearest = (u, list, ok) => { let b = null, bd = 1e9; for (const x of list) if (x.alive && !x.gone && (!ok || ok(x))) { const d = x.p.distanceTo(u.p); if (d < bd) { bd = d; b = x; } } return b; };
  const pair = (a, b, at) => { if (a.foe) a.foe.foe = null; if (b.foe) b.foe.foe = null; a.foe = b; b.foe = a; a.spot = b.spot = at || a.p.clone().add(b.p).multiplyScalar(0.5); };
  const between = (a, b) => a.p.clone().add(b.p).multiplyScalar(0.5).setY(1.25);

  // ── one ant's moment
  const windup = (i) => { const u = A[i], a = act[i]; if (!u.alive) return; let f = u.foe?.alive ? u.foe : nearest(u, E, (x) => !x.foe || x.foe.settled) || nearest(u, E); if (f && f !== u.foe) pair(u, f); a.foe = f || null; const win = !!o.slots[i].survived;
    if (u.role === "bomber") { play(u, "toss", 1.1, 0.35, 1.35); u.hold = 1.1; return; }
    const w = win ? u : f, l = win ? f : u; if (w) { play(w, "atk", 0.85, 0.05, 1.25); w.hold = 0.85; } if (l) { play(l, R() < 0.5 ? "block" : "idle", 0.5, 0.1, 1); l.hold = 0.5; } sfx("swing_blade_" + (1 + Math.floor(R() * 3)), 0.6); };
  const bombLand = (i, at) => { const u = A[i]; boom(at); let n = 0; for (const e of E.filter((x) => x.alive).sort((a, b) => a.p.distanceTo(at) - b.p.distanceTo(at))) { if (n >= 3) break; if (n === 0 || e.p.distanceTo(at) < 3.6) { const d = V(e.p.x - at.x, 0, e.p.z - at.z); pay(e, d.lengthSq() > 0.01 ? d.normalize() : V(0, 0, 1), 1.7); n++; } } if (!o.slots[i].survived) pay(u, V(0, 0, -1), 1.4); feed(`${label(u)} blew up ${n} ${o.enemy.name}`, "boom"); hud(); };
  const strike = (i) => { const u = A[i], a = act[i], win = !!o.slots[i].survived; let f = a.foe?.alive ? a.foe : null;
    if (u.role === "bomber") { const at = f ? f.p.clone() : V(u.p.x + 1, 0, u.p.z + 5); at.z += 0.6; flying.push({ from: u.p.clone().setY(1.9), to: at, t: 0, i }); return; }
    stop = 0.07; shake = Math.max(shake, 0.3); sfx("slash_hit_" + (1 + Math.floor(R() * 2)), 0.9);
    if (win) { const d = f ? dirTo(u, f) : V(0, 0, 1); spark(f ? between(u, f) : u.p.clone().setY(1.2), d, 1.3); if (f) pay(f, d, 1.1); const n = f ? elabel(f) : "the gate guard"; feed(u.role === "carrier" ? `${label(u)} breaks through for the loot` : u.role === "guard" ? `${label(u)} held the line against ${n}` : u.role === "scout" ? `${label(u)} slipped past ${n}` : `${label(u)} cut down ${n}`, "good"); }
    else { const d = f ? dirTo(f, u) : V(0, 0, -1); spark(f ? between(u, f) : u.p.clone().setY(1.2), d, 1.2, [4, 1.1, 0.7]); pay(u, d, 1.1); feed(`${label(u)} fell to ${f ? elabel(f) : "the " + o.enemy.name}`, "bad"); } };
  const settle = (i) => { const u = A[i], win = !!o.slots[i].survived; u.settled = true; if (win && u.alive) { if (u.foe) { u.foe.foe = null; u.foe = null; } if (u.role === "carrier") { u.run = "loot"; homeN++; } else if (u.role === "scout") u.run = "gate"; } hud(); o.on({ k: "unit", i, survived: win }); };

  const step = (dt) => {
    // ── the clock
    T += dt * 1000;
    if (!horn && T > 250) { horn = true; sfx("horn", 0.8); } if (!clash && T > MARCH - 250) { clash = true; sfx("taiko", 0.8); shake = 0.35; sfx("block_1", 0.7); }
    for (let i = 0; i < N; i++) { const a = act[i], s = st(i); if (T < s) break; const p = (T - s) / STEP; if (!a.on) { a.on = true; hud({ current: i + 1, phase: "BATTLE" }); }
      if (!a.wind && p >= 0.06) { a.wind = true; windup(i); } if (!a.hit && p >= 0.46) { a.hit = true; strike(i); } if (!a.done && p >= (A[i].role === "bomber" ? 0.98 : 0.74)) { a.done = true; settle(i); } }
    if (T > END && !fin) { fin = true; const won = A.filter((u) => u.alive).length >= N * 0.4; hud({ phase: "FINALE", done: true }); sfx(won ? "gold_1" : "horn_boss", 0.9); for (const u of all) if (u.alive && !u.gone) { u.foe = null; u.run = null; u.calm = (u.side === "ally") === won ? "cheer" : u.side === "ally" ? "flee" : "fall"; } }
    if (T > END + FIN && !completed) { completed = true; o.on({ k: "done" }); }
    for (const b of flying) { if (b.done) continue; b.t += dt / 0.52; const k = cl(b.t, 0, 1); b.p = b.from.clone().lerp(b.to, k); b.p.y = b.from.y * (1 - k) + 0.2 * k + Math.sin(k * Math.PI) * 2.6; sparks.emit(b.p.x, b.p.y + 0.2, b.p.z, (R() - 0.5), 1, (R() - 0.5), 4, 2, 0.5, 1, 0.04, 0.3); if (k >= 1) { b.done = true; bombLand(b.i, b.to); } }
    // ── everyone
    for (const u of all) {
      u.t += dt * (u.sp2 || 1); if (u.until < 90) u.until -= dt; u.hold = Math.max(0, (u.hold || 0) - dt);
      if (!u.alive) { u.p.addScaledVector(u.v, dt); u.v.y -= 9 * dt; if (u.p.y < 0) { u.p.y = 0; u.v.multiplyScalar(0.55); u.v.y = 0; } u.v.x *= Math.exp(-dt * 2.4); u.v.z *= Math.exp(-dt * 2.4); if (u.t > 3) u.dead = Math.min(1, u.dead + dt * 0.55); if (u.dead >= 1) u.gone = true; continue; }
      if (u.gone) continue;
      let to = null, face = null, near = 0.25; const s = u.side === "ally" ? -1 : 1;
      if (u.calm === "flee") to = V(u.p.x, 0, -40); else if (u.calm === "fall") to = V(u.p.x * 0.4, 0, GATE); else if (u.calm === "cheer") { if (u.until <= 0) play(u, "cheer", 2.6, R() * 0.4); face = V(-1, 0, 0); }
      else if (T < MARCH - 1500 && s > 0) face = V(0, 0, -1);
      else if (u.run === "loot") { to = u.gold ? V(u.p.x, 0, -34) : V(cl(u.p.x, -2.6, 2.6), 0, GATE); if (!u.gold && u.p.distanceTo(to) < 0.6) { u.gold = true; sfx("gold_1", 0.5); for (let i = 0; i < 14; i++) sparks.emit(u.p.x, 1.2, u.p.z, (R() - 0.5) * 3, 2 + R() * 2, (R() - 0.5) * 3, 4, 2.6, 0.6, 1, 0.04, 0.6, { gr: 6 }); } if (u.gold && u.p.z < -30) u.gone = true; }
      else if (u.run === "gate") { to = V(cl(u.p.x, -5, 5) + Math.sin(u.seed) * 1.5, 0, GATE - 0.8); if (u.p.distanceTo(to) < 0.5) { to = null; if (u.until <= 0) { play(u, "atk", 1.0, 0, 1.1); setTimeout0(0.5, () => { spark(u.p.clone().add(V(0, 1.3, 0.9)), V(0, 0, -1), 0.6); }); } } }
      else if (u.foe) { const f = u.foe, d = u.p.distanceTo(f.p); const hold = u.spot ? V(u.spot.x + (u.side === "ally" ? -0.25 : 0.25), 0, u.spot.z + s * 0.78) : null; face = V(f.p.x - u.p.x, 0, f.p.z - u.p.z); if (hold && u.p.distanceTo(hold) > 0.3) to = hold; else if (d < 2.4 && u.hold <= 0 && f.hold <= 0 && T > u.next && u.side === "ally") spar(u, f); }
      else { const f = nearest(u, u.side === "ally" ? E : A, (x) => !x.foe && !x.run && x.settled); if (f && u.settled && !u.run && T > MARCH) pair(u, f); else if (u.side === "enemy" && T > MARCH) { to = V(u.p.x * 0.8, 0, 4.5); face = V(0, 0, -1); } }
      let sp = 0; if (to && u.hold <= 0) { const d = V(to.x - u.p.x, 0, to.z - u.p.z), l = d.length(); if (l > near) { sp = Math.min(u.sp * (u.calm === "fall" ? 0.8 : 1), l * 5); d.multiplyScalar(1 / l); u.p.addScaledVector(d, sp * dt); if (sp > 1.4 || !face) face = d; if (R() < dt * 5) dust(u.p, 1, 0.55); } }
      if (face) { const w = Math.atan2(face.x, face.z); let q = (w - u.yaw) % 6.2832; if (q > Math.PI) q -= 6.2832; if (q < -Math.PI) q += 6.2832; u.yaw += q * Math.min(1, dt * 11); }
      u.p.y = groundY(u.p.x, u.p.z); if (u.until <= 0 && u.hold <= 0) { const c = sp > 2.4 ? "run" : sp > 0.5 ? "walk" : "idle"; if (u.clip !== c) { u.clip = c; u.t = u.seed; u.sp2 = 1; } u.sp2 = c === "run" ? sp / 6.2 : 1; }
    }
    // keep bodies from standing in each other
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (!a.alive || !b.alive || a.gone || b.gone) continue; const dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, d = dx * dx + dz * dz; if (d < 0.8 && d > 1e-5) { const l = Math.sqrt(d), k = ((0.9 - l) / l) * 0.5 * Math.min(1, dt * 9); a.p.x -= dx * k; a.p.z -= dz * k; b.p.x += dx * k; b.p.z += dz * k; } }
    for (let i = waits.length - 1; i >= 0; i--) { waits[i].t -= dt; if (waits[i].t <= 0) { const w = waits.splice(i, 1)[0]; w.fn(); } }
  };
  const waits = []; const setTimeout0 = (t, fn) => waits.push({ t, fn });
  const spar = (a, b) => { const [x, y] = R() < 0.5 ? [a, b] : [b, a]; const two = R() < 0.35; a.next = T + 1050 + R() * 700; play(x, two ? "atk2" : "atk", two ? 0.95 : 0.9, two ? 0.4 : 0.05, 1.2); x.hold = 0.3; setTimeout0(0.26, () => { if (y.alive && y.hold <= 0) play(y, "block", 0.55, 0.12, 1.2); }); setTimeout0(0.46, () => { if (!x.alive || !y.alive) return; spark(between(x, y), dirTo(x, y), 0.5, [3.8, 3.4, 2.8]); if (R() < 0.4) sfx("block_" + (1 + Math.floor(R() * 2)), 0.28); }); };

  // ── camera: behind your line, then round to the flank, then on whoever's moment it is
  const cp = V(-3, 2.2, -33), look = V(0, 1.4, -10), tp = V(), tl = V(); let W = 1, H = 1;
  const camera = (dt, raw) => { const narrow = cam.aspect < 1.1; let e = 1.9;
    if (T < MARCH) { const k = cl(T / MARCH, 0, 1), q = k * k * (3 - 2 * k); tp.set(-4 - 9 * q, 2.1 + 1.6 * q, -29 + 21 * q); tl.set(-1 * q, 1.5, -17 + 13 * q); e = 6; }
    else if (fin) { const k = cl((T - END) / FIN, 0, 1); tp.set(-15 + 2 * k, 5.4 + 1.2 * k, -9); tl.set(1, 1.6, 1); e = 1.6; }
    else { const i = cl(Math.floor((T - MARCH) / STEP), 0, N - 1), u = A[i], f = act[i].foe; const c = u.p.clone(); if (f) c.lerp(f.p, 0.5); const drift = Math.sin(T * 0.00035) * 1.2; tp.set(c.x - (narrow ? 7 : 5.7), 2.15 + 0.03 * i, c.z - 2.1 + drift); tl.set(c.x + 1, 1.15, c.z + 0.5); e = 3.2; }
    const a = Math.min(1, raw * e); cp.lerp(tp, a); look.lerp(tl, a); shake *= Math.exp(-raw * 6); const t = performance.now() * 0.04; cam.position.set(cp.x + Math.sin(t * 1.3) * shake * 0.12, cp.y + Math.sin(t * 1.7) * shake * 0.12, cp.z); cam.position.y = Math.max(cam.position.y, groundY(cp.x, cp.z) + 0.8); cam.lookAt(look); };
  const Mx = new THREE.Matrix4(), S = new THREE.Matrix4(), Q = new THREE.Quaternion(), Up = V(0, 1, 0), Sc = V(), Z = new THREE.Matrix4();
  const draw = () => {
    for (const g of Object.values(gear)) g.count = 0; const add = (m, mat) => m.setMatrixAt(m.count++, mat);
    army.ally.begin(); army.enemy.begin();
    const eye = cam.position, now = T >= MARCH && !fin ? A[cl(Math.floor((T - MARCH) / STEP), 0, N - 1)] : null;
    for (const u of all) { if (u.gone) continue; if (now && u !== now && u !== act[now.i].foe && Math.hypot(u.p.x - eye.x, u.p.z - eye.z) < 3.4) continue; /* nobody walks across the lens */ const a = army[u.side]; Mx.compose(u.p, Q.setFromAxisAngle(Up, u.yaw), Sc.setScalar(u.k)); a.put(Mx, u.clip, u.t, u.alive ? 0 : Math.max(0, u.dead - 0.002), u.seed); if (u.dead > 0.35) continue;
      const strap = (bone, off, m2, extra) => { a.strap(bone, u.clip, u.t, off, S); S.premultiply(Mx); if (extra) S.multiply(extra); add(m2, S); };
      if (u.role === "guard") { strap("LeftForeArm", V(0.14, 0.07, 0), u.side === "ally" ? gear.shieldA : gear.shieldE); strap("LeftForeArm", V(0.14, 0.1, 0), gear.boss); }
      if (u.role === "carrier") strap("Spine2", V(0, 0, -0.24), u.gold ? gear.gold : gear.sack, u.gold ? Z.makeScale(1.35, 1.35, 1.35) : Z.makeScale(0.85, 0.85, 0.85));
      if (u.role === "bomber" && !(u.side === "ally" && act[u.i].hit)) strap("Spine2", V(0, 0.02, -0.25), gear.keg); }
    for (const b of flying) if (!b.done && b.p) add(gear.keg, S.compose(b.p, Q.setFromEuler(new THREE.Euler(b.t * 7, 0, b.t * 5)), Sc.setScalar(1.25)));
    army.ally.end(); army.enemy.end(); for (const g of Object.values(gear)) g.instanceMatrix.needsUpdate = true;
    comp.render();
  };
  const size = (w, h) => { W = w; H = h; let pr = Math.min(devicePixelRatio || 1, low ? 1.5 : 1.6); ren.setPixelRatio(pr); ren.setSize(w, h, false); comp.setPixelRatio(pr); comp.setSize(w, h); cam.aspect = w / h; cam.fov = cam.aspect < 1.1 ? 52 : 40; cam.updateProjectionMatrix(); };
  const update = (ms) => { const raw = Math.min(0.05, ms / 1000); const sp = o.speed(); let left = raw * sp; if (stop > 0 && sp === 1) { stop -= raw; left *= 0.12; } while (left > 1e-5) { const d = Math.min(0.034, left); step(d); left -= d; } const f = raw * Math.min(2, sp); world.update(f, look); sparks.update(f); smoke.update(f); rings.update(f); blast.intensity *= Math.exp(-raw * 9); camera(f, raw * Math.min(2.2, sp)); };
  hud({ phase: "MARCH", current: 0 });
  return { size, update, draw, info: () => ({ T, calls: ren.info.render.calls, tris: ren.info.render.triangles, homeN, ally: A.map((u) => u.alive) }), dispose() { army.ally.dispose(); army.enemy.dispose(); scene.traverse((m) => { if (m.isMesh || m.isInstancedMesh) { m.geometry?.dispose?.(); for (const x of [].concat(m.material || [])) { for (const k of ["map", "normalMap", "roughnessMap"]) x[k]?.dispose?.(); x.dispose?.(); } } }); comp.dispose?.(); ren.dispose(); ren.forceContextLoss?.(); } };
}
