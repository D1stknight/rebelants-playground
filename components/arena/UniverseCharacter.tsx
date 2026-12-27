// @ts-nocheck
// components/arena/UniverseCharacter.tsx
// A Rebel Universe fighter in a shared r3f scene: recorded sword moves, real gloves, a blade that leaves a trail.
// Same props as ArenaCharacter, plus lungeTo (the fighter closes in to strike, then steps back).
import { makeCloth } from "../SiegeWar/cloth";
import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { ArenaAnim, ArenaCharacterProps } from "./ArenaCharacter";
import { learnGrip, normSword, holdSword, learnLeft, LeftGrip, EdgeRoll, slim } from "../SiegeWar/rig";
import { Trail } from "../SiegeWar/fx";
import { CHAMPS, KITS } from "../SiegeWar/kits";
import { makeArm } from "../SiegeWar/arms";
import { WINS, type Move } from "./celebrate";
import { addHorns, dressFighter, fighterUniforms } from "./husk";

const M = "/siege-war/m/";
export const hasChampion = (f: string) => !!(CHAMPS as any)[f];
const bodyUrl = (f: string, husk: boolean, alt: number) => M + (husk ? (alt % 2 ? "foe2" : "foe1") : "champ_" + f) + ".glb";
// the corrupted carry the Forge's Soulrender; a champion carries the weapon from his picture, built in code (SiegeWar/arms.ts)
const swordUrl = () => M + "soulrender_drawn.glb";

// [clip, second the blade lands, second the move is over]
const ATTACKS: [string, number, number][] = [["sword_combo", 0.8, 1.16], ["sword_combo2", 0.74, 1.08], ["sword_combo", 1.7, 2.04], ["sword_down_slash", 0.62, 1.15], ["sword_combo", 2.63, 3.05]];
const FOE_ATTACKS: [string, number, number][] = [["sword_down_slash", 0.62, 1.15], ["sword_combo", 0.8, 1.16], ["sword_combo", 1.7, 2.04]];
const MOVE: Record<string, [string, number, number]> = { magic: ["sword_spin_attack", 1.1, 1.7], trick: ["sword_kick", 0.55, 1.15] };
const FOE_MOVE: Record<string, [string, number, number]> = { magic: ["sword_power_slash", 0.85, 1.5], trick: ["sword_jump_attack", 1.24, 1.9] };

const POWER: Move[] = [["rallying", 1.75, 2.95, 1.1, true]], CAST: Move[] = [["rallying", 3.2, 4.5, 1.3, true]], FOCUS: Move[] = [["rallying", 5, 6.1, 1.2, true]];
let winN = Math.floor(Math.random() * 60);

const grips = new WeakMap<object, any>();
const blades = new Map<string, THREE.Mesh>();
function gripOf(gltf: any) { let g = grips.get(gltf); if (!g) { const by = Object.fromEntries(gltf.animations.map((a: any) => [a.name, a])); const r = learnGrip(gltf.scene, [by.sword_idle, by.sword_combo, by.sword_power_slash].filter(Boolean)); let left = null; try { left = learnLeft(gltf.scene, r); } catch { /* one hand holds it */ } g = { r, left }; grips.set(gltf, g); } return g; }
function bladeOf(url: string, gltf: any) { let b = blades.get(url); if (!b) { b = slim(normSword(gltf, 1.1)); b.material = b.material.clone(); Object.assign(b.material, { metalness: 0.7, roughness: 0.28, envMapIntensity: 1.4 }); blades.set(url, b); } return b; }

export type { Move };
type Props = ArenaCharacterProps & { lungeTo?: [number, number, number] | null; /** ms from the start of a strike to contact */ impactMs?: Partial<Record<ArenaAnim, number>>; boss?: boolean; look?: number; /** a player's forged Rebel in the champion's place: his body, the sword chosen in the Forge */ own?: { body: string; sword: string } | null; /** the moves for anim "win", instead of the next one of WINS */ moves?: Move[] };

// a forged body carries fewer moves than a champion: the missing ones come from his faction's champion
const fulls = new WeakMap<object, any>();
function withMoves(own: any, champ: any) { if (own === champ) return own; let f = fulls.get(own); if (!f) { const has = new Set(own.animations.map((a: any) => a.name)); f = { scene: own.scene, animations: [...own.animations, ...champ.animations.filter((a: any) => !has.has(a.name))] }; fulls.set(own, f); } return f; }
/** if a player's own Rebel cannot be loaded, the champion stands in for him */
export class StandIn extends React.Component<{ instead: React.ReactNode; children: React.ReactNode }, { failed: boolean }> { state = { failed: false }; static getDerivedStateFromError() { return { failed: true }; } render() { return this.state.failed ? this.props.instead : this.props.children; } }

