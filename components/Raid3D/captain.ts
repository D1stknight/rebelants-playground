// @ts-nocheck
// components/Raid3D/captain.ts — a Rebel in full detail among the soldiers: the raid's captain and any other Rebels the
// player brings (their own forged ones, or the faction's champion). It plays whatever clip its unit is on, like the army does.
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { learnGrip, mend, EdgeRoll, holdSword, normSword, bone } from "../SiegeWar/rig";
import { CLIPS } from "./army";
import { makeCloth } from "../SiegeWar/cloth";

const LOOP = new Set(["run", "idle", "walk", "rest"]);
export class Captain {
  constructor(scene, gltf, clips, swordGltf, shadow) {
    mend(clips); const by = Object.fromEntries(clips.map((c) => [c.name, c])); this.root = new THREE.Group(); this.body = clone(gltf.scene); this.root.add(this.body); this.body.updateMatrixWorld(true);
    this.binds = {}; this.body.traverse((o) => { if (o.isBone) this.binds[o.name] = o.matrixWorld.clone(); }); this.pos0 = this.body.position.clone(); this.cloth = makeCloth(this.body);
    this.own = []; this.body.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = shadow; o.receiveShadow = shadow; const m = (o.material = o.material.clone()); this.own.push(m); if (m.roughness !== undefined) { m.roughness = Math.max(m.roughness, 0.5); m.envMapIntensity = 0.8; } });
    const grip = learnGrip(this.body, [by.sword_idle, by.sword_combo].filter(Boolean)); const sw = normSword(swordGltf, 1.05).clone(); sw.frustumCulled = false; sw.castShadow = shadow; this.edge = new EdgeRoll(gltf.scene, grip, sw); this.sw = this.edge.o; holdSword(this.body, this.sw, grip);
    this.mx = new THREE.AnimationMixer(this.body); this.acts = {}; for (const [k, n] of Object.entries(CLIPS)) if (by[n]) { const a = this.mx.clipAction(by[n]); a.play(); a.setEffectiveWeight(0); a.paused = true; this.acts[k] = a; }
    this.cur = null; this.old = null; this.w = 1; scene.add(this.root);
  }
  /** the pose for second t of a clip; a change of clip blends over about a tenth of a second */
  pose(clip, t, dt, p, yaw, k) {
    const a = this.acts[clip] || this.acts.idle; if (a !== this.cur) { this.old?.setEffectiveWeight(0); this.old = this.cur; this.cur = a; this.w = this.old ? 0 : 1; }
    this.w = Math.min(1, this.w + dt / 0.13); const d = a.getClip().duration; a.time = LOOP.has(clip) ? ((t % d) + d) % d : Math.max(0, Math.min(d - 0.001, t)); a.setEffectiveWeight(this.w); if (this.old) this.old.setEffectiveWeight(1 - this.w); this.mx.update(0); this.edge.step(this.cur.getClip(), this.cur.time, dt);
    this.root.position.copy(p); this.root.rotation.y = yaw; this.root.scale.setScalar(k); this.cloth?.step(dt); this.root.updateMatrixWorld(true); this.sw.visible = !/^(bow|nod|no|look|clap)$/.test(clip);
  }
  /** where something strapped to a bone is (off = metres from the bone while standing with arms out) */
  strap(b, off, out) { const n = "mixamorig_" + b, o = bone(this.body, b), B = this.binds[n]; const p = new THREE.Vector3().setFromMatrixPosition(B).add(off); return out.copy(o.matrixWorld).multiply(B.clone().invert()).multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)); }
  head(out) { return bone(this.body, "Head").getWorldPosition(out); }
  dispose() { this.mx.stopAllAction(); this.mx.uncacheRoot(this.body); this.root.removeFromParent(); this.own.forEach((m) => m.dispose()); }
}
