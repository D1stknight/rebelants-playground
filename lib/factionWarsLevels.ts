// Faction Wars against the computer: the four difficulty levels (solo only, PvP does not use this file).
// The numbers come from a simulator that plays this very file: project doc claude/fw-difficulty-maths.md.
import { FACTIONS, FACTION_IDS, TERRITORY_COUNT, calcBlock, calcDamage, type FactionId, type Move } from "./factionWarsSoloRules";

export type MoveType = Move["type"];
export type LevelId = "recruit" | "veteran" | "warlord" | "legend";
export type Signal = "exact" | "likely" | "two" | "none";
export interface Level {
  id: LevelId; name: string; tag: string; color: string; about: string;
  signal: Signal;
  /** how often it plays its faction's habit, how often it counters what you repeat, how often it saves its best move */
  habit: number; reads: number; saves: number;
  /** picks it keeps hidden until their fight */
  hidden: number;
  /** its damage, against the classic rules */
  might: number;
  /** its prizes, against the saved Common / Rare / Ultra. Simulated: playing without thinking loses REBEL on every level, also with the Ashigaru's cheaper entry */
  prize: { common: number; rare: number; ultra: number };
}
export const LEVELS: Level[] = [
  { id: "recruit", name: "Recruit", tag: "Easy", color: "#34d399", signal: "exact", habit: 0.8, reads: 0, saves: 0, hidden: 0, might: 1.92, prize: { common: 1, rare: 1, ultra: 1 },
    about: "The enemy shows its next move. Learn what beats what." },
  { id: "veteran", name: "Veteran", tag: "Normal", color: "#60a5fa", signal: "likely", habit: 0.65, reads: 0.15, saves: 0.4, hidden: 0, might: 2.25, prize: { common: 1.5, rare: 1.5, ultra: 1.5 },
    about: "Its signal is right 3 times out of 4." },
  { id: "warlord", name: "Warlord", tag: "Hard", color: "#fbbf24", signal: "two", habit: 0.45, reads: 0.45, saves: 0.8, hidden: 1, might: 2.85, prize: { common: 3, rare: 3, ultra: 3 },
    about: "Shows two possible moves, learns what you repeat, hides 1 fighter." },
  { id: "legend", name: "Legend", tag: "Super hard", color: "#f87171", signal: "none", habit: 0.3, reads: 0.6, saves: 1, hidden: 2, might: 2.72, prize: { common: 3.5, rare: 4, ultra: 4 },
    about: "Shows nothing, reads you, hides 2 fighters." },
];
export const levelOf = (id: unknown): Level => LEVELS.find(l => l.id === id) || LEVELS[1];
export const isLevel = (id: unknown): id is LevelId => LEVELS.some(l => l.id === id);

/** each type beats the next one */
export const BEATS: Record<MoveType, MoveType> = { attack: "trick", trick: "magic", magic: "defend", defend: "attack" };
export const BEATEN_BY: Record<MoveType, MoveType> = { trick: "attack", magic: "trick", defend: "magic", attack: "defend" };
export const TYPES: MoveType[] = ["attack", "trick", "magic", "defend"];
export const COUNTER_UP = 1.35, COUNTER_DOWN = 0.65, HIT_CAP = 45;
export const versus = (mine: MoveType, theirs: MoveType) => BEATS[mine] === theirs ? 1 : BEATS[theirs] === mine ? -1 : 0;