export default function UniverseCharacter({ factionId, anim, animKey, position = [0, 0, 0], rotationY = 0, scale = 1, corrupted = false, corruptColor = "#ff5a1f", holdOn = ["lose"], speedRef, flashKey = 0, idleSpeed = 1, dissolveAt = null, actionSpeed = 1.2, lungeTo = null, impactMs, boss = false, look = 0, own = null, moves }: Props) {
  const burl = bodyUrl(factionId, corrupted, look), surl = own ? `${M}${own.sword}_drawn.glb` : swordUrl();
  const champ = useGLTF(burl) as any, gltf = withMoves(useGLTF(own ? own.body : burl) as any, champ), sgltf = useGLTF(surl) as any;
  const world = useThree((s) => s.scene);
  const group = useRef<THREE.Group>(null), st = useRef({ end: 0, hold: false, cur: null as any, lt: 9, lhit: 0, lunge: null as any, trailTo: 0, seq: [] as Move[], bare: false, ry: rotationY });

  const fig = useMemo(() => {
    const body = clone(gltf.scene), u = fighterUniforms(), tint = new THREE.Color(corruptColor);
    dressFighter(body, u, corrupted, tint);
    const grip = gripOf(gltf), arm: any = corrupted || own ? bladeOf(surl, sgltf).clone() : makeArm((CHAMPS as any)[factionId].s); arm.frustumCulled = false; arm.castShadow = true; const edge = new EdgeRoll(gltf.scene, grip.r, arm), sw: any = edge.o;
    const cloth = makeCloth(body);
    const held = holdSword(body, sw, grip.r), long = (sw.userData.base ?? 0.2) > 0.5, span = long ? [-0.34, -0.2] : [-0.142, -0.092];
    const hands: any = grip.left ? new LeftGrip(body, grip.left, sw, held, span[0], span[1]) : null;
    if (boss) addHorns(body);
    const mixer = new THREE.AnimationMixer(body), acts: Record<string, THREE.AnimationAction> = {};
    for (const c of gltf.animations) acts[c.name] = mixer.clipAction(c);
    const back = sw.clone(); back.visible = false;
    return { body, u, sw, edge, back, mixer, acts, cloth, hands, span };
  }, [gltf, sgltf, surl, corrupted, corruptColor, boss, own?.body]);

  const trail = useMemo(() => new Trail(world, corrupted ? [3.2, 0.8, 0.25] : (KITS as any)[factionId]?.c.map((x: number) => x * 0.8) ?? [1, 1.4, 3]), [world, corrupted, factionId]);
  useEffect(() => () => { world.remove(trail.m); trail.m.geometry.dispose(); trail.mat.dispose(); }, [world, trail]);

  const play = (name: string, o: { from?: number; speed?: number; loop?: boolean; fade?: number }) => {
    const a = fig.acts[name] || fig.acts.sword_idle; if (!a) return;
    const s = st.current;
    if (s.cur !== a) { a.reset(); if (s.cur) a.crossFadeFrom(s.cur, o.fade ?? 0.1, false); }
    a.enabled = true; a.paused = false; a.setEffectiveWeight(1); a.time = o.from ?? 0; a.timeScale = o.speed ?? 1;
    a.setLoop(o.loop ? THREE.LoopRepeat : THREE.LoopOnce, o.loop ? Infinity : 1); a.clampWhenFinished = true; a.play(); s.cur = a;
  };
  // the sword stays where the hand just put it: behind the shoulder
  const hang = () => { const sp = fig.body.getObjectByName("mixamorig_Spine2"), b = fig.back; if (!sp) return; fig.body.updateWorldMatrix(true, true); sp.add(b); b.matrix.copy(sp.matrixWorld).invert().multiply(fig.sw.matrixWorld); b.matrix.decompose(b.position, b.quaternion, b.scale); b.translateY(0.2 * b.scale.y); b.children[0].rotation.copy(fig.edge.in.rotation); };
  const next = (fade = 0.25) => { const s = st.current, m = s.seq.shift(); if (!m) return false; if (!m[4] && !s.bare) hang(); play(m[0], { from: m[1], speed: m[3], fade }); s.end = m[2]; s.bare = !m[4]; return true; };
  const idle = (fade = 0.2) => { st.current.end = 0; st.current.bare = false; play("sword_idle", { loop: true, speed: idleSpeed, fade }); };

  useEffect(() => { st.current.cur = null; idle(0); return () => { fig.mixer.stopAllAction(); }; }, [fig]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = st.current; s.hold = holdOn.includes(anim); s.seq = []; s.bare = false; s.trailTo = 0;
    if (anim === "idle") return idle();
    if (anim === "lose") { s.end = 0; return play("knockdown", { from: 0.15, speed: 1.05, fade: 0.08 }); }
    if (anim === "defend") { play("sword_block", { speed: 1.3, fade: 0.08 }); s.end = 0.85; return; }
    if (anim === "hit") { play("sword_hit", { from: 0.1, speed: 1.6, fade: 0.05 }); s.end = 0.95; return; }
    if (anim === "win") { s.seq = [...(moves || WINS[winN++ % WINS.length])]; next(); return; }
    if (anim === "power" || anim === "cast" || anim === "focus") { s.seq = [...(anim === "power" ? POWER : anim === "cast" ? CAST : FOCUS)]; next(0.12); return; }
    const set = corrupted ? FOE_ATTACKS : ATTACKS;
    const [clip, hit, end] = anim === "attack" ? set[(animKey + look) % set.length] : (corrupted ? FOE_MOVE : MOVE)[anim];
    const imp = (impactMs?.[anim] ?? 440) / 1000;
    play(clip, { from: Math.max(0, hit - imp * actionSpeed), speed: actionSpeed, fade: 0.08 });
    s.end = end; s.lhit = imp; s.trailTo = hit + 0.2;
    if (lungeTo) { s.lunge = lungeTo; s.lt = s.lt < imp + 0.3 ? Math.min(s.lt, imp * 0.6) : 0; } // chained strikes stay close
  }, [anim, animKey, fig]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (flashKey > 0) fig.u.hit.value = 1; }, [flashKey, fig]);

  const a = useMemo(() => new THREE.Vector3(), []), b = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05) * (speedRef ? speedRef.current : 1), s = st.current, g = group.current; if (!g) return;
    fig.hands?.undo(); fig.mixer.update(dt); fig.edge.step(s.cur?.getClip(), s.cur?.time || 0, dt); fig.u.hit.value *= Math.exp(-raw * 10);
    if (s.end && s.cur && s.cur.time >= Math.min(s.end, s.cur.getClip().duration - 0.03) && !s.hold && !next()) idle(0.3);
    fig.sw.visible = !s.bare; fig.back.visible = s.bare;
    // close in, strike, step back
    s.ry += (rotationY - s.ry) * Math.min(1, dt * 7); let k = 0, ry = s.ry;
    if (s.lunge) { s.lt += dt; const i = s.lhit; k = s.lt < i ? 1 - Math.pow(1 - s.lt / i, 2.4) : s.lt < i + 0.26 ? 1 : Math.max(0, 1 - (s.lt - i - 0.26) / 0.34); if (s.lt > i + 0.62) s.lunge = null; }
    let x = position[0], z = position[2];
    if (k > 0 && s.lunge) { const dx = s.lunge[0] - x, dz = s.lunge[2] - z, l = Math.hypot(dx, dz) || 1, go = Math.max(0, l - 1.15); x += (dx / l) * go * k; z += (dz / l) * go * k; const want = Math.atan2(dx, dz); let d = (want - rotationY) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; ry = rotationY + d * k; }
    g.position.set(x, position[1], z); g.rotation.y = ry; g.scale.setScalar(scale); const nm = s.cur?.getClip().name || ""; if (fig.hands) { fig.body.updateMatrixWorld(true); fig.hands.apply(dt, !s.bare && /^sword_/.test(nm) && nm !== "sword_kick", fig.span[0], fig.span[1], nm === "sword_idle", !s.bare); } fig.cloth?.step(dt);
    if (dissolveAt != null) { const q = Math.min(1, (performance.now() - dissolveAt) / 1300); fig.u.dis.value = q; g.visible = q < 1; }
    if (s.end && s.trailTo && s.cur && s.cur.time < s.trailTo && (anim === "attack" || anim === "magic" || anim === "trick")) { fig.sw.updateWorldMatrix(true, false); const { len = 1.1, base = 0.2 } = fig.sw.userData; a.set(0, base, 0).applyMatrix4(fig.sw.matrixWorld); b.set(0, len * 0.92, 0).applyMatrix4(fig.sw.matrixWorld); trail.push(a, b); }
    trail.update(dt, 7);
  });

  return <group ref={group} position={position} rotation={[0, rotationY, 0]} scale={scale}><primitive object={fig.body} /></group>;
}

export function preloadUniverse(f: string) { if (hasChampion(f)) { useGLTF.preload(bodyUrl(f, false, 0)); } }
export function preloadHusks() { for (const n of ["foe1", "foe2", "soulrender_drawn"]) useGLTF.preload(M + n + ".glb"); }
