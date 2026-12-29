// components/AntTunnel/sim.ts — the tunnel run itself, without any picture: the maze, the fighter, spiders, what lies about, floors. A cell is 1,
// x goes right, y goes down; 120 steps a second. view.ts turns it into a tunnel, tests run it alone.
import { COLS, MAZES, ROWS } from "./mazes";

export type Dir = "up" | "down" | "left" | "right";
export const DIRV: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const DIRS: Dir[] = ["up", "down", "left", "right"], back = (d: Dir): Dir => (({ up: "down", down: "up", left: "right", right: "left" }) as const)[d];
export type PlaceId = "colony" | "neon" | "mythic" | "lava" | "ice" | "golden" | "shadow" | "amber" | "toxic" | "void";
/** what each place does to a run; `say` is what the player reads */
export const PLACES: Record<PlaceId, { name: string; say: string; spider?: number; dark?: boolean; cool?: number; sharp?: boolean; breaks?: number; hits?: number; clock?: number; lives?: number }> = {
  colony: { name: "The Colony", say: "Home ground, nothing special" }, neon: { name: "Neon Grid", say: "Spiders are 15% faster", spider: 1.15 }, mythic: { name: "Mythic Dark", say: "Dark, and one wall less to break", dark: true, breaks: -1 },
  lava: { name: "Lava Caves", say: "2.5 seconds between two blows at a wall", cool: 2.5 }, ice: { name: "Ice Caverns", say: "Spiders are 25% faster and never lose you", spider: 1.25, sharp: true }, golden: { name: "Golden Vault", say: "Two walls less to break", breaks: -2 },
  shadow: { name: "Shadow Realm", say: "Dark: you only see what is near", dark: true }, amber: { name: "Amber Ruins", say: "Walls take three blows", hits: 3 }, toxic: { name: "Toxic Depths", say: "Dark, spiders 20% faster, the clock runs 25% faster", dark: true, spider: 1.2, clock: 1.25 },
  void: { name: "Void Core", say: "Dark, spiders 35% faster, three walls and one heart less", dark: true, spider: 1.35, breaks: -3, lives: -1 },
};
export type Cfg = { seconds: number; crystals: number; sugars: number; crumbs: number; breaks: number; spiderMs: number; lives: number; livesCap: number; powerups: boolean; floorBonus: number; floorTime: number; freeze: number; claw: number; decoy: number; rush: number };
export type Input = Record<Dir, boolean> & { strike: boolean; power: boolean };
export type SpiderKind = "chaser" | "patroller" | "ambusher";
type Mover = { x: number; y: number; dir: Dir | null; want: Dir | null; speed: number };
export type Spider = Mover & { id: number; kind: SpiderKind; camp: [number, number] | null; alert: number; stun: number; frozen: number; hp: number; dead: number; paid: boolean };
/** 0 crumb, 1 sugar, 2 crystal, 3 claw, 4 decoy, 5 freeze, 6 rush, 7 heart (it may sit inside a wall) */
export type Pick = { r: number; c: number; kind: number; taken: boolean };
export type Ev = { k: "pick" | "swing" | "hit" | "kill" | "crack" | "wall" | "nowall" | "hurt" | "dead" | "cast" | "strike" | "floor" | "go" | "over" | "spawn" | "low" | "ready"; x: number; y: number; n?: number; d?: Dir; id?: number };
export type End = { points: number; floors: number; crystals: number; clearMs: number | null; kills: number; caught: boolean; left?: boolean };

const START: [number, number] = [2, 2], NEST: [number, number] = [1, 10], RUN = 4.6, HUNT = 3.1;
export const SWING = 0.4, REACH = 1.35, POINTS = [1, 5, 20], KILL = 15;

