// components/RebelGP/sim.ts — the race itself, without any picture: 60 steps a second, everything measured along the road
// (s = metres from the start line, d = metres right of the middle), so no car can ever go through a barrier.
// Eight cars, slides that charge a turbo, jumps with real flight, boxes, a mythic power per faction, and enemies on the road.
import { CHASSIS, GP_POWER, GP_RACERS, ITEM_TABLE, RONIN, type ChassisId, type ItemId } from "../../lib/rgpConfig";
import { DS, VERGE, roadAt, rng, type FoeSpot, type Track } from "./tracks";

export type Input = { left: boolean; right: boolean; accel: boolean; brake: boolean; drift: boolean; item: boolean; power: boolean; /** a stick steers by as much as it is pushed, -1 to 1 */ axis?: number; /** steered with a stick: it says where the car points, let go and the car straightens by itself */ stick?: boolean };
/** steering with a stick: how far the nose turns at a full push (radians; and in a slide), how quickly it gets there, how much of a bend the car takes by itself */
export const STICK = { lean: 0.5, slide: 0.2, push: 0.4, quick: 5, bend: 0.62, slideBend: 0.8 };
export type Racer = { faction: string; chassis: ChassisId; ai: boolean; name: string };
export type Kart = Racer & {
  id: number; s: number; d: number; v: number; psi: number; phi: number; steer: number; lap: number; prog: number; rank: number;
  y: number; vy: number; air: boolean; airT: number; trick: number; tricked: boolean; squash: number;
  drift: 0 | 1 | -1; driftT: number; tier: number; boost: number; spin: number; blind: number; shield: number; safe: number; fall: number; back: number; draft: number;
  item: ItemId | null; roll: number; itemCd: number; power: number; castCd: number; finished: boolean; time: number; lapAt: number; last: number; best: number;
  lane: number; skill: number; noise: number; prevI: boolean; prevP: boolean; prevD: boolean; tumble: number; cheer: number; x: number; z: number; wy: number; hit: string; bump: number;
};
export type Shot = { id: number; kind: "shell" | "wasp" | "wrath"; s: number; d: number; v: number; dv: number; life: number; owner: number; target: number; laps: number };
export type Drop = { id: number; s: number; d: number; life: number; owner: number };
export type Cast = { id: number; faction: string; by: number; target: number; t: number; hitAt: number; s: number; d: number; done: boolean };
export type Foe = FoeSpot & { id: number; x: number; t: number; hot: boolean; warn: number; men: { ds: number; dd: number; down: number; vx: number; vs: number; dir: number }[]; down: number };
/** something happened: the picture and the sound pick it up */
export type Ev = { k: "hit" | "bump" | "wall" | "land" | "jump" | "trick" | "turbo" | "pad" | "box" | "item" | "use" | "cast" | "strike" | "block" | "fall" | "lap" | "count" | "go" | "finish" | "pass" | "husk" | "stomp" | "boom" | "ready" | "hop" | "swing"; id: number; s: number; d: number; n?: number; by?: string };
export type State = "intro" | "count" | "race" | "end";
export const TOP = 52, G = 25, POWER_REACH = 190;
const cl = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), R = { x: 0, y: 0, z: 0, i: 0, f: 0 };
const NAMES = ["Mandible", "Thorax", "Chitin", "Antenna", "Forager", "Nectar", "Tunnel", "Larva", "Resin", "Amber"];
export const STATS = (f: string, c: ChassisId) => { const h = CHASSIS.find((x) => x.id === c)!, ro = f === "ronin"; return { top: h.top * (ro ? RONIN.top : 1), accel: h.accel * (ro ? RONIN.accel : 1), handling: h.handling, weight: h.weight, slide: c === "drone" ? 1.3 : 1 }; };

