// components/fight/mocap.ts — recorded moves for Rebel Universe fighters in Faction Wars.
// The engine still decides where a fighter stands and when a blow lands; this layer supplies how the body gets there.
// A hidden twin of the skeleton plays the clip and its joints are copied over the code-driven pose, so the two can blend
// (finishing moves stay code-driven, because two bodies have to meet in them).
import { makeCloth, type Cloth } from "../SiegeWar/cloth";
import * as THREE from "three";
import { learnGrip, mend, holdSword, learnLeft, LeftGrip, EdgeRoll, normSword, slim } from "../SiegeWar/rig";
import { makeArm } from "../SiegeWar/arms";
import { CHAMPS } from "../SiegeWar/kits";
import type { Rig } from "./rig";
import { ACTIONS, type ActionDef, type Key } from "./moves";

const M = "/siege-war/m/";
export const hasChampion = (f: string) => !!(CHAMPS as any)[f];
export const championUrl = (f: string) => `${M}champ_${f}.glb`;
const RIG_SCALE = 1.14, BLADE = 1.02;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const grips = new WeakMap<object, any>();
export interface UniKit { clips: THREE.AnimationClip[]; grip: any; left: any; blade: THREE.Object3D; twin: THREE.Object3D; /** the untouched model the clips belong to */ src?: THREE.Object3D; mirrorSafe?: boolean }
/** the sword a Rebel was given in the Forge */
export const forgeSword = (id: string) => `${M}${id}_drawn.glb`;
const forged = new WeakMap<object, THREE.Mesh>();
function forgeBlade(g: any) { let b = forged.get(g); if (!b) { b = slim(normSword(g, 1.12, undefined)) as THREE.Mesh; const m = (b.material as any).clone(); Object.assign(m, { metalness: 0.75, roughness: 0.26, envMapIntensity: 1.5 }); b.material = m; b.userData = { len: 1.12, base: 0.2 }; forged.set(g, b); } const c = b.clone(); c.userData = { ...b.userData }; return c; }
/** what setFighter needs besides the model: the clips, the way this rig holds a sword, and the sword */
export function uniKit(gltf: any, faction: string, clone: (o: any) => any, forged?: any): { model: THREE.Object3D; kit: UniKit } {
  mend(gltf.animations); const by = Object.fromEntries(gltf.animations.map((a: any) => [a.name, a]));
  let g = grips.get(gltf); if (!g) { g = learnGrip(clone(gltf.scene), [by.sword_idle, by.sword_combo, by.sword_power_slash].filter(Boolean)); let left = null; try { left = learnLeft(gltf.scene, g); } catch { /* one hand holds it */ } grips.set(gltf, (g = { g, left })); }
  // the weapon from his picture (SiegeWar/arms.ts); its materials are his own, so an effect on one fighter leaves the other alone
  const b = (forged ? forgeBlade(forged) : makeArm((CHAMPS as any)[faction].s)) as THREE.Object3D; b.traverse((o: any) => { if (o.isMesh) o.material = o.material.clone(); });
  const model = clone(gltf.scene) as THREE.Object3D, twin = clone(gltf.scene) as THREE.Object3D;
  // one scale for all: the rigger makes every body 1.8 m. (Scaling by the head joint made the Bushi, whose helmet sits low, 5 % too tall)
  const k = RIG_SCALE; model.scale.multiplyScalar(k); twin.scale.multiplyScalar(k);
  return { model, kit: { clips: gltf.animations, grip: g.g, left: g.left, blade: b, twin, src: gltf.scene } };
}

export interface ClipRef { n: string; from: number; sp: number; loop?: boolean; sword?: boolean; fade?: number }

