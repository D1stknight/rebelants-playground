// components/fight/classicFinishers.ts — the first two finishers of every faction, told again in the style of
// mythicFinishers.ts (same names, same ids). They use the faction's first power (elements.ts) and what made them famous.
import * as THREE from "three";
import type { Finisher } from "./finishers";
import { POSES, type Key } from "./moves";
import { crackFloor, chargeBlade, heave, shockwave, stormDragon } from "./mythic";
import { crescent, ELEMENTS, pillar, plume, spirit, splash, type Spirit } from "./elements";
import { bird, giantHand, greatBell, gunGeo, iceBurst, peak, shaftGeo, spearGeo, starGeo, sunBall, swarm, tentacle } from "./powers";
import { CUT, film, k, low, RAISE, REST, type Dir, type Step } from "./mythicFinishers";
import { makeWeapon } from "./weapons";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), S = POSES;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (x: number) => Math.max(0, Math.min(1, x)), smooth = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); }, lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const E = (f: string) => ELEMENTS[f].c;
export const CLASSIC: Finisher[] = [];
type Burn = { set: (v: number) => void } | null;

// ── small things many of them share ──────────────────────────────────────────
/** a run of recorded cuts: each step in lands one */
const cutrun = (d: Dir, clip: string, from: number, sp: number, rx: number) => { const { c } = d; if (c.A.mo) c.clip(c.A, { n: clip, from, sp, fade: 0.05 }, [k(0, { rx: rx - 0.3 }), k(0.16, { rx }, "out"), k(3, { rx: rx + 0.05 }, "io")]); else c.act(c.A, [k(0.12, { ...RAISE, rx: rx - 0.1 }, "out"), k(0.26, { ...CUT, rx }, "snap"), k(0.5, { ...RAISE, rx }, "io"), k(0.62, { ...CUT, rx: rx + 0.05 }, "snap"), k(0.9, { ...RAISE, rx }, "io"), k(1.02, { ...CUT, rx: rx + 0.08 }, "snap"), k(9, { ...CUT, rx: rx + 0.08 })]); };
const hide = (d: Dir, on: boolean) => { d.c.A.rig.visible = !on; d.c.A.rig.model.visible = !on; };
const vanish = (d: Dir, on: boolean, col = "#0b1a1c") => { d.c.sfx("vanish"); d.c.fx.smoke(d.c.A.center(), col, 14, 0.6, true); hide(d, on); };
const line = (d: Dir, p: THREE.Vector3, a: number, L: number, w = 0.022, life = 0.35, col = d.col) => { const q = V(Math.cos(a) * L, Math.sin(a) * L, 0.15); d.c.fx.beam(p.clone().sub(q), p.clone().add(q), col, w, life); };

// ═════════ KENSHI ════════════════════════════════════════════════════════════
{ let drop: () => void = () => {};
  CLASSIC.push(film("kenshi-stars", "Shadow Star Storm", "kenshi", 9.2, [
    [0, (d) => { d.mood(0.95, 1.4); d.daze(); d.push(-0.3); d.c.sfx("wind_short"); d.cut([-1.5, 1.0, 1.9], [-0.9, 1.25, 0], 40); d.glide([-1.2, 0.9, 2.5], [-0.7, 1.4, -0.2], 46); }],
    [0.6, (d) => { const c = d.c, n = low(d) ? 40 : 90, D = () => c.D.rig.part("CHEST"), from = c.A.center(); c.sfx("star_throw"); c.sfx("magic_charge"); d.boom(0.5, 0.8);
      swarm(c.fx, starGeo(), n, d.col, 5.2, (i, t) => { const g = (i / n) * 0.9, ring = i % 3, a = i * 2.399 + t * (2.4 + ring * 0.9), R = 1.25 + ring * 0.45, h = 0.2 + ((i * 7) % 23) / 23 * 2.5, C = V(d.d.x, 0, 0); if (t < g) return null; const orbit = C.clone().add(V(Math.cos(a) * R, h, Math.sin(a) * R * 0.9)); const l = smooth((t - g) / 0.5); let p = from.clone().lerp(orbit, l); const go = 2.55 + (i / n) * 1.35; if (t > go) { const u = (t - go) / 0.14, to = D().add(V(0, ((i % 9) - 4) * 0.1, 0)); if (u > 1.3) return null; p = orbit.lerp(to, Math.min(1, u) * 0.94); } const s = t * 22 + i; return { p, dir: V(Math.cos(s), Math.sin(s), Math.sin(i) * 0.5), s: 1.25 }; }, 0.8); }],
    [1.2, (d) => { d.c.sfx("wind"); d.cut([0.2, 0.35, 4.2], [0.35, 1.3, 0], 48); d.glide([0.5, 0.45, 3.6], [0.42, 1.35, 0], 46, 0.6); d.c.fx.tornado(() => d.d, d.col, 2.4, 3); }],
    [2.5, (d) => { d.cut([1.6, 1.5, 2.0], [0.4, 1.2, 0], 42); d.slash(-0.3, -0.2); }],
    ...[3.2, 3.42, 3.64, 3.86, 4.08, 4.3, 4.5].map((t, i): Step => [t, (d) => { d.c.sfx("star_hit"); d.reel(i === 6 ? 2 : 1, (["CHEST", "HEAD", "BELLY"] as const)[i % 3], "blade", 0.025); d.boom(0.35, 0.8); }]),
    [4.65, (d) => { drop = d.hang("kenshi-stars", () => 0.9, -0.3); d.raise(-0.3, -0.4, 0.4); d.cut([-0.4, 0.35, 4.5], [0.0, 1.9, -0.5], 54); d.c.sfx("magic_charge"); d.c.S.mood.dark = 1; }],
    [4.85, (d) => { const c = d.c, x = d.d.x; swarm(c.fx, starGeo(), 1, "#c8fff4", 2.4, (_i, t) => { const u = clamp((t - 1.05) / 0.3); const p = d.v(-2.6, 2.4, -1.6).lerp(V(x, 1.75, 0), Math.pow(u, 1.6)); if (t > 1.35) p.lerp(d.v(6, 1.2, 1.5), clamp((t - 1.5) / 0.6)); const s = t * 26; return { p, dir: V(Math.cos(s), Math.sin(s), 0), s: 6.5 * smooth(t / 0.8) }; }, 0.9); c.sfx("dragon", 0.5); }],
    [5.75, (d) => d.slash(-0.3, -0.15, 0.45)],
    [6.2, (d) => { const c = d.c, p = c.D.center(); d.reel(3, "CHEST", "blade", 0.22); c.sfx("slash_hit"); c.sfx("explosion_small"); d.boom(1.8, 3.6); line(d, p, 0.25, 4, 0.05, 0.5, "#e8fffb"); c.fx.sparks(p, "#dffff8", 60, 8, 0.7); c.slow(0.4, 0.5); }],
    [6.65, (d) => { const c = d.c; drop(); c.end("shatter", d.col); d.boom(1.4, 2.4); shockwave(c.fx, d.d, 4, 1, d.col); c.slow(0.5, 0.6); }],
    [7.2, (d) => { d.mood(0.55, 1); d.cut([-1.5, 0.95, 2.5], [-0.4, 1.2, -0.1], 42); d.out("no", -1.4, -0.2); }],
    [7.7, (d) => d.c.title("SHADOW STAR STORM")],
  ], (d) => { drop(); d.c.D.rig.offset.set(0, 0, 0); }, E("kenshi")));
}
{ let burn: Burn = null; const P = [[-1.6, 1.3], [1.9, 1.5], [2.3, -1.0], [0.4, -2.0], [-1.5, -1.3], [0.5, 2.1]];
  CLASSIC.push(film("kenshi-vanish", "Vanishing Blade", "kenshi", 9.4, [
    [0, (d) => { d.mood(1, 0.8); d.daze(); d.raise(0, -0.9, 0.5); d.c.sfx("draw"); d.cut([-0.35, 1.35, 1.7], [-0.75, 1.4, 0], 36); d.glide([-0.45, 1.4, 1.45], [-0.76, 1.45, 0], 34, 0.6); }],
    [0.95, (d) => { vanish(d, true); d.cut([0.9, 1.1, 3.4], [0.35, 1.15, 0], 44); }],
    // eyes all round him
    [1.3, (d) => { const c = d.c, n = low(d) ? 4 : 6; for (let i = 0; i < n; i++) c.S.later(i * 0.12, () => { const s = spirit(c.S, c.A, { color: d.col, life: 5, solid: 0.6, k: 1 }); c.sfx("vanish", 0.5); if (!s) return; const a = d.v(d.d.x * d.sx + P[i][0] * 0.95, 0, P[i][1]), D = d.d; s.root.position.copy(a); s.root.rotation.y = Math.atan2(D.x - a.x, D.z - a.z); c.fx.smoke(a.clone().setY(0.9), "#0b1a1c", 8, 0.5, true); s.play("sword_combo2", { from: 1.6, sp: 0.25 });
        c.S.later(1.15 + i * 0.30 - i * 0.12, () => { if (!d.on("kenshi-vanish")) return; s.play(i % 2 ? "sword_combo" : "sword_down_slash", { from: i % 2 ? 0.64 : 0.43, sp: 1.6, fade: 0.05 }); c.sfx("swing_blade"); const b = D.clone().add(D.clone().sub(a).multiplyScalar(1.1)); let t = 0; c.fx.add({ update: (dt) => { t += dt; s.root.position.lerpVectors(a, b, smooth(t / 0.3)); if (t > 0.45) { s.end(0.2); return false; } return true; } }); c.S.later(0.13, () => { d.reel(i === n - 1 ? 2 : 1, (["CHEST", "HEAD", "BELLY"] as const)[i % 3], "blade", 0.05); line(d, c.D.rig.part("CHEST"), Math.atan2(rnd(-0.6, 0.6), 1) + i, 1.6, 0.02, 0.3); d.boom(0.4, 0.9); }); }); }); }],
    [1.5, (d) => d.glide([-0.6, 1.5, 3.6], [0.4, 1.1, 0], 48, 0.7)],
    [2.9, (d) => { d.cut([1.9, 0.6, 2.4], [0.45, 1.1, 0], 46); }],
    // and then the real one
    [4.75, (d) => { const c = d.c; c.S.mood.dark = 1; c.S.mood.wind = 0.3; d.daze(); d.cut([0.45, 1.2, 2.6], [0.45, 1.25, 0], 34); d.glide([0.45, 1.25, 2.2], [0.45, 1.3, 0], 32, 0.4); }],
    [5.35, (d) => { const c = d.c; c.A.rig.offset.set(0, 0, 0); vanish(d, false); c.sfx("draw"); if (c.A.mo) c.clip(c.A, { n: "sword_combo", from: 0.8, sp: 1.2, fade: 0.01 }, [k(0, { rx: 2.75, spin: 0.2 }), k(0.4, { rx: 2.95, spin: 0.2 }, "out"), k(9, { rx: 2.95, spin: 0.2 })]); else c.act(c.A, [k(0, { ...CUT, rx: 2.6 }), k(9, { ...CUT, rx: 2.7 })]); line(d, c.D.rig.part("CHEST"), 0.06, 5, 0.035, 0.55, "#e8fffb"); c.flash("#dffff8", 0.7); d.boom(1, 0.6); c.sfx("slash_hit"); d.freeze(); c.slow(0.15, 0.7); d.cut([0.9, 0.75, 3.5], [0.95, 1.15, 0], 42); }],
    [6.0, (d) => { const c = d.c, p = c.D.center(); c.sfx("shatter"); c.sfx("explosion_small"); d.boom(1.5, 3); for (let i = 0; i < 7; i++) c.S.later(i * 0.04, () => line(d, p.clone().add(V(0, rnd(-0.4, 0.4), 0)), rnd(-1.4, 1.4), rnd(1.2, 2.4), 0.018, 0.35)); burn = d.burn(d.col, 1.3, "#ffffff"); c.fx.motes([p], d.col, "spirit", 50, 2.4); }],
    [6.9, (d) => { d.cut([1.9, 1.0, 2.6], [1.7, 1.2, 0], 42); d.mood(0.7, 1); if (d.c.A.mo) d.c.clip(d.c.A, { n: "sword_sheathe", from: 0, sp: 0.8, fade: 0.25 }, [k(0, { rx: 2.95, spin: 0.2 }), k(9, { rx: 2.95, spin: 0.9 }, "io")]); }],
    [7.6, (d) => { d.c.title("VANISHING BLADE"); d.c.end("vanish"); burn?.set(0); }],
  ], (d) => { burn?.set(0); hide(d, false); }, E("kenshi")));
}

