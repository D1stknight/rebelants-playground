// @ts-nocheck
// components/RebelGP/driver.ts — the fighter at the wheel: a champion or your own forged Rebel, seated by hand (no recording
// needed), leaning into corners, looking where he turns, throwing up an arm for a power, both for a win, his weapon on his back.
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { bone, loader, normSword } from "../SiegeWar/rig";
import { backPlace } from "../SiegeWar/back";
import { makeArm } from "../SiegeWar/arms";
import { CHAMPS } from "../SiegeWar/kits";
import { makeCloth } from "../SiegeWar/cloth";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), store = {};
const load = (u) => (store[u] ||= loader.loadAsync(u).catch((e) => { delete store[u]; throw e; }));
/** how: 2 the full model, 1 the lighter one, 0 the one for phones */
export const modelOf = (f, how, own) => own || (how === 2 ? `/siege-war/m/champ_${f}.glb` : how === 1 ? `/siege-war/m/helper_${f}.glb` : `/raid3d/army_${f}.glb`);
const BONES = ["Spine", "Spine1", "Spine2", "Neck", "Head", ...["Left", "Right"].flatMap((s) => ["UpLeg", "Leg", "Foot", "Shoulder", "Arm", "ForeArm", "Hand"].map((b) => s + b))];
/** where every bone points, in the space of the body: seat = at the wheel */
const pose = (kind) => { const P = { Spine: [0, 1, -0.2], Spine1: [0, 1, -0.06], Spine2: [0, 1, 0.08], Neck: [0, 1, 0.12], Head: [0, 1, 0.06] }; for (const [s, k] of [["Left", 1], ["Right", -1]]) { P[s + "UpLeg"] = [k * 0.1, 0.16, 1]; P[s + "Leg"] = [-k * 0.02, -0.3, 1]; P[s + "Foot"] = [0, 0.4, 0.6]; P[s + "Shoulder"] = [k, 0.08, 0.22]; const up = kind === "win" || (kind === "cast" && k < 0); P[s + "Arm"] = up ? [k * 0.45, 1, 0.22] : [k * 0.4, -0.8, 0.5]; P[s + "ForeArm"] = up ? [k * 0.05, 1, 0.2] : [-k * 0.66, -0.06, 1]; P[s + "Hand"] = up ? [0, 1, 0.25] : [-k * 0.25, 0.35, 0.9]; if (kind === "hit") { P[s + "Arm"] = [k, 0.35, 0.2]; P[s + "ForeArm"] = [k * 0.6, 0.9, 0.3]; } } if (kind === "hit") P.Head = [0.1, 1, -0.35]; if (kind === "win") P.Head = [0, 1, -0.12]; return P; };
const POSES = { seat: pose("seat"), cast: pose("cast"), win: pose("win"), hit: pose("hit") };

