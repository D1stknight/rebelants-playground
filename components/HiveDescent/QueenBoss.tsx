// components/HiveDescent/QueenBoss.tsx — the Corrupted Queen of floor 10. Her own model, posed from code: she floats, swings her staff,
// grows wings of light at two thirds of her HP and burns red under one third.
import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { ArenaAnim } from "../arena/ArenaCharacter";
import { dressFighter, fighterUniforms } from "../arena/husk";

export const QUEEN_URL = "/models/queen/queen_web.glb";
const HEIGHT = 1.95;
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
type Pose = { r: number; ro: number; l: number; lo: number; el: number; lean: number; fwd: number; up: number };
const REST: Pose = { r: 0, ro: 0, l: 0, lo: 0, el: 0, lean: 0, fwd: 0, up: 0 };
const mk = (p: Partial<Pose>): Pose => ({ ...REST, ...p });
// [seconds, pose]: r / l = arms forward and up, ro / lo = out to the side, el = elbows, lean = forward, fwd = toward the player
const MOVES: Partial<Record<ArenaAnim, { hit: number; keys: [number, Pose][] }>> = {
  attack: { hit: 0.62, keys: [[0, REST], [0.42, mk({ r: -2.0, ro: 0.3, l: -0.4, lo: 0.4, lean: -0.16, fwd: 0.35, up: 0.22 })], [0.62, mk({ r: -0.55, l: 0.3, lo: 0.5, lean: 0.34, fwd: 1, up: -0.03 })], [0.9, mk({ r: -0.45, lean: 0.26, fwd: 0.95 })], [1.35, REST]] },
  trick: { hit: 0.5, keys: [[0, REST], [0.3, mk({ l: -0.9, lo: 1.1, lean: -0.1, up: 0.12 })], [0.5, mk({ l: -1.5, lo: 0.1, lean: 0.2, fwd: 0.6 })], [0.8, mk({ l: -1.4, lean: 0.15, fwd: 0.55 })], [1.2, REST]] },
  magic: { hit: 0.7, keys: [[0, REST], [0.5, mk({ r: -2.2, ro: 0.45, l: -2.1, lo: 0.5, lean: -0.2, up: 0.42 })], [0.7, mk({ r: -1.3, ro: 0.6, l: -1.3, lo: 0.7, lean: 0.22, up: 0.3 })], [1.05, mk({ r: -1.3, ro: 0.6, l: -1.3, lo: 0.7, lean: 0.18, up: 0.3 })], [1.5, REST]] },
  defend: { hit: 0.3, keys: [[0, REST], [0.35, mk({ r: -1.1, l: -1.2, lo: -0.1, el: -0.5, lean: -0.06, up: 0.2 })], [0.95, mk({ r: -1.1, l: -1.2, el: -0.5, up: 0.2 })], [1.3, REST]] },
  hit: { hit: 0.1, keys: [[0, REST], [0.1, mk({ r: 0.25, l: 0.3, lo: 0.4, lean: -0.32, fwd: -0.12 })], [0.5, REST]] },
  lose: { hit: 0.3, keys: [[0, REST], [0.3, mk({ r: -0.9, ro: 0.8, l: -0.9, lo: 0.9, lean: -0.45, up: 0.3 })], [1.2, mk({ r: 0.1, l: 0.1, lean: 0.75, up: -0.35 })], [9, mk({ r: 0.1, l: 0.1, lean: 0.8, up: -0.4 })]] },
};
function sample(keys: [number, Pose][], t: number): Pose {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[i + 1]; const k0 = Math.max(0, Math.min(1, (t - t0) / (t1 - t0))), k = k0 * k0 * (3 - 2 * k0); const o: any = {};
  for (const n of Object.keys(REST) as (keyof Pose)[]) o[n] = a[n] + (b[n] - a[n]) * k;
  return o;
}

