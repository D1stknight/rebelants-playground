// components/fight/mythicFinishers.ts — the third finisher of every faction, built round its second mythic power (powers.ts).
// All of them are told like a short film: the call, the power, the end, and a gesture to close. No gore. Fighters with
// recorded moves use those; the ones still waiting for their new model play keyed poses instead (`Dir` hides the difference).
import * as THREE from "three";
import type { Finisher } from "./finishers";
import type { FinCtx, Fighter } from "./stage";
import { heldBow, type HeldBow } from "./heldBow";
import { POSES, type Key, type WeaponId } from "./moves";
import type { Pose } from "./rig";
import { burnAway, crackFloor, heave, shockwave } from "./mythic";
import { crescent, pillar, plume, splash } from "./elements";
import { blackHole, blades, bird, ghostShip, giantHand, heavenBow, iceBurst, lightArrow, POWER2, roots, soulGate, souls, sunBall } from "./powers";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (x: number) => Math.max(0, Math.min(1, x)), smooth = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); }, lerp = (a: number, b: number, u: number) => a + (b - a) * u;
type PP = Partial<Pose>; const S = POSES;
const pose = (...p: PP[]): Pose => Object.assign({}, S.stance, ...p);
const k = (t: number, p: PP, e?: Key["e"]): Key => ({ t, p: pose(p), e });
const RAISE: PP = { hR: [-0.02, 1.95, 0.12], eR: [-0.8, 0.2, 0], hL: "GRIP", eL: [0.8, 0.2, 0], wR: [0, 0.6, -0.8], uR: [0, 0.8, 0.6], spPitch: -0.15, hdPitch: -0.1 }, CUT: PP = { hR: [0, 1.0, 0.62], hL: "GRIP", eR: [-0.6, -1, 0], eL: [0.6, -1, 0], wR: [0, -0.55, 0.85], uR: [0, -0.85, -0.55], spPitch: 0.35, hipPitch: 0.15 }, REST: PP = { hR: [-0.25, 1.05, 0.25], eR: [-0.6, -1, 0], hL: [0.25, 1.2, 0.1], wR: [-0.3, -0.75, 0.6], uR: [0, -1, 0.2] };
export { k, RAISE, CUT, REST };
export type Gesture = "bow" | "no" | "nod" | "look" | "cheer" | "sheathe" | "still";
const CLIP: Record<Gesture, { n: string; from: number; sp: number; sword?: boolean; loop?: boolean }> = { bow: { n: "do_bow", from: 0.1, sp: 1, sword: false }, no: { n: "shake_no", from: 0, sp: 0.85, sword: false }, nod: { n: "nod_yes", from: 0, sp: 0.9, sword: false }, look: { n: "look_around", from: 0.4, sp: 1, sword: false }, cheer: { n: "game_cheer", from: 0.1, sp: 0.9, sword: false }, sheathe: { n: "sword_sheathe", from: 0, sp: 0.85, sword: true }, still: { n: "sword_idle", from: 0.2, sp: 0.6, loop: true, sword: true } };

let held: HeldBow | null = null;
/** one shoot: camera, light, and what the two fighters do, the same for recorded and keyed fighters */
export class Dir {
  sx: number;
  constructor(public c: FinCtx, public col: string) { this.sx = c.sideX(c.A); }
  v(x: number, y: number, z: number) { return V(x * this.sx, y, z); }
  get d() { return this.c.D.rig.root.position.clone().setY(0.02); }
  get a() { return this.c.A.rig.root.position.clone().setY(0.02); }
  private fresh = false;   // a cut and the slow push that follows it belong together: the push waits until the cut is on screen
  cut(p: number[], l: number[], fov: number) { this.c.cam({ pos: this.v(p[0], p[1], p[2]), look: this.v(l[0], l[1], l[2]), fov }, 99); this.fresh = true; }
  glide(p: number[], l: number[], fov: number, ease = 0.9) { const c = this.c, sh = { pos: this.v(p[0], p[1], p[2]), look: this.v(l[0], l[1], l[2]), fov }; if (this.fresh) c.S.later(0.05, () => { if (c.S.fin) c.cam(sh, ease); }); else c.cam(sh, ease); }
  mood(dark: number, wind = 1) { const m = this.c.S.mood; m.dark = dark; m.wind = wind; m.color = this.col; }
  boom(flash: number, shake: number, sound?: string) { const m = this.c.S.mood; m.color = this.col; m.flash = Math.max(m.flash, flash); this.c.shake(shake); if (sound) this.c.sfx(sound); }
  /** the finisher is still this one (things that outlive a step must check) */
  on(id: string) { return this.c.S.fin?.def.id === id; }
  // the winner
  raise(rx = 0, spin = -0.8, t = 0.35) { const { c } = this, A = c.A; if (A.mo) { c.clip(A, { n: "sword_combo2", from: 1.42, sp: 0.39 / t, fade: 0.15 }, [k(t, { rx, spin }, "io")]); c.S.later(t, () => { if (c.S.fin) c.clip(A, { n: "sword_combo2", from: 1.81, sp: 0.04, fade: 0.02 }, [k(0, { rx, spin })]); }); } else c.act(A, [k(t, { ...RAISE, rx, spin: spin * 0.6 }, "io"), k(12, { ...RAISE, rx, spin: spin * 0.6 })]); }
  /** the blade is at the floor exactly `land` seconds from now: that is the frame the blow has to land on */
  slash(rx0 = 0, rx1 = 0.1, land = 0.4) {
    const { c } = this, id = c.S.fin?.def.id || ""; const LOW = 0.74, sp = 1.25, lead = Math.min(land, 0.52), wait = land - lead;   // second of the recorded cut where the tip is lowest
    const go = () => { if (!this.on(id)) return; if (c.A.mo) c.clip(c.A, { n: "sword_down_slash", from: LOW - lead * sp, sp, fade: 0.07 }, [k(0, { rx: rx0, spin: -0.3 }), k(lead * 0.8, { rx: rx1, spin: -0.1 }, "io")]); else c.act(c.A, [k(lead * 0.55, { ...RAISE, rx: rx0 }, "out"), k(lead, { ...CUT, rx: rx1 }, "snap"), k(12, { ...CUT, rx: rx1 })]); };
    if (wait > 0) c.S.later(wait, go); else go(); c.S.later(Math.max(0, land - 0.2), () => { if (this.on(id)) c.sfx("swing_heavy"); });
  }
  /** open hands forward */
  push(rx = 0) { const { c } = this; if (c.A.mo) c.clip(c.A, { n: "game_push", from: 0.1, sp: 0.8, sword: false, fade: 0.12 }, [k(0, { rx, spin: -0.2 }), k(0.4, { rx: rx + 0.06, spin: -0.2 }, "io")]); else c.act(c.A, [k(0.2, { ...S.charge, rx }, "io"), k(0.42, { ...S.push, rx: rx + 0.1 }, "snap"), k(12, { ...S.push, rx: rx + 0.1 })]); }
  /** a kick that lands about 0.34 s later */
  kick(rx0 = 0.35, rx1 = 0.5, clip = "side_kick", from = 0.24) { const { c } = this; c.sfx("swing_kick"); if (c.A.mo) c.clip(c.A, { n: clip, from, sp: 1.2, fade: 0.05, sword: false }, [k(0, { rx: rx0 }), k(0.3, { rx: rx1 }, "io"), k(1.4, { rx: rx1 - 0.25 }, "io")]); else c.act(c.A, [k(0.16, { ...S.chamber, rx: rx0 }, "out"), k(0.34, { ...S.kickMid, rx: rx1 }, "snap"), k(0.6, { ...S.kickBack, rx: rx1 - 0.1 }, "io"), k(1, { ...REST, rx: rx1 - 0.25 }, "io"), k(12, { ...REST, rx: rx1 - 0.25 })]); }
  punches(rx = 0.5) { const { c } = this; if (c.A.mo) c.clip(c.A, { n: "punch_combo", from: 0.32, sp: 1.3, sword: false, fade: 0.05 }, [k(0, { rx }), k(0.28, { rx }), k(0.42, { rx: rx + 0.09 }, "io"), k(0.6, { rx: rx + 0.09 }), k(0.78, { rx: rx + 0.24 }, "io"), k(1.2, { rx: rx + 0.2 }, "io")]); else c.act(c.A, [k(0.24, { ...S.jab, rx }, "snap"), k(0.42, { ...S.cross, rx: rx + 0.04 }, "snap"), k(0.62, { ...S.jab, rx: rx + 0.05 }, "snap"), k(0.80, { ...S.cross, rx: rx + 0.08 }, "snap"), k(1.2, { ...REST, rx }, "io"), k(12, { ...REST, rx })]); }
  /** he turns to us and closes with a gesture */
  out(g: Gesture, spin = -1.45, rx = -0.05) { const { c } = this, A = c.A; if (A.mo) { const q = CLIP[g]; c.clip(A, { ...q, fade: 0.3 }, [k(0.45, { rx, spin }, "io"), k(9, { rx, spin })]); } else { const b: PP = g === "bow" ? S.bow : g === "cheer" ? S.winFist : { ...REST }; c.act(A, [k(0.45, { ...REST, rx, spin }, "io"), k(1.0, { ...b, rx, spin }, "io"), k(2.2, { ...b, rx, spin }), k(2.8, { ...REST, rx, spin }, "io"), k(12, { ...REST, rx, spin })]); } }
  /** the archers with recorded moves: bow in hand, drawn within `t` seconds (`lean` < 0 = he aims at the sky); then shoot() */
  aim(rx = 0, t = 0.8, lean = 0) { const { c } = this, A = c.A, id = c.S.fin?.def.id || ""; held?.drop(); held = heldBow(c.fx, A, 14, () => this.on(id), this.col); c.clip(A, { n: "bow_aim", from: 0.55, sp: 0.62 / t, sword: false, fade: 0.18 }, [k(t, { rx, tumble: lean, spin: 0 }, "io")]); c.S.later(t, () => { if (this.on(id)) c.clip(A, { n: "bow_aim", from: 1.17, sp: 0.05, sword: false, fade: 0.05 }, [k(0, { rx, tumble: lean, spin: 0 })]); }); }
  shoot(rx = 0, lean = 0) { held?.loose(); this.c.clip(this.c.A, { n: "bow_shoot", from: 0.02, sp: 0.9, sword: false, fade: 0.04 }, [k(0, { rx, tumble: lean, spin: 0 })]); }
  away() { held?.drop(); held = null; }
  prop(R?: WeaponId | null, L?: WeaponId | null) { if (!this.c.A.mo) this.c.weapon(this.c.A, R, L); }
  // the loser
  daze() { const { c } = this; c.act(c.D, [k(0, S.dizzyA), k(0.8, S.dizzyB, "io"), k(1.6, S.dizzyA, "io")], undefined, true); }
  reel(power: 1 | 2 | 3, part: "HEAD" | "CHEST" | "BELLY" = "CHEST", kind: "blade" | "magic" | "foot" | "fist" = "blade", stop = 0.07) { const { c } = this; c.hit(power, undefined, part, this.col, kind); c.stop(stop); if (c.D.mo) c.clip(c.D, { n: "sword_hit", from: 0.12, sp: 1.6, fade: 0.03, sword: false }, [k(0, { rx: -0.04 * power }), k(0.28, { rx: -0.09 * power }, "out")]); else c.act(c.D, [k(0.07, { ...(part === "HEAD" ? S.hitHeavy : S.hitBody), rx: -0.05 * power }, "snap"), k(0.5, { ...S.dizzyA, rx: -0.09 * power }, "io"), k(12, S.dizzyB)]); }
  freeze() { const { c } = this; if (c.D.mo) c.clip(c.D, { n: "sword_hit", from: 0.22, sp: 0.02, fade: 0.03, sword: false }, [k(0, {})]); else c.act(c.D, [k(0.05, S.hitBody), k(12, S.hitBody)]); }
  /** he hangs in the air until the returned function lets him go */
  hang(id: string, h: () => number, tumble = -0.5) { const { c } = this, R = c.D.rig; let off = false; c.act(c.D, [k(0.12, { ...S.launch, rx: 0, ry: 0, tumble: tumble * 0.6 }, "snap"), k(2.6, { ...S.launch, rx: 0, ry: 0, tumble }, "io"), k(12, { ...S.launch, rx: 0, ry: 0, tumble })]); let y = R.offset.y; c.fx.add({ update: (dt) => { if (off || c.S.fin?.def.id !== id) return false; y += (h() - y) * Math.min(1, dt * 5); R.offset.y = y; return true; } }); return () => { off = true; }; }
  /** and is on the floor again at once */
  slam() { const { c } = this, R = c.D.rig; c.look(c.D, "none", 0); R.tint("none"); let t = 0; c.fx.add({ update: (dt) => { t += dt; R.offset.y = Math.max(0, R.offset.y * (1 - Math.min(1, t / 0.05))); return t < 0.4; } }); if (c.D.mo) c.clip(c.D, { n: "knockdown", from: 1.3, sp: 0.9, sword: false, fade: 0.02 }, [k(0, {})]); else c.act(c.D, [k(0.04, { ...S.down }, "snap"), k(12, S.down)]); }
  burn(color: string, sec: number, spark = color): { set: (v: number) => void } { const { c } = this, b = burnAway(c.D, color, c.fx.hdr), pts = c.D.bodyPoints(); c.fx.animate(new THREE.Object3D(), sec, (_o, _t, u) => { b.set(u); if (Math.random() < 0.7) { const q = pts[Math.floor(Math.random() * pts.length)].clone().setY(rnd(0.1, 1.6)); c.fx.sprite(q.add(V(rnd(-0.12, 0.12), 0, rnd(-0.1, 0.1))), Math.random() < 0.5 ? spark : color, rnd(0.03, 0.08), rnd(0.7, 1.4), { vel: V(rnd(-0.3, 0.3), rnd(0.8, 2), rnd(-0.3, 0.3)), grow: -0.5 }); } }); return b; }
  crater(r: number, rock = "#3b4048") { const { c } = this, p = this.d; crackFloor(c.fx, p, 2.2 * r, 5, this.col); heave(c.fx, p, 1.05 * r, 4.4, rock); shockwave(c.fx, p, 4.6 * r, 1.1, this.col); c.fx.sparks(p, "#ffffff", 44, 8, 0.7); }
}
export type Step = [number, (d: Dir) => void];
export const low = (d: Dir) => d.c.fx.hdr <= 1.2;
/** `end` = when the picture is over; the last steps clean up whatever a finisher left on the bodies */
export function film(id: string, name: string, faction: string, dur: number, steps: Step[], clean?: (d: Dir) => void, col = POWER2[faction].c): Finisher {
  const all: Step[] = [...steps, [dur - 0.5, (d) => { d.mood(0); d.c.cam("wide", 2); clean?.(d); }]];
  return { id, name, faction, dur, steps: all.map(([t, fn]) => [t, (c: FinCtx) => fn(new Dir(c, col))]) };
}
export const MYTHIC: Finisher[] = [];