// ═════════ SAMURAI ═══════════════════════════════════════════════════════════
{ let burn: Burn = null;
  CLASSIC.push(film("samurai-iai", "Iaijutsu", "samurai", 9, [
    // nothing moves but the petals
    [0, (d) => { const c = d.c; d.mood(0.8, 0.5); d.daze(); c.sfx("wind_short"); if (c.A.mo) c.clip(c.A, { n: "sword_sheathe", from: 0.02, sp: 0.02, fade: 0.2 }, [k(0.4, { rx: -0.5, spin: 0 }, "io"), k(9, { rx: -0.5 })]); d.cut([0.0, 0.9, 5.2], [0, 1.1, 0], 38); d.glide([0.0, 0.8, 4.4], [0, 1.1, 0], 36, 0.4); c.fx.motes([V(-1.5, 2.6, 0), V(0, 2.9, 0.3), V(1.4, 2.7, -0.3)], "#ffb0c0", "petals", 60, 4); if (!c.A.mo) d.raise(-0.4, 0, 0.5); }],
    [1.2, (d) => { d.cut([-0.85, 1.5, 1.2], [-1.2, 1.48, 0], 28); d.glide([-0.95, 1.5, 0.95], [-1.22, 1.49, 0], 26, 0.4); d.c.sfx("magic_charge", 0.7); d.c.S.mood.dark = 1; }],
    [2.0, (d) => { const c = d.c; plume(c.fx, () => c.at(c.A, -0.1, 0), { color: d.col, core: "#ffd27a", w: 1.2, h: 1.3, life: 0.9 }); d.cut([0.7, 1.45, 1.25], [0.45, 1.4, 0], 30); }],
    [2.55, (d) => { const c = d.c; c.sfx("draw"); c.sfx("swing_heavy"); d.cut([0.1, 0.6, 4.4], [0.1, 1.1, 0], 44); if (c.A.mo) c.clip(c.A, { n: "sword_combo", from: 0.68, sp: 1.5, fade: 0.01 }, [k(0, { rx: -0.5 }), k(0.09, { rx: 2.9 }, "snap"), k(9, { rx: 3.05 }, "out")]); else c.act(c.A, [k(0.09, { ...CUT, rx: 2.6 }, "snap"), k(9, { ...CUT, rx: 2.7 })]);
      const y = 1.15; c.S.later(0.1, () => { /* he is through him: now the cut is seen */ c.fx.beam(d.v(-6, y - 0.05, 0.05), d.v(6, y + 0.12, 0.05), "#fff2dc", 0.035, 0.5); c.flash("#ffffff", 1.1); d.boom(1.2, 0.8, "slash_hit"); d.freeze(); c.stop(0.2); c.slow(0.12, 1.2); }); }],
    // the cut is already over. The world finds out a moment later
    [2.9, (d) => { d.c.S.mood.wind = 0.1; d.cut([1.3, 1.0, 3.2], [1.1, 1.15, 0], 38); d.glide([1.45, 1.0, 2.9], [1.15, 1.15, 0], 36, 0.5); d.c.sfx("ash", 0.5); }],
    [3.6, (d) => { const c = d.c; if (c.A.mo) c.clip(c.A, { n: "sword_sheathe", from: 0.25, sp: 0.75, fade: 0.25 }, [k(0, { rx: 3.05 }), k(9, { rx: 3.05 })]); d.cut([2.1, 0.7, 2.3], [1.3, 1.2, 0], 40); }],
    [4.75, (d) => { const c = d.c, p = c.D.center(), y = 1.15; c.sfx("draw"); c.sfx("fire"); c.sfx("explosion"); c.flash("#ffd9a0", 1.2); d.boom(2.2, 4.4); c.stop(0.18); d.cut([-0.5, 0.65, 4.8], [0.4, 1.4, 0], 50); crescent(c.fx, p, d.col, 2.6, 0.5, undefined, 0.1); for (let i = 0; i < 15; i++) c.S.later(Math.abs(i - 7) * 0.03, () => { const q = d.v(d.d.x * d.sx + (i - 7) * 0.62, 0, 0); plume(c.fx, () => q, { color: d.col, core: "#ffd27a", w: 0.9, h: 3.4 - Math.abs(i - 7) * 0.22, life: 1.1 }); }); void y; crackFloor(c.fx, d.d, 2.2, 4, d.col); shockwave(c.fx, d.d, 4.8, 1.1, d.col); c.slow(0.45, 0.9); }],
    [5.0, (d) => { burn = d.burn(d.col, 1.5, "#ffd27a"); }],
    [6.3, (d) => { d.mood(0.4, 0.8); d.cut([2.3, 0.95, 2.5], [1.6, 1.2, 0], 42); const c = d.c; if (c.A.mo) c.clip(c.A, { n: "do_bow", from: 0.1, sp: 0.9, sword: false, fade: 0.35 }, [k(0, { rx: 3.05 }), k(0.5, { rx: 3.05, spin: 0.9 }, "io"), k(9, { rx: 3.05, spin: 0.9 })]); else d.out("bow", 1.2, 2.7); c.fx.motes([V(d.d.x, 2.6, 0)], "#ffb0c0", "petals", 40, 3.4); }],
    [6.9, (d) => { d.c.title("IAIJUTSU"); d.c.end("vanish"); burn?.set(0); }],
  ], () => { burn?.set(0); }, E("samurai")));
}
{ let drop: () => void = () => {};
  CLASSIC.push(film("samurai-twin", "Twin Fang", "samurai", 9.2, [
    [0, (d) => { d.mood(0.85, 1.8); d.daze(); cutrun(d, "sword_combo", 0.46, 1.4, 0.5); d.cut([-0.3, 0.9, 2.7], [0.1, 1.15, 0], 42); d.c.sfx("draw"); }],
    [0.29, (d) => { d.reel(1, "CHEST"); d.boom(0.4, 0.9, "fire"); }], [0.93, (d) => { d.reel(2, "BELLY"); d.boom(0.5, 1.1, "fire"); d.cut([1.6, 1.3, 1.9], [0.4, 1.15, 0], 42); }], [1.55, (d) => { d.reel(3, "HEAD", "blade", 0.12); d.boom(0.8, 2, "fire"); plume(d.c.fx, () => d.d, { color: d.col, core: "#ffd27a", w: 1.1, h: 2, life: 0.6 }); }],
    [2.1, (d) => { const c = d.c; d.raise(-0.1, -0.7, 0.45); c.S.mood.dark = 1; c.sfx("magic_charge"); d.cut([-0.5, 0.35, 3.0], [-0.7, 1.5, 0], 46); d.glide([-0.3, 0.35, 4.0], [-0.4, 1.9, -0.5], 54, 0.8); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) c.S.later(i * 0.08, () => { const p = c.at(c.A, -0.2, 0, s * (0.6 + i * 0.35)); plume(c.fx, () => p, { color: d.col, core: "#ffd27a", w: 0.7, h: 1.2 + i * 0.2, life: 0.9 }); }); }],
    // one dragon for each blade
    [2.75, (d) => { const c = d.c, X = d.d.x * d.sx; c.sfx("dragon"); d.boom(1.3, 2.2); for (const s of [-1, 1]) { const Q = [[-3.4, -3, s * 2.6 - 1.4], [-3.0, 1.5, s * 2.3 - 1.2], [-2.0, 3.5, s * 1.9 - 1.0], [0.2, 4.0, s * 2.0 - 0.8], [2.4, 3.0, s * 1.8 - 0.4], [2.9, 1.7, s * 1.2], [X + 0.3, 1.15, s * 0.12], [X - 1.4, 1.5, s * -1.1], [X - 0.6, 2.7, s * -1.6], [X + 1.0, 3.2, s * -0.6], [X + 0.6, 3.0, s * 0.7], [X - 0.5, 3.9, s * 0.4], [X, 6, 0], [X, 12, 0]].map((p) => d.v(p[0], p[1], p[2])); const cv = new THREE.CatmullRomCurve3(Q, false, "centripetal"); cv.arcLengthDivisions = 600; const L = cv.getLength(); let hit = 0, bd = 9; for (let i = 0; i <= 600; i++) { const q = cv.getPointAt(i / 600).distanceTo(V(d.d.x, 1.15, 0)); if (q < bd) { bd = q; hit = (i / 600) * L; } } stormDragon(c.fx, Q, (t) => (t < 1.75 ? hit * smooth(t / 1.75) : t < 3.2 ? hit + (t - 1.75) * 3.4 : hit + 4.9 + (t - 3.2) * 8), 4.6, { color: s < 0 ? d.col : "#ffb03a", length: 8, radius: 0.24, head: 0.85, quiet: true, roar: (t) => (t > 1.3 && t < 2 ? 1 : 0.3) }); } }],
    [3.0, (d) => { d.cut([0.2, 0.35, 5.0], [0.1, 2.3, -0.9], 60); d.glide([0.3, 0.4, 4.6], [0.4, 1.9, -0.4], 56, 0.7); }],
    [4.45, (d) => { const c = d.c; d.reel(3, "CHEST", "magic", 0.2); c.sfx("dragon"); c.sfx("explosion_small"); d.boom(1.8, 3.6); drop = d.hang("samurai-twin", () => 1.9, -0.4); for (let i = 0; i < 6; i++) plume(c.fx, () => d.d.add(V(rnd(-0.4, 0.4), 0, rnd(-0.3, 0.3))), { color: d.col, core: "#ffd27a", w: 1, h: rnd(1.8, 3), life: 0.9 }); c.slow(0.5, 0.5); d.cut([-0.6, 0.35, 4.2], [0.35, 2.0, 0], 54); }],
    [5.35, (d) => { d.slash(-0.1, 0.1, 0.6); d.c.look(d.c.D, "glow", 0.35, d.col); }],
    [5.95, (d) => { const c = d.c; drop(); d.slam(); c.sfx("explosion"); c.sfx("fire"); c.sfx("rocks"); c.flash("#ffd9a0", 1.1); d.boom(2.2, 4.8); c.stop(0.22); d.crater(1.2, "#4a2a20"); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, p = d.d.add(V(Math.cos(a) * 1.2, 0, Math.sin(a))); plume(c.fx, () => p, { color: d.col, core: "#ffd27a", w: 0.9, h: rnd(1.5, 2.8), life: rnd(0.7, 1.2) }); } d.cut([-0.4, 1.3, 4.7], [0.3, 1.0, 0], 46); c.look(c.D, "char", 1); c.slow(0.5, 0.7); }],
    [7.0, (d) => { d.mood(0.5, 1.2); d.cut([-1.5, 0.95, 2.7], [-0.05, 1.15, -0.1], 42); d.out("sheathe"); }],
    [7.7, (d) => { d.c.title("TWIN FANG"); d.c.end("ash"); }],
  ], () => { drop(); }, E("samurai")));
}

// ═════════ RONIN ═════════════════════════════════════════════════════════════
{ let blade = { stop() {} }, orbit = false;
  const F = "#ff7a1e", drink = (d: Dir, rx: number, spin: number) => { const { c } = d; c.weapon(c.A, undefined, "gourd"); c.act(c.A, [k(0.4, { ...REST, rx, spin, hL: [0.08, 1.62, 0.18], eL: [1, -0.3, 0], wL: [0, 0.6, -0.8], hdPitch: -0.45, spPitch: -0.15 }, "io"), k(1.1, { ...REST, rx, spin, hL: [0.08, 1.66, 0.14], eL: [1, -0.3, 0], wL: [0, 0.3, -0.95], hdPitch: -0.6, spPitch: -0.22 }, "io"), k(9, { ...REST, rx, spin, hL: [0.08, 1.66, 0.14], eL: [1, -0.3, 0], wL: [0, 0.3, -0.95], hdPitch: -0.6, spPitch: -0.22 })]); };
  CLASSIC.push(film("ronin-sake", "Last Sake", "ronin", 9.8, [
    [0, (d) => { orbit = false; d.mood(0.7, 1.4); d.daze(); drink(d, -0.2, -0.7); d.cut([-0.5, 1.45, 1.6], [-0.95, 1.45, 0], 38); d.glide([-0.6, 1.4, 1.9], [-0.95, 1.4, 0], 40, 0.5); d.c.sfx("splash", 0.4); }],
    [1.25, (d) => { d.c.weapon(d.c.A, undefined, null); d.raise(-0.1, -0.3, 0.3); d.cut([-1.5, 1.2, 1.9], [-0.4, 1.4, 0], 46); }],
    // he breathes on the blade
    [1.6, (d) => { const c = d.c; c.sfx("fire"); c.sfx("dragon", 0.4); d.boom(0.7, 1); blade = chargeBlade(c.fx, c.A, F); for (let i = 0; i < 34; i++) c.S.later(i * 0.018, () => { const h = c.A.rig.part("HEAD").add(c.A.rig.forward().multiplyScalar(0.14)).add(V(0, -0.04, 0)); c.fx.sprite(h, i % 2 ? F : "#ffd04a", rnd(0.10, 0.2), 0.5, { vel: c.A.rig.forward().multiplyScalar(rnd(3, 5)).add(V(rnd(-0.4, 0.4), rnd(0.6, 1.8), rnd(-0.4, 0.4))), grow: 2.4 }); }); }],
    [2.2, (d) => { const c = d.c; c.S.mood.dark = 1; if (c.A.mo) c.clip(c.A, { n: "sword_spin_attack", from: 0.35, sp: 1.35, fade: 0.05 }, [k(0, { rx: 0 }), k(0.4, { rx: 1.15 }, "io"), k(3, { rx: 1.0 })]); c.sfx("swing_heavy"); d.cut([0.0, 1.1, 3.3], [0.1, 1.1, 0], 44); }],
    [2.64, (d) => { const c = d.c; d.reel(2, "CHEST", "blade", 0.1); d.boom(0.7, 1.8, "fire"); plume(c.fx, () => c.D.center().add(V(0, -0.4, 0)), { color: F, core: "#ffe08a", w: 0.9, h: 1.3, life: 0.5 }); }],
    [3.1, (d) => { cutrun(d, "sword_combo", 0.46, 1.6, 0.5); d.cut([1.7, 1.25, 1.8], [0.35, 1.15, 0], 42); }],
    [3.38, (d) => { d.reel(1, "HEAD"); d.boom(0.4, 1, "fire"); }], [3.94, (d) => { d.reel(2, "BELLY"); d.boom(0.5, 1.2, "fire"); d.cut([-1.3, 0.5, 2.1], [0.4, 1.2, 0], 44); }], [4.48, (d) => { d.reel(3, "HEAD", "blade", 0.12); d.boom(0.8, 2, "fire"); }],
    // the fire goes round, and round
    [4.85, (d) => { const c = d.c, R = c.D.rig; orbit = true; d.raise(0.1, -0.4, 0.35); c.sfx("wind"); c.sfx("fire"); c.S.mood.wind = 3.2; c.fx.tornado(() => d.d, F, 2.2, 4); c.act(c.D, [k(0.12, { ...S.launch, rx: 0, ry: 0, tumble: -0.3 }, "snap"), k(9, { ...S.launch, rx: 0, ry: 0, tumble: -0.7 })]); let t = 0, acc = 0; c.fx.add({ update: (dt) => { if (!orbit || !d.on("ronin-sake")) return false; t += dt; R.offset.y = 1.6 * smooth(t / 1.2); R.offsetSpin = t * 5; acc += dt * 26; while (acc > 1) { acc--; const a = t * 6 + rnd(0, 6.28), h = rnd(0, 2.2), r = 0.7 + h * 0.25, p = d.d.add(V(Math.cos(a) * r, h, Math.sin(a) * r)); plume(c.fx, () => p, { color: F, core: "#ffe08a", w: 0.7, h: rnd(0.8, 1.6), life: 0.5 }); } return true; } }); d.cut([0.0, 0.35, 4.6], [0.3, 1.7, 0], 54); d.glide([0.4, 0.35, 4.9], [0.35, 2.0, -0.2], 56, 0.6); }],
    [6.5, (d) => { d.slash(0.1, 0.15, 0.42); d.c.slow(0.55, 0.4); }],
    [6.92, (d) => { const c = d.c; orbit = false; c.D.rig.offsetSpin = 0; d.slam(); c.sfx("explosion"); c.sfx("fire"); c.flash("#ffd9a0", 1.2); d.boom(2.4, 5); c.stop(0.2); d.crater(1.2, "#4a2a20"); for (let i = 0; i < 10; i++) { const p = d.d.add(V(rnd(-1.4, 1.4), 0, rnd(-1.1, 1.1))); plume(c.fx, () => p, { color: F, core: "#ffe08a", w: 1, h: rnd(1.8, 3.4), life: rnd(0.8, 1.3) }); } c.look(c.D, "char", 1); d.cut([-0.5, 1.2, 4.6], [0.3, 1.1, 0], 46); c.slow(0.5, 0.6); }],
    // there was one sip left
    [7.75, (d) => { blade.stop(); d.mood(0.5, 1); d.cut([-1.5, 1.1, 2.5], [-0.3, 1.25, -0.1], 42); drink(d, -0.05, -1.4); }],
    [8.3, (d) => { d.c.title("LAST SAKE"); d.c.end("ash"); }],
  ], (d) => { orbit = false; blade.stop(); d.c.weapon(d.c.A, undefined, null); d.c.D.rig.offsetSpin = 0; d.c.D.rig.offset.set(0, 0, 0); }, F));
}

