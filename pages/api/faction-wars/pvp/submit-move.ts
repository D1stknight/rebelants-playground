import { withPlaygroundMatchExperience } from "../../../../lib/server/raap-fwpvp-experience";
import { withSignedPlayer } from "../../../../lib/server/player-auth";
// POST /api/faction-wars/pvp/submit-move
//
// The current-turn player submits ONE move. The move is applied as a direct
// attack against the opponent's currently-active fighter. Damage is computed
// using calcDamage from factionWarsCore. There is no concurrent counter-move
// — PvP is strict sequential turn-taking, as called out in the design spec.
//
// After damage:
//   - If defender HP > 0: turn flips to the other player.
//   - If defender HP <= 0: territory ends. The attacker wins this territory.
//     Both sides advance their currentFactionIndex. HPs reset to MAX_HP.
//     currentTerritory increments. If currentTerritory >= TERRITORY_COUNT
//     OR either side has no more fighters, the match completes.
//
// After completion: winner is the side with more territoriesWon. Crate rarity
// is determined by the WINNER's territoriesWon (3=common, 4=rare, 5=ultra).
// Loser gets nothing per design spec.
//
// Validation: the submitted moveId must belong to the moves[] of the player's
// currently-active faction. This prevents move spoofing.

import type { NextApiRequest, NextApiResponse } from "next";
import { getMatch, saveMatch, lockBets, getPvpEconomyConfig } from "../../../../lib/server/fwpvp";
import { settlePvpMatch, advanceTournament } from "../../../../lib/server/fwpvp-settle";
import { submitSecretMove } from "../../../../lib/server/fwpvp-duel";
import {TERRITORY_COUNT} from "../../../../lib/factionWarsCore";
import {applyPvpMove, PvpRuleError} from "../../../../lib/server/fwpvp-rules";
import type {SubmitMoveRequest} from "../../../../lib/types/fwpvp";

export async function submitPvpMove(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  try {
    const body = (typeof req.body === "string" ? JSON.parse(req.body) : req.body || {}) as Partial<SubmitMoveRequest>;
    const challengeId = String(body.challengeId || "").trim().slice(0, 64);
    const playerId = String(body.playerId || "").trim().slice(0, 64);
    const moveId = String(body.moveId || "").trim().slice(0, 64);

    if (!challengeId) return res.status(400).json({ ok: false, error: "Missing challengeId" });
    if (!playerId) return res.status(400).json({ ok: false, error: "Missing playerId" });
    if (!moveId) return res.status(400).json({ ok: false, error: "Missing moveId" });

    const current = await getMatch(challengeId);
    if (!current) return res.status(404).json({ ok: false, error: "Match not found" });
    if (current.rules === 2) return res.status(200).json({ ok: true, match: await submitSecretMove(current, playerId, moveId, String((body as any).turn || "")) });
    const now = Date.now();
    const {match, round, territoryEnded} = applyPvpMove(current, playerId, moveId, now);
    if (territoryEnded) {
      // Lock spectator side bets if we've entered or passed the lock territory
      // (Layer 2B). 1-indexed admin config; currentTerritory is 0-indexed.
      // Best-effort — failure here doesn't block the match from progressing.
      try {
        const cfg = await getPvpEconomyConfig();
        const lockIdx = Math.max(1, Math.min(TERRITORY_COUNT, cfg.factionWarsBetLockTerritory)) - 1;
        if (match.currentTerritory >= lockIdx) {
          await lockBets(match.challengeId);
        }
      } catch {}
    }
    if (match.status === "completed") {
      await settlePvpMatch(match);
    }

    match.updatedAt = now;
    match.lastActionAt = now;
    await saveMatch(match);

    await advanceTournament(match);

    return res.status(200).json({ ok: true, match, round, territoryEnded });
  } catch (e: any) {
    if (e instanceof PvpRuleError) return res.status(e.status).json({ok:false,error:e.message});
    return res.status(500).json({ ok: false, error: e?.message || "Internal error" });
  }
}

export default withSignedPlayer("playerId", withPlaygroundMatchExperience("submit-move", submitPvpMove));
