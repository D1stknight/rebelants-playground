// The server side of the secret-move PvP matches (rules: 2). Rules of a round: lib/factionWarsDuel.ts.
//  - A choice waits in its own store until both are in: it is never part of the match other people can read.
//  - There is no job running in the background. The clock is checked whenever anyone looks at the match (get.ts), which
//    both players' screens do every second and a half. Whoever looks first after the time is up plays the round.
//  - Everything that changes a match holds its lock, so two quick requests can never undo or repeat each other.
import { randomUUID } from "node:crypto";
import type { NextApiRequest, NextApiResponse } from "next";
import { redis } from "./redis";
import { getMatch, saveMatch, lockBets, getPvpEconomyConfig } from "./fwpvp";
import { PvpRuleError, rarityForWins } from "./fwpvp-rules";
import { settlePvpMatch, advanceTournament, refundPvpMatch } from "./fwpvp-settle";
import { runAsPlaygroundWriter } from "./raap-pvp-coordination";
import { signedPlayerIds } from "./player-auth";
import { MAX_HP, TEAM_SIZE, TERRITORY_COUNT } from "../factionWarsCore";
import { DUEL_RULES, FINISH_MS, MISSES, REST_MS, ROUND_MS, WAIT_MS, blockedMove, duelMove, duelMoves, nextFight, playDuel } from "../factionWarsDuel";
import type { PvpMatch, PvpRound, PvpSide } from "../types/fwpvp";

const SIDES = ["challenger", "opponent"] as const, other = (s: PvpSide): PvpSide => s === "challenger" ? "opponent" : "challenger";
const WEEK = 7 * 86400, GRACE = 2500;   // a choice made in the last second still has to travel
const LOCK = (id: string) => `ra:fwpvp:lock:${id}`, FIN = (id: string) => `ra:fwpvp:fin:${id}`;
export const turnOf = (m: PvpMatch) => `${m.currentTerritory}.${m.duel?.round ?? 0}`;
const PICKS = (m: PvpMatch) => `ra:fwpvp:picks:${m.challengeId}:${turnOf(m)}`;
const idOf = (m: PvpMatch, s: PvpSide) => s === "challenger" ? m.challengerPlayerId : m.opponentPlayerId;
const sideOf = (m: PvpMatch, player: string): PvpSide => { const s = SIDES.find(x => idOf(m, x) === player); if (!s) throw new PvpRuleError(403, "Not a participant in this match"); return s; };
const fighter = (m: PvpMatch, s: PvpSide) => s === "challenger" ? m.challengerTeam[m.challengerCurrentFactionIndex] : m.opponentTeam[m.opponentCurrentFactionIndex];

/** one change to a match at a time. Waits its turn for a few seconds; the lock frees itself if a server dies holding it */
export async function withMatchLock<T>(id: string, run: () => Promise<T>): Promise<T> {
  const token = randomUUID(), key = LOCK(id);
  for (let i = 0; ; i++) {
    if (await redis.set(key, token, { nx: true, ex: 30 })) break;
    if (i >= 30) throw new PvpRuleError(409, "This match is busy. Try again.");
    await new Promise(r => setTimeout(r, 120 + Math.random() * 120));
  }
  try { return await run(); }
  finally { await redis.eval("if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0", [key], [token]).catch(() => undefined); }
}
/** the same for a whole route that names a challengeId */
export function lockedMatch(handler: (req: NextApiRequest, res: NextApiResponse) => unknown) {
  return async (req: NextApiRequest, res: NextApiResponse) => {
    let id = ""; try { const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body; id = String(b?.challengeId || "").trim().slice(0, 64); } catch { /* the route answers it */ }
    if (req.method !== "POST" || !/^[a-z0-9]{6,20}$/.test(id)) return handler(req, res);
    try { return await withMatchLock(id, async () => handler(req, res)); }
    catch (e: any) { if (!res.headersSent) return res.status(e instanceof PvpRuleError ? e.status : 500).json({ ok: false, error: e?.message || "Internal error" }); }
  };
}

type Picks = Partial<Record<PvpSide, string>>;
const readPicks = async (m: PvpMatch): Promise<Picks> => m.status === "active" && m.duel?.startedAt ? ((await redis.hgetall<Record<string, string>>(PICKS(m))) || {}) as Picks : {};

/** a match as others may see it: whether each one has chosen, never what. Before both teams are locked, only your own is shown */
export async function shownMatch(m: PvpMatch, req?: NextApiRequest, picks?: Picks): Promise<PvpMatch> {
  if (m.rules !== DUEL_RULES) return m;
  const mine = req ? signedPlayerIds(req) : [], locked = { challenger: m.challengerTeam.length === TEAM_SIZE, opponent: m.opponentTeam.length === TEAM_SIZE };
  const p = picks || await readPicks(m), fin = m.territoryResults.length ? await redis.hgetall<Record<string, string>>(FIN(m.challengeId)).catch(() => null) : null;
  const out: PvpMatch = { ...m, live: { now: Date.now(), picked: { challenger: !!p.challenger, opponent: !!p.opponent }, locked, finishers: fin || {} } };
  if (!(locked.challenger && locked.opponent)) for (const s of SIDES) if (!mine.includes(idOf(m, s) || "-")) {
    if (s === "challenger") { out.challengerTeam = []; delete out.challengerOwn; } else { out.opponentTeam = []; delete out.opponentOwn; }
  }
  return out;
}