export class Mocap {
  sword: THREE.Object3D; w = 0; want = 0; tipO = new THREE.Object3D(); midO = new THREE.Object3D(); showSword = true;
  private mixer: THREE.AnimationMixer; private acts: Record<string, THREE.AnimationAction> = {}; private cur: THREE.AnimationAction | null = null;
  private pairs: { to: THREE.Object3D; from: THREE.Object3D; hips: boolean }[] = []; private twin: THREE.Object3D; private grounded = 0;
  private fingers: { b: THREE.Object3D; rest: THREE.Quaternion; grip: THREE.Quaternion; side: "L" | "R" }[] = [];
  /** a cape or other loose cloth, if this fighter wears one */
  cloth: Cloth | null = null;
  private hands: any = null; private edge: any = null; private span = [0, 0]; private clipName = ""; private dt = 0;
  private tTip = new THREE.Object3D(); private reachCache: Record<string, number> = {};
  constructor(private rig: Rig, private kit: UniKit) {
    const twin = (this.twin = kit.twin); const byName: Record<string, THREE.Object3D> = {}; twin.traverse((o: any) => { if (o.isBone) byName[o.name] = o; });
    rig.model.traverse((o: any) => { if (o.isBone && byName[o.name]) this.pairs.push({ to: o, from: byName[o.name], hips: /Hips$/.test(o.name) }); });
    const meshes: THREE.Object3D[] = []; twin.traverse((o: any) => { if (o.isMesh) meshes.push(o); }); meshes.forEach((m) => m.parent?.remove(m));
    this.cloth = makeCloth(rig.model);
    this.grounded = rig.model.position.y; twin.position.set(0, this.grounded, 0);
    const tp = holdSword(twin, this.tTip, kit.grip); this.tTip.position.set(0, BLADE * 0.86, 0); void tp;
    if (kit.src) { this.edge = new EdgeRoll(kit.src, kit.grip, kit.blade); this.sword = this.edge.o; } else this.sword = kit.blade; const held = holdSword(rig.model, this.sword, kit.grip); this.sword.add(this.tipO, this.midO);
    const { len = BLADE, base = 0.2 } = this.sword.userData as any, long = base > 0.5; this.tipO.position.y = len * 0.92; this.midO.position.y = Math.max(base, len * 0.4);
    // both hands closed round it, finger by finger (the same as in The Siege)
    this.span = long ? [-0.34, -0.2] : [-0.142, -0.092]; if (kit.left) this.hands = new LeftGrip(rig.model, kit.left, this.sword, held, this.span[0], this.span[1]);
    this.mixer = new THREE.AnimationMixer(twin); for (const c of kit.clips) this.acts[c.name] = this.mixer.clipAction(c);
    // a closed hand, as recorded: used whenever the engine poses the arms
    this.pose("sword_idle", 0.3);
    for (const p of this.pairs) { const m = /(Left|Right)Hand(Index|Middle|Ring|Pinky|Thumb)[123]$/.exec(p.to.name); if (m) this.fingers.push({ b: p.to, rest: p.to.quaternion.clone(), grip: p.from.quaternion.clone(), side: m[1] === "Left" ? "L" : "R" }); }
    this.cur = null;
  }
  private pose(n: string, t: number) { this.mixer.stopAllAction(); const a = this.acts[n] || this.acts.sword_idle; if (!a) return; a.reset().play(); a.setEffectiveWeight(1); a.paused = false; this.mixer.setTime(0); a.time = t; this.mixer.update(0); this.twin.updateMatrixWorld(true); }
  /** a second body's clips for ghosts and statues made from this fighter */
  clip(n: string) { return this.kit.clips.find((c) => c.name === n) || null; }
  /** how far in front of the fighter the blade (or a hand / foot) gets around second t of a clip */
  reach(n: string, t: number, limb?: string) {
    const lb = limb && limb !== "sw" ? this.pairs.find((p) => p.from.name === "mixamorig_" + ({ hL: "LeftHand", hR: "RightHand", fL: "LeftFoot", fR: "RightFoot" } as any)[limb])?.from : null;
    const key = n + t + (limb || ""); if (this.reachCache[key] != null) return this.reachCache[key]; let best = -1; const keep = this.cur, kt = keep?.time ?? 0;
    for (let s = -0.09; s <= 0.09; s += 0.03) { this.pose(n, Math.max(0, t + s)); best = Math.max(best, (lb || this.tTip).getWorldPosition(V()).z + (lb ? 0.09 : 0)); }
    this.mixer.stopAllAction(); this.cur = null; if (keep) { keep.reset().play(); keep.time = kt; this.cur = keep; }
    return (this.reachCache[key] = best);
  }
  play(c: ClipRef | undefined) {
    if (!c || !this.acts[c.n]) { this.want = 0; return; }
    const a = this.acts[c.n], old = this.cur; const same = old === a; if (same && c.loop) { this.want = 1; this.showSword = c.sword !== false; return; }
    a.reset(); a.enabled = true; a.setLoop(c.loop ? THREE.LoopRepeat : THREE.LoopOnce, c.loop ? Infinity : 1); a.clampWhenFinished = true; a.time = c.from; a.timeScale = c.sp; a.setEffectiveWeight(1); a.play();
    if (old && !same && this.w > 0.05) a.crossFadeFrom(old, c.fade ?? 0.09, false); else if (old && !same) old.stop();
    this.clipName = c.n; this.cur = a; this.want = 1; this.showSword = c.sword !== false;
  }
  step(dt: number) { this.hands?.undo(); this.dt = dt; this.mixer.update(dt); this.edge?.step(this.w > 0.5 ? this.cur?.getClip() : null, this.cur?.time || 0, dt); const d = dt / 0.11; this.w = this.want > this.w ? Math.min(this.want, this.w + d) : Math.max(this.want, this.w - d); const sv = this.w > 0.4 && this.showSword; if (sv !== this.sword.visible) { this.sword.visible = sv; this.onSword?.(sv); } }
  onSword: ((out: boolean) => void) | null = null;
  /** copy the recorded joints over the pose the engine just made */
  layer() {
    if (this.w <= 0.001) return; const w = this.w * this.w * (3 - 2 * this.w);
    for (const p of this.pairs) { if (w >= 0.999) p.to.quaternion.copy(p.from.quaternion); else p.to.quaternion.slerp(p.from.quaternion, w); if (p.hips) p.to.position.lerp(p.from.position, w); }
    this.rig.model.updateMatrixWorld(true);
    if (this.hands) { const h = this.sword.visible && w > 0.6; this.hands.apply(this.dt, h && w > 0.95 && /^sword_/.test(this.clipName) && this.clipName !== "sword_kick", this.span[0], this.span[1], this.clipName === "sword_idle", h); this.rig.model.updateMatrixWorld(true); }
  }
  /** 0 = open … 1 = closed */
  curl(side: "L" | "R", k: number) { for (const f of this.fingers) if (f.side === side) { f.b.quaternion.copy(f.rest).slerp(f.grip, k); } }
  dispose() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.twin); }
}