export class Run {
  t = 0; clock: number; state: "ready" | "play" | "over" = "ready"; wait = 0; place: PlaceId; maze: number; walls: Set<string>; me: Mover; face: Dir = "right"; spiders: Spider[] = []; picks: Pick[] = []; hits = new Map<string, number>();
  points = 0; floor = 1; crystalsLeft = 0; crystalsAll = 0; crystals = 0; kills = 0; breaks: number; lives: number; livesMax: number; combo = 0; comboT = 0; mult = 1; power = 0; casting = 0; rush = 0; decoy: { x: number; y: number; t: number } | null = null; swing = 0; swingT = 9; struck = new Set<number>(); safe = 0; hurt = 0; cool = 0;
  input: Input = { up: false, down: false, left: false, right: false, strike: false, power: false }; hold: Record<string, boolean> = {}; ev: Ev[] = []; firstClear: number | null = null; caught = false; endT = 0; done = false; nid = 1; nests: { t: number; kind: SpiderKind }[] = []; order: Dir[] = [];
  constructor(public cfg: Cfg, o: { maze?: number; place?: PlaceId; faction?: string } = {}, public rnd: () => number = Math.random, public onEnd: (r: End) => void = () => {}) {
    this.ronin = o.faction === "ronin"; this.place = o.place || "colony"; this.maze = o.maze ?? this.any(MAZES.length); this.walls = new Set(MAZES[this.maze].walls); this.clock = cfg.seconds; this.breaks = this.most(); this.livesMax = Math.max(1, cfg.lives + (this.mods.lives || 0) + (this.ronin ? 3 : 0)); this.lives = this.livesMax;
    this.me = { x: START[1] + 0.5, y: START[0] + 0.5, dir: null, want: null, speed: RUN }; this.fill(); this.nest();
  }
  ronin: boolean;
  get mods() { return PLACES[this.place]; }
  any(n: number) { return Math.floor(this.rnd() * n); }
  say(k: Ev["k"], x: number, y: number, o: Partial<Ev> = {}) { if (this.ev.length < 120) this.ev.push({ k, x, y, ...o }); }
  /** walls you may break on this floor: fewer the deeper you are, never less than one */
  most() { return Math.max(1, this.cfg.breaks + (this.mods.breaks || 0) - (this.floor - 1)); }
  edge(r: number, c: number) { return r <= 0 || c <= 0 || r >= ROWS - 1 || c >= COLS - 1; }
  wall(r: number, c: number) { return this.edge(r, c) || this.walls.has(`${r}:${c}`); }
  open() { const l: [number, number][] = []; for (let r = 1; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++) if (!this.wall(r, c) && !(r === START[0] && c === START[1])) l.push([r, c]); return l; }
  fill() {
    this.picks = []; const l = this.open().filter(([r, c]) => !(r === NEST[0] && c === NEST[1])); for (let i = l.length - 1; i > 0; i--) { const j = this.any(i + 1); [l[i], l[j]] = [l[j], l[i]]; }
    const put = (n: number, kind: number) => { for (let i = 0; i < n && l.length; i++) { const [r, c] = l.pop()!; this.picks.push({ r, c, kind, taken: false }); } }, g = this.cfg; put(g.crystals, 2); if (g.powerups) { put(g.freeze, 5); put(g.claw, 3); put(g.decoy, 4); put(g.rush, 6); }
    let buried = false; if (this.rnd() < 0.5) { const w: [number, number][] = []; for (const k of this.walls) { const [r, c] = k.split(":").map(Number); if (!this.edge(r, c) && DIRS.some((d) => !this.wall(r + DIRV[d][1], c + DIRV[d][0]))) w.push([r, c]); } if (w.length) { const [r, c] = w[this.any(w.length)]; this.picks.push({ r, c, kind: 7, taken: false }); buried = true; } } if (!buried) put(1, 7);
    put(g.sugars, 1); put(g.crumbs, 0); this.crystalsAll = this.crystalsLeft = this.picks.filter((p) => p.kind === 2).length;
  }
  far() { const l = this.open().filter(([r, c]) => Math.abs(r + 0.5 - this.me.y) + Math.abs(c + 0.5 - this.me.x) > 9); return l.length ? l[this.any(l.length)] : NEST; }
  addSpider(kind: SpiderKind, at: [number, number], paid = false) { const s: Spider = { id: this.nid++, x: at[1] + 0.5, y: at[0] + 0.5, dir: null, want: null, speed: 1, kind, camp: kind === "ambusher" ? at : null, alert: 0, stun: 0, frozen: 0, hp: kind === "patroller" ? 1 : 2, dead: 0, paid }; this.spiders.push(s); this.say("spawn", s.x, s.y, { id: s.id }); }
  /** floor 1 one hunter, floor 2 a wanderer too, floor 3 one that guards a crystal, from floor 4 a second hunter, and more on floors 6 and 8 */
  nest() { this.spiders = []; this.nests = []; this.addSpider("chaser", this.wall(...NEST) ? this.far() : NEST); if (this.floor > 1) this.addSpider("patroller", this.far()); if (this.floor > 2) { const g = this.picks.filter((p) => p.kind === 2); const q = g[this.any(g.length)]; this.addSpider("ambusher", q ? [q.r, q.c] : this.far()); } if (this.floor > 3) this.addSpider("chaser", this.far()); if (this.floor > 5) this.addSpider("ambusher", this.far()); if (this.floor > 7) this.addSpider("chaser", this.far()); }