// ═════════ ASHIGARU ══════════════════════════════════════════════════════════
const rank = (d: Dir, id: string, n: number, at: (i: number) => THREE.Vector3, life: number, clip: string, from: number, sp: number): Spirit[] => { const A: Spirit[] = [], { c } = d; for (let i = 0; i < n; i++) c.S.later(i * 0.07, () => { if (!d.on(id)) return; const s = spirit(c.S, c.A, { color: d.col, life, solid: 0.45, k: 0.9 }); if (!s) return; const p = at(i); s.root.position.copy(p).setY(-1.7); s.root.rotation.y = (d.sx * Math.PI) / 2; s.play(clip, { from, sp }); A[i] = s; plume(c.fx, () => p, { color: d.col, core: "#f0ffd0", w: 0.6, h: 1.4, life: 0.5 }); let t = 0; c.fx.add({ update: (dt) => { t += dt; s.root.position.y = -1.7 * Math.pow(1 - clamp(t / 0.5), 3); return t < 0.5; } }); }); return A; };
{ let drop: () => void = () => {}, army: Spirit[] = [], go = 0, th = 0, at0 = 0;
  CLASSIC.push(film("ashigaru-wall", "Spear Wall", "ashigaru", 9.2, [
    [0, (d) => { go = th = at0 = 0; d.mood(0.85, 1.4); d.daze(); d.raise(-0.1, -0.8, 0.5); d.c.sfx("conch"); d.cut([-0.4, 0.45, 2.2], [-0.85, 1.3, 0], 42); d.glide([-0.1, 0.6, 3.0], [-0.95, 1.4, 0], 46); }],
    [0.8, (d) => { const c = d.c, n = low(d) ? 5 : 9; d.boom(0.8, 1.4, "rocks"); army = rank(d, "ashigaru-wall", n, (i) => d.v(-1.75 - (i % 2) * 0.55, 0, 0.55 - i * 0.42), 6, "sword_idle", 0.3, 0.8); d.cut([1.4, 0.8, 3.8], [-1.0, 1.2, -0.3], 48); d.glide([1.0, 1.1, 4.2], [-0.9, 1.3, -0.4], 50, 0.6);
      swarm(c.fx, spearGeo(), n, d.col, 5.6, (i, t) => { const s = army[i]; if (!s) return null; const lv = smooth((t - 1.1) / 0.35); if (!i) { th += clamp(t - at0) * (go ? 11 : -5); th = clamp(th); at0 = t; } const p = s.root.position.clone().add(V(0.12 * d.sx, 0.55 + lv * 0.55 + Math.max(0, s.root.position.y), 0.22)); p.x += (lv * -0.7 + th * 0.55) * d.sx; return { p, dir: V(d.sx * (0.10 + lv), 1 - lv * 0.97, 0), s: 0.95 * smooth(t / 0.4) }; }, 0.85); }],
    [1.95, (d) => { d.c.sfx("draw"); d.c.sfx("swing_blade"); d.c.shake(0.7); d.cut([-0.6, 0.7, 2.4], [0.5, 1.1, -0.2], 46); d.slash(-0.1, 0); }],
    // the wall walks
    [2.6, (d) => { const c = d.c; d.cut([0.3, 0.4, 4.4], [-0.3, 1.0, 0], 48); let t = 0, st = 0; c.fx.add({ update: (dt) => { if (!d.on("ashigaru-wall")) return false; t += dt; const x = -1.75 + 0.95 * Math.min(1, t / 1.3); army.forEach((s, i) => { if (s) s.root.position.x = (x - (i % 2) * 0.5) * d.sx; }); st += dt; if (st > 0.32 && t < 1.35) { st = 0; c.sfx("staff_hit", 0.7); c.shake(0.8); c.fx.dust(d.v(x, 0.05, 0), 1.2); } return t < 1.4; } }); army.forEach((s) => s?.play("sword_walk", { loop: true, sp: 1.1 })); }],
    ...[4.0, 4.4, 4.8].map((t, i): Step => [t, (d) => { const c = d.c; let q = 0; c.fx.add({ update: (dt) => { q += dt; go = q < 0.18 ? 1 : 0; return q < 0.3; } }); c.sfx("swing_blade"); d.cut([[1.7, 0.7, 0.3][i], [1.2, 0.5, 0.35][i], [1.9, 2.7, 3.4][i]], [0.4, 1.15, 0], 42); c.S.later(0.08, () => { d.reel(i === 2 ? 3 : 2, (["CHEST", "BELLY", "CHEST"] as const)[i], "blade", 0.08); d.boom(0.5, 1.6); c.fx.sparks(c.D.center(), "#f0ffd0", 20, 5, 0.4); }); }]),
    // then from below
    [5.15, (d) => { const c = d.c, n = low(d) ? 14 : 26; d.kick(-0.1, 0.45, "side_kick"); c.S.later(0.34, () => { c.sfx("kick_hit"); c.sfx("spikes"); c.sfx("rocks"); d.boom(1.6, 4); c.stop(0.14); drop = d.hang("ashigaru-wall", () => 2.0, -0.6); crackFloor(c.fx, d.d, 2, 4, d.col); heave(c.fx, d.d, 0.9, 3.6, "#3a3a24"); swarm(c.fx, spearGeo(), n, d.col, 3.2, (i, t) => { const a = i * 2.399, r = 0.15 + Math.sqrt(i / n) * 1.25, p = d.d.add(V(Math.cos(a) * r, 0, Math.sin(a) * r)); const u = 1 - Math.pow(1 - clamp((t - r * 0.12) / 0.16), 3); return { p: p.setY(-2.6 + 2.45 * u), dir: V(Math.cos(a) * 0.28 * r, 1, Math.sin(a) * 0.28 * r), s: 1.05 * clamp((3.2 - t) * 3) }; }, 0.8); c.slow(0.4, 0.7); }); d.cut([-0.4, 0.3, 4.0], [0.35, 1.7, 0], 54); }],
    [6.6, (d) => { const c = d.c; drop(); army.forEach((s) => s?.end(0.5)); c.end("petals"); c.fx.motes([c.D.center().setY(2.4)], "#c8ff9a", "petals", 70, 3); d.boom(1.1, 1.6); c.D.rig.offset.set(0, 0, 0); }],
    [7.1, (d) => { d.mood(0.4, 1); d.cut([-1.5, 0.95, 2.6], [-0.2, 1.2, -0.1], 42); d.out("cheer"); }],
    [7.6, (d) => d.c.title("SPEAR WALL")],
  ], (d) => { drop(); d.c.D.rig.offset.set(0, 0, 0); }, E("ashigaru")));
}
{ let drop: () => void = () => {}, kick: number[] = [];
  const volley = (d: Dir, from: number, n: number, last = false) => { const c = d.c; for (let i = 0; i < n; i++) c.S.later(rnd(0, 0.09), () => { const j = from + i, a = d.v(-1.55 - (j % 2) * 0.45, 1.25 + (j % 2) * 0.55, (Math.floor(j / 2) - 2.5) * 0.55), to = c.D.rig.part(i % 2 ? "CHEST" : "BELLY").add(V(0, rnd(-0.15, 0.2), 0)); kick[j] = 1; c.fx.flash(a, "#ffe0a0", 0.7, 0.12); c.fx.smoke(a, "#c8d0b8", 5, 0.5, true); c.fx.beam(a, to, "#ffe8b0", 0.012, 0.14); }); c.sfx("gunshot"); c.S.later(0.05, () => c.sfx("gunshot", 0.8)); c.S.later(0.07, () => { d.reel(last ? 3 : 2, last ? "CHEST" : "BELLY", "blade", last ? 0.16 : 0.07); d.boom(last ? 1.2 : 0.8, last ? 3 : 2); }); };
  CLASSIC.push(film("ashigaru-volley", "Teppo Volley", "ashigaru", 9, [
    [0, (d) => { kick = []; d.mood(0.85, 1.2); d.daze(); d.raise(-0.2, -0.9, 0.5); d.c.sfx("conch"); d.cut([-0.5, 0.5, 2.2], [-0.95, 1.3, 0], 42); d.glide([-0.3, 0.7, 2.8], [-1.0, 1.35, 0], 46); }],
    // twelve guns come out of the smoke with nobody behind them
    [0.75, (d) => { const c = d.c; c.sfx("magic_charge"); for (let i = 0; i < 10; i++) c.fx.smoke(d.v(-1.9, rnd(0.6, 2), rnd(-1.8, 1.8)), "#8a9a7a", 4, 0.9, true); swarm(c.fx, gunGeo(), 12, d.col, 6.6, (i, t) => { const u = smooth((t - i * 0.05) / 0.5); kick[i] = (kick[i] || 0) * 0.9; const a = d.v(-2.1 - (i % 2) * 0.45 - kick[i] * 0.25, 1.25 + (i % 2) * 0.55 + Math.sin(t * 2 + i) * 0.03, (Math.floor(i / 2) - 2.5) * 0.55), aim = c.D.rig.part("CHEST").sub(a).normalize(); return { p: a, dir: V(0, 1, 0).lerp(aim, smooth((t - 0.9) / 0.35)).add(V(0, kick[i] * 0.25, 0)), s: 1.15 * u * clamp((6.6 - t) * 2) }; }, 0.8); d.cut([1.3, 1.0, 3.6], [-1.2, 1.4, -0.3], 48); d.glide([0.9, 1.2, 3.9], [-1.1, 1.45, -0.4], 50, 0.6); }],
    [1.6, (d) => { d.c.sfx("draw"); d.c.shake(0.4); d.cut([1.75, 1.6, 0.9], [-1.4, 1.45, -0.1], 44); d.glide([1.55, 1.55, 0.7], [-1.4, 1.45, -0.1], 40, 0.6); }],
    [2.45, (d) => { d.slash(-0.2, -0.1); }],
    [2.85, (d) => { d.cut([0.1, 0.8, 3.9], [0, 1.2, 0], 48); volley(d, 0, 4); }],
    [3.35, (d) => volley(d, 4, 4)], [3.85, (d) => { d.cut([-0.9, 0.5, 2.6], [0.4, 1.2, 0], 46); volley(d, 8, 4); }],
    [4.35, (d) => { const c = d.c; c.S.mood.dark = 1; d.raise(-0.2, -0.5, 0.4); d.daze(); c.sfx("fuse"); d.cut([-0.35, 0.35, 4.4], [-0.6, 1.5, -0.4], 52); d.glide([0.0, 0.4, 4.6], [-0.4, 1.4, -0.3], 52, 0.5); for (let i = 0; i < 12; i++) c.fx.sprite(d.v(-1.6 - (i % 2) * 0.45, 1.3 + (i % 2) * 0.55, (Math.floor(i / 2) - 2.5) * 0.55), "#ffb04a", 0.18, 0.9, { grow: 0.3 }); }],
    [5.2, (d) => { d.slash(-0.2, -0.1); }],
    [5.6, (d) => { const c = d.c; volley(d, 0, 12, true); c.sfx("explosion"); c.S.later(0.07, () => { c.flash("#fff0c8", 1.1); drop = d.hang("ashigaru-volley", () => 0.75, -0.5); shockwave(c.fx, d.d, 4.6, 1, d.col); d.crater(0.9, "#3a3a24"); c.fx.sparks(c.D.center(), "#ffe8b0", 60, 8, 0.7); c.slow(0.35, 0.9); }); d.cut([0.5, 0.6, 4.4], [0.3, 1.4, 0], 48); }],
    [6.4, (d) => { const c = d.c; drop(); c.end("shatter", "#c8ff9a"); d.boom(1.2, 2); c.D.rig.offset.set(0, 0, 0); c.fx.smoke(d.d.setY(1), "#8a9a7a", 16, 0.9, true); }],
    [7.0, (d) => { d.mood(0.4, 1); d.cut([-1.6, 0.95, 2.6], [-0.3, 1.2, -0.1], 42); d.out("nod"); }],
    [7.5, (d) => d.c.title("TEPPO VOLLEY")],
  ], (d) => { drop(); d.c.D.rig.offset.set(0, 0, 0); }, E("ashigaru")));
}