// ── RONIN: every sword that ever fell here answers him ───────────────────────
{ let burn: { set: (v: number) => void } | null = null, drop: () => void = () => {};
  MYTHIC.push(film("ronin-swords", "Thousand Fallen Swords", "ronin", 10.4, [
    [0, (d) => { d.mood(0.9, 2); d.c.sfx("wind"); d.daze(); d.cut([-0.45, 0.4, 2.0], [-0.78, 1.15, 0], 40); d.glide([-0.2, 0.55, 2.7], [-0.75, 1.35, 0], 44); d.raise(0, -0.9, 0.5); }],
    [0.85, (d) => { d.slash(0, 0, 0.35); d.cut([-1.7, 0.35, 2.0], [-0.4, 0.8, -0.4], 46); }],
    // he strikes the ground; they stand up out of it
    [1.2, (d) => { const c = d.c; d.boom(1.2, 2.4, "thunder"); c.sfx("rocks"); c.stop(0.1); shockwave(c.fx, c.at(c.A, 0.5, 0), 5, 1.2, d.col); const n = low(d) ? 40 : 84, sx = d.sx; const P = Array.from({ length: n }, (_, i) => { const a = i * 2.39996, r = 1.0 + Math.sqrt(i / n) * 3.6; const p = V(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8 - 0.5); return { p, tilt: V(rnd(-0.22, 0.22), -1, rnd(-0.22, 0.22)).normalize(), g: 0.05 * r + rnd(0, 0.25) }; });
      const hub = V(-0.95 * sx, 1.75, -1.7), dead = () => c.D.rig.part("CHEST"); let hit = 0;
      blades(c.fx, n, d.col, 5.6, (i, t) => { const q = P[i], up = smooth((t - q.g) / 0.35); if (t < q.g) return null; const g = V(q.p.x, -0.9 + 1.75 * up, q.p.z);
        const ring = i % 3, m = Math.ceil(n / 3), a = (Math.floor(i / 3) / m) * 6.283 + t * (ring === 1 ? -0.5 : 0.6), R = 0.95 + ring * 0.62, w = hub.clone().add(V(Math.cos(a) * R * 0.35 * sx, Math.sin(a) * R, Math.cos(a) * R)); const l = smooth((t - 1.05 - (i % 11) * 0.03) / 0.6);
        const go = 2.55 + (i / n) * 1.75; if (t < go) { const p = g.lerp(w, l); const out = w.clone().sub(hub).normalize(), aim = dead().sub(p).normalize(), k1 = smooth((t - 2.0) / 0.4); return { p, dir: q.tilt.clone().lerp(out, l).lerp(aim, k1), s: 0.9 }; }
        const u = (t - go) / 0.17, to = dead().add(V(rnd(-0.02, 0.02), ((i * 7) % 9 - 4) * 0.09, ((i * 5) % 7 - 3) * 0.05)); if (u > 1.25) return null; if (u > 1 && i > hit) hit = i; return { p: w.clone().lerp(to, Math.min(1, u) * 0.92), dir: to.clone().sub(w), s: 0.9 }; }); }],
    [1.45, (d) => { d.cut([0.5, 0.35, 4.1], [-0.4, 0.75, -0.6], 50); d.glide([0.9, 1.5, 4.5], [-0.5, 1.35, -0.9], 52, 1); }],
    [1.8, (d) => d.c.sfx("draw")], [2.0, (d) => d.c.sfx("draw", 0.7)],
    [2.35, (d) => { d.raise(0, -0.2, 0.4); }],
    // seen from behind the one who is about to pay for it
    [2.85, (d) => { d.cut([1.95, 1.75, 1.25], [-1.1, 1.55, -1.1], 46); d.glide([1.65, 1.6, 1.0], [-1.1, 1.6, -1.1], 42, 0.8); d.c.sfx("magic_charge"); d.c.S.mood.dark = 1; }],
    [3.6, (d) => { d.slash(0, 0.05, 0.32); }],
    [3.75, (d) => { d.cut([-0.35, 1.0, 3.0], [0.2, 1.2, 0], 42); d.glide([0.55, 0.9, 2.7], [0.45, 1.2, 0], 38, 0.7); }],
    ...[3.92, 4.18, 4.44, 4.7, 4.96, 5.22].map((t, i): Step => [t, (d) => { d.c.sfx("star_throw"); d.reel(i === 5 ? 3 : 1, (["CHEST", "HEAD", "BELLY"] as const)[i % 3], "blade", 0.03); d.boom(0.4, 0.9); d.c.fx.sparks(d.c.D.rig.part("CHEST"), "#dfe6ff", 16, 5, 0.35); }]),
    [5.35, (d) => { const c = d.c; d.boom(1, 2); shockwave(c.fx, d.d, 2.4, 0.6, d.col); c.sfx("wind_short"); drop = d.hang("ronin-swords", () => 1.35); d.raise(0.02, -0.4, 0.4); d.cut([0.35, 0.3, 3.4], [0.35, 1.8, 0], 46); d.glide([0.3, 0.25, 3.9], [0.4, 3.0, -0.4], 56, 1.2); c.slow(0.6, 0.6); }],
    // the last one: as tall as the gate
    [5.6, (d) => { const c = d.c, x = d.d.x; c.sfx("dragon", 0.6); c.sfx("rocks", 0.6); blades(c.fx, 1, d.col, 4.2, (_i, t) => { const y = t < 0.95 ? 9.5 - 3.1 * smooth(t / 0.9) : Math.max(4.35, 6.4 - Math.pow((t - 0.95) / 0.16, 2) * 2.05); const s = 4.2 * smooth(t / 0.4) * clamp((4.2 - t) * 2); return { p: V(x, y, -0.05), dir: V(0.03, -1, 0), s }; }, 0.6); }],
    [6.35, (d) => d.slash(0, 0.05, 0.27)],
    [6.62, (d) => { const c = d.c; drop(); d.slam(); c.sfx("explosion"); c.sfx("bell"); c.flash("#e8ecff", 1); d.boom(2.2, 4.8, "thunder"); c.stop(0.2); d.crater(1.2); pillar(c.fx, d.d, d.col, 0.5, 0.9, 12); d.cut([-0.4, 1.25, 4.9], [0.35, 1.6, 0], 48); c.slow(0.45, 0.8); }],
    [7.7, (d) => { d.c.S.mood.wind = 1.2; d.cut([-1.6, 0.9, 2.6], [-0.1, 1.15, -0.1], 42); d.out("sheathe"); burn = d.burn(d.col, 1.5, "#ffffff"); d.c.sfx("ash"); }],
    [8.7, (d) => { d.c.title("THOUSAND FALLEN SWORDS"); d.c.sfx("draw"); d.boom(0.8, 0.8); }],
    [9.6, (d) => { d.c.end("vanish"); burn?.set(0); }],
  ], () => { burn?.set(0); drop(); }));
}

