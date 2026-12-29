// components/fight/finishers.ts — the list of finishing moves, three per faction. Stylised, no gore: the loser shatters, turns to
// petals / ash / stone / gold, is swallowed, sealed away or burnt out of existence by magic — never anything bloody.
// Written here: Wandering Storm and Imperial Decree. classicFinishers.ts has the other familiar names, mythicFinishers.ts the
// third of every faction. Times are seconds of fight time (slow-mo stretches them); poses override the stance (moves.ts).
import * as THREE from "three";
import type { FinCtx } from "./stage";
import { POSES, type Key } from "./moves";
import type { Pose, Vec3 } from "./rig";
import { CLASSIC } from "./classicFinishers";
import { MYTHIC } from "./mythicFinishers";
import { crescent, pillar, plume, spirit, type Spirit } from "./elements";
import { bolt, burnAway, chargeBlade, crackFloor, crawl, heave, shockwave, stormDragon } from "./mythic";

export interface Finisher { id: string; name: string; faction: string; dur: number; steps: [number, (c: FinCtx) => void][] }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const S = POSES;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export const FINISHERS: Record<string, Finisher[]> = {};
function add(f: Finisher) { (FINISHERS[f.faction] ||= []).push(f); }
export function finishersFor(faction: string): Finisher[] { return FINISHERS[faction] || FINISHERS.samurai; }
export function autoFinisher(faction: string): Finisher { const l = finishersFor(faction); return l[Math.floor(Math.random() * l.length)]; }

type PP = Partial<Pose>;
const k = (t: number, p: PP | string, e?: Key["e"]): Key => ({ t, p: typeof p === "string" ? p : ({ ...S.stance, ...p } as Pose), e });
const mix = (...ps: PP[]): PP => Object.assign({}, ...ps);
const back = (c: FinCtx) => c.act(c.D, [k(0, "dizzyA"), k(0.8, "dizzyB", "io"), k(1.6, "dizzyA", "io")], undefined, true);

