// What happens to the money, boards, badges, side bets and bracket when a PvP match ends. Used by the turn-by-turn
// matches (submit-move) and the secret-move ones (fwpvp-duel.ts). Moved here from submit-move unchanged, except that
// every payment now carries the match's own key: the same prize can never be paid twice.
import { pvpMatchBadges } from "./fw-badges";
import { idemKey } from "../economy";
import { signInKind } from "./player-auth";
import type { PvpMatch } from "../types/fwpvp";
import { creditREBEL, getCrateRewards, recordPvpResult, unmarkActive, payoutBets, refundBets, getPvpEconomyConfig, tightenChatTTL, onTournamentMatchComplete, matchAccounts, reserveCrateAllowance, releaseCrateAllowance } from "./fwpvp";

const once = (match: PvpMatch, what: string) => ({ idem: idemKey(["pvp", match.challengeId, what]) });

/** the economy may miss a beat: the same key lets it be asked again without paying twice */
async function pay(playerId: string, amount: number, key: { idem: string }): Promise<number | null> {
  for (let i = 0; i < 3; i++) { const b = await creditREBEL(playerId, amount, key); if (b !== null || !signInKind(playerId)) return b; await new Promise(r => setTimeout(r, 250 * (i + 1))); }
  return null;
}

/** the match has just been completed: pays and records it. The caller saves the match */
export async function settlePvpMatch(match: PvpMatch): Promise<void> {
  // A match against a guest (or between two ids of one account) pays no crate
  // or tournament pot, refunds its side bets and stays off the PvP boards
  // (lib/server/fwpvp.ts matchAccounts). Antes still go back as below.
  const { withheld, accounts } = await matchAccounts(match);
  if (withheld) match.pvpRewardsWithheld = withheld;
  // ── Pot payout ──────────────────────────────────────────────────────
  // Pay the winner the full pvpPotPaid (challenger ante + opponent ante).
  // For ties (winnerPlayerId === null), refund both sides equally.
  // Defensive: only pay out if pvpPotPaid > 0 (handles legacy matches and
  // free-mode matches where pvpCost was 0). A tournament round's pot is no
  // one's ante: it is paid only when the match pays rewards.
  const potOnTable = withheld && match.tournamentId ? 0 : Number(match.pvpPotPaid ?? 0);
  if (withheld && match.tournamentId) match.pvpPotPaid = 0;
  if (potOnTable > 0) {
    if (match.winnerPlayerId) {
      // Winner takes all. Loser gets nothing — that's the whole point.
      await pay(match.winnerPlayerId, potOnTable, once(match, "pot"));
    } else if (match.challengerPlayerId && match.opponentPlayerId) {
      // True tie: refund each side their own ante so the books balance.
      // Half the pot to each side. (With 300/300 antes, this is exactly
      // what they paid in.)
      const refundEach = Math.floor(potOnTable / 2);
      if (refundEach > 0) {
        await pay(match.challengerPlayerId, refundEach, once(match, "tie-c"));
        await pay(match.opponentPlayerId, refundEach, once(match, "tie-o"));
      }
    }
    // Mark the pot as drained so a re-trigger of completion logic
    // (e.g. retry on a flaky save) doesn't double-pay.
    match.pvpPotPaid = 0;
  }

  // ── Crate reward (Commit F) ───────────────────────────────────────
  // On TOP of the pot, the winner gets a crate REBEL bonus matching what
  // AI mode pays for the same rarity. Loser gets nothing. Tie gets nothing.
  // The amount is read live from cfg.rewards (admin-configurable) and
  // snapshotted to match.pvpCrateRewardPaid for client display. Crates pay
  // at most the daily crate cap per winner's Rebel Economy account.
  let crateReward = 0;
  if (match.winnerPlayerId && match.winnerCrateRarity && !withheld && accounts) {
    try {
      const rewards = await getCrateRewards();
      let full = 0;
      if (match.winnerCrateRarity === "ultra") full = rewards.ultra;
      else if (match.winnerCrateRarity === "rare") full = rewards.rare;
      else if (match.winnerCrateRarity === "common") full = rewards.common;
      if (full > 0) {
        const winnerAccount = match.winnerPlayerId === match.challengerPlayerId ? accounts[0] : accounts[1];
        const { factionWarsPvpCrateDailyCap } = await getPvpEconomyConfig();
        const { allowed, day } = await reserveCrateAllowance(winnerAccount, full, factionWarsPvpCrateDailyCap);
        if (allowed < full) {
          match.pvpCrateCapped = true;
          match.pvpCrateRewardFull = full;
        }
        if (allowed > 0) {
          const paid = await pay(match.winnerPlayerId, allowed, once(match, "crate"));
          if (paid === null) await releaseCrateAllowance(winnerAccount, day, allowed);
          else crateReward = allowed;
        }
      }
    } catch {
      // If rewards lookup fails, don't crash completion. Set 0; admin
      // can manually adjust later via wallet endpoint.
      crateReward = 0;
    }
  }
  match.pvpCrateRewardPaid = crateReward;

  // ── Leaderboard recording (Commit J) ──────────────────────────────
  // Record win/loss/streak/REBEL totals for the PvP leaderboards. Best-
  // effort: helper swallows its own errors so a Redis hiccup can't break
  // match completion.
  if (!withheld) try {
    const winnerName =
      match.winnerPlayerId === match.challengerPlayerId
        ? (match.challengerDisplayName || "")
        : match.winnerPlayerId === match.opponentPlayerId
          ? (match.opponentDisplayName || "")
          : "";
    const loserName =
      match.loserPlayerId === match.challengerPlayerId
        ? (match.challengerDisplayName || "")
        : match.loserPlayerId === match.opponentPlayerId
          ? (match.opponentDisplayName || "")
          : "";
    const rebelEarned = potOnTable + crateReward;
    await recordPvpResult(
      match.winnerPlayerId || null,
      match.loserPlayerId || null,
      winnerName,
      loserName,
      rebelEarned,
    );
  } catch {}
  // Badges (lib/server/fw-badges.ts): only for matches that pay rewards, like the boards.
  if (!withheld) await pvpMatchBadges(match).catch(() => undefined);
  // Match concluded — drop from public Live Matches list. Best-effort.
  try { await unmarkActive(match.challengeId); } catch {}
  // Settle spectator side bets (Layer 2B). If there's a winner, payout;
  // if a tie (no winnerPlayerId), refund all bets in full. Idempotent
  // via the BETS_SETTLED flag.
  try {
    if (match.winnerPlayerId && match.loserPlayerId && !withheld) {
      const winnerSide = match.winnerPlayerId === match.challengerPlayerId ? "challenger" : "opponent";
      await payoutBets(match.challengeId, winnerSide);
    } else {
      await refundBets(match.challengeId);
    }
  } catch {}
  // Tighten chat TTL (Layer 2D). Re-fetch config in case admin changed
  // the cleanup window mid-match. Best-effort.
  try {
    const cfg2 = await getPvpEconomyConfig();
    await tightenChatTTL(match.challengeId, cfg2.factionWarsChatPostCleanupMins);
  } catch {}
}