// ═════════ BUSHI ═════════════════════════════════════════════════════════════
{ let drop: () => void = () => {};
  CLASSIC.push(film("bushi-crescent", "Crescent Moon", "bushi", 9.2, [
    [0, (d) => { d.mood(0.95, 1.2); d.daze(); d.raise(0, -0.9, 0.5); d.c.sfx("magic_charge"); d.cut([-0.5, 0.45, 2.2], [-0.8, 1.3, 0], 42); d.glide([-0.3, 0.4, 3.2], [-0.6, 1.7, -0.5], 50, 0.8); }],
    // he brings the moon down to have a look
    [0.8, (d) => { const c = d.c; c.sfx("bell"); c.S.mood.dark = 0.7; sunBall(c.fx, 5.6, (t) => ({ p: d.v(-0.1, lerp(-3.2, 2.7, smooth(t / 1.5)), -5.2), r: 2.35, k: 0.95 * smooth(t / 0.5) * clamp((5.6 - t) * 1.3) }), "#8aa8ff", true); d.cut([0.1, 0.4, 5.0], [0, 1.6, -1.5], 54); d.glide([0.0, 0.45, 5.4], [0, 1.9, -1.8], 54, 0.5); }],
    [2.35, (d) => { const c = d.c, R = c.A.rig; c.sfx("swing_heavy"); if (c.A.mo) c.clip(c.A, { n: "sword_jump_attack", from: 0.35, sp: 0.62, fade: 0.08 }, [k(0, { rx: 0 }), k(1.2, { rx: 0.35 }, "io"), k(9, { rx: 0.4 })]); let t = 0; c.fx.add({ update: (dt) => { t += dt; R.offset.y = 1.75 * Math.sin(Math.PI * clamp(t / 1.35)); return t < 1.36; } }); c.slow(0.6, 0.7); d.cut([-0.1, 0.35, 5.0], [-0.1, 2.0, -1.4], 48); }],
    ...[3.0, 3.22, 3.44].map((t, i): Step => [t, (d) => { const c = d.c, p = c.A.center(), to = c.D.rig.part("CHEST"); c.sfx("magic_launch"); c.sfx("swing_blade"); crescent(c.fx, p, i % 2 ? "#eef2ff" : d.col, 1.5 + i * 0.3, 0.5, to.clone().sub(p).multiplyScalar(1 / 0.24), (d.sx > 0 ? 0 : Math.PI) - 0.6 + i * 0.5); c.S.later(0.22, () => { d.reel(i === 2 ? 3 : 2, (["CHEST", "HEAD", "CHEST"] as const)[i], "magic", 0.07); d.boom(0.9, 2); line(d, to, -0.6 + i * 0.6, 2.2, 0.025, 0.35, "#eef2ff"); }); }]),
    [3.95, (d) => { d.c.sfx("wind_short"); drop = d.hang("bushi-crescent", () => 1.1, -0.4); d.raise(0.1, -0.5, 0.35); d.cut([1.6, 0.5, 3.0], [0.0, 1.6, -0.5], 50); d.c.S.mood.dark = 1; }],
    [4.75, (d) => { d.slash(0.1, 0.25); d.cut([0.0, 0.5, 5.0], [0.3, 1.9, -0.6], 52); }],
    // one stroke as wide as the arena
    [5.15, (d) => { const c = d.c, x = d.d.x, p = V(x, 1.8, 0.1); drop(); c.sfx("slash_hit"); c.sfx("explosion"); c.sfx("bell"); c.flash("#eef2ff", 1.4); d.boom(2.4, 5); c.stop(0.24); crescent(c.fx, p, "#ffffff", 4.4, 0.75, undefined, d.sx > 0 ? 0.35 : Math.PI - 0.35); crescent(c.fx, p, d.col, 3.2, 0.9, undefined, d.sx > 0 ? 0.15 : Math.PI - 0.15); for (let i = 0; i < 13; i++) { const q = d.v(x * d.sx + 0.1, 0, -3.2 + i * 0.5); c.S.later(Math.abs(i - 6) * 0.03, () => { heave(c.fx, q, 0.32, 3, "#3a4468"); pillar(c.fx, q, d.col, 0.12, 0.7, 6); }); } crackFloor(c.fx, d.d, 2.6, 4, d.col); d.slam(); c.slow(0.35, 0.9); }],
    [5.75, (d) => { const c = d.c; c.end("shatter", "#dfe6ff"); c.sfx("shatter"); d.boom(1.2, 2); c.fx.motes([d.d.setY(1)], "#cfdcff", "spirit", 50, 2.6); }],
    [6.5, (d) => { d.mood(0.45, 1); d.cut([-1.5, 0.95, 2.7], [-0.05, 1.15, -0.1], 42); d.out("bow"); }],
    [7.2, (d) => d.c.title("CRESCENT MOON")],
  ], (d) => { drop(); d.c.A.rig.offset.set(0, 0, 0); d.c.D.rig.offset.set(0, 0, 0); }, E("bushi")));
}
{ let lord: Spirit | null = null, burn: Burn = null;
  CLASSIC.push(film("bushi-honor", "Code of Honor", "bushi", 9.8, [
    // first things first
    [0, (d) => { const c = d.c; lord = null; d.mood(0.75, 0.8); c.sfx("bell", 0.6); if (c.A.mo) c.clip(c.A, { n: "do_bow", from: 0.2, sp: 1.1, sword: false, fade: 0.25 }, [k(0.3, { rx: -0.35 }, "io"), k(9, { rx: -0.35 })]); if (c.D.mo) c.clip(c.D, { n: "do_bow", from: 0.2, sp: 1.0, sword: false, fade: 0.3 }, [k(0.3, { rx: -0.35 }, "io"), k(9, { rx: -0.35 })]); else d.daze(); d.cut([0, 1.0, 4.6], [0, 1.1, 0], 38); d.glide([0, 1.0, 4.2], [0, 1.1, 0], 36, 0.4); }],
    [1.75, (d) => { const c = d.c; c.sfx("draw"); d.raise(-0.2, 0, 0.35); if (c.D.mo) c.clip(c.D, { n: "sword_combo2", from: 1.5, sp: 0.9, fade: 0.15 }, [k(0.3, { rx: -0.2 }, "io"), k(9, { rx: -0.2 })]); c.S.mood.wind = 2.2; c.S.mood.dark = 0.9; d.cut([-0.1, 0.5, 3.4], [0, 1.2, 0], 44); }],
    // steel on steel, then only one of them
    [2.3, (d) => { const c = d.c; if (c.A.mo) c.clip(c.A, { n: "sword_combo", from: 0.55, sp: 1.9, fade: 0.05 }, [k(0, { rx: 0 }), k(0.16, { rx: 0.15 }, "out"), k(0.8, { rx: 0.15 }), k(1.08, { rx: 0.62 }, "io"), k(9, { rx: 0.62 })]); else cutrun(d, "sword_combo", 0.5, 1.5, 0.15); if (c.D.mo) c.clip(c.D, { n: "sword_combo", from: 0.55, sp: 1.9, fade: 0.05 }, [k(0, { rx: -0.1 }), k(0.15, { rx: 0.15 }, "out"), k(9, { rx: 0.15 })]); }],
    ...[2.46, 2.94].map((t, i): Step => [t, (d) => { const c = d.c, p = c.A.center().lerp(c.D.center(), 0.5).add(V(0, [0.1, 0.35, -0.1][i], 0.1)); c.sfx("block"); c.fx.sparks(p, "#fff0c0", 34, 6, 0.4); c.fx.flash(p, "#eef2ff", 0.8, 0.15); c.stop(0.09); d.boom(0.5, 1.4); d.cut([[0.5, 1.4, 2.0], [-0.7, 0.8, 1.8], [0.2, 1.7, 2.2]][i], [0, 1.25, 0], 42); }]),
    [3.4, (d) => { const c = d.c; d.reel(2, "BELLY", "blade", 0.1); d.boom(0.8, 1.6); line(d, c.D.rig.part("BELLY"), 0.3, 1.6, 0.025, 0.35, "#eef2ff"); d.cut([1.5, 1.2, 1.9], [0.35, 1.15, 0], 42); }],
    [3.78, (d) => { d.kick(0.3, 0.5, "sword_kick", 0.35); }],
    [4.04, (d) => { const c = d.c; d.reel(3, "CHEST", "foot", 0.14); d.boom(0.9, 2.4, "punch_heavy"); shockwave(c.fx, d.d, 2.2, 0.5, d.col); c.act(c.D, [k(0.4, { ...S.kneel, rx: -0.2 }, "io"), k(12, { ...S.kneel, rx: -0.2 })]); }],
    // his lord comes to see it done
    [4.6, (d) => { const c = d.c, s = d.sx; c.S.mood.dark = 1; c.sfx("bell"); c.sfx("conch"); d.raise(-0.05, -0.3, 0.5); lord = spirit(c.S, c.A, { color: d.col, scale: 3.5, life: 3.6, solid: 0.5, k: 1 }); const g = lord; if (g) { g.root.position.set(-1.0 * s, -6, -3.6); g.root.rotation.y = Math.atan2(1.6 * s, 3.6); g.play("sword_combo2", { from: 1.35, sp: 0.4 }); let t = 0; c.fx.add({ update: (dt) => { t += dt; g.root.position.y = -6 * Math.pow(1 - clamp(t / 1.0), 2.4); return t < 1; } }); } d.boom(0.9, 1.8, "rocks"); c.fx.seal(V(0, 0.05, 0), d.col, 5, 3.2, { ch: "義", spin: 0.5 }); d.cut([0.25, 0.35, 4.9], [0, 2.1, -1.6], 58); d.glide([0.2, 0.4, 5.2], [0, 2.5, -2], 60, 0.6); }],
    [6.0, (d) => { d.slash(-0.05, 0.15, 0.42); lord?.play("sword_down_slash", { from: 0.32, sp: 1.0, fade: 0.1 }); }],
    [6.42, (d) => { const c = d.c; d.freeze(); c.sfx("explosion"); c.sfx("slash_hit"); c.sfx("bell"); c.flash("#eef2ff", 1.2); d.boom(2.2, 4.4); c.stop(0.22); crescent(c.fx, d.d.setY(1.5), "#ffffff", 3, 0.45, undefined, 1.35 * d.sx); pillar(c.fx, d.d, d.col, 0.55, 1.1, 12); d.crater(1.1, "#3a4468"); d.cut([-0.5, 1.2, 4.6], [0.3, 1.1, 0], 46); c.slow(0.45, 0.8); }],
    [6.9, (d) => { burn = d.burn(d.col, 1.4, "#ffffff"); lord?.end(0.9); d.c.sfx("dissolve"); }],
    [7.6, (d) => { d.mood(0.4, 0.8); d.cut([-1.5, 0.95, 2.7], [-0.05, 1.15, -0.1], 42); d.out("bow", -0.4); }],
    [8.2, (d) => { d.c.title("CODE OF HONOR"); }], [8.9, (d) => { d.c.end("vanish"); burn?.set(0); }],
  ], () => { burn?.set(0); }, E("bushi")));
}

// ═════════ WARRIOR ═══════════════════════════════════════════════════════════
{ let drop: () => void = () => {};
  const spikes = (d: Dir, p: THREE.Vector3, h: number, life: number, r = 0.35) => { iceBurst(d.c.fx, p, { h, r, n: 5, life, lean: 0.4, color: d.col, rock: true }); heave(d.c.fx, p, r * 1.4, life, "#3a2420"); };
  CLASSIC.push(film("warrior-earth", "Earthbreaker", "warrior", 9.2, [
    [0, (d) => { d.mood(0.9, 1.4); d.daze(); d.prop("kanabo"); d.raise(0, -0.7, 0.5); d.c.sfx("rocks", 0.6); d.cut([-0.3, 0.3, 2.3], [-0.78, 1.3, 0], 46); d.glide([-0.1, 0.35, 2.9], [-0.7, 1.5, 0], 48); }],
    [0.75, (d) => { d.slash(0, 0.05); }],
    // one: the wave
    [1.15, (d) => { const c = d.c; c.sfx("explosion_small"); c.sfx("rocks"); d.boom(1.2, 3); c.stop(0.12); d.cut([-1.5, 0.35, 2.3], [0.4, 0.8, 0], 50); const a = c.at(c.A, 0.6, 0.02); crackFloor(c.fx, a, 1.2, 6, d.col); for (let i = 0; i < 6; i++) c.S.later(i * 0.07, () => { const p = a.clone().lerp(d.d, (i + 1) / 6); spikes(d, p.clone().add(V(0, 0, (i % 2 ? 1 : -1) * 0.25)), 0.35 + i * 0.12, 5, 0.26); c.shake(0.9); c.sfx("rocks", 0.5); }); }],
    [1.65, (d) => { const c = d.c; d.reel(3, "BELLY", "magic", 0.1); d.boom(0.9, 2.6, "punch_heavy"); drop = d.hang("warrior-earth", () => 1.3, -0.4); d.cut([1.3, 0.35, 3.2], [0.4, 1.4, 0], 50); c.slow(0.6, 0.5); }],
    [2.5, (d) => { d.raise(0.1, -0.5, 0.4); d.c.S.mood.dark = 1; d.c.sfx("magic_charge"); }],
    // two: the ring of stone
    [3.1, (d) => d.slash(0.1, 0.15)],
    [3.5, (d) => { const c = d.c; c.sfx("explosion"); c.sfx("rocks"); d.boom(1.6, 4); c.stop(0.14); d.cut([0.1, 0.4, 5.0], [0.3, 1.6, -0.5], 56); d.glide([0.3, 0.5, 5.3], [0.35, 1.9, -0.6], 58, 0.6); const n = low(d) ? 7 : 11; for (let i = 0; i < n; i++) c.S.later(i * 0.05, () => { const a = (i / n) * 6.283, p = d.d.add(V(Math.cos(a) * 1.6, 0, Math.sin(a) * 1.4)); if (p.distanceTo(d.a) < 0.75) return; spikes(d, p, Math.sin(a) > 0.1 ? 0.45 : rnd(1.5, 2.4), 3.7, 0.24); plume(c.fx, () => p, { color: d.col, core: "#ffb04a", w: 0.8, h: rnd(1.4, 2.4), life: 0.8 }); c.shake(1); }); }],
    [4.8, (d) => { const c = d.c, R = c.A.rig; c.sfx("swing_heavy"); d.raise(0.2, -0.3, 0.4); let t = 0; c.fx.add({ update: (dt) => { t += dt; R.offset.y = 2.0 * Math.sin(Math.PI * clamp(t / 0.95)); return t < 0.96; } }); d.cut([-0.5, 0.3, 4.2], [0.0, 2.2, 0], 58); c.slow(0.5, 0.6); }],
    [5.4, (d) => d.slash(0.2, 0.35, 0.36)],
    // three: the floor gives up
    [5.76, (d) => { const c = d.c; drop(); c.A.rig.offset.y = 0; d.slam(); c.sfx("explosion"); c.sfx("rocks"); c.sfx("thunder"); c.flash("#ffb070", 1.3); d.boom(2.8, 6); c.stop(0.26); d.crater(1.7, "#3a2420"); crackFloor(c.fx, V(0, 0.02, 0), 4.2, 5, d.col); for (let i = 0; i < 14; i++) { const p = V(rnd(-3.4, 3.4), 0, rnd(-2.6, 1.6)); c.S.later(rnd(0, 0.4), () => plume(c.fx, () => p, { color: d.col, core: "#ffb04a", w: 1, h: rnd(1.6, 3.6), life: rnd(0.7, 1.2) })); } c.fx.rocks(d.d, 22, 1.2, 3, "#3a2420"); d.cut([-0.6, 1.7, 5.4], [0.2, 0.9, 0], 50); c.slow(0.45, 0.9); }],
    [6.7, (d) => { const c = d.c; c.end("sink"); c.sfx("fire"); for (let i = 0; i < 5; i++) plume(c.fx, () => d.d.add(V(rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3))), { color: d.col, core: "#ffb04a", w: 0.9, h: rnd(1.5, 2.6), life: 1.1 }); }],
    [7.2, (d) => { d.mood(0.6, 1.2); d.prop(null); d.cut([-1.5, 0.8, 2.6], [-0.1, 1.15, -0.1], 44); d.out("cheer"); }],
    [7.7, (d) => d.c.title("EARTHBREAKER")],
  ], (d) => { drop(); d.c.A.rig.offset.set(0, 0, 0); }, E("warrior")));
}
{ let on = false;
  CLASSIC.push(film("warrior-whirl", "Whirlwind", "warrior", 9, [
    [0, (d) => { on = false; d.mood(0.85, 1.6); d.daze(); d.prop("ono"); d.c.sfx("swing_heavy"); d.raise(0, -0.6, 0.45); d.cut([-0.4, 0.4, 2.3], [-0.78, 1.25, 0], 44); d.glide([-0.2, 0.5, 3.0], [-0.6, 1.3, 0], 46); }],
    // he starts to turn and does not stop
    [0.9, (d) => { const c = d.c, R = c.A.rig, D = c.D.rig; on = true; c.S.mood.wind = 3.4; c.S.mood.dark = 1; c.sfx("wind"); const arm = { ...REST, hR: [-0.45, 1.3, 0.35], eR: [-0.6, -1, 0], wR: [-0.75, 0.05, 0.65], uR: [0, 1, 0], hL: "GRIP", spPitch: 0.1, hip: [0, -0.15, 0] } as object; const keys: Key[] = []; for (let i = 0; i <= 26; i++) keys.push(k(i * 0.17, { ...arm, rx: 0.1 + 0.5 * smooth((i * 0.17 - 0.6) / 0.45), spin: Math.pow(i / 26, 1.4) * 62 }, "lin")); if (c.A.mo) c.clip(c.A, { n: "sword_spin_attack", from: 0.6, sp: 0.5, loop: true, fade: 0.1 }, keys.map((q) => ({ ...q, p: { ...S.stance, rx: (q.p as { rx: number }).rx, spin: (q.p as { spin: number }).spin } }))); else c.act(c.A, keys);
      let t = 0, acc = 0, sw = 0, tk = 0, t0 = 0; c.fx.add({ update: (dt) => { if (!on || !d.on("warrior-whirl")) return false; t += dt; const P = smooth(t / 1.2); acc += dt * (14 + 26 * P); sw += dt; if (sw > lerp(0.4, 0.16, P)) { sw = 0; c.sfx("swing_heavy", 0.6); c.shake(0.35 + P * 0.5); } while (acc > 1) { acc--; const h = rnd(0, 2.6), r = 0.75 + h * 0.32, a = t * 9 + rnd(0, 6.28), p = d.a.add(V(Math.cos(a) * r, h, Math.sin(a) * r)); plume(c.fx, () => p, { color: d.col, core: "#ffb04a", w: 0.65, h: rnd(0.6, 1.3), life: 0.45 }); }
        // and the other one goes round with it
        const g = clamp((t - (t0 || 1.1)) / 0.5); if (g > 0 || t > 1.1) { const a = (d.sx > 0 ? 0 : Math.PI) - (t - (t0 || t)) * lerp(3, 8.5, P), r = lerp(Math.abs(d.d.x - d.a.x), 1.35, g); const B = c.A.blade(); if (!tk) { if (B && t < 1.75 && new THREE.Line3(B[0], B[1]).closestPointToPoint(c.D.center(), true, V()).distanceTo(c.D.center()) > 1.05) return true; tk = 1; t0 = t; c.act(c.D, [k(0.12, { ...S.launch, rx: 0, ry: 0, tumble: -0.4 }, "snap"), k(12, { ...S.launch, rx: 0, ry: 0, tumble: -0.9 })]); d.boom(0.6, 1.4, "punch_heavy"); c.hit(2, undefined, "CHEST", d.col, "blade"); } const x0 = d.d.x - D.offset.x, z0 = d.d.z - D.offset.z; D.offset.set(d.a.x + Math.cos(a) * r - x0, 0.4 + 1.1 * smooth((t - t0) / 1.6), Math.sin(a) * r - z0); D.offsetSpin = (t - t0) * 4; } return true; } }); void R; }],
    [1.0, (d) => { d.c.fx.tornado(() => d.a, d.col, 4.2, 4.2); d.cut([0.3, 0.9, 3.8], [-0.2, 1.2, 0], 46); d.glide([0.2, 0.4, 4.6], [-0.3, 1.6, 0], 54, 0.6); }],
    [2.9, (d) => { d.cut([-0.3, 3.4, 3.4], [-0.5, 0.9, 0], 50); d.glide([0.2, 3.1, 3.9], [-0.4, 1.0, 0], 52, 0.5); }],
    [4.0, (d) => { d.cut([0.2, 0.35, 4.9], [0.2, 1.8, -0.4], 58); d.c.sfx("dragon", 0.6); }],
    // let go
    [5.0, (d) => { const c = d.c, D = c.D.rig, o = D.offset.clone(), to = d.v(1.2, 3.4, -9).sub(V(d.d.x - o.x, 0, 0)); on = false; c.sfx("swing_heavy"); c.sfx("kick_hit"); d.boom(1, 2.6); c.fx.ring(c.D.center(), d.col, 1.6, 0.35); let t = 0; c.fx.add({ update: (dt) => { t += dt; const u = clamp(t / 0.62); D.offset.set(lerp(o.x, to.x, u), lerp(o.y, to.y, u) + Math.sin(u * Math.PI) * 1.4, lerp(o.z, to.z, u)); D.offsetSpin += dt * 16; if (Math.random() < 0.8) c.fx.sprite(c.D.center(), d.col, 0.4, 0.5, { grow: -0.4 }); return u < 1 && d.on("warrior-whirl"); } }); if (c.A.mo) c.clip(c.A, { n: "sword_idle", from: 0.2, sp: 0.6, loop: true, fade: 0.2 }, [k(0.4, { rx: 0 }, "out"), k(9, { rx: 0 })]); else c.act(c.A, [k(0.3, { ...CUT, rx: 0.1, spin: 0 }, "out"), k(9, { ...CUT, rx: 0.1 })]); d.cut([1.9, 0.6, 3.6], [0.9, 2.3, -5], 54); }],
    [5.62, (d) => { const c = d.c, p = d.v(1.2, 2.6, -8.4); c.end("vanish"); c.D.rig.offset.set(0, 0, 0); c.D.rig.offsetSpin = 0; c.sfx("explosion"); c.sfx("fire"); c.flash("#ffb070", 1.1); d.boom(2.4, 5); c.explode(p, d.col, 1.6); for (let i = 0; i < 12; i++) { const q = p.clone().add(V(rnd(-2, 2), rnd(-3, -1), rnd(-0.6, 0.6))); plume(c.fx, () => q, { color: d.col, core: "#ffb04a", w: 2, h: rnd(3, 6), life: rnd(0.9, 1.6) }); } c.fx.motes([p], d.col, "embers", 80, 3); c.slow(0.5, 0.8); }],
    [6.5, (d) => { d.mood(0.6, 1.2); d.prop("ono"); d.cut([-1.5, 0.8, 2.6], [-0.2, 1.15, -0.4], 44); d.out("cheer"); }],
    [7.1, (d) => d.c.title("WHIRLWIND")],
  ], (d) => { on = false; d.c.D.rig.offset.set(0, 0, 0); d.c.D.rig.offsetSpin = 0; }, E("warrior")));
}