// ── RONIN ─────────────────────────────────────────────────────────────────────
add({
  id: "ronin-storm", name: "Wandering Storm", faction: "ronin", dur: 9.6,
  steps: (() => {
    const at = (rx: number, o: PP = {}): Key["p"] => ({ ...S.stance, rx, ...o } as Pose); const BLUE = "#7cc8ff"; let blade = { stop() {} }, dx = 0, burn: ReturnType<typeof burnAway> | null = null;
    const thunder = (c: FinCtx, flash: number, shake: number, vol = 1) => { c.sfx("thunder", vol); c.S.mood.flash = Math.max(c.S.mood.flash, flash); c.shake(shake); };
    const strike = (c: FinCtx, to: () => THREE.Vector3, o: Parameters<typeof bolt>[3] = {}) => { const e = to(), top = e.clone().add(V(rnd(-1.2, 1.2), 8, -2.5)); bolt(c.fx, () => top, to, { color: BLUE, width: 0.07, life: 0.45, forks: 8, ...o }); };
    const tip = (c: FinCtx) => () => c.A.blade()?.[1] ?? c.A.rig.hand("R");
    const sx = (c: FinCtx) => c.sideX(c.A);
    const cutcam = (c: FinCtx, x: number, y: number, z: number, lx: number, ly: number, lz: number, fov: number, ease = 99) => c.cam({ pos: V(x * sx(c), y, z), look: V(lx * sx(c), ly, lz), fov }, ease);
    const blow = (c: FinCtx, part: "HEAD" | "CHEST" | "BELLY", power: 1 | 2 | 3) => { c.hit(power, undefined, part, BLUE, "blade"); c.stop(0.09 + power * 0.03); c.clip(c.D, { n: "sword_hit", from: 0.12, sp: 1.5, fade: 0.03, sword: false }, [{ t: 0, p: at(-0.05 * power) }, { t: 0.3, p: at(-0.12 * power), e: "out" }]); crawl(c.fx, c.D, 0.45); };
    return [
      // I. the call
      [0, (c) => { c.S.mood.dark = 1; c.S.mood.wind = 2.4; c.sfx("wind"); cutcam(c, -0.55, 0.42, 2.15, -0.78, 1.25, 0, 40); c.clip(c.A, { n: "sword_combo2", from: 1.42, sp: 0.62, fade: 0.2 }, [{ t: 0.3, p: at(0, { spin: -1.0 }), e: "io" }]); back(c); }],
      [0.05, (c) => c.cam({ pos: V(-0.35 * sx(c), 0.5, 2.5), look: V(-0.78 * sx(c), 1.45, 0), fov: 44 }, 0.9)],
      [0.62, (c) => { c.clip(c.A, { n: "sword_combo2", from: 1.81, sp: 0.04, fade: 0.02 }, [{ t: 0, p: at(0, { spin: -1.0 }) }]); }],
      [0.75, (c) => { strike(c, tip(c), { life: 0.75, width: 0.11, forks: 12 }); thunder(c, 1.5, 2.2); c.sfx("zap"); c.stop(0.1); blade = chargeBlade(c.fx, c.A, BLUE); shockwave(c.fx, c.at(c.A, 0, 0), 2.4, 0.7); crawl(c.fx, c.A, 0.8); }],
      [0.95, (c) => { strike(c, () => V(-2.6, 0, -2.2)); strike(c, tip(c), { life: 0.4 }); thunder(c, 1, 1, 0.6); }],
      [1.2, (c) => { strike(c, () => V(2.9, 0, -3)); c.S.mood.flash = 1; }],
      // II. three cuts, each from its own angle, and the launch
      [1.42, (c) => { cutcam(c, 0.0, 1.05, 3.1, 0.1, 1.05, 0, 36); c.sfx("vanish", 0.7); c.fx.smoke(c.A.center(), "#26344a", 8, 0.5, true); c.clip(c.A, { n: "sword_combo", from: 0.46, sp: 1.45, fade: 0.03 }, [{ t: 0, p: at(0) }, { t: 0.16, p: at(0.55), e: "snap" }, { t: 1.6, p: at(0.6), e: "io" }]); }],
      [1.7, (c) => blow(c, "CHEST", 2)],
      [2.02, (c) => cutcam(c, 1.75, 1.35, 1.75, 0.45, 1.2, 0, 40)],
      [2.32, (c) => blow(c, "BELLY", 2)],
      [2.58, (c) => cutcam(c, -1.35, 0.55, 1.9, 0.5, 1.2, 0, 42)],
      [2.92, (c) => { blow(c, "HEAD", 3); c.flash(BLUE, 0.6); thunder(c, 0.8, 1.6, 0.5); }],
      [3.2, (c) => { c.cam({ pos: V(0.1 * sx(c), 0.35, 3.3), look: V(0.45 * sx(c), 1.35, 0), fov: 44 }, 12); c.sfx("swing_kick"); c.clip(c.A, { n: "flip_kick", from: 0.24, sp: 1.35, fade: 0.05, sword: false }, [{ t: 0, p: at(0.6) }, { t: 0.3, p: at(0.5), e: "io" }]); }],
      [3.66, (c) => { c.hit(3, undefined, "CHEST", BLUE, "foot"); c.sfx("kick_hit"); c.sfx("punch_heavy"); c.stop(0.16); c.sfx("explosion_small"); strike(c, () => c.D.center(), { width: 0.05 }); thunder(c, 0.9, 2.2, 0.6); shockwave(c.fx, c.at(c.D, 0, 0), 2, 0.6);
        c.act(c.D, [k(0.12, mix(S.launch, { rx: 0, ry: 0, tumble: -0.35 }), "snap"), k(2.6, mix(S.launch, { rx: 0, ry: 0, tumble: -0.55 }), "io")]);
        const R = c.D.rig; let y = 0; c.fx.animate(new THREE.Object3D(), 9, (_o, t) => { if (c.S.fin?.def.id !== "ronin-storm") return; if (dx) return; y = 1.75 * (1 - Math.exp(-t * 3.4)) + Math.sin(t * 2.4) * 0.05; R.offset.y = y; }); }],
      [3.72, (c) => c.slow(0.42, 0.5)],
      [3.85, (c) => crawl(c.fx, c.D, 3.2, BLUE, 14)],
      // III. the dragon
      [4.05, (c) => { dx = 0; const D = c.D.rig.root.position.x, s = sx(c); cutcam(c, 0.42, 0.75, 1.2, 0.14, 2.35, -7, 40); c.S.mood.dark = 0.75; c.S.mood.wind = 3; c.clip(c.A, { n: "sword_combo2", from: 1.5, sp: 0.8, fade: 0.02 }, [{ t: 0, p: at(0.1, { spin: -0.3 }) }]); c.sfx("dragon", 1.2); thunder(c, 1.2, 1.4);
        const path = [V(1.5 * s, 13, -34), V(0.6 * s, 7.5, -22), V(0.2 * s, 2.9, -13), V(0.15 * s, 2.35, -7), V(1.9 * s, 2.3, -2.9), V(3.3 * s, 2.7, -0.4), V(2.5 * s, 3.9, 1.3), V(0.1 * s, 4.7, 0.9), V(-2.4 * s, 4.7, -0.9), V(-2.9 * s, 5.4, -2.9), V(-0.9 * s, 6.7, -2.7), V(D - 0.1 * s, 6.7, -0.7), V(D, 4.6, 0), V(D, 2.2, 0), V(D, 0, 0), V(D, -5, 0), V(D, -18, 0)];
        const cv = new THREE.CatmullRomCurve3(path, false, "centripetal"); cv.arcLengthDivisions = 600; const len = cv.getLength(); let hit = 0, bd = 9; for (let i = 0; i <= 600; i++) { const u = i / 600, d = cv.getPointAt(u).distanceTo(V(D, 2.6, 0)); if (u > 0.5 && d < bd) { bd = d; hit = u * len; } }
        const T = 2.55; stormDragon(c.fx, path, (t) => { const u = t / T; return u < 1 ? hit * (0.36 + 0.50 * u + 0.14 * Math.pow(u, 6)) : hit + (t - T) * 26; }, 4.1, { color: BLUE, length: 17, radius: 0.46, head: 1.6, roar: (t) => (t < 1.1 ? Math.sin(Math.min(1, t / 1.1) * 3.14) : t > 1.9 ? 1 : 0.25 + 0.2 * Math.sin(t * 6)) }); }],
      [4.06, (c) => c.cam({ pos: V(0.36 * sx(c), 0.85, 0.7), look: V(0.16 * sx(c), 2.3, -7), fov: 34 }, 1.4)],
      [4.95, (c) => { cutcam(c, 0.1, 0.42, 4.2, 0.35, 2.0, -1.5, 58); c.shake(1.6); c.sfx("wind_short"); }],
      [5.0, (c) => c.cam({ pos: V(-0.25 * sx(c), 0.4, 4.5), look: V(0.4 * sx(c), 2.2, -1), fov: 60 }, 0.9)],
      [4.35, (c) => c.clip(c.A, { n: "sword_combo2", from: 1.81, sp: 0.04, fade: 0.02 }, [{ t: 0, p: at(0.1, { spin: -0.3 }) }])],
      ...[4.5, 4.95, 5.4, 5.8].map((t, i) => [t, (c: FinCtx) => { const p = [V(-4, 0, -3.6), V(3.4, 0, -4), V(-2.4, 0, -4.4), V(4.2, 0, -2)][i]; strike(c, () => p, { life: 0.35 }); thunder(c, 0.8, 0.8, 0.45); }] as [number, (c: FinCtx) => void]),
      [5.55, (c) => { c.sfx("dragon", 1.1); c.cam({ pos: V(-0.35 * sx(c), 0.5, 4.5), look: V(0.45 * sx(c), 2.5, -0.2), fov: 58 }, 4); }],
      [6.2, (c) => c.clip(c.A, { n: "sword_down_slash", from: 0.09, sp: 1.25, fade: 0.08 }, [{ t: 0, p: at(0.1, { spin: -0.3 }) }, { t: 0.3, p: at(0.15, { spin: -0.1 }), e: "io" }])],
      [6.58, (c) => { c.sfx("explosion_small"); c.slow(0.3, 0.32); c.look(c.D, "glow", 0.7, BLUE); }],
      [6.72, (c) => { // the fall
        dx = 1; const R = c.D.rig; c.look(c.D, "none", 0); R.tint("none"); let v = 0; c.fx.animate(new THREE.Object3D(), 0.6, (_o, t) => { v = Math.min(1, t / 0.05); R.offset.y = Math.max(0, R.offset.y * (1 - v)); });
        c.clip(c.D, { n: "knockdown", from: 1.3, sp: 0.9, sword: false, fade: 0.02 }, [{ t: 0, p: at(0) }]); const p = c.D.rig.root.position.clone().setY(0.02);
        c.sfx("explosion"); c.sfx("rocks"); c.sfx("punch_heavy"); thunder(c, 2.2, 4.5); c.flash("#dcefff", 1.1); c.stop(0.2); crackFloor(c.fx, p, 2.7, 6, BLUE); heave(c.fx, p, 1.25, 5); shockwave(c.fx, p, 5.2, 1.1); shockwave(c.fx, p, 2.6, 0.7, "#dff2ff"); bolt(c.fx, () => p.clone().setY(9), () => p, { color: "#cfeaff", width: 0.22, life: 0.7, forks: 10, rough: 0.05 }); c.fx.sparks(p, "#dff2ff", 60, 9, 0.7);
        cutcam(c, -0.5, 1.5, 4.6, 0.35, 0.95, 0, 46); }],
      ...[6.8, 6.92, 7.05, 7.2, 7.4].map((t, i) => [t, (c: FinCtx) => { const p = c.D.rig.root.position.clone().add(V(rnd(-0.5, 0.5), 0, rnd(-0.4, 0.4))); strike(c, () => p, { width: 0.12 - i * 0.012, life: 0.35 }); thunder(c, 1.3 - i * 0.15, 2 - i * 0.3, 0.5); }] as [number, (c: FinCtx) => void]),
      [7.05, (c) => { c.slow(0.5, 0.9); crawl(c.fx, c.D, 2, BLUE, 30); }],
      // the end: he turns away while the body goes up in sparks
      [7.55, (c) => { c.S.mood.dark = 0.9; c.S.mood.wind = 1.4; cutcam(c, -1.75, 0.85, 1.9, -0.1, 0.85, -0.1, 38); c.cam({ pos: V(-1.45 * sx(c), 0.85, 2.7), look: V(-0.05 * sx(c), 1.12, -0.1), fov: 42 }, 99); c.clip(c.A, { n: "sword_idle", from: 0.2, sp: 0.6, loop: true, fade: 0.3 }, [{ t: 0.5, p: at(-0.05, { spin: -1.75 }), e: "io" }]);
        burn = burnAway(c.D, BLUE, c.fx.hdr); c.sfx("ash"); const pts = c.D.bodyPoints(); c.fx.animate(new THREE.Object3D(), 1.5, (_o, _t, u) => { burn!.set(u); if (Math.random() < 0.7) { const q = pts[Math.floor(Math.random() * pts.length)]; c.fx.sprite(q.clone().add(V(rnd(-0.1, 0.1), rnd(0, 0.15), rnd(-0.1, 0.1))), Math.random() < 0.5 ? "#dff2ff" : BLUE, rnd(0.03, 0.08), rnd(0.7, 1.4), { vel: V(rnd(-0.3, 0.3), rnd(0.8, 2), rnd(-0.3, 0.3)), grow: -0.5 }); } }); }],
      [8.2, (c) => { blade.stop(); c.title("WANDERING STORM"); strike(c, () => V(1.5, 0, -5), { width: 0.12, life: 0.6, forks: 14 }); thunder(c, 1.6, 1.6); }],
      [9.1, (c) => { c.end("vanish"); burn?.set(0); blade.stop(); }],
      [9.15, (c) => { c.S.mood.dark = 0; c.cam("wide", 2); }],
    ] as [number, (c: FinCtx) => void][];
  })(),
});