// ── SHOGUN: he pulls the sun out of the sky ──────────────────────────────────
{ let drop: () => void = () => {}, sunk = 0;
  MYTHIC.push(film("shogun-sun", "Wrath of the Sun", "shogun", 10.2, [
    [0, (d) => { sunk = 0; d.mood(1, 1.4); d.c.sfx("conch"); d.daze(); d.cut([-1.6, 1.5, 1.7], [-0.75, 1.35, 0], 38); d.glide([-1.15, 1.25, 2.1], [-0.78, 1.5, 0], 42); d.raise(0, -1.0, 0.6); }],
    [0.8, (d) => { const c = d.c, sx = d.sx, tip = c.A.blade()?.[1] ?? c.A.rig.hand("R"); c.sfx("magic_charge"); c.sfx("fire", 0.7);
      sunBall(c.fx, 5.36, (t) => { const u = smooth(t / 1.5), top = V(0.1 * sx, 4.7, -2.5), a = tip.clone().add(V(0, 0.2, 0)).lerp(top, u); const f = smooth((t - 4.35) / 0.55); const p = a.lerp(V(d.d.x, 1.1, 0), f * f); sunk = f; return { p, r: (0.05 + 1.35 * smooth(t / 2.1) + 0.05 * Math.sin(t * 5)) * (1 - 0.35 * f) * (t > 4.95 ? 1 + (t - 4.95) * 5 : 1), k: t > 4.95 ? clamp(1 - (t - 4.95) * 2.4) : 0.55 + 0.45 * smooth(t / 1.2) }; }, d.col); }],
    [1.5, (d) => { d.cut([0.4, 0.3, 4.7], [0.05, 2.2, -1.6], 58); d.glide([0.1, 0.35, 5.0], [0.05, 2.9, -2.2], 62, 0.7); d.boom(0.8, 1.2, "bell"); d.c.S.mood.dark = 0.55; }],
    // the ground starts to burn where its light falls
    ...[2.4, 2.75, 3.05, 3.3].map((t, i): Step => [t, (d) => { const c = d.c, p = d.v([-2.2, 2.5, 1.5, 0.45][i], 0, [-1.3, -1.5, 0.9, 0][i]); pillar(c.fx, p, d.col, i === 3 ? 0.42 : 0.25, 0.7, 10); plume(c.fx, () => p, { color: "#ff6a1a", core: "#ffe0a0", w: 0.9, h: 1.7, life: 0.7 }); crackFloor(c.fx, p, 0.8, 4, "#ff7a1a"); c.sfx("fire"); d.boom(0.6, 1.2); if (i === 3) d.reel(2, "CHEST", "magic"); }]),
    [3.15, (d) => { d.cut([1.8, 1.3, 2.0], [0.5, 1.15, 0], 42); }],
    [3.75, (d) => { const c = d.c; c.sfx("wind"); c.look(c.D, "glow", 0.25, "#ff7a1a"); drop = d.hang("shogun-sun", () => 0.85 * (1 - sunk), -0.35); d.cut([-1.75, 0.55, 2.6], [0.2, 1.75, -0.5], 48); d.glide([-1.35, 0.45, 3.2], [0.25, 2.5, -1.0], 54, 0.8); }],
    [4.75, (d) => { d.slash(0, 0.05, 0.97); d.c.S.mood.dark = 1; }],
    [5.05, (d) => { d.c.sfx("dragon"); d.c.shake(1.5); d.cut([0.2, 0.55, 4.3], [0.35, 1.9, 0], 50); d.c.slow(0.55, 0.6); }],
    [5.72, (d) => { const c = d.c; drop(); d.slam(); c.sfx("explosion"); c.sfx("rocks"); c.flash("#fff2cc", 1.4); d.boom(2.6, 5, "bell"); c.stop(0.22); d.crater(1.35, "#4a3020"); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, p = d.d.add(V(Math.cos(a) * 1.3, 0, Math.sin(a) * 1.1)); plume(c.fx, () => p, { color: "#ff6a1a", core: "#ffe0a0", w: 0.9, h: rnd(1.6, 2.8), life: rnd(0.7, 1.2) }); } c.fx.motes([d.d.setY(0.8)], d.col, "embers", 70, 2.4); d.cut([-0.5, 1.4, 5.0], [0.3, 1.0, 0], 46); }],
    [5.95, (d) => { d.c.slow(0.5, 0.9); d.freeze(); d.c.look(d.c.D, "char", 1); }],
    [7.0, (d) => { d.mood(0.55, 1.6); d.cut([-1.5, 0.95, 2.7], [-0.05, 1.15, -0.1], 42); d.out("nod"); }],
    [8.0, (d) => { const c = d.c; c.end("ash"); c.title("WRATH OF THE SUN"); d.boom(0.9, 1); c.fx.motes([d.d.setY(1)], d.col, "embers", 60, 2.6); }],
  ], () => { drop(); }));
}

// ── SAMURAI: the phoenix ─────────────────────────────────────────────────────
{ let burn: { set: (v: number) => void } | null = null, drop: () => void = () => {};
  MYTHIC.push(film("samurai-phoenix", "Phoenix Rising", "samurai", 10.2, [
    [0, (d) => { d.mood(0.85, 1.8); d.c.sfx("draw"); d.cut([0.0, 1.35, 2.4], [0.1, 1.2, 0], 38); d.daze(); d.punches(0.52); }],
    ...([[0.24, 1, "HEAD"], [0.42, 2, "HEAD"], [0.61, 1, "HEAD"], [0.79, 2, "CHEST"]] as const).map(([t, p, w]): Step => [t, (d) => { d.reel(p, w, "fist", 0.05); plume(d.c.fx, () => d.c.D.rig.part(w).add(V(0, -0.3, 0)), { color: d.col, core: "#ffd27a", w: 0.5, h: 0.8, life: 0.35 }); d.c.sfx("fire", 0.4); }]),
    [1.1, (d) => { d.cut([-0.5, 0.45, 2.7], [0.1, 1.2, 0], 44); d.kick(0.38, 0.5, "roundhouse_kick", 0.42); }],
    [1.4, (d) => { const c = d.c; d.reel(3, "CHEST", "foot", 0.14); c.sfx("punch_heavy"); c.sfx("fire"); d.boom(0.8, 2.2); plume(c.fx, () => d.d, { color: d.col, core: "#ffd27a", w: 1.3, h: 2.1, life: 0.7 }); }],
    // he calls it
    [2.0, (d) => { d.raise(-0.2, -1.0, 0.5); d.cut([-1.3, 0.4, 2.2], [-0.95, 1.3, 0], 42); d.glide([-0.9, 0.5, 3.0], [-0.95, 1.6, -0.3], 48, 0.8); d.c.S.mood.dark = 1; d.c.sfx("wind"); }],
    [2.6, (d) => { const c = d.c; c.sfx("fire"); for (let i = 0; i < 14; i++) c.S.later(i * 0.045, () => { const a = (i / 14) * 6.283, p = c.at(c.A, Math.cos(a) * 1.15, 0, Math.sin(a) * 1.15); plume(c.fx, () => p, { color: d.col, core: "#ffd27a", w: 0.6, h: rnd(1.1, 1.9), life: 1.3 }); }); d.boom(0.6, 0.8); }],
    [3.3, (d) => { const c = d.c, D = d.d.x * d.sx; c.sfx("explosion"); c.sfx("dragon", 1); d.boom(1.6, 3); const b = d.v(-1.5, 0, -2.6); crackFloor(c.fx, b.clone().setY(0.02), 1.8, 5, d.col); shockwave(c.fx, b, 4, 1, d.col); for (let i = 0; i < 8; i++) plume(c.fx, () => b.clone().add(V(rnd(-0.8, 0.8), 0, rnd(-0.4, 0.4))), { color: d.col, core: "#ffd27a", w: 1.1, h: rnd(2, 3.4), life: rnd(0.6, 1) });
      d.cut([0.2, 0.35, 4.9], [-0.35, 2.3, -2.2], 58); d.glide([0.0, 0.4, 5.1], [0.0, 3.0, -2.4], 62, 0.8);
      const path = [[-1.5, -1.6, -2.6], [-1.5, 1.2, -2.7], [-1.35, 3.2, -2.9], [0.4, 4.4, -4.0], [3.4, 4.4, -4.6], [4.6, 3.7, -2.6], [3.2, 3.5, -0.4], [0.2, 4.1, -0.1], [-2.6, 4.3, -1.2], [-3.3, 3.6, -1.7], [-2.1, 2.3, -0.9], [D, 1.15, 0], [D + 1.6, 1.0, 0.9], [D + 3.4, 2.8, 1.9], [D + 5, 6, 1]].map((p) => d.v(p[0], p[1], p[2]));
      const cv = new THREE.CatmullRomCurve3(path, false, "centripetal"); let hit = 0, bd = 9; for (let i = 0; i <= 400; i++) { const u = i / 400, q = cv.getPointAt(u).distanceTo(V(d.d.x, 1.15, 0)); if (u > 0.5 && q < bd) { bd = q; hit = u; } }
      bird(c.fx, path, (t) => (t < 0.9 ? 0.17 * (1 - Math.pow(1 - t / 0.9, 2)) : t < 2.9 ? 0.17 + (hit - 0.32) * smooth((t - 0.9) / 2.0) * 0.98 : t < 3.35 ? lerp(0.17 + (hit - 0.32) * 0.98, hit, Math.pow((t - 2.9) / 0.45, 1.7)) : hit + (t - 3.35) * 0.55), 4.4, { c: d.col, c2: "#ffd27a", size: 1.55, flap: (t) => (t < 0.9 ? 0.9 - 0.5 * t : t > 2.85 ? 0.55 : Math.sin(t * 6.5) * 0.6 + 0.12) }); }],
    [4.45, (d) => { d.cut([-0.4, 0.4, 3.9], [0.6, 2.8, -1.8], 60); d.glide([0.3, 0.4, 4.2], [0.6, 3.1, -1.2], 60, 1.1); }],
    [5.35, (d) => { d.c.sfx("dragon", 0.8); d.cut([1.9, 1.35, 1.7], [-0.9, 2.1, -0.6], 50); d.slash(-0.2, 0); }],
    [6.12, (d) => { d.c.sfx("wind_short"); d.cut([0.1, 0.9, 4.0], [0.2, 1.3, 0], 46); d.c.slow(0.6, 0.35); }],
    [6.62, (d) => { const c = d.c; d.reel(3, "CHEST", "magic", 0.2); c.sfx("explosion"); c.sfx("fire"); c.flash("#ffd9a0", 1.2); d.boom(2.2, 4.4); drop = d.hang("samurai-phoenix", () => 0.55, -0.25); for (let i = 0; i < 9; i++) c.S.later(i * 0.05, () => plume(c.fx, () => d.d.add(V(rnd(-0.35, 0.35), 0, rnd(-0.25, 0.25))), { color: d.col, core: "#ffd27a", w: 0.9, h: rnd(2, 3.3), life: 0.9 })); shockwave(c.fx, d.d, 4.6, 1, d.col); crackFloor(c.fx, d.d, 1.9, 4, d.col); c.slow(0.45, 0.8); }],
    [7.0, (d) => { burn = d.burn(d.col, 1.6, "#ffd27a"); d.c.sfx("ash"); }],
    [7.7, (d) => { d.mood(0.6, 1.4); d.cut([-1.5, 0.95, 2.7], [-0.05, 1.15, -0.1], 42); d.out("bow"); }],
    [8.5, (d) => { d.c.title("PHOENIX RISING"); d.boom(0.7, 0.6); d.c.fx.motes([d.d.setY(1.2)], "#ffb070", "petals", 40, 3); }],
    [9.4, (d) => { d.c.end("vanish"); burn?.set(0); }],
  ], () => { burn?.set(0); drop(); }));
}

