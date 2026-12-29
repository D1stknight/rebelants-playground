// components/BountyHunters/sim.ts — the hunt itself, without any picture: jumps, platforms, enemies, bosses, blows. Units are
// pixels of the old screen (a tile is 16, a fighter 30 tall, y goes down); view.ts turns them into metres. 120 steps a second.
// Two ways to fight, chosen before the hunt: the blade (own weapon, bow for distance) or the gun.
import { BOARDS, BOUNTY_HP, BOUNTY_LIVES, KILL_BOUNTY, type Board } from "../../lib/bountyConfig";
import { buildLevel, ROWS, TILE, type Level, type Spawn } from "./levels";

export const VW = 400, VH = 225;           // default view; phones in landscape widen it up to VW_MAX to match the screen
export const VW_MAX = 720;                 // iPhone Safari landscape with its toolbars is ~3:1, so let the view go that wide
const HURT = new Set(["grunt", "elite", "wasp", "turret", "boss", "crate", "brick", "hopper"]), FOE = new Set(["grunt", "elite", "wasp", "turret", "boss", "hopper"]);
const GRAV = 640, PSPEED = 92, JUMP = 262, BULLET = 280;

export type Weapon = "rifle" | "spread" | "laser" | "flame";
export type Input = { left: boolean; right: boolean; up: boolean; down: boolean; jump: boolean; fire: boolean; bow: boolean; dodge: boolean; power: boolean };
export type Hud = { lives: number; hp: number; maxHp: number; weapon: Weapon; power: number; bounty: number; board: Board; bossHp: number | null; bossMax: number; kills: number; progress: number; state: GameState; msg: string | null };
/** what the four crates mean to a blade and to a gun */
export const GIFT: Record<Style, Record<Weapon, [string, string]>> = { gun: { rifle: ["MUSKET", "Straight and quick"], spread: ["SCATTER GUN", "Three shots at once"], laser: ["LIGHT GUN", "Goes through everybody"], flame: ["DRAGON GUN", "Fire, close and fast"] }, blade: { rifle: ["PLAIN BLADE", ""], spread: ["WIND BLADE", "Every cut flies on"], laser: ["LIGHT ARROWS", "Three at once, through everybody"], flame: ["BURNING BLADE", "Cuts wider and deeper"] } };
export type GameState = "intro" | "play" | "dying" | "boss" | "cleared" | "gameover";
export type Callbacks = { onHud: (h: Hud) => void; onSfx: (name: string) => void; onFatal?: (msg: string) => void; onEnd: (r: { cleared: boolean; bounty: number; kills: number; boardN: number }) => void };

export type Ent = {
  id: number;
  kind: Spawn["kind"] | "player" | "bullet" | "ebullet" | "item" | "fx";
  x: number; y: number; w: number; h: number; vx: number; vy: number;
  hp: number; dir: 1 | -1; t: number; state: string; dead: boolean; ground: boolean;
  data: any;
};

/** something the picture should show */
export type Ev = { k: "burst" | "slash" | "arrow" | "shot" | "hurt" | "die" | "cast" | "strike" | "land" | "kill" | "jump" | "dodge" | "cut" | "item" | "stomp" | "bossdown" | "throw"; x: number; y: number; n?: number; c?: string; a?: number; d?: number; e?: number };
export type Style = "blade" | "gun";
/** seconds each of the three cuts lasts, and what it does */
/** at: when the blade in the picture is there (arrows and shots are cut from the first moment) */
export const CUTS = [{ t: 0.3, d: 1.5, r: 36, at: 0.08 }, { t: 0.3, d: 1.5, r: 36, at: 0.075 }, { t: 0.44, d: 2.5, r: 42, at: 0.14 }];
/** bosses take this much more than on their poster: the new blows are stronger, and the bounties should be earned as before */
export const TOUGH = 1.4;
export const RONIN_HIT = 1.35;

export class Hunt {
  vw = VW; ev: Ev[] = []; nid = 1; pow = 0; casting = 0; castX = 0; castHits = 0; faction: string; style: Style; mul: number; rnd: () => number = Math.random;
  board: Board; level: Level;
  ents: Ent[] = []; player: Ent;
  cam = 0; camLock: number | null = null;
  state: GameState = "intro"; stateT = 0;
  lives = BOUNTY_LIVES; hp = BOUNTY_HP; maxHp = BOUNTY_HP; bounty = 0; kills = 0; weapon: Weapon = "rifle";
  input: Input = { left: false, right: false, up: false, down: false, jump: false, fire: false, bow: false, dodge: false, power: false };
  prevJump = false; prevFire = false; prevDodge = false; prevPow = false; fireCd = 0; bowCd = 0; dodgeCd = 0; invuln = 0; shake = 0; flash = 0; t = 0; checkpoint = 0;
  boss: Ent | null = null; msg: string | null = null; hitStop = 0;
  cb: Callbacks; raf = 0; last = 0; acc = 0; over = false;

  constructor(board: Board, cb: Callbacks, o: { faction?: string; style?: Style; viewW?: number; rnd?: () => number } = {}) {
    this.board = board; this.cb = cb; this.faction = o.faction || "samurai"; this.style = o.style || "blade"; this.mul = this.faction === "ronin" ? RONIN_HIT : 1; if (o.rnd) this.rnd = o.rnd; this.level = buildLevel(board); this.setView(o.viewW || VW);
    this.player = this.mk("player", this.level.startX, 9 * TILE, 12, 30); this.player.hp = 1; this.checkpoint = this.level.startX; this.invuln = 2.5;
    for (const s of this.level.spawns) this.spawn(s);
    this.pushHud();
  }
  /** how much of the board is seen: the camera of the arena and what wakes up follow it */
  setView(w: number) { this.vw = Math.max(VW, Math.min(VW_MAX, Math.round(w))); if (this.camLock != null) this.camLock = Math.min(this.level.bossX - 40, this.level.endX - this.vw); }
  say(k: Ev["k"], x: number, y: number, o: Partial<Ev> = {}) { if (this.ev.length < 200) this.ev.push({ k, x, y, ...o }); }

