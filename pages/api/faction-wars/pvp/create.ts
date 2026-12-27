import { withPlaygroundMatchExperience } from "../../../../lib/server/raap-fwpvp-experience";
import { withSignedPlayer } from "../../../../lib/server/player-auth";
// POST /api/faction-wars/pvp/create
//
// Creates a new PvP challenge. Returns the challengeId and shareable path.
// Challenger may optionally lock their team at create time. If not, they pick
// after the opponent accepts (same screen as opponent).
//
// Identity: the challengerPlayerId must be the player a signed session proves
// (withSignedPlayer, lib/server/player-auth.ts); the displayName is still the caller's.

import type { NextApiRequest, NextApiResponse } from "next";
import { generateChallengeId, saveMatch, addPlayerMatch, markActive, getPvpEconomyConfig, spendREBEL, getREBELBalance } from "../../../../lib/server/fwpvp";
import { TEAM_SIZE, MAX_HP, FACTIONS, FACTION_IDS } from "../../../../lib/factionWarsCore";
import type { PvpMatch, CreateChallengeRequest } from "../../../../lib/types/fwpvp";
import type { FactionId } from "../../../../lib/factionWarsCore";

const VALID_FACTION_IDS = new Set<string>(FACTION_IDS);

function sanitizeTeam(raw: unknown): FactionId[] | null {
  if (!Array.isArray(raw)) return null;
  if (raw.length !== TEAM_SIZE) return null;
  const seen = new Set<string>();
  const out: FactionId[] = [];
  for (const item of raw) {
    const id = String(item).toLowerCase();
    if (!VALID_FACTION_IDS.has(id)) return null;
    if (seen.has(id)) return null; // no duplicates
    seen.add(id);
    out.push(id as FactionId);
  }
  return out;
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  try {
    const body = (typeof req.body === "string" ? JSON.parse(req.body) : req.body || {}) as Partial<CreateChallengeRequest>;
    const challengerPlayerId = String(body.challengerPlayerId || "").trim().slice(0, 64);
    const challengerDisplayName = String(body.challengerDisplayName || "").trim().slice(0, 64);
    if (!challengerPlayerId) return res.status(400).json({ ok: false, error: "Missing challengerPlayerId" });
    if (!challengerDisplayName) return res.status(400).json({ ok: false, error: "Missing challengerDisplayName" });

    let challengerTeam: FactionId[] = [];
    if (body.challengerTeam !== undefined) {
      const t = sanitizeTeam(body.challengerTeam);
      if (t === null) return res.status(400).json({ ok: false, error: "Invalid challengerTeam" });
      challengerTeam = t;
    }

    // ── Economy gate ─────────────────────────────────────────────────────
    // Check live admin config. Reject if PvP is disabled, OR if challenger
    // can't afford the ante. Snapshot the cost on the match so admin tweaks
    // mid-game don't break refund / payout math later.
    //
    // Variable wager (Layer 2A): challenger may pick a tier from
    // factionWarsPvpWagerTiers. If body.wagerAmount is omitted or invalid,
    // we fall back to factionWarsPvpCost (the default highlighted tier).
    const econCfg = await getPvpEconomyConfig();
    if (!econCfg.factionWarsPvpEnabled) {
      return res.status(403).json({ ok: false, error: "PvP is currently disabled" });
    }
    const tiers = econCfg.factionWarsPvpWagerTiers;
    const requestedWager = Number(body.wagerAmount);
    let ante: number;
    if (Number.isFinite(requestedWager) && requestedWager >= 0) {
      if (!tiers.includes(requestedWager)) {
        return res.status(400).json({
          ok: false,
          error: `Invalid wager. Allowed tiers: ${tiers.join(", ")}.`,
          allowedTiers: tiers,
        });
      }
      ante = requestedWager;
    } else {
      ante = econCfg.factionWarsPvpCost;
    }
    if (ante > 0) {
      const bal = await getREBELBalance(challengerPlayerId);
      if (bal < ante) {
        return res.status(400).json({
          ok: false,
          error: `Insufficient REBEL. Need ${ante}, have ${bal}.`,
          balance: bal,
          required: ante,
        });
      }
      const newBal = await spendREBEL(challengerPlayerId, ante);
      if (newBal === null) {
        // Race / network glitch — balance changed between check and spend.
        return res.status(400).json({ ok: false, error: "Could not deduct ante (try again)" });
      }
    }

    const challengeId = generateChallengeId();
    const now = Date.now();

    const match: PvpMatch = {
      rules: 2,   // secret moves (lib/factionWarsDuel.ts). Matches made before this keep the turn-by-turn rules
      challengeId,
      status: "pending",
      challengerPlayerId,
      challengerDisplayName,
      opponentPlayerId: null,
      opponentDisplayName: null,
      challengerTeam,
      opponentTeam: [],
      currentTurnPlayerId: null,
      currentTurnSide: null,
      challengerCurrentFactionIndex: 0,
      opponentCurrentFactionIndex: 0,
      challengerHp: MAX_HP,
      opponentHp: MAX_HP,
      currentTerritory: 0,
      roundHistory: [],
      territoryResults: [],
      challengerTerritoriesWon: 0,
      opponentTerritoriesWon: 0,
      winnerPlayerId: null,
      loserPlayerId: null,
      winnerCrateRarity: null,
      // PvP economy snapshot (Commit C). challenger has paid by now (or ante=0).
      pvpCost: ante,
      pvpPayoutMode: econCfg.factionWarsPvpPayoutMode,
      pvpPotPaid: ante,
      challengerPaid: ante > 0,
      opponentPaid: false,
      // Heal counters (Commit E). Capped at factionWarsHealMax per side.
      challengerHealsUsed: 0,
      opponentHealsUsed: 0,
      // Spell mechanic — neither side has cast yet, no active DoT.
      challengerSpellUsed: false,
      opponentSpellUsed: false,
      spellChallengerActive: null,
      spellOpponentActive: null,
      // Crate REBEL bonus paid to winner on completion (Commit F).
      // Set by submit-move.ts on the active→completed transition.
      pvpCrateRewardPaid: 0,
      createdAt: now,
      updatedAt: now,
      lastActionAt: now,
      // Spectator visibility (Layer 2C). Default false (public — visible in
      // the Live Matches lobby). Challenger may opt in to a private match
      // by sending isPrivate: true; only viewers with the direct link will
      // see it.
      isPrivate: body.isPrivate === true,
    };

    await saveMatch(match);
    await addPlayerMatch(challengerPlayerId, challengeId);
    // Add to active index so the public Live Matches list can find it.
    // (listActiveMatches filters out isPrivate=true at read time.)
    await markActive(challengeId);

    return res.status(200).json({
      ok: true,
      challengeId,
      sharePath: `/faction-wars/challenge/${challengeId}`,
      match,
    });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e?.message || "Internal error" });
  }
}

export default withSignedPlayer("challengerPlayerId", withPlaygroundMatchExperience("create", handler));