// ── KENSHI: a black moon that eats everything ────────────────────────────────
{ let burn: { set: (v: number) => void } | null = null, pull = false;
  MYTHIC.push(film("kenshi-moon", "Black Moon", "kenshi", 9.8, [
    [0, (d) => { pull = false; d.mood(0.9, 1.2); d.daze(); d.c.sfx("wind_short"); d.cut([-0.3, 1.1, 2.9], [0, 1.15, 0], 40); d.raise(0, -0.4, 0.4); }],
    [0.55, (d) => { const c = d.c; c.sfx("vanish"); c.fx.smoke(c.A.center(), "#0b1a1c", 16, 0.6, true); c.A.rig.visible = false; c.A.rig.model.visible = false; d.cut([0.6, 1.25, 1.7], [0.45, 1.2, 0], 40); }],
    // three cuts from nowhere
    ...[0.95, 1.25, 1.55].map((t, i): Step => [t, (d) => { const c = d.c, p = c.D.rig.part((["CHEST", "HEAD", "BELLY"] as const)[i]); c.sfx("swing_blade"); d.reel(i === 2 ? 2 : 1, (["CHEST", "HEAD", "BELLY"] as const)[i], "blade", 0.06); const a = [0.5, -0.6, 2.9][i]; c.fx.beam(p.clone().add(V(Math.cos(a) * -1.3, Math.sin(a) * -1.3, 0.2)), p.clone().add(V(Math.cos(a) * 1.3, Math.sin(a) * 1.3, 0.2)), d.col, 0.022, 0.3); c.fx.smoke(p.clone().add(V((i - 1) * 0.7, 0, -0.3)), "#0b1a1c", 7, 0.45, true); d.boom(0.4, 0.8); }]),
    [2.0, (d) => { const c = d.c; c.A.rig.visible = true; c.A.rig.model.visible = true; c.sfx("vanish"); c.fx.smoke(c.A.center(), "#0b1a1c", 14, 0.6, true); d.push(-0.35); d.cut([-1.9, 1.0, 1.9], [-0.6, 1.3, 0], 42); d.glide([-1.6, 0.8, 2.6], [-0.3, 1.6, -0.5], 48, 0.9); c.S.mood.dark = 1; c.sfx("magic_charge"); }],
    [2.45, (d) => { const c = d.c, from = c.A.gripAt("R").lerp(c.A.gripAt("L"), 0.5), to = V(d.d.x + 0.15 * d.sx, 2.55, -1.5); c.sfx("magic_launch"); blackHole(c.fx, 5.2, (t) => { const u = smooth(t / 0.75); const r = t < 3.55 ? 0.08 + 0.62 * smooth((t - 0.45) / 1.1) + 0.025 * Math.sin(t * 9) : t < 3.9 ? lerp(0.70, 0.95, smooth((t - 3.55) / 0.3)) : lerp(0.95, 0.0, smooth((t - 3.9) / 0.22)); return { p: from.clone().lerp(to, u), r }; }); }],
    [3.2, (d) => { const c = d.c; c.sfx("wind"); c.S.mood.wind = 3.4; d.boom(0.5, 1.4); d.cut([-0.2, 0.35, 4.5], [0.25, 1.9, -0.8], 56); d.glide([0.1, 0.4, 4.9], [0.3, 2.1, -1.0], 58, 0.6); for (let i = 0; i < 5; i++) c.S.later(i * 0.28, () => { c.shake(0.7); c.fx.rocks(d.d.add(V(rnd(-1, 1), 0, rnd(-0.8, 0.4))), 5, 0.6, 2.4, "#26343a"); }); }],
    // it takes him
    [3.75, (d) => { const c = d.c, R = c.D.rig; pull = true; c.act(c.D, [k(0.2, { ...S.launch, rx: 0, ry: 0, tumble: -0.3 }, "out"), k(3, { ...S.launch, rx: 0, ry: 0, tumble: -0.9 }, "io"), k(12, { ...S.launch, rx: 0, ry: 0, tumble: -0.9 })]); let t = 0; const h = V(0.15 * d.sx, 1.5, -1.5); c.fx.add({ update: (dt) => { if (!pull || !d.on("kenshi-moon")) return false; t += dt; const u = clamp(t / 2.15), e = Math.pow(u, 2.2), a = u * u * 9; const r = (1 - e) * (u > 0.15 ? 0.75 * smooth((u - 0.15) / 0.3) : 0); R.offset.set(h.x * e + Math.sin(a) * r * 1.2, h.y * e + 0.6 * smooth(u * 3) * (1 - e) + Math.cos(a) * r * 0.35, h.z * e + Math.cos(a) * r * 0.8 - r * 0.8); R.offsetSpin = u * u * 10; return true; } }); }],
    [4.7, (d) => { d.c.sfx("dragon", 0.5); d.cut([1.7, 0.9, 1.9], [0.45, 2.1, -1.0], 48); d.glide([1.3, 1.1, 1.6], [0.5, 2.4, -1.4], 44, 0.8); burn = d.burn(d.col, 1.25, "#ffffff"); }],
    [5.7, (d) => { d.raise(-0.35, -0.6, 0.35); d.cut([0.0, 0.5, 5.1], [0.1, 2.0, -1.2], 54); }],
    [6.02, (d) => { d.c.end("vanish"); pull = false; d.c.D.rig.offset.set(0, 0, 0); d.c.D.rig.offsetSpin = 0; burn?.set(0); }],
    // silence, then the light comes back all at once
    [6.55, (d) => { const c = d.c, p = V(d.d.x + 0.15 * d.sx, 2.55, -1.5); c.sfx("explosion"); c.sfx("thunder"); c.flash("#dffff8", 1.3); d.boom(2.6, 4.6); c.stop(0.12); shockwave(c.fx, p.clone().setY(0.02), 6, 1.4, d.col); c.fx.ring(p, d.col, 3.2, 0.6); c.fx.shards([p], "#9ffff0", { n: 90, speed: 6, emissive: 0.8, size: 0.03, life: 1.6, from: p }); c.fx.sparks(p, "#ffffff", 50, 9, 0.8); }],
    [7.15, (d) => { d.mood(0.6, 1); d.cut([-1.55, 0.95, 2.4], [-0.75, 1.3, -0.1], 38); d.glide([-1.3, 1.05, 2.0], [-0.95, 1.4, -0.1], 34, 0.6); d.out("no", -1.3, -0.35); }],
    [8.0, (d) => { d.c.title("BLACK MOON"); }],
  ], (d) => { pull = false; burn?.set(0); d.c.D.rig.offset.set(0, 0, 0); d.c.A.rig.visible = true; d.c.A.rig.model.visible = true; }));
}