// ── SHOGUN ────────────────────────────────────────────────────────────────────
add({ // the Shogun calls his dead: a spirit army, then a warlord as tall as the castle
  id: "shogun-decree", name: "Imperial Decree", faction: "shogun", dur: 11,
  steps: (() => {
    const at = (rx: number, o: PP = {}): Key["p"] => ({ ...S.stance, rx, ...o } as Pose); const G = "#ffc24a", W = "#fff0c0"; let army: Spirit[] = [], giant: Spirit | null = null, air = 0;
    const sx = (c: FinCtx) => c.sideX(c.A);
    const cut = (c: FinCtx, x: number, y: number, z: number, lx: number, ly: number, lz: number, fov: number, ease = 99) => c.cam({ pos: V(x * sx(c), y, z), look: V(lx * sx(c), ly, lz), fov }, ease);
    const face = (c: FinCtx, s: Spirit, to: THREE.Vector3) => { s.root.rotation.y = Math.atan2(to.x - s.root.position.x, to.z - s.root.position.z); };
    const boom = (c: FinCtx, flash: number, shake: number) => { c.S.mood.color = G; c.S.mood.flash = Math.max(c.S.mood.flash, flash); c.shake(shake); };
    /** one of the dead runs through him: starts at (x,z), out the other side */
    const pass = (c: FinCtx, i: number, x: number, z: number, clip: string, from: number, part: "HEAD" | "CHEST" | "BELLY") => { const s = army[i]; const D = c.D.rig.root.position.clone(); const a = V(x * sx(c), 0, z), b = D.clone().add(D.clone().sub(a).setY(0).normalize().multiplyScalar(2.6)), m = D.clone().add(a.clone().sub(D).setY(0).normalize().multiplyScalar(0.8)); c.sfx("swing_blade");
      if (s) { s.root.position.copy(a); face(c, s, D); s.k = 1.25; s.play("sword_run", { loop: true, sp: 1.5, fade: 0.04 }); c.S.later(0.12, () => s.play(clip, { from, sp: 1.5, fade: 0.08 })); let t = 0; c.fx.add({ update: (dt) => { t += dt; if (t < 0.26) s.root.position.lerpVectors(a, m, t / 0.26); else s.root.position.lerpVectors(m, b, Math.min(1, (t - 0.26) / 0.4)); if (t > 0.6) { s.end(0.3); return false; } return true; } }); }
      c.S.later(0.28, () => { c.hit(2, undefined, part, G, "blade"); c.stop(0.07); const p = c.D.rig.part(part); crescent(c.fx, p, G, 0.95, 0.26); c.fx.shards([p], "#ffcc55", { n: 16, speed: 2.6, emissive: 0.6, metal: 1, size: 0.026, life: 0.8, from: p }); boom(c, 0.55, 1); c.clip(c.D, { n: "sword_hit", from: 0.12, sp: 1.7, fade: 0.03, sword: false }, [{ t: 0, p: at(-0.04 * (i % 3)) }, { t: 0.25, p: at(-0.08 * (i % 3)), e: "out" }]); }); };
    return [
      // I. the summons
      [0, (c) => { air = 0; army = []; giant = null; c.S.mood.dark = 0.9; c.S.mood.color = G; c.S.mood.wind = 1.8; c.sfx("wind"); c.sfx("conch"); cut(c, -0.5, 0.45, 2.1, -0.78, 1.2, 0, 40); c.clip(c.A, { n: "sword_combo2", from: 1.42, sp: 0.62, fade: 0.2 }, [{ t: 0.3, p: at(0, { spin: -1.0 }), e: "io" }]); back(c); }],
      [0.05, (c) => c.cam({ pos: V(-0.3 * sx(c), 0.55, 2.6), look: V(-0.78 * sx(c), 1.4, 0), fov: 44 }, 0.9)],
      [0.62, (c) => c.clip(c.A, { n: "sword_combo2", from: 1.81, sp: 0.04, fade: 0.02 }, [{ t: 0, p: at(0, { spin: -1.0 }) }])],
      [0.7, (c) => { const p = c.at(c.A, 0, 0); c.sfx("bell"); c.sfx("gold"); c.fx.seal(p.clone().setY(0.05), G, 3.2, 3.2, { ch: "将", spin: 0.7 }); pillar(c.fx, p, G, 0.55, 1.1); shockwave(c.fx, p, 4.5, 1, G); boom(c, 1.3, 1.8); c.stop(0.08); }],
      // the ranks stand up out of the ground behind him
      [1.05, (c) => { cut(c, 1.6, 0.85, 3.4, -1.3, 1.25, -1.2, 46); c.cam({ pos: V(1.15 * sx(c), 1.35, 4.3), look: V(-1.1 * sx(c), 1.35, -1.6), fov: 50 }, 0.8); const n = c.fx.hdr > 1.2 ? 9 : 5; const pos = [[-1.75, -0.95], [-1.85, 0.75], [-2.7, -0.1], [-0.9, -1.7], [-2.7, -1.6], [-1.8, -2.5], [-3.6, -0.9], [-0.4, -2.9], [-3.4, -2.7]];
        for (let i = 0; i < n; i++) c.S.later(0.05 + i * 0.07, () => { const s = spirit(c.S, c.A, { color: G, life: 9, k: 0.95, solid: 0.34 }); if (!s) return; const q = V(pos[i][0] * sx(c), -1.7, pos[i][1]); s.root.position.copy(q); s.root.rotation.y = sx(c) * Math.PI / 2; army[i] = s; plume(c.fx, () => q.clone().setY(0), { color: G, core: W, w: 0.7, h: 1.9, life: 0.7 }); let t = 0; c.fx.add({ update: (dt) => { t += dt; const u = Math.min(1, t / 0.55); s.root.position.y = -1.7 * Math.pow(1 - u, 3); return u < 1; } }); if (i % 3 === 0) c.sfx("magic_launch", 0.5); }); }],
      [1.95, (c) => { c.sfx("swing_blade"); army.forEach((s, i) => c.S.later((i % 4) * 0.04, () => s.play("sword_combo2", { from: 1.42, sp: 0.9 }))); c.shake(0.8); c.sfx("rocks", 0.5); }],
      // II. the charge
      [2.5, (c) => { cut(c, -0.2, 0.7, 2.2, -0.7, 1.2, 0, 40); c.sfx("conch"); c.clip(c.A, { n: "sword_down_slash", from: 0.42, sp: 1.3, fade: 0.05 }, [{ t: 0, p: at(0, { spin: -0.5 }) }, { t: 0.4, p: at(0.1, { spin: -0.2 }), e: "io" }]); }],
      [2.8, (c) => { cut(c, 1.7, 1.2, 2.5, 0.3, 1.1, 0, 42); pass(c, 0, -2.2, -0.9, "sword_combo", 0.62, "CHEST"); }],
      [3.22, (c) => { cut(c, -0.5, 0.5, 2.5, 0.75, 1.15, 0, 42); pass(c, 1, -0.9, 2.3, "sword_down_slash", 0.40, "HEAD"); }],
      [3.62, (c) => { cut(c, 0.6, 1.7, 3.0, 0.7, 1.0, 0, 40); pass(c, 2, 3.4, -1.6, "sword_combo", 0.62, "BELLY"); }],
      [3.98, (c) => pass(c, 3, -1.3, -2.1, "sword_down_slash", 0.40, "HEAD")],
      // his own boot
      [4.4, (c) => { cut(c, 0.15, 0.4, 3.1, 0.35, 1.25, 0, 44); c.sfx("swing_kick"); c.clip(c.A, { n: "side_kick", from: 0.24, sp: 1.2, fade: 0.05, sword: false }, [{ t: 0, p: at(0.35) }, { t: 0.3, p: at(0.5), e: "io" }, { t: 1.4, p: at(0.2), e: "io" }]); }],
      [4.74, (c) => { c.hit(3, undefined, "CHEST", G, "foot"); c.sfx("kick_hit"); c.sfx("punch_heavy"); c.sfx("explosion_small"); c.stop(0.17); boom(c, 1, 2.6); shockwave(c.fx, c.at(c.D, 0, 0), 2.4, 0.6, G); c.act(c.D, [k(0.12, mix(S.launch, { rx: 0, ry: 0, tumble: -0.35 }), "snap"), k(2.6, mix(S.launch, { rx: 0, ry: 0, tumble: -0.55 }), "io")]);
        const R = c.D.rig; c.fx.animate(new THREE.Object3D(), 9, (_o, t) => { if (c.S.fin?.def.id !== "shogun-decree" || air) return; R.offset.y = 1.55 * (1 - Math.exp(-t * 3.2)) + Math.sin(t * 2.4) * 0.05; }); }],
      [4.8, (c) => c.slow(0.42, 0.5)],
      // III. the warlord behind the castle wall
      [5.15, (c) => { const s = sx(c); c.S.mood.dark = 1; c.S.mood.wind = 3; c.sfx("dragon", 0.7); c.sfx("rocks"); c.sfx("bell", 0.7); boom(c, 0.9, 2.2); cut(c, 0.25, 0.35, 4.6, -0.1, 2.2, -3, 58); c.cam({ pos: V(0.15 * s, 0.4, 5.0), look: V(0.05 * s, 3.0, -4), fov: 62 }, 1.3); army.slice(4).forEach((q) => q?.end(0.5));
        c.clip(c.A, { n: "sword_combo2", from: 1.5, sp: 0.8, fade: 0.15 }, [{ t: 0.25, p: at(0.0, { spin: -0.4 }), e: "io" }]); giant = spirit(c.S, c.A, { color: G, scale: 4.3, life: 5, k: 1.1, solid: 0.5 }); const g = giant; if (g) { g.root.position.set(-1.5 * s, -7, -4.6); g.root.rotation.y = Math.atan2(2.2 * s, 4.6); g.play("sword_combo2", { from: 1.3, sp: 0.36 }); let t = 0; c.fx.add({ update: (dt) => { t += dt; const u = Math.min(1, t / 1.1); g.root.position.y = -7 * Math.pow(1 - u, 2.4); return u < 1; } }); }
        for (let i = 0; i < 5; i++) c.S.later(i * 0.12, () => plume(c.fx, () => V((-3.4 + i * 0.95) * s, -0.4, -3.9), { color: G, core: W, w: 1.6, h: 4, life: 1.1 })); }],
      [5.55, (c) => c.clip(c.A, { n: "sword_combo2", from: 1.81, sp: 0.04, fade: 0.02 }, [{ t: 0, p: at(0.0, { spin: -0.4 }) }])],
      [6.35, (c) => { c.shake(0.9); c.sfx("wind_short"); c.S.mood.flash = 0.7; }],
      [6.7, (c) => { c.sfx("swing_heavy"); c.clip(c.A, { n: "sword_down_slash", from: 0.19, sp: 1.25, fade: 0.07 }, [{ t: 0, p: at(0, { spin: -0.3 }) }, { t: 0.35, p: at(0.1, { spin: -0.1 }), e: "io" }]); giant?.play("sword_down_slash", { from: 0.36, sp: 0.85, fade: 0.1 }); }],
      [7.02, (c) => { c.slow(0.35, 0.25); c.look(c.D, "glow", 0.6, G); }],
      [7.14, (c) => { air = 1; const R = c.D.rig; c.look(c.D, "none", 0); R.tint("none"); c.fx.animate(new THREE.Object3D(), 0.5, (_o, t) => { R.offset.y = Math.max(0, R.offset.y * (1 - Math.min(1, t / 0.05))); }); c.clip(c.D, { n: "sword_hit", from: 0.22, sp: 0.02, fade: 0.02, sword: false }, [{ t: 0, p: at(0) }]);
        const p = R.root.position.clone().setY(0.02); c.sfx("explosion"); c.sfx("rocks"); c.sfx("bell"); boom(c, 2, 4.5); c.flash("#fff2cc", 1); c.stop(0.2); crescent(c.fx, p.clone().setY(1.6), W, 3.2, 0.4, undefined, 1.35 * sx(c)); pillar(c.fx, p, G, 0.7, 0.9, 12); crackFloor(c.fx, p, 2.7, 5, G); heave(c.fx, p, 1.25, 4.2, "#5a4a30"); shockwave(c.fx, p, 5.2, 1.1, G); c.fx.sparks(p, "#ffe9b0", 60, 9, 0.7); cut(c, -0.6, 1.3, 4.7, 0.3, 1.1, 0, 46); }],
      // what is left of him is gold
      [7.3, (c) => { c.sfx("gold"); c.slow(0.55, 0.6); c.fx.animate(new THREE.Object3D(), 0.55, (_o, _t, u) => c.look(c.D, "gold", u)); giant?.end(0.9); }],
      [8.0, (c) => { c.S.mood.wind = 1.2; c.S.mood.dark = 0.7; cut(c, -1.55, 0.85, 2.7, -0.05, 1.1, -0.1, 42); c.clip(c.A, { n: "sword_idle", from: 0.2, sp: 0.6, loop: true, fade: 0.3 }, [{ t: 0.5, p: at(-0.05, { spin: -1.75 }), e: "io" }]); }],
      [9.0, (c) => { c.end("gold"); c.sfx("shatter"); boom(c, 1.1, 1.8); c.fx.shards([c.at(c.D, 0, 1)], "#ffcc55", { n: 90, speed: 4, emissive: 0.5, metal: 1, size: 0.045, life: 1.8, from: c.at(c.D, 0, 0.8) }); shockwave(c.fx, c.at(c.D, 0, 0), 3, 0.7, G); c.title("IMPERIAL DECREE"); c.slow(0.4, 0.5); }],
      [10.5, (c) => { c.S.mood.dark = 0; giant = null; army.forEach((q) => q?.end(0.2)); c.cam("wide", 2); }],
    ] as [number, (c: FinCtx) => void][];
  })(),
});

export function pickFinisher(faction: string, seed: number): Finisher { const l = finishersFor(faction); return l[Math.abs(Math.floor(seed)) % l.length]; }
export type { Vec3 };

CLASSIC.forEach(add);
MYTHIC.forEach(add);
