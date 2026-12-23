// @ts-nocheck
// components/SiegeWar/mythic.ts — the mythic powers of Faction Wars, as big as a battlefield. Each faction has two:
// the first costs half the blue bar, the second all of it. The effects are the arena's own (components/fight), three times
// the size; the damage is a list of blows along the way, dealt by the war itself (`hit`).
import * as THREE from "three";
import { FxSystem } from "../fight/fx";
import { bolt, crackFloor, heave, shockwave, stormDragon } from "../fight/mythic";
import { crescent, pillar, plume, splash } from "../fight/elements";
import { bird, blackHole, blades, ghostShip, giantHand, heavenBow, iceBurst, lightArrow, peak, roots, soulGate, souls, sunBall } from "../fight/powers";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random, rnd = (a, b) => a + R() * (b - a), cl = (x) => Math.max(0, Math.min(1, x)), sm = (x) => { const u = cl(x); return u * u * (3 - 2 * u); };
export const MYTH = {
  ronin: [["Storm Dragon", "A dragon of lightning tears through the horde."], ["Thousand Swords", "Every sword that ever fell here falls again."]],
  samurai: [["Fire Dragon", "Burns a road from one side of the field to the other."], ["Phoenix", "Sweeps low over the horde and leaves it in ashes."]],
  kenshi: [["Shadow Moons", "Black crescents that cut whatever they cross."], ["Black Moon", "A hole in the sky that pulls them all in."]],
  shogun: [["Golden Blades", "A wall of golden swords marches over the field."], ["Wrath of the Sun", "Pulls the sun down on their heads."]],
  ashigaru: [["Thorn Wall", "Giant thorns burst out of the ground."], ["Wrath of the Forest", "Roots drag the horde under."]],
  sohei: [["Holy Light", "Pillars of light burn the horde and mend the gate."], ["Palm of Heaven", "A golden hand comes down and flattens everything."]],
  wokou: [["Sea Dragon", "A dragon of water breaks over the field."], ["Ghost Ship", "Sails straight through them."]],
  buke: [["Great Wind", "Tornadoes that throw the horde about."], ["Heaven's Bow", "A bow of starlight rains arrows on the field."]],
  bushi: [["Moon Blades", "Moonlight cuts them down in rows."], ["Absolute Zero", "The field freezes over and shatters."]],
  warrior: [["Lava Road", "The ground splits and burns under their feet."], ["Titan's Fist", "Something under the mountain punches up."]],
  yamabushi: [["Falling Mountain", "Exactly what it says."], ["Gate of Lost Souls", "The dead come out, and take company back in."]],
};
export const COST = [50, 100];
const COL = { ronin: "#7cc8ff", samurai: "#ff6a1e", kenshi: "#2fe0c0", shogun: "#ffc04a", ashigaru: "#7be06a", sohei: "#ffd97a", wokou: "#35d6d0", buke: "#cfe88a", bushi: "#8aa8ff", warrior: "#ff4a1a", yamabushi: "#3fe0a0" };
const S3 = 3.2;