// ── the moves ─────────────────────────────────────────────────────────────────
const YAW = 0.32;   // the arena turns fighters a little to the camera; a blade has to go straight at the other one
/** a sword attack: the root steps in so the blade reaches (STEP is filled in per fighter), hits land on the recorded contact frames */
function cut(name: string, n: string, sp: number, lead: number, hits: [number, 1 | 2 | 3, "HEAD" | "CHEST" | "BELLY"][], end: number, extra: Partial<ActionDef> = {}): ActionDef {
  const t0 = lead, from = Math.max(0, hits[0][0] - lead * sp); const at = (c: number) => (c - from) / sp; const last = at(hits[hits.length - 1][0]), T = at(end);
  const keys: Key[] = [{ t: t0 * 0.92, p: { rx: 1, spin: YAW }, e: "io" }, { t: last + 0.12, p: { rx: 1, spin: YAW } }, { t: T + 0.12, p: "stance", e: "io" }];
  return { name, offensive: true, next: "stance", keys, clip: { n, from, sp, fade: 0.07 }, step: { n, t: hits[0][0] }, ev: hits.map(([c, power, part]) => [at(c), { k: "hit", limb: "sw", power, at: part, c: [n, c] }]), ...extra };
}
export const UNI_ATTACKS: ActionDef[] = [
  cut("uniCut", "sword_combo", 1.4, 0.36, [[0.86, 2, "CHEST"]], 1.16),
  cut("uniSide", "sword_combo", 1.4, 0.36, [[1.76, 2, "CHEST"]], 2.04),
  cut("uniLast", "sword_combo", 1.4, 0.38, [[2.65, 3, "HEAD"]], 3.05),
  cut("uniDown", "sword_down_slash", 1.3, 0.42, [[0.62, 3, "HEAD"]], 1.15),
  cut("uniBack", "sword_combo2", 1.4, 0.36, [[0.66, 2, "CHEST"]], 1.08),
  cut("uniSpin", "sword_spin_attack", 1.6, 0.5, [[1.1, 3, "CHEST"]], 1.7),
];
type Blow = [number, "hL" | "hR" | "fL" | "fR" | "sw", 1 | 2 | 3, "HEAD" | "CHEST" | "BELLY"];
/** fists and feet: parts are recorded clips played one after the other, blows are [second in its clip, limb, power, where] */
function brawl(name: string, parts: { n: string; from: number; to: number; sp: number; sword?: boolean; blows: Blow[] }[]): ActionDef {
  const ev: NonNullable<ActionDef["ev"]> = []; let t = 0, last = 0; const p0 = parts[0];
  parts.forEach((p, i) => { if (i) ev.push([t, { k: "clip", clip: { n: p.n, from: p.from, sp: p.sp, sword: !!p.sword, fade: 0.08 } }]); for (const [c, limb, power, at] of p.blows) { last = t + (c - p.from) / p.sp; ev.push([last, { k: "hit", limb, power, at, c: [p.n, c] }]); } t += (p.to - p.from) / p.sp; });
  const b = p0.blows[0], t0 = (b[0] - p0.from) / p0.sp;
  return { name, offensive: true, next: "stance", clip: { n: p0.n, from: p0.from, sp: p0.sp, sword: !!p0.sword, fade: 0.08 }, step: { n: p0.n, t: b[0], limb: b[1] }, ev, keys: [{ t: t0 * 0.9, p: { rx: 1, spin: YAW * 0.6 }, e: "io" }, { t: last + 0.1, p: { rx: 1, spin: YAW * 0.6 } }, { t: t + 0.16, p: "stance", e: "io" }] };
}
export const UNI_BRAWL: ActionDef[] = [
  brawl("uniPunches", [{ n: "punch_combo", from: 0.32, to: 1.62, sp: 1.35, blows: [[0.63, "hL", 1, "HEAD"], [0.87, "hR", 2, "HEAD"], [1.11, "hL", 1, "HEAD"], [1.35, "hR", 2, "HEAD"]] }]),
  brawl("uniJabRound", [{ n: "jab", from: 0.28, to: 0.72, sp: 1.5, blows: [[0.57, "hL", 1, "HEAD"]] }, { n: "roundhouse_kick", from: 0.36, to: 1.2, sp: 1.35, blows: [[0.75, "fR", 3, "HEAD"]] }]),
  brawl("uniSideKick", [{ n: "side_kick", from: 0.18, to: 1.1, sp: 1.3, blows: [[0.63, "fL", 3, "CHEST"]] }]),
  brawl("uniHookCross", [{ n: "hook_punch", from: 0.1, to: 0.62, sp: 1.3, blows: [[0.42, "hR", 2, "HEAD"]] }, { n: "cross_punch", from: 0.72, to: 1.5, sp: 1.5, blows: [[1.1, "hR", 3, "HEAD"]] }]),
  brawl("uniCrescent", [{ n: "crescent_kick", from: 0.72, to: 1.95, sp: 1.4, blows: [[1.32, "fR", 3, "CHEST"]] }]),
  brawl("uniSwordKick", [{ n: "sword_kick", from: 0.2, to: 0.95, sp: 1.35, sword: true, blows: [[0.63, "fR", 2, "CHEST"]] }, { n: "sword_combo", from: 0.52, to: 1.16, sp: 1.45, sword: true, blows: [[0.86, "sw", 3, "CHEST"]] }]),
  brawl("uniFlurry", [{ n: "jab", from: 0.3, to: 0.66, sp: 1.6, blows: [[0.57, "hL", 1, "HEAD"]] }, { n: "hook_punch", from: 0.18, to: 0.52, sp: 1.5, blows: [[0.42, "hR", 2, "CHEST"]] }, { n: "side_kick", from: 0.34, to: 1.05, sp: 1.4, blows: [[0.63, "fL", 3, "CHEST"]] }]),
];
export const UNI_CAST: ActionDef = { name: "uniCast", offensive: true, next: "stance", clip: { n: "sword_power_slash", from: 0.1, sp: 1.4 }, keys: [{ t: 0.3, p: { rx: -0.12, spin: YAW }, e: "io" }, { t: 0.75, p: { rx: 0.05, spin: YAW }, e: "io" }, { t: 1.15, p: "stance", e: "io" }],
  ev: [[0.02, { k: "charge", limb: "sw" }], [0.54, { k: "proj", what: "wave", from: "sw", dur: 0.2, power: 2 }]] };