/** how each faction likes to fight: its first move, its usual one, when it is ahead, when it is badly hurt */
export const HABITS: Record<FactionId, { opens: MoveType; usual: MoveType; ahead: MoveType; hurt: MoveType }> = {
  samurai: { opens: "attack", usual: "attack", ahead: "magic", hurt: "trick" },
  ronin: { opens: "trick", usual: "attack", ahead: "attack", hurt: "magic" },
  warrior: { opens: "attack", usual: "magic", ahead: "attack", hurt: "attack" },
  ashigaru: { opens: "defend", usual: "attack", ahead: "attack", hurt: "magic" },
  shogun: { opens: "magic", usual: "trick", ahead: "attack", hurt: "defend" },
  buke: { opens: "defend", usual: "defend", ahead: "attack", hurt: "defend" },
  kenshi: { opens: "magic", usual: "attack", ahead: "trick", hurt: "attack" },
  wokou: { opens: "trick", usual: "magic", ahead: "trick", hurt: "trick" },
  sohei: { opens: "defend", usual: "magic", ahead: "attack", hurt: "defend" },
  yamabushi: { opens: "magic", usual: "trick", ahead: "magic", hurt: "magic" },
  bushi: { opens: "trick", usual: "attack", ahead: "magic", hurt: "trick" },
};
/** evens the factions out, with Ronin a clear step above the rest: [as the player's, as the computer's] */
export const STRENGTH: Record<FactionId, [number, number]> = {
  samurai: [0.96, 0.99], ronin: [1.28, 1.28], warrior: [0.93, 0.71], ashigaru: [0.92, 1.35], shogun: [0.98, 0.97], buke: [1.26, 1.22],
  kenshi: [0.93, 0.81], wokou: [1.02, 1.25], sohei: [0.72, 1.02], yamabushi: [1.05, 0.78], bushi: [1.08, 0.86],
};

/** The Ronin is the strongest fighter in every game. The price (Miguel, Dec 27): no master, so nobody can heal the Ronin */
export const canHeal = (f: FactionId) => f !== "ronin";
export const RONIN_CATCH = "The strongest of all. But no master, so no healing.";
const hitCap = (f: FactionId) => f === "ronin" ? 55 : HIT_CAP;

/** the computer's five, and which of them stay hidden until their fight */
export function draftEnemy(level: Level, random: () => number = Math.random): { defenders: FactionId[]; hidden: number[] } {
  const pool = [...FACTION_IDS], defenders: FactionId[] = [], spots = Array.from({ length: TERRITORY_COUNT }, (_, i) => i), hidden: number[] = [];
  for (let i = 0; i < TERRITORY_COUNT; i++) defenders.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  for (let i = 0; i < level.hidden; i++) hidden.push(spots.splice(Math.floor(random() * spots.length), 1)[0]);
  return { defenders, hidden };
}
/** 1 = my fighter has the better of this match-up, -1 = the other one does */
export function matchup(mine: FactionId, theirs: FactionId): -1 | 0 | 1 {
  const m = FACTIONS[mine], t = FACTIONS[theirs];
  const v = (m.strongVs.includes(theirs) ? 6 : 0) - (m.weakTo.includes(theirs) ? 5 : 0) - (t.strongVs.includes(mine) ? 6 : 0) + (t.weakTo.includes(mine) ? 5 : 0);
  return v > 0 ? 1 : v < 0 ? -1 : 0;
}