// ═════════ SHOGUN ════════════════════════════════════════════════════════════
{ let drop: () => void = () => {}, up = 0;
  CLASSIC.push(film("shogun-dragon", "Dragon Fan", "shogun", 9.8, [
    [0, (d) => { up = 0; d.mood(0.85, 1.6); d.daze(); d.push(0); d.c.sfx("fan"); d.c.sfx("conch", 0.7); d.cut([-0.3, 0.8, 2.3], [-0.75, 1.3, 0], 42); d.glide([-0.5, 0.6, 2.9], [-0.6, 1.45, -0.2], 48); d.c.fx.seal(d.c.at(d.c.A, 0.5, 1.25), d.col, 1.4, 1.4, { ch: "龍", normal: V(d.sx, 0, 0.5).normalize(), spin: 2 }); }],
    // it uncoils out of the seal
    [0.85, (d) => { const c = d.c, s = d.sx, X = d.d.x * s; c.sfx("dragon", 1.1); d.boom(1.4, 2.2, "gold"); const Q = [[-2.6, -1.5, -5], [-2.2, 1.4, -4], [-0.9, 1.3, -1.6], [-0.2, 1.6, 0.9], [1.5, 2.2, 1.7], [2.7, 2.6, 0], [1.6, 2.6, -1.9], [-1.4, 3.2, -2.4], [-2.6, 3.0, -0.4], [-0.9, 2.2, 1.3], [X + 0.95, 0.6, 0.6], [X + 0.75, 0.5, -0.75], [X - 0.8, 0.95, -0.65], [X - 0.75, 1.3, 0.75], [X + 0.75, 1.7, 0.7], [X + 0.7, 2.1, -0.7], [X - 0.6, 2.6, -0.6], [X - 0.4, 3.6, 0.3], [X, 5.5, 0], [X, 9, 0], [X, 16, 0]].map((p) => d.v(p[0], p[1], p[2])); const cv = new THREE.CatmullRomCurve3(Q, false, "centripetal"); cv.arcLengthDivisions = 800; const L = cv.getLength(); let at = 0, bd = 9, top = 0; for (let i = 0; i <= 800; i++) { const q = cv.getPointAt(i / 800); const e = q.distanceTo(Q[10]); if (e < bd) { bd = e; at = (i / 800) * L; } if (!top && i > 500 && q.y > 2.9 && Math.abs(q.x - d.d.x) < 0.7) top = (i / 800) * L; } stormDragon(c.fx, Q, (t) => (t < 2.5 ? lerp(3, at, smooth(t / 2.5)) : t < 3.9 ? lerp(at, top, smooth((t - 2.5) / 1.4)) : t < 4.3 ? top : top + Math.pow(t - 4.3, 1.6) * 7), 6.6, { color: d.col, length: 11, radius: 0.21, head: 0.85, roar: (t) => (t < 0.8 || (t > 3.9 && t < 4.6) ? 1 : 0.25) }); }],
    [1.2, (d) => { d.cut([0.2, 0.4, 5.0], [0.2, 1.9, -0.6], 58); d.glide([0.3, 0.45, 5.2], [0.2, 2.1, -0.6], 58, 0.5); }],
    [3.3, (d) => { const c = d.c; d.cut([0.9, 1.0, 4.6], [0.35, 1.35, 0], 46); d.glide([0.5, 0.9, 4.2], [0.4, 1.5, 0], 46, 0.6); c.sfx("tentacle"); d.freeze(); }],
    [4.3, (d) => { const c = d.c; d.boom(0.8, 1.8, "gold"); c.look(c.D, "glow", 0.3, d.col); drop = d.hang("shogun-dragon", () => up, 0); d.raise(0, -0.8, 0.4); up = 0.35; }],
    // straight up with him
    [5.15, (d) => { const c = d.c; c.sfx("dragon"); c.sfx("wind"); d.boom(1.2, 2.6); let t = 0; c.fx.add({ update: (dt) => { t += dt; up = 0.35 + Math.pow(t, 2) * 9; return t < 0.95 && d.on("shogun-dragon"); } }); shockwave(c.fx, d.d, 3.6, 0.9, d.col); d.cut([-0.5, 0.3, 4.0], [0.35, 2.8, 0], 60); d.glide([-0.4, 0.3, 4.2], [0.35, 4.4, -0.3], 64, 1.4); }],
    [6.1, (d) => { const c = d.c, p = V(d.d.x, 6.4, 0); drop(); c.end("vanish"); c.D.rig.offset.set(0, 0, 0); c.look(c.D, "none", 0); c.sfx("explosion"); c.sfx("gold"); c.sfx("thunder"); c.flash("#fff2cc", 1.3); d.boom(2.4, 3.6); c.fx.ring(p, d.col, 4, 0.8); c.fx.sparks(p, "#ffe9b0", 90, 10, 1); }],
    // and gold comes down
    [6.35, (d) => { const c = d.c; for (let i = 0; i < 6; i++) c.S.later(i * 0.16, () => c.fx.shards([V(d.d.x + rnd(-1.4, 1.4), rnd(4, 5.2), rnd(-1.4, 0.8))], "#ffcc55", { n: 26, speed: 1.6, emissive: 0.55, metal: 1, size: 0.045, life: 2.6, gravity: 4 })); d.mood(0.5, 1); d.slash(0, 0); d.cut([0.2, 0.7, 4.7], [0.0, 1.6, 0], 48); }],
    [7.3, (d) => { d.cut([-1.5, 0.95, 2.7], [-0.1, 1.2, -0.1], 42); d.out("nod"); d.c.sfx("gold", 0.6); }],
    [7.9, (d) => d.c.title("DRAGON FAN")],
  ], (d) => { drop(); d.c.D.rig.offset.set(0, 0, 0); }, E("shogun")));
}