  mk(kind: Ent["kind"], x: number, y: number, w: number, h: number): Ent {
    const e: Ent = { id: this.nid++, kind, x, y, w, h, vx: 0, vy: 0, hp: 1, dir: 1, t: 0, state: "idle", dead: false, ground: false, data: {} };
    this.ents.push(e); return e;
  }
  spawn(s: Spawn) {
    switch (s.kind) {
      case "grunt": { const e = this.mk("grunt", s.x, s.y - 14, 12, 30); e.hp = 2; e.dir = -1; e.data.shootCd = 1 + this.rnd(); break; }
      case "elite": { const e = this.mk("elite", s.x, s.y - 14, 12, 30); e.hp = 4; e.dir = -1; e.data.shootCd = 1; break; }
      case "wasp": { const e = this.mk("wasp", s.x, s.y, 22, 16); e.hp = 1; e.data.baseY = s.y; e.data.ph = this.rnd() * 6; break; }
      case "turret": { const e = this.mk("turret", s.x, s.y + 2, 26, 26); e.hp = 3; e.data.shootCd = 1.5; break; }
      case "crate": { const e = this.mk("crate", s.x, s.y, 16, 16); e.hp = 1; break; }
      case "heart": { const e = this.mk("item", s.x, s.y - 2, 12, 12); e.data.item = 5; break; }
      case "boss": {
        if (this.board.boss.captain) { const e = this.mk("boss", s.x + 16, s.y + 18, 16, 42); e.hp = Math.round(this.board.boss.hp * TOUGH); e.dir = -1; e.state = "sleep"; e.data.captain = true; this.boss = e; }
        else { const e = this.mk("boss", s.x, s.y, 52, 40); e.hp = Math.round(this.board.boss.hp * TOUGH); e.dir = -1; e.state = "sleep"; e.data.pat = 0; this.boss = e; }
        break;
      }
      case "hopper": { const e = this.mk("hopper", s.x, s.y + 6, 24, 20); e.hp = 2; e.data.jumpCd = 0.6 + this.rnd(); break; }
      case "mplat": { const e = this.mk("mplat", s.x, s.y, (s.data?.w || 2) * TILE, 8); e.data = { ...s.data, ox: s.x, oy: s.y, px: s.x, py: s.y }; break; }
      case "crumble": { const e = this.mk("crumble", s.x, s.y, (s.data?.w || 2) * TILE, 8); e.data = { ox: s.x, oy: s.y, px: s.x, py: s.y, state: "idle", t: 0 }; break; }
      case "crusher": { const e = this.mk("crusher", s.x, s.y, 32, 32); e.data = { ...s.data, oy: s.y, py: s.y }; break; }
      case "spring": { const e = this.mk("spring", s.x + 1, s.y + 8, 14, 8); e.data.k = 0; break; }
      case "cannon": { const e = this.mk("cannon", s.x, s.y, 16, 16); e.data = { ...s.data }; e.dir = s.data?.dir || 1; break; }
      case "brick": { const e = this.mk("brick", s.x, s.y, 16, 16); e.hp = 2; this.level.tiles[Math.floor(s.y / TILE) * this.level.cols + Math.floor(s.x / TILE)] = 1; break; }
    }
  }

  // ── tiles
  tile(tx: number, ty: number) { if (ty >= ROWS) return 1; if (tx < 0) return 1; if (tx >= this.level.cols) return 0; if (ty < 0) return this.level.tiles[tx] === 1 ? 1 : 0; return this.level.tiles[ty * this.level.cols + tx]; }
  solidAt(x: number, y: number) { const v = this.tile(Math.floor(x / TILE), Math.floor(y / TILE)); return v === 1; }
  spikeAt(x: number, y: number) { const v = this.tile(Math.floor(x / TILE), Math.floor(y / TILE)); if (v === 11) return this.spikePhase(0); if (v === 12) return this.spikePhase(1); return false; }
  liquidAt(x: number, y: number) { const v = this.tile(Math.floor(x / TILE), Math.floor(y / TILE)); return v === 3 || v === 15; }
  spikePhase(k: number) { const c = (this.t % 2.6) / 2.6; return k === 0 ? c < 0.45 : c >= 0.5 && c < 0.95; }

  // move an entity with tile collision (AABB, one-way platforms)
  move(e: Ent, dt: number, oneWay = true) {
    e.ground = false;
    // horizontal
    let nx = e.x + e.vx * dt;
    if (e.vx !== 0) {
      const xe = e.vx > 0 ? nx + e.w : nx;
      if (this.solidAt(xe, e.y + 1) || this.solidAt(xe, e.y + e.h / 2) || this.solidAt(xe, e.y + e.h - 1)) { nx = e.vx > 0 ? Math.floor(xe / TILE) * TILE - e.w - 0.01 : (Math.floor(xe / TILE) + 1) * TILE + 0.01; e.vx = 0; }
    }
    e.x = nx;
    // vertical
    let ny = e.y + e.vy * dt;
    if (e.vy > 0) {
      const ye = ny + e.h; const oldBottom = e.y + e.h;
      const xs = [e.x + 1, e.x + e.w / 2, e.x + e.w - 1];
      let hit = false;
      for (const xx of xs) {
        const tv = this.tile(Math.floor(xx / TILE), Math.floor(ye / TILE));
        const tileTop = Math.floor(ye / TILE) * TILE;
        if (tv === 1 || (oneWay && tv === 2 && oldBottom <= tileTop + 0.5 && !e.data.dropThrough)) { hit = true; ny = tileTop - e.h; break; }
      }
      if (hit) { e.vy = 0; e.ground = true; }
    } else if (e.vy < 0) {
      const ye = ny;
      if (this.solidAt(e.x + 1, ye) || this.solidAt(e.x + e.w - 1, ye)) { ny = (Math.floor(ye / TILE) + 1) * TILE; e.vy = 0; }
    }
    e.y = ny;
    // entity platforms (moving / crumbling): one-way, land when falling through the top edge
    if (e.kind === "player" || e.kind === "item" || e.kind === "grunt" || e.kind === "elite" || e.kind === "hopper") {
      e.data.onPlat = null;
      if (e.vy >= 0 && !e.data.dropThrough) {
        const oldBottom = e.y - e.vy * dt + e.h;
        for (const q of this.ents) {
          if ((q.kind !== "mplat" && q.kind !== "crumble") || q.dead || q.data.state === "gone") continue;
          const top = q.y; if (e.x + e.w <= q.x || e.x >= q.x + q.w) continue;
          if (oldBottom <= top + 4 + Math.max(0, q.data.vyf || 0) && e.y + e.h >= top) { e.y = top - e.h; e.vy = 0; e.ground = true; e.data.onPlat = q; break; }
        }
      }
    }
  }