/** what the enemy knows and remembers while it chooses. It chooses BEFORE the player: his button is never in here */
export interface Mind { defender: FactionId; round: number; playerHp: number; enemyHp: number; used: Record<string, number>; oneTimeUsed: string[]; history: MoveType[] }
/** the type the player leans on lately (over the whole campaign, the last four moves) */
export function leaning(history: MoveType[]): MoveType {
  const c: Record<string, number> = {}; history.slice(-4).forEach((t, i) => { c[t] = (c[t] || 0) + i + 1; });
  return [...TYPES].sort((a, b) => (c[b] || 0) - (c[a] || 0))[0];
}
export const habitNow = (m: Mind): MoveType => { const h = HABITS[m.defender]; return m.round === 0 ? h.opens : m.enemyHp < 35 ? h.hurt : m.enemyHp - m.playerHp > 20 ? h.ahead : h.usual; };
/** how likely each type is. The simulator's expert uses the same table, so it is what a perfect reader could know */
export function odds(m: Mind, level: Level): Partial<Record<MoveType, number>> {
  const own = TYPES.filter(t => FACTIONS[m.defender].moves.some(x => x.type === t)), p: Partial<Record<MoveType, number>> = {};
  const add = (t: MoveType, w: number) => { if (own.includes(t)) p[t] = (p[t] || 0) + w; else own.forEach(o => { p[o] = (p[o] || 0) + w / own.length; }); };
  const reads = m.history.length >= 2 ? level.reads : 0;
  if (reads) add(BEATEN_BY[leaning(m.history)], reads);
  add(habitNow(m), (1 - reads) * level.habit);
  own.forEach(o => add(o, (1 - reads) * (1 - level.habit) / own.length));
  return p;
}
export function chooseEnemyMove(m: Mind, level: Level, random: () => number = Math.random): Move {
  const p = odds(m, level), types = Object.keys(p) as MoveType[]; let r = random(), type = types[types.length - 1];
  for (const t of types) { r -= p[t]!; if (r < 0) { type = t; break; } }
  const all = FACTIONS[m.defender].moves; let o = all.filter(x => x.type === type && !(x.oneTime && m.oneTimeUsed.includes(x.id)));
  if (!o.length) o = all.filter(x => !x.oneTime);
  // it keeps its best move for the moment it can end the fight, or has to save itself
  const best = o.filter(x => x.oneTime);
  if (best.length && random() < level.saves) { if (m.playerHp < 45 || m.enemyHp < 35) o = best; else if (o.length > best.length) o = o.filter(x => !x.oneTime); }
  return [...o].sort((a, b) => (b.power - (m.used[b.id] || 0)) - (a.power - (m.used[a.id] || 0)))[0];
}
export interface Hint { kind: Signal; types: MoveType[] }
export function signalFor(move: Move, level: Level, random: () => number = Math.random): Hint {
  const other = TYPES.filter(t => t !== move.type)[Math.floor(random() * 3)];
  if (level.signal === "none") return { kind: "none", types: [] };
  if (level.signal === "exact") return { kind: "exact", types: [move.type] };
  if (level.signal === "likely") return { kind: "likely", types: [random() < 0.75 ? move.type : other] };
  return { kind: "two", types: TYPES.filter(t => t === move.type || t === other) };
}

export interface RoundInput {
  move: Move; enemy: Move; faction: FactionId; defender: FactionId; level: Level;
  /** times this move / the enemy's move was used in this fight */
  used: number; enemyUsed: number;
  playerHp: number; won: number; lost: number;
  /** flat bonus from buffs and passives */
  bonus: number;
  last?: { playerDmg: number; enemyDmg: number } | null;
}
/** one round. self: what the move does to the player's own health (a price below 0, a cure above) */
export function playRound(i: RoundInput, random: () => number = Math.random): { playerDmg: number; enemyDmg: number; self: number; read: -1 | 0 | 1 } {
  const { move: m, enemy: e, last, level } = i, read = versus(m.type, e.type) as -1 | 0 | 1;
  const mine = read > 0 ? COUNTER_UP : read < 0 ? COUNTER_DOWN : 1, theirs = read < 0 ? COUNTER_UP : read > 0 ? COUNTER_DOWN : 1;
  const extra = (m.id === "ambush" && e.type === "attack" ? 4 : 0) + (m.id === "counter_strike" ? Math.round(e.power * 1.2) : 0) +
    (m.id === "perfect_form" && last?.enemyDmg === 0 ? 3 : 0) + (m.id === "mountain_echo" && last ? Math.round(last.playerDmg * 0.7) : 0) +
    (m.id === "mirror_slash" && last ? last.enemyDmg : 0) + (m.id === "final_command" ? 6 : 0) + (m.id === "officers_order" ? 3 : 0) +
    (m.id === "tactical_blade" ? 2 : 0) + (m.id === "field_intel" && read > 0 ? 3 : 0) + (m.id === "strategic_mind" ? i.won * 2 : 0) + (m.id === "last_stand" && i.playerHp < 40 ? 15 : 0);
  const power = m.id === "sea_storm" ? Math.floor(random() * 7) + 4 : Math.max(1, m.power - i.used);
  let playerDmg = calcDamage({ ...m, power }, i.faction, i.defender, i.bonus + extra, i.won, i.lost, 0.75, true, random) * mine * STRENGTH[i.faction][0];
  if (m.id === "blood_price") playerDmg *= 1.6;
  // a full block works once in a fight; after that it is an ordinary guard
  const full = m.id === "endure" || m.id === "rally", block = full ? (i.used ? 0.4 : 1) : calcBlock(m) * (m.id === "precision_slash" ? 0.3 : 1);
  const raw = calcDamage({ ...e, power: Math.max(1, e.power - i.enemyUsed) }, i.defender, i.faction, 0, 0, 0, 0.75, false, random) * level.might * STRENGTH[i.defender][1] * theirs;
  const enemyDmg = Math.max(0, Math.min(hitCap(i.defender), raw) - (m.id === "war_stomp" ? 3 : 0)) * (1 - block);
  return { playerDmg: Math.round(Math.min(hitCap(i.faction), playerDmg)), enemyDmg: Math.round(enemyDmg), self: m.id === "blood_price" ? -20 : m.id === "iron_meditation" ? Math.max(0, 15 - 5 * i.used) : 0, read };
}

