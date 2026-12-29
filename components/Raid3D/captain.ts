// @ts-nocheck
// components/Raid3D/captain.ts — a Rebel in full detail among the soldiers: the raid's captain and any other Rebels the
// player brings (their own forged ones, or the faction's champion). It plays whatever clip its unit is on, like the army does.
// He carries his own weapon in both hands; before he bows or cheers he puts it on his back.
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { learnGrip, learnLeft, LeftGrip, mend, EdgeRoll, holdSword, bone, normSword, slim } from "../SiegeWar/rig";
import { backPlace } from "../SiegeWar/back";
import { CLIPS } from "./army";
import { makeCloth } from "../SiegeWar/cloth";

const LOOP = new Set(["run", "idle", "walk", "rest", "ease"]), S1 = 0.1, S2 = 0.92, SP = 1.35, E = (k) => k * k * (3 - 2 * k);
/** an own Rebel's Forge weapon: the drawn blade for his hand, the sheathed one (with its scabbard) for his back */
export async function forgeArm(id, load) {
  const u = `/siege-war/m/${id}_`, [d, b] = await Promise.all([load(u + "drawn.glb"), load(u + "back.glb").catch(() => null)]), arm = slim(normSword(d, 1.02));
  arm.userData = { len: 1.02, base: 0.2 }; if (b) try { arm.cased = normSword(b, 1.02); } catch { /* the bare blade on his back, then */ } return arm;
}
export class Captain {
  /** more: further clips, name: clip (Bounty Hunters) */
  /** weapon: grip at 0, blade along +Y (SiegeWar/arms.ts or normSword) · free: his left hand carries something else */
  constructor(scene, gltf, clips, weapon, shadow, free, more) {
    const own = gltf.animations.find((c) => c.name === "sword_sheathe"), all = own && !clips.some((c) => c.name === "sword_sheathe") ? [...clips, own] : clips;
    mend(all); const by = Object.fromEntries(all.map((c) => [c.name, c])); this.root = new THREE.Group(); this.body = clone(gltf.scene); this.root.add(this.body); this.body.updateMatrixWorld(true);
    this.binds = {}; this.body.traverse((o) => { if (o.isBone) this.binds[o.name] = o.matrixWorld.clone(); }); this.cloth = makeCloth(this.body);
    this.own = []; this.body.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = shadow; o.receiveShadow = shadow; const m = (o.material = o.material.clone()); this.own.push(m); if (m.roughness !== undefined) { m.roughness = Math.max(m.roughness, 0.5); m.envMapIntensity = 0.8; } });
    const grip = learnGrip(gltf.scene, [by.sword_idle, by.sword_combo].filter(Boolean)); let left = null; if (!free) try { left = learnLeft(gltf.scene, grip); } catch { /* one hand holds it */ }
    weapon.traverse((o) => { o.frustumCulled = false; o.castShadow = shadow; }); const cased = weapon.cased; cased?.traverse((o) => { o.frustumCulled = false; o.castShadow = shadow; }); const at = backPlace(gltf.scene, cased || weapon); this.at = at;
    this.edge = new EdgeRoll(gltf.scene, grip, weapon); this.sw = this.edge.o; const held = holdSword(this.body, this.sw, grip), pole = (this.sw.userData.base ?? 0.2) > 0.5; this.pole = pole; this.span = pole ? [-0.34, -0.2] : [-0.142, -0.092];
    this.hands = left ? new LeftGrip(this.body, left, this.sw, held, ...this.span) : null;
    this.back = cased ? new EdgeRoll(gltf.scene, grip, cased).o : this.sw.clone(); this.back.visible = false; this.back.position.copy(at.p); this.back.quaternion.copy(at.q); this.back.scale.copy(at.s); this.back.children[0].rotation.y = 0; bone(this.body, "Spine2").add(this.back); this.hung = 0; this.from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), r: 0 };
    this.mx = new THREE.AnimationMixer(this.body); this.acts = {}; const add = (k, c) => { const a = this.mx.clipAction(k === "rest" || k === "ease" ? Object.assign(c.clone(), { name: c.name }) : c); a.play(); a.setEffectiveWeight(0); a.paused = true; this.acts[k] = a; };
    for (const [k, n] of Object.entries({ ...CLIPS, ...more })) if (by[n]) add(k, by[n]); if (by.sword_sheathe) add("sheathe", by.sword_sheathe);
    this.cur = null; this.old = null; this.w = 1; this.vel = new THREE.Vector3(); this.was = null; scene.add(this.root);
  }
  /** the battle is over and his hands are wanted: the weapon goes on his back */
  tuck() { if (this.hung || this.put != null) return; if (this.acts.sheathe) this.put = S1; else this.hang(); }
  hang() { this.put = null; this.hung = 0.001; const m = this.back.parent.matrixWorld.clone().invert().multiply(this.sw.matrixWorld); m.decompose(this.from.p, this.from.q, new THREE.Vector3()); let r = this.edge.in.rotation.y % 6.2832; if (r > Math.PI) r -= 6.2832; if (r < -Math.PI) r += 6.2832; this.from.r = r; this.sw.visible = false; this.back.visible = true; }
  /** the pose for second t of a clip; a change of clip blends over about a tenth of a second */
  pose(clip, t, dt, p, yaw, k) {
    this.hands?.undo(); let slow = 0.13; if (this.put != null) { this.put += dt * SP; clip = "sheathe"; t = this.put; slow = 0.22; } else if (this.hung) slow = 0.25;
    const a = this.acts[clip] || this.acts.idle; if (a !== this.cur) { this.old?.setEffectiveWeight(0); this.old = this.cur; this.cur = a; this.w = this.old ? 0 : 1; }
    this.w = Math.min(1, this.w + dt / slow); const w = E(this.w), d = a.getClip().duration; a.time = LOOP.has(clip) ? ((t % d) + d) % d : Math.max(0, Math.min(d - 0.001, t)); a.setEffectiveWeight(w); if (this.old) this.old.setEffectiveWeight(1 - w); this.mx.update(0); const name = a.getClip().name; this.edge.step(a.getClip(), a.time, dt);
    if (!this.was) this.was = p.clone(); if (dt > 0) this.vel.copy(p).sub(this.was).divideScalar(dt); this.was.copy(p);
    this.root.position.copy(p); this.root.rotation.y = yaw; this.root.scale.setScalar(k); this.root.updateMatrixWorld(true);
    if (this.put != null && this.put >= (this.pole ? 0.3 : S2)) this.hang();
    if (this.hung && this.hung < 1) { this.hung = Math.min(1, this.hung + dt / (this.pole ? 0.42 : 0.26)); const e = E(this.hung), f = this.from; this.back.position.lerpVectors(f.p, this.at.p, e); this.back.quaternion.slerpQuaternions(f.q, this.at.q, e); this.back.children[0].rotation.y = f.r * (1 - e); }
    this.hands?.apply(dt, !this.hung && /^sword_/.test(name), this.span[0], this.span[1], name === "sword_idle", !this.hung);
    this.cloth?.step(dt); this.root.updateMatrixWorld(true);
  }
  /** where something strapped to a bone is (off = metres from the bone while standing with arms out) */
  strap(b, off, out) { const n = "mixamorig_" + b, o = bone(this.body, b), B = this.binds[n]; const p = new THREE.Vector3().setFromMatrixPosition(B).add(off); return out.copy(o.matrixWorld).multiply(B.clone().invert()).multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)); }
  head(out) { return bone(this.body, "Head").getWorldPosition(out); }
  dispose() { this.mx.stopAllAction(); this.mx.uncacheRoot(this.body); this.root.removeFromParent(); this.own.forEach((m) => m.dispose()); }
}