// ── BUSHI: absolute zero. The quiet one ──────────────────────────────────────
MYTHIC.push(film("bushi-zero", "Absolute Zero", "bushi", 10, [
  [0, (d) => { d.mood(0.9, 2.2); d.c.sfx("wind"); d.daze(); d.raise(0, -0.8, 0.5); d.cut([-0.4, 0.45, 2.1], [-0.78, 1.2, 0], 40); d.glide([-0.55, 0.6, 2.6], [-0.75, 1.35, 0], 42); }],
  [0.85, (d) => { d.slash(0, 0.05, 0.35); }],
  [1.2, (d) => { const c = d.c; d.boom(0.9, 1.8, "shatter"); c.stop(0.08); c.sfx("wind_short"); d.cut([-1.75, 0.3, 1.5], [0.35, 0.65, -0.1], 48); shockwave(c.fx, c.at(c.A, 0.5, 0), 4.6, 1.3, d.col);
    for (let i = 0; i < 9; i++) c.S.later(0.08 + i * 0.075, () => { const u = i / 8, p = c.at(c.A, 0.55, 0).lerp(d.d, u); for (const z of [-1, 1]) iceBurst(c.fx, p.clone().add(V(rnd(-0.1, 0.1), 0, z * (0.28 + u * 0.22 + rnd(0, 0.15)))), { r: 0.2, h: 0.35 + u * 0.4, n: 5, life: 7.4 - i * 0.07, lean: 0.6 }); c.shake(0.25); }); }],
  [1.95, (d) => { const c = d.c; d.cut([0.95, 0.5, 2.2], [0.5, 0.7, 0], 40); d.glide([0.75, 1.3, 1.6], [0.45, 1.35, 0], 34, 0.7); c.sfx("magic_charge"); c.D.act && (c.D.act.def.loop = false); d.freeze(); let t = 0; c.fx.add({ update: (dt) => { t += dt; if (!d.on("bushi-zero")) return false; c.look(c.D, "ice", clamp(t / 1.1)); return t < 1.2; } }); for (let i = 0; i < 3; i++) c.S.later(i * 0.3, () => { iceBurst(c.fx, d.d.add(V([-0.28, 0.3, 0][i], 0, [0.12, 0, -0.35][i])), { r: 0.3, h: [0.55, 0.8, 1.5][i], n: 7, life: 5.05 - i * 0.3, lean: 0.35, grow: 0.3 }); c.sfx("shatter", 0.3); }); }],
  // nobody breathes
  [3.25, (d) => { d.c.S.mood.wind = 0.4; d.mood(1, 0.4); d.cut([0.45, 1.2, 1.95], [0.42, 1.02, 0], 36); d.glide([0.38, 1.12, 1.65], [0.40, 1.05, 0], 33, 0.5); }],
  [4.05, (d) => { const c = d.c; if (c.A.mo) c.clip(c.A, { n: "sword_walk", from: 0, sp: 0.8, loop: true, fade: 0.2 }, [k(0, { rx: -0.35 }), k(1.05, { rx: 0.22 }, "lin")]); else c.act(c.A, [k(0, { ...REST, rx: -0.2 }), k(1.05, { ...REST, rx: 0.22 }, "io"), k(12, { ...REST, rx: 0.22 })]); d.cut([-0.3, 0.32, 3.2], [0.1, 1.0, 0], 42); d.glide([0.1, 0.35, 2.9], [0.2, 1.1, 0], 40, 0.5); c.sfx("ash", 0.4); }],
  [5.15, (d) => { d.kick(0.24, 0.5, "roundhouse_kick", 0.38); d.cut([-0.45, 0.85, 2.7], [0.35, 1.2, 0], 40); d.c.slow(0.45, 0.35); }],
  [5.5, (d) => { const c = d.c, m = c.D.center(), pts = c.D.bodyPoints(); c.sfx("kick_hit"); c.sfx("shatter"); c.sfx("explosion_small"); c.flash("#e8f6ff", 1); d.boom(2, 4); c.stop(0.24); c.fx.shards(pts, d.col, { n: 170, speed: 4.2, emissive: 0.35, size: 0.055, life: 2.6, from: m.clone().add(d.v(-0.5, 0, 0)), gravity: 5 }); c.fx.shards(pts, "#ffffff", { n: 80, speed: 6, emissive: 0.6, size: 0.022, life: 2, from: m.clone().add(d.v(-0.6, 0, 0)) }); c.end("vanish"); c.fx.ring(m, d.col, 2.2, 0.5); shockwave(c.fx, d.d, 4.4, 1, d.col); crescent(c.fx, m, "#ffffff", 1.3, 0.35); c.slow(0.22, 1.6); d.cut([-0.35, 1.0, 3.2], [0.7, 1.15, 0], 44); d.glide([0.1, 0.9, 3.8], [0.7, 1.2, 0], 48, 0.7); }],
  [6.8, (d) => { d.mood(0.55, 1.4); d.cut([-1.45, 0.95, 2.6], [-0.05, 1.15, -0.1], 42); d.out("bow"); }],
  [7.8, (d) => { d.c.title("ABSOLUTE ZERO"); }],
]));

// ── ASHIGARU: the forest remembers its foot soldiers ─────────────────────────
{ let drop: () => void = () => {}, sq = 0;
  MYTHIC.push(film("ashigaru-forest", "Wrath of the Forest", "ashigaru", 10, [
    [0, (d) => { sq = 0; d.mood(0.8, 1.4); d.daze(); d.c.sfx("conch"); d.raise(0, -0.8, 0.5); d.cut([-1.5, 0.35, 1.9], [-0.7, 1.2, 0], 42); d.glide([-1.2, 0.45, 2.4], [-0.7, 1.35, 0], 44); }],
    [0.8, (d) => d.slash(0, 0, 0.35)],
    [1.15, (d) => { const c = d.c; d.boom(1, 2, "rocks"); c.sfx("spikes"); c.stop(0.1); crackFloor(c.fx, c.at(c.A, 0.5, 0.02), 1.0, 6, d.col); d.cut([-0.9, 0.28, 2.3], [0.25, 0.5, 0], 50); d.glide([0.3, 0.35, 2.7], [0.45, 0.8, 0], 46, 1.2); for (let i = 0; i < 4; i++) c.S.later(0.08 + i * 0.12, () => { const p = c.at(c.A, 0.6, 0).lerp(d.d, i / 4).add(V(0, 0, rnd(-0.18, 0.18))); heave(c.fx, p, 0.28, 3, "#3a2a1c"); c.fx.dust(p, 0.6); c.shake(0.4); }); }],
    [1.8, (d) => { const c = d.c; c.sfx("spikes"); c.sfx("rocks", 0.8); roots(c.fx, () => d.d.setY(c.D.rig.offset.y * 0.92 - 0.02), { n: low(d) ? 6 : 9, h: 1.65, r: 0.44, life: 6.5, grow: 1.25, squeeze: (t) => 0.55 * smooth((t - 1.1) / 0.5) + 0.45 * sq + 0.05 * Math.sin(t * 8) * sq, color: d.col, flowers: (t) => smooth((t - 5.0) / 0.8) }); }],
    [2.4, (d) => { d.reel(2, "BELLY", "magic", 0.05); d.cut([1.55, 0.9, 1.7], [0.45, 1.0, 0], 42); d.c.sfx("tentacle"); }],
    [3.1, (d) => { const c = d.c; c.sfx("tentacle"); d.boom(0.5, 1.4); d.freeze(); const D = c.D.rig; let t = 0; const id = "ashigaru-forest"; let off = false; drop = () => { off = true; }; c.fx.add({ update: (dt) => { if (off || !d.on(id)) return false; t += dt; D.offset.y = 1.25 * smooth(t / 1.5) + 0.03 * Math.sin(t * 7); D.offset.x = 0.05 * Math.sin(t * 2.3); return true; } }); d.cut([-0.3, 0.3, 3.4], [0.35, 1.3, 0], 48); d.glide([-0.1, 0.3, 4.4], [0.3, 2.2, -0.4], 56, 0.8);
      // and round them a grove stands up
      for (let i = 0; i < (low(d) ? 4 : 7); i++) c.S.later(0.15 + i * 0.13, () => { const a = Math.PI + 0.25 + (i / 6) * (Math.PI - 0.5), q = V(d.d.x * 0.5 + Math.cos(a) * 3.1, -0.05, Math.sin(a) * 2.6 - 0.2); roots(c.fx, () => q, { n: 4, h: rnd(2.6, 4.4), r: 0.24, life: 5.2 - i * 0.13, grow: 0.9, color: d.col, flowers: (t) => smooth((t - 2.6) / 0.9) }); c.sfx("spikes", 0.4); c.shake(0.5); }); }],
    [4.7, (d) => { d.push(0); d.cut([-1.6, 1.0, 2.2], [-0.2, 1.6, 0], 46); d.c.S.mood.dark = 1; }],
    [5.2, (d) => { const c = d.c; let t = 0; c.fx.add({ update: (dt) => { t += dt; sq = smooth(t / 0.5); return t < 0.6; } }); c.sfx("rocks"); c.sfx("punch_heavy"); d.boom(1, 2.4); c.look(c.D, "stone", 0.5); d.cut([0.9, 1.9, 2.0], [0.45, 2.3, 0], 40); c.slow(0.5, 0.6); }],
    [6.3, (d) => { const c = d.c; c.look(c.D, "stone", 1); c.sfx("stone"); d.cut([0.2, 0.5, 4.5], [0.3, 1.9, -0.3], 52); }],
    // it lets go, and there is only spring
    [7.05, (d) => { const c = d.c, p = c.D.center(); c.sfx("petals"); c.sfx("explosion_small"); c.flash("#ffe8f0", 0.8); d.boom(1.3, 2.4); c.stop(0.12); c.fx.motes([p], "#ffb7c9", "petals", 130, 3.4); c.end("petals"); drop(); c.D.rig.offset.set(0, 0, 0); c.fx.ring(p, "#ffc4d8", 2.4, 0.5); c.slow(0.5, 0.9); }],
    [7.8, (d) => { d.mood(0.35, 1); d.cut([-1.5, 0.95, 2.7], [-0.05, 1.2, -0.1], 44); d.out("cheer"); }],
    [8.4, (d) => { d.c.title("WRATH OF THE FOREST"); }],
  ], (d) => { drop(); d.c.D.rig.offset.set(0, 0, 0); }));
}

