// Faction Wars PvP, the new rules (matches with rules: 2). Both players choose in secret, then both moves play at once.
// Same reads, blocks, repeats and special moves as the campaign against the computer (lib/factionWarsLevels.ts).
// Pure: the server plays it (lib/server/fwpvp-duel.ts), the screens read the same constants, the simulator tunes STRENGTH.
import { FACTIONS, MAX_HP, calcBlock, calcDamage, calcPassiveBonus, type FactionId, type Move } from "./factionWarsSoloRules";
import { COUNTER_DOWN, COUNTER_UP, HIT_CAP, canHeal, versus, type MoveType } from "./factionWarsLevels";

export const DUEL_RULES = 2;
/** time to choose a move; the extra time while the finishing move plays; missed choices in a row that lose the match */
export const ROUND_MS = 60_000, REST_MS = 28_000, MISSES = 3;
/** a finisher the winner chose is taken for this long after the knock-out */
export const FINISH_MS = 13_000;
/** nobody came to pick a team or to press Ready for this long: the match ends (everyone gets the entry back) */
export const WAIT_MS = 24 * 60 * 60 * 1000;

export interface DuelSide {
  /** uses of each move in this fight, and the once-only moves that are gone */
  used: Record<string, number>; one: string[];
  /** next fight's bonus after a sacrifice; a timed bonus; bonds and meditation that last the match; one strong next hit; no more defending */
  sac: number; buff: number; buffRounds: number; bond: number; med: number; cmd: boolean; rage: boolean;
  last: { dealt: number; taken: number } | null;
}
export const newSide = (): DuelSide => ({ used: {}, one: [], sac: 0, buff: 0, buffRounds: 0, bond: 0, med: 0, cmd: false, rage: false, last: null });
/** a new territory: fresh fighter, but what lasts the match stays */
export const nextFight = (s: DuelSide): DuelSide => ({ ...newSide(), one: s.one, sac: s.sac, bond: s.bond, med: s.med, buff: s.med * 2, buffRounds: s.med ? 99 : 0 });

/** evens the factions out in PvP, with Ronin a clear step above (he cannot be healed) */
export const DUEL_STRENGTH: Record<FactionId, number> = {
  samurai: 0.91, ronin: 1.34, warrior: 0.85, ashigaru: 1.26, shogun: 0.74, buke: 1.2, kenshi: 0.78, wokou: 1.39, sohei: 0.88, yamabushi: 0.9, bushi: 1.01,
};
export const DUEL_MIGHT = 1.25;
const cap = (f: FactionId) => f === "ronin" ? 55 : HIT_CAP;

export const duelBonus = (s: DuelSide) => s.sac + (s.buffRounds > 0 ? s.buff : 0) + s.bond + (s.cmd ? 8 : 0);
export const powerLeft = (s: DuelSide, m: Move) => Math.max(1, m.power - (s.used[m.id] || 0));
/** why a move cannot be played now, or "" */
export const blockedMove = (s: DuelSide, m: Move) => m.oneTime && s.one.includes(m.id) ? "Used" : s.rage && m.type === "defend" ? "Locked by Berserker Rage" : "";
export const duelMoves = (f: FactionId, s: DuelSide) => FACTIONS[f].moves.filter(m => !blockedMove(s, m));
export const duelMove = (f: FactionId, id: string) => FACTIONS[f]?.moves.find(m => m.id === id) || null;
/** the moves that earn REBEL against the computer are plain moves here: PvP money is the pot and nothing else */
const PLAIN: Record<string, string> = { strategic_ret: "Fall back in good order. Blocks 25% of the hit", divine_auth: "Straight damage, no tricks", cutlass_raid: "Straight damage, no tricks", plunder: "Straight damage, no tricks",
  iron_will: "Blocks 35% of the hit", shield_wall: "Blocks 35% of the hit", shadow_step: "Dodge. Blocks 40% of the hit", ghost_tide: "Disappear. Blocks 40% of the hit", rally: "Full block the first time in a fight, 40% after that", endure: "Full block the first time in a fight, 40% after that. Cannot finish a fight" };
export const duelDesc = (m: Move) => PLAIN[m.id] || m.desc;

export interface DuelFighter { faction: FactionId; hp: number; won: number; first: boolean; side: DuelSide; move: Move }
export interface DuelHit { move: Move; dealt: number; self: number; hp: number; read: -1 | 0 | 1; side: DuelSide }
export interface DuelRound { a: DuelHit; b: DuelHit; over: null | "a" | "b" }

const weakest = (f: FactionId) => FACTIONS[f].moves.reduce((x, y) => y.power < x.power ? y : x);
const DECREE = ["imperial_decree", "final_command"];