export class Mythic {
  constructor(scene, { hit, later, sfx, flash, shake, ground }) { Object.assign(this, { hit, later, sfx, flash, shake, ground }); this.fx = new FxSystem(); this.fx.hdr = 1.9; this.fx.group.scale.setScalar(S3); scene.add(this.fx.group); }
  /* effects bring their own lamps; a new lamp rebuilds every material on the field, so they stay dark and the war's own flash lights the ground */
  update(dt) { this.fx.update(dt); this.dark(); }
  dark() { this.fx.group.traverse((o) => { if (o.isLight) o.visible = false; }); }
  clear() { this.fx.clear(); }
  /** @param n 0 | 1 — cast at `t` (the ground), from `from` (the caster) */
  cast(f, n, t, from) {
    const fx = this.fx, c = COL[f], L = (v) => v.clone().divideScalar(S3), g = (x, z) => V(x, this.ground(x, z), z), at = (x, z, y = 0) => L(g(t.x + x, t.z + z).add(V(0, y, 0))), q = L(t), hit = (s, x, z, r, d = 6, p = 1.5) => this.later(s, () => this.hit(g(t.x + x, t.z + z), r, d, p)), do_ = (s, fn) => this.later(s, fn), boom = (s, k = 1, snd = "boom") => do_(s, () => { this.shake(0.5 * k); this.flash(0.5 * k); this.sfx(snd, 0.8); });
    this.sfx("thunder", 0.7); this.flash(0.5);
    const line = (a, b, y0 = 1.6) => [at(a - 9, 5, 13), at(a - 4, 2, 6), at(a, 0, y0), at((a + b) / 2, -1, y0 + 0.4), at(b, 0, y0), at(b + 6, -4, 8), at(b + 14, -9, 20)];
    const dragon = (col, core) => { const path = line(-14, 14); let hd = 0; stormDragon(fx, path, (s) => (hd = s * 8.6), 2.6, { color: col, length: 6.5, radius: 0.3, head: 1.0, roar: () => 1, quiet: true }); for (let i = 0; i < 9; i++) { const x = -14 + i * 3.5, s = 0.62 + i * 0.13; hit(s, x, 0, 4.2, 7); do_(s, () => { this.shake(0.22); if (core) plume(fx, () => at(x, 0), { color: col, core, w: 1.2, h: 2.1, life: 0.9 }); else for (let k = 0; k < 2; k++) bolt(fx, () => at(x, 0, 11), () => at(x + rnd(-1.5, 1.5), rnd(-1, 1)), { color: col, width: 0.05, life: 0.3, forks: 4 }); }); } this.sfx("boom", 0.5); };
    if (n === 0) switch (f) {
      case "ronin": dragon(c, null); break;
      case "samurai": dragon(c, "#ffd27a"); break;
      case "wokou": { dragon(c, null); for (let i = 0; i < 8; i++) do_(0.6 + i * 0.14, () => splash(fx, at(-14 + i * 4, 0, 1), c, 2, 26)); break; }
      case "kenshi": case "bushi": for (let i = 0; i < 5; i++) { const x = (i - 2) * 5; do_(i * 0.12, () => { const p = L(g(t.x + x, t.z + 9)).add(V(0, 0.5, 0)); crescent(fx, p, c, 2.0, 1.0, V(0, 0, -9.5), Math.PI / 2 + rnd(-0.25, 0.25)); crescent(fx, p.clone().add(V(0, 0.1, 0.4)), "#ffffff", 1.4, 0.9, V(0, 0, -9.5), Math.PI / 2); this.sfx("swing", 0.8); }); for (let k = 0; k < 5; k++) hit(i * 0.12 + 0.12 + k * 0.17, x, 7 - k * 5, 3.4, 4); } break;
      case "shogun": blades(fx, 60, c, 1.9, (i, s) => { const row = Math.floor(i / 15), x = ((i % 15) - 7) * 1.9, s0 = row * 0.13, u = (s - s0) / 1.25; if (u < 0 || u > 1) return null; const z = 9 - u * 25; return { p: L(g(t.x + x, t.z + z).add(V(0, 2.6 - 1.0 * sm(u * 4), 0))), dir: V(0, -0.55, -1), s: 1.5 }; }); for (let k = 0; k < 6; k++) for (const x of [-9, 0, 9]) hit(0.2 + k * 0.2, x, 6 - k * 4.2, 5.2, 5); boom(0.3, 0.6); break;
      case "ashigaru": for (let k = 0; k < 6; k++) do_(k * 0.13, () => { for (const x of [-7.5, 0, 7.5]) { fx.spikes(at(x + rnd(-1, 1), 7 - k * 3.4), c, 7, 0.75, 1.5, 1.7, 0.3); } this.shake(0.25); this.sfx("boomS", 0.5); }); for (let k = 0; k < 6; k++) for (const x of [-7.5, 0, 7.5]) hit(0.08 + k * 0.13, x, 7 - k * 3.4, 4.3, 5); break;
      case "sohei": fx.seal(q.clone().add(V(0, 0.05, 0)), c, 4.2, 2.4, { ch: "光", spin: 1.6 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = Math.sqrt(i / 9) * 9, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.8; do_(0.25 + i * 0.14, () => { pillar(fx, at(x, z), c, 0.55, 0.9, 9); this.sfx("gold", 0.4); this.shake(0.2); }); hit(0.3 + i * 0.14, x, z, 4.4, 6); } break;
      case "buke": for (const [k, x] of [[0, -7], [1, 0], [2, 7]]) { let s = 0; fx.tornado(() => at(x + Math.sin(s * 3 + k) * 3, 8 - s * 7), c, 2.4, 3.6); fx.add({ update: (dt) => (s += dt) < 2.4 }); for (let j = 0; j < 7; j++) hit(0.25 + j * 0.3, x + Math.sin((0.25 + j * 0.3) * 3 + k) * 3, 8 - (0.25 + j * 0.3) * 7, 4.2, 4, 2.2); } this.sfx("wind", 1); break;
      case "warrior": for (let k = 0; k < 7; k++) { const z = 8 - k * 3.6, x = Math.sin(k * 1.7) * 2.5; do_(k * 0.14, () => { crackFloor(fx, at(x, z, 0.12), 1.9, 2.4, c); for (let j = 0; j < 3; j++) plume(fx, () => at(x + (j - 1) * 3, z), { color: c, core: "#ffb04a", w: 1.1, h: 1.6 + R(), life: 1.1 }); this.shake(0.3); this.sfx("boomS", 0.6); }); hit(k * 0.14 + 0.05, x, z, 5.6, 7); } break;
      case "yamabushi": { peak(fx, 2.6, (s) => ({ p: at(0, 0, 0).add(V(0, s < 0.7 ? 7 * (1 - Math.pow(s / 0.7, 2)) : -2.6 * sm((s - 1.7) / 0.8), 0)), s: 1.8, ry: 0.4 }), c); do_(0.7, () => { heave(fx, at(0, 0), 2.6, 3, "#44524c"); shockwave(fx, at(0, 0), 6, 1.1, c); }); boom(0.7, 1.8); hit(0.7, 0, 0, 11, 14, 2); break; }
    } else switch (f) {
      case "ronin": { const P = Array.from({ length: 80 }, (_, i) => ({ x: rnd(-14, 14), z: rnd(-11, 9), g: 0.35 + (i / 80) * 1.7 })); blades(fx, 80, "#a9b8ff", 3.4, (i, s) => { const p = P[i], u = (s - p.g) / 0.28; const top = V(p.x + 3, 17, p.z + 3); if (s < 0.2) return null; if (u < 0) return { p: at(top.x, top.z, top.y), dir: V(-0.15, -1, -0.1), s: 1.6 }; const v = Math.min(1, u); return { p: at(top.x + (p.x - top.x) * v, top.z + (p.z - top.z) * v, top.y * (1 - v * v) + 1.4), dir: V(-0.15, -1, -0.1), s: 1.6 * cl((3.4 - s) * 2) }; }); for (let i = 0; i < 14; i++) hit(0.6 + i * 0.12, rnd(-12, 12), rnd(-10, 8), 5.2, 6); for (let i = 0; i < 5; i++) boom(0.6 + i * 0.35, 0.4, "arrow"); break; }
      case "samurai": bird(fx, [at(-34, 12, 24), at(-20, 6, 9), at(-9, 1, 2.6), at(0, 0, 2.2), at(9, -1, 2.6), at(20, -6, 10), at(36, -14, 28)], (s) => s / 2.3, 2.3, { c: "#ff5a1a", c2: "#ffd27a", size: 2.6 }); this.sfx("hornb", 0.5, 1.6); for (let i = 0; i < 9; i++) { const x = -14 + i * 3.5, s = 0.6 + i * 0.12; hit(s, x, 0, 6.5, 9); do_(s, () => { for (const z of [-3, 0, 3]) plume(fx, () => at(x, z), { color: "#ff5a1a", core: "#ffd27a", w: 1.2, h: 2.4, life: 1.3 }); this.shake(0.25); }); } boom(0.9, 0.9); break;
      case "kenshi": blackHole(fx, 3.2, (s) => ({ p: at(0, 0, 6), r: 1.7 * sm(s / 0.6) * cl((3.2 - s) * 3) })); this.pull = { p: g(t.x, t.z), r: 17, t: 2.8 }; for (let i = 0; i < 8; i++) hit(0.7 + i * 0.28, 0, 0, 3.4 + i * 0.3, 3, 0.4); do_(3.0, () => { shockwave(fx, at(0, 0), 7, 1.1, "#c8fff4"); }); boom(3.0, 1.6); hit(3.0, 0, 0, 12, 10, 2); break;
      case "shogun": sunBall(fx, 3.1, (s) => { const u = sm((s - 0.9) / 0.95); return { p: at(0, 0, 26 * (1 - u) + 2), r: (0.5 + 1.7 * sm(s / 0.9)) * (s > 1.85 ? 1 + (s - 1.85) * 2.6 : 1), k: s > 1.85 ? cl(1 - (s - 1.85) * 0.9) : 1 }; }, "#ff9a2a"); boom(1.85, 2.2); do_(1.85, () => { shockwave(fx, at(0, 0), 8, 1.3, "#ffb04a"); for (let i = 0; i < 10; i++) plume(fx, () => at(Math.cos(i) * 8, Math.sin(i * 1.7) * 7), { color: "#ff7a1a", core: "#ffe0a0", w: 1.2, h: 2.2, life: 1.5 }); }); hit(1.85, 0, 0, 15, 16, 2.2); break;
      case "ashigaru": for (const [x, z] of [[-8, 0], [0, 3], [8, 0], [0, -6]]) roots(fx, () => at(x, z), { n: 6, h: 2.2, r: 1.2, life: 2.8, grow: 0.5, squeeze: (s) => sm((s - 0.8) / 0.4) }); for (const [x, z] of [[-8, 0], [0, 3], [8, 0], [0, -6]]) { hit(0.45, x, z, 6.4, 6, 0.5); hit(1.1, x, z, 6.4, 7, 1.2); } boom(0.4, 0.8, "boomS"); boom(1.1, 0.9); break;
      case "sohei": giantHand(fx, 2.4, (s) => { const u = s < 0.8 ? 0 : cl((s - 0.8) / 0.16); return { p: at(0, 0, 17 * (1 - u * u) + 1.6), r: [Math.PI / 2, 0, 0], s: 3.6, curl: 0.03, k: s < 0.4 ? s * 2.5 : cl((2.4 - s) * 1.6) }; }, "#ffcf5a"); boom(0.96, 2.2); do_(0.96, () => { heave(fx, at(0, 0), 3, 2.6, "#6a5a40"); shockwave(fx, at(0, 0), 7, 1.1, "#ffcf5a"); }); hit(0.96, 0, 0, 13, 15, 2); break;
      case "wokou": ghostShip(fx, 3.0, (s) => ({ p: at(-26 + s * 18, 0, -0.4 + Math.sin(s * 5) * 0.4), ry: 0, rz: 0.06 * Math.sin(s * 4), s: 2.6, k: Math.min(cl(s * 3), cl((3.0 - s) * 2)) * 0.95 }), "#3fe0d0"); this.sfx("hornb", 0.7, 0.8); for (let i = 0; i < 12; i++) hit(0.5 + i * 0.18, -17 + i * 3.2, 0, 6.6, 8, 1.8); for (let i = 0; i < 6; i++) do_(0.5 + i * 0.35, () => { splash(fx, at(-16 + i * 6.3, 2, 1), "#3fe0d0", 2.2, 26); this.shake(0.3); }); break;
      case "buke": heavenBow(fx, 2.6, (s) => ({ p: L(from.clone().add(V(0, 9, -3))), look: at(0, 0), s: 3.2, pull: s < 0.9 ? sm(s / 0.9) : Math.max(0, 1 - (s - 0.9) * 9), k: cl(s * 4) * cl((2.6 - s) * 2), arrow: s < 0.9 }), "#cfe88a"); for (let i = 0; i < 26; i++) { const x = rnd(-13, 13), z = rnd(-10, 8); do_(0.9 + i * 0.05, () => lightArrow(fx, L(from.clone().add(V(rnd(-3, 3), 9, -3))), () => at(x, z, 0.5), 0.32, 1.3, "#e6ffa0")); hit(1.22 + i * 0.05, x, z, 4, 4); } boom(1.25, 0.9); break;
      case "bushi": for (let k = 0; k < 7; k++) for (const x of [-9, -3, 3, 9]) do_(k * 0.09 + Math.abs(x) * 0.012, () => iceBurst(fx, at(x + rnd(-1, 1), 8 - k * 3), { r: 0.7, h: 1.3, n: 7, life: 2.2 })); for (let k = 0; k < 7; k++) for (const x of [-8, 0, 8]) hit(0.1 + k * 0.09, x, 8 - k * 3, 5.2, 6, 0.4); boom(0.2, 0.7, "boomS"); boom(2.1, 1, "diss"); hit(2.1, 0, 0, 14, 8, 1.6); break;
      case "warrior": giantHand(fx, 2.8, (s) => { const u = 1 - Math.pow(1 - cl((s - 0.35) / 0.2), 3); return { p: at(0, 0, -9 + 13 * u - 14 * sm((s - 1.9) / 0.8)), r: [0, 0.5, 0], s: 3.4, curl: 1, k: 1 }; }, c, "lava"); do_(0.35, () => { heave(fx, at(0, 0), 3.4, 3.2, "#3a2420"); crackFloor(fx, at(0, 0, 0.12), 4.6, 3.2, c); shockwave(fx, at(0, 0), 7, 1, c); for (let i = 0; i < 9; i++) plume(fx, () => at(Math.cos(i * 0.7) * 7, Math.sin(i * 0.7) * 7), { color: c, core: "#ffb04a", w: 1.1, h: 2, life: 1.4 }); }); boom(0.38, 2.2); hit(0.38, 0, 0, 13, 15, 2.6); break;
      case "yamabushi": soulGate(fx, 3.4, (s) => ({ p: at(0, 9, 0), s: 2.6, open: sm((s - 0.3) / 0.5) * cl((3.4 - s) * 2) }), c); for (let k = 0; k < 4; k++) do_(0.6 + k * 0.5, () => souls(fx, 12, () => at(rnd(-3, 3), 8, rnd(2, 7)), () => at(rnd(-13, 13), rnd(-10, 5), 1), 0.5, c, 0.03, 1.4)); for (let i = 0; i < 16; i++) hit(1.0 + i * 0.13, rnd(-11, 11), rnd(-9, 5), 5, 5); boom(1.1, 0.9); break;
    }
  }
}