const stale = (m: PvpMatch, now: number) => (m.status === "team_selection" || m.status === "active" && !m.duel?.startedAt) && now - m.lastActionAt > WAIT_MS;
const arrived = (m: PvpMatch, s: PvpSide) => m.status === "team_selection" ? (s === "challenger" ? m.challengerTeam : m.opponentTeam).length === TEAM_SIZE : !!m.duel?.ready[s];
const due = (m: PvpMatch, p: Picks, now: number) => m.status === "active" && !!m.duel?.startedAt && (!!p.challenger && !!p.opponent || now > (m.duel.deadline || 0) + GRACE);

async function complete(m: PvpMatch, winner: PvpSide, now: number) {
  m.status = "completed"; m.currentTurnPlayerId = null; m.currentTurnSide = null;
  m.winnerPlayerId = idOf(m, winner); m.loserPlayerId = idOf(m, other(winner));
  m.winnerCrateRarity = rarityForWins(winner === "challenger" ? m.challengerTerritoriesWon : m.opponentTerritoriesWon);
  m.updatedAt = now; m.lastActionAt = now;
  await settlePvpMatch(m); await saveMatch(m); await advanceTournament(m);
}
/** one side is out: gave up, stopped choosing, or never came. The other one wins, with a crate if he had already won enough territories */
export async function loseDuel(m: PvpMatch, loser: PvpSide, why?: "clock" | "no_show"): Promise<PvpMatch> {
  m.forfeitedBy = idOf(m, loser) || undefined; if (why) m.forfeitReason = why;
  m.payoutPlayerId = idOf(m, other(loser)) || undefined;
  await complete(m, other(loser), Date.now()); return m;
}

/** plays whatever is due. Call it with the lock held */
async function advanceHeld(id: string, now: number): Promise<PvpMatch | null> {
  const m = await getMatch(id); if (!m || m.rules !== DUEL_RULES) return m;
  if (stale(m, now)) {
    const [c, o] = SIDES.map(s => arrived(m, s));
    if (m.tournamentId) return c === o ? m : loseDuel(m, c ? "opponent" : "challenger", "no_show");
    await refundPvpMatch(m, "no_show"); await saveMatch(m); return m;
  }
  const picks = await readPicks(m); if (!due(m, picks, now)) return m;
  const d = m.duel!, late = Math.max(0, Math.floor((now - (d.deadline || now)) / ROUND_MS));
  const moves = {} as Record<PvpSide, { move: NonNullable<ReturnType<typeof duelMove>>; auto: boolean }>;
  for (const s of SIDES) {
    const f = fighter(m, s), chosen = picks[s] ? duelMove(f, picks[s]!) : null;
    if (chosen && !blockedMove(d.sides[s], chosen)) { moves[s] = { move: chosen, auto: false }; d.missed[s] = 0; }
    else { const o = duelMoves(f, d.sides[s]); moves[s] = { move: o[Math.floor(Math.random() * o.length)], auto: true }; d.missed[s] += 1 + late; }
  }
  const gone = SIDES.filter(s => d.missed[s] >= MISSES);
  if (gone.length === 2) {
    if (!m.tournamentId) { await refundPvpMatch(m, "both_away"); await saveMatch(m); return m; }
    return loseDuel(m, m.challengerTerritoriesWon >= m.opponentTerritoriesWon ? "opponent" : "challenger", "clock");
  }
  if (gone.length) return loseDuel(m, gone[0], "clock");

  const side = (s: PvpSide) => ({ faction: fighter(m, s), hp: s === "challenger" ? m.challengerHp : m.opponentHp, won: s === "challenger" ? m.challengerTerritoriesWon : m.opponentTerritoriesWon, first: m.currentTerritory === 0, side: d.sides[s], move: moves[s].move });
  const r = playDuel(side("challenger"), side("opponent")), hit = { challenger: r.a, opponent: r.b };
  for (const s of SIDES) { const o = other(s); m.roundHistory.push({ territory: m.currentTerritory, roundInTerritory: d.round + 1, attackerSide: s, attackerFaction: fighter(m, s), defenderFaction: fighter(m, o), moveId: hit[s].move.id, moveType: hit[s].move.type,
    damageDealt: hit[s].dealt, defenderHpAfter: hit[o].hp, byPlayerId: idOf(m, s) || "", at: now, read: hit[s].read, ...(moves[s].auto ? { auto: true } : {}) } as PvpRound); d.sides[s] = hit[s].side; }
  m.challengerHp = r.a.hp; m.opponentHp = r.b.hp; d.round++;
  if (r.over) {
    const w: PvpSide = r.over === "a" ? "challenger" : "opponent";
    if (w === "challenger") m.challengerTerritoriesWon++; else m.opponentTerritoriesWon++;
    m.territoryResults.push({ territory: m.currentTerritory, challengerFaction: fighter(m, "challenger"), opponentFaction: fighter(m, "opponent"), winnerSide: w, challengerHpFinal: r.a.hp, opponentHpFinal: r.b.hp, rounds: d.round });
    m.challengerCurrentFactionIndex++; m.opponentCurrentFactionIndex++; m.currentTerritory++; m.challengerHp = m.opponentHp = MAX_HP;
    d.round = 0; for (const s of SIDES) d.sides[s] = nextFight(d.sides[s]);
    try { const cfg = await getPvpEconomyConfig(); if (m.currentTerritory >= Math.max(1, Math.min(TERRITORY_COUNT, cfg.factionWarsBetLockTerritory)) - 1) await lockBets(m.challengeId); } catch { /* bets stay open a little longer */ }
    if (m.currentTerritory >= TERRITORY_COUNT) { d.deadline = null; await complete(m, m.challengerTerritoriesWon > m.opponentTerritoriesWon ? "challenger" : "opponent", now); return m; }
  }
  d.deadline = now + ROUND_MS + (r.over ? REST_MS : 0);
  m.updatedAt = now; m.lastActionAt = now; await saveMatch(m); return m;
}