// ── SOHEI: the open hand ─────────────────────────────────────────────────────
{ let drop: () => void = () => {}, burn: { set: (v: number) => void } | null = null;
  MYTHIC.push(film("sohei-palm", "Palm of Heaven", "sohei", 10.2, [
    [0, (d) => { d.mood(0.85, 1.2); d.daze(); d.c.sfx("bell"); d.out("bow", -0.9, 0); d.cut([-1.0, 1.0, 2.1], [-0.78, 1.15, 0], 38); d.glide([-0.6, 1.1, 2.5], [-0.75, 1.25, 0], 42); d.c.fx.seal(d.a.setY(0.05), d.col, 2.6, 2.6, { ch: "佛", spin: 1 }); }],
    [1.3, (d) => { const c = d.c; d.raise(0, -0.6, 0.45); pillar(c.fx, d.a, d.col, 0.5, 1.2, 12); d.boom(0.9, 1.2, "seal"); d.cut([0.2, 0.35, 4.6], [0.0, 2.0, -0.6], 56); }],
    // left hand, right hand
    [1.85, (d) => { const c = d.c, h = c.D.rig.part("CHEST"); giantHand(c.fx, 1.35, (t) => { const u = t < 0.45 ? 0 : Math.pow(clamp((t - 0.45) / 0.17), 2); return { p: h.clone().add(d.v(-3.6 + 2.75 * u + (t > 0.62 ? (t - 0.62) * 0.4 : 0), -0.75, -0.55 + 0.35 * u)), r: [0, d.sx * Math.PI / 2, 0], s: 1.75, curl: 0.05, k: t < 0.8 ? smooth(t / 0.3) : clamp(1 - (t - 0.8) * 2) }; }, d.col); c.sfx("magic_charge"); }],
    [2.48, (d) => { const c = d.c; d.reel(2, "CHEST", "magic", 0.13); c.sfx("punch_heavy"); c.sfx("bell"); d.boom(1.1, 2.6); c.fx.ring(c.D.center(), d.col, 1.8, 0.35); c.fx.sparks(c.D.center(), "#fff4d0", 36, 7, 0.5); }],
    [2.75, (d) => { const c = d.c, h = c.D.rig.part("CHEST"); d.cut([-0.5, 1.2, 3.4], [0.5, 1.4, 0], 46); giantHand(c.fx, 1.35, (t) => { const u = t < 0.42 ? 0 : Math.pow(clamp((t - 0.42) / 0.16), 2); return { p: h.clone().add(d.v(3.5 - 2.7 * u, -0.6, -0.45 + 0.3 * u)), r: [0, -d.sx * Math.PI / 2, 0], s: 1.75, curl: 0.05, k: t < 0.78 ? smooth(t / 0.3) : clamp(1 - (t - 0.78) * 2) }; }, d.col); }],
    [3.34, (d) => { const c = d.c; d.reel(3, "HEAD", "magic", 0.15); c.sfx("punch_heavy"); c.sfx("bell"); d.boom(1.2, 3); c.fx.ring(c.D.center(), d.col, 2, 0.35); shockwave(c.fx, d.d, 2.6, 0.6, d.col); drop = d.hang("sohei-palm", () => 0.8); c.slow(0.5, 0.4); }],
    // then the sky opens
    [3.95, (d) => { const c = d.c; c.S.mood.dark = 0.5; c.S.mood.wind = 2; c.sfx("dragon", 0.5); c.sfx("bell"); d.cut([0.1, 0.3, 4.4], [0.35, 3.2, -0.6], 62); d.glide([0.0, 0.3, 4.9], [0.35, 3.9, -0.6], 64, 0.6); c.fx.seal(V(d.d.x, 5.4, -0.4), d.col, 5.2, 3.0, { ch: "天", normal: V(0, -1, 0.35).normalize(), spin: 0.6 }); for (const [x, z] of [[-1.8, -1.6], [2.4, -1.4], [0.2, -2.6]]) pillar(c.fx, d.v(x, 0, z), d.col, 0.3, 2.4, 12); }],
    [4.35, (d) => { const c = d.c, x = d.d.x; giantHand(c.fx, 3.0, (t) => { const y = t < 1.35 ? lerp(9.5, 5.3, smooth(t / 1.3)) : lerp(5.3, 0.62, Math.pow(clamp((t - 1.35) / 0.24), 2.2)); const up = smooth((t - 2.15) / 0.8); return { p: V(x, y + up * 2.5, -1.75), r: [Math.PI / 2, 0, 0], s: 3.1, curl: 0.03, k: smooth(t / 0.5) * (1 - up) * (t > 1.7 ? 0.75 : 1) }; }, d.col); }],
    [5.35, (d) => { d.slash(0, 0.02, 0.59); }],
    [5.94, (d) => { const c = d.c; drop(); d.slam(); c.sfx("explosion"); c.sfx("rocks"); c.sfx("bell"); c.flash("#fff4d0", 1.2); d.boom(2.4, 5.2); c.stop(0.24); d.crater(1.5, "#5a4a30"); d.cut([-1.6, 2.5, 6.2], [0.35, 0.7, -0.2], 46); d.glide([-1.3, 2.2, 5.7], [0.35, 0.6, -0.1], 44, 0.6); c.slow(0.5, 0.8); for (let i = 0; i < 3; i++) c.S.later(i * 0.16, () => shockwave(c.fx, d.d, 5.5, 1, d.col)); }],
    [7.3, (d) => { d.mood(0.4, 1); burn = d.burn(d.col, 1.4, "#ffffff"); d.c.sfx("dissolve"); d.cut([-1.5, 1.0, 2.7], [-0.05, 1.1, -0.1], 42); d.out("bow"); }],
    [8.3, (d) => { d.c.title("PALM OF HEAVEN"); d.c.sfx("bell", 0.7); }],
    [9.2, (d) => { d.c.end("vanish"); burn?.set(0); }],
  ], () => { drop(); burn?.set(0); }));
}

// ── WOKOU: the drowned fleet comes back for one more ─────────────────────────
{ let carry = false;
  MYTHIC.push(film("wokou-ship", "The Ghost Fleet", "wokou", 9.8, [
    [0, (d) => { carry = false; d.mood(0.95, 2.4); d.daze(); d.c.sfx("conch"); d.c.sfx("wave", 0.7); d.raise(0, -1.2, 0.5); d.cut([-1.4, 1.1, 2.1], [-0.78, 1.3, 0], 40); d.glide([-1.0, 0.8, 2.7], [-0.75, 1.4, -0.2], 46); }],
    [0.9, (d) => { const c = d.c; d.boom(0.8, 1.2, "thunder"); for (let i = 0; i < 16; i++) c.S.later(i * 0.06, () => c.fx.smoke(d.v(rnd(-4, 3), 0.15, rnd(-3.5, 0.8)), "#1c5a5a", 2, 1.1, false)); d.cut([1.4, 0.4, 3.9], [-0.6, 1.7, -2.6], 56); d.glide([1.1, 0.5, 4.4], [-0.4, 2.0, -3.2], 58, 0.6); }],
    // three lights in the fog, then three ships
    [1.2, (d) => { const c = d.c, sx = d.sx; for (const [x, z, s, g] of [[-6.8, -7.2, 1.35, 0], [6.6, -8.6, 1.55, 0.35]] as const) ghostShip(c.fx, 6.2, (t) => ({ p: d.v(x + (x < 0 ? 1 : -1) * t * 0.42, -1.35 + Math.sin(t * 1.4 + x) * 0.12, z), ry: (x < 0) === (sx > 0) ? 0.12 * sx : Math.PI + 0.12 * sx, rz: 0.03 * Math.sin(t * 1.2 + g), s, k: 0.7 * smooth((t - g) / 1.1) * clamp(6.2 - t) }), d.col); c.sfx("bell", 0.6); }],
    [2.45, (d) => { d.c.sfx("conch"); d.slash(0, 0); d.cut([-0.6, 1.5, 2.6], [-0.5, 1.4, -0.4], 46); }],
    // the third one comes through the arena, and he rides it
    [2.95, (d) => { const c = d.c, sx = d.sx, A = c.A.rig, D = c.D.rig, a0 = c.A.rig.root.position.x, d0 = d.d.x; carry = true; c.sfx("wave"); c.sfx("rocks", 0.7); d.boom(0.8, 1.6); let aboard = false, hit = false; const px = (t: number) => -7.4 + 5.0 * Math.min(t, 1.05) + (t > 1.05 ? (t - 1.05) * 4.3 : 0);
      ghostShip(c.fx, 4.1, (t) => { const x = px(t); return { p: d.v(x, -0.28 + 0.10 * Math.sin(t * 5), -0.18), ry: sx > 0 ? 0 : Math.PI, rz: 0.09 + 0.03 * Math.sin(t * 6), s: 1.18, k: smooth(t / 0.35) * clamp((4.1 - t) * 1.6) }; }, d.col); let t = 0, ay = 0;
      c.fx.add({ update: (dt) => { if (!carry || !d.on("wokou-ship")) return false; t += dt; const bow = px(t) + 2.9 * 1.18, ax = a0 * sx, dx = d0 * sx; if (!aboard && bow > ax + 0.5) { aboard = true; c.sfx("vanish"); if (c.A.mo) c.clip(c.A, { n: "sword_combo2", from: 1.81, sp: 0.04, fade: 0.2 }, [k(0, { spin: -0.4 })]); } if (aboard) { ay += (1.42 - ay) * Math.min(1, dt * 7); A.offset.set(Math.max(0, bow - 1.25 - ax) * sx, ay + 0.10 * Math.sin(t * 5), -0.12); }
        if (bow > dx) { if (!hit) { hit = true; d.reel(3, "CHEST", "magic", 0.2); c.sfx("explosion"); c.sfx("splash"); c.flash("#c8fff4", 0.9); d.boom(1.8, 4); splash(c.fx, c.D.center(), d.col, 1.7, 90); c.act(c.D, [k(0.1, { ...S.launch, rx: 0, ry: 0, tumble: -0.9 }, "snap"), k(12, { ...S.launch, rx: 0, ry: 0, tumble: -1.1 })]); c.slow(0.45, 0.5); } D.offset.set((bow - dx + 0.1) * sx, 0.75 + 0.1 * Math.sin(t * 5), 0); } if (Math.random() < 0.6) { const q = d.v(px(t) + rnd(-2, 3), 0.05, rnd(0.3, 0.9)); plume(c.fx, () => q, { color: d.col, core: "#7fe8dc", w: 0.7, h: rnd(0.5, 1.2), life: 0.5, speed: 3.4 }); } return true; } }); }],
    [3.0, (d) => { d.cut([2.3, 0.45, 3.2], [-1.6, 1.5, -0.2], 56); d.glide([2.5, 0.5, 3.6], [-0.4, 1.4, 0], 58, 1.0); }],
    [4.18, (d) => { d.cut([0.9, 0.35, 4.6], [0.9, 1.6, 0], 56); d.glide([2.6, 0.5, 4.8], [3.0, 1.7, 0], 58, 1.1); }],
    // over the edge and down
    [5.35, (d) => { const c = d.c; c.sfx("thunder"); c.sfx("wave"); d.boom(1.4, 3); for (let i = 0; i < 10; i++) { const p = d.v(rnd(3.6, 6), 0, rnd(-1.4, 1.2)); plume(c.fx, () => p, { color: d.col, core: "#7fe8dc", w: 1.5, h: rnd(2, 4), life: rnd(0.8, 1.3), speed: 3 }); } splash(c.fx, d.v(4.2, 0.4, 0), d.col, 2.2, 90); c.sfx("splash"); }],
    [6.0, (d) => { const c = d.c; carry = false; c.end("vanish"); c.D.rig.offset.set(0, 0, 0); c.sfx("sink"); c.A.rig.offset.set(0, 0, 0); c.fx.smoke(c.A.center(), "#1c5a5a", 12, 0.6, true); splash(c.fx, c.A.center().setY(0.2), d.col, 0.9, 40); d.mood(0.6, 1.4); d.cut([-1.5, 0.9, 2.5], [-0.5, 1.2, -0.1], 42); d.glide([-1.2, 0.95, 2.9], [-0.35, 1.25, -0.2], 44, 0.6); d.out("look"); }],
    [7.2, (d) => { d.c.title("THE GHOST FLEET"); d.c.sfx("conch", 0.6); }],
  ], (d) => { carry = false; d.c.A.rig.offset.set(0, 0, 0); d.c.D.rig.offset.set(0, 0, 0); }));
}

