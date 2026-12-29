// @ts-nocheck
// components/SiegeWar/back.ts — where a fighter's weapon hangs when his hands are free: flat against his back, the hilt over the
// right shoulder, the blade down to the left hip, its edge up; a spear or a staff the other way round, its head in the air. Measured on the standing body, so it fits every one of them.
import * as THREE from "three";
import { bone } from "./rig";
const V = () => new THREE.Vector3();
/** its lowest and highest point along the handle */
const boxOf = (w) => { const c = w.clone(); c.position.set(0, 0, 0); c.quaternion.identity(); c.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(c); return [b.min.y, b.max.y]; };
/** the weapon's place in the space of Spine2. body: a copy that has not been animated yet; weapon: grip at 0, blade along +Y, edge +X, metres */
export function backPlace(body, weapon) {
  body.updateMatrixWorld(true); const sp = bone(body, "Spine2"), at = (n) => bone(body, n).getWorldPosition(V()), P = at("Spine2"), ls = at("LeftArm"), rs = at("RightArm"), left = ls.clone().sub(rs).setY(0).normalize(), up = new THREE.Vector3(0, 1, 0), back = V().crossVectors(left, up).negate().normalize();
  const toe = at("LeftToeBase").sub(at("LeftFoot")); if (toe.dot(back) > 0) back.negate();
  // how far the back (with whatever he wears on it) stands out along the line the weapon takes
  const [lo, hi] = boxOf(weapon), pole = lo < -0.5;
  const Y = left.clone().multiplyScalar(0.5).addScaledVector(up, -0.866).normalize().multiplyScalar(pole ? -1 : 1), X = V().crossVectors(Y, back).normalize(), d = V(), deep = [];
  body.traverse((o) => { if (!o.isSkinnedMesh) return; const n = o.geometry.attributes.position.count, st = Math.max(1, n / 7000 | 0); for (let i = 0; i < n; i += st) { o.getVertexPosition(i, d).applyMatrix4(o.matrixWorld).sub(P); const a = d.dot(Y); if (Math.abs(d.dot(X)) < 0.05 && a > -0.2 && a < 0.35) deep.push(d.dot(back)); } });
  deep.sort((a, b) => a - b); const depth = deep.length ? deep[deep.length * 0.97 | 0] : 0.14;
  let g = pole ? -(lo + hi) / 2 : -0.27; // where the grip sits on that line, from the middle of the back
  const low = 0.22 - P.y, tip = (g + (pole ? lo : hi)) * Y.y; if (tip < low) g += (low - tip) / Y.y;
  const p = P.clone().addScaledVector(back, depth + 0.02).addScaledVector(Y, g), m = new THREE.Matrix4().makeBasis(X, Y, V().crossVectors(X, Y)).setPosition(p).premultiply(sp.matrixWorld.clone().invert());
  const r = { p: V(), q: new THREE.Quaternion(), s: V() }; m.decompose(r.p, r.q, r.s); return r;
}