/** a two-handed push: the spell leaves the open hands */
export const UNI_PUSH: ActionDef = { name: "uniPush", offensive: true, next: "stance", clip: { n: "elbow_punch", from: 0.05, sp: 0.7, sword: false }, keys: [{ t: 0.4, p: { rx: -0.1, spin: YAW * 0.5 }, e: "io" }, { t: 0.95, p: { rx: 0.12, spin: YAW * 0.5 }, e: "io" }, { t: 1.3, p: "stance", e: "io" }], ev: [[0.02, { k: "charge", limb: "hL" }], [0.56, { k: "proj", what: "wave", from: "hL", dur: 0.2, power: 2 }]] };
export const UNI_TRICKS: ActionDef[] = [
  { name: "uniStar", offensive: true, next: "stance", clip: { n: "game_throw", from: 0.45, sp: 1.6, sword: false }, keys: [{ t: 0.2, p: { rx: -0.45, spin: YAW }, e: "io" }, { t: 0.75, p: { rx: -0.45, spin: YAW } }, { t: 0.95, p: "stance", e: "io" }],
    ev: [[0.3, { k: "proj", what: "shuriken", from: "th", dur: 0.16, power: 2, n: 3, gap: 0.05 }]] },
  { name: "uniVanish", offensive: true, next: "stance", clip: { n: "sword_down_slash", from: 0, sp: 1.15 },
    keys: [{ t: 0.12, p: { rx: 0 }, e: "out" }, { t: 0.13, p: { rx: 2.95, spin: Math.PI + YAW } }, { t: 0.74, p: { rx: 2.75, spin: Math.PI + YAW }, e: "io" }, { t: 0.92, p: { rx: 2.75, spin: Math.PI + YAW } }, { t: 0.93, p: "stance" }, { t: 1.1, p: "stance" }],
    ev: [[0.06, { k: "smoke" }], [0.1, { k: "vis", on: false }], [0.16, { k: "vis", on: true }], [0.17, { k: "smoke" }], [0.54, { k: "hit", limb: "sw", power: 2, at: "CHEST" }], [0.86, { k: "smoke" }], [0.9, { k: "vis", on: false }], [0.96, { k: "vis", on: true }], [0.97, { k: "smoke" }]] },
];
/** the archer's own trick: draw, two arrows */
export const UNI_BOW: ActionDef = { name: "uniBow", offensive: true, next: "stance", clip: { n: "bow_aim", from: 0.6, sp: 1.35, sword: false, fade: 0.1 }, keys: [{ t: 0.25, p: { rx: -0.35, spin: 0 }, e: "io" }, { t: 0.95, p: { rx: -0.35, spin: 0 } }, { t: 1.2, p: "stance", e: "io" }],
  ev: [[0.02, { k: "bow", on: true }], [0.5, { k: "proj", what: "arrow", from: "hL", dur: 0.13, power: 1 }], [0.5, { k: "bow", on: false }], [0.5, { k: "clip", clip: { n: "bow_shoot", from: 0.02, sp: 1.3, sword: false, fade: 0.03 } }], [0.72, { k: "proj", what: "arrow", from: "hL", dur: 0.13, power: 2 }]] };