  pushHud() { this.cb.onHud({ lives: this.lives, hp: this.hp, maxHp: this.maxHp, weapon: this.weapon, power: this.pow, bounty: this.bounty, board: this.board, bossHp: this.boss && this.state === "boss" ? Math.max(0, this.boss.hp) : null, bossMax: this.board.boss.hp, kills: this.kills, progress: Math.min(1, this.player.x / this.level.bossX), state: this.state, msg: this.msg }); }
  setState(s: GameState, msg: string | null = null) { this.state = s; this.stateT = 0; this.msg = msg; this.pushHud(); }
  sfx(n: string) { this.cb.onSfx(n); }

  burst(x: number, y: number, n: number, c: string, sp = 80, s = 2) { void s; this.say("burst", x, y, { n, c, a: sp }); }

  step(dt: number) {
    this.t += dt; this.stateT += dt; if (this.won > 0) { this.won -= dt; if (this.won <= 0) { this.setState("cleared", this.board.boss.name); this.sfx("win"); } } if (this.msg && this.state === "play" && this.stateT > 2 && this.msgFor !== this.msg) { this.msgFor = this.msg; this.msgT = 1.6; } if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) { this.msg = null; this.msgFor = null; this.pushHud(); } }
    if (this.hitStop > 0) { this.hitStop -= dt; return; }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 6);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3);
    if (this.state === "intro") { if (this.stateT > 1.6) this.setState("play"); }
    if (this.state === "cleared" || this.state === "gameover") { const w = this.player; if (this.state === "cleared") { w.vx = 0; w.vy = Math.min(420, w.vy + GRAV * dt); this.move(w, dt); } if (this.stateT > 4.2) { this.over = true; this.cb.onEnd({ cleared: this.state === "cleared", bounty: this.bounty, kills: this.kills, boardN: this.board.n }); } return; }
    const p = this.player;
    // ── player
    if (this.state === "dying") {
      const q = this.player; q.vy = Math.min(420, q.vy + GRAV * dt); if (q.ground) q.vx *= Math.exp(-7 * dt); if (this.liquidAt(q.x + q.w / 2, q.y + q.h - 2) || q.y > ROWS * TILE) { q.vx = 0; q.vy = 30; } this.move(q, dt);
      if (this.stateT > 1.4) { this.lives--; this.pushHud(); if (this.lives <= 0) { this.setState("gameover", "THE HIVE COLLECTS"); this.sfx("lose"); } else { this.respawn(); } }
    } else if (this.state === "play" || this.state === "boss") {
      const inp = this.input, atk = p.data.atk, roll = p.data.roll > 0, cast = this.casting > 0; const crouch = inp.down && p.ground && !inp.left && !inp.right && !atk && !roll;
      if (p.data.hurtT > 0) p.data.hurtT -= dt;
      if (p.data.knock > 0) p.data.knock -= dt; else if (roll) p.vx = p.dir * 215 * (0.55 + 0.45 * Math.min(1, p.data.roll / 0.16)); else if (cast) p.vx = 0;
      else { const run = crouch ? 0 : inp.left ? -PSPEED : inp.right ? PSPEED : 0; p.vx = atk && p.ground ? run * 0.4 + p.dir * (atk.t < 0.12 ? (atk.n === 2 ? 105 : 62) : 0) : run; }
      if (!atk && !roll && !cast) { if (inp.left) p.dir = -1; if (inp.right) p.dir = 1; }
      if (inp.jump && !this.prevJump && p.ground && !cast) { p.data.roll = 0; if (inp.down && this.tile(Math.floor((p.x + p.w / 2) / TILE), Math.floor((p.y + p.h + 1) / TILE)) === 2) { p.data.dropThrough = 0.25; } else { p.vy = -JUMP; p.data.jumping = true; this.sfx("jump"); this.say("jump", p.x + p.w / 2, p.y + p.h); } }
      if (!inp.jump && p.data.jumping && p.vy < -80) p.vy = -80;   // variable jump height (player jumps only, not springs)
      if (p.vy >= 0) p.data.jumping = false;
      this.prevJump = inp.jump;
      // the dodge: a quick roll nothing can hurt, then a short wait
      if (this.dodgeCd > 0) this.dodgeCd -= dt; if (p.data.roll > 0) p.data.roll -= dt;
      if (inp.dodge && !this.prevDodge && this.dodgeCd <= 0 && !cast) { if (inp.left) p.dir = -1; if (inp.right) p.dir = 1; p.data.roll = 0.34; p.data.atk = null; this.dodgeCd = 0.95; this.invuln = Math.max(this.invuln, 0.36); p.data.safe = 0.36; this.sfx("dodge"); this.say("dodge", p.x + p.w / 2, p.y + p.h, { d: p.dir }); } this.prevDodge = inp.dodge; if (p.data.safe > 0) p.data.safe -= dt;
      if (p.data.dropThrough > 0) p.data.dropThrough -= dt; else p.data.dropThrough = 0;
      p.vy = Math.min(420, p.vy + GRAV * dt);
      if (p.data.onPlat && !p.data.onPlat.dead) { p.x += p.data.onPlat.data.dxf || 0; p.y += Math.max(0, p.data.onPlat.data.dyf || 0); }
      const fell = p.ground ? 0 : p.vy; this.move(p, dt); if (p.ground && fell > 150) this.say("land", p.x + p.w / 2, p.y + p.h, { a: fell });
      p.data.crouch = crouch;
      if (p.data.onPlat?.kind === "crumble" && p.data.onPlat.data.state === "idle") { p.data.onPlat.data.state = "shake"; p.data.onPlat.data.t = 0; }
      // aim
      const aim = inp.up ? (inp.left || inp.right ? 45 : 90) : (inp.down && !p.ground ? -45 : 0);
      p.data.aim = aim;
      this.fireCd -= dt; this.bowCd -= dt; if (p.data.muzzle > 0) p.data.muzzle -= dt; if (p.data.shot > 0) p.data.shot -= dt;
      if (!roll && !cast) { if (this.style === "gun") { if (inp.fire && this.fireCd <= 0) this.shoot(p, aim, crouch); } else { this.cut(p, aim, dt, inp.fire); if (inp.bow && this.bowCd <= 0 && !p.data.atk) this.loose(p, aim, crouch); } }
      this.prevFire = inp.fire; if (inp.power && !this.prevPow && this.pow >= 1 && !cast) this.cast(p); this.prevPow = inp.power; if (this.casting > 0) this.magic(dt);
      if (this.invuln > 0) this.invuln -= dt;
      // hazards
      if (p.y > ROWS * TILE + 20 || this.liquidAt(p.x + p.w / 2, p.y + p.h - 2)) this.kill();
      else if (this.spikeAt(p.x + p.w / 2, p.y + p.h - 2)) this.damage(2);
      // camera / boss trigger
      if (this.state === "play" && p.x >= this.level.bossX) { this.camLock = Math.min(this.level.bossX - 40, this.level.endX - this.vw); this.setState("boss", `WANTED · ${this.board.boss.name}`); if (this.boss) this.boss.state = "enter"; this.sfx("ambush"); }
      if (p.ground && this.state === "play" && !this.spikeAt(p.x + p.w / 2, p.y + p.h + 2)) { if (Math.floor(p.x / 64) !== Math.floor(this.checkpoint / 64)) this.checkpoint = p.x; }
      if (this.camLock != null) { p.x = Math.max(this.camLock + 2, Math.min(this.camLock + this.vw - p.w - 2, p.x)); }
    }
    // ── entities
    for (const e of this.ents) {
      if (e.dead || e === p) continue;
      e.t += dt;
      const dx = p.x - e.x; const onScreen = e.x + e.w > this.cam - 24 && e.x < this.cam + this.vw + 24;
      if (onScreen && e.data.awake == null) e.data.awake = 0; if (e.data.awake != null) e.data.awake += dt;
      const near = onScreen && e.data.awake > 0.5 && this.state !== "intro" && (this.t > 4 || p.x > this.level.startX + 100);
      switch (e.kind) {
        case "grunt": case "elite": {
          if (e.hp <= 0) { e.state = "dead"; e.t += 0; if (e.t > 1.2) e.dead = true; break; }
          if (!near) break;
          e.dir = dx < 0 ? -1 : 1; if (e.data.hurt > 0) e.data.hurt -= dt; if (e.data.push > 0) { e.data.push -= dt; e.vy = Math.min(420, e.vy + GRAV * dt); this.move(e, dt); this.touch(e, 1); break; }
          const speed = (e.kind === "elite" ? 46 : 34) + this.board.difficulty * 1.5;
          const far = Math.abs(dx) > 120;
          e.vx = far ? e.dir * speed : (Math.abs(dx) < 40 ? -e.dir * speed * 0.6 : 0);
          // don't walk off ledges
          const aheadX = e.x + (e.vx > 0 ? e.w + 2 : -2);
          if (e.vx !== 0 && !this.solidAt(aheadX, e.y + e.h + 4) && e.ground) e.vx = 0;
          e.vy = Math.min(420, e.vy + GRAV * dt); this.move(e, dt);
          e.data.shootCd -= dt;
          if (e.data.shootCd <= 0 && Math.abs(dx) < 165 && Math.abs(p.y - e.y) < 40 && this.state !== "dying") {
            e.data.shootCd = e.kind === "elite" ? 1.4 : 2.2 - this.board.difficulty * 0.2; e.data.flash = 0.3;
            const n = e.kind === "elite" ? 2 : 1;
            for (let i = 0; i < n; i++) { const b = this.mk("ebullet", e.x + (e.dir > 0 ? e.w : -6), e.y + 10, 6, 6); b.vx = e.dir * (120 + this.board.difficulty * 8); b.vy = (i - (n - 1) / 2) * 40; b.data.life = 3; }
            this.sfx("eshot");
          }
          if (e.data.flash > 0) e.data.flash -= dt;
          this.touch(e, 1);
          break;
        }
        case "wasp": {
          if (e.hp <= 0) { e.vy += GRAV * 0.6 * dt; e.y += e.vy * dt; if (e.y > ROWS * TILE) e.dead = true; break; }
          if (!near) break;
          const ph = e.data.ph + this.t * 3;
          const tx = p.x - (dx > 0 ? 24 : -24);
          e.vx += ((tx - e.x) * 1.6 - e.vx) * dt * 1.2; const wv = 100 + this.board.difficulty * 4; e.vx = Math.max(-wv, Math.min(wv, e.vx));
          const ty = Math.min(e.data.baseY + 30, Math.max(20, p.y - 40 + Math.sin(ph) * 22));
          e.vy = (ty - e.y) * 2.4;
          e.x += e.vx * dt; e.y += e.vy * dt; e.dir = e.vx < 0 ? -1 : 1;
          this.touch(e, 1);
          break;
        }
        case "turret": {
          if (e.hp <= 0) { e.state = "dead"; if (e.t > 0.6) e.dead = true; break; }
          if (!near) break;
          e.dir = dx < 0 ? -1 : 1;
          e.data.shootCd -= dt;
          if (e.data.shootCd <= 0 && this.state !== "dying") {
            e.data.shootCd = 1.7 - this.board.difficulty * 0.15; e.data.flash = 0.2;
            const a = Math.atan2(p.y + 10 - (e.y + 10), p.x - e.x); const b = this.mk("ebullet", e.x + e.w / 2 - 3, e.y + 8, 6, 6); b.vx = Math.cos(a) * 130; b.vy = Math.sin(a) * 130; b.data.life = 3; this.sfx("eshot");
          }
          if (e.data.flash > 0) e.data.flash -= dt;
          this.touch(e, 1);
          break;
        }
        case "boss": if (e.data.captain) this.stepCaptain(e, dt, dx); else this.stepBoss(e, dt, dx); break;
        case "hopper": {
          if (e.hp <= 0) { e.state = "dead"; if (e.t > 0.6) e.dead = true; break; }
          if (!near) break;
          e.data.jumpCd -= dt; e.dir = dx < 0 ? -1 : 1;
          if (e.ground) { e.vx *= 0.8; if (e.data.jumpCd <= 0 && Math.abs(dx) < 220) { e.data.jumpCd = 1.1 + this.rnd() * 0.6; e.vy = -(200 + this.board.difficulty * 6); e.vx = e.dir * (70 + Math.min(60, Math.abs(dx) * 0.3)); this.sfx("jump"); } }
          e.vy = Math.min(420, e.vy + GRAV * dt); this.move(e, dt);
          this.touch(e, 1); break;
        }
        case "mplat": {
          const d = e.data; const ph = this.t / d.period * Math.PI * 2 + (d.phase || 0) * Math.PI * 2; const k = (Math.sin(ph) + 1) / 2;
          const nx = d.ox + d.dx * k, ny = d.oy + d.dy * k; d.dxf = nx - e.x; d.dyf = ny - e.y; d.vyf = d.dyf / dt; e.x = nx; e.y = ny; break;
        }
        case "crumble": {
          const d = e.data; d.dxf = 0; d.dyf = 0;
          if (d.state === "shake") { d.t += dt; if (d.t > 0.55) { d.state = "fall"; d.t = 0; e.vy = 0; } }
          else if (d.state === "fall") { e.vy = Math.min(300, e.vy + GRAV * dt); const ny = e.y + e.vy * dt; d.dyf = ny - e.y; d.vyf = e.vy; e.y = ny; d.t += dt; if (e.y > ROWS * TILE + 20) { d.state = "gone"; d.t = 0; } }
          else if (d.state === "gone") { d.t += dt; if (d.t > 3) { d.state = "idle"; e.x = d.ox; e.y = d.oy; e.vy = 0; } }
          break;
        }
        case "crusher": {
          const d = e.data; const c = ((this.t / d.period) + (d.phase || 0)) % 1;
          // 0–0.55 wait up · 0.55–0.68 slam · 0.68–0.8 hold · 0.8–1 rise
          let k = 0; if (c > 0.55 && c <= 0.68) k = (c - 0.55) / 0.13; else if (c > 0.68 && c <= 0.8) k = 1; else if (c > 0.8) k = 1 - (c - 0.8) / 0.2;
          k = Math.max(0, Math.min(1, k)); const ny = d.oy + d.drop * k; d.slamming = c > 0.55 && c <= 0.7; if (d.slamming && k >= 1 && !d.hitDone) { d.hitDone = true; this.shake = Math.max(this.shake, 0.6); this.sfx("stomp"); } if (c < 0.55) d.hitDone = false;
          e.y = ny;
          if ((this.state === "play" || this.state === "boss") && this.invuln <= 0 && this.overlap({ x: e.x + 2, y: e.y + 2, w: e.w - 4, h: e.h - 2 }, this.hit(p))) this.kill();
          break;
        }
        case "spring": {
          if (e.data.k > 0) e.data.k -= dt * 4;
          if ((this.state === "play" || this.state === "boss") && p.vy >= 0 && this.overlap({ x: e.x, y: e.y - 6, w: e.w, h: e.h + 6 }, p)) { p.vy = -440; p.y = e.y - p.h - 1; p.data.jumping = false; e.data.k = 1; this.sfx("jump"); }
          break;
        }
        case "cannon": {
          if (!near) break;
          const d = e.data; d.cd = (d.cd ?? (d.phase || 0) * d.period) - dt;
          if (d.cd <= 0 && this.state !== "dying") { d.cd = d.period; d.flash = 0.15; const b = this.mk("ebullet", e.x + (e.dir > 0 ? 16 : -6), e.y + 5, 6, 6); b.vx = e.dir * 130; b.vy = 0; b.data.life = 4; this.sfx("eshot"); }
          if (d.flash > 0) d.flash -= dt; break;
        }
        case "brick": { if (e.hp <= 0) { e.dead = true; this.level.tiles[Math.floor(e.y / TILE) * this.level.cols + Math.floor(e.x / TILE)] = 0; this.burst(e.x + 8, e.y + 8, 8, "#b08a60", 80, 2); if (this.rnd() < 0.5) { const it = this.mk("item", e.x + 2, e.y, 12, 12); it.vy = -100; it.data.item = 0; } } break; }
        case "bullet": {
          e.x += e.vx * dt; e.y += e.vy * dt; if (e.data.gravity) e.vy += e.data.gravity * dt; e.data.life -= dt;
          if (e.data.life <= 0 || e.x < this.cam - 20 || e.x > this.cam + this.vw + 20 || e.y < -20 || e.y > VH + 20 || this.solidAt(e.x + e.w / 2, e.y + e.h / 2)) { if (!e.data.pierce || e.data.life <= 0 || this.solidAt(e.x + e.w / 2, e.y + e.h / 2)) { e.dead = true; if (this.solidAt(e.x + e.w / 2, e.y + e.h / 2)) this.burst(e.x, e.y, 3, "#ffe9a0", 40, 1); } }
          for (const o of this.ents) { if (o.kind === "crusher" && this.overlap(e, o)) { e.dead = true; this.burst(e.x, e.y, 3, "#ffe9a0", 40, 1); break; } }
          for (const o of this.ents) {
            if (o.dead || o.hp <= 0 || !(o.kind === "grunt" || o.kind === "elite" || o.kind === "wasp" || o.kind === "turret" || o.kind === "boss" || o.kind === "crate" || o.kind === "brick" || o.kind === "hopper")) continue;
            if (o.kind === "boss" && o.state === "sleep") continue;
            if (this.overlap(e, o) && !(e.data.hitSet && e.data.hitSet.has(o))) {
              this.strike(o, e.data.dmg, e.x + e.w / 2, e.y + e.h / 2);
              if (e.data.pierce) { e.data.hitSet = e.data.hitSet || new Set(); e.data.hitSet.add(o); } else e.dead = true;
              if (!e.data.pierce) break;
            }
          }
          break;
        }
        case "ebullet": {
          e.x += e.vx * dt; e.y += e.vy * dt; e.data.life -= dt;
          if (e.data.life <= 0 || this.solidAt(e.x + 3, e.y + 3)) e.dead = true;
          if ((this.state === "play" || this.state === "boss") && this.invuln <= 0 && this.overlap(e, this.hit(p))) { e.dead = true; this.damage(e.data.big ? 2 : 1); }
          break;
        }
        case "item": {
          e.vy = Math.min(300, e.vy + GRAV * dt); this.move(e, dt); e.vx *= 0.9;
          if ((this.state === "play" || this.state === "boss") && this.overlap(e, p)) {
            e.dead = true; const it = e.data.item;
            if (it === 0) { this.bounty += 5; this.sfx("coin"); }
            else if (it === 5) { this.lives = Math.min(5, this.lives + 1); this.sfx("heal"); }
            else if (it === 15) { if (this.faction === "ronin") { this.bounty += 5; this.sfx("coin"); } else { this.hp = Math.min(this.maxHp, this.hp + 1); this.sfx("heal"); } }
            else { this.weapon = (["", "spread", "laser", "flame", "rifle"] as Weapon[])[it]; this.sfx("power"); this.msg = GIFT[this.style][this.weapon][0]; }
            this.say("item", e.x + 6, e.y + 6, { n: it });
            this.pushHud();
          }
          if (e.t > 12) e.dead = true;
          break;
        }
        case "crate": { if (e.hp <= 0) { e.dead = true; } break; }
      }
    }
    this.ents = this.ents.filter((e) => !e.dead);
    // camera
    const target = this.camLock != null ? this.camLock : Math.max(0, Math.min(this.level.endX - this.vw, p.x - this.vw * 0.38));
    this.cam += (target - this.cam) * Math.min(1, dt * 8);
    if (this.camLock != null) this.cam = target;
  }

  hit(p: Ent) { return p.data.crouch ? { ...p, y: p.y + 10, h: p.h - 10 } : p; }
  overlap(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  touch(e: Ent, dmg: number) { if ((this.state === "play" || this.state === "boss") && this.invuln <= 0 && e.hp > 0 && this.overlap(e, this.hit(this.player))) this.damage(dmg, e); }
  /** lose HP; at 0 the life is gone. Knockback away from `from` (or backwards). */
  damage(n: number, from?: Ent) {
    if (this.state !== "play" && this.state !== "boss") return; if (this.invuln > 0) return;
    this.hp -= n;
    if (this.hp <= 0) { this.hp = 0; this.kill(); return; }
    const p = this.player; const away = from ? (p.x + p.w / 2 < from.x + from.w / 2 ? -1 : 1) : -p.dir;
    p.vx = away * 90; p.vy = Math.min(p.vy, -140); p.data.knock = 0.18; this.invuln = 1.1; this.flash = 0.7; this.shake = 0.6; this.hitStop = 0.04;
    p.data.atk = null; p.data.hurtT = 0.35; this.say("hurt", p.x + p.w / 2, p.y + p.h / 2); this.sfx("hurt"); this.pushHud();
  }

  shoot(p: Ent, aim: number, crouch: boolean) {
    const a = (-aim * Math.PI) / 180; const dirx = aim === 90 ? 0 : p.dir; const cx = p.x + p.w / 2 + dirx * 12, cy = p.y + (crouch ? 18 : 10);
    const fire = (ang: number, speed: number, dmg: number, extra: any = {}) => { const b = this.mk("bullet", cx - 3, cy - 3, 6, 6); b.vx = Math.cos(ang) * speed * (dirx === 0 ? 1 : 1); b.vy = Math.sin(ang) * speed; b.data = { life: 1.2, dmg, ...extra }; if (dirx === 0) { b.vx = 0; b.vy = -speed; } };
    const base = dirx < 0 ? Math.PI - a : a;
    switch (this.weapon) {
      case "rifle": fire(base, BULLET, 1.25); this.fireCd = 0.16; break;
      case "spread": for (const off of [-0.26, 0, 0.26]) fire(base + off, BULLET * 0.95, 1); this.fireCd = 0.24; break;
      case "laser": fire(base, BULLET * 1.7, 2, { pierce: true, laser: true, life: 0.6 }); this.fireCd = 0.3; break;
      case "flame": fire(base + (this.rnd() - 0.5) * 0.2, BULLET * 0.6, 1, { flame: true, gravity: 260, life: 0.55 }); this.fireCd = 0.07; break;
    }
    p.data.muzzle = 0.09; this.say("shot", cx, cy, { a: aim, d: p.dir }); this.sfx(this.weapon === "laser" ? "laser" : "shot");
  }

  /** hurts one enemy; true if it was there to be hurt */
  strike(o: Ent, dmg: number, x: number, y: number) {
    if (o.dead || o.hp <= 0 || !HURT.has(o.kind) || (o.kind === "boss" && (o.state === "sleep" || o.state === "enter"))) return false;
    o.hp -= dmg * this.mul; o.data.hurt = 0.14; this.pow = Math.min(1, this.pow + (o.kind === "crate" || o.kind === "brick" ? 0 : dmg * 0.007)); this.burst(x, y, 5, "#fff2b0", 70, 1); if (o.hp <= 0) this.onKill(o); else this.sfx("hit"); return true;
  }
  /** three cuts, one after the other; up, down in the air (and he bounces off what he hits); arrows and shots are cut out of the air */
  cut(p: Ent, aim: number, dt: number, press: boolean) {
    let a = p.data.atk; if (press) p.data.want = 0.18; else if (p.data.want > 0) p.data.want -= dt; if (p.data.rest > 0) { p.data.rest -= dt; if (p.data.rest <= 0) p.data.next = 0; }
    if (a) { a.t += dt; if (a.t >= CUTS[a.n].t * (p.data.want > 0 && a.n < 2 ? 0.72 : 1)) { p.data.next = (a.n + 1) % 3; p.data.rest = 0.35; a = p.data.atk = null; } }
    if (!a && p.data.want > 0) { p.data.want = 0; a = p.data.atk = { n: p.data.next || 0, t: 0, aim: aim === 90 || aim === 45 ? 90 : aim < 0 ? -90 : 0, hit: new Set() }; this.sfx(a.n === 2 ? "heavy" : "swing"); this.say("slash", p.x + p.w / 2, p.y + p.h / 2, { n: a.n, a: a.aim, d: p.dir, e: this.weapon === "flame" ? 1 : 0 });
      if (this.weapon === "spread") { const b = this.mk("bullet", p.x + p.w / 2 + p.dir * 14 - 6, p.y + (a.aim === 90 ? -14 : 4), 12, 20); b.vx = a.aim ? 0 : p.dir * 250; b.vy = a.aim === 90 ? -250 : a.aim === -90 ? 250 : 0; b.data = { life: 0.5, dmg: 1, pierce: true, wave: true }; } }
    if (!a || a.t < 0.05 || a.t > CUTS[a.n].at + 0.12) return; const r = CUTS[a.n].r + (this.weapon === "flame" ? 10 : 0), cx = p.x + p.w / 2, box = a.aim === 90 ? { x: cx - 24, y: p.y - r + 8, w: 48, h: r + 6 } : a.aim === -90 ? { x: cx - 18, y: p.y + 14, w: 36, h: r } : { x: p.dir > 0 ? cx - 4 : cx + 4 - r, y: p.y - 6, w: r, h: 40 }, d = CUTS[a.n].d + (this.weapon === "flame" ? 1 : 0);
    for (const o of this.ents) { if (o.dead || a.hit.has(o) || o === p || !this.overlap(box, o)) continue; if (o.kind === "ebullet") { o.dead = true; this.pow = Math.min(1, this.pow + 0.02); this.say("cut", o.x + 3, o.y + 3); this.sfx("block"); continue; } if (a.t < CUTS[a.n].at) continue; if (this.strike(o, d, Math.max(box.x, Math.min(box.x + box.w, o.x + o.w / 2)), Math.max(p.y, Math.min(p.y + 28, o.y + o.h / 2)))) { a.hit.add(o); if (a.n === 2) this.shake = Math.max(this.shake, 0.3); this.hitStop = Math.max(this.hitStop, a.n === 2 ? 0.05 : 0.025); if (a.aim === -90) p.vy = -210; if ((o.kind === "grunt" || o.kind === "elite") && o.hp > 0) { o.data.push = 0.12; o.vx = p.dir * 120; } } }
  }
  loose(p: Ent, aim: number, crouch: boolean) {
    const a = (-aim * Math.PI) / 180, dx = aim === 90 ? 0 : p.dir, base = dx < 0 ? Math.PI - a : a, one = (off: number) => { const b = this.mk("bullet", p.x + p.w / 2 + dx * 12 - 3, p.y + (crouch ? 18 : 9), 6, 6); b.vx = dx === 0 ? Math.sin(off) * 330 : Math.cos(base + off) * 330; b.vy = dx === 0 ? -330 : Math.sin(base + off) * 330; b.data = { life: 1.1, dmg: 2, arrow: true, ...(this.weapon === "laser" ? { pierce: true, light: true } : {}) }; };
    if (this.weapon === "laser") for (const o of [-0.14, 0, 0.14]) one(o); else one(0); this.bowCd = 0.62; p.data.shot = 0.34; this.sfx("bow"); this.say("arrow", p.x + p.w / 2, p.y + 10, { d: p.dir, a: aim });
  }
  /** the faction's power: comes down on the thickest crowd in sight, and nothing can touch him meanwhile */
  cast(p: Ent) {
    const L = this.ents.filter((o) => !o.dead && o.hp > 0 && FOE.has(o.kind) && o.state !== "sleep" && Math.abs(o.x - p.x) < 260 && o.x > this.cam && o.x < this.cam + this.vw); let best = p.x + p.dir * 90, n = -1; for (const o of L) { const c = L.filter((q) => Math.abs(q.x - o.x) < 110).reduce((k, q) => k + (q.kind === "boss" ? 6 : 1), 0); if (c > n) { n = c; best = o.x + o.w / 2; } }
    this.pow = 0; this.casting = 1.35; this.castHits = 0; this.castX = best; p.dir = best < p.x ? -1 : 1; p.data.atk = null; this.invuln = Math.max(this.invuln, 1.6); p.data.safe = 1.6; this.sfx("cast"); this.say("cast", best, p.y + p.h, { d: p.dir }); this.pushHud();
  }
  magic(dt: number) { const t0 = this.casting; this.casting -= dt; for (const [at, d] of [[0.75, 5], [0.35, 4]] as [number, number][]) if (t0 > at && this.casting <= at) { this.shake = 1.1; this.sfx("strike"); this.say("strike", this.castX, 0); for (const o of [...this.ents]) if (Math.abs(o.x + o.w / 2 - this.castX) < 165) { if (o.kind === "ebullet") o.dead = true; else if (o.kind !== "brick") this.strike(o, d, o.x + o.w / 2, o.y + o.h / 2); } } if (this.casting < 0) this.casting = 0; }

  onKill(o: Ent) {
    if (o.kind === "brick") { this.sfx("crate"); return; }
    if (o.kind === "crate") { this.burst(o.x + 8, o.y + 8, 10, "#c8a070", 90, 2); const roll = this.rnd(); const it = this.mk("item", o.x + 2, o.y, 12, 12); it.vy = -120; it.data.item = roll < 0.32 ? 0 : roll < 0.5 ? 15 : roll < 0.66 ? 1 : roll < 0.8 ? 2 : roll < 0.92 ? 3 : 5; this.sfx("crate"); return; }
    this.kills++; this.pow = Math.min(1, this.pow + (o.kind === "elite" ? 0.07 : 0.05)); this.say("kill", o.x + o.w / 2, o.y + o.h / 2, { e: o.id }); this.bounty += KILL_BOUNTY[o.kind] || 0;
    this.burst(o.x + o.w / 2, o.y + o.h / 2, 12, o.kind === "wasp" ? "#f8c840" : "#9be080", 100, 2);
    if (o.kind === "wasp") { o.vy = -60; } else if (o.kind === "boss") { this.onBossDown(o); } else { o.t = 0; }
    this.sfx(o.kind === "boss" ? "bossdie" : "kill"); this.hitStop = 0.03;
    // bounty tag pops out of anything that isn't a boss
    if (o.kind !== "boss") { const roll = this.rnd(); if (roll < 0.42) { const it = this.mk("item", o.x + o.w / 2 - 6, o.y, 12, 12); it.vy = -140; it.vx = (this.rnd() - 0.5) * 60; it.data.item = roll < 0.3 ? 0 : 15; } }
    this.pushHud();
  }

  kill() {
    if (this.state !== "play" && this.state !== "boss") return;
    const p = this.player; p.vx = -p.dir * 60; p.vy = -200; p.t = 0; this.shake = 1; this.flash = 1; this.hitStop = 0.08;
    p.data.atk = null; p.data.roll = 0; this.casting = 0; this.say("die", p.x + p.w / 2, p.y + p.h / 2); this.sfx("die"); this.setState("dying");
  }
  /** the floor under a ceiling, if there is one: where somebody can stand */
  stand(px: number) { const c = Math.floor(px / TILE); let y = 0; while (y < ROWS && this.tile(c, y) === 1) y++; if (y >= ROWS) y = 0; while (y < ROWS && this.tile(c, y) !== 1) y++; return Math.min(ROWS - 1, y) * TILE; }
  respawn() {
    const p = this.player; p.x = this.camLock != null ? this.camLock + 30 : this.checkpoint; p.y = this.stand(p.x + p.w / 2) - p.h - 26; p.vx = 0; p.vy = 0; this.invuln = 2.2; this.weapon = "rifle"; this.hp = this.maxHp;
    for (const e of this.ents) if (e.kind === "ebullet") e.dead = true;
    this.setState(this.camLock != null ? "boss" : "play");
  }

  stepBoss(e: Ent, dt: number, dx: number) {
    const p = this.player;
    if (e.state === "sleep") return;
    if (e.hp <= 0) { e.state = "dead"; if (e.t > 2) e.dead = true; return; }
    e.data.hurt = Math.max(0, (e.data.hurt || 0) - dt);
    if (e.state === "enter") { e.state = "walk"; e.t = 0; e.data.pat = 0; }
    e.dir = dx < 0 ? -1 : 1;
    const d = this.board.difficulty;
    if (e.state === "walk") {
      e.vx = e.dir * (28 + d * 6); if (Math.abs(dx) < 70) e.vx = -e.dir * 20;
      e.vy = Math.min(420, e.vy + GRAV * dt); this.move(e, dt, false);
      if (e.t > 1.6 + this.rnd()) { e.state = this.rnd() < 0.6 ? "fire" : "leap"; e.t = 0; }
    } else if (e.state === "fire") {
      e.vx = 0; e.vy = Math.min(420, e.vy + GRAV * dt); this.move(e, dt, false);
      const shots = 3 + d; const gap = 0.28;
      const k = Math.floor(e.t / gap);
      if (k < shots && e.data.lastShot !== k) {
        e.data.lastShot = k; e.data.flash = 0.15;
        const a = Math.atan2(p.y + 12 - (e.y + 20), p.x + 6 - (e.x + (e.dir > 0 ? e.w : 0))) + (this.rnd() - 0.5) * 0.25;
        const b = this.mk("ebullet", e.x + (e.dir > 0 ? e.w : -8), e.y + 18, 8, 8); b.vx = Math.cos(a) * (140 + d * 10); b.vy = Math.sin(a) * (140 + d * 10); b.data.life = 3.5; b.data.big = true; this.sfx("eshot");
      }
      if (e.t > shots * gap + 0.6) { e.state = "walk"; e.t = 0; e.data.lastShot = -1; }
    } else if (e.state === "leap") {
      if (e.t < 0.35) { e.vx = 0; }
      else if (!e.data.jumped) { e.data.jumped = true; e.vy = -300; e.vx = e.dir * 120; this.sfx("jump"); }
      e.vy = Math.min(420, e.vy + GRAV * dt); const wasAir = !e.ground; this.move(e, dt, false);
      if (e.data.jumped && wasAir && e.ground) { this.shake = 1.2; this.burst(e.x + e.w / 2, e.y + e.h, 14, "#c0a070", 120, 2); this.sfx("stomp"); e.state = "walk"; e.t = 0; e.data.jumped = false; e.vx = 0; }
    }
    if (e.data.flash > 0) e.data.flash -= dt;
    this.touch(e, 2);
  }
  stepCaptain(e: Ent, dt: number, dx: number) {
    const p = this.player;
    if (e.state === "sleep") return;
    if (e.hp <= 0) { e.state = "dead"; if (e.t > 1.6) e.dead = true; return; }
    e.data.hurt = Math.max(0, (e.data.hurt || 0) - dt);
    if (e.state === "enter") { e.state = "walk"; e.t = 0; }
    e.dir = dx < 0 ? -1 : 1; const d = this.board.difficulty;
    if (e.state === "walk") {
      e.vx = e.dir * (40 + d * 3); if (Math.abs(dx) < 60) e.vx = -e.dir * 30;
      e.vy = Math.min(420, e.vy + GRAV * dt); this.move(e, dt, false);
      if (e.t > 1.2 + this.rnd() * 0.8) { e.state = this.rnd() < 0.55 ? "burst" : "leap"; e.t = 0; e.data.lastShot = -1; }
    } else if (e.state === "burst") {
      e.vx = 0; e.vy = Math.min(420, e.vy + GRAV * dt); this.move(e, dt, false);
      const shots = 3, gap = 0.22; const k = Math.floor(e.t / gap);
      if (k < shots && e.data.lastShot !== k) { e.data.lastShot = k; e.data.flash = 0.12; const b = this.mk("ebullet", e.x + (e.dir > 0 ? e.w : -6), e.y + 14, 6, 6); b.vx = e.dir * (150 + d * 5); b.vy = (k - 1) * 30; b.data.life = 3; this.sfx("eshot"); }
      if (e.t > shots * gap + 0.5) { e.state = "walk"; e.t = 0; }
    } else if (e.state === "leap") {
      if (!e.data.jumped) { e.data.jumped = true; e.vy = -290; e.vx = e.dir * 140; this.sfx("jump"); }
      e.vy = Math.min(420, e.vy + GRAV * dt); const wasAir = !e.ground; this.move(e, dt, false);
      if (e.data.jumped && wasAir && e.ground) { e.state = "walk"; e.t = 0; e.data.jumped = false; e.vx = 0; this.burst(e.x + e.w / 2, e.y + e.h, 8, "#c0a070", 90, 2); }
    }
    if (e.data.flash > 0) e.data.flash -= dt;
    this.touch(e, 2);
  }
  won = 0; msgT = 0; msgFor: string | null = null;
  onBossDown(e: Ent) {
    this.bounty += this.board.boss.bounty; this.shake = 2; this.flash = 1; this.hitStop = 0.25;
    this.say("bossdown", e.x + e.w / 2, e.y + e.h / 2);
    for (const o of this.ents) if (o.kind === "ebullet") o.dead = true;
    this.won = 1.5; this.invuln = 9;
  }

}

export function boardByN(n: number) { return BOARDS.find((b) => b.n === n) || BOARDS[0]; }