function hit(me: DuelFighter, mine: Move, foe: DuelFighter, theirs: Move, random: () => number): number {
  const read = versus(mine.type, theirs.type), last = me.side.last;
  const extra = (mine.id === "ambush" && theirs.type === "attack" ? 4 : 0) + (mine.id === "counter_strike" ? Math.round(theirs.power * 1.2) : 0) +
    (mine.id === "perfect_form" && last?.taken === 0 ? 3 : 0) + (mine.id === "mountain_echo" && last ? Math.round(last.dealt * 0.7) : 0) +
    (mine.id === "mirror_slash" && last ? last.taken : 0) + (mine.id === "final_command" ? 6 : 0) + (mine.id === "officers_order" ? 3 : 0) +
    (mine.id === "tactical_blade" ? 2 : 0) + (mine.id === "field_intel" && read > 0 ? 3 : 0) + (mine.id === "strategic_mind" ? me.won * 2 : 0) + (mine.id === "last_stand" && me.hp < 40 ? 15 : 0);
  const power = mine.id === "sea_storm" ? Math.floor(random() * 7) + 4 : powerLeft(me.side, mine);
  let d = calcDamage({ ...mine, power }, me.faction, foe.faction, calcPassiveBonus(me.faction, me.won, me.first) + duelBonus(me.side) + extra, me.won, 0, 0.75, true, random)
    * DUEL_MIGHT * DUEL_STRENGTH[me.faction] * (read > 0 ? COUNTER_UP : read < 0 ? COUNTER_DOWN : 1);
  if (mine.id === "blood_price") d *= 1.6;
  const full = theirs.id === "endure" || theirs.id === "rally";
  const block = (full ? (foe.side.used[theirs.id] ? 0.4 : 1) : calcBlock(theirs)) * (mine.id === "precision_slash" ? 0.3 : 1);
  return Math.round(Math.max(0, Math.min(cap(me.faction), d) - (theirs.id === "war_stomp" ? 3 : 0)) * (1 - block));
}
function after(me: DuelFighter, m: Move, dealt: number, taken: number): DuelSide {
  const o = me.side, s: DuelSide = { ...o, used: { ...o.used, [m.id]: (o.used[m.id] || 0) + 1 }, one: m.oneTime ? [...o.one, m.id] : o.one, sac: 0, cmd: false, buffRounds: Math.max(0, o.buffRounds - 1), last: { dealt, taken } };
  const buff = (n: number, r: number) => { s.buff = n; s.buffRounds = r; };
  if (m.id === "berserker_rage") s.rage = true;
  if (m.id === "iron_code") buff(3, 8);
  if (m.id === "death_mark") buff(2, 4);
  if (m.id === "battle_cry") buff(4, 5);
  if (m.id === "iron_meditation") buff(3, 4);
  if (m.id === "blade_harmony" || m.id === "honor_bond") s.bond += 3;
  if (m.id === "command_strike") s.cmd = true;
  if (m.id === "meditation") s.med++;
  if (m.id === "spirit_vision") buff(Math.max(3, s.buff), Math.max(3, s.buffRounds));
  if (m.id === "mountain_seal") buff(s.buff + 3, Math.max(4, s.buffRounds));
  if (m.id === "noble_sacrifice") s.sac = 12;
  return s;
}
/** both moves at once. A decree turns the other move into that fighter's weakest one */
export function playDuel(a: DuelFighter, b: DuelFighter, random: () => number = Math.random): DuelRound {
  const am = DECREE.includes(b.move.id) ? weakest(a.faction) : a.move, bm = DECREE.includes(a.move.id) ? weakest(b.faction) : b.move;
  const read = versus(am.type, bm.type) as -1 | 0 | 1;
  const quits = (m: Move) => m.id === "noble_sacrifice";
  const da = quits(am) || quits(bm) ? 0 : hit(a, am, b, bm, random), db = quits(am) || quits(bm) ? 0 : hit(b, bm, a, am, random);
  const self = (f: DuelFighter, m: Move) => m.id === "blood_price" ? -Math.min(20, f.hp - 1) : m.id === "iron_meditation" && canHeal(f.faction) ? Math.max(0, Math.min(MAX_HP - f.hp, 15 - 5 * (f.side.used[m.id] || 0))) : 0;
  const sa = self(a, am), sb = self(b, bm);
  // left below zero on purpose: when both fall at once, the one who was hit less far below zero still stands
  let ra = quits(am) ? -999 : a.hp + sa - db, rb = quits(bm) ? -999 : b.hp + sb - da;
  if (am.id === "endure" && rb <= 0) rb = 1;
  if (bm.id === "endure" && ra <= 0) ra = 1;
  let over: DuelRound["over"] = null;
  if (ra <= 0 || rb <= 0) over = ra > rb ? "a" : rb > ra ? "b" : read > 0 ? "a" : read < 0 ? "b" : random() < 0.5 ? "a" : "b";
  const hpA = over === "a" ? Math.max(1, ra) : Math.max(0, ra), hpB = over === "b" ? Math.max(1, rb) : Math.max(0, rb);
  return { over, a: { move: am, dealt: da, self: sa, hp: over === "b" ? 0 : hpA, read, side: after(a, am, da, db) }, b: { move: bm, dealt: db, self: sb, hp: over === "a" ? 0 : hpB, read: -read as -1 | 0 | 1, side: after(b, bm, db, da) } };
}

/** what a player has shown so far, for the other one to read: how often each type */
export const typeCount = (types: MoveType[]) => types.reduce((c, t) => { c[t]++; return c; }, { attack: 0, trick: 0, magic: 0, defend: 0 } as Record<MoveType, number>);