const over = (n: string, clip: ClipRef, o: Partial<ActionDef> = {}): ActionDef => ({ ...ACTIONS[n], clip, ...o });
/** the engine's own actions, as this kind of fighter performs them */
export const UNI: Record<string, ActionDef> = {
  stance: over("stance", { n: "sword_idle", from: 0, sp: 1, loop: true, fade: 0.18 }),
  tired: over("tired", { n: "sword_idle", from: 0, sp: 1.5, loop: true }),
  block: over("block", { n: "sword_block", from: 0.12, sp: 0.62 }),
  blockHit: over("blockHit", { n: "sword_block", from: 0.3, sp: 0.7, fade: 0.04 }),
  hitLight: over("hitLight", { n: "sword_hit", from: 0.1, sp: 1.8, fade: 0.04 }),
  hitHeavy: over("hitHeavy", { n: "sword_hit", from: 0.08, sp: 1.25, fade: 0.04 }),
  hitBody: over("hitBody", { n: "sword_hit", from: 0.1, sp: 1.6, fade: 0.04 }),
  winFist: over("winFist", { n: "game_cheer", from: 0, sp: 1, sword: false, fade: 0.2 }),
  bow: over("bow", { n: "game_cheer", from: 0, sp: 1, sword: false, fade: 0.2 }),
  collapse: over("collapse", { n: "knockdown", from: 0.15, sp: 1.05, sword: false }, { keys: [{ t: 0, p: "stance" }, { t: 2, p: "stance" }] }),
};
