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
import { learnGrip, mend, normSword, holdSword, learnLeft, LeftGrip, EdgeRoll, slim } from "../SiegeWar/rig";
import { Trail } from "../SiegeWar/fx";
import { CHAMPS, KITS } from "../SiegeWar/kits";
import { makeArm } from "../SiegeWar/arms";
import { DRAW, SHEATHE, WINS, type Move } from "./celebrate";
import { backPlace } from "../SiegeWar/back";
import BlockAura from "./BlockAura";
import { powerUp, POWER_UP, POWER_UP_END } from "./powerUp";
import { addHorns, dressFighter, fighterUniforms } from "./husk";

const M = "/siege-war/m/";
export const hasChampion = (f: string) => !!(CHAMPS as any)[f];
const bodyUrl = (f: string, husk: boolean, alt: number) => M + (husk ? (alt % 2 ? "foe2" : "foe1") : "champ_" + f) + ".glb";
// the corrupted carry the Forge's Soulrender; a champion carries the weapon from his picture, built in code (SiegeWar/arms.ts)
const swordUrl = () => M + "soulrender_drawn.glb";

// [clip, second the blade lands, second the move is over]
// [clip, the second its blade is on the target (measured on the skeleton), where the move ends]
const ATTACKS: [string, number, number][] = [["sword_combo", 0.86, 1.18], ["sword_combo2", 0.67, 1.08], ["sword_combo", 1.76, 2.06], ["sword_down_slash", 0.67, 1.15], ["sword_combo", 2.65, 3.05]];
const FOE_ATTACKS: [string, number, number][] = [["sword_down_slash", 0.67, 1.15], ["sword_combo", 0.86, 1.18], ["sword_combo", 1.76, 2.06]];
const MOVE: Record<string, [string, number, number]> = { magic: ["sword_spin_attack", 1.13, 1.7], trick: ["sword_kick", 0.55, 1.15] };
const FOE_MOVE: Record<string, [string, number, number]> = { magic: ["sword_power_slash", 0.74, 1.5], trick: ["sword_jump_attack", 1.13, 1.9] };

const POWER: Move[] = [["rallying", 1.75, 2.95, 1.1, true]], CAST: Move[] = [["rallying", 3.2, 4.5, 1.3, true]], FOCUS: Move[] = [["rallying", 5, 6.1, 1.2, true]];
let winN = Math.floor(Math.random() * 60);

const grips = new WeakMap<object, any>();
const blades = new Map<string, THREE.Mesh>();
function gripOf(gltf: any) { let g = grips.get(gltf); if (!g) { mend(gltf.animations); const by = Object.fromEntries(gltf.animations.map((a: any) => [a.name, a])); const r = learnGrip(gltf.scene, [by.sword_idle, by.sword_combo, by.sword_power_slash].filter(Boolean)); let left = null; try { left = learnLeft(gltf.scene, r); } catch { /* one hand holds it */ } g = { r, left }; grips.set(gltf, g); } return g; }
function bladeOf(url: string, gltf: any) { let b = blades.get(url); if (!b) { b = slim(normSword(gltf, 1.1)); b.material = b.material.clone(); Object.assign(b.material, { metalness: 0.7, roughness: 0.28, envMapIntensity: 1.4 }); blades.set(url, b); } return b; }

export type { Move };
type Props = ArenaCharacterProps & { lungeTo?: [number, number, number] | null; /** ms from the start of a strike to contact */ impactMs?: Partial<Record<ArenaAnim, number>>; boss?: boolean; look?: number; /** a player's forged Rebel in the champion's place: his body, the sword chosen in the Forge */ own?: { body: string; sword: string } | null; /** the moves for anim "win", instead of the next one of WINS */ moves?: Move[]; /** Block, burning round him (BlockAura.tsx) */ aura?: { level: number; burst: number; color: string } };