/** after a lost fight: the one or two things that decided it, in plain words */
export function whyLost(o: { faction: FactionId; defender: FactionId; rounds: { playerMove: Move; enemyMove: Move }[]; healsLeft: number; level: Level }): string[] {
  const n = o.rounds.length, out: [number, string][] = [], beaten: Record<string, number> = {}, used: Record<string, number> = {}; let lostReads = 0, wonReads = 0;
  for (const r of o.rounds) { if (versus(r.playerMove.type, r.enemyMove.type) > 0) wonReads++; used[r.playerMove.id] = (used[r.playerMove.id] || 0) + 1; if (r.playerMove !== r.enemyMove && versus(r.playerMove.type, r.enemyMove.type) < 0) { lostReads++; const k = r.playerMove.type + ">" + r.enemyMove.type; beaten[k] = (beaten[k] || 0) + 1; } }
  if (o.rounds.some(r => r.playerMove.id === "noble_sacrifice")) return ["You sacrificed this fighter. The next one hits much harder."];
  if (lostReads) { const [k] = Object.entries(beaten).sort((a, b) => b[1] - a[1])[0]; const [mine, theirs] = k.split(">"); out.push([lostReads / n * 3, `Out-read ${lostReads} of ${n} rounds. ${cap(theirs)} beats ${cap(mine)}: answer ${cap(theirs)} with ${cap(BEATEN_BY[theirs as MoveType])}.`]); }
  if (!wonReads) out.push([1.2, "You never had the better type. A good read hits harder and takes less."]);
  const most = Object.entries(used).sort((a, b) => b[1] - a[1])[0];
  if (most && most[1] >= 3) out.push([most[1] / n * 2, `You used ${FACTIONS[o.faction].moves.find(m => m.id === most[0])?.label} ${most[1]} times. Every repeat makes it weaker${o.level.reads ? ", and this enemy learns it" : ""}.`]);
  if (matchup(o.faction, o.defender) < 0) out.push([1.4, `Bad match-up: ${FACTIONS[o.defender].name} has the better of ${FACTIONS[o.faction].name}.`]);
  if (o.healsLeft > 0) out.push([0.6, `You still had ${o.healsLeft} heal${o.healsLeft > 1 ? "s" : ""} left.`]);
  if (!out.length) out.push([0, "A close one. The dice went against you."]);
  return out.sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => x[1]);
}
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

/** prizes of a level. The consolation prizes (Strategic Retreat, Buke's Noble Guard) stay the normal Common on every level */
export const levelPrize = (base: number, level: Level, crate: "common" | "rare" | "ultra") => Math.round(base * level.prize[crate]);
/** the most one campaign can pay on a level: a perfect win with the Shogun's 15%, and the plunder on the way */
export const levelMaxPayout = (ultra: number, plunder: number, level: Level) => Math.ceil(ultra * level.prize.ultra * 1.15) + plunder * 2 + 100;