// ═════════ BUKE ══════════════════════════════════════════════════════════════
const DRAWN: object = { hL: [0.08, 1.42, 0.62], eL: [1, -0.4, 0], wL: [0, 1, 0.1], hR: [-0.12, 1.45, -0.08], eR: [-1, 0.2, -0.5], wR: [0.04, 0, 1], uR: [0, 1, 0], hipYaw: -1.0, hdYaw: 0.95, spYaw: -0.15 }, LOOSED: object = { ...DRAWN, hR: [-0.35, 1.5, -0.35] };
const draw = (d: Dir, rx: number, t = 0.7, lean = 0) => { const { c } = d; d.prop("arrow", "yumi"); c.sfx("bow_draw"); if (c.A.mo) d.aim(rx, t, lean); else c.act(c.A, [k(t * 0.4, { ...DRAWN, hR: [0.05, 1.42, 0.45], rx }, "io"), k(t, { ...DRAWN, rx }, "io"), k(12, { ...DRAWN, rx })]); };
const loose = (d: Dir, rx: number) => { const { c } = d; c.sfx("bow_release"); d.prop(null); if (c.A.mo) d.shoot(rx); else c.act(c.A, [k(0.05, { ...LOOSED, rx }, "snap"), k(12, { ...LOOSED, rx })]); };
{ let burn: Burn = null;
  CLASSIC.push(film("buke-arrow", "Piercing Arrow", "buke", 8.8, [
    [0, (d) => { d.mood(0.9, 1.2); d.daze(); draw(d, -0.55, 0.9); d.cut([-0.5, 1.35, 1.9], [-1.1, 1.4, 0], 40); d.glide([-0.7, 1.4, 1.5], [-1.1, 1.45, 0], 36, 0.6); }],
    [0.8, (d) => { const c = d.c; c.sfx("magic_charge"); c.S.mood.wind = 2.8; c.fx.tornado(() => d.a, d.col, 1.3, 2.4); const tip = c.at(c.A, 0.9, 1.45); for (let i = 0; i < 40; i++) c.S.later(i * 0.03, () => { const a = rnd(0, 6.28), q = tip.clone().add(V(rnd(-0.2, 0.2), Math.cos(a) * 0.9, Math.sin(a) * 0.9)); c.fx.sprite(q, d.col, 0.07, 0.4, { vel: tip.clone().sub(q).multiplyScalar(2.3), grow: -0.5 }); }); }],
    [1.5, (d) => { d.cut([1.5, 1.5, 0.75], [-1.2, 1.45, 0], 34); d.glide([1.3, 1.48, 0.6], [-1.2, 1.46, 0], 30, 0.5); d.c.S.mood.dark = 1; }],
    // everything slows down except the arrow
    [2.3, (d) => { const c = d.c, a = c.at(c.A, 0.75, 1.45), b = c.D.rig.part("CHEST"); loose(d, -0.55); d.boom(1.2, 1.6); let t = 0; const T = 2.02, dir = b.clone().sub(a).normalize(), ln = a.distanceTo(b) - 0.5, tip = () => a.clone().addScaledVector(dir, ln * Math.pow(clamp(t / T), 1.15)); let ringT = 0;
      swarm(c.fx, shaftGeo(), 1, "#f6ffd8", T, () => ({ p: tip().addScaledVector(dir, -1.35), dir, s: 0.95 }), 0.95); c.fx.add({ update: (dt) => { t += dt; ringT += dt; const p = tip(); c.S.cam = { pos: p.clone().add(d.v(-0.55, 0.22, 0.95)), look: p.clone().add(d.v(0.5, -0.02, 0)), fov: 46, ease: 14 }; if (ringT > 0.2) { ringT = 0; c.fx.ring(p, d.col, 0.5, 0.45, dir); } for (let i = 0; i < 2; i++) { const q = t * 16 + i * 3.14, o = V(0, Math.cos(q) * 0.16, Math.sin(q) * 0.16); c.fx.sprite(p.clone().addScaledVector(dir, -0.3).add(o), i ? "#ffffff" : d.col, 0.09, 0.5, { grow: -0.4 }); } return t < T && d.on("buke-arrow"); } }); c.sfx("arrow_whiz"); c.sfx("wind"); c.S.mood.wind = 0.4; }],
    [3.2, (d) => d.c.sfx("arrow_whiz")],
    [4.4, (d) => { const c = d.c, p = c.D.rig.part("CHEST"), dir = V(d.sx, 0, 0); d.reel(3, "CHEST", "blade", 0.28); c.sfx("arrow_hit"); c.sfx("explosion"); c.sfx("thunder"); c.flash("#fbffe0", 1.3); d.boom(2.4, 4.6); c.fx.beam(p, p.clone().addScaledVector(dir, 8), "#ffffff", 0.06, 0.7); for (let i = 0; i < 4; i++) c.S.later(i * 0.05, () => c.fx.ring(p.clone().addScaledVector(dir, 0.4 + i * 0.7), d.col, 1.0 + i * 0.6, 0.6, dir)); c.fx.tornado(() => d.d, d.col, 1.6, 3.4); shockwave(c.fx, d.d, 4.6, 1, d.col); d.freeze(); d.cut([-0.3, 0.7, 4.4], [0.7, 1.3, 0], 48); c.slow(0.3, 1.0); }],
    [5.0, (d) => { burn = d.burn(d.col, 1.4, "#ffffff"); d.c.sfx("dissolve"); }],
    [6.2, (d) => { d.away(); d.mood(0.4, 1); d.prop(null, null); d.cut([-1.7, 0.95, 2.6], [-0.4, 1.2, -0.1], 42); d.out("bow", -1.4, -0.3); }],
    [6.8, (d) => { d.c.title("PIERCING ARROW"); d.c.end("vanish"); burn?.set(0); }],
  ], () => { burn?.set(0); }, E("buke")));
}
{ let drop: () => void = () => {};
  CLASSIC.push(film("buke-rain", "Rain of a Hundred", "buke", 9.2, [
    [0, (d) => { const c = d.c; d.mood(0.85, 1.2); d.daze(); draw(d, -0.3, 0.7, -0.3); if (!c.A.mo) c.act(c.A, [k(0.6, { ...DRAWN, hL: [0.10, 1.85, 0.42], wL: [0, 0.75, 0.65], hR: [-0.08, 1.64, -0.08], wR: [0.04, 0.6, 0.8], hdPitch: -0.35, spPitch: -0.15, rx: -0.3 }, "io"), k(12, { ...DRAWN, hL: [0.10, 1.85, 0.42], wL: [0, 0.75, 0.65], hR: [-0.08, 1.64, -0.08], wR: [0.04, 0.6, 0.8], hdPitch: -0.35, spPitch: -0.15, rx: -0.3 })]); d.cut([-0.3, 0.5, 2.3], [-0.95, 1.4, 0], 44); d.glide([-0.2, 0.4, 2.9], [-0.9, 1.7, 0], 50); }],
    // one goes up
    [0.95, (d) => { const c = d.c, a = c.A.center().add(V(0, 0.5, 0)); c.sfx("bow_release"); d.prop(null); if (c.A.mo) d.shoot(-0.3, -0.3); swarm(c.fx, shaftGeo(), 1, "#f6ffd8", 0.8, (_i, t) => ({ p: a.clone().add(d.v(t * 1.2, t * 13, -t * 3)), dir: d.v(0.1, 1, -0.22), s: 0.9 }), 0.9); d.cut([0.0, 0.3, 4.4], [-0.2, 3.0, -1], 60); d.glide([0.1, 0.3, 4.6], [0, 4.4, -1.6], 64, 1.4); }],
    // and the sky answers
    [1.6, (d) => { const c = d.c, n = low(d) ? 60 : 130; d.boom(1.2, 1.2, "thunder"); c.sfx("wind"); c.S.mood.dark = 1; c.S.mood.wind = 2.4; const P = Array.from({ length: n }, (_, i) => ({ x: rnd(-1.9, 1.9), z: rnd(-1.6, 1.1), hx: rnd(-4.6, 4.6), hy: rnd(5.0, 7.4), hz: rnd(-5.5, -1), g: 1.35 + (i / n) * 2.0 })); swarm(c.fx, shaftGeo(), n, d.col, 5.4, (i, t) => { const q = P[i], hov = V(q.hx, q.hy + Math.sin(t * 2 + i) * 0.08, q.hz), hit = i % 4 === 0, to = hit ? c.D.rig.part(i % 8 ? "CHEST" : "BELLY").add(V(((i * 7) % 5 - 2) * 0.05, 0, 0)) : V(d.d.x + q.x, 0.15, q.z), dir = to.clone().sub(hov).normalize(); if (t < q.g) return { p: hov, dir: V(0, -1, 0).lerp(dir, smooth((t - 0.6) / 0.5)), s: 0.85 * smooth((t - (i % 30) * 0.012) / 0.3) }; const u = clamp((t - q.g) / 0.2), end = to.clone().addScaledVector(dir, hit ? -0.95 : -1.15); return { p: hov.lerp(end, u), dir, s: 0.85 * (t - q.g > (hit ? 0.45 : 1.6) ? clamp(1 - (t - q.g - (hit ? 0.45 : 1.6)) * 4) : 1) }; }, 0.75); }],
    [2.3, (d) => { d.cut([1.8, 1.4, 1.3], [-0.2, 4.6, -2.6], 58); d.glide([1.7, 1.35, 1.2], [0, 4.4, -2.8], 54, 0.5); }],
    [2.95, (d) => { d.cut([0.1, 0.7, 4.6], [0.3, 1.5, 0], 52); d.glide([0.5, 0.7, 4.0], [0.4, 1.3, 0], 48, 0.4); }],
    ...Array.from({ length: 9 }, (_, i): Step => [3.15 + i * 0.22, (d) => { d.c.sfx("arrow_hit", 0.8); d.c.sfx("arrow_whiz", 0.5); d.reel(i % 3 === 2 ? 2 : 1, (["CHEST", "BELLY", "HEAD"] as const)[i % 3], "blade", 0.02); d.boom(0.3, 1); d.c.fx.dust(d.d.add(V(rnd(-1.4, 1.4), 0, rnd(-1, 0.8))), 0.5); }]),
    [5.2, (d) => { d.freeze(); d.c.S.mood.wind = 0.5; d.cut([-0.6, 0.35, 4.0], [0.3, 2.2, 0], 56); d.glide([-0.5, 0.35, 4.3], [0.3, 3.2, 0], 60, 0.8); d.c.sfx("magic_charge"); }],
    // the hundredth
    [5.35, (d) => { const c = d.c, x = d.d.x; swarm(c.fx, shaftGeo(), 1, "#f6ffd8", 2.9, (_i, t) => { const y = t < 0.8 ? 11 - 1.8 * smooth(t / 0.8) : Math.max(4.6, 9.2 - Math.pow((t - 0.8) / 0.15, 2) * 4.6); return { p: V(x, y, 0), dir: V(0, -1, 0.02), s: 3.0 * smooth(t / 0.4) * clamp((2.9 - t) * 2.5) }; }, 0.9); }],
    [6.3, (d) => { const c = d.c; d.slam(); c.sfx("explosion"); c.sfx("arrow_hit"); c.sfx("thunder"); c.flash("#fbffe0", 1.2); d.boom(2.4, 5); c.stop(0.22); d.crater(1.2, "#3e4632"); c.fx.tornado(() => d.d, d.col, 1.8, 4); pillar(c.fx, d.d, d.col, 0.45, 0.9, 12); d.cut([-0.5, 1.2, 4.8], [0.3, 1.2, 0], 48); c.slow(0.45, 0.8); }],
    [7.0, (d) => { const c = d.c; drop(); d.away(); c.end("dissolve", d.col); d.mood(0.4, 1); d.prop(null, null); }],
    [7.35, (d) => { d.cut([-1.6, 0.95, 2.6], [-0.3, 1.2, -0.1], 42); d.out("nod"); d.c.title("RAIN OF A HUNDRED"); }],
  ], () => { drop(); }, E("buke")));
}

