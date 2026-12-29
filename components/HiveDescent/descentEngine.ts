// components/HiveDescent/descentEngine.ts
// Hive Descent v3 — deterministic card-battle roguelite engine. No React, no three.js.
// Every random draw comes from the daily seed, so everyone fights the same hive today.

import { BIOMES, getBiome, type Biome } from "./biomes";
import { ENEMIES, type EnemyKind } from "./enemies";
import { RELICS, type Relic } from "./relics";
import { DESCENT_CASHOUT_FLOORS, DESCENT_TOTAL_FLOORS, DESCENT_DEATH_PENALTY, getDescentFaction, type DescentFaction } from "../../lib/descentConfig";
import { floorPrize, descentLevel, type DescentLevel, type DescentLevelId } from "../../lib/descentLevels";
import { FACTION_POOL, upgradeCard, CARD_POOL, starterDeck, type Card } from "../../lib/descentCards";

// ── Seeded RNG ────────────────────────────────────────────────────────────────
function hash32(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
/** Deterministic 0..1 for a (seed, scope) pair. */
export function roll(seed: string, scope: string): number {
  let x = hash32(seed + "|" + scope) || 1;
  x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0;
  return (x >>> 0) / 4294967296;
}

// ── Constants ─────────────────────────────────────────────────────────────────
export const BASE_MAX_HP = 100;
export const BASE_ENERGY = 3;
export const HAND_SIZE = 5;
export const HEAL_REWARD = 30;
export const BURN_DAMAGE = 3;
// The Ronin rule, the same in every game: the strongest of all, but no master, so nobody heals the Ronin. No Mend, no rest, no
// healing cards. Only cutting down an enemy gives some health back.
export const isRonin = (r: { factionId: string }) => r.factionId === "ronin";
export const RONIN_BLOOD = 3;
const healingCard = (c: Card) => !!(c.effect.heal || c.effect.lifesteal || c.effect.power === "regen");
const ENEMY_HP_SCALE = 0.10, ENEMY_DMG_SCALE = 0.06;
const ENEMY_HP_BASE = 0.8, ENEMY_DMG_BASE = 0.55;   // archetype stats were tuned for the old real-time game

export const ALL_FACTION_IDS = ["ashigaru", "ronin", "samurai", "bushi", "warrior", "shogun", "buke", "kenshi", "wokou", "sohei", "yamabushi"] as const;

// They are ants — the hive's own castes, hollowed out by the corruption.
export const ENEMY_NAMES: Record<EnemyKind, string> = {
  scout_beetle: "Hollowed Scout", worker_drone: "Husk Worker", spider_drone: "Webbed Forager", crystal_mite: "Shardback Drone",
  spider_queen: "The Brood Mother", flame_wasp: "Ember Soldier", ice_mantis: "Frostbitten Major", acid_slug: "Bile Carrier",
  twin_mantis: "The Twin Generals", elite_guard: "Royal Guard", the_queen: "Corrupted Queen",
};

// ── Types ─────────────────────────────────────────────────────────────────────
export type IntentKind = "attack" | "heavy" | "multi" | "guard" | "buff" | "special" | "pierce" | "hex" | "cover";
export type Intent = { kind: IntentKind; dmg: number; hits: number; label: string; hint: string; /** a thinking enemy says what made it choose this */ why?: string };

export type Enemy = {
  id: number; kind: EnemyKind; name: string; factionId: string; isBoss: boolean; scale: number;
  hp: number; maxHp: number; block: number; strength: number; baseDmg: number;
  poison: number; burn: number; stun: number; vulnerable: number; weak: number;
  intent: Intent; turn: number; alive: boolean;
  stage?: number;               // the Queen: 1 → 2 at two thirds, 3 at one third
};

export type Player = {
  hp: number; maxHp: number; block: number;
  energy: number; maxEnergy: number;
  strength: number; tempStrength: number;
  vulnerable: number; weak: number;
  powers: Record<string, number>;
  // relic-derived
  dmgMult: number; critChance: number; healOnKill: number; ignite: boolean; reviveOnce: boolean; dodge: number; rebelMult: number; doubleHit: number; specialDiscount: number;
};

export type Who = "player" | { enemy: number };
export type Ev =
  | { t: "play"; card: Card; target: number | null }
  | { t: "finisher"; target: number }
  | { t: "anim"; who: Who; anim: "attack" | "defend" | "magic" | "trick" | "hit" | "win" | "lose" | "power" | "cast" | "focus" }
  | { t: "dmg"; who: Who; amount: number; blocked: number; crit?: boolean; kind?: "poison" | "burn" | "thorns" | "self" }
  | { t: "dodge" }
  | { t: "block"; who: Who; amount: number }
  | { t: "heal"; who: Who; amount: number }
  | { t: "status"; who: Who; status: string; amount: number }
  | { t: "draw"; n: number }
  | { t: "text"; text: string; tone?: "good" | "bad" | "info" | "boom" }
  | { t: "enemyDown"; enemy: number; name: string; rebel: number }
  | { t: "playerDown"; revived: boolean }
  | { t: "floorClear"; floor: number; rebel: number }
  | { t: "turn"; n: number };

export type RewardOffer = { kind: "card"; card: Card; title: string; desc: string } | { kind: "relic"; relic: Relic; title: string; desc: string } | { kind: "heal"; title: string; desc: string } | { kind: "hone"; title: string; desc: string } | { kind: "cashout"; title: string; desc: string } | { kind: "skip"; title: string; desc: string };
export type Phase = "intro" | "battle" | "reward" | "path" | "room" | "dead" | "victory" | "cashout";

// ── Tunnels: after every boon you choose how to reach the next floor ──────────
export type TunnelKind = "hunt" | "royal" | "camp" | "shrine" | "smuggler";
export const TUNNELS: Record<TunnelKind, { name: string; text: string; color: string }> = {
  hunt: { name: "Hunting tunnel", text: "You catch them tired: enemies start with 15% less health.", color: "#f0a35a" },
  royal: { name: "Royal tunnel", text: "Enemies have 35% more health and hit harder. The boon after it is rare or better, with a relic.", color: "#ff5f8f" },
  camp: { name: "Ember camp", text: "Rest or sharpen a card first. No boon after the fight.", color: "#ffcf6b" },
  shrine: { name: "Old shrine", text: "A bargain waits: burn a card, or pay in blood for power.", color: "#b48cff" },
  smuggler: { name: "Smuggler", text: "Spend REBEL you have not banked on cards, relics and upgrades.", color: "#6fd6a8" },
};
export type RoomAct = { id: string; title: string; desc: string; pick?: "upgrade" | "remove" | "copy"; cost?: number; card?: Card; relic?: Relic; used?: boolean; blocked?: string };
export type Room = { kind: "camp" | "shrine" | "smuggler"; acts: RoomAct[] };

export type Run = {
  seed: string; factionId: string; faction: DescentFaction; level: DescentLevelId;
  /** the Block you stood behind when the enemies struck, the last two turns */ wall: number[];
  floor: number; enemies: Enemy[];
  player: Player; relics: Relic[];
  deck: Card[];                 // the run's full deck (persists between floors)
  draw: Card[]; hand: Card[]; discard: Card[]; exhaust: Card[];
  turnNo: number; rng: number;
  /** the finishing move chosen before the run (an id of components/fight/finishers), once per run */
  finisher: string | null; finisherUsed: boolean;
  unbanked: number; banked: number; phase: Phase;
  rewardOffers: RewardOffer[];
  paths: TunnelKind[]; tunnel: TunnelKind; room: Room | null; pending: RoomAct | null; trail: TunnelKind[];
  startedAt: number; turns: number; kills: number; crits: number; cardsPlayed: number; maxFloorReached: number;
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const clone = (r: Run): Run => ({ ...r, player: { ...r.player, powers: { ...r.player.powers } }, enemies: r.enemies.map((e) => ({ ...e, intent: { ...e.intent } })), draw: [...r.draw], hand: [...r.hand], discard: [...r.discard], exhaust: [...r.exhaust], relics: [...r.relics], deck: [...r.deck], paths: [...r.paths], trail: [...r.trail], wall: [...r.wall], room: r.room ? { ...r.room, acts: r.room.acts.map((a) => ({ ...a })) } : null });
function nextRoll(run: Run, tag: string): number { run.rng++; return roll(run.seed, `${tag}.${run.rng}`); }
function shuffle<T>(run: Run, arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(nextRoll(run, "shuf") * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const levelOf = (run: Run): DescentLevel => descentLevel(run.level);
export function biomeOf(run: Run): Biome { return getBiome(run.floor); }
export function canCashOut(run: Run): boolean { return DESCENT_CASHOUT_FLOORS.includes(run.floor); }
export function aliveEnemies(run: Run): Enemy[] { return run.enemies.filter((e) => e.alive); }
export function cardCost(run: Run, card: Card): number { return card.rarity === "faction" ? Math.max(0, card.cost - run.player.specialDiscount) : card.cost; }

// ── Enemy generation ──────────────────────────────────────────────────────────
function floorLineup(floor: number): EnemyKind[] {
  const b = getBiome(floor); const kinds = b.enemyTypes as EnemyKind[];
  if (floor === 4) return ["spider_queen"];
  if (floor === 8) return ["twin_mantis"];
  if (floor === 10) return ["elite_guard", "the_queen", "elite_guard"];
  const n = floor <= 2 || floor === 3 || floor === 5 ? 2 : 3;
  return Array.from({ length: n }, (_, i) => kinds[i % kinds.length]);
}
function bossHp(kind: EnemyKind): number { return kind === "spider_queen" ? 90 : kind === "twin_mantis" ? 130 : kind === "the_queen" ? 180 : kind === "elite_guard" ? 55 : ENEMIES[kind].hp; }
function pickEnemyFaction(seed: string, playerFaction: string, floor: number, idx: number): string {
  const pool = ALL_FACTION_IDS.filter((f) => f !== playerFaction);
  return pool[Math.floor(roll(seed, `ef${floor}.${idx}`) * pool.length)];
}
const levelHp = (run: Run, floor: number, boss: boolean) => { const L = levelOf(run); return floor === DESCENT_TOTAL_FLOORS ? (boss ? L.queen : L.guards) : L.hp; };
function makeEnemy(run: Run, floor: number, idx: number, kind: EnemyKind, packSize = 1): Enemy {
  const arch = ENEMIES[kind]; const isBoss = !!arch.isBoss;
  const pack = packSize >= 3 ? 0.8 : 1;   // three-enemy floors: each one hits/lives a little less
  const scaleHp = (1 + ENEMY_HP_SCALE * (floor - 1)) * (packSize >= 3 ? 0.9 : 1), scaleDmg = (1 + ENEMY_DMG_SCALE * (floor - 1)) * pack;
  const hp = Math.round((isBoss || kind === "elite_guard" ? bossHp(kind) : arch.hp * ENEMY_HP_BASE) * (isBoss ? 1 : scaleHp) * levelHp(run, floor, isBoss));
  const L = levelOf(run), last = floor === DESCENT_TOTAL_FLOORS, dmgK = last ? L.queenDmg : L.dmg;
  const e: Enemy = {
    id: floor * 10 + idx, kind, name: ENEMY_NAMES[kind], factionId: pickEnemyFaction(run.seed, run.factionId, floor, idx), isBoss, scale: kind === "the_queen" ? 1.5 : isBoss ? 1.3 : kind === "elite_guard" ? 1.12 : 1,
    hp, maxHp: hp, block: 0, strength: 0, baseDmg: Math.max(3, Math.round(arch.damage * (isBoss ? 0.5 : ENEMY_DMG_BASE) * scaleDmg * dmgK)),
    poison: 0, burn: 0, stun: 0, vulnerable: 0, weak: 0,
    intent: { kind: "attack", dmg: 0, hits: 1, label: "", hint: "" }, turn: 0, alive: true,
  };
  e.intent = rollIntent(run, e);
  return e;
}
function rollIntent(run: Run, e: Enemy): Intent {
  const dmg = e.baseDmg + e.strength;
  if (e.isBoss && e.turn > 0 && e.turn % 3 === 2) { const d = Math.round(dmg * 0.6); return { kind: "special", dmg: d, hits: 3, label: `☠ ${e.name.replace(/^The /i, "").replace(/^THE /, "")} unleashes`, hint: `${d} × 3` }; }
  const r = roll(run.seed, `in${run.floor}.${e.id}.${e.turn}`);
  if (r < 0.45) return { kind: "attack", dmg, hits: 1, label: "⚔ Attack", hint: `${dmg}` };
  if (r < 0.62) { const d = Math.round(dmg * 1.6); return { kind: "heavy", dmg: d, hits: 1, label: "⚠ Heavy", hint: `${d}` }; }
  if (r < 0.75) { const d = Math.max(2, Math.round(dmg * 0.45)); return { kind: "multi", dmg: d, hits: 3, label: "⚔ Frenzy", hint: `${d} × 3` }; }
  if (r < 0.88) return { kind: "guard", dmg: 0, hits: 0, label: "🛡 Power Up", hint: `+${8 + run.floor} Block` };
  return { kind: "buff", dmg: 0, hits: 0, label: "↑ Enrage", hint: "+2 Strength" };
}

/** On the hard levels an enemy looks at what you just did and answers it. It says so over its head, before your turn, so there is
 *  always something to do about it. Each answer is given by one enemy a turn at most. */
function planIntent(run: Run, e: Enemy, taken: Set<string>): Intent {
  const base = rollIntent(run, e), L = levelOf(run), p = run.player;
  if (base.kind === "special" || !L.mind || roll(run.seed, `md${run.floor}.${e.id}.${e.turn}`) >= L.mind) return base;
  const dmg = e.baseDmg + e.strength, once = (k: string) => (taken.has(k) ? false : (taken.add(k), true)), pals = aliveEnemies(run).filter((x) => x !== e && x.hp > 0);
  const wall = run.wall.length ? run.wall.reduce((a, b) => a + b, 0) / run.wall.length : 0;
  if (p.hp <= p.maxHp * 0.3 && once("kill")) { const d = Math.round(dmg * 1.5); return { kind: "heavy", dmg: d, hits: 1, label: "Heavy", hint: `${d}`, why: "You are wounded" }; }
  if (wall >= 9 && once("pierce")) { const d = Math.max(3, Math.round(dmg * 0.75)); return { kind: "pierce", dmg: d, hits: 1, label: "Pierce", hint: `${d}`, why: "You hid behind Block" }; }
  const hurt = pals.filter((x) => x.hp < x.maxHp * 0.55).sort((a, b) => a.hp - b.hp)[0];
  if (hurt && e.hp > e.maxHp * 0.4 && once("cover")) return { kind: "cover", dmg: 0, hits: 0, label: "Cover", hint: `${8 + run.floor}`, why: `${hurt.name} is wounded` };
  if (p.strength >= 3 && p.weak <= 0 && once("hex")) return { kind: "hex", dmg: 0, hits: 0, label: "Hex", hint: "2", why: "You grew strong" };
  if (e.hp < e.maxHp * 0.35 && !e.block && once("guard")) return { kind: "guard", dmg: 0, hits: 0, label: "🛡 Power Up", hint: `+${8 + run.floor} Block`, why: "It is wounded" };
  if (wall < 4 && (base.kind === "guard" || base.kind === "buff")) { const d = Math.round(dmg * 1.6); return { kind: "heavy", dmg: d, hits: 1, label: "Heavy", hint: `${d}`, why: "You stood open" }; }
  return base;
}

// ── Player / relics ───────────────────────────────────────────────────────────
export function basePlayer(): Player {
  return { hp: BASE_MAX_HP, maxHp: BASE_MAX_HP, block: 0, energy: BASE_ENERGY, maxEnergy: BASE_ENERGY, strength: 0, tempStrength: 0, vulnerable: 0, weak: 0, powers: {}, dmgMult: 1, critChance: 0.05, healOnKill: 0, ignite: false, reviveOnce: false, dodge: 0, rebelMult: 1, doubleHit: 0, specialDiscount: 0 };
}
export function applyRelic(p: Player, r: Relic): Player {
  const e = r.effect; const n = { ...p };
  if (e.damageMult) n.dmgMult *= e.damageMult;
  if (e.maxHpAdd) { n.maxHp = Math.max(30, n.maxHp + e.maxHpAdd); n.hp = Math.min(n.maxHp, n.hp + Math.max(0, e.maxHpAdd)); }
  if (e.critChanceAdd) n.critChance += e.critChanceAdd;
  if (e.critDamageAdd) n.dmgMult *= 1 + e.critDamageAdd * 0.3;
  if (e.healOnKill) n.healOnKill += e.healOnKill;
  if (e.ignite) n.ignite = true;
  if (e.reviveOnce) n.reviveOnce = true;
  if (e.dodgeIframesAdd) n.dodge += e.dodgeIframesAdd / 2000;
  if (e.speedMult) n.dodge += (e.speedMult - 1) / 2;
  if (e.attackSpeedMult) n.doubleHit += e.attackSpeedMult - 1;
  if (e.specialCooldownMult) n.specialDiscount = 1;
  if (e.rebelGainMult) n.rebelMult *= e.rebelGainMult;
  return n;
}

// ── Run lifecycle ─────────────────────────────────────────────────────────────
export function newRun(seed: string, factionId: string, finisher: string | null = null, level: DescentLevelId = "veteran"): Run {
  const faction = getDescentFaction(factionId);
  const run: Run = {
    seed, factionId, faction, level, wall: [], floor: 1, enemies: [], player: basePlayer(), relics: [],
    deck: starterDeck(factionId), draw: [], hand: [], discard: [], exhaust: [], turnNo: 0, rng: 0,
    finisher, finisherUsed: false,
    unbanked: 0, banked: 0, phase: "intro", rewardOffers: [], paths: [], tunnel: "hunt", room: null, pending: null, trail: [], startedAt: Date.now(), turns: 0, kills: 0, crits: 0, cardsPlayed: 0, maxFloorReached: 1,
  };
  const l1 = floorLineup(1); run.enemies = l1.map((k, i) => makeEnemy(run, 1, i, k, l1.length));
  return run;
}

/** intro → battle: set up the deck and draw the first hand. */
export function beginBattle(run0: Run): { run: Run; evs: Ev[] } {
  if (run0.phase !== "intro") return { run: run0, evs: [] };
  const run = clone(run0); const evs: Ev[] = [];
  run.phase = "battle"; run.turnNo = 0; run.wall = [];
  run.draw = shuffle(run, run.deck); run.hand = []; run.discard = []; run.exhaust = [];
  run.player.block = 0; run.player.tempStrength = 0; run.player.strength = 0; run.player.vulnerable = 0; run.player.weak = 0; run.player.powers = {};
  startTurn(run, evs);
  return { run, evs };
}

function drawCards(run: Run, n: number, evs: Ev[]) {
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    if (run.draw.length === 0) { if (run.discard.length === 0) break; run.draw = shuffle(run, run.discard); run.discard = []; }
    if (run.hand.length >= 10) break;
    run.hand.push(run.draw.pop() as Card); drawn++;
  }
  if (drawn) evs.push({ t: "draw", n: drawn });
}

function startTurn(run: Run, evs: Ev[]) {
  const p = run.player;
  run.turnNo++; run.turns++;
  evs.push({ t: "turn", n: run.turnNo });
  p.block = 0; p.tempStrength = 0;
  p.energy = p.maxEnergy + (p.powers.momentum || 0);
  if (p.powers.iron_skin) { p.block += 3 * p.powers.iron_skin; evs.push({ t: "block", who: "player", amount: 3 * p.powers.iron_skin }); }
  if (p.powers.regen) { const h = Math.min(3 * p.powers.regen, p.maxHp - p.hp); if (h > 0) { p.hp += h; evs.push({ t: "heal", who: "player", amount: h }); } }
  drawCards(run, HAND_SIZE + (p.powers.mandible || 0), evs);
}

// ── Damage ────────────────────────────────────────────────────────────────────
function hitEnemy(run: Run, e: Enemy, base: number, evs: Ev[], opts: { ignoreBlock?: boolean; crit?: boolean } = {}): number {
  const p = run.player;
  const crit = opts.crit ?? nextRoll(run, "crit") < p.critChance;
  let dmg = (base + p.strength + p.tempStrength) * p.dmgMult * (e.vulnerable > 0 ? 1.5 : 1) * (p.weak > 0 ? 0.75 : 1) * (crit ? 1.5 : 1);
  dmg = Math.max(0, Math.round(dmg));
  let blocked = 0;
  if (!opts.ignoreBlock && e.block > 0) { blocked = Math.min(e.block, dmg); e.block -= blocked; dmg -= blocked; }
  e.hp = Math.max(0, e.hp - dmg);
  if (crit) run.crits++;
  evs.push({ t: "dmg", who: { enemy: e.id }, amount: dmg, blocked, crit });
  if (p.ignite && dmg > 0) e.burn = Math.max(e.burn, 2);
  if (p.powers.ember_heart && dmg > 0) e.burn = Math.max(e.burn, 2 * p.powers.ember_heart);
  return dmg;
}

function damagePlayer(run: Run, raw: number, evs: Ev[], kind?: "poison" | "burn" | "thorns" | "self", pierce = false): number {
  const p = run.player;
  let dmg = Math.max(0, Math.round(raw));
  let blocked = 0;
  if (kind !== "self" && !pierce && p.block > 0) { blocked = Math.min(p.block, dmg); p.block -= blocked; dmg -= blocked; }
  p.hp = Math.max(0, p.hp - dmg);
  evs.push({ t: "dmg", who: "player", amount: dmg, blocked, kind });
  return dmg;
}

/** The Queen changes twice: she steals your best card, then she stops holding back. */
function queenStages(run: Run, evs: Ev[]) {
  for (const e of run.enemies) {
    if (e.kind !== "the_queen" || !e.alive || e.hp <= 0) continue;
    const st = e.stage || 1;
    if (st < 2 && e.hp <= e.maxHp * 0.66) {
      e.stage = 2; e.block += 18; evs.push({ t: "anim", who: { enemy: e.id }, anim: "defend" }); evs.push({ t: "block", who: { enemy: e.id }, amount: 18 });
      const piles: Card[][] = [run.draw, run.discard, run.hand]; let best: { pile: Card[]; i: number; v: number } | null = null;
      const worth = (c: Card) => ({ starter: 0, common: 1, faction: 2, rare: 2.5, legendary: 4 }[c.rarity] + (c.up ? 0.5 : 0) + c.cost * 0.1);
      for (const pile of piles) pile.forEach((c, i) => { const v = worth(c); if (!best || v > best.v) best = { pile, i, v }; });
      const b = best as { pile: Card[]; i: number; v: number } | null;
      if (b) { const [c] = b.pile.splice(b.i, 1); run.exhaust.push(c); evs.push({ t: "text", text: `The Queen steals ${c.name}`, tone: "bad" }); }
    } else if (st === 2 && e.hp <= e.maxHp * 0.33) {
      e.stage = 3; e.strength += 3; e.poison = 0; e.burn = 0; evs.push({ t: "anim", who: { enemy: e.id }, anim: "defend" }); evs.push({ t: "status", who: { enemy: e.id }, status: "strength", amount: 3 }); evs.push({ t: "text", text: "The Queen sheds her poison and fire", tone: "boom" });
    }
  }
}

function checkEnemyDeaths(run: Run, evs: Ev[]) {
  const p = run.player; queenStages(run, evs);
  for (const e of run.enemies) {
    if (!e.alive || e.hp > 0) continue;
    e.alive = false; run.kills++;
    evs.push({ t: "anim", who: { enemy: e.id }, anim: "lose" });
    const biome = getBiome(run.floor);
    const share = Math.round((floorPrize(levelOf(run), run.floor, biome.rebelReward) * p.rebelMult) / run.enemies.length);
    run.unbanked += share;
    evs.push({ t: "enemyDown", enemy: e.id, name: e.name, rebel: share });
    if (p.healOnKill > 0) { const h = Math.min(p.healOnKill, p.maxHp - p.hp); if (h > 0) { p.hp += h; evs.push({ t: "heal", who: "player", amount: h }); } }
    if (isRonin(run)) { const h = Math.min(RONIN_BLOOD, p.maxHp - p.hp); if (h > 0) { p.hp += h; evs.push({ t: "heal", who: "player", amount: h }); } }
    if (p.powers.bloodlust) { p.strength += 2 * p.powers.bloodlust; evs.push({ t: "status", who: "player", status: "strength", amount: 2 * p.powers.bloodlust }); }
  }
}

function checkFloorClear(run: Run, evs: Ev[]): boolean {
  if (aliveEnemies(run).length > 0) return false;
  evs.push({ t: "anim", who: "player", anim: "win" });
  const biome = getBiome(run.floor);
  evs.push({ t: "floorClear", floor: run.floor, rebel: Math.round(floorPrize(levelOf(run), run.floor, biome.rebelReward) * run.player.rebelMult) });
  run.maxFloorReached = Math.max(run.maxFloorReached, run.floor);
  run.hand = []; run.discard = []; run.draw = []; run.exhaust = [];
  if (run.floor >= DESCENT_TOTAL_FLOORS) { run.phase = "victory"; run.banked = run.unbanked; return true; }
  run.phase = "reward"; run.rewardOffers = makeRewardOffers(run);
  return true;
}

// ── Playing a card ────────────────────────────────────────────────────────────
export function canPlay(run: Run, handIdx: number): boolean {
  const card = run.hand[handIdx]; if (!card || run.phase !== "battle") return false;
  return cardCost(run, card) <= run.player.energy;
}

export function playCard(run0: Run, handIdx: number, targetId: number | null): { run: Run; evs: Ev[] } {
  const run = clone(run0); const evs: Ev[] = []; const p = run.player;
  const card = run.hand[handIdx];
  if (!card || run.phase !== "battle") return { run: run0, evs };
  const cost = card.effect.xCost ? p.energy : cardCost(run, card);
  if (cost > p.energy) return { run: run0, evs };
  const alive = aliveEnemies(run);
  let target: Enemy | null = null;
  if (card.target === "enemy") { target = alive.find((e) => e.id === targetId) || alive[0] || null; if (!target) return { run: run0, evs }; }
  const xValue = card.effect.xCost ? p.energy : 1;
  p.energy -= cost;
  run.hand.splice(handIdx, 1);
  run.cardsPlayed++;
  evs.push({ t: "play", card, target: target ? target.id : null });
  evs.push({ t: "anim", who: "player", anim: card.type === "attack" ? "attack" : card.type === "power" ? "power" : card.effect.block ? "defend" : card.target === "self" ? "focus" : "cast" });
  const ef = card.effect;
  const targets: Enemy[] = card.target === "all" ? alive : target ? [target] : [];

  if (ef.tempStrength) { p.tempStrength += ef.tempStrength; evs.push({ t: "status", who: "player", status: "strength (turn)", amount: ef.tempStrength }); }
  if (ef.strength) { p.strength += ef.strength; evs.push({ t: "status", who: "player", status: "strength", amount: ef.strength }); }
  if (ef.selfDamage) damagePlayer(run, ef.selfDamage, evs, "self");

  if (ef.dmg) {
    const hits = (ef.hits || 1) * xValue;
    let total = 0;
    for (const e of targets) {
      for (let h = 0; h < hits; h++) {
        if (e.hp <= 0) break;
        total += hitEnemy(run, e, ef.dmg, evs, { ignoreBlock: ef.ignoreBlock });
        if (p.doubleHit > 0 && e.hp > 0 && nextRoll(run, "dbl") < p.doubleHit) { evs.push({ t: "text", text: "Follow-up!", tone: "good" }); total += hitEnemy(run, e, Math.round(ef.dmg * 0.6), evs, { ignoreBlock: ef.ignoreBlock }); }
      }
    }
    if (ef.lifesteal && total > 0) { const h = Math.min(Math.round(total * ef.lifesteal), p.maxHp - p.hp); if (h > 0) { p.hp += h; evs.push({ t: "heal", who: "player", amount: h }); } }
  }
  for (const e of targets) {
    if (e.hp <= 0) continue;
    if (ef.poison) { e.poison += ef.poison; evs.push({ t: "status", who: { enemy: e.id }, status: "poison", amount: ef.poison }); }
    if (ef.burn) { e.burn += ef.burn; evs.push({ t: "status", who: { enemy: e.id }, status: "burn", amount: ef.burn }); }
    if (ef.stun) { e.stun = Math.max(e.stun, ef.stun); evs.push({ t: "status", who: { enemy: e.id }, status: "stunned", amount: ef.stun }); }
    if (ef.vulnerable) { e.vulnerable += ef.vulnerable; evs.push({ t: "status", who: { enemy: e.id }, status: "vulnerable", amount: ef.vulnerable }); }
    if (ef.weak) { e.weak += ef.weak; evs.push({ t: "status", who: { enemy: e.id }, status: "weak", amount: ef.weak }); }
  }
  if (ef.block) { p.block += ef.block; evs.push({ t: "block", who: "player", amount: ef.block }); }
  if (ef.heal) { const h = Math.min(ef.heal, p.maxHp - p.hp); if (h > 0) { p.hp += h; evs.push({ t: "heal", who: "player", amount: h }); } }
  if (ef.energy) { p.energy += ef.energy; evs.push({ t: "status", who: "player", status: "energy", amount: ef.energy }); }
  if (ef.rebel) { const r = Math.round(ef.rebel * p.rebelMult); run.unbanked += r; evs.push({ t: "text", text: `+${r} REBEL plundered`, tone: "good" }); }
  if (ef.power) { p.powers[ef.power] = (p.powers[ef.power] || 0) + 1; evs.push({ t: "status", who: "player", status: ef.power, amount: 1 }); }
  if (ef.draw) drawCards(run, ef.draw, evs);

  if (ef.exhaust || card.type === "power") run.exhaust.push(card); else run.discard.push(card);

  checkEnemyDeaths(run, evs);
  if (p.hp <= 0) { handlePlayerDeath(run, evs); return { run, evs }; }
  checkFloorClear(run, evs);
  return { run, evs };
}

// ── The finishing move: once per run, free ────────────────────────────────────
/** a boss must be hurt this far first, the Queen further */
export const FINISH_BOSS = 0.5, FINISH_QUEEN = 1 / 3;
/** null = it works on this one now; otherwise the reason why not */
export function finishBlocked(run: Run, e: Enemy): string | null {
  if (!run.finisher || run.finisherUsed || run.phase !== "battle" || !e.alive) return "Not now";
  if (e.kind === "the_queen") return e.hp > e.maxHp * FINISH_QUEEN ? "The Queen must be below a third of her health first" : null;
  return e.isBoss && e.hp > e.maxHp * FINISH_BOSS ? `${e.name} must be below half health first` : null;
}
/** Any enemy falls: a boss once he is below half, the Queen below a third. */
export function playFinisher(run0: Run, targetId: number): { run: Run; evs: Ev[] } {
  const run = clone(run0), evs: Ev[] = [], e = run.enemies.find((x) => x.id === targetId);
  if (!e || finishBlocked(run, e)) return { run: run0, evs };
  run.finisherUsed = true; const dmg = e.hp;
  evs.push({ t: "finisher", target: e.id });
  e.hp = 0; e.block = 0; evs.push({ t: "dmg", who: { enemy: e.id }, amount: dmg, blocked: 0 });
  checkEnemyDeaths(run, evs); checkFloorClear(run, evs);
  return { run, evs };
}

function handlePlayerDeath(run: Run, evs: Ev[]) {
  const p = run.player;
  if (p.reviveOnce) { p.reviveOnce = false; p.hp = Math.round(p.maxHp * 0.4); evs.push({ t: "playerDown", revived: true }); evs.push({ t: "text", text: "Soldier's Resolve — you stand again", tone: "boom" }); return; }
  evs.push({ t: "anim", who: "player", anim: "lose" }); evs.push({ t: "playerDown", revived: false });
  run.phase = "dead"; run.banked = Math.floor(run.unbanked * DESCENT_DEATH_PENALTY);
}

// ── End of turn: enemies act ──────────────────────────────────────────────────
export function endTurn(run0: Run): { run: Run; evs: Ev[] } {
  if (run0.phase !== "battle") return { run: run0, evs: [] };
  const run = clone(run0); const evs: Ev[] = []; const p = run.player;
  // discard hand
  run.discard.push(...run.hand); run.hand = [];
  p.tempStrength = 0;

  // dots tick on enemies
  for (const e of aliveEnemies(run)) {
    if (e.poison > 0) { e.hp = Math.max(0, e.hp - e.poison); evs.push({ t: "dmg", who: { enemy: e.id }, amount: e.poison, blocked: 0, kind: "poison" }); e.poison--; }
    if (e.hp > 0 && e.burn > 0) { e.hp = Math.max(0, e.hp - BURN_DAMAGE); evs.push({ t: "dmg", who: { enemy: e.id }, amount: BURN_DAMAGE, blocked: 0, kind: "burn" }); e.burn--; }
  }
  checkEnemyDeaths(run, evs);
  if (checkFloorClear(run, evs)) return { run, evs };

  run.wall = [...run.wall, p.block].slice(-2); const plans = new Set<string>();
  // enemies act
  const covered = new Set<number>();   // Block a friend just gave is kept through your turn
  for (const e of aliveEnemies(run)) {
    if (!covered.has(e.id)) e.block = 0;
    if (e.stun > 0) { e.stun--; evs.push({ t: "text", text: `${e.name} is stunned`, tone: "info" }); }
    else {
      const it = e.intent;
      if (it.kind === "guard") { e.block += 8 + run.floor; evs.push({ t: "anim", who: { enemy: e.id }, anim: "defend" }); evs.push({ t: "block", who: { enemy: e.id }, amount: e.block }); }
      else if (it.kind === "cover") { const pal = aliveEnemies(run).filter((x) => x !== e && x.hp > 0).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] || e; pal.block += 8 + run.floor; evs.push({ t: "anim", who: { enemy: e.id }, anim: "defend" }); evs.push({ t: "block", who: { enemy: pal.id }, amount: 8 + run.floor }); covered.add(pal.id); }
      else if (it.kind === "hex") { p.weak = Math.max(p.weak, 3); evs.push({ t: "anim", who: { enemy: e.id }, anim: "magic" }); evs.push({ t: "status", who: "player", status: "weak", amount: 2 }); }
      else if (it.kind === "buff") { e.strength += 2; evs.push({ t: "anim", who: { enemy: e.id }, anim: "defend" }); evs.push({ t: "status", who: { enemy: e.id }, status: "strength", amount: 2 }); }
      else {
        evs.push({ t: "anim", who: { enemy: e.id }, anim: it.kind === "special" ? "trick" : it.kind === "heavy" ? "magic" : "attack" });
        for (let h = 0; h < it.hits; h++) {
          if (p.hp <= 0) break;
          if (p.dodge > 0 && nextRoll(run, "dodge") < Math.min(0.5, p.dodge)) { evs.push({ t: "dodge" }); continue; }
          const raw = it.dmg * (e.weak > 0 ? 0.75 : 1) * (p.vulnerable > 0 ? 1.5 : 1);
          const dealt = damagePlayer(run, raw, evs, undefined, it.kind === "pierce");
          if (dealt > 0 && p.powers.thorns) { e.hp = Math.max(0, e.hp - 4 * p.powers.thorns); evs.push({ t: "dmg", who: { enemy: e.id }, amount: 4 * p.powers.thorns, blocked: 0, kind: "thorns" }); }
        }
        if (p.hp > 0) evs.push({ t: "anim", who: "player", anim: "hit" });
      }
    }
    if (e.vulnerable > 0) e.vulnerable--; if (e.weak > 0) e.weak--;
    e.turn++; e.intent = planIntent(run, e, plans);
    if (p.hp <= 0) { handlePlayerDeath(run, evs); if (run.phase === "dead") return { run, evs }; }
  }
  if (p.vulnerable > 0) p.vulnerable--; if (p.weak > 0) p.weak--;
  checkEnemyDeaths(run, evs);
  if (checkFloorClear(run, evs)) return { run, evs };
  startTurn(run, evs);
  return { run, evs };
}

// ── Rewards ───────────────────────────────────────────────────────────────────
function pickRelic(run: Run, tag: string, floorLegend = run.floor >= 6 ? 0.18 : 0.06): Relic | null {
  const owned = new Set(run.relics.map((r) => r.id)); const rpool = RELICS.filter((r) => !owned.has(r.id)); if (!rpool.length) return null;
  const rr = roll(run.seed, `rr${tag}`); const rarity = rr < floorLegend ? "legendary" : rr < floorLegend + 0.42 ? "rare" : "common";
  const by = rpool.filter((r) => r.rarity === rarity); const cand = by.length ? by : rpool;
  return cand[Math.floor(roll(run.seed, `rp${tag}`) * cand.length)];
}
export function makeRewardOffers(run: Run): RewardOffer[] {
  const offers: RewardOffer[] = []; const royal = run.tunnel === "royal";
  if (run.tunnel === "camp") { // you already rested: only the way out, if there is one
    offers.push({ kind: "skip", title: "Move on", desc: "You rested at the camp, so there is no boon here." });
    if (canCashOut(run)) offers.push({ kind: "cashout", title: "Escape the hive", desc: `Bank ${run.unbanked} REBEL and leave` });
    return offers;
  }
  const legendaryChance = (run.floor >= 7 ? 0.2 : run.floor >= 4 ? 0.1 : 0.03) + (royal ? 0.15 : 0), rareChance = royal ? 1 : run.floor >= 4 ? 0.4 : 0.3;
  const pickCard = (i: number): Card => {
    const rr = roll(run.seed, `cr${run.floor}.${i}`);
    const rarity = rr < legendaryChance ? "legendary" : rr < legendaryChance + rareChance ? "rare" : "common";
    const pool = CARD_POOL.filter((c) => c.rarity === rarity && !(isRonin(run) && healingCard(c)) && !offers.some((o) => o.kind === "card" && o.card.id === c.id));
    return pool[Math.floor(roll(run.seed, `cp${run.floor}.${i}`) * pool.length)];
  };
  // one of your faction's own cards shows up on about every other floor
  const own = FACTION_POOL[run.factionId] || []; const showOwn = own.length > 0 && roll(run.seed, `fc${run.floor}`) < 0.5;
  for (let i = 0; i < (showOwn ? 2 : 3); i++) { const c = pickCard(i); offers.push({ kind: "card", card: c, title: c.name, desc: c.text }); }
  if (showOwn) { const c = own[Math.floor(roll(run.seed, `fp${run.floor}`) * own.length)]; offers.push({ kind: "card", card: c, title: c.name, desc: c.text }); }
  if (royal || roll(run.seed, `relic${run.floor}`) < (run.floor % 2 === 0 ? 0.85 : 0.45)) { const relic = pickRelic(run, String(run.floor)); if (relic) offers.push({ kind: "relic", relic, title: relic.name, desc: relic.flavor }); }
  if (isRonin(run)) offers.push({ kind: "hone", title: "Hone", desc: "No master, no healer. Two random cards of yours are upgraded instead." });
  else offers.push({ kind: "heal", title: "Mend", desc: `Restore ${HEAL_REWARD} health` });
  if (canCashOut(run)) offers.push({ kind: "cashout", title: "Escape the hive", desc: `Bank ${run.unbanked} REBEL and leave` });
  return offers;
}

function hone(run: Run, tag: string) { for (let i = 0; i < 2; i++) { const idx = run.deck.map((c, k) => (c.up ? -1 : k)).filter((k) => k >= 0); if (idx.length) { const k = idx[Math.floor(roll(run.seed, `${tag}${run.floor}.${i}`) * idx.length)]; run.deck[k] = upgradeCard(run.deck[k]); } } }
export function chooseReward(run0: Run, offer: RewardOffer): Run {
  const run = clone(run0);
  if (run.phase !== "reward") return run;
  if (offer.kind === "card") run.deck.push(offer.card);
  else if (offer.kind === "heal") run.player.hp = Math.min(run.player.maxHp, run.player.hp + HEAL_REWARD);
  else if (offer.kind === "hone") hone(run, "ho");
  else if (offer.kind === "relic") { run.relics.push(offer.relic); run.player = applyRelic(run.player, offer.relic); }
  else if (offer.kind === "cashout") { run.phase = "cashout"; run.banked = run.unbanked; return run; }
  run.phase = "path"; run.rewardOffers = []; run.paths = makePaths(run);
  return run;
}

// ── The way down ──────────────────────────────────────────────────────────────
export const isBossFloor = (f: number) => f === 4 || f === 8 || f === 10;
/** Three tunnels to the next floor (two before a boss). The same seed gives the same tunnels. */
export function makePaths(run: Run): TunnelKind[] {
  const next = run.floor + 1; const last = run.trail[run.trail.length - 1];
  if (isBossFloor(next)) return ["camp", roll(run.seed, `pb${next}`) < 0.5 ? "smuggler" : "shrine"];
  const rest: TunnelKind[] = (["royal", "camp", "shrine", "smuggler"] as TunnelKind[]).filter((k) => !(k === "camp" && last === "camp"));
  const a = rest.splice(Math.floor(roll(run.seed, `pa${next}`) * rest.length), 1)[0]; const b = rest[Math.floor(roll(run.seed, `pc${next}`) * rest.length)];
  return ["hunt", a, b];
}

export function choosePath(run0: Run, kind: TunnelKind): Run {
  if (run0.phase !== "path" || !run0.paths.includes(kind)) return run0;
  const run = clone(run0); run.tunnel = kind; run.trail.push(kind); run.paths = [];
  if (kind === "hunt" || kind === "royal") return enterFloor(run);
  run.phase = "room"; run.pending = null; run.room = makeRoom(run, kind);
  return run;
}

const SMITH = "Upgrade a card in your deck";
function makeRoom(run: Run, kind: "camp" | "shrine" | "smuggler"): Room {
  const f = run.floor + 1;
  if (kind === "camp") { const h = Math.round(run.player.maxHp * 0.3); return { kind, acts: [{ id: "rest", title: "Rest", desc: `Restore ${h} health` }, { id: "smith", title: "Sharpen", desc: SMITH, pick: "upgrade" }] }; }
  if (kind === "shrine") {
    const pool: RoomAct[] = [{ id: "burn", title: "Burn a card", desc: "Remove a card from your deck for good", pick: "remove" }, { id: "blood", title: "Blood for steel", desc: "Lose 8 health. Two random cards are upgraded" }, { id: "flesh", title: "Flesh for a relic", desc: "Your full health drops by 10. Gain a relic" }, { id: "echo", title: "Echo", desc: "Lose 6 health. Copy a card in your deck", pick: "copy" }];
    const first = Math.floor(roll(run.seed, `sh${f}`) * pool.length); const a = pool.splice(first, 1)[0]; const b = pool[Math.floor(roll(run.seed, `si${f}`) * pool.length)];
    return { kind, acts: [a, b] };
  }
  const acts: RoomAct[] = []; const own = FACTION_POOL[run.factionId] || []; const rare = CARD_POOL.filter((c) => c.rarity !== "common" && !(isRonin(run) && healingCard(c)));
  const c1 = own.length ? own[Math.floor(roll(run.seed, `sm${f}`) * own.length)] : rare[0]; const c2 = rare[Math.floor(roll(run.seed, `sn${f}`) * rare.length)];
  acts.push({ id: "c1", title: c1.name, desc: c1.text, card: c1, cost: 50 }, { id: "c2", title: c2.name, desc: c2.text, card: c2, cost: c2.rarity === "legendary" ? 120 : 70 });
  const relic = pickRelic(run, `s${f}`); if (relic) acts.push({ id: "relic", title: relic.name, desc: relic.flavor, relic, cost: relic.rarity === "legendary" ? 200 : relic.rarity === "rare" ? 140 : 100 });
  acts.push({ id: "smith", title: "Whetstone", desc: SMITH, pick: "upgrade", cost: 60 }, { id: "burn", title: "Lighten the pack", desc: "Remove a card from your deck", pick: "remove", cost: 50 });
  for (const a of acts) a.cost = Math.max(5, Math.round((a.cost! * levelOf(run).prize) / 5) * 5);
  return { kind, acts };
}

export function actBlocked(run: Run, a: RoomAct): string | null {
  if (a.used) return "Done";
  if (a.id === "rest" && isRonin(run)) return "The Ronin has no master, so nobody heals the Ronin";
  if (a.cost && run.unbanked < a.cost) return `Needs ${a.cost} REBEL`;
  if ((a.id === "blood" && run.player.hp <= 8) || (a.id === "echo" && run.player.hp <= 6)) return "Not enough health";
  if (a.id === "flesh" && run.player.maxHp <= 40) return "Not enough health";
  if (a.pick === "upgrade" && !run.deck.some((c) => !c.up)) return "Everything is sharp";
  if (a.pick === "remove" && run.deck.length <= 6) return "Your deck is already small";
  return null;
}

/** Take an action in a room. Actions that need a card wait for pickCardFor(). Camps and shrines give one, the smuggler sells until you leave. */
export function roomAct(run0: Run, id: string): Run {
  if (run0.phase !== "room" || !run0.room) return run0;
  const run = clone(run0); const a = run.room!.acts.find((x) => x.id === id); if (!a || actBlocked(run, a)) return run0;
  if (a.pick) { run.pending = a; return run; }
  const p = run.player;
  if (a.id === "rest") p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.3));
  else if (a.id === "blood") { p.hp -= 8; for (let i = 0; i < 2; i++) { const idx = run.deck.map((c, k) => (c.up ? -1 : k)).filter((k) => k >= 0); if (idx.length) { const k = idx[Math.floor(roll(run.seed, `bl${run.floor}.${i}`) * idx.length)]; run.deck[k] = upgradeCard(run.deck[k]); } } }
  else if (a.id === "flesh") { p.maxHp -= 10; p.hp = Math.min(p.hp, p.maxHp); const r = pickRelic(run, `f${run.floor}`); if (r) { run.relics.push(r); run.player = applyRelic(p, r); } }
  else if (a.card) run.deck.push(a.card);
  else if (a.relic) { run.relics.push(a.relic); run.player = applyRelic(p, a.relic); }
  return settle(run, a);
}
export function pickCardFor(run0: Run, deckIdx: number): Run {
  if (run0.phase !== "room" || !run0.pending || !run0.deck[deckIdx]) return run0;
  const run = clone(run0); const a = run.room!.acts.find((x) => x.id === run.pending!.id)!; const c = run.deck[deckIdx];
  if (a.pick === "upgrade") { if (c.up) return run0; run.deck[deckIdx] = upgradeCard(c); }
  else if (a.pick === "remove") run.deck.splice(deckIdx, 1);
  else { run.deck.push(c); run.player.hp = Math.max(1, run.player.hp - 6); }
  return settle(run, a);
}
export function cancelPick(run0: Run): Run { const run = clone(run0); run.pending = null; return run; }
function settle(run: Run, a: RoomAct): Run {
  if (a.cost) run.unbanked = Math.max(0, run.unbanked - a.cost);
  a.used = true; run.pending = null;
  return run.room!.kind === "smuggler" ? run : enterFloor(run);
}
export function leaveRoom(run0: Run): Run { return run0.phase === "room" ? enterFloor(clone(run0)) : run0; }

function enterFloor(run: Run): Run {
  run.floor++; run.maxFloorReached = Math.max(run.maxFloorReached, run.floor); run.room = null; run.pending = null;
  const lineup = floorLineup(run.floor); run.enemies = lineup.map((k, i) => makeEnemy(run, run.floor, i, k, lineup.length));
  if (run.tunnel === "hunt") for (const e of run.enemies) e.hp = Math.max(1, Math.round(e.hp * 0.85));
  if (run.tunnel === "royal") for (const e of run.enemies) { e.maxHp = e.hp = Math.round(e.hp * 1.35); e.baseDmg = Math.round(e.baseDmg * 1.2); e.scale *= 1.1; e.intent = rollIntent(run, e); }
  run.phase = "intro"; run.rewardOffers = [];
  return run;
}

export function totalPossibleRebel(level: DescentLevelId = "veteran"): number { return BIOMES.reduce((s, b) => s + floorPrize(descentLevel(level), b.floor, b.rebelReward), 0); }

export function rarityForRun(run: Run): "ultra" | "rare" | "common" | "none" {
  if (run.phase === "victory") return "ultra";
  if (run.maxFloorReached >= 7) return "rare";
  if (run.maxFloorReached >= 4) return "common";
  return "none";
}
