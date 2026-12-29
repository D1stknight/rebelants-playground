// @ts-nocheck
// components/arena/powerUp.ts — the power-up: no recorded move looks like it, so it is posed here, on the fighter's own skeleton.
// He draws himself together, fists crossed in front of him, then throws it open: a deep wide stance, chest out, forearms up, both
// fists clenched, and stands there shaking with the strain while it burns out of him. His weapon hangs on his back meanwhile.
import * as THREE from "three";
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = (a) => V(a[0], a[1], a[2]).normalize();

// directions of the limbs of his left side (x: outwards, y: up, z: ahead); the right side is the mirror image
// lean/chest/head: bent forward (+) or thrown back (-), radians
const READY = { lean: 0.06, chest: 0, head: 0, thigh: [0.2, -0.95, 0.2], shin: [0.06, -0.97, -0.2], arm: [0.42, -0.85, 0.05], fore: [0.1, -0.5, 0.75], toe: 0.3 };
const GATHER = { lean: 0.5, chest: 0.35, head: 0.3, thigh: [0.5, -0.56, 0.66], shin: [0.06, -0.84, -0.54], arm: [0.34, -0.7, 0.5], fore: [-0.66, 0.5, 0.56], toe: 0.5 };
const OPEN = { lean: 0.14, chest: -0.34, head: -0.4, thigh: [0.76, -0.52, 0.44], shin: [0.1, -0.92, -0.36], arm: [0.72, -0.68, -0.12], fore: [0.24, 0.64, 0.7], toe: 0.7 };
const STRAIN = { lean: 0.36, chest: -0.05, head: 0.02, thigh: [0.76, -0.46, 0.5], shin: [0.08, -0.9, -0.42], arm: [0.66, -0.75, 0.08], fore: [0.12, 0.56, 0.8], toe: 0.7 };
const ROAR = { ...OPEN, chest: -0.42, head: -0.5, arm: [0.78, -0.6, -0.2], fore: [0.2, 0.72, 0.62] };
/** second, pose, how hard he shakes on the way to it */
const PLAN = [[0, READY, 0], [0.24, GATHER, 0], [0.36, GATHER, 0.7], [0.46, OPEN, 0.4], [0.85, STRAIN, 1], [1.15, ROAR, 1], [1.55, STRAIN, 1], [1.75, READY, 0]];
export const POWER_UP = "power_up", POWER_UP_END = 1.62;