export class Sim {
  t = 0; raceT = 0; state: State = "intro"; stT = 0; lights = 0; hold: number; karts: Kart[] = []; me: Kart; shots: Shot[] = []; drops: Drop[] = []; casts: Cast[] = []; foes: Foe[] = [];
  boxT: number[]; ev: Ev[] = []; input: Input = { left: false, right: false, accel: false, brake: false, drift: false, item: false, power: false }; auto = false; rnd: () => number; nid = 1; done = 0; lastCastAtMe = -20; tr: Track; introLen: number; fastest = 0;
  constructor(tr: Track, me: { faction: string; chassis: ChassisId; name?: string }, seed = Math.floor(Math.random() * 1e9), introLen = 3.2) {
    this.tr = tr; this.rnd = rng(seed); this.hold = this.rnd() * 0.7; this.introLen = introLen; this.boxT = tr.boxes.map(() => 0);
    const all = ["ashigaru", "ronin", "samurai", "bushi", "warrior", "shogun", "buke", "kenshi", "wokou", "sohei", "yamabushi"].filter((f) => f !== me.faction).sort(() => this.rnd() - 0.5), cs: ChassisId[] = ["scout", "soldier", "tank", "drone", "royal", "knight"].sort(() => this.rnd() - 0.5) as ChassisId[], nm = [...NAMES].sort(() => this.rnd() - 0.5);
    const list: Racer[] = Array.from({ length: GP_RACERS - 1 }, (_, i) => ({ faction: all[i], chassis: cs[i % 6], ai: true, name: nm[i] })); list.push({ faction: me.faction, chassis: me.chassis, ai: false, name: "YOU" });
    this.karts = list.map((r, i) => ({ ...r, id: i, s: tr.L - 9 - Math.floor(i / 2) * 9 - (i % 2) * 4, d: (i % 2 ? 1 : -1) * tr.w * 0.2, v: 0, psi: 0, phi: 0, steer: 0, lap: -1, prog: 0, rank: i + 1, y: 0, vy: 0, air: false, airT: 0, trick: 0, tricked: false, squash: 0, drift: 0, driftT: 0, tier: 0, boost: 0, spin: 0, blind: 0, shield: 0, safe: 0, fall: 0, back: 0, draft: 0, item: null, roll: 0, itemCd: 0, power: 0.25, castCd: 6, finished: false, time: 0, lapAt: 0, last: 0, best: 0, lane: (this.rnd() - 0.5) * 1.1, skill: 0, noise: this.rnd() * 10, prevI: false, prevP: false, prevD: false, tumble: 0, cheer: 0, x: 0, z: 0, wy: 0, hit: "", bump: 0 }));
    // the harder the circuit, the better the seven; they are never all equally good
    const base = 0.915 + (tr.meta.diff / 15.5) * 0.06; this.karts.forEach((k, i) => { k.skill = base + 0.05 * (1 - i / 6) + (this.rnd() - 0.5) * 0.02; });
    this.me = this.karts[7]; this.me.skill = 0.97; for (const k of this.karts) { k.prog = -tr.L + k.s; this.ground(k); k.y = k.wy; }
    this.foes = tr.foes.map((f, i) => ({ ...f, id: i, x: f.d, t: f.phase * 5, hot: false, warn: 0, down: 0, men: f.kind === "husks" ? Array.from({ length: 6 }, (_, q) => ({ ds: (Math.floor(q / 3) - 0.5) * 7 + (this.rnd() - 0.5) * 3, dd: ((q % 3) - 1) * tr.w * 0.27 + (this.rnd() - 0.5) * 1.6, down: 0, vx: 0, vs: 0, dir: this.rnd() * 6.28 })) : [] }));
  }
  say(k: Ev["k"], id: number, s: number, d: number, n?: number, by?: string) { this.ev.push({ k, id, s, d, n, by }); }
  /** road height under a car; false over a gap */
  ground(k: Kart) { roadAt(this.tr, k.s, k.d, R); k.x = R.x; k.z = R.z; k.wy = R.y; return !this.tr.gap[R.i]; }
  gapTo(a: number, b: number) { const L = this.tr.L; let q = (b - a) % L; if (q > L / 2) q -= L; if (q < -L / 2) q += L; return q; }

  step(dt: number) {
    this.t += dt; this.stT += dt;
    if (this.state === "intro" && this.stT > this.introLen) { this.state = "count"; this.stT = 0; }
    if (this.state === "count") { const n = Math.min(5, Math.floor(this.stT / 0.55)); if (n !== this.lights) { this.lights = n; this.say("count", -1, 0, 0, n); } if (this.stT > 3.1 + this.hold) { this.state = "race"; this.stT = 0; this.say("go", -1, 0, 0); for (const k of this.karts) if (k.ai) k.v = 4 + this.rnd() * 4; } }
    const on = this.state === "race" || this.state === "end"; if (on) this.raceT += dt;
    for (const k of this.karts) this.drive(k, dt, on);
    if (on) { this.touch(); this.shoot(dt); this.magic(dt); this.enemies(dt); for (let i = 0; i < this.boxT.length; i++) if (this.boxT[i] > 0) this.boxT[i] -= dt; }
    const was = this.me.rank, o = [...this.karts].sort((a, b) => (b.finished ? 1e9 - b.time : b.prog) - (a.finished ? 1e9 - a.time : a.prog)); o.forEach((k, i) => (k.rank = i + 1));
    if (on && this.me.rank < was && !this.me.finished && this.raceT > 4) { this.me.power = Math.min(1, this.me.power + 0.07); this.say("pass", 7, this.me.s, this.me.d); }
  }