// ═════════ WOKOU ═════════════════════════════════════════════════════════════
{ let drop: () => void = () => {}, kegs: THREE.Object3D[] = [];
  const spark = (d: Dir, o: THREE.Object3D, sec: number) => { let t = 0, a = 0; d.c.fx.add({ update: (dt) => { t += dt; a += dt * 30; while (a > 1) { a--; d.c.fx.sprite(o.localToWorld(V(0.035, 0.45, 0)), Math.random() < 0.5 ? "#ffd04a" : "#ff8a3a", 0.07, 0.25, { vel: V(rnd(-0.5, 0.5), 0.9, rnd(-0.5, 0.5)), grow: 0.4 }); } return t < sec && !!o.parent; } }); };
  CLASSIC.push(film("wokou-keg", "Powder Keg", "wokou", 9, [
    [0, (d) => { kegs = []; d.mood(0.85, 1.6); d.daze(); d.c.sfx("conch", 0.7); d.raise(-0.1, -1.0, 0.5); d.cut([-0.4, 0.5, 2.2], [-0.85, 1.3, 0], 42); d.glide([0.0, 0.7, 3.2], [-0.5, 1.2, 0], 46); }],
    // they roll in from everywhere
    [0.7, (d) => { const c = d.c, n = 7; c.sfx("rocks", 0.5); d.cut([0.3, 0.32, 3.8], [0.35, 0.7, 0], 50); d.glide([0.5, 0.45, 4.2], [0.35, 0.9, 0], 50, 0.6); for (let i = 0; i < n; i++) { const o = makeWeapon("keg"), a = (i / n) * 6.283 + 0.4, end = d.d.add(V(Math.cos(a) * 0.78, 0, Math.sin(a) * 0.68)), st = end.clone().add(V(Math.cos(a) * 5, 0, Math.sin(a) * 4)); o.scale.setScalar(1.7); kegs.push(o); const T = 0.5 + i * 0.13; let snd = false; c.fx.animate(o, 6, (q, t) => { if (!q.visible) return; const u = 1 - Math.pow(1 - clamp(t / T), 2); q.position.lerpVectors(st, end, u); if (u < 1) { q.position.y = 0.28; q.rotation.set(0, -a, (1 - u) * 14 + 1.57); } else { q.position.y = 0; q.rotation.set(0, i, 0); if (!snd) { snd = true; c.sfx("staff_hit", 0.6); c.fx.dust(end, 0.5); c.shake(0.4); } } }); c.S.later(T + 0.3, () => { spark(d, o, 3.4); }); } }],
    [2.1, (d) => { const c = d.c; c.sfx("fuse"); d.cut([1.3, 0.8, 2.6], [0.45, 0.6, 0], 40); d.glide([1.1, 0.7, 2.2], [0.45, 0.55, 0], 38, 0.5); c.act(c.D, [k(0.3, { ...S.dizzyA, hdPitch: 0.7, spPitch: 0.4, hdYaw: 0 }, "io"), k(0.9, { ...S.dizzyA, hdPitch: 0.75, spPitch: 0.45, hdYaw: 0.3 }, "io"), k(1.4, { ...S.dizzyA, hdPitch: 0.75, spPitch: 0.45, hdYaw: -0.3 }, "io"), k(12, S.dizzyA)]); }],
    [2.75, (d) => { d.c.sfx("fuse"); d.cut([0.5, 1.45, 1.35], [0.45, 1.4, 0], 32); d.c.act(d.c.D, [k(0.18, { ...S.dizzyA, hdPitch: -0.2, spPitch: -0.1, hL: [0.3, 1.7, 0.4], hR: [-0.3, 1.7, 0.4] }, "snap"), k(12, { ...S.dizzyA, hdPitch: -0.2, spPitch: -0.1, hL: [0.3, 1.7, 0.4], hR: [-0.3, 1.7, 0.4] })]); }],
    [3.3, (d) => { d.slash(-0.35, -0.3, 0.42); d.cut([-1.6, 0.7, 2.6], [0.2, 1.1, 0], 46); d.c.S.mood.dark = 1; }],
    [3.72, (d) => { const c = d.c; kegs.forEach((o) => { o.visible = false; }); c.sfx("explosion"); c.sfx("thunder"); c.flash("#ffe0b0", 1.4); d.boom(2.2, 5.4); c.stop(0.2); kegs.forEach((o, i) => c.S.later(i * 0.04, () => { c.explode(o.position.clone().setY(0.5), i % 2 ? "#ff8a3a" : "#ffc04a", 0.9); })); drop = d.hang("wokou-keg", () => 2.7, -0.9); d.crater(1.3, "#3a3a34"); d.cut([-0.3, 0.35, 4.7], [0.35, 2.2, 0], 58); c.slow(0.4, 1.0); }],
    // powder first, then the sea
    [4.9, (d) => { const c = d.c; c.sfx("wave"); d.raise(-0.2, -0.7, 0.35); d.boom(0.6, 1); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, p = d.d.add(V(Math.cos(a) * 1.4, 0, Math.sin(a) * 1.2)); c.S.later(i * 0.04, () => plume(c.fx, () => p, { color: d.col, core: "#c8f4ff", w: 1, h: rnd(1.6, 2.8), life: 1, speed: 3.2 })); } }],
    [5.4, (d) => { const c = d.c; d.slash(-0.2, -0.1, 0.32); d.cut([0.2, 0.4, 5.0], [0.3, 2.4, -0.3], 58); c.sfx("dragon", 0.6); const X = d.d.x; stormDragon(c.fx, [V(X, -9, 0), V(X, -4, 0), V(X, 0, 0), V(X, 3, 0), V(X + 0.3, 6, -0.3), V(X, 10, 0), V(X, 20, 0)], (t) => 4.5 + t * 11, 1.9, { color: d.col, length: 7, radius: 0.42, head: 1.3, quiet: true, roar: () => 1 }); }],
    [5.72, (d) => { const c = d.c; c.sfx("splash"); c.sfx("explosion_small"); d.boom(1.8, 3.6); splash(c.fx, c.D.center(), d.col, 2.2, 90); c.flash("#c8f4ff", 0.8); }],
    [5.95, (d) => { const c = d.c; drop(); c.end("vanish"); c.D.rig.offset.set(0, 0, 0); splash(c.fx, V(d.d.x, 3.6, 0), d.col, 1.8, 70); }],
    [6.7, (d) => { d.mood(0.5, 1.2); d.cut([-1.6, 0.95, 2.6], [-0.3, 1.2, -0.1], 42); d.out("cheer"); }],
    [7.2, (d) => d.c.title("POWDER KEG")],
  ], (d) => { drop(); d.c.D.rig.offset.set(0, 0, 0); kegs.forEach((o) => { o.visible = false; }); }, E("wokou")));
}
{ let held = false, y = 0, side = 0;
  CLASSIC.push(film("wokou-kraken", "Kraken's Grip", "wokou", 9.8, [
    [0, (d) => { held = false; y = 0; side = 0; d.mood(0.95, 2.2); d.daze(); d.c.sfx("conch"); d.raise(-0.1, -0.9, 0.5); d.cut([-0.4, 0.4, 2.2], [-0.85, 1.35, 0], 44); d.glide([-0.1, 0.4, 3.2], [-0.6, 1.6, -0.2], 50); }],
    [0.85, (d) => { const c = d.c; d.slash(-0.1, -0.05); c.S.later(0.4, () => { c.sfx("splash"); c.sfx("wave"); d.boom(1, 2); c.fx.seal(V(d.d.x, 0.05, 0), d.col, 3.6, 5.4, { ch: "海", spin: -1.4 }); shockwave(c.fx, d.d, 4, 1.1, d.col); d.cut([0.6, 0.35, 4.2], [0.35, 0.9, 0], 50); }); }],
    // they come up one by one
    [1.7, (d) => { const c = d.c, n = low(d) ? 5 : 8; for (let i = 0; i < n; i++) { const a = Math.PI * 0.95 + (i / (n - 1)) * Math.PI * 1.1, r = 2.0 + (i % 2) * 0.8, p = d.d.add(V(Math.cos(a) * r * 1.1, 0, Math.sin(a) * r)), g = i * 0.14; c.S.later(g, () => { c.sfx("tentacle", 0.7); splash(c.fx, p.clone().setY(0.1), d.col, 0.8, 24); plume(c.fx, () => p, { color: d.col, core: "#c8f4ff", w: 0.9, h: 1.4, life: 0.6, speed: 3 }); c.shake(0.8); }); tentacle(c.fx, 6.4 - g, (t) => ({ p, up: smooth((t - g) / 0.7) * (1 - smooth((t + g - 5.3) / 0.9)), curl: 0.55 + 0.25 * Math.sin(t * 1.7 + i), lean: 0.55 + 0.25 * Math.sin(t * 1.1 + i * 2), dir: -Math.atan2(d.d.z - p.z, d.d.x - p.x) }), "#7a4ac0", 3.4 + (i % 3) * 0.7, 0.26); } d.cut([0.1, 0.35, 5.0], [0.3, 1.7, -0.6], 58); d.glide([0.3, 0.4, 5.2], [0.35, 2.0, -0.7], 60, 0.5); }],
    [2.9, (d) => { d.cut([1.7, 1.5, 1.6], [0.0, 2.0, -1.4], 52); d.c.sfx("dragon", 0.5); }],
    // this one is for him
    [3.45, (d) => { const c = d.c, R = c.D.rig; held = true; c.sfx("tentacle"); c.sfx("splash"); d.boom(0.9, 2.4); d.reel(2, "BELLY", "magic", 0.08); c.act(c.D, [k(0.2, { ...S.launch, rx: 0, ry: 0, tumble: 0 }, "out"), k(12, { ...S.launch, rx: 0, ry: 0, tumble: 0.1 })]); const x = d.d.x; tentacle(c.fx, 4.2, (t) => ({ p: V(x + side - 0.28, y - 0.1, -0.1), up: smooth(t / 0.35), curl: 1.55, lean: 0.4, dir: 0 }), "#8a4ad0", 2.5, 0.22); tentacle(c.fx, 4.2, (t) => ({ p: V(x + side + 0.26, y - 0.5, 0.12), up: smooth((t - 0.1) / 0.35), curl: 1.7, lean: 0.5, dir: Math.PI }), "#7a4ac0", 2.3, 0.2); c.fx.add({ update: () => { if (!held || !d.on("wokou-kraken")) return false; R.offset.set(side, Math.max(0, y), 0); return true; } }); d.cut([-0.4, 0.4, 4.4], [0.35, 1.6, 0], 52); }],
    [3.6, (d) => { let t = 0; const c = d.c; let a = false, b = false; c.fx.add({ update: (dt) => { if (!held || !d.on("wokou-kraken")) return false; t += dt; const T = t; // up, down, up, down
        if (T < 0.8) { y = 2.1 * smooth(T / 0.8); } else if (T < 0.95) { y = 2.1 * (1 - Math.pow((T - 0.8) / 0.15, 2)); side = -0.5 * d.sx * ((T - 0.8) / 0.15); } else if (T < 1.75) { if (!a) { a = true; hitFloor(d); } y = 2.5 * smooth((T - 1.0) / 0.7); side = lerp(-0.5, 0.7, smooth((T - 1.0) / 0.7)) * d.sx; } else if (T < 1.9) { y = 2.5 * (1 - Math.pow((T - 1.75) / 0.15, 2)); } else { if (!b) { b = true; hitFloor(d); c.slow(0.5, 0.4); } y = 0; side = lerp(0.7, 0, smooth((T - 1.9) / 0.5)) * d.sx; } return T < 2.45; } }); }],
    // and home
    [6.2, (d) => { const c = d.c; c.S.mood.dark = 1; c.sfx("tentacle"); c.sfx("sink"); d.cut([0.9, 1.1, 3.0], [0.4, 0.6, 0], 46); d.glide([0.8, 1.3, 2.6], [0.4, 0.3, 0], 42, 0.6); let t = 0; c.fx.add({ update: (dt) => { t += dt; y = -Math.pow(t, 2) * 1.7; c.D.rig.offset.y = y; return t < 1.2 && d.on("wokou-kraken"); } }); }],
    [7.2, (d) => { const c = d.c; held = false; c.end("vanish"); c.D.rig.offset.set(0, 0, 0); c.sfx("splash"); c.sfx("wave"); d.boom(1.4, 2.6); splash(c.fx, d.d.setY(0.2), d.col, 2, 80); for (let i = 0; i < 6; i++) plume(c.fx, () => d.d.add(V(rnd(-0.5, 0.5), 0, rnd(-0.4, 0.4))), { color: d.col, core: "#c8f4ff", w: 1, h: rnd(1.8, 3), life: 0.9, speed: 3 }); }],
    [7.7, (d) => { d.mood(0.6, 1.4); d.cut([-1.6, 0.95, 2.6], [-0.3, 1.2, -0.1], 42); d.out("look"); d.c.title("KRAKEN'S GRIP"); }],
  ], (d) => { held = false; d.c.D.rig.offset.set(0, 0, 0); }, E("wokou")));
}
function hitFloor(d: Dir) { const c = d.c, p = d.d; c.hit(3, undefined, "CHEST", d.col, "magic"); c.sfx("explosion_small"); c.sfx("body_fall"); c.sfx("splash"); d.boom(1.4, 4); c.stop(0.12); crackFloor(c.fx, p, 1.5, 4, d.col); heave(c.fx, p, 0.8, 3, "#2a3a40"); splash(c.fx, p.clone().setY(0.2), d.col, 1.3, 40); shockwave(c.fx, p, 2.8, 0.7, d.col); }

// ═════════ SOHEI ═════════════════════════════════════════════════════════════
{ let drop: () => void = () => {}, burn: Burn = null;
  CLASSIC.push(film("sohei-strikes", "Thousand Strikes", "sohei", 9.4, [
    [0, (d) => { d.mood(0.85, 1.2); d.daze(); d.punches(0.5); d.cut([0.0, 1.3, 2.5], [0.1, 1.2, 0], 40); d.c.sfx("bell", 0.6); }],
    ...([[0.24, "HEAD"], [0.42, "HEAD"], [0.61, "CHEST"], [0.79, "HEAD"]] as const).map(([t, w]): Step => [t, (d) => { d.reel(1, w, "fist", 0.045); d.boom(0.35, 0.8); }]),
    [1.15, (d) => { const c = d.c; d.raise(-0.35, -0.8, 0.5); c.S.mood.dark = 1; c.sfx("magic_charge"); c.sfx("bell"); d.cut([-0.9, 0.4, 3.0], [-0.9, 1.6, 0], 48); d.glide([-0.6, 0.4, 4.2], [-0.6, 1.9, -0.4], 56, 0.8); c.fx.seal(c.at(c.A, -0.5, 1.7), d.col, 3.6, 5.6, { ch: "千", normal: V(d.sx * 0.45, 0, 1).normalize(), spin: 0.8 }); }],
    // every arm the guardian has
    [1.8, (d) => { const c = d.c, n = low(d) ? 6 : 10; for (let i = 0; i < n; i++) { const a = -0.35 + (i / (n - 1)) * 3.84, R = 1.55, h = d.v(-1.35 + Math.cos(a) * -0.55, 1.75 + Math.sin(a) * R - 0.2, Math.cos(a) * R * 1.15 - 0.2); const T = 0.95 + (i * 0.37) % 0.5; giantHand(c.fx, 4.5, (t) => { let u = 0; if (t > T && t < 3.75) { const q = ((t - T) % 0.5) / 0.5; u = q < 0.22 ? Math.pow(q / 0.22, 1.6) : 1 - smooth((q - 0.22) / 0.6); } const to = c.D.rig.part("CHEST").add(V(-0.75 * d.sx, ((i % 5) - 2) * 0.12, ((i % 3) - 1) * 0.1)); const p = h.clone().lerp(to, u), aim = to.clone().sub(h); return { p, r: [Math.PI / 2 - Math.atan2(aim.y, Math.hypot(aim.x, aim.z)), Math.atan2(aim.x, aim.z), 0], s: 0.62 * smooth((t - i * 0.05) / 0.35), curl: 1.05, k: 0.75 * clamp((4.5 - t) * 2.5) }; }, d.col, "light", 0.12); } }],
    [2.55, (d) => { d.cut([0.5, 1.0, 3.6], [0.0, 1.35, 0], 48); d.glide([0.9, 1.05, 3.2], [0.2, 1.3, 0], 46, 0.4); d.slash(-0.35, -0.3); }],
    ...Array.from({ length: 17 }, (_, i): Step => [2.9 + i * 0.155, (d) => { d.c.sfx(i % 2 ? "punch_med" : "punch_heavy", 0.8); d.reel(1, (["CHEST", "HEAD", "BELLY"] as const)[i % 3], "fist", 0.015); d.boom(0.25, 0.9); if (i === 6) d.cut([1.7, 1.3, 1.9], [0.35, 1.2, 0], 44); if (i === 11) d.cut([-0.5, 0.4, 3.0], [0.4, 1.25, 0], 46); }]),
    [5.65, (d) => { const c = d.c; d.freeze(); d.raise(-0.3, -0.5, 0.4); c.S.mood.wind = 0.4; d.cut([0.1, 0.4, 4.9], [-0.4, 1.7, -0.3], 54); const h = d.v(-3.1, 0.9, -0.3); giantHand(c.fx, 2.2, (t) => { const u = t < 0.75 ? -0.12 * smooth(t / 0.7) : Math.pow(clamp((t - 0.75) / 0.16), 2); return { p: h.clone().add(d.v(1.75 * u, 0.0, 0.25 * u)), r: [Math.PI / 2, (d.sx * Math.PI) / 2, 0], s: 1.9 * smooth(t / 0.4), curl: 1.05, k: clamp((2.2 - t) * 1.6) }; }, d.col); c.sfx("magic_charge"); }],
    [6.12, (d) => d.slash(-0.3, -0.2, 0.44)],
    [6.56, (d) => { const c = d.c; d.reel(3, "CHEST", "fist", 0.26); c.sfx("explosion"); c.sfx("punch_heavy"); c.sfx("bell"); c.flash("#fff4d0", 1.2); d.boom(2.4, 5); shockwave(c.fx, d.d, 5, 1, d.col); d.crater(1, "#5a4a30"); drop = d.hang("sohei-strikes", () => 0.9, -0.6); burn = d.burn(d.col, 1.3, "#ffffff"); c.fx.ring(c.D.center(), d.col, 3, 0.5, V(d.sx, 0, 0)); d.cut([-0.4, 0.9, 4.6], [0.5, 1.4, 0], 48); c.slow(0.4, 0.8); }],
    [7.5, (d) => { d.mood(0.4, 1); d.cut([-1.6, 1.0, 2.6], [-0.4, 1.2, -0.1], 42); d.out("bow", -1.4, -0.3); d.c.title("THOUSAND STRIKES"); }],
    [8.0, (d) => { drop(); d.c.end("vanish"); burn?.set(0); d.c.D.rig.offset.set(0, 0, 0); }],
  ], (d) => { drop(); burn?.set(0); d.c.D.rig.offset.set(0, 0, 0); }, E("sohei")));
}
{ let glow = 0, tilt = 0;
  CLASSIC.push(film("sohei-bell", "Temple Bell", "sohei", 9.8, [
    [0, (d) => { glow = 0; tilt = 0; d.mood(0.85, 1); d.daze(); d.out("bow", -0.4, -0.2); d.c.sfx("bell", 0.5); d.cut([-0.4, 0.9, 2.4], [-0.9, 1.2, 0], 40); d.glide([-0.2, 0.6, 3.2], [-0.6, 1.4, 0], 46); }],
    [1.1, (d) => { const c = d.c; d.raise(-0.2, -0.7, 0.45); c.S.mood.dark = 1; c.sfx("bell_fall"); d.cut([-0.3, 0.3, 4.0], [0.3, 2.6, -0.3], 60); c.fx.seal(V(d.d.x, 0.05, 0), d.col, 2.6, 2.2, { ch: "鐘", spin: 1.2 }); c.fx.seal(V(d.d.x, 5, 0), d.col, 4, 1.4, { ch: "鐘", normal: V(0, -1, 0.4).normalize(), spin: -1.2 }); const x = d.d.x; greatBell(c.fx, 7.0, (t) => { const f = t < 0.7 ? 7.5 - 1.2 * smooth(t / 0.7) : Math.max(0, 6.3 * (1 - Math.pow((t - 0.7) / 0.32, 2.2))); const up = t > 5.6 ? Math.pow(t - 5.6, 2) * 5 : 0; glow *= 0.955; tilt *= 0.965; return { p: V(x, f + up + Math.abs(tilt) * 0.12, 0), s: 1.38, tilt: tilt * Math.sin(t * 17), glow }; }, d.col); }],
    [1.75, (d) => d.slash(-0.2, -0.15)],
    [2.14, (d) => { const c = d.c; c.D.rig.model.visible = false; c.sfx("bell"); c.sfx("explosion"); c.sfx("rocks"); c.flash("#ffe6b0", 1); d.boom(1.8, 5); c.stop(0.2); d.crater(1.35, "#5a4a30"); c.fx.dust(d.d, 2.8); d.cut([-0.5, 0.8, 4.6], [0.35, 1.2, 0], 48); c.slow(0.6, 0.4); }],
    // somebody has to ring it
    ...[3.0, 3.85, 4.7].map((t, i): Step => [t, (d) => { const c = d.c, big = i === 2, s = i % 2 ? -1 : 1, x = d.d.x; if (i === 0) d.raise(-0.25, -0.5, 0.3); c.sfx("magic_charge", 0.5); d.cut([[0.2, 0.9, 4.4], [0.9, 0.45, 3.6], [0.1, 0.5, 5.2]][i], [0.3, 1.25, 0], [48, 46, 54][i]); giantHand(c.fx, 1.1, (q) => { const u = q < 0.38 ? -0.1 * smooth(q / 0.35) : Math.pow(clamp((q - 0.38) / 0.14), 2); return { p: V(x, 0.05, -0.2).add(d.v(s * (-3.7 + 1.95 * u), 0, 0)), r: [0, (s * d.sx * Math.PI) / 2, 0], s: big ? 1.7 : 1.3, curl: 0.05, k: smooth(q / 0.2) * clamp((1.1 - q) * 3) }; }, d.col); c.S.later(0.5, () => { c.sfx("bell", 1.1); c.sfx("punch_heavy"); if (big) c.sfx("thunder"); glow = big ? 1.6 : 0.9; tilt = (big ? 0.16 : 0.09) * s; d.boom(big ? 1.8 : 1.1, big ? 4.4 : 2.8); c.stop(big ? 0.16 : 0.09); for (let j = 0; j < 3; j++) c.S.later(j * 0.12, () => { shockwave(c.fx, d.d, 3 + j * 1.2 + i, 0.9, d.col); c.fx.ring(V(x, 1.3, 0), d.col, 1.8 + j * 0.8 + i * 0.4, 0.6); }); if (big) { c.flash("#fff4d0", 0.9); c.slow(0.5, 0.6); } }); }]),
    // under it there is only light
    [6.75, (d) => { const c = d.c; c.sfx("sky"); c.sfx("dissolve"); d.boom(1.4, 1.2); pillar(c.fx, d.d, d.col, 0.75, 1.6, 12); c.fx.motes([d.d.setY(0.4), d.d.setY(1), d.d.setY(1.6)], "#ffe6b0", "spirit", 110, 3); c.D.rig.visible = false; c.D.state = "done"; d.cut([0.0, 0.5, 4.8], [0.3, 1.9, 0], 52); }],
    [7.7, (d) => { d.mood(0.35, 1); d.c.end("vanish"); d.cut([-1.6, 1.0, 2.6], [-0.3, 1.2, -0.1], 42); d.out("bow", -1.4, -0.2); d.c.title("TEMPLE BELL"); }],
  ], undefined, E("sohei")));
}