export async function makeDriver(faction, how, own, low) {
  const g = await load(modelOf(faction, how, own?.body)); let sw = null; try { sw = own?.sword ? normSword(await load(`/siege-war/m/${own.sword}_back.glb`).catch(() => load(`/siege-war/m/${own.sword}_drawn.glb`)), 1.02) : makeArm(CHAMPS[faction].s); } catch { try { sw = makeArm(CHAMPS[faction].s); } catch { /* he drives without it */ } }
  return new Driver(g, sw, low, how);
}
class Driver {
  constructor(gltf, weapon, low, how) {
    this.root = new THREE.Group(); this.body = clone(gltf.scene); this.root.add(this.body); this.body.updateMatrixWorld(true); this.own = [];
    this.body.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = !low; o.receiveShadow = !low; const m = (o.material = o.material.clone()); if (m.roughness !== undefined) m.roughness = Math.max(0.42, m.roughness); this.own.push(m); });
    if (weapon) try { weapon.traverse((o) => { o.frustumCulled = false; o.castShadow = !low; }); const at = backPlace(gltf.scene, weapon); weapon.position.copy(at.p); weapon.quaternion.copy(at.q); weapon.scale.copy(at.s); bone(this.body, "Spine2").add(weapon); this.weapon = weapon; } catch { /* no back to hang it on */ }
    try { this.cloth = how === 2 ? makeCloth(this.body) : null; } catch { this.cloth = null; }
    // learn every pose once: turn each bone until it points where the pose says
    this.b = BONES.map((n) => bone(this.body, n)).filter(Boolean); const rest = this.b.map((o) => o.quaternion.clone()); this.q = {};
    for (const [k, P] of Object.entries(POSES)) { this.b.forEach((o, i) => o.quaternion.copy(rest[i])); this.body.updateMatrixWorld(true); for (const o of this.b) { const d = P[o.name.replace("mixamorig_", "")]; if (!d) continue; const q = o.getWorldQuaternion(Q()), cur = V(0, 1, 0).applyQuaternion(q), turn = Q().setFromUnitVectors(cur, V(...d).normalize()), pq = o.parent.getWorldQuaternion(Q()); o.quaternion.copy(pq.invert().multiply(turn.multiply(q))); o.updateMatrixWorld(true); } this.q[k] = this.b.map((o) => o.quaternion.clone()); }
    this.b.forEach((o, i) => o.quaternion.copy(this.q.seat[i])); this.body.traverse((o) => { if (o.isBone && /Hand(Index|Middle|Ring|Pinky)[123]$/.test(o.name)) o.rotation.x += 1.15; if (o.isBone && /HandThumb[23]$/.test(o.name)) o.rotation.x += 0.35; });
    this.body.updateMatrixWorld(true); this.hip = bone(this.body, "Hips").getWorldPosition(V()); this.w = { cast: 0, win: 0, hit: 0 }; this.lean = 0; this.look = 0; this.sp = ["Spine", "Spine1", "Spine2", "Head"].map((n) => bone(this.body, n)); this.t = Math.random() * 9;
  }
  sit(s) { this.root.position.set(-this.hip.x, s.y - this.hip.y, s.z - this.hip.z); }
  move(k, dt) {
    this.t += dt; const e = (a, b, r) => a + (b - a) * Math.min(1, dt * r), w = this.w; w.cast = e(w.cast, k.cheer > 0 && !k.finished ? 1 : 0, 12); w.win = e(w.win, k.finished && k.rank <= 3 ? 1 : 0, 6); w.hit = e(w.hit, k.spin > 0 || k.fall ? 1 : 0, 14);
    this.b.forEach((o, i) => { o.quaternion.copy(this.q.seat[i]); for (const n of ["cast", "win", "hit"]) if (w[n] > 0.01) o.quaternion.slerp(this.q[n][i], w[n]); });
    const to = k.drift ? k.drift * 0.24 + k.steer * 0.08 : k.steer * 0.15; this.lean = e(this.lean, to, 7); this.look = e(this.look, k.steer * 0.4 + (k.drift || 0) * 0.2, 6); const [a, b, c, h] = this.sp, buzz = Math.sin(this.t * 31) * 0.004 * Math.min(1, k.v / 30), nod = -k.squash * 0.35 + (k.air ? 0.08 : 0);
    if (a) { a.rotateZ(this.lean * 0.5); a.rotateX(buzz - nod * 0.4); } if (b) b.rotateZ(this.lean * 0.4); if (c) { c.rotateZ(this.lean * 0.2); c.rotateX(-nod * 0.4 + (w.win > 0.5 ? Math.sin(this.t * 9) * 0.06 : 0)); } if (h) { h.rotateY(-this.look); h.rotateX(-nod * 0.5); } this.root.updateMatrixWorld(true); this.cloth?.step(Math.min(dt, 0.03));
  }
  dispose() { this.own.forEach((m) => m.dispose()); this.root.removeFromParent(); }
}
