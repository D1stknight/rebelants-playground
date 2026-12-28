// components/RebelGP/tracks.ts — the thirty circuits. A layout is a polygon with rounded corners (real straights, real
// corners), drawn from a seed, with hills, banked corners, bridges and jumps laid on its straights. Everything the race
// needs is an array along the centre line, one sample every 2 metres. Same seed, same circuit, for everybody.
import { TRACKS, type TrackMeta } from "../../lib/rgpConfig";

export const DS = 2, VERGE = 3.2;
export type JumpKind = "hop" | "big" | "mega";
export type Jump = { kind: JumpKind; s: number; len: number; h: number; gap: number; land: number };
export type FoeSpot = { kind: "husks" | "spider" | "warlord" | "colossus" | "boulder" | "geyser"; s: number; d: number; phase: number };
export type Track = {
  meta: TrackMeta; n: number; L: number; laps: number; w: number;
  x: Float32Array; y: Float32Array; z: Float32Array; tx: Float32Array; tz: Float32Array; k: Float32Array; bank: Float32Array; gap: Uint8Array; slope: Float32Array; base: Float32Array;
  jumps: Jump[]; pads: { s: number; d: number; w: number }[]; boxes: { s: number; d: number }[]; foes: FoeSpot[]; cross: number[]; size: number;
};
/** seed, corners, size in metres, in and out of the corners, hills, jumps, enemies, laps; eight = crosses itself on a bridge */
type Spec = { seed: number; c: number; r: number; wob: number; hill: number; jumps: JumpKind[]; foes: FoeSpot["kind"][]; laps: number; w?: number; eight?: boolean; sq?: number };
const S: Record<string, Spec> = {
  j1: { seed: 3, c: 6, r: 232, wob: 0.16, hill: 4, jumps: ["hop", "big"], foes: ["husks"], laps: 3, w: 19 },
  j2: { seed: 11, c: 7, r: 245, wob: 0.24, hill: 6, jumps: ["big", "hop"], foes: ["husks", "spider"], laps: 3, w: 18 },
  j3: { seed: 21, c: 8, r: 262, wob: 0.3, hill: 8, jumps: ["big", "big", "hop"], foes: ["spider", "husks", "husks"], laps: 3 },
  s1: { seed: 31, c: 7, r: 240, wob: 0.22, hill: 5, jumps: ["big", "hop"], foes: ["spider", "husks"], laps: 3 },
  s2: { seed: 42, c: 8, r: 255, wob: 0.3, hill: 6, jumps: ["big", "big"], foes: ["spider", "geyser", "husks"], laps: 3 },
  s3: { seed: 57, c: 6, r: 235, wob: 0.18, hill: 5, jumps: ["mega", "hop"], foes: ["spider", "spider", "geyser"], laps: 3, eight: true },
  f1: { seed: 61, c: 7, r: 255, wob: 0.2, hill: 7, jumps: ["big", "hop", "hop"], foes: ["warlord", "husks"], laps: 3, sq: 0.72 },
  f2: { seed: 73, c: 8, r: 262, wob: 0.28, hill: 8, jumps: ["big", "big"], foes: ["boulder", "warlord", "husks"], laps: 3 },
  f3: { seed: 88, c: 9, r: 285, wob: 0.3, hill: 10, jumps: ["mega", "big"], foes: ["colossus", "husks", "warlord"], laps: 3 },
  t1: { seed: 94, c: 7, r: 250, wob: 0.26, hill: 8, jumps: ["big", "hop"], foes: ["spider", "husks", "spider"], laps: 3 },
  t2: { seed: 103, c: 9, r: 280, wob: 0.32, hill: 9, jumps: ["big", "big", "hop"], foes: ["warlord", "spider", "husks"], laps: 3 },
  t3: { seed: 117, c: 6, r: 250, wob: 0.2, hill: 9, jumps: ["mega", "big"], foes: ["colossus", "spider", "husks"], laps: 3, eight: true },
  g1: { seed: 121, c: 7, r: 255, wob: 0.24, hill: 7, jumps: ["big", "hop", "hop"], foes: ["spider", "husks"], laps: 3, w: 19 },
  g2: { seed: 133, c: 8, r: 270, wob: 0.3, hill: 9, jumps: ["big", "big", "hop"], foes: ["boulder", "spider", "husks"], laps: 3 },
  g3: { seed: 149, c: 10, r: 300, wob: 0.3, hill: 11, jumps: ["mega", "big", "hop"], foes: ["spider", "warlord", "husks"], laps: 3 },
  h1: { seed: 151, c: 7, r: 255, wob: 0.24, hill: 5, jumps: ["big", "big"], foes: ["husks", "warlord"], laps: 3 },
  h2: { seed: 163, c: 8, r: 270, wob: 0.3, hill: 7, jumps: ["big", "big", "hop"], foes: ["geyser", "husks", "warlord"], laps: 3 },
  h3: { seed: 178, c: 7, r: 285, wob: 0.24, hill: 8, jumps: ["mega", "big"], foes: ["husks", "warlord", "geyser"], laps: 3 },
  w1: { seed: 181, c: 8, r: 265, wob: 0.28, hill: 12, jumps: ["big", "hop", "hop"], foes: ["husks", "boulder"], laps: 3 },
  w2: { seed: 193, c: 8, r: 275, wob: 0.32, hill: 15, jumps: ["big", "big"], foes: ["boulder", "boulder", "warlord"], laps: 3 },
  w3: { seed: 207, c: 7, r: 265, wob: 0.22, hill: 14, jumps: ["mega", "big"], foes: ["colossus", "husks", "boulder"], laps: 3, eight: true },
  k1: { seed: 211, c: 7, r: 270, wob: 0.26, hill: 12, jumps: ["big", "big", "hop"], foes: ["warlord", "husks"], laps: 3 },
  k2: { seed: 223, c: 9, r: 290, wob: 0.32, hill: 16, jumps: ["big", "big", "big"], foes: ["husks", "warlord", "spider"], laps: 3 },
  k3: { seed: 239, c: 8, r: 305, wob: 0.26, hill: 18, jumps: ["mega", "mega", "hop"], foes: ["colossus", "husks"], laps: 3 },
  v1: { seed: 241, c: 8, r: 270, wob: 0.28, hill: 12, jumps: ["big", "big", "hop"], foes: ["geyser", "husks", "geyser"], laps: 3 },
  v2: { seed: 257, c: 8, r: 290, wob: 0.3, hill: 14, jumps: ["mega", "big", "hop"], foes: ["boulder", "geyser", "warlord"], laps: 3 },
  v3: { seed: 117, c: 7, r: 262, wob: 0.24, hill: 14, jumps: ["mega", "big"], foes: ["colossus", "geyser", "boulder"], laps: 3, eight: true },
  c1: { seed: 271, c: 8, r: 270, wob: 0.28, hill: 8, jumps: ["big", "big", "hop"], foes: ["husks", "warlord", "husks"], laps: 3 },
  c2: { seed: 283, c: 9, r: 300, wob: 0.32, hill: 13, jumps: ["mega", "big", "big"], foes: ["warlord", "husks", "spider"], laps: 3 },
  c3: { seed: 293, c: 9, r: 312, wob: 0.24, hill: 14, jumps: ["mega", "mega", "big"], foes: ["colossus", "warlord", "husks", "spider"], laps: 3 },
};
export const JUMP: Record<JumpKind, { len: number; h: number; gap: number; land: number; need: number; pad: boolean }> = {
  hop: { len: 15, h: 1.9, gap: 0, land: 0, need: 100, pad: false }, big: { len: 30, h: 6, gap: 52, land: 44, need: 190, pad: true }, mega: { len: 44, h: 11, gap: 92, land: 64, need: 290, pad: true },
};
export function rng(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
type P = [number, number];

/** polygon with rounded corners, as evenly spaced points */
function outline(V: P[], rad: number[]): P[] {
  const n = V.length, out: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = V[(i - 1 + n) % n], b = V[i], c = V[(i + 1) % n]; let ux = a[0] - b[0], uy = a[1] - b[1], vx = c[0] - b[0], vy = c[1] - b[1]; const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy); ux /= lu; uy /= lu; vx /= lv; vy /= lv;
    const ang = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy))), t = Math.min(rad[i] / Math.tan(ang / 2), lu * 0.47, lv * 0.47), p: P = [b[0] + ux * t, b[1] + uy * t], q: P = [b[0] + vx * t, b[1] + vy * t], R = t * Math.tan(ang / 2);
    const hx = ux + vx, hy = uy + vy, hl = Math.hypot(hx, hy) || 1, m = R / Math.sin(ang / 2), ox = b[0] + (hx / hl) * m, oy = b[1] + (hy / hl) * m; const a0 = Math.atan2(p[1] - oy, p[0] - ox); let da = Math.atan2(q[1] - oy, q[0] - ox) - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const m2 = Math.max(2, Math.ceil(Math.abs(da) * R / 3)); for (let k = 0; k <= m2; k++) out.push([ox + Math.cos(a0 + (da * k) / m2) * R, oy + Math.sin(a0 + (da * k) / m2) * R]);
  }
  return out;
}
function even(P0: P[], ds: number): P[] { const n = P0.length, c = [0]; for (let i = 0; i < n; i++) c.push(c[i] + Math.hypot(P0[(i + 1) % n][0] - P0[i][0], P0[(i + 1) % n][1] - P0[i][1])); const L = c[n], m = Math.round(L / ds), out: P[] = []; let j = 0; for (let i = 0; i < m; i++) { const s = (i / m) * L; while (c[j + 1] < s) j++; const f = (s - c[j]) / (c[j + 1] - c[j] || 1), a = P0[j], b = P0[(j + 1) % n]; out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); } return out; }
const blur = (a: Float32Array, r: number, times = 1) => { const n = a.length; for (let t = 0; t < times; t++) { const b = a.slice(); let q = 0; for (let k = -r; k <= r; k++) q += b[(k + n) % n]; for (let i = 0; i < n; i++) { a[i] = q / (2 * r + 1); q += b[(i + r + 1) % n] - b[(i - r + n) % n]; } } return a; };