// a forged body carries fewer moves than a champion: the missing ones come from his faction's champion
const fulls = new WeakMap<object, any>();
function withMoves(own: any, champ: any) { if (own === champ) return own; let f = fulls.get(own); if (!f) { const has = new Set(own.animations.map((a: any) => a.name)); f = { scene: own.scene, animations: [...own.animations, ...champ.animations.filter((a: any) => !has.has(a.name))] }; fulls.set(own, f); } return f; }
/** if a player's own Rebel cannot be loaded, the champion stands in for him */
export class StandIn extends React.Component<{ instead: React.ReactNode; children: React.ReactNode }, { failed: boolean }> { state = { failed: false }; static getDerivedStateFromError() { return { failed: true }; } render() { return this.state.failed ? this.props.instead : this.props.children; } }

export default function UniverseCharacter({ factionId, anim, animKey, position = [0, 0, 0], rotationY = 0, scale = 1, corrupted = false, corruptColor = "#ff5a1f", holdOn = ["lose"], speedRef, flashKey = 0, idleSpeed = 1, dissolveAt = null, actionSpeed = 1.2, lungeTo = null, impactMs, boss = false, look = 0, own = null, moves, aura }: Props) {
  const burl = bodyUrl(factionId, corrupted, look), surl = own ? `${M}${own.sword}_drawn.glb` : swordUrl();
  const champ = useGLTF(burl) as any, gltf = withMoves(useGLTF(own ? own.body : burl) as any, champ), sgltf = useGLTF(surl) as any;
  const world = useThree((s) => s.scene);
  const group = useRef<THREE.Group>(null), st = useRef({ end: 0, hold: false, cur: null as any, lt: 9, lhit: 0, lunge: null as any, trailTo: 0, seq: [] as Move[], bare: false, ry: rotationY, fade: 0.1, k: 1, acts: [] as { a: any; w: number }[], grab: 0, bk: 1, hk: 1, win: false, kick: 0, ch: 9 });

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
    if (aura) /* only where there is Block to charge */ acts[POWER_UP] = mixer.clipAction(powerUp(gltf.scene, gltf.animations.find((c: any) => c.name === "sword_idle")));
    // the same weapon again, on his back (as long as his hands are free)
    const back = sw.clone(); back.visible = false; const place = backPlace(gltf.scene, arm), sp = body.getObjectByName("mixamorig_Spine2"); back.position.copy(place.p); back.quaternion.copy(place.q); back.scale.copy(place.s); back.children[0].rotation.y = 0; sp?.add(back); sw.name = "held"; back.name = "slung";
    const from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), r: 0 }, home = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
    return { body, u, sw, edge, back, place, long, from, home, twins: {} as Record<string, THREE.AnimationAction>, mixer, acts, cloth, hands, span };
  }, [gltf, sgltf, surl, corrupted, corruptColor, boss, own?.body]);

  const trail = useMemo(() => new Trail(world, corrupted ? [3.2, 0.8, 0.25] : (KITS as any)[factionId]?.c.map((x: number) => x * 0.8) ?? [1, 1.4, 3]), [world, corrupted, factionId]);
  useEffect(() => () => { world.remove(trail.m); trail.m.geometry.dispose(); trail.mat.dispose(); }, [world, trail]);

  // one move flows into the next: whatever was on fades out as a whole, so the weights always add up and nothing jumps
  const play = (name: string, o: { from?: number; speed?: number; loop?: boolean; fade?: number }) => {
    let a = fig.acts[name] || fig.acts.sword_idle; if (!a) return;
    const s = st.current; for (const x of s.acts) x.w = x.a === s.cur ? s.k * s.k * (3 - 2 * s.k) : x.a.getEffectiveWeight(); if (s.acts.length === 1) s.acts[0].w = 1;
    const wOf = (q: any) => s.acts.find((x) => x.a === q)?.w || 0;
    // the same clip from another second: its twin takes over
    if (wOf(a) > 0.01) { const n = a.getClip().name, t = (fig.twins[n] ||= fig.mixer.clipAction(a.getClip().clone())); if (wOf(t) < wOf(a)) a = t; }
    s.acts = s.acts.filter((x) => { if (x.a === a || x.w <= 0.01) { x.a.stop(); return false; } return true; }); const sum = s.acts.reduce((q, x) => q + x.w, 0); for (const x of s.acts) x.w /= sum;
    a.reset(); a.enabled = true; a.paused = false; a.time = o.from ?? 0; a.timeScale = o.speed ?? 1;
    a.setLoop(o.loop ? THREE.LoopRepeat : THREE.LoopOnce, o.loop ? Infinity : 1); a.clampWhenFinished = true; a.play();
    s.k = s.acts.length ? 0 : 1; s.fade = Math.max(0.01, o.fade ?? 0.1); a.setEffectiveWeight(s.k); s.acts.push({ a, w: 0 }); s.cur = a;
  };
  const blend = (dt: number) => { const s = st.current; if (s.k >= 1) return; s.k = Math.min(1, s.k + dt / s.fade); const e = s.k * s.k * (3 - 2 * s.k); for (const x of s.acts) x.a.setEffectiveWeight(x.a === s.cur ? e : x.w * (1 - e)); if (s.k >= 1) s.acts = s.acts.filter((x) => { if (x.a === s.cur) return true; x.a.stop(); return false; }); };
  // from the hand to the back and from the back to the hand: the weapon glides the last bit, it never jumps
  const take = (to: THREE.Object3D, was: THREE.Object3D) => { fig.body.updateWorldMatrix(true, true); const m = to.parent!.matrixWorld.clone().invert().multiply(was.matrixWorld), z = new THREE.Vector3(); m.decompose(fig.from.p, fig.from.q, z); };
  const hang = () => { const s = st.current; s.bare = true; s.bk = 0; s.grab = 0; s.hk = 1; fig.sw.position.copy(fig.home.p); fig.sw.quaternion.copy(fig.home.q); take(fig.back, fig.sw); let r = fig.edge.in.rotation.y % (2 * Math.PI); if (r > Math.PI) r -= 2 * Math.PI; if (r < -Math.PI) r += 2 * Math.PI; fig.from.r = r; };
  const grab = () => { const s = st.current; s.grab = 0; s.bare = false; s.hk = 0; const r = fig.back.children[0].rotation.y; fig.edge.a = -r; fig.edge.in.rotation.y = r; take(fig.sw, fig.back); };
  const carry = (dt: number) => { const s = st.current, f = fig.from, E = (k: number) => k * k * (3 - 2 * k);
    if (s.grab > 0 && (s.grab -= dt) <= 0) grab();
    if (s.bk < 1) { s.bk = Math.min(1, s.bk + dt / (fig.long ? 0.42 : 0.26)); const e = E(s.bk); fig.back.position.lerpVectors(f.p, fig.place.p, e); fig.back.quaternion.slerpQuaternions(f.q, fig.place.q, e); fig.back.children[0].rotation.y = f.r * (1 - e); }
    if (s.hk < 1) { s.hk = Math.min(1, s.hk + dt / 0.16); const e = E(s.hk); fig.sw.position.lerpVectors(f.p, fig.home.p, e); fig.sw.quaternion.slerpQuaternions(f.q, fig.home.q, e); }
    fig.sw.visible = !s.bare; fig.back.visible = s.bare; };
  const next = (fade = 0.25) => { const s = st.current; if (!s.seq.length && moves && s.win) s.seq = moves.filter((q) => q[4] === false); const m = s.seq.shift(); if (!m) return false;
    if (!m[4] && !s.bare) hang(); if (m[4] && s.bare && !s.grab) { if (m !== DRAW) { s.seq.unshift(DRAW, m); return next(fade); } s.grab = 0.2; if (fig.long) { play(m[0], { from: 0.4, speed: -0.9, fade }); s.end = m[2]; return true; } }
    play(m[0], { from: m[1], speed: m[3], fade }); s.end = m[2]; return true; };
  /** back to the guard; with the weapon on his back he draws it first */
  const idle = (fade = 0.2) => { const s = st.current; if (s.bare && !s.grab) { s.seq = [DRAW]; next(0.2); return; } s.end = 0; play("sword_idle", { loop: true, speed: idleSpeed, fade }); };

  useEffect(() => { Object.assign(st.current, { cur: null, acts: [], bare: false, grab: 0, bk: 1, hk: 1, seq: [] }); idle(0); return () => { fig.mixer.stopAllAction(); }; }, [fig]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = st.current; s.hold = holdOn.includes(anim); s.seq = []; s.trailTo = 0; s.win = anim === "win";
    if (anim === "idle") return idle();
    if (s.bare && anim !== "win" && anim !== "lose") grab(); // no time to draw: it is in his hand at once
    if (anim === "lose") { s.end = 0; return play("knockdown", { from: 0.15, speed: 1.05, fade: 0.08 }); }
    if (anim === "defend") { play("sword_block", { speed: 1.3, fade: 0.08 }); s.end = 0.85; return; }
    // he draws himself together, then it breaks out of him: feet wide, fists clenched, shaking (powerUp.ts)
    if (anim === "charge") { s.lunge = null; s.ch = 0; s.seq = [[POWER_UP, 0.06, POWER_UP_END, 1, false]]; next(0.12); return; }
    // the guard goes up before the blow and stays up; every blow that lands on it drives him back a step
    if (anim === "guard" || anim === "guardHit") { s.hold = true; s.end = 0; s.lunge = null; if (anim === "guardHit") s.kick = 1; if (s.cur?.getClip().name !== "sword_block" || s.k < 0.2) play("sword_block", { from: 0.08, speed: 0.12, fade: 0.11 }); return; }
    if (anim === "hit") { play("sword_hit", { from: 0.1, speed: 1.6, fade: 0.05 }); s.end = 0.95; return; }
    if (anim === "win") { s.seq = [...(moves || WINS[winN++ % WINS.length])]; if (s.bare && s.seq[0] === SHEATHE) s.seq.shift(); if (s.grab) grab(); next(); return; }
    if (anim === "power" || anim === "cast" || anim === "focus") { s.seq = [...(anim === "power" ? POWER : anim === "cast" ? CAST : FOCUS)]; next(0.12); return; }
    const set = corrupted ? FOE_ATTACKS : ATTACKS;
    const chain = anim === "combo", quick = chain ? 1.75 : actionSpeed; const [clip, hit, end] = anim === "attack" || chain ? set[(animKey + look) % set.length] : (corrupted ? FOE_MOVE : MOVE)[anim];
    const imp = (impactMs?.[anim] ?? (chain ? 270 : 440)) / 1000;
    play(clip, { from: Math.max(0, hit - (imp - (chain ? 0.02 : 0.045)) * quick) /* the blow is shown a frame or two later than it is asked for */, speed: quick, fade: chain ? 0.06 : 0.08 });
    s.end = end; s.lhit = imp; s.trailTo = hit + 0.2;
    if (lungeTo) { s.lunge = lungeTo; s.lt = s.lt < imp + 0.3 ? Math.min(s.lt, imp * 0.6) : 0; } // chained strikes stay close
  }, [anim, animKey, fig]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (flashKey > 0) fig.u.hit.value = 1; }, [flashKey, fig]);

  const a = useMemo(() => new THREE.Vector3(), []), b = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05) * (speedRef ? speedRef.current : 1), s = st.current, g = group.current; if (!g) return;
    fig.hands?.undo(); blend(dt); fig.mixer.update(dt); fig.edge.step(s.cur?.getClip(), s.cur?.time || 0, dt, s.hk < 1 ? 5 : undefined); fig.u.hit.value *= Math.exp(-raw * 10);
    if (s.end && s.cur && (s.cur.timeScale < 0 ? s.cur.time <= s.end : s.cur.time >= Math.min(s.end, s.cur.getClip().duration - 0.03)) && !s.hold && !next()) idle(0.3);
    carry(dt);
    // a spear or a staff would go through the floor in that move: it leaves the hand as soon as it is at the shoulder
    if (fig.long && !s.bare && s.cur?.getClip().name === "sword_sheathe" && s.cur.timeScale > 0 && s.cur.time > 0.3) hang();
    // close in, strike, step back
    s.ry += (rotationY - s.ry) * Math.min(1, dt * 7); let k = 0, ry = s.ry;
    if (s.lunge) { s.lt += dt; const i = s.lhit; k = s.lt < i ? 1 - Math.pow(1 - s.lt / i, 2.4) : s.lt < i + 0.26 ? 1 : Math.max(0, 1 - (s.lt - i - 0.26) / 0.34); if (s.lt > i + 0.62) s.lunge = null; }
    let x = position[0], z = position[2];
    if (k > 0 && s.lunge) { const dx = s.lunge[0] - x, dz = s.lunge[2] - z, l = Math.hypot(dx, dz) || 1, go = Math.max(0, l - 1.15); x += (dx / l) * go * k; z += (dz / l) * go * k; const want = Math.atan2(dx, dz); let d = (want - rotationY) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; ry = rotationY + d * k; }
    g.position.set(x, position[1], z); g.rotation.y = ry; g.scale.setScalar(scale); const nm = s.cur?.getClip().name || ""; if (fig.hands) { fig.body.updateMatrixWorld(true); fig.hands.apply(dt, !s.bare && /^sword_/.test(nm) && nm !== "sword_kick", fig.span[0], fig.span[1], nm === "sword_idle", !s.bare); } fig.cloth?.step(dt);
    // struck on the guard: weight on the back foot, chest thrown back, then he leans into it again
    s.kick = s.kick > 0.004 ? s.kick * Math.exp(-dt * 7.5) : 0; g.rotation.order = "YXZ"; g.rotation.x = -0.17 * s.kick; if (s.kick) { const q = 0.26 * s.kick; g.position.x -= Math.sin(ry) * q; g.position.z -= Math.cos(ry) * q; g.position.y -= 0.03 * Math.sin(s.kick * 3); }
    if (s.ch < 1.1) { s.ch += dt; const q = Math.sin(Math.min(1, s.ch / 1.1) * Math.PI), w = s.ch < 0.36 ? s.ch / 0.36 : Math.max(0, 1 - (s.ch - 0.36) / 0.7); g.position.x += Math.sin(s.ch * 95) * 0.007 * w; g.position.z += Math.sin(s.ch * 83) * 0.005 * w; g.position.y += 0.045 * q; }
    if (fig.u.glow && fig.u.glowC) { const to = aura ? aura.level * 0.28 + (s.ch < 1.1 ? Math.max(0, 1 - Math.abs(s.ch - 0.4) / 0.4) * 0.9 : 0) : 0; fig.u.glow.value += (to - fig.u.glow.value) * Math.min(1, raw * 8); if (aura) fig.u.glowC.value.set(aura.color); }
    if (dissolveAt != null) { const q = Math.min(1, (performance.now() - dissolveAt) / 1300); fig.u.dis.value = q; g.visible = q < 1; }
    if (s.end && s.trailTo && s.cur && s.cur.time < s.trailTo && (anim === "attack" || anim === "combo" || anim === "magic" || anim === "trick")) { fig.sw.updateWorldMatrix(true, false); const { len = 1.1, base = 0.2 } = fig.sw.userData; a.set(0, base, 0).applyMatrix4(fig.sw.matrixWorld); b.set(0, len * 0.92, 0).applyMatrix4(fig.sw.matrixWorld); trail.push(a, b); }
    trail.update(dt, 7);
  });

  return <><group ref={group} position={position} rotation={[0, rotationY, 0]} scale={scale}><primitive object={fig.body} /></group>{aura && <BlockAura {...aura} level={dissolveAt != null ? 0 : aura.level} follow={group} scale={scale} />}</>;
}

export function preloadUniverse(f: string) { if (hasChampion(f)) { useGLTF.preload(bodyUrl(f, false, 0)); } }
export function preloadHusks() { for (const n of ["foe1", "foe2", "soulrender_drawn"]) useGLTF.preload(M + n + ".glb"); }