  start() { this.state = "play"; this.wait = 3.2; }
  step(dt: number) {
    this.t += dt; if (this.hurt > 0) this.hurt -= dt; if (this.safe > 0) this.safe -= dt; if (this.swing > 0) this.swing -= dt; this.swingT += dt;
    if (this.state === "over") { this.endT += dt; if (this.endT > 2.6 && !this.done) { this.done = true; this.onEnd({ points: this.points, floors: this.floor - 1, crystals: this.crystals, clearMs: this.firstClear, kills: this.kills, caught: this.caught, left: this.left }); } return; }
    if (this.state !== "play") return; if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.say("go", this.me.x, this.me.y); return; }
    const c0 = this.clock; this.clock -= dt * (this.mods.clock || 1); if (c0 > 10 && this.clock <= 10) this.say("low", 0, 0); if (this.clock <= 0) { this.clock = 0; this.finish(false); return; } if (this.cool > 0) this.cool -= dt;
    const i = this.input, m = this.me; for (const d of DIRS) { if (i[d] && !this.hold[d]) this.order = [d, ...this.order.filter((q) => q !== d)]; this.hold[d] = i[d]; }
    const held = this.order.filter((d) => i[d]), my = Math.floor(m.y), mx = Math.floor(m.x), want = held.find((d) => !this.wall(my + DIRV[d][1], mx + DIRV[d][0])) || held[0] || null; if (want) { m.want = want; if (this.swing <= 0) this.face = want; }
    if (this.rush > 0) this.rush -= dt; m.speed = RUN * (this.ronin ? 1.08 : 1) * (this.rush > 0 ? 1.45 : 1) * (this.swing > 0 ? 0.45 : 1) * (this.casting > 0 ? 0 : 1);
    if (i.strike && !this.hold.strike && this.swing <= 0 && this.casting <= 0) this.blow(); this.hold.strike = i.strike; if (this.swing > 0 && this.swingT > 0.115) this.cut();
    if (i.power && !this.hold.power && this.power >= 1 && this.casting <= 0) { this.power = 0; this.casting = 1.1; this.safe = Math.max(this.safe, 1.8); this.say("cast", m.x, m.y); } this.hold.power = i.power; if (this.casting > 0) { const a = this.casting; this.casting -= dt; if (a > 0.45 && this.casting <= 0.45) this.magic(); }
    this.go(m, dt, want); if (m.dir && this.swing <= 0) this.face = m.dir;
    if (this.decoy) { this.decoy.t -= dt; if (this.decoy.t <= 0) this.decoy = null; } if (this.combo) { this.comboT -= dt; if (this.comboT <= 0) { this.combo = 0; this.mult = 1; } }
    for (const n of this.nests) n.t -= dt; for (const n of this.nests.filter((q) => q.t <= 0)) this.addSpider(n.kind, this.far(), true); this.nests = this.nests.filter((q) => q.t > 0);
    for (const s of this.spiders) { if (s.dead) { s.dead += dt; continue; } if (s.frozen > 0) { s.frozen -= dt; continue; } if (s.stun > 0) { s.stun -= dt; continue; } this.think(s); this.go(s, dt, s.want); } this.spiders = this.spiders.filter((s) => s.dead < 1.2);
    for (const p of this.picks) if (!p.taken && Math.abs(p.c + 0.5 - m.x) < 0.45 && Math.abs(p.r + 0.5 - m.y) < 0.45) { this.take(p); if (this.crystalsLeft <= 0) { this.next(); return; } }
    if (this.safe <= 0) for (const s of this.spiders) if (!s.dead && s.frozen <= 0 && s.stun <= 0 && Math.hypot(s.x - m.x, s.y - m.y) < 0.62) { this.safe = 1.4; this.hurt = 0.4; this.combo = 0; this.mult = 1; this.lives--; s.stun = 0.5; if (this.lives <= 0) { this.caught = true; this.say("dead", m.x, m.y); this.finish(true); return; } this.say("hurt", m.x, m.y); break; }
  }
  /** the stick: ways it points to, the main one first */
  steer(l: Dir[]) { for (const d of DIRS) this.input[d] = this.hold[d] = l.includes(d); this.order = [...l, ...this.order.filter((d) => !l.includes(d))]; }
  /** from cell to cell: turns at the middle of a cell, stops at walls, and (the fighter) where the key was let go */
  go(m: Mover, dt: number, held: Dir | null) {
    const cx = Math.floor(m.x) + 0.5, cy = Math.floor(m.y) + 0.5, r = Math.floor(m.y), c = Math.floor(m.x), free = (d: Dir) => !this.wall(r + DIRV[d][1], c + DIRV[d][0]), near = Math.abs(m.x - cx) < 0.12 && Math.abs(m.y - cy) < 0.12, me = m === this.me;
    if (m.want && m.want !== m.dir) { if (m.dir && m.want === back(m.dir)) m.dir = m.want; else if (near && free(m.want)) { m.x = cx; m.y = cy; m.dir = m.want; } } if (me && !held) m.want = null; if (!m.dir) return;
    const [dx, dy] = DIRV[m.dir], to = dx ? (cx - m.x) * dx : (cy - m.y) * dy, step = m.speed * dt, stop = !free(m.dir) || (me && !held); if ((to >= 0 && step > to && stop) || (to < 0 && !free(m.dir))) { m.x = cx; m.y = cy; m.dir = null; return; } m.x += dx * step; m.y += dy * step;
  }
  think(s: Spider) {
    const cx = Math.floor(s.x) + 0.5, cy = Math.floor(s.y) + 0.5; if (Math.abs(s.x - cx) > 0.1 || Math.abs(s.y - cy) > 0.1 || (s.want && s.want !== s.dir)) return; const r = Math.floor(s.y), c = Math.floor(s.x), my = Math.floor(this.me.y), mx = Math.floor(this.me.x), d = Math.abs(my - r) + Math.abs(mx - c); let tr = my, tc = mx; if (this.decoy) { tr = Math.floor(this.decoy.y); tc = Math.floor(this.decoy.x); }
    if (s.kind === "ambusher") { if (d <= 5 && !this.decoy) s.alert = 3; else if (s.alert > 0) s.alert -= 1 / 8; if (s.alert <= 0 && s.camp) { [tr, tc] = s.camp; if (r === tr && c === tc) { s.dir = s.want = null; return; } } }
    const ways = DIRS.filter((q) => !this.wall(r + DIRV[q][1], c + DIRV[q][0])); if (!ways.length) { s.dir = null; return; } const b = s.dir ? back(s.dir) : null, f = ways.filter((q) => q !== b), pool = f.length ? f : ways, cost = (q: Dir) => Math.abs(tr - r - DIRV[q][1]) + Math.abs(tc - c - DIRV[q][0]); let p: Dir;
    if (s.kind === "patroller") p = s.dir && pool.includes(s.dir) && this.rnd() < 0.6 ? s.dir : pool[this.any(pool.length)]; else { const l = [...pool].sort((x, y) => cost(x) - cost(y)), q = this.mods.sharp ? 0 : this.rnd(); p = q > 0.96 ? pool[this.any(pool.length)] : q > 0.86 && l[1] ? l[1] : l[0]; }
    s.want = p; const v = HUNT * (160 / Math.max(60, this.cfg.spiderMs)) * (1 + (this.floor - 1) * 0.08) * (this.mods.spider || 1) * (1 + Math.min(0.35, (1 - this.clock / this.cfg.seconds) * 0.35)); s.speed = s.kind === "patroller" ? v * 0.9 : s.kind === "ambusher" ? v * (s.alert > 0 ? 1.6 : 0.7) : d <= 6 ? v * 1.35 : v;
  }
  /** one button: his weapon. It meets a spider in front of him, and if there is none, the wall */
  blow() { const m = this.me, [dx, dy] = DIRV[this.face]; this.swing = SWING; this.swingT = 0; this.struck.clear(); this.say("swing", m.x, m.y, { d: this.face }); if (this.spiders.some((s) => !s.dead && Math.hypot(s.x - m.x, s.y - m.y) < 2.6)) return; const r = Math.floor(m.y) + dy, c = Math.floor(m.x) + dx; if (this.wall(r, c) && (dx ? Math.abs(m.x - Math.floor(m.x) - 0.5) : Math.abs(m.y - Math.floor(m.y) - 0.5)) < 0.45) this.dig(r, c); }
  cut() { const m = this.me, [dx, dy] = DIRV[this.face]; for (const s of this.spiders) { if (s.dead || this.struck.has(s.id)) continue; const x = s.x - m.x, y = s.y - m.y, d = Math.hypot(x, y); if (d > REACH || (d > 0.55 && x * dx + y * dy < d * 0.35)) continue; this.struck.add(s.id); s.hp -= this.ronin ? 9 : 1; if (s.hp <= 0) this.kill(s); else { s.stun = 0.9; const r = Math.floor(s.y + dy), c = Math.floor(s.x + dx); if (!this.wall(r, c)) { s.x = c + 0.5; s.y = r + 0.5; } s.dir = s.want = null; this.say("hit", s.x, s.y, { id: s.id }); } } }
  kill(s: Spider) { s.dead = 0.001; this.kills++; const pay = s.paid ? 0 : this.ronin ? KILL * 2 : KILL; this.points += pay; this.fillUp(0.12); this.nests.push({ t: this.ronin ? 20 : 10, kind: s.kind }); this.say("kill", s.x, s.y, { id: s.id, n: pay }); }
  fillUp(n: number) { const a = this.power; this.power = Math.min(1, a + n); if (a < 1 && this.power >= 1) this.say("ready", this.me.x, this.me.y); }
  dig(r: number, c: number) { const k = `${r}:${c}`; if (this.edge(r, c) || this.breaks <= 0 || this.cool > 0) { this.say("nowall", c + 0.5, r + 0.5, { n: this.edge(r, c) ? 0 : this.breaks <= 0 ? 1 : 2 }); return; } const h = (this.hits.get(k) || 0) + 1; this.cool = this.mods.cool || 0; if (h < (this.mods.hits || 2)) { this.hits.set(k, h); this.say("crack", c + 0.5, r + 0.5, { n: h }); return; } this.hits.delete(k); this.walls.delete(k); this.breaks--; this.say("wall", c + 0.5, r + 0.5); }
  /** the faction's power: every spider near him dies, the others freeze */
  magic() { const m = this.me; this.say("strike", m.x, m.y); for (const s of this.spiders) if (!s.dead) { if (Math.hypot(s.x - m.x, s.y - m.y) < 5.5) this.kill(s); else s.frozen = 3; } }
  take(p: Pick) {
    p.taken = true; let n = 0; const m = this.me; if (p.kind < 3) { this.combo++; this.comboT = 1.6; this.mult = this.combo >= 18 ? 3 : this.combo >= 8 ? 2 : 1; n = POINTS[p.kind] * this.mult; this.points += n; this.fillUp([0.006, 0.02, 0.06][p.kind]); if (p.kind === 2) { this.crystalsLeft--; this.crystals++; } }
    else if (p.kind === 3) this.breaks += 2; else if (p.kind === 4) this.decoy = { x: m.x, y: m.y, t: 4.5 }; else if (p.kind === 5) { for (const s of this.spiders) s.frozen = 3.2; } else if (p.kind === 6) this.rush = 4.5; else if (!this.ronin && this.lives < this.livesMax) { this.lives++; n = -1; } else { n = 15; this.points += 15; }
    this.say("pick", p.c + 0.5, p.r + 0.5, { id: p.kind, n });
  }
  /** all crystals: the way down opens. More spiders, another maze, another place */
  next() {
    if (this.firstClear == null) this.firstClear = Math.round(this.t * 1000); const n = this.cfg.floorBonus * this.floor + Math.ceil(this.clock); this.points += n; this.say("floor", this.me.x, this.me.y, { n }); this.floor++; this.clock = Math.min(this.cfg.seconds, this.clock + Math.max(6, this.cfg.floorTime - 2 * (this.floor - 2))); if (!this.ronin) { this.livesMax = Math.min(this.cfg.livesCap, this.livesMax + 1); this.lives = Math.min(this.livesMax, this.lives + 2); }
    let k = this.maze; while (k === this.maze) k = this.any(MAZES.length); this.maze = k; this.walls = new Set(MAZES[k].walls); const l = (Object.keys(PLACES) as PlaceId[]).filter((q) => q !== this.place); this.place = l[this.any(l.length)]; this.breaks = Math.max(1, Math.min(this.breaks, this.most())); this.hits.clear(); this.cool = 0; this.decoy = null; this.combo = 0; this.mult = 1; this.swing = this.casting = this.rush = 0;
    Object.assign(this.me, { x: START[1] + 0.5, y: START[0] + 0.5, dir: null, want: null }); this.face = "right"; this.fill(); this.nest(); this.wait = 3.2; this.safe = 4.7;
  }
  finish(caught: boolean) { this.state = "over"; this.caught = caught; this.me.dir = null; this.say("over", this.me.x, this.me.y, { n: this.floor - 1 }); }
  /** leaving early keeps what was collected, as before */
  left = false;
  leave() { if (this.state === "play") { this.left = true; this.finish(false); } }
}