const WING_V = "varying vec2 vU;uniform float uT,uS;void main(){vU=uv;vec3 p=position;float f=sin(uT*3.1+uv.x*1.6)*.32*uv.x;p.z+=f;p*=uS;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}";
const WING_F = "varying vec2 vU;uniform float uT,uA;uniform vec3 uC;float cell(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),h=fract(sin(vec2(dot(i+g,vec2(127.1,311.7)),dot(i+g,vec2(269.5,183.3))))*43758.5);float d=length(g+h-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}void main(){vec2 p=vU*2.-1.;float w=.95*pow(max(vU.x,0.001),.5)*pow(max(1.-vU.x,0.),.32);float e=w-abs(p.y);if(e<0.)discard;float v=smoothstep(.1,.0,cell(vU*vec2(9.,5.)));float rim=smoothstep(.09,.0,e);float g=.13+v*.55+rim*1.1+.12*sin(vU.x*14.-uT*3.);gl_FragColor=vec4(uC*g*1.7,uA*clamp(g,0.,1.));}";

/** her body, bones and wings, ready to be posed (also used by the finishing film, FinisherCinema) */
export function buildQueen(gltf: any) {
  const body = clone(gltf.scene) as THREE.Object3D, u = fighterUniforms(), tint = new THREE.Color("#ff2f8a"), rot = { value: 0.35 }; dressFighter(body, u, false, tint, rot);
  const bones: Record<string, THREE.Bone> = {}, rest: Record<string, { q: THREE.Quaternion; pw: THREE.Quaternion }> = {};
  body.updateMatrixWorld(true);
  body.traverse((o: any) => { if (o.isBone) { bones[o.name] = o; rest[o.name] = { q: o.quaternion.clone(), pw: o.parent.getWorldQuaternion(new THREE.Quaternion()) }; } });
  const box = new THREE.Box3();
  body.traverse((o: any) => { if (o.isSkinnedMesh) { o.skeleton.update(); o.computeBoundingBox(); box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
  if (box.isEmpty()) box.setFromObject(body);
  const h = box.max.y - box.min.y, s = HEIGHT / h, holder = new THREE.Group(); holder.scale.setScalar(s); body.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2); holder.add(body);
  const mats = [1, -1].map((side) => { const m = new THREE.ShaderMaterial({ vertexShader: WING_V, fragmentShader: WING_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: side > 0 ? 0 : 0.2 }, uS: { value: 0.001 }, uA: { value: 0 }, uC: { value: new THREE.Color("#ff5fae") } } }); return m; });
  const wings = new THREE.Group(); wings.position.set(0, HEIGHT * 0.62, -0.2);
  for (let i = 0; i < 4; i++) { const sd = i % 2 ? -1 : 1, low = i > 1; const g = new THREE.PlaneGeometry(low ? 1.0 : 1.55, low ? 0.5 : 0.72, 14, 4); g.translate(low ? 0.5 : 0.775, 0, 0); const w = new THREE.Mesh(g, mats[i % 2]); w.frustumCulled = false; w.rotation.set(0, sd > 0 ? 0.35 : Math.PI - 0.35, sd > 0 ? (low ? -0.35 : 0.5) : (low ? -0.35 : 0.5)); wings.add(w); }
  return { rot, tint, body, holder, bones, rest, u, wings, mats };
}

type Props = { anim: ArenaAnim; animKey: number; position: [number, number, number]; rotationY?: number; scale?: number; stage?: number; speedRef?: React.MutableRefObject<number>; flashKey?: number; dissolveAt?: number | null; impactMs?: Partial<Record<ArenaAnim, number>>; lungeTo?: [number, number, number] | null };