  drive(k: Kart, dt: number, on: boolean) {
    const tr = this.tr, st = STATS(k.faction, k.chassis), L = tr.L, max = tr.w / 2 + VERGE - 1.1;
    for (const q of ["safe", "blind", "shield", "itemCd", "castCd", "cheer", "bump"] as const) if (k[q] > 0) k[q] = Math.max(0, k[q] - dt); k.squash *= Math.exp(-9 * dt);
    if (k.back > 0) { // set down on the road again after a fall
      k.back -= dt; k.v = 0; if (k.back <= 0) { k.safe = 1.6; k.v = TOP * 0.55; k.air = false; k.vy = 0; k.psi = k.phi = 0; } return; }
    const ok0 = this.ground(k), kap = tr.k[R.i], raw: Input = on && !k.finished ? (k.ai || this.auto ? this.think(k, dt) : this.input) : k.finished ? this.think(k, dt) : { ...this.input, left: false, right: false, accel: false, brake: false, drift: false, item: false, power: false, axis: 0 };
    const want = raw.axis || (raw.right ? 1 : 0) - (raw.left ? 1 : 0); k.steer += (want - k.steer) * Math.min(1, dt * (raw.stick ? 11 : Math.abs(want) > 0.5 ? 7 : 10));
    // slipstream: close behind somebody, a little faster
    let tow = 0; if (k.v > TOP * 0.6) for (const o of this.karts) if (o !== k) { const g = this.gapTo(k.s, o.s); if (g > 5 && g < 30 && Math.abs(o.d - k.d) < 2) tow = 1; } k.draft += (tow - k.draft) * Math.min(1, dt * 1.6);
    const off = Math.abs(k.d) > tr.w / 2 + 0.3 && !k.air, rub = k.ai ? k.skill * this.band(k) : this.auto ? k.skill : 1, top = TOP * st.top * rub * (off && k.boost <= 0 ? 0.66 : 1) * (1 + 0.045 * k.draft) * (k.finished ? 0.75 : 1) * (k.blind > 0 ? 0.86 : 1);
    if (k.spin > 0) { k.spin -= dt; k.tumble += dt * 11 * cl(k.spin * 2.2, 0.35, 1); k.v = Math.max(8, k.v - k.v * 1.5 * dt); k.drift = 0; k.steer *= 0.9; if (k.spin <= 0) { k.spin = 0; k.tumble = 0; k.safe = Math.max(k.safe, 1.3); } }
    else {
      if (k.boost > 0) { k.boost -= dt; k.v += (Math.max(k.v, top * 1.32) - k.v) * Math.min(1, dt * 5); }
      if (raw.accel) { const q = 1 - cl(k.v / top, 0, 1); if (k.v < top) k.v += (7 + 26 * q) * st.accel * dt; } else if (!raw.brake) k.v -= Math.min(k.v, 9 * dt);
      if (raw.brake && !k.air) k.v = Math.max(on ? -7 : 0, k.v - (k.v > 0 ? 46 : 14) * dt); if (k.v > top && k.boost <= 0) k.v -= Math.min(k.v - top, (off ? 34 : 13) * dt);
      if (!k.air) { const sl = tr.slope[R.i]; if (Math.abs(sl) < 0.6) k.v -= sl * 7 * dt; }
    }
    // slides: press while turning, hold through the corner, let go for a turbo
    const press = raw.drift && !k.prevD; k.prevD = raw.drift;
    if (press && !k.air && !k.drift && Math.abs(want) > 0.2 && k.v > 20 && k.spin <= 0) { k.drift = want > 0 ? 1 : -1; k.driftT = 0; k.tier = 0; this.say("hop", k.id, k.s, k.d); }
    if (press && k.air && !k.tricked && k.airT > 0.12 && k.spin <= 0) { k.tricked = true; k.trick = 0.001; this.say("trick", k.id, k.s, k.d); }
    if (k.trick) k.trick = Math.min(1, k.trick + dt / 0.75);
    if (k.drift) {
      if (!raw.drift || k.v < 15) { if (k.tier) { k.boost = Math.max(k.boost, k.tier === 2 ? 1.15 : 0.65); this.say("turbo", k.id, k.s, k.d, k.tier); } k.drift = 0; k.driftT = 0; k.tier = 0; }
      else if (!k.air) { k.driftT += dt * st.slide * (0.75 + 0.5 * cl(k.steer * k.drift, 0, 1)); const n = k.driftT > 1.75 ? 2 : k.driftT > 0.8 ? 1 : 0; if (n > k.tier) { k.tier = n; this.say("ready", k.id, k.s, k.d, n); } k.power = Math.min(1, k.power + dt * 0.055); }
    }
    // turning: the nose first, then the car follows as well as its tyres allow
    const fast = cl(k.v / TOP, 0, 1.4), bite = cl(k.v / 9, -1, 1), most = (k.drift ? 1.5 : 1.66 - 0.36 * fast) * st.handling * bite * (k.air ? 0.28 : 1) * (k.spin > 0 ? 0 : 1), free = (k.drift ? k.drift * 0.92 + k.steer * 0.62 : k.steer) * most;
    const ds = (k.v * Math.cos(k.phi) * dt) / Math.max(0.35, 1 - kap * k.d), turn = kap * ds; let yaw = free; if (raw.stick && !k.air && k.spin <= 0) { const to = k.drift ? k.drift * STICK.slide + k.steer * STICK.push : k.steer * STICK.lean; yaw = cl((to - k.psi) * STICK.quick + (turn / dt) * (k.drift ? STICK.slideBend : STICK.bend), -Math.abs(most) * (k.drift ? 1.54 : 1), Math.abs(most) * (k.drift ? 1.54 : 1)); } k.psi += yaw * dt; if (!k.air) { k.psi -= turn; k.phi -= turn; }
    k.phi += (k.psi - k.phi) * Math.min(1, dt * (k.drift ? 3.6 : off ? 5 : 9.5)); if (k.spin > 0) { k.psi *= Math.exp(-2 * dt); k.phi *= Math.exp(-2 * dt); }
    // no driving the wrong way: past a right angle the nose is brought round
    k.psi = cl(k.psi, -1.25, 1.25); k.phi = cl(k.phi, -1.2, 1.2); if (!k.drift && Math.abs(k.phi - k.psi) > 0.12) k.v -= Math.min(k.v, 5 * dt);
    const s0 = k.s; k.s += ds; k.d += k.v * Math.sin(k.phi) * dt; if (k.d > max || k.d < -max) { const side = Math.sign(k.d), into = Math.abs(Math.sin(k.phi) * k.v); k.d = side * max; if (Math.sign(k.phi) === side) { if (into > 5) { this.say("wall", k.id, k.s, k.d, into); k.v *= 1 - cl(into / 70, 0.04, 0.4); k.bump = 0.3; } k.phi *= -0.25; k.psi *= 0.35; } }
    if (k.s >= L) { k.s -= L; this.line(k); } else if (k.s < 0) { k.s += L; k.lap--; } k.prog = k.lap * L + k.s;
    // up and down: a car leaves the road where the road falls away under it
    const ok = this.ground(k), g0 = k.y;
    if (!k.air) { const sl = tr.slope[Math.floor(s0 / DS) % tr.n], rise = sl * k.v * Math.cos(k.phi), drop = g0 - k.wy; if (!ok || drop > 0.8) { k.air = true; k.airT = 0; k.vy = Math.max(3.5, Math.min(26, rise * 0.92)); k.tricked = false; k.trick = 0; k.y = g0 + k.vy * dt; if (k.vy > 5) this.say("jump", k.id, k.s, k.d, k.vy); } else k.y = k.wy; void ok0; }
    else {
      k.airT += dt; k.vy -= G * dt; k.y += k.vy * dt; k.power = Math.min(1, k.power + dt * 0.05);
      if (ok && k.y <= k.wy && (k.y > k.wy - 2.4 || k.airT < 0.05)) { const im = -k.vy; k.air = false; k.y = k.wy; k.squash = cl(im / 22, 0.1, 1); this.say("land", k.id, k.s, k.d, im); if (k.tricked && k.trick >= 0.55) { k.boost = Math.max(k.boost, 0.95); k.power = Math.min(1, k.power + 0.16); this.say("turbo", k.id, k.s, k.d, 2); } k.trick = 0; k.tricked = false; }
      else if (k.y < Math.min(k.wy, tr.base[R.i]) - 9) { this.say("fall", k.id, k.s, k.d); const j = tr.jumps.find((q) => q.gap && this.gapTo(q.s, k.s) > -4 && this.gapTo(q.s, k.s) < q.gap + 30); if (j) { const to = (j.s + j.gap + 6) % L; if (to < k.s - L / 2) this.line(k); k.s = to; } k.prog = k.lap * L + k.s; k.d = 0; k.back = 1.1; k.air = false; k.trick = 0; k.boost = 0; k.spin = 0; this.ground(k); k.y = k.wy; return; }
    }
    if (!k.air) for (const p of tr.pads) { const g = this.gapTo(p.s, k.s); if (g > -3 && g < 5 && Math.abs(k.d - p.d) < p.w / 2 + 1 && k.spin <= 0) { if (k.boost < 0.8) this.say("pad", k.id, k.s, k.d); k.boost = Math.max(k.boost, p.w > 8 ? 1.3 : 0.95); k.v = Math.max(k.v, TOP * (p.w > 8 ? 1.05 : 0.95)); } }
    if (!on) return;
    k.power = Math.min(1, k.power + dt * (k.ai ? 0.007 + k.draft * 0.02 : 0.0135 + k.draft * 0.05));
    if (!k.air && !k.item && k.roll <= 0 && !k.finished) for (let i = 0; i < tr.boxes.length; i++) if (this.boxT[i] <= 0 && Math.abs(this.gapTo(tr.boxes[i].s, k.s)) < 2.4 && Math.abs(tr.boxes[i].d - k.d) < 1.75) { this.boxT[i] = 3.5; k.roll = 0.9; k.power = Math.min(1, k.power + 0.05); this.say("box", k.id, tr.boxes[i].s, tr.boxes[i].d); break; }
    if (k.roll > 0) { k.roll -= dt; if (k.roll <= 0) { k.item = this.deal(k); this.say("item", k.id, k.s, k.d); } }
    if (raw.item && !k.prevI && k.item && k.spin <= 0) this.use(k); k.prevI = raw.item;
    if (raw.power && !k.prevP && k.power >= 1 && k.spin <= 0 && !k.finished) this.cast(k); k.prevP = raw.power;
    for (const p of this.drops) if (!k.air && p.life > 0 && k.safe <= 0 && Math.abs(this.gapTo(p.s, k.s)) < 2.2 && Math.abs(p.d - k.d) < 1.8 && !(p.owner === k.id && p.life > 24)) { p.life = 0; this.hurt(k, 0.9, "slick", p.owner); }
  }
  /** over the start line */
  line(k: Kart) {
    k.lap++; if (k.lap <= 0) { k.lapAt = this.raceT; return; } const t = this.raceT - k.lapAt; k.lapAt = this.raceT; k.last = t; if (!k.best || t < k.best) k.best = t; if (!this.fastest || t < this.fastest) this.fastest = t;
    if (k.lap >= this.tr.laps && !k.finished) { k.finished = true; k.time = this.raceT; this.done++; k.cheer = 99; k.drift = 0; if (k === this.me) { const o = this.karts.filter((q) => q.finished).length; k.rank = o; this.state = "end"; this.stT = 0; this.say("finish", k.id, 0, 0, o); } } else if (k === this.me) this.say("lap", k.id, 0, 0, k.lap + 1);
  }
  /** the ones behind you push, the ones far ahead wait a little */
  band(k: Kart) { const g = this.me.prog - k.prog; return 1 + cl(g / 900, -0.05, 0.075); }
  deal(k: Kart): ItemId { const T = Object.entries(ITEM_TABLE[k.rank]).filter(([i]) => !(k.faction === "ronin" && i === "shield")); let q = this.rnd() * T.reduce((a, [, w]) => a + (w || 0), 0); for (const [i, w] of T) { q -= w || 0; if (q <= 0) return i as ItemId; } return "nectar"; }

