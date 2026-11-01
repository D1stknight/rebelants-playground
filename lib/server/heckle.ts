// Ant-Thony's heckler: one line from him after a run, in a bubble with his face (components/HeckleBubble.tsx).
//
// The games already tell the server when a run ends (the same places that count badges). Each of those
// calls queueHeckle() with the facts. It decides here, fast and on Redis only, whether he talks:
//   always on a big moment (ultra/rare, 1st place, a personal best, a streak, the first run of the day,
//   a player's first runs), else heckleChance % of the time; never more than once per heckleCooldownSec;
//   never for a player who muted him or a game the console keeps quiet.
// The line itself is written later, when the player's screen asks (/api/heckle/next): the economy's
// brain door (POST /api/anthony/reply, short mode) writes it. So a game's API never waits on him.
// He only comments: he never changes a result, never hands out points, never says what anything is worth.
// Nothing here ever throws into a game.

import { redis } from "./redis";
import { etDay } from "./day";
import { loadLiveConfig } from "./gameRuns";

const ECONOMY_BASE_URL = process.env.ECONOMY_BASE_URL || "https://economy.rebelants.io";
const SERVICE_API_KEY = process.env.SERVICE_API_KEY || "";

export type HeckleGame = "shuffle" | "tunnel" | "gp" | "descent" | "bounty" | "siege" | "raid" | "faction-wars";

const GAME: Record<HeckleGame, { name: string; about: string; showAfterMs: number; hold?: boolean }> = {
  shuffle: { name: "Queen's Egg Shuffle", about: "eggs are shuffled, the player tracks one and picks; it hatches empty, common, rare or ultra", showAfterMs: 2500 },
  tunnel: { name: "Ant Tunnel", about: "a maze run collecting crumbs and crystals against the clock", showAfterMs: 1200 },
  gp: { name: "Rebel Grand Prix", about: "a kart race against seven rivals", showAfterMs: 1500 },
  descent: { name: "Hive Descent", about: "a dungeon dive, floor by floor, down to the twin queens on floor 10", showAfterMs: 1200 },
  bounty: { name: "Bounty Hunters", about: "clearing boards of monsters, up to board 12", showAfterMs: 1200 },
  siege: { name: "The Siege", about: "defending the colony against waves of attackers, up to wave 12", showAfterMs: 1200 },
  raid: { name: "The Raid", about: "a squad of ants raids an enemy nest; some carriers survive and bring back a crate", showAfterMs: 0, hold: true },
  "faction-wars": { name: "Faction Wars", about: "turn-based ant battles between factions, against the AI or another player", showAfterMs: 1500 },
};

export type HeckleFacts = {
  /** What happened, plain words for him ("scored 3,200 and cleared the tunnel in 31 s"). */
  text: string;
  /** Higher is better (score, floor, board, wave); used for the personal best. Omit when it does not apply. */
  score?: number;
  /** A win (true), a loss / empty result (false), or neither (omit). Drives the streaks. */
  good?: boolean;
  /** Always worth a line (ultra, 1st place, a full clear...). */
  big?: string;
  /** The player's display name, when the game has it. */
  name?: string;
};

type Pending = { game: HeckleGame; scene: string; name?: string; readyAt: number; hold?: boolean; at: number };

const K = {
  pending: (u: string) => "ra:heckle:pending:" + u,
  cool: (u: string) => "ra:heckle:cool:" + u,
  mute: (u: string) => "ra:heckle:mute:" + u,
  hist: (u: string, g: string) => "ra:heckle:hist:" + u + ":" + g,
  best: (u: string, g: string) => "ra:heckle:best:" + u + ":" + g,
  runs: (u: string) => "ra:heckle:runs:" + u,
  day: (u: string, d: string) => "ra:heckle:day:" + u + ":" + d,
};

const DAY = 24 * 3600;

export async function isMuted(userId: string): Promise<boolean> {
  return !!(await redis.get(K.mute(userId)).catch(() => null));
}

export async function setMuted(userId: string, muted: boolean): Promise<void> {
  if (muted) {
    await redis.set(K.mute(userId), "1");
    await redis.del(K.pending(userId)).catch(() => 0);
  } else {
    await redis.del(K.mute(userId));
  }
}