export default function QueenBoss({ anim, animKey, position, rotationY = 0, scale = 1, stage = 1, speedRef, flashKey = 0, dissolveAt = null, impactMs, lungeTo = null }: Props) {
  const gltf = useGLTF(QUEEN_URL, false, true) as any;
  const group = useRef<THREE.Group>(null), st = useRef({ t: 9, time: 0, anim: "idle" as ArenaAnim, rate: 1, wing: 0, rage: 0, to: null as null | [number, number, number] });
  const fig = useMemo(() => buildQueen(gltf), [gltf]);

  useEffect(() => { const s = st.current; s.anim = anim; if (anim === "idle") return; const m = MOVES[anim] || MOVES.attack!; s.t = 0; const imp = impactMs?.[anim]; s.rate = imp ? m.hit / (imp / 1000) : 1; s.to = lungeTo; }, [anim, animKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (flashKey > 0) fig.u.hit.value = 1; }, [flashKey, fig]);

  const q = useMemo(() => new THREE.Quaternion(), []), q2 = useMemo(() => new THREE.Quaternion(), []), pi = useMemo(() => new THREE.Quaternion(), []);
  const turn = (name: string, ax: number, az: number) => { const b = fig.bones[name], r = fig.rest[name]; if (!b) return; q.setFromAxisAngle(X, ax).multiply(q2.setFromAxisAngle(Z, az)); pi.copy(r.pw).invert(); b.quaternion.copy(pi).multiply(q).multiply(r.pw).multiply(r.q); };
  useFrame((_, raw) => {
    const s = st.current, g = group.current; if (!g) return; const dt = Math.min(raw, 0.05) * (speedRef ? speedRef.current : 1);
    s.time += dt; s.t += dt * (s.t < 1.6 ? s.rate : 1); fig.u.hit.value *= Math.exp(-raw * 10);
    const m = s.anim !== "idle" ? MOVES[s.anim] || MOVES.attack! : null, p = m ? sample(m.keys, s.t) : REST, T = s.time, dead = s.anim === "lose";
    const br = Math.sin(T * 1.7) * 0.03;
    turn("upperarmR", p.r + br, -p.ro); turn("upperarmL", p.l - br, p.lo); turn("forearmR", p.el, 0); turn("forearmL", p.el + p.l * 0.15, 0);
    turn("spine", p.lean * 0.55 + br * 0.6, Math.sin(T * 1.1) * 0.03); turn("head", 0.13 - p.lean * 0.3, Math.sin(T * 0.9) * 0.05);
    let x = position[0], z = position[2]; if (s.to && p.fwd) { const dx = s.to[0] - x, dz = s.to[2] - z, l = Math.hypot(dx, dz) || 1, go = Math.max(0, l - 1.5) * p.fwd; x += (dx / l) * go; z += (dz / l) * go; }
    g.position.set(x, position[1] + Math.max(0, 0.16 + Math.sin(T * 1.5) * 0.05 + p.up) , z); g.rotation.set(p.lean * 0.35, rotationY, 0); g.scale.setScalar(scale);
    s.wing += ((stage >= 2 && !dead ? 1 : 0) - s.wing) * (1 - Math.exp(-dt * 3)); s.rage += ((stage >= 3 ? 1 : 0) - s.rage) * (1 - Math.exp(-dt * 3));
    for (const w of fig.mats) { w.uniforms.uT.value += dt * (1 + s.rage * 1.6); w.uniforms.uS.value = Math.max(0.001, s.wing); w.uniforms.uA.value = s.wing * 0.85; w.uniforms.uC.value.setRGB(1, 0.36 - s.rage * 0.2, 0.68 - s.rage * 0.56); }
    fig.rot.value = 0.35 + s.wing * 0.25 + s.rage * 0.3; fig.tint.setRGB(1, 0.1 + s.rage * 0.12, 0.3 - s.rage * 0.27);
    fig.wings.visible = s.wing > 0.02;
    if (dissolveAt != null) { const d = Math.min(1, (performance.now() - dissolveAt) / 1300); fig.u.dis.value = d; g.visible = d < 1; }
  });
  return <group ref={group} position={position} rotation={[0, rotationY, 0]} scale={scale}><primitive object={fig.holder} /><primitive object={fig.wings} /><pointLight position={[0, 1.5, 0.9]} intensity={stage >= 3 ? 5 : 2.5} distance={3.5} color={stage >= 3 ? "#ff5a2a" : "#ff7fc0"} /></group>;
}