// ═════════ YAMABUSHI ═════════════════════════════════════════════════════════
{ let still = false;
  CLASSIC.push(film("yamabushi-seal", "Mountain Seal", "yamabushi", 9.4, [
    [0, (d) => { still = false; d.mood(0.9, 1.2); d.daze(); d.prop("shakujo"); d.raise(-0.1, -0.8, 0.5); d.c.sfx("bell", 0.6); d.cut([-0.4, 0.5, 2.3], [-0.85, 1.35, 0], 42); d.glide([-0.2, 0.6, 3.0], [-0.7, 1.4, 0], 46); }],
    // bound first
    ...[0.8, 1.1, 1.4, 1.7, 2.0].map((t, i): Step => [t, (d) => { const c = d.c, ch = "臨兵闘者皆"[i], a = (i / 5) * 6.283 + 0.4; c.sfx("seal"); d.boom(0.4, 0.7); if (!i) { d.slash(-0.1, -0.05); d.cut([0.9, 1.1, 3.0], [0.4, 1.15, 0], 44); d.glide([0.2, 1.2, 3.4], [0.4, 1.15, 0], 46, 0.4); } const p = d.d.add(V(Math.cos(a) * 1.05, 1.15 + (i % 2) * 0.35, Math.sin(a) * 0.95)); c.fx.seal(p, d.col, 0.85, 3.8 - i * 0.3, { ch, normal: V(Math.cos(a), 0, Math.sin(a)), spin: i % 2 ? 1 : -1 }); c.fx.beam(p, c.D.rig.part("CHEST"), d.col, 0.012, 3.2 - i * 0.3); d.reel(1, "CHEST", "none" as "magic", 0.03); }]),
    [2.5, (d) => { const c = d.c; still = true; d.freeze(); c.look(c.D, "stone", 0.4); c.sfx("stone"); d.raise(-0.15, -0.6, 0.5); c.S.mood.dark = 1; d.cut([-0.3, 0.3, 4.3], [0.2, 2.6, -0.6], 60); d.glide([-0.2, 0.3, 4.6], [0.25, 3.7, -0.8], 64, 0.8); c.fx.seal(V(d.d.x, 5.6, -0.3), d.col, 6, 2.6, { ch: "山", normal: V(0, -1, 0.35).normalize(), spin: 0.5 }); c.sfx("rocks"); d.boom(0.9, 1.6, "thunder"); }],
    // the mountain is not a figure of speech
    [2.9, (d) => { const c = d.c, x = d.d.x; peak(c.fx, 5.2, (t) => { const y = t < 1.5 ? lerp(12, 5.4, smooth(t / 1.5)) : Math.max(0.35, 5.4 - Math.pow((t - 1.5) / 0.3, 2) * 5.05); const e = smooth((t - 4.0) / 1.1); return { p: V(x, y - e * 4.5, -0.1), s: 1.35, ry: t < 1.8 ? t * 0.35 : 0.63 }; }, d.col); for (let i = 0; i < 6; i++) c.S.later(0.2 + i * 0.22, () => { c.shake(0.8); c.fx.rocks(V(x + rnd(-1, 1), 3.4, rnd(-0.8, 0.6)), 4, 0.5, 1.4, "#4a5a52"); }); }],
    [3.75, (d) => { d.cut([1.6, 1.3, 1.6], [0.2, 3.2, -0.5], 56); d.c.sfx("wind"); }],
    [4.3, (d) => { d.slash(-0.15, -0.05); d.cut([0.0, 0.45, 5.4], [0.2, 1.9, -0.2], 56); }],
    [4.7, (d) => { const c = d.c; c.D.rig.model.visible = false; c.sfx("explosion"); c.sfx("rocks"); c.sfx("stone"); c.sfx("thunder"); c.flash("#dfffee", 1.1); d.boom(2.4, 6.5); c.stop(0.28); d.crater(1.8, "#44524c"); crackFloor(c.fx, V(0, 0.02, 0), 4, 5, d.col); c.fx.dust(d.d, 3.6); c.fx.rocks(d.d, 24, 1.6, 3, "#4a5a52"); for (let i = 0; i < 3; i++) c.S.later(i * 0.15, () => shockwave(c.fx, d.d, 6, 1.1, d.col)); c.slow(0.45, 0.8); }],
    [5.6, (d) => { const c = d.c; c.sfx("seal"); c.fx.seal(d.d.setY(0).add(V(0, 1.6, 1.7)), d.col, 2.2, 1.4, { ch: "封", normal: V(0, 0.2, 1).normalize(), spin: 0 }); d.boom(1, 1.2, "bell"); d.cut([0.2, 0.9, 4.8], [0.3, 1.6, 0], 48); }],
    [6.9, (d) => { d.c.sfx("sink"); d.c.shake(1.4); }],
    [7.3, (d) => { d.mood(0.45, 1); d.c.end("vanish"); d.prop("shakujo"); d.cut([-1.6, 0.95, 2.6], [-0.3, 1.25, -0.1], 42); d.out("bow", -1.4, -0.15); d.c.title("MOUNTAIN SEAL"); }],
  ], () => { void still; }, E("yamabushi")));
}
{ let grab = false, B: { pos: THREE.Vector3 } | null = null;
  CLASSIC.push(film("yamabushi-tengu", "Tengu Gale", "yamabushi", 9.6, [
    [0, (d) => { grab = false; B = null; const c = d.c; d.mood(0.9, 1.8); d.daze(); d.prop(null, "conch"); c.sfx("conch"); if (c.A.mo) d.raise(-0.1, -0.8, 0.5); else c.act(c.A, [k(0.4, { ...REST, hL: [0.05, 1.55, 0.26], eL: [1, -0.4, 0], wL: [0, 0.2, 1], hR: [-0.05, 1.5, 0.24], hdPitch: -0.2, spPitch: -0.12, rx: -0.1 }, "io"), k(12, { ...REST, hL: [0.05, 1.55, 0.26], eL: [1, -0.4, 0], wL: [0, 0.2, 1], hR: [-0.05, 1.5, 0.24], hdPitch: -0.25, spPitch: -0.15, rx: -0.1 })]); d.cut([-0.3, 1.2, 1.9], [-0.85, 1.4, 0], 38); d.glide([-0.2, 0.8, 2.8], [-0.7, 1.5, 0], 46, 0.6); for (let i = 0; i < 3; i++) c.S.later(0.35 + i * 0.25, () => c.fx.ring(c.A.rig.part("HEAD").add(d.v(0.35, 0, 0)), d.col, 1 + i * 0.4, 0.6, d.v(1, 0, 0.3))); }],
    // something on the peak was listening
    [1.2, (d) => { const c = d.c, X = d.d.x * d.sx; c.S.mood.dark = 1; c.S.mood.wind = 3.6; c.sfx("wind"); c.sfx("dragon", 0.6); d.boom(0.9, 1.2, "thunder"); d.cut([0.2, 0.35, 4.9], [0, 2.6, -2.5], 60); d.glide([0.1, 0.35, 5.1], [0.1, 2.8, -2.4], 62, 0.5);
      const Q = [[-5, 9, -18], [-3, 6.5, -11], [-0.5, 4.6, -6], [2.6, 3.8, -2.6], [3.6, 3.4, 0.2], [1.6, 3.2, 1.4], [-1.8, 3.3, 0.8], [-2.9, 2.9, -1.2], [-1.2, 2.2, -1.4], [X, 1.75, 0], [X + 1.6, 2.4, 0.8], [X + 2.2, 4.0, -1.2], [0.4, 5.4, -3.4], [-1.6, 6.4, -3], [0, 7, -2.4], [3, 9, -6], [8, 14, -14]].map((p) => d.v(p[0], p[1], p[2])), cv = new THREE.CatmullRomCurve3(Q, false, "centripetal"); cv.arcLengthDivisions = 600; const near = (p: THREE.Vector3, a: number) => { let b = 9, r = a; for (let i = Math.round(a * 600); i <= 600; i++) { const e = cv.getPointAt(i / 600).distanceTo(p); if (e < b) { b = e; r = i / 600; } } return r; }, hit = near(Q[9], 0.3), top = near(Q[14], hit); B = bird(c.fx, Q, (t) => (t < 2.7 ? hit * (0.12 + 0.88 * smooth(t / 2.7)) : t < 4.3 ? lerp(hit, top, smooth((t - 2.7) / 1.6)) : top + Math.pow(t - 4.3, 1.4) * 0.12), 6.6, { c: "#0f7a5a", c2: "#48c89a", size: 1.75, flap: (t) => Math.sin(t * 6) * 0.6 + 0.12 }); }],
    [2.9, (d) => { d.cut([1.8, 1.4, 1.7], [-1.0, 2.8, -0.6], 54); d.c.sfx("wind_short"); }],
    [3.55, (d) => { d.cut([0.0, 0.5, 4.6], [0.3, 1.7, 0], 52); d.c.slow(0.6, 0.4); }],
    [3.9, (d) => { const c = d.c, R = c.D.rig; grab = true; d.reel(3, "CHEST", "magic", 0.16); c.sfx("punch_heavy"); c.sfx("wind"); d.boom(1.5, 3.2); c.fx.tornado(() => d.d, d.col, 1.8, 3.8); c.act(c.D, [k(0.12, { ...S.launch, rx: 0, ry: 0, tumble: -0.2 }, "snap"), k(12, { ...S.launch, rx: 0, ry: 0, tumble: -0.35 })]); const x0 = d.d.x - R.offset.x; c.fx.add({ update: () => { if (!grab || !B || !d.on("yamabushi-tengu")) return false; R.offset.set(B.pos.x - x0, Math.max(0, B.pos.y - 1.9), B.pos.z); return true; } }); d.cut([-0.3, 0.35, 4.6], [0.6, 2.6, -0.8], 60); d.glide([-0.2, 0.35, 4.9], [0.0, 4.2, -2], 66, 1.1); }],
    // and lets go
    [5.55, (d) => { const c = d.c, R = c.D.rig, o = R.offset.clone(); grab = false; c.sfx("dragon", 0.5); d.raise(-0.1, -0.5, 0.35); let t = 0; c.fx.add({ update: (dt) => { t += dt; const u = clamp(t / 0.62); R.offset.set(o.x * (1 - u), o.y * (1 - u * u), o.z * (1 - u)); R.offsetSpin = u * 9; return u < 1 && d.on("yamabushi-tengu"); } }); d.cut([0.4, 0.4, 4.6], [0.35, 3.0, -0.4], 60); d.glide([0.3, 0.4, 4.6], [0.35, 1.4, 0], 54, 2.6); }],
    [6.18, (d) => { const c = d.c; c.D.rig.offsetSpin = 0; d.slam(); c.D.rig.offset.set(0, 0, 0); c.sfx("explosion"); c.sfx("rocks"); c.sfx("body_fall"); c.flash("#dfffee", 1); d.boom(2.2, 5); c.stop(0.22); d.crater(1.3, "#44524c"); c.fx.tornado(() => d.d, d.col, 1.6, 3.4); c.fx.motes([d.d.setY(2)], "#1fae84", "petals", 70, 3.4); d.cut([-0.5, 1.2, 4.7], [0.3, 1.1, 0], 46); c.slow(0.5, 0.7); }],
    [7.1, (d) => { d.mood(0.45, 1.2); d.prop("shakujo", null); d.c.end("dissolve", d.col); d.cut([-1.6, 0.95, 2.6], [-0.3, 1.25, -0.1], 42); d.out("no", -1.4, -0.15); d.c.title("TENGU GALE"); }],
  ], (d) => { grab = false; d.c.D.rig.offsetSpin = 0; d.c.D.rig.offset.set(0, 0, 0); }, E("yamabushi")));
}