// ── BUKE: a bow made of stars ────────────────────────────────────────────────
{ let drop: () => void = () => {}, pullK = 0, shot = false;
  MYTHIC.push(film("buke-bow", "Heaven's Bow", "buke", 9.8, [
    [0, (d) => { pullK = 0; shot = false; const c = d.c; d.mood(1, 1.2); d.daze(); d.prop("arrow", "yumi"); c.sfx("bow_draw"); if (c.A.mo) d.aim(0, 0.7, -0.3); else c.act(c.A, [k(0.6, { hL: [0.10, 1.85, 0.42], eL: [1, -0.2, 0], wL: [0, 0.75, 0.65], hR: [-0.06, 1.62, 0.05], eR: [-1, 0.1, -0.5], wR: [0.04, 0.6, 0.8], uR: [0, 1, 0], hipYaw: -0.8, hdYaw: 0.7, hdPitch: -0.35, spPitch: -0.15 }, "io"), k(12, { hL: [0.10, 1.85, 0.42], eL: [1, -0.2, 0], wL: [0, 0.75, 0.65], hR: [-0.10, 1.66, -0.12], eR: [-1, 0.1, -0.5], wR: [0.04, 0.6, 0.8], uR: [0, 1, 0], hipYaw: -0.8, hdYaw: 0.7, hdPitch: -0.35, spPitch: -0.15 })]); d.cut([-0.3, 0.6, 2.2], [-0.78, 1.35, 0], 42); d.glide([-0.15, 0.45, 2.7], [-0.75, 1.55, 0], 46); }],
    [0.95, (d) => { const c = d.c; c.sfx("bow_release"); d.prop(null); if (c.A.mo) d.shoot(0, -0.3); const from = c.A.gripAt("L").add(V(0, 0.3, 0)); lightArrow(c.fx, from, () => V(0.3 * d.sx, 8.5, -4.5), 0.55, 0.7, d.col, () => { c.sfx("thunder", 0.7); d.boom(1.6, 1.4); }); d.cut([-0.9, 0.35, 3.0], [-0.4, 2.7, -1.6], 58); }],
    // the stars it woke
    [1.5, (d) => { const c = d.c; c.sfx("magic_charge"); d.cut([0.6, 0.35, 5.0], [-1.5, 2.5, -2.4], 58); d.glide([0.7, 0.4, 5.6], [-1.6, 2.5, -2.6], 60, 0.5); const P: THREE.Vector3[] = []; for (let i = 0; i < 13; i++) { const u = i / 12 * 2 - 1; P.push(d.v(-4.3 + (1 - u * u) * 1.2, 3.0 + u * 2.7, -3.4)); } P.forEach((p, i) => c.S.later(i * 0.055, () => { c.fx.sprite(p, "#ffffff", 0.5, 1.5, { tex: "star", grow: 0.2 }); c.fx.sprite(p, d.col, 0.8, 1.3, {}); if (i) c.fx.beam(P[i - 1], p, d.col, 0.014, 1.2 - i * 0.05); })); }],
    [2.25, (d) => { const c = d.c, p = d.v(-4.2, 3.0, -3.4); d.boom(1.2, 1.6, "gold"); c.sfx("bell", 0.6); heavenBow(c.fx, 4.9, (t) => ({ p, look: d.d.setY(1.2), s: 1.95 + 0.05 * Math.sin(t * 2), pull: shot ? Math.max(0, pullK * (1 - (t - 2.62) * 9)) : pullK, k: smooth(t / 0.7) * clamp((4.9 - t) * 1.3), arrow: !shot }), d.col); }],
    [2.95, (d) => { const c = d.c; c.sfx("bow_draw"); let t = 0; c.fx.add({ update: (dt) => { t += dt; pullK = smooth(t / 1.5); if (shot) return false; if (Math.random() < 0.7) { const q = d.v(rnd(-6, -1.6), rnd(1.2, 5), rnd(-4.4, -2.4)), v = d.v(-4.0, 3.0, -3.3).sub(q).multiplyScalar(1.6); c.fx.sprite(q, d.col, 0.09, 0.55, { vel: v, grow: -0.5 }); } return true; } }); d.cut([1.75, 1.75, 1.25], [-2.6, 2.2, -2.2], 50); d.glide([1.45, 1.6, 0.95], [-2.8, 2.3, -2.4], 44, 0.6); c.S.mood.wind = 2.6; }],
    [4.35, (d) => { d.c.S.mood.dark = 1; d.cut([0.4, 0.45, 5.0], [-1.3, 2.1, -1.8], 58); d.glide([0.6, 0.5, 4.6], [-0.9, 1.9, -1.4], 54, 0.9); d.c.sfx("magic_charge"); }],
    [4.85, (d) => { const c = d.c; shot = true; c.sfx("bow_release"); c.sfx("dragon", 0.6); d.boom(1.4, 2.4); c.slow(0.45, 0.32); lightArrow(c.fx, d.v(-3.7, 2.95, -3.1), () => c.D.rig.part("CHEST"), 0.3, 1.9, d.col, () => {}); }],
    [5.17, (d) => { const c = d.c, x = c.D.rig.part("CHEST"); d.reel(3, "CHEST", "magic", 0.24); c.sfx("explosion"); c.sfx("arrow_hit"); c.sfx("thunder"); c.flash("#fbffe0", 1.3); d.boom(2.4, 4.8); const dir = x.clone().sub(d.v(-3.7, 2.95, -3.1)).normalize(); c.fx.beam(x, x.clone().addScaledVector(dir, 5), "#ffffff", 0.05, 0.5); shockwave(c.fx, d.d, 5.2, 1.1, d.col); c.fx.tornado(() => d.d, d.col, 1.9, 3.8); drop = d.hang("buke-bow", () => 1.05); d.crater(0.9, "#3e4632"); d.cut([-0.5, 0.9, 4.3], [0.4, 1.5, 0], 50); c.slow(0.5, 0.8); }],
    // and the rest of the volley
    ...Array.from({ length: 12 }, (_, i): Step => [5.75 + i * 0.075, (d) => { const c = d.c; c.sfx("arrow_whiz", 0.4); lightArrow(c.fx, d.v(rnd(-3, 1.5), rnd(6, 8), rnd(-4.5, -1)), () => c.D.rig.part(i % 2 ? "CHEST" : "BELLY"), 0.2, 0.8, d.col, () => { c.fx.sparks(c.D.center(), d.col, 8, 4, 0.3); c.shake(0.5); }); }]),
    [6.75, (d) => { const c = d.c; drop(); c.D.rig.offset.set(0, 0, 0); c.end("shatter", d.col); d.boom(1.8, 3); c.fx.motes([d.d.setY(1.4)], d.col, "spirit", 60, 2.6); c.fx.ring(d.d.setY(1.4), d.col, 3, 0.6); c.slow(0.45, 0.6); }],
    [7.4, (d) => { d.away(); d.mood(0.45, 1.2); d.prop(null, null); d.cut([-1.5, 0.95, 2.7], [-0.1, 1.2, -0.1], 42); d.out("bow"); }],
    [8.1, (d) => { d.c.title("HEAVEN'S BOW"); }],
  ], (d) => { drop(); d.c.D.rig.offset.set(0, 0, 0); }));
}