/** for anyone who looks: plays the round if it is due, and returns what may be shown */
export async function lookAtMatch(id: string, req?: NextApiRequest): Promise<PvpMatch | null> {
  const m = await getMatch(id); if (!m || m.rules !== DUEL_RULES) return m;
  const now = Date.now(), picks = await readPicks(m);
  if (!due(m, picks, now) && !(stale(m, now) && (!m.tournamentId || arrived(m, "challenger") !== arrived(m, "opponent")))) return shownMatch(m, req, picks);
  try { const n = await runAsPlaygroundWriter(id, () => withMatchLock(id, () => advanceHeld(id, Date.now()))); return n ? shownMatch(n, req) : null; }
  catch { return shownMatch(m, req, picks); }   // someone else is playing it right now: the next look shows it
}

/** a choice. The first one counts; the round plays as soon as both are in */
export async function submitSecretMove(m: PvpMatch, player: string, moveId: string, turn: string): Promise<PvpMatch> {
  const s = sideOf(m, player);
  if (m.status !== "active" || !m.duel?.startedAt) throw new PvpRuleError(409, "The fight is not running");
  if (turn && turn !== turnOf(m)) throw new PvpRuleError(409, "That round is over");
  const move = duelMove(fighter(m, s), moveId); if (!move) throw new PvpRuleError(400, "Move does not belong to active faction");
  const why = blockedMove(m.duel.sides[s], move); if (why) throw new PvpRuleError(409, why);
  if (Date.now() <= (m.duel.deadline || 0) + GRACE) { await redis.hsetnx(PICKS(m), s, moveId); await redis.expire(PICKS(m), WEEK); }
  const picks = await readPicks(m);
  const n = due(m, picks, Date.now()) ? await withMatchLock(m.challengeId, () => advanceHeld(m.challengeId, Date.now())) : m;
  return shownMatch(n || m);
}

/** Ready pressed. The clock starts when both have */
export async function readyForDuel(id: string, player: string): Promise<PvpMatch> {
  const m = await getMatch(id); if (!m) throw new PvpRuleError(404, "Match not found");
  const s = sideOf(m, player), now = Date.now();
  if (m.rules !== DUEL_RULES || m.status !== "active" || !m.duel) throw new PvpRuleError(409, "The fight is not ready yet");
  if (m.duel.startedAt || m.duel.ready[s]) return shownMatch(m);
  m.duel.ready[s] = true; m.updatedAt = now; m.lastActionAt = now;
  if (m.duel.ready.challenger && m.duel.ready.opponent) { m.duel.startedAt = now; m.duel.deadline = now + ROUND_MS + 6000; }
  await saveMatch(m); return shownMatch(m);
}

/** the winner of a territory chose the finishing move: the other screens play the same one */
export async function chooseFinisher(id: string, player: string, territory: number, finisher: string): Promise<void> {
  const m = await getMatch(id); if (!m || m.rules !== DUEL_RULES) throw new PvpRuleError(404, "Match not found");
  const s = sideOf(m, player), t = m.territoryResults.find(x => x.territory === territory), at = m.roundHistory.filter(r => r.territory === territory).pop()?.at || 0;
  if (!t || t.winnerSide !== s || Date.now() - at > FINISH_MS + 45_000) throw new PvpRuleError(409, "Not your finisher");
  await redis.hsetnx(FIN(id), String(territory), finisher); await redis.expire(FIN(id), WEEK);
}