/** After a run: maybe line him up to say something about it. Fast, never throws. */
export async function queueHeckle(userId: string, game: HeckleGame, f: HeckleFacts): Promise<void> {
  try {
    if (!userId || !SERVICE_API_KEY) return;
    const cfg = await loadLiveConfig();
    if (cfg.heckleOn === false || cfg.heckleGamesOff?.[game]) return;
    if (await isMuted(userId)) return;

    // what he knows about this player's runs (kept even when he stays quiet, so streaks are real)
    const histKey = K.hist(userId, game);
    const prev = (((await redis.lrange(histKey, 0, 4).catch(() => [])) || []) as any[]).map((x) => (typeof x === "string" ? JSON.parse(x) : x)).reverse();
    await redis.lpush(histKey, JSON.stringify({ t: f.text.slice(0, 140), g: f.good ?? null }));
    await redis.ltrim(histKey, 0, 5);
    await redis.expire(histKey, 14 * DAY);
    const runs = Number(await redis.incr(K.runs(userId)).catch(() => 99));
    if (runs === 1) await redis.expire(K.runs(userId), 365 * DAY).catch(() => 0);

    let pb = false;
    if (typeof f.score === "number" && f.score > 0) {
      const old = Number(await redis.get(K.best(userId, game)).catch(() => 0)) || 0;
      if (f.score > old) {
        await redis.set(K.best(userId, game), String(f.score), { ex: 90 * DAY });
        pb = old > 0; // a first run is not a personal best
      }
    }
    const firstToday = !!(await redis.set(K.day(userId, etDay()), "1", { nx: true, ex: 2 * DAY }).catch(() => null));

    const results = [...prev.map((p: any) => p.g), f.good ?? null];
    const tail = (v: boolean) => { let n = 0; for (let i = results.length - 1; i >= 0 && results[i] === v; i--) n++; return n; };
    const losing = f.good === false ? tail(false) : 0;
    const winning = f.good === true ? tail(true) : 0;

    const moments: string[] = [];
    if (runs <= 3) moments.push("This is one of their very first runs in the Playground: welcome them, be warm, a light tease at most, no roast.");
    if (f.big) moments.push("Big moment: " + f.big + ".");
    if (pb) moments.push("That is a new personal best for them in this game.");
    if (losing >= 3) moments.push("That makes " + losing + " bad results in a row in this game.");
    if (winning >= 3) moments.push("That makes " + winning + " good results in a row in this game.");
    if (firstToday && runs > 3) moments.push("It is their first run of the day.");

    const chance = Math.max(0, Math.min(100, Number(cfg.heckleChance ?? 25)));
    if (!moments.length && Math.random() * 100 >= chance) return;

    const cooldown = Math.max(0, Number(cfg.heckleCooldownSec ?? 120));
    if (cooldown > 0) {
      const free = await redis.set(K.cool(userId), "1", { nx: true, ex: cooldown }).catch(() => null);
      if (!free && !f.big) return; // a really big moment may still talk through the quiet time
    }

    const g = GAME[game];
    const recent = prev.length ? " Their earlier results in this game, oldest first: " + prev.map((p: any) => p.t).join("; ") + "." : "";
    const scene =
      "A player just finished a run of " + g.name + " in the Rebel Ants Playground (" + g.about + "). " +
      "What happened: " + f.text + "." + recent + (moments.length ? " " + moments.join(" ") : "") +
      " React to this run, to them.";
    const p: Pending = { game, scene: scene.slice(0, 1400), name: f.name, readyAt: Date.now() + g.showAfterMs, hold: g.hold, at: Date.now() };
    await redis.set(K.pending(userId), JSON.stringify(p), { ex: 180 });
  } catch {
    /* he stays quiet; the game goes on */
  }
}

export type HeckleOut = { line?: string; game?: string; waitMs?: number; hold?: boolean };

/** The player's screen asks: his line, once (or how long to wait for it). */
export async function takeHeckle(userId: string, release = false): Promise<HeckleOut> {
  const raw = await redis.get(K.pending(userId)).catch(() => null);
  if (!raw) return {};
  const p: Pending = typeof raw === "string" ? JSON.parse(raw) : (raw as any);
  if (p.hold && !release) return { hold: true, game: p.game };
  const wait = p.readyAt - Date.now();
  if (wait > 150) return { waitMs: Math.min(wait, 15000), game: p.game };
  // take it (only one screen gets it)
  const took = await redis.del(K.pending(userId)).catch(() => 0);
  if (!took) return {};
  const line = await askAnthony(userId, p);
  return line ? { line, game: p.game } : {};
}

async function askAnthony(userId: string, p: Pending): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const r = await fetch(ECONOMY_BASE_URL + "/api/anthony/reply", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + SERVICE_API_KEY },
      body: JSON.stringify({ scene: p.scene, member: { userId, ...(p.name ? { name: p.name.slice(0, 64) } : {}) }, spoken: false, short: true }),
      signal: ctrl.signal,
    });
    const j: any = await r.json().catch(() => null);
    const line = r.ok && j?.ok && typeof j.reply === "string" ? j.reply.trim() : "";
    return line ? line.slice(0, 280) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