// ── WARRIOR: something under the mountain reaches up ─────────────────────────
{ let held = false;
  MYTHIC.push(film("warrior-titan", "Titan's Grip", "warrior", 9.8, [
    [0, (d) => { held = false; d.mood(0.95, 1.6); d.daze(); d.prop("kanabo"); d.c.sfx("rocks", 0.6); d.raise(0, -0.8, 0.5); d.cut([-0.35, 0.3, 2.2], [-0.78, 1.25, 0], 44); d.glide([-0.1, 0.35, 2.9], [-0.7, 1.5, 0], 48); }],
    [0.75, (d) => d.slash(0, 0.05, 0.38)],
    [1.13, (d) => { const c = d.c; d.boom(1.4, 3.4, "explosion"); c.sfx("rocks"); c.stop(0.14); const p = c.at(c.A, 0.65, 0.02); crackFloor(c.fx, p, 1.6, 7, d.col); heave(c.fx, p, 0.6, 5, "#3a2420"); c.fx.rocks(p, 14, 0.8, 2.6, "#3a2420"); d.cut([0.3, 0.4, 3.6], [0.1, 0.8, 0], 50); }],
    ...[1.5, 1.68, 1.86, 2.04].map((t, i): Step => [t, (d) => { const c = d.c, p = c.at(c.A, 0.65, 0.02).lerp(d.d, (i + 1) / 4); plume(c.fx, () => p, { color: d.col, core: "#ffb04a", w: 0.8, h: 0.9 + i * 0.4, life: 0.7 }); crackFloor(c.fx, p, 0.8, 6, d.col); c.sfx("fire", 0.6); c.shake(0.9); }]),
    [2.15, (d) => { const c = d.c; d.cut([1.5, 0.35, 2.4], [0.45, 0.8, 0], 46); crackFloor(c.fx, d.d, 2.6, 7, d.col); d.boom(1, 2, "rocks"); d.reel(1, "BELLY", "magic", 0.03); }],
    // the hand
    [2.55, (d) => { const c = d.c, D = c.D.rig, x = d.d.x; held = true; c.sfx("explosion"); c.sfx("dragon", 0.7); d.boom(1.8, 4); heave(c.fx, d.d, 1.2, 6, "#3a2420"); c.fx.rocks(d.d, 18, 0.9, 3.4, "#3a2420"); const Y = (t: number) => (t < 0.35 ? lerp(-2.9, -0.85, 1 - Math.pow(1 - t / 0.35, 3)) : t < 1.0 ? -0.85 : t < 2.9 ? lerp(-0.85, 0.95, smooth((t - 1.0) / 1.3)) : t < 3.12 ? lerp(0.95, -1.15, Math.pow((t - 2.9) / 0.22, 2)) : t < 3.75 ? -1.15 : lerp(-1.15, -4.4, smooth((t - 3.75) / 1.2)));
      const curl = (t: number) => (t < 0.35 ? 0.12 : 0.12 + 0.66 * smooth((t - 0.38) / 0.35) + (t > 2.1 && t < 2.9 ? 0.06 * Math.abs(Math.sin(t * 16)) + 0.05 : 0) - 0.6 * smooth((t - 3.15) / 0.2)), lean = (t: number) => (t > 2.9 ? 1.1 * smooth((t - 2.9) / 0.2) * (1 - smooth((t - 3.75) / 0.6)) : 0.12 * Math.sin(t * 2.2)); let t = 0;
      giantHand(c.fx, 5.0, (q) => ({ p: V(x, Y(q), -0.46), r: [lean(q) * 0.55, 0.0, 0], s: 2.05, curl: curl(q), k: 1 }), d.col, "lava"); c.act(c.D, [k(0.1, { ...S.launch, rx: 0, ry: 0, tumble: -0.1 }, "snap"), k(12, { ...S.launch, rx: 0, ry: 0, tumble: -0.12 })]);
      c.fx.add({ update: (dt) => { if (!held || !d.on("warrior-titan")) return false; t += dt; D.offset.y = Math.max(0, t < 3.12 ? Y(t) + 1.32 : 0); D.offset.z = -0.05; return true; } }); }],
    [2.6, (d) => { d.cut([0.2, 0.3, 4.2], [0.35, 1.2, 0], 52); d.glide([0.0, 0.3, 4.8], [0.35, 2.2, -0.2], 58, 0.9); d.c.slow(0.6, 0.5); }],
    [4.35, (d) => { const c = d.c; c.sfx("rocks"); c.sfx("fire"); d.cut([1.4, 2.1, 1.9], [0.45, 2.3, -0.1], 44); d.raise(0, -0.3, 0.35); c.S.mood.dark = 1; for (let i = 0; i < 4; i++) c.S.later(0.35 + i * 0.16, () => { c.sfx("punch_heavy", 0.6); d.boom(0.6, 1.3); c.look(c.D, "char", 0.25 * (i + 1)); c.fx.sparks(c.D.center(), d.col, 22, 5, 0.5); }); }],
    [5.3, (d) => { d.slash(0, 0.05, 0.38); d.cut([-0.3, 0.7, 4.7], [0.35, 1.6, 0], 52); }],
    [5.68, (d) => { const c = d.c; held = false; c.D.rig.offset.set(0, 0, 0); d.slam(); c.look(c.D, "char", 1); c.sfx("explosion"); c.sfx("rocks"); c.sfx("thunder"); c.flash("#ffb070", 1.2); d.boom(2.6, 5.6); c.stop(0.24); d.crater(1.45, "#3a2420"); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, p = d.d.add(V(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.2)); plume(c.fx, () => p, { color: d.col, core: "#ffb04a", w: 1, h: rnd(1.8, 3.4), life: rnd(0.8, 1.4) }); } c.slow(0.45, 0.8); }],
    [6.9, (d) => { d.mood(0.6, 1.3); d.prop(null); d.cut([-1.5, 0.75, 2.6], [-0.1, 1.15, -0.1], 44); d.out("cheer"); }],
    [7.7, (d) => { const c = d.c; c.end("ash"); c.title("TITAN'S GRIP"); d.boom(0.8, 1.2, "fire"); }],
  ], (d) => { held = false; d.c.D.rig.offset.set(0, 0, 0); }));
}

// ── YAMABUSHI: he opens the door that should stay shut ───────────────────────
{ let open = 0, drag = false, burn: { set: (v: number) => void } | null = null;
  const door = (d: Dir, to: number, sec: number) => { const from = open; let t = 0; d.c.fx.add({ update: (dt) => { t += dt; open = lerp(from, to, smooth(t / sec)); return t < sec; } }); };
  MYTHIC.push(film("yamabushi-gate", "Gate of Lost Souls", "yamabushi", 10.4, [
    [0, (d) => { open = 0; drag = false; d.mood(0.95, 1.3); d.daze(); d.prop("shakujo"); d.c.sfx("bell"); d.c.sfx("wind", 0.7); d.raise(0, -1.0, 0.6); d.cut([-1.5, 0.9, 2.0], [-0.78, 1.25, 0], 40); d.glide([-1.1, 0.75, 2.6], [-0.75, 1.4, 0], 44); d.c.fx.seal(d.a.setY(0.05), d.col, 2.4, 3, { ch: "門", spin: -0.8 }); }],
    [1.1, (d) => { const c = d.c, p = d.v(0.25, 0, -3.3); d.slash(0, 0); c.sfx("rocks"); c.sfx("stone"); d.boom(1, 2.4); d.cut([0.3, 0.35, 4.6], [0.2, 1.6, -2.4], 56); d.glide([0.2, 0.4, 5.0], [0.2, 2.2, -3], 58, 0.6); heave(c.fx, p.clone().setY(0.02), 1.6, 7.5, "#2a3634"); for (let i = 0; i < 5; i++) c.S.later(i * 0.2, () => { c.shake(1.1); c.fx.dust(p.clone().add(V(rnd(-1.6, 1.6), 0.1, 0.5)), 1.4); }); soulGate(c.fx, 7.6, (t) => ({ p: p.clone().setY(-5.2 + 5.2 * smooth(t / 1.4) - 5.6 * smooth((t - 6.5) / 1.0)), s: 1, open }), d.col); }],
    [2.65, (d) => { door(d, 1, 1.0); d.c.sfx("dragon", 0.6); d.c.sfx("bell"); d.boom(1.4, 1.8); d.c.S.mood.wind = 3; d.cut([-1.7, 0.6, 2.6], [0.2, 1.7, -3], 50); d.glide([-1.3, 0.7, 2.2], [0.2, 1.8, -3], 46, 0.6); }],
    [3.1, (d) => { const c = d.c, g = d.v(0.25, 1.9, -3.2), n = low(d) ? 14 : 26; c.sfx("vanish"); souls(c.fx, n, () => g.clone().add(V(rnd(-0.9, 0.9), rnd(-1, 1), 0)), (i) => c.D.rig.part(i % 3 ? "CHEST" : "HEAD").add(V(rnd(-0.1, 0.1), rnd(-0.2, 0.2), 0)), 0.75, d.col, 0.06, 1.25, (i) => { c.fx.sparks(c.D.center(), d.col, 5, 3, 0.3); if (i % 5 === 0) { d.reel(1, i % 2 ? "CHEST" : "HEAD", "magic", 0.03); d.boom(0.4, 0.9); } }); }],
    [3.75, (d) => { d.cut([1.8, 1.3, 1.7], [0.0, 1.4, -1.4], 50); d.glide([1.5, 1.2, 2.1], [0.25, 1.3, -0.8], 46, 0.6); }],
    // they do not let him keep his feet
    [5.0, (d) => { const c = d.c, R = c.D.rig, dx = 0.25 * d.sx - d.d.x; drag = true; c.sfx("wind"); c.sfx("tentacle"); d.push(0); c.act(c.D, [k(0.15, { ...S.launch, rx: 0, ry: 0, tumble: 0.25, spin: 0.6 }, "out"), k(12, { ...S.launch, rx: 0, ry: 0, tumble: 0.7, spin: 1.4 })]); let t = 0; c.fx.add({ update: (dt) => { if (!drag || !d.on("yamabushi-gate")) return false; t += dt; const u = clamp(t / 1.55), e = u < 0.55 ? 0.22 * smooth(u / 0.4) + 0.02 * Math.sin(t * 30) : 0.22 + 0.78 * Math.pow((u - 0.55) / 0.45, 2); R.offset.set(dx * e, 0.55 * smooth(u * 3) + 0.4 * e, -3.6 * e); return true; } }); d.cut([-0.3, 0.5, 4.4], [0.25, 1.5, -1.6], 52); d.glide([0.1, 0.55, 3.6], [0.25, 1.6, -2.4], 48, 0.7); souls(c.fx, low(d) ? 8 : 16, () => c.D.center().add(V(rnd(-1.4, 1.4), rnd(-0.6, 1), rnd(-0.3, 1.2))), () => d.v(0.25, 1.9, -3.3), 0.9, d.col, 0.05, 1.1); }],
    [6.0, (d) => { burn = d.burn(d.col, 0.75, "#ffffff"); }],
    [6.6, (d) => { d.c.end("vanish"); drag = false; d.c.D.rig.offset.set(0, 0, 0); burn?.set(0); d.boom(1.2, 1.4); door(d, 0, 0.22); }],
    [6.84, (d) => { const c = d.c; c.sfx("explosion"); c.sfx("stone"); c.sfx("bell"); d.boom(1.8, 4.6); c.stop(0.16); shockwave(c.fx, d.v(0.25, 0.02, -2.6), 6, 1.3, d.col); c.fx.dust(d.v(0.25, 0.2, -2.6), 2.6); }],
    [7.5, (d) => { d.mood(0.55, 1); d.prop("shakujo"); d.cut([-1.5, 0.9, 2.5], [-0.35, 1.3, -0.6], 44); d.glide([-1.3, 0.95, 2.9], [-0.25, 1.4, -0.8], 46, 0.5); d.out("no"); }],
    [8.4, (d) => { d.c.title("GATE OF LOST SOULS"); d.c.sfx("bell", 0.6); }],
  ], (d) => { drag = false; burn?.set(0); d.c.D.rig.offset.set(0, 0, 0); }));
}

/** how each faction leaves the ring once a finisher is over */
export const OUTRO: Record<string, Gesture[]> = { ronin: ["sheathe", "no"], shogun: ["nod", "no"], samurai: ["bow", "sheathe"], kenshi: ["no", "sheathe"], bushi: ["bow", "nod"], ashigaru: ["cheer", "bow"], sohei: ["bow", "nod"], wokou: ["cheer", "look"], buke: ["bow", "nod"], warrior: ["cheer", "no"], yamabushi: ["bow", "no"] };
export function outro(F: Fighter, g: Gesture) { if (!F.mo) { F.play(g === "cheer" ? "winFist" : "bow"); return; } const q = CLIP[g]; F.play({ name: "outro", clip: { ...q, fade: 0.3 }, keys: [k(0.4, { rx: -0.05, spin: -1.2 }, "io"), k(30, { rx: -0.05, spin: -1.2 })] }); }