/** after the save: a finished tournament match moves its winner on in the bracket */
export async function advanceTournament(match: PvpMatch): Promise<void> {
  // Tournament auto-advance: if this match is part of a tournament and it
  // just completed, propagate the winner forward and (if not final) spawn
  // the next-round match. Best-effort — failures don't break the response.
  if (match.status === "completed" && match.tournamentId && match.winnerPlayerId && match.loserPlayerId) {
    try {
      await onTournamentMatchComplete(
        match.tournamentId,
        match.challengeId,
        match.winnerPlayerId,
        match.loserPlayerId,
      );
    } catch (e) {
      // swallow — match is already saved, tournament can be repaired manually
    }
  }
}

/** nobody wins: both get their entry back */
export async function refundPvpMatch(match: PvpMatch, reason: "no_show" | "both_away"): Promise<void> {
  const each = match.tournamentId ? 0 : Number(match.pvpCost || 0), now = Date.now();
  if (each > 0 && match.challengerPaid) { await pay(match.challengerPlayerId, each, once(match, "back-c")); match.challengerPaid = false; }
  if (each > 0 && match.opponentPaid && match.opponentPlayerId) { await pay(match.opponentPlayerId, each, once(match, "back-o")); match.opponentPaid = false; }
  match.pvpPotPaid = 0; match.status = "cancelled"; match.cancelledReason = reason; match.cancelledAt = now; match.updatedAt = now;
  await refundBets(match.challengeId).catch(() => {});
  await unmarkActive(match.challengeId).catch(() => {});
}