  hurt(k: Kart, sec: number, how: string, by = -1) {
    if (k.safe > 0 || k.back > 0 || k.finished || k.spin > 0) return false; if (k.shield > 0) { k.shield = 0; k.safe = 0.8; this.say("block", k.id, k.s, k.d); return false; }
    if (how === "spore") { k.blind = 2.6; this.say("hit", k.id, k.s, k.d, 0, how); return true; }
    k.spin = sec * (k.faction === "ronin" ? RONIN.spin : 1); k.drift = 0; k.tier = 0; k.boost = 0; k.v *= 0.55; k.hit = how; k.tumble = 0.01; this.say("hit", k.id, k.s, k.d, sec, how); if (by >= 0 && by !== k.id) this.karts[by].cheer = 1.3; return true;
  }
  use(k: Kart) {
    const it = k.item!; k.item = null; k.itemCd = 1.4; this.say("use", k.id, k.s, k.d, 0, it); const shot = (kind: Shot["kind"], v: number, life: number, target: number) => this.shots.push({ id: this.nid++, kind, s: (k.s + 4) % this.tr.L, d: k.d, v, dv: kind === "shell" ? Math.sin(k.phi) * v : 0, life, owner: k.id, target, laps: 0 });
    if (it === "slick") this.drops.push({ id: this.nid++, s: (k.s - 5 + this.tr.L) % this.tr.L, d: k.d, life: 25, owner: k.id });
    else if (it === "shell") shot("shell", 98, 4, -1); else if (it === "wasp") { const a = this.ahead(k); shot("wasp", 88, 7, a ? a.id : -1); }
    else if (it === "wrath") { const f = this.karts.find((q) => q.rank === (k.rank === 1 ? 2 : 1))!; shot("wrath", 125, 12, f.id); }
    else if (it === "spore") { for (const o of this.karts) if (o !== k && Math.abs(this.gapTo(k.s, o.s)) < 45) this.hurt(o, 0, "spore", k.id); }
    else if (it === "nectar") { k.boost = 1.7; this.say("turbo", k.id, k.s, k.d, 2); } else k.shield = 12;
  }
  ahead(k: Kart) { return this.karts.filter((o) => o !== k && !o.finished && o.prog > k.prog).sort((a, b) => a.prog - b.prog)[0]; }
  /** who the power would hit: the racer in front, or when you lead the one behind you */
  mark(k: Kart) { const a = this.ahead(k); if (a && a.prog - k.prog < POWER_REACH) return a; const b = this.karts.filter((o) => o !== k && !o.finished && o.prog < k.prog).sort((x, y) => y.prog - x.prog)[0]; if (!a && b && k.prog - b.prog < 90) return b; return null; }
  cast(k: Kart) { const m = this.mark(k); if (!m) { if (!k.ai) this.say("block", -2, k.s, k.d); return; } k.power = 0; k.castCd = 12; k.boost = Math.max(k.boost, 1.5); k.cheer = 1.1; if (m === this.me) this.lastCastAtMe = this.t; this.casts.push({ id: this.nid++, faction: k.faction, by: k.id, target: m.id, t: 0, hitAt: 0.95, s: m.s, d: m.d, done: false }); this.say("cast", k.id, k.s, k.d, m.id, GP_POWER[k.faction].name); }
  magic(dt: number) {
    for (const c of this.casts) { c.t += dt; const m = this.karts[c.target]; if (!c.done) { c.s = m.s; c.d = m.d; if (c.t >= c.hitAt) { c.done = true; this.say("strike", m.id, c.s, c.d, c.by, c.faction); for (const o of this.karts) if (o.id !== c.by && Math.abs(this.gapTo(c.s, o.s)) < (o === m ? 99 : 8) && Math.abs(o.d - c.d) < 7) this.hurt(o, 1.25, "power", c.by); } } }
    this.casts = this.casts.filter((c) => c.t < 4);
  }
  shoot(dt: number) {
    const tr = this.tr; for (const p of this.shots) {
      p.life -= dt; if (p.kind !== "shell" && p.target >= 0) { const m = this.karts[p.target]; p.d += cl(m.d - p.d, -14 * dt, 14 * dt); if (m.finished) p.life = Math.min(p.life, 0.5); } p.d += p.dv * dt; const e = tr.w / 2 + 1; if (Math.abs(p.d) > e) { p.d = Math.sign(p.d) * e; p.dv *= -1; if (p.kind === "shell") this.say("bump", -1, p.s, p.d); } p.s = (p.s + p.v * dt) % tr.L;
      for (const k of this.karts) if (!(k.id === p.owner && p.life > (p.kind === "wrath" ? -1 : 3)) && Math.abs(this.gapTo(p.s, k.s)) < 3 && Math.abs(k.d - p.d) < 2 && (p.kind !== "shell" || k.y - k.wy < 3) && (p.kind !== "wrath" || k.id === p.target) && k.back <= 0) { this.hurt(k, p.kind === "wrath" ? 1.5 : 1.05, p.kind, p.owner); this.say("boom", k.id, p.s, p.d); p.life = 0; break; }
    }
    this.shots = this.shots.filter((p) => p.life > 0); for (const q of this.drops) q.life -= dt; this.drops = this.drops.filter((q) => q.life > 0);
  }
  /** cars touch: the heavier one keeps its line */
  touch() {
    const K = this.karts; for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
      const a = K[i], b = K[j]; if (a.back > 0 || b.back > 0 || Math.abs(a.y - b.y) > 1.6) continue; const g = this.gapTo(a.s, b.s), q = b.d - a.d; if (Math.abs(g) > 3.9 || Math.abs(q) > 2.15) continue;
      const wa = STATS(a.faction, a.chassis).weight, wb = STATS(b.faction, b.chassis).weight, fa = wb / (wa + wb), fb = 1 - fa, px = 2.15 - Math.abs(q), pz = 3.9 - Math.abs(g), hitV = Math.abs(a.v - b.v);
      if (px / 2.15 < pz / 3.9 * 1.3 || Math.abs(q) > 1.2) { const n = q >= 0 ? 1 : -1; a.d -= n * px * fa; b.d += n * px * fb; a.phi -= n * 0.05 * fa; b.phi += n * 0.05 * fb; if (a.bump <= 0 && b.bump <= 0 && (px > 0.12)) { a.bump = b.bump = 0.35; this.say("bump", a.id, a.s, a.d + (n * 1), 4 + hitV); } }
      else { const n = g >= 0 ? 1 : -1, va = a.v, vb = b.v; a.s -= n * pz * fa * 0.5; b.s += n * pz * fb * 0.5; if ((va - vb) * n > 0) { const m = (va * wa + vb * wb) / (wa + wb); a.v = m - n * 1.2 * fa; b.v = m + n * 1.2 * fb; if (a.bump <= 0) { a.bump = b.bump = 0.35; this.say("bump", a.id, a.s, a.d, 4 + hitV); } } }
      const e = this.tr.w / 2 + VERGE - 1.1; a.d = cl(a.d, -e, e); b.d = cl(b.d, -e, e);
    }
  }
  enemies(dt: number) {
    const w = this.tr.w; for (const f of this.foes) {
      f.t += dt; if (f.down > 0) f.down -= dt; const near = this.karts.filter((k) => !k.air && k.back <= 0 && Math.abs(this.gapTo(f.s, k.s)) < 16);
      if (f.kind === "husks") { for (const m of f.men) { if (m.down > 0) { m.down -= dt; m.dd += m.vx * dt; m.ds += m.vs * dt; m.vx *= Math.exp(-2.5 * dt); m.vs *= Math.exp(-2.5 * dt); if (m.down <= 0) { m.down = 0; m.dd = (this.rnd() - 0.5) * w * 0.8; m.ds = (this.rnd() - 0.5) * 16; } continue; } m.dir += (this.rnd() - 0.5) * 3 * dt; m.dd += Math.cos(m.dir) * 1.6 * dt; if (Math.abs(m.dd) > w * 0.44) { m.dd = Math.sign(m.dd) * w * 0.44; m.dir += Math.PI; } for (const k of near) if (Math.abs(this.gapTo(f.s + m.ds, k.s)) < 2.4 && Math.abs(k.d - m.dd) < 1.35 && k.v > 6) { m.down = 7; m.vx = (m.dd - k.d) * 6 + Math.sin(k.phi) * k.v * 0.5; m.vs = k.v * 0.75; if (k.boost <= 0 && k.shield <= 0) k.v *= 0.9; k.power = Math.min(1, k.power + 0.035); this.say("husk", k.id, f.s + m.ds, m.dd, k.v); } } continue; }
      const T = f.kind === "warlord" ? 3.4 : f.kind === "colossus" ? 4.2 : f.kind === "geyser" ? 3.2 : f.kind === "boulder" ? 4.6 : 6.4, u = (f.t % T) / T, was = f.hot;
      if (f.kind === "spider" || f.kind === "boulder") { const e = f.kind === "boulder" ? w / 2 + 5 : w * 0.38; f.x = Math.sin(u * Math.PI * 2) * e; f.hot = true; f.warn = 0; for (const k of near) if (Math.abs(this.gapTo(f.s, k.s)) < 3.2 && Math.abs(k.d - f.x) < 3) this.hurt(k, 1.1, f.kind); }
      else { // a warning on the ground first, then the blow
        const side = Math.floor(f.t / T) % 2 ? 1 : -1; if (u < 0.05) f.x = side * w * 0.24; f.warn = u < 0.55 ? u / 0.55 : 0; f.hot = u >= 0.55 && u < (f.kind === "geyser" ? 0.78 : 0.62); if (f.hot && !was) this.say(f.kind === "warlord" ? "swing" : "stomp", -1, f.s, f.x, f.id); if (f.hot) for (const k of near) if (Math.abs(this.gapTo(f.s, k.s)) < (f.kind === "geyser" ? 3.4 : 5) && Math.abs(k.d - f.x) < (f.kind === "geyser" ? 2.8 : w * 0.25)) this.hurt(k, 1.15, f.kind); }
    }
  }

  /** the seven drive with the same keys as you */
  think(k: Kart, dt: number): Input {
    const tr = this.tr, at = (m: number) => tr.k[Math.floor(((k.s + m) % tr.L) / DS) % tr.n], v = Math.max(8, k.v); let worst = 0, sgn = 0; for (let m = 0; m < v * 1.15; m += 6) { const q = at(m); if (Math.abs(q) > Math.abs(worst)) worst = q; } sgn = Math.sign(at(v * 0.55));
    // line: inside of the bend, then own lane; away from trouble
    let aim = k.lane * tr.w * 0.3 + Math.sin(this.t * 0.5 + k.noise) * 1.2; const bend = cl(Math.abs(worst) * 55, 0, 1); aim = aim * (1 - bend * 0.7) + sgn * tr.w * 0.27 * bend;
    for (const p of this.drops) { const g = this.gapTo(k.s, p.s); if (g > 0 && g < 38 && Math.abs(p.d - aim) < 2.6) aim += p.d > 0 ? -4 : 4; }
    for (const f of this.foes) { const g = this.gapTo(k.s, f.s); if (g > 0 && g < 55 && f.kind !== "husks" && Math.abs(f.x - aim) < tr.w * 0.27) aim = f.x + (f.x > 0 ? -1 : 1) * tr.w * 0.36; }
    for (const o of this.karts) if (o !== k) { const g = this.gapTo(k.s, o.s); if (g > 2 && g < 14 && o.v < k.v - 1 && Math.abs(o.d - k.d) < 2.6) aim = o.d + (o.d > 0 ? -3.4 : 3.4); }
    if (!k.item && k.roll <= 0) for (const b of tr.boxes) { const g = this.gapTo(k.s, b.s); if (g > 0 && g < 45 && Math.abs(b.d - aim) < 2.4) aim = b.d; }
    aim = cl(aim, -tr.w * 0.42, tr.w * 0.42);
    const turnMax = (1.66 - 0.36 * cl(v / TOP, 0, 1.4)) * STATS(k.faction, k.chassis).handling, kn = at(v * 0.1), psi = cl((aim - k.d) / Math.max(12, v * 0.55), -0.5, 0.5), need = (psi - k.phi) * 3.2 + kn * v, u = need / turnMax;
    const tight = Math.abs(kn) * v > turnMax * 0.86 && !k.air, slide = k.drift ? Math.abs(kn) * v > turnMax * 0.45 : tight && Math.sign(u) === Math.sign(kn) && v > 24, lim = turnMax * 1.22 / Math.max(1e-4, Math.abs(worst)); void dt;
    const m = k.power >= 1 && k.castCd <= 0 ? this.mark(k) : null, fair = m !== this.me || this.t - this.lastCastAtMe > 16;
    let dir = u; if (k.drift) { const y = k.drift * 0.92 * 1.5; dir = (need / STATS(k.faction, k.chassis).handling - y) / 0.93; }
    return { left: dir < -0.16, right: dir > 0.16, accel: v < lim * 1.02, brake: v > lim * 1.1 && !k.air, drift: k.air ? k.vy < 6 && k.airT > 0.25 && this.rnd() < 0.05 * (k.ai ? 1 : 3) : slide, item: !!k.item && k.itemCd <= 0 && this.rnd() < (k.item === "shield" || k.item === "nectar" ? 0.012 : k.item === "slick" ? (this.karts.some((o) => { const g = this.gapTo(o.s, k.s); return o !== k && g > 5 && g < 30; }) ? 0.03 : 0.002) : 0.015), power: !!m && fair && this.rnd() < (this.auto && !k.ai ? 0.05 : 0.008) };
  }
}
export const ord = (n: number) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
