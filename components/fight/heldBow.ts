// components/fight/heldBow.ts — a real bow for the fighters with recorded archery (the Buke): it follows the left hand,
// the string bends to the drawing hand and an arrow lies on it until `loose()`.
import * as THREE from "three";
import type { FxSystem } from "./fx";
import type { Fighter } from "./stage";
import { makeWeapon } from "./weapons";

export interface HeldBow { loose: () => void; drop: () => void }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** the bow is in the fighter's hands for `life` seconds, or until drop() or `alive` says no */
export function heldBow(fx: FxSystem, F: Fighter, life = 12, alive: () => boolean = () => true, glow?: string): HeldBow {
  const bow = makeWeapon("yumi", F.color), arrow = makeWeapon("arrow", glow || F.color), str = bow.userData.string as THREE.Line, ends = bow.userData.stringEnds as THREE.Vector3[];
  const dir = V(0, 0, 1), up = V(), side = V(), m = new THREE.Matrix4(), l = V(), r = V(), mid = V(); let off = false, loosed = false, back = 0, t = 0;
  const F0 = F.rig.model; bow.traverse((o) => { o.frustumCulled = false; }); arrow.traverse((o) => { o.frustumCulled = false; });
  str.position.set(0, 0, 0); bow.visible = arrow.visible = false; fx.group.add(bow, arrow);
  const bone = (n: string, out: THREE.Vector3) => { const b = F0.getObjectByName("mixamorig_" + n); return b ? b.getWorldPosition(out) : out.copy(F.rig.hand(n[0] === "L" ? "L" : "R")); };
  fx.add({
    update: (dt) => {
      t += dt; if (off || t > life || !alive()) return false; if (t < 0.1) return true;   // the clip needs a moment to take the hands over
      F0.updateMatrixWorld(true); bone("LeftHandMiddle1", l); bone("RightHandIndex2", r); const d = l.clone().sub(r); if (d.length() > 0.12) dir.lerp(d.normalize(), Math.min(1, dt * 18 + (t < 0.2 ? 1 : 0))).normalize();
      side.crossVectors(V(0, 1, 0), dir); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize(); up.crossVectors(dir, side).normalize(); m.makeBasis(side, up, dir);
      bow.visible = F0.visible; bow.position.copy(l); bow.quaternion.setFromRotationMatrix(m);
      bow.updateMatrixWorld(true); mid.copy(r); bow.worldToLocal(mid); if (loosed) back = Math.min(1, back + dt * 14); const rest = ends[0].clone().lerp(ends[1], 0.33); mid.z = Math.min(mid.z, rest.z); mid.lerp(rest, back);
      str.geometry.setFromPoints([ends[0], mid, ends[1]]);
      arrow.visible = F0.visible && !loosed; arrow.position.copy(r); arrow.quaternion.setFromUnitVectors(V(0, 1, 0), dir); return true;
    },
    dispose: () => { fx.group.remove(bow, arrow); [bow, arrow].forEach((g) => g.traverse((o: any) => { o.geometry?.dispose?.(); })); },
  });
  return { loose: () => { loosed = true; }, drop: () => { off = true; } };
}
