// components/SiegeWar/cloth.ts — swings loose cloth (capes, bandana tails). The Forge Rigger bakes cloth_flap_<k>_<s>
// bone chains; no clip moves them, so this spring does: same idea as the solver in Rebel Universe's village.
import * as THREE from "three";
type Seg = { b: THREE.Object3D; q0: THREE.Quaternion; ax: THREE.Vector3; len: number; tail: THREE.Vector3; prev: THREE.Vector3; cols: { b: THREE.Object3D; r: number }[]; cape: boolean };
export type Cloth = { step: (dt: number) => void; reset: () => void };
// a cape hangs from the chest: heavy, well damped, carried along whole, trailing from his smoothed speed (same numbers as the village)
const CAPE = { stiffness: 2.2, drag: 0.62, gravity: 0.5, maxSwing: 0.1, trail: 0.12 };
const BODY = ["Head", "Neck", "Spine2", "Spine1", "Spine", "Hips", "LeftArm", "RightArm"];
export function makeCloth(root: THREE.Object3D): Cloth | null {
  const chains: Record<string, THREE.Object3D[]> = {}, by: Record<string, THREE.Object3D> = {};
  root.updateWorldMatrix(true, true);
  root.traverse((o) => { by[o.name.replace(/^mixamorig[_:]?/, "")] = o; const m = /^cloth_flap_(\d+)_(\d+|end)$/.exec(o.name); if (m) (chains[m[1]] = chains[m[1]] || [])[m[2] === "end" ? 99 : +m[2]] = o; });
  const segs: Seg[] = [], a = new THREE.Vector3(), c = new THREE.Vector3(), sc = new THREE.Vector3();
  const scale = () => sc.setFromMatrixScale((by.Hips || root).matrixWorld).x || 1;
  const s0 = scale();
  for (const k in chains) { const l = chains[k].filter(Boolean), cape = /Spine2$/.test(l[0]?.parent?.name || "");
    for (let i = 0; i + 1 < l.length; i++) { const b = l[i], ch = l[i + 1], len = ch.position.length(); if (len < 1e-6) continue;
      b.getWorldPosition(a); ch.getWorldPosition(c);
      const cols = (cape ? ["Spine2"] : BODY).map((n) => by[n]).filter(Boolean).map((q) => { const w = q.getWorldPosition(new THREE.Vector3()); return { b: q, r: (0.94 * Math.min(w.distanceTo(a), w.distanceTo(c))) / s0 }; });
      segs.push({ b, q0: b.quaternion.clone(), ax: ch.position.clone().divideScalar(len), len, tail: c.clone(), prev: c.clone(), cols, cape }); } }
  if (!segs.length) return null;
  const head = new THREE.Vector3(), rest = new THREE.Vector3(), nx = new THREE.Vector3(), d = new THREE.Vector3(), d0 = new THREE.Vector3(), w = new THREE.Vector3(), qp = new THREE.Quaternion(), dq = new THREE.Quaternion(), ax = new THREE.Vector3();
  let fresh = true, acc = 0; const chest = segs.some((g) => g.cape) ? by.Spine2 : null, at = new THREE.Vector3(), was = new THREE.Vector3(), move = new THREE.Vector3(), speed = new THREE.Vector3();
  const one = (dt: number, first: boolean) => { const S = scale(), H = by.Hips ? S : 1;
    for (const g of segs) {
      g.b.quaternion.copy(g.q0); g.b.updateWorldMatrix(false, false); head.setFromMatrixPosition(g.b.matrixWorld);
      rest.copy(g.ax).multiplyScalar(g.len).applyMatrix4(g.b.matrixWorld); const L = rest.distanceTo(head);
      if (fresh || g.tail.distanceToSquared(rest) > 9 * L * L) { g.tail.copy(rest); g.prev.copy(rest); }
      if (g.cape) { if (first) { g.tail.add(move); g.prev.add(move); }
        nx.copy(g.tail).addScaledVector(d.subVectors(g.tail, g.prev), 1 - CAPE.drag).addScaledVector(speed, -CAPE.trail * dt).addScaledVector(d.subVectors(rest, g.tail), Math.min(1, CAPE.stiffness * dt * 4)); nx.y -= CAPE.gravity * dt * dt * S; }
      else { nx.copy(g.tail).addScaledVector(d.subVectors(g.tail, g.prev), 0.84).addScaledVector(d.subVectors(rest, g.tail), Math.min(1, 5 * dt)); nx.y -= 5.5 * L * 6 * dt * dt; }
      const lim = g.cape ? CAPE.maxSwing : 0.95;
      const fit = () => { d.subVectors(nx, head); if (d.lengthSq() < 1e-12) d.subVectors(rest, head); nx.copy(head).add(d.setLength(L)); }; fit();
      d0.subVectors(rest, head).normalize(); d.subVectors(nx, head).normalize(); const an = d0.angleTo(d);
      if (an > lim) { ax.crossVectors(d0, d).normalize(); nx.copy(d0).applyAxisAngle(ax, lim).multiplyScalar(L).add(head); }
      for (const o of g.cols) { w.setFromMatrixPosition(o.b.matrixWorld); const r = o.r * H; d.subVectors(nx, w); const l = d.length(); if (l < r && l > 1e-6) { nx.copy(w).addScaledVector(d, r / l); fit(); } }
      g.prev.copy(g.tail); g.tail.copy(nx);
      // turn the bone (in its parent's space) so its child points at the tail
      g.b.parent!.matrixWorld.decompose(w, qp, sc); qp.invert(); d.subVectors(nx, head).normalize().applyQuaternion(qp); d0.copy(g.ax).applyQuaternion(g.q0).normalize();
      g.b.quaternion.copy(dq.setFromUnitVectors(d0, d)).multiply(g.q0); g.b.updateWorldMatrix(false, false);
    } fresh = false; };
  return { reset: () => { fresh = true; }, step: (dt) => { acc = Math.min(acc + dt, 0.05); if (acc < 1 / 61 && !fresh) return; root.updateWorldMatrix(true, true);
    if (chest) { at.setFromMatrixPosition(chest.matrixWorld); if (fresh) was.copy(at); move.subVectors(at, was); was.copy(at); const el = Math.max(1, Math.round(acc * 60)) / 60; speed.lerp(d.copy(move).divideScalar(el), 1 - Math.exp(-el * 5)); }
    let first = true; do { one(1 / 60, first); first = false; acc -= 1 / 60; } while (acc >= 1 / 61); acc = Math.max(0, acc); } };
}
