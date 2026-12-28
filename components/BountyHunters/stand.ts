// @ts-nocheck
// components/BountyHunters/stand.ts — the start page in 3D: your fighter with what he will hunt with, his own weapon and a bow, or a gun.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { FACTION_PAINT } from "../../lib/rgpConfig";
import { canvasTex } from "../RebelGP/geo";
import { modelOf } from "../RebelGP/driver";
import { Captain } from "../Raid3D/captain";
import { makeArm } from "../SiegeWar/arms";
import { CHAMPS } from "../SiegeWar/kits";
import { bone, loader, normSword } from "../SiegeWar/rig";
import { bow, gun } from "./things";
import { reach } from "./view";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), store = {}, load = (u) => (store[u] ||= loader.loadAsync(u).catch((e) => { delete store[u]; throw e; })), MORE = { pow: "sword_power_slash", spin: "sword_spin_attack", stand: "fight_idle" };
export class HunterStand {
  constructor(cv, low) {
    this.low = low; const r = (this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true })); r.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1.5 : 2)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; const s = (this.s = new THREE.Scene()), pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.7; pm.dispose(); this.cam = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
    const k = new THREE.DirectionalLight("#fff0da", 3.4); k.position.set(2.5, 5, 4); k.castShadow = true; Object.assign(k.shadow.camera, { left: -2.4, right: 2.4, top: 2.6, bottom: -2.4 }); k.shadow.mapSize.set(2048, 2048); k.shadow.normalBias = 0.015; this.rim = new THREE.DirectionalLight("#fff", 3); this.rim.position.set(-3, 3, -4); const f = new THREE.DirectionalLight("#cfe0ff", 0.9); f.position.set(-4, 2, 4); s.add(k, this.rim, f);
    const t = canvasTex(512, 512, (c) => { const g = c.createRadialGradient(256, 256, 40, 256, 256, 256); g.addColorStop(0, "#3a3540"); g.addColorStop(0.55, "rgba(29,26,34,.9)"); g.addColorStop(0.95, "rgba(12,10,15,0)"); c.fillStyle = g; c.fillRect(0, 0, 512, 512); c.strokeStyle = "rgba(255,214,140,.55)"; for (const [q, w] of [[196, 3], [186, 1], [130, 1]]) { c.lineWidth = w; c.beginPath(); c.arc(256, 256, q, 0, 7); c.stroke(); } }), fl = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.55 })); fl.receiveShadow = true; s.add(fl); this.turn = new THREE.Group(); s.add(this.turn); this.t = 0; this.a = 0; this.v = 0; this.act = null; this.guns = {};
  }
  async show(f, style, own) { const st0 = this.style; this.style = style; if (this.c && st0 !== style) { this.act = { c: style === "gun" ? null : "pow", t: 0 }; this.dress(); } const key = [f, own?.token].join(); if (key === this.key) return; this.key = key; const [g, cl] = await Promise.all([load(modelOf(f, this.low ? 1 : 2, own?.body)), load("/raid3d/army_clips.glb"), load(modelOf("samurai", 2))].slice(0, 2)).catch(() => []); if (!g || this.key !== key || this.gone) return; let arm; try { arm = own?.sword ? normSword(await load(`/siege-war/m/${own.sword}_back.glb`).catch(() => load(`/siege-war/m/${own.sword}_drawn.glb`)), 1.02) : makeArm(CHAMPS[f].s); } catch { arm = makeArm(CHAMPS[f].s); } if (this.key !== key || this.gone) return;
    const seen = new Set(), all = [...g.animations, ...cl.animations].filter((a) => !seen.has(a.name) && seen.add(a.name)), c = new Captain(this.turn, g, all, arm, true, false, MORE); this.c?.dispose(); this.c = c; this.b = { chest: bone(c.body, "Spine2"), R: ["RightArm", "RightForeArm", "RightHand"].map((n) => bone(c.body, n)), L: ["LeftArm", "LeftForeArm", "LeftHand"].map((n) => bone(c.body, n)) }; this.rim.color.set(FACTION_PAINT[f].accent); this.in = 0; this.act = this.style === "gun" ? null : { c: "atk", t: 0 }; if (!this.gun) { this.gun = gun("rifle"); this.gun.scale.setScalar(1.12); this.turn.add(this.gun); } this.dress(); }
  dress() { const c = this.c, g = this.style === "gun"; if (this.gun) this.gun.visible = g; c.sw.visible = !g; c.back.visible = g; c.hung = g ? 1 : 0; if (g) { c.back.position.copy(c.at.p); c.back.quaternion.copy(c.at.q); c.back.children[0].rotation.y = 0; } }
  frame(dt) {
    this.t += dt; if (!this.drag) this.a += (Math.sin(this.t * 0.35) * 0.45 - this.a) * Math.min(1, dt * 0.6); this.a += this.v * dt; this.v *= Math.exp(-3 * dt); this.in = Math.min(1, (this.in ?? 0) + dt * 2.6); this.turn.rotation.y = this.a; const c = this.c;
    if (c) { let clip = "idle", t = this.t; if (this.act?.c) { this.act.t += dt * 1.15; const d = c.acts[this.act.c]?.getClip().duration ?? 0; if (this.act.t < d) { clip = this.act.c; t = this.act.t; } else this.act = null; } else if (this.style !== "gun" && this.t % 9 > 8.95) this.act = { c: Math.random() < 0.5 ? "spin" : "pow", t: 0 }; c.pose(clip, t, dt, V(), this.style === "gun" ? 0.75 : 0.45, 1); c.root.updateMatrixWorld(true);
      if (this.style === "gun" && this.gun) { const yaw = this.a + 0.75, up = 0.1 + Math.sin(this.t * 1.3) * 0.03, a = V(Math.sin(yaw), up, Math.cos(yaw)).normalize(), side = V(Math.cos(yaw), 0, -Math.sin(yaw)), ch = this.b.chest.getWorldPosition(V()), p = ch.addScaledVector(a, 0.24).addScaledVector(side, -0.1); p.y += 0.02; const g = this.gun, m = new THREE.Matrix4().makeBasis(a, V().crossVectors(side.clone().negate(), a), side.clone().negate()); this.turn.updateMatrixWorld(true); const w = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromRotationMatrix(m), V(1.12, 1.12, 1.12)); g.matrixAutoUpdate = false; g.matrix.copy(this.turn.matrixWorld.clone().invert().multiply(w)); g.updateMatrixWorld(true); reach(...this.b.R, g.localToWorld(V(-0.03, -0.07, 0)), V(0, -1, 0).addScaledVector(side, -0.8)); reach(...this.b.L, g.localToWorld(V(0.36, -0.03, 0)), V(0, -1, 0).addScaledVector(side, 0.4)); } }
    const u = 1 - Math.pow(1 - this.in, 3); this.turn.scale.setScalar(0.9 + 0.1 * u); const e = this.r.domElement, w = e.clientWidth, h = e.clientHeight; if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.r.setSize(w, h, false); this.cam.aspect = w / Math.max(1, h); this.cam.updateProjectionMatrix(); } this.cam.position.set(0, 1.4, 6.9); this.cam.lookAt(0, 0.92, 0); this.r.render(this.s, this.cam);
  }
  dispose() { this.gone = true; this.c?.dispose(); this.r.dispose(); this.r.forceContextLoss?.(); }
}
void bow;