const clips = new WeakMap();
/** scene: a body that is not animated (its rest pose is measured); fists: a clip in which both hands are closed */
export function powerUp(scene, fists) {
  let clip = clips.get(scene); if (clip) return clip;
  const B = {}, rest = {}; scene.traverse((o) => { if (o.isBone && o.name.startsWith("mixamorig_")) { B[o.name.slice(10)] = o; rest[o.name.slice(10)] = [o.position.clone(), o.quaternion.clone()]; } });
  scene.updateMatrixWorld(true);
  const at = (n) => B[n].getWorldPosition(V()), wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
  const names = Object.keys(B), hip0 = at("Hips"), leg = at("LeftUpLeg").y - at("LeftFoot").y, foot0 = { Left: wq(B.LeftFoot), Right: wq(B.RightFoot) }, floor = at("LeftFoot").y, armQ = { Left: wq(B.LeftArm), Right: wq(B.RightArm) };
  // the closed hands, from a recorded frame
  const shut = {}; if (fists) for (const t of fists.tracks) { const m = /mixamorig_((?:Left|Right)Hand(?:Index|Middle|Ring|Pinky|Thumb)\d)\.quaternion$/.exec(t.name); if (m) shut[m[1]] = new THREE.Quaternion().fromArray(t.values, 0); }
  // clenched: further than a hand closes round a hilt
  for (const n in shut) if (!/Thumb/.test(n) && rest[n]) { const r = rest[n][1], d = r.clone().invert().multiply(shut[n]), a = 2 * Math.acos(Math.min(1, Math.abs(d.w))); if (a > 0.2) { const ax = V(d.x, d.y, d.z).multiplyScalar(d.w < 0 ? -1 : 1).normalize(); shut[n].multiply(new THREE.Quaternion().setFromAxisAngle(ax, 0.38)); } }
  const turn = (n, q) => { const o = B[n]; if (!o) return; o.parent.updateWorldMatrix(true, false); const pw = wq(o.parent), w = q.clone().multiply(pw.clone().multiply(o.quaternion)); o.quaternion.copy(pw.invert().multiply(w)); o.updateMatrixWorld(true); };
  const aim = (n, child, d) => turn(n, new THREE.Quaternion().setFromUnitVectors(at(child).sub(at(n)).normalize(), D(d)));
  // fists like in a biceps curl: the closed fingers look at his own face, the thumbs outwards. Measured on the hand itself; the
  // forearm takes most of the turn, the wrist the rest
  const curl = (s, x) => { const h = at(s + "Hand"), d = h.clone().sub(at(s + "ForeArm")).normalize(), flat = (v) => v.addScaledVector(d, -v.dot(d)).normalize();
    const palm = flat(at(s + "HandMiddle3").sub(at(s + "HandMiddle1"))), want = flat(at("Head").sub(h));
    const a = Math.atan2(V().crossVectors(palm, want).dot(d), palm.dot(want));
    turn(s + "ForeArm", new THREE.Quaternion().setFromAxisAngle(d, a * 0.6)); turn(s + "Hand", new THREE.Quaternion().setFromAxisAngle(d, a * 0.4)); };
  // an elbow only bends one way (ahead, when the arms are stretched out): the upper arm rolls until that way is where the forearm goes
  const roll = (s, d, f) => { const was = armQ[s].clone().invert(), n = V(0, 0, 1).applyQuaternion(wq(B[s + "Arm"]).multiply(was)), flat = (v) => v.addScaledVector(d, -v.dot(d)).normalize(), u = flat(n), w = flat(f.clone()); turn(s + "Arm", new THREE.Quaternion().setFromAxisAngle(d, Math.atan2(V().crossVectors(u, w).dot(d), u.dot(w)) * 0.75)); };
  const X = V(1, 0, 0), Y = V(0, 1, 0), pitch = (n, a) => turn(n, new THREE.Quaternion().setFromAxisAngle(X, a));
  const pose = (p, j) => {
    for (const n of names) { B[n].position.copy(rest[n][0]); B[n].quaternion.copy(rest[n][1]); } for (const n in shut) B[n]?.quaternion.copy(shut[n]); scene.updateMatrixWorld(true);
    pitch("Hips", p.lean * 0.5); pitch("Spine", p.lean * 0.5 + p.chest * 0.3); pitch("Spine1", p.chest * 0.35); pitch("Spine2", p.chest * 0.35 + j(1) * 0.02); pitch("Neck", p.head * 0.4 - p.chest * 0.4); pitch("Head", p.head * 0.6 - p.chest * 0.3 - p.lean * 0.6 + j(2) * 0.03);
    for (const [s, x] of [["Left", 1], ["Right", -1]]) { const m = (d, a = 0) => [d[0] * x + j(3 + x) * a, d[1] + j(5 + x) * a, d[2]];
      aim(s + "UpLeg", s + "Leg", m(p.thigh)); aim(s + "Leg", s + "Foot", m(p.shin));
      const f = B[s + "Foot"]; f.quaternion.copy(wq(f.parent).invert().multiply(new THREE.Quaternion().setFromAxisAngle(Y, p.toe * x).multiply(foot0[s]))); f.updateMatrixWorld(true);
      aim(s + "Arm", s + "ForeArm", m(p.arm, 0.025)); if (p !== READY) roll(s, D(p.arm.map((q, i) => (i ? q : q * x))), D(p.fore.map((q, i) => (i ? q : q * x)))); aim(s + "ForeArm", s + "Hand", m(p.fore, 0.04)); if (p !== READY) curl(s, x); }
    // both feet stand on the floor: the hips come down as far as the legs are bent
    const low = Math.min(at("LeftFoot").y, at("RightFoot").y), h = V(hip0.x, hip0.y - (low - floor), hip0.z - p.lean * leg * 0.12); B.Hips.parent.worldToLocal(h); B.Hips.position.copy(h);
  };
  const T = [], K = Object.fromEntries(names.map((n) => [n, []])), H = [], qa = {}, ha = V(), end = PLAN[PLAN.length - 1][0], N = Math.round(end * 40);
  // every key pose once, then the way from one to the next: quick out of the crouch, slow under strain
  const still = PLAN.map(([, p]) => { pose(p, () => 0); return [B.Hips.position.clone(), Object.fromEntries(names.map((n) => [n, B[n].quaternion.clone()]))]; });
  for (let i = 0; i <= N; i++) { const t = (i / N) * end; let k = 0; while (k < PLAN.length - 2 && t >= PLAN[k + 1][0]) k++; const [t0] = PLAN[k], [t1, , sh] = PLAN[k + 1]; let e = (t - t0) / (t1 - t0); e = k === 2 ? 1 - Math.pow(1 - e, 3) : e * e * (3 - 2 * e);
    T.push(t); ha.lerpVectors(still[k][0], still[k + 1][0], e); H.push(ha.x, ha.y, ha.z);
    const j = (n, a) => Math.sin(i * 2.6 + n * 1.9) * a * sh;
    names.forEach((n, z) => { const q = (qa[n] ||= new THREE.Quaternion()).slerpQuaternions(still[k][1][n], still[k + 1][1][n], e); const a = /^(Left|Right)(Arm|ForeArm)$/.test(n) ? 0.045 : /^(Spine2|Head)$/.test(n) ? 0.022 : 0; if (a && sh) q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(j(z, a), 0, j(z + 3, a)))); K[n].push(q.x, q.y, q.z, q.w); }); }
  for (const n of names) { B[n].position.copy(rest[n][0]); B[n].quaternion.copy(rest[n][1]); } scene.updateMatrixWorld(true);
  clip = new THREE.AnimationClip(POWER_UP, end, [new THREE.VectorKeyframeTrack("mixamorig_Hips.position", T, H), ...names.map((n) => new THREE.QuaternionKeyframeTrack(`mixamorig_${n}.quaternion`, T, K[n]))]);
  clips.set(scene, clip); return clip;
}
