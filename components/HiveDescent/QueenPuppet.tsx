// components/HiveDescent/QueenPuppet.tsx
// The Corrupted Queen in a finishing film. The fight engine only knows bodies with the fighters' skeleton, so an unseen soldier takes
// the blows and she copies him: her waist follows his, her spine, head and arms point where his do. Her surface joins his, so
// everything the engine does to him (burning, freezing, turning to gold, fading) happens to her.
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import type { FightStage } from "../fight/stage";
import { buildQueen, QUEEN_URL } from "./QueenBoss";

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), UNSEEN = 30, SIZE = 1.2, WAIST = 1.02;
const bone = (o: THREE.Object3D, n: string) => o.getObjectByName("mixamorig_" + n) || o.getObjectByName("mixamorig" + n);
export default function QueenPuppet({ stage }: { stage: FightStage }) {
  const gltf = useGLTF(QUEEN_URL, false, true) as any, fig = useMemo(() => buildQueen(gltf), [gltf]), holder = useRef<THREE.Group>(null), st = useRef<any>({ rig: null });
  const rest = useMemo(() => { // which way her own arms point when she stands still
    fig.holder.updateMatrixWorld(true); const at = (n: string) => fig.bones[n]?.getWorldPosition(V()) || V(), dir = (a: string, b: string) => at(b).sub(at(a)).normalize();
    return { upperarmL: dir("upperarmL", "forearmL"), upperarmR: dir("upperarmR", "forearmR"), forearmL: dir("forearmL", "handL"), forearmR: dir("forearmR", "handR"), wq: Object.fromEntries(Object.entries(fig.bones).map(([k, b]) => [k, b.getWorldQuaternion(Q())])) as Record<string, THREE.Quaternion> };
  }, [fig]);
  useEffect(() => { fig.tint.setRGB(1, 0.22, 0.03); fig.rot.value = 0.85; for (const m of fig.mats) { m.uniforms.uS.value = 1; m.uniforms.uA.value = 0.8; m.uniforms.uC.value.setRGB(1, 0.16, 0.12); } }, [fig]);
  useFrame((_, dt) => {
    const D = stage.f.enemy, g = holder.current, s = st.current; if (!D || !g) return; const rig: any = D.rig, model = rig.model as THREE.Object3D;
    if (s.rig !== rig) {
      s.rig = rig; const mats: any[] = []; fig.body.traverse((o: any) => { if (o.isMesh) mats.push(o.material); });
      for (const m of mats) { m.userData.base = { color: m.color.clone(), emissive: m.emissive.clone(), ei: m.emissiveIntensity }; if (!rig.mats.includes(m)) rig.mats.push(m); }
      s.b = Object.fromEntries(["Hips", "Spine2", "Head", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand"].map((n) => [n, bone(model, n)]));
    }
    model.traverse((o: any) => { if (o.isMesh && !o.layers.isEnabled(UNSEEN)) o.layers.set(UNSEEN); }); D.mo?.sword.traverse((o: any) => o.layers.set(UNSEEN));
    const b = s.b; if (!b.Hips) return; model.updateWorldMatrix(true, true);
    const at = (n: string) => b[n].getWorldPosition(V()), hips = at("Hips"), up = at("Spine2").sub(hips).normalize(), right = at("RightArm").sub(at("LeftArm")).normalize();
    // the body's own axes: up the spine, across the shoulders. His left is at +x when he looks along +z, as hers
    const x = right.negate().addScaledVector(up, -right.dot(up)).normalize(); x.addScaledVector(up, -x.dot(up)).normalize(); const z = V().crossVectors(x, up).normalize();
    const q = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z)), inv = q.clone().invert();
    g.quaternion.copy(q); g.position.copy(hips).sub(V().set(0, WAIST * SIZE, 0).applyQuaternion(q)); if (up.y > 0.8 && g.position.y < 0.1) g.position.y = 0.1; g.scale.setScalar(SIZE); g.visible = model.visible && rig.visible;
    // each joint turned so that her arm points where his does
    const now: Record<string, THREE.Quaternion> = {}, set = (n: string, parent: string | null, turn: THREE.Quaternion) => { const k = fig.bones[n]; if (!k) return; const w = turn.clone().multiply(rest.wq[n]), pw = parent ? now[parent] : null; now[n] = w; k.quaternion.copy((pw || fig.rest[n].pw).clone().invert().multiply(w)); };
    const dir = (p: string, c: string) => at(c).sub(at(p)).normalize().applyQuaternion(inv);
    set("spine", null, Q()); const look = V().set(0, 1, 0).applyQuaternion(b.Head.getWorldQuaternion(Q())).applyQuaternion(inv); set("head", "spine", Q().slerp(Q().setFromUnitVectors(V().set(0, 1, 0), look.normalize()), 0.7));
    for (const [side, S] of [["L", "Left"], ["R", "Right"]] as const) { const a = dir(S + "Arm", S + "ForeArm"), f = dir(S + "ForeArm", S + "Hand"); set("upperarm" + side, "spine", Q().setFromUnitVectors((rest as any)["upperarm" + side], a)); set("forearm" + side, "upperarm" + side, Q().setFromUnitVectors((rest as any)["forearm" + side], f)); }
    for (const m of fig.mats) m.uniforms.uT.value += dt * 2 * stage.timeScale; const op = (rig.mats[0]?.opacity ?? 1) as number; fig.wings.visible = g.visible && D.look !== "stone" && D.look !== "ice" && D.look !== "gold" && op > 0.5 && (rig.mats[0]?.userData.burn?.k?.value ?? 0) < 0.12;
  });
  return <group ref={holder}><primitive object={fig.holder} /><group scale={0.85} position={[0, 0.17, 0]}><primitive object={fig.wings} /></group></group>;
}