/** one try at a circuit; null when it is not good enough (too close to itself, no straight for its jumps) */
function draw(meta: TrackMeta, sp: Spec, seed: number, W: number): Track | null {
  const r = rng(seed * 7919 + 13); let V: P[] = [];
  if (sp.eight) { // two loops and a crossing in the middle
    const a = sp.r * 1.05, b = sp.r * 0.72, j = () => (r() - 0.5) * sp.r * 0.16; V = [[-a + j(), -b + j()], [-a * 0.42 + j(), -b * 1.06 + j()], [a * 0.42 + j(), b * 1.06 + j()], [a + j(), b + j()], [a * 1.12 + j(), j() * 0.5], [a + j(), -b + j()], [a * 0.42 + j(), -b * 1.06 + j()], [-a * 0.42 + j(), b * 1.06 + j()], [-a + j(), b + j()], [-a * 1.12 + j(), j() * 0.5]];
  } else { const lean = 0.62 + r() * 0.36, turn = r() * 6.283, odd = r() < 0.4; for (let i = 0; i < sp.c; i++) { const a = ((i + (r() - 0.5) * 0.5) / sp.c) * Math.PI * 2, rr = sp.r * (1 + sp.wob * ((odd ? i % 2 : r() < 0.42) ? -1.25 : 0.75) * (0.4 + r() * 1.1)), px = Math.cos(a) * rr * (1.6 - lean * 0.6), py = Math.sin(a) * rr * (sp.sq || lean); V.push([px * Math.cos(turn) - py * Math.sin(turn), px * Math.sin(turn) + py * Math.cos(turn)]); } }
  const rad = V.map(() => 34 + r() * r() * 60), pts = even(outline(V, rad), DS), n = pts.length; if (r() < 0.5) pts.reverse();
  const f = () => new Float32Array(n), x = f(), z = f(), tx = f(), tz = f(), k = f(); pts.forEach((p, i) => { x[i] = p[0]; z[i] = p[1]; }); blur(x, 3, 2); blur(z, 3, 2);
  for (let i = 0; i < n; i++) { const a = (i + 1) % n, b = (i - 1 + n) % n, l = Math.hypot(x[a] - x[b], z[a] - z[b]); tx[i] = (x[a] - x[b]) / l; tz[i] = (z[a] - z[b]) / l; }
  for (let i = 0; i < n; i++) { const a = (i + 2) % n, b = (i - 2 + n) % n; k[i] = (tx[b] * tz[a] - tz[b] * tx[a]) / (4 * DS); } blur(k, 4, 2);
  for (let i = 0; i < n; i++) if (Math.abs(k[i]) > 1 / 23) return null;
  const L = n * DS; if (L < 1050 || L > 2300) return null;
  // near itself? a crossing is allowed for an eight, and gets a bridge
  let cross: number[] = []; const near = W + 26;
  for (let i = 0; i < n; i += 4) for (let j = i + 40; j < n; j += 4) { const dj = Math.min(j - i, n - (j - i)); if (dj < 40) continue; const d = Math.hypot(x[i] - x[j], z[i] - z[j]); if (d < near) { if (!sp.eight) return null; if (!cross.length || d < cross[2]) cross = [i, j, d]; } }
  if (sp.eight && (!cross.length || cross[2] > 9 || Math.abs(tx[cross[0]] * tx[cross[1]] + tz[cross[0]] * tz[cross[1]]) > 0.72)) return null;
  // straights, longest first (gentle bends count: in the air a car follows the road)
  const free = new Uint8Array(n).fill(1); if (cross.length) for (const c of [cross[0], cross[1]]) for (let q = -28; q <= 28; q++) free[(c + q + n) % n] = 0;
  const runs = () => { const out: { i: number; m: number }[] = []; let st = -1; for (let i = 0; i < n; i++) if (Math.abs(k[i]) > 1 / 130 || !free[i]) { st = i; break; } if (st < 0) st = 0; let c = 0; for (let q = 1; q <= n; q++) { const i = (st + q) % n, ok = Math.abs(k[i]) < 1 / 130 && !!free[i] && q < n; if (ok) c++; else { if (c > 10) out.push({ i: (i - c + n) % n, m: c }); c = 0; } } return out.sort((a, b) => b.m - a.m); };
  const jumps: Jump[] = [], order = [...sp.jumps].sort((a, b) => JUMP[b].need - JUMP[a].need);
  const place = (kind: JumpKind) => { const J = JUMP[kind], R = runs()[0]; if (!R || R.m * DS < J.need) return false; const slack = R.m * DS - J.need, at = (R.i + Math.round((slack * 0.45) / DS) + Math.round((J.len + 8) / DS)) % n; jumps.push({ kind, s: at * DS, len: J.len, h: J.h, gap: J.gap, land: J.land }); const a = Math.round((J.len + 30) / DS), b = Math.round((J.gap * 1.9 + J.land + 24) / DS); for (let q = -a; q < b; q++) free[(at + q + n) % n] = 0; return true; };
  // the start needs its own straight, kept first when the jumps are small
  for (const j of order) if (!place(j)) return null;
  const st = runs()[0]; if (!st || st.m * DS < 86) return null; const S0 = (st.i + Math.round(66 / DS)) % n;
  // hills: a few slow waves, flat at the start, and a bridge where it crosses
  const base = f(); const H = [1, 2, 3].map((q) => ({ q, a: (sp.hill * (0.5 + r() * 0.6)) / q ** 0.75, p: r() * 6.283 })); for (let i = 0; i < n; i++) for (const h of H) base[i] += Math.sin((i / n) * 6.283 * h.q + h.p) * h.a;
  if (cross.length) { const [a, b] = cross, up = base[a] > base[b] ? a : b, dn = up === a ? b : a, lift = 10.5 - (base[up] - base[dn]); for (let i = 0; i < n; i++) for (const [c, g] of [[up, 1], [dn, 0]] as [number, number][]) { if (!g) continue; const q = Math.min((i - c + n) % n, (c - i + n) % n) * DS; if (q < 110) { const u = Math.max(0, 1 - Math.max(0, q - 16) / 94); base[i] += lift * u * u * (3 - 2 * u); } } }
  { const b0 = base[S0]; for (let i = 0; i < n; i++) { const q = Math.min((i - S0 + n) % n, (S0 - i + n) % n) * DS; if (q < 90) { const u = Math.max(0, 1 - Math.max(0, q - 40) / 50); base[i] += (b0 - base[i]) * u * u * (3 - 2 * u); } } } blur(base, 8, 2);
  // turn the arrays so that the start line is sample 0
  const roll = (a: Float32Array) => { const b = a.slice(); for (let i = 0; i < n; i++) a[i] = b[(i + S0) % n]; }; [x, z, tx, tz, k, base].forEach(roll); jumps.forEach((j) => (j.s = (j.s - S0 * DS + L) % L)); jumps.sort((a, b) => a.s - b.s); cross = cross.slice(0, 2).map((c) => (c - S0 + n) % n);
  for (let i = 0; i < n; i++) base[i] += 60; // everything above 0: the sparks treat 0 as the floor
  const y = base.slice(), gap = new Uint8Array(n), bank = f(), slope = f();
  for (const j of jumps) { const i0 = Math.round(j.s / DS), a = Math.round(j.len / DS), g = Math.round(j.gap / DS), l = Math.round(j.land / DS); for (let q = 0; q <= a; q++) { const u = q / a; y[(i0 - a + q + n) % n] += j.h * u * u; } for (let q = 1; q < g; q++) gap[(i0 + q) % n] = 1; for (let q = 0; q < l; q++) { const u = 1 - q / l; y[(i0 + Math.max(1, g) + q) % n] += j.h * 0.62 * u * u * (3 - 2 * u); } }
  for (let i = 0; i < n; i++) bank[i] = Math.max(-0.24, Math.min(0.24, k[i] * 9)); blur(bank, 7, 2);
  for (let i = 0; i < n; i++) { const lip = jumps.some((j) => Math.round(j.s / DS) === i); slope[i] = lip ? (y[i] - y[(i - 1 + n) % n]) / DS : (y[(i + 1) % n] - y[(i - 1 + n) % n]) / (2 * DS); } for (const j of jumps) { const i1 = (Math.round(j.s / DS) + 1) % n; slope[i1] = 0; if (j.gap) { const e = Math.round((j.s + j.gap) / DS) % n; slope[e] = (y[(e + 1) % n] - y[e]) / DS; } }
  // pads: the whole road before a gap, so nobody comes up short by bad luck, and one or two on the way
  const pads: Track["pads"] = [], boxes: Track["boxes"] = [], foes: FoeSpot[] = [], busy: [number, number][] = [[L - 70, L + 60]];
  for (const j of jumps) { const m = j.gap * 1.9 + j.land; busy.push([j.s - j.len - 34, j.s + (j.gap ? m : 60)]); if (JUMP[j.kind].pad) pads.push({ s: (j.s - j.len - 14 + L) % L, d: 0, w: W }); }
  const clear = (s: number, m: number) => !busy.some(([a, b]) => [s, s + L, s - L].some((q) => q > a - m && q < b + m));
  const spot = (m: number, bend = 1 / 45) => { for (let q = 0; q < 60; q++) { const s = r() * L; if (clear(s, m) && Math.abs(k[Math.floor(s / DS)]) < bend) { busy.push([s - m, s + m]); return s; } } return -1; };
  for (const kind of sp.foes) { const s = spot(26, 1 / 60); if (s >= 0) foes.push({ kind, s, d: (r() - 0.5) * W * 0.4, phase: r() }); }
  const rows = Math.max(3, Math.round(L / 380)); for (let q = 0; q < rows; q++) { const s = spot(16); if (s >= 0) for (const d of [-0.6, -0.2, 0.2, 0.6]) boxes.push({ s, d: d * W * 0.5 }); }
  for (let q = 0; q < 2; q++) { const s = spot(18); if (s >= 0) pads.push({ s, d: (r() < 0.5 ? -1 : 1) * W * 0.24, w: 4.6 }); }
  if (foes.length < sp.foes.length || boxes.length < 12) return null;
  return { meta, n, L, laps: L > 1750 ? 2 : sp.laps, w: W, x, y, z, tx, tz, k, bank, gap, slope, base, jumps, pads, boxes, foes, cross, size: Math.max(...Array.from(x, Math.abs), ...Array.from(z, Math.abs)) };
}
const cache: Record<string, Track> = {};
export function makeTrack(id: string): Track {
  if (cache[id]) return cache[id]; const meta = TRACKS.find((t) => t.id === id) || TRACKS[0], sp = S[meta.id], W = sp.w || 17;
  for (let grow = 0; grow < 40; grow++) for (let q = 0; q < 60; q++) { const t = draw(meta, { ...sp, r: sp.r * (1 + grow * 0.03) }, sp.seed + q * 1000 + grow * 77777, W); if (t) return (cache[id] = t); }
  throw new Error("no circuit for " + id);
}
/** the road at (s, d): place, and its height with the banking */
export function roadAt(t: Track, s: number, d: number, out: { x: number; y: number; z: number; i: number; f: number }) {
  const q = (((s % t.L) + t.L) % t.L) / DS, i = Math.floor(q) % t.n, j = (i + 1) % t.n, f = q - Math.floor(q), l = (a: Float32Array) => a[i] + (a[j] - a[i]) * f, tx = l(t.tx), tz = l(t.tz);
  out.x = l(t.x) - tz * d; out.z = l(t.z) + tx * d; out.y = (Math.abs(t.y[j] - t.y[i]) > 1.2 ? t.y[i] : l(t.y)) - l(t.bank) * d; out.i = i; out.f = f; return out;
}
/** small picture of the circuit for menus and the map: path in a 100 x 100 box */
export function mapOf(t: Track) { const m = t.size * 1.06, at = (s: number) => { const i = Math.floor((((s % t.L) + t.L) % t.L) / DS) % t.n; return [50 + (t.x[i] / m) * 50, 50 + (t.z[i] / m) * 50] as [number, number]; }; let d = ""; for (let i = 0; i < t.n; i += 4) { const p = at(i * DS); d += (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); } return { d: d + "Z", at }; }
