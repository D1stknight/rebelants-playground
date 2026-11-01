// pages/api/faction-wars/record.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { redis } from "../../../lib/server/redis";
import { addToEarnedTotal, updateBalanceLeaderboard } from "../../../lib/server/leaderboards";
import { actingPlayer, isAdminRequest, isInternalRequest } from "../../../lib/server/player-auth";
import { firstRecord, runOutcome } from "../../../lib/server/gameRuns";
import { queueHeckle } from "../../../lib/server/heckle";
import { FACTIONS, type FactionId } from "../../../lib/factionWarsCore";

const LB_FW_WARLORDS  = "ra:fw:lb:warlords";
const FW_FACTION_PLAYER = (fid: string) => `ra:fw:faction:${fid}`;
const LB_FW_FACTIONS  = "ra:fw:lb:factions";
const LB_FW_STREAKS   = "ra:fw:lb:streaks";
const LB_FW_RICH      = "ra:fw:lb:rich";
const LB_FW_PERFECT   = "ra:fw:lb:perfect";
const FW_NAMES        = "ra:fw:player_names";
const FW_STREAK_KEY   = (pid: string) => `ra:fw:streak:${pid}`;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Method not allowed" });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body ?? {});
    let playerId         = String(body.playerId    || "guest").trim().slice(0, 64) || "guest";
    const playerName     = String(body.playerName  || "").trim().slice(0, 64);
    const rarity         = String(body.rarity      || "none");
    let pointsAwarded    = Number(body.pointsAwarded || 0);
    const territoriesWon = Math.max(0, Math.min(5, Math.floor(Number(body.territoriesWon || 0)) || 0));
    const team: string[] = Array.isArray(body.team) ? body.team.slice(0, 5).map((f: unknown) => String(f).slice(0, 24)) : [];
    const perfect        = !!body.perfect && territoriesWon === 5;

    // ✅ A player's campaign goes on the boards once, from the Faction Wars run their account paid the entry
    // for, with the points the server paid in that run (the RAAP solo campaign's verified results are trusted).
    let heckleUser = "";
    if (!(isAdminRequest(req) || isInternalRequest(req))) {
      const who = await actingPlayer(req, playerId);
      if (!who.ok) return res.status(401).json({ ok: false, error: "Sign in again to record your campaign.", signIn: who.signIn });
      const out = await runOutcome({ runId: body.runId, userId: who.user.userId });
      if (!out || out.game !== "faction-wars" || !(await firstRecord("fw", out.id))) return res.status(200).json({ ok: true, recorded: false });
      playerId = who.playerId;
      pointsAwarded = out.points;
      heckleUser = who.user.userId;
    }
    if (playerName) await redis.hset(FW_NAMES, { [playerId]: playerName }).catch(() => {});
    if (territoriesWon > 0) await redis.zincrby(LB_FW_WARLORDS, territoriesWon, playerId);
    if (rarity !== "none" && team.length > 0) {
      for (const fid of team) {
        await redis.zincrby(LB_FW_FACTIONS, 1, fid);
        // Track per-faction player wins
        await redis.zincrby(FW_FACTION_PLAYER(fid), 1, playerId);
      }
    }
    const streakKey = FW_STREAK_KEY(playerId);
    if (rarity !== "none") {
      const newStreak = await redis.incr(streakKey);
      await redis.expire(streakKey, 60 * 60 * 24 * 30);
      const current = await redis.zscore(LB_FW_STREAKS, playerId).catch(() => 0);
      if (newStreak > Number(current || 0)) await redis.zadd(LB_FW_STREAKS, { score: newStreak, member: playerId });
    } else {
      await redis.set(streakKey, 0);
    }
    if (pointsAwarded > 0) {
      await redis.zincrby(LB_FW_RICH, pointsAwarded, playerId);
      await addToEarnedTotal(playerId, pointsAwarded);
    }
    if (perfect) await redis.zincrby(LB_FW_PERFECT, 1, playerId);
    // Ant-Thony's line about the campaign (lib/server/heckle.ts): only for a run the server checked above
    if (heckleUser) {
      const crate = ["common", "rare", "ultra"].includes(rarity) ? rarity : "";
      const names = team.map((f) => FACTIONS[f as FactionId]?.name).filter(Boolean).slice(0, 5);
      await queueHeckle(heckleUser, "faction-wars", {
        text: "a Faction Wars campaign against the computer: won " + territoriesWon + " of 5 territories" + (names.length ? " with a team of " + names.join(", ") : "") + (crate ? ", earned a " + crate + " crate" : ", no crate"),
        score: territoriesWon,
        good: territoriesWon >= 3 ? true : territoriesWon <= 1 ? false : undefined,
        big: territoriesWon === 5 ? "a perfect 5 of 5 campaign" : crate === "ultra" ? "an ultra crate" : territoriesWon === 0 ? "lost every territory" : undefined,
        name: playerName || undefined,
      });
    }
    try {
      // the balance is only read for the player a signed session proves (the balance route answers 0 for others)
      const who = await actingPlayer(req, playerId);
      if (who.ok && who.playerId === playerId) await updateBalanceLeaderboard(playerId, Number(who.user.balance));
    } catch {}
    return res.status(200).json({ ok: true });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e?.message || "Failed" });
  }
}