// pages/api/admin/config.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { redis } from "../../../lib/server/redis";
import { DEFAULT_MAX_PAYOUT, RUN_RULES } from "../../../lib/server/gameRuns";

const KEY = "ra:config:economy";

function headerValue(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

function isAuthed(req: NextApiRequest) {
  // accept either header name
  const provided =
    headerValue(req.headers["x-admin-key"]) ||
    headerValue(req.headers["x-admin-token"]) ||
    "";

  // accept either env var name
  const expected = process.env.ADMIN_KEY || process.env.ADMIN_TOKEN || "";

  if (!expected) return false;
  return !!provided && provided === expected;
}

const DEFAULTS = {
  shuffleCost: 500,
  shuffleSwaps: 8,
  shuffleTrackBonus: 50,
  shuffleFavorPity: 5,
  shuffleRoyalEnabled: true,
  shuffleRoyalUltraMult: 3,
  shuffleFollowEasy: 100,
  shuffleFollowFast: 200,
  shuffleFollowVeryFast: 300,
  shuffleFollowPerDay: 10,
  dailyClaim: 200,
  dailyEarnCap: 500,
  currency: "REBEL",

  tunnelCost: 50,
  tunnelRunSeconds: 60,
  tunnelCrystalCount: 8,
  tunnelSugarCount: 18,
  tunnelCrumbCount: 95,
  tunnelWallBreaks: 5,
  tunnelSpiderSpeedMs: 160,
  tunnelLives: 5,
  tunnelPowerups: true,
  tunnelFloorBonus: 25,
  tunnelFloorTimeBonus: 20,
  tunnelRocks: 3,
  tunnelLivesCap: 10,
  tunnelPowFreeze: 2,
  tunnelPowClaw: 1,
  tunnelPowDecoy: 1,
  tunnelPowRush: 1,
  tunnelPointsPerRebel: 30,
  tunnelTopPrize: 300,
  descentCost: 300,
  bountyCost: 100,
  gpCost: 100,
  raidCost: 600,
  raidCarrierSurvival: 0.20,
  raidUltraCarriers: 4,
  raidUltraRatio: 0.65,

  // read by the games but not saved before Oct 29 (lib/raidRules.ts, shuffle/start.ts, points/spend.ts)
  shuffleEggCount: 5,
  raidRareCarriers: 1,
  raidRareRatio: 0.40,
  raidCommonSurvivors: 5,
  factionWarsHealCost: 25,
  factionWarsHealAmt: 30,
  factionWarsHealMax: 2,
  factionWarsPlunderBonus: 50,

  // PvP chat language filter (lib/server/chat-filter.ts)
  factionWarsChatFilter: true,

  // Ant-Thony's heckler: one line after a run (lib/server/heckle.ts)
  heckleOn: true,
  heckleChance: 25,        // % of ordinary runs he talks after (big moments always)
  heckleCooldownSec: 120,  // at most one line per player this often
  heckleGamesOff: {} as Record<string, boolean>,

  // games switched off from the Rebel Console: { [game]: true } (points/spend.ts, raid/launch.ts)
  gamesOff: {} as Record<string, boolean>,

  // PvP crates: REBEL a Rebel Economy account can win from crates per UTC day (0 = no cap)
  factionWarsPvpCrateDailyCap: 1000,

  // Tournaments
  factionWarsTournamentEnabled: true,
  factionWarsTournamentMaxSize: 32,
  factionWarsTournamentDefaultFee: 300,
  factionWarsTournamentDefaultPots: [300, 500, 1000, 2000],

  rewards: { none: 0, common: 50, rare: 100, ultra: 200 },

  // ✅ Pro Odds (weights) — Admin editable
  // NOTE: these do NOT have to add to 100
  rarityWeights: { none: 45, common: 37, rare: 15, ultra: 3 },

  // ✅ Rare merch chance (decimal) — 0.01 = 1%
  rareMerchChance: 0.01,
  // how often an ultra crate gives merch from prizePools.ultra when some is in stock (lib/server/prizeTable.ts)
  ultraMerchChance: 0,

  // ✅ Prize pools per rarity (future use)
  prizePools: {
    none: [{ type: "NONE", label: "Nothing this time", points: 0 }],
    common: [{ type: "POINTS", label: "50 REBEL", points: 50 }],
    rare: [{ type: "POINTS", label: "100 REBEL", points: 100 }],
    ultra: [{ type: "POINTS", label: "200 REBEL", points: 200 }],
  },

  // ✅ Ultra min reward fallback
  ultraMinReward: 50,

  // Game payouts (lib/server/gameRuns.ts)
  payoutGuard: "enforce",
  descentMaxPayout: DEFAULT_MAX_PAYOUT.descent,
  bountyMaxPayout: DEFAULT_MAX_PAYOUT.bounty,
  tunnelMaxPayout: DEFAULT_MAX_PAYOUT.tunnel,
  factionWarsMaxPayout: DEFAULT_MAX_PAYOUT["faction-wars"],
  gameDailyCapMode: "watch",
  gameDailyCaps: {} as Record<string, number>,
};

function safeNum(v: any, fallback: number) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (!isAuthed(req)) return res.status(401).json({ ok: false, error: "Unauthorized" });

  if (req.method === "GET") {
  const raw = await redis.get(KEY);
  const parsed = raw ? (typeof raw === "string" ? JSON.parse(raw) : raw) : {};

   const merged = {
    ...DEFAULTS,
    ...(parsed || {}),
    rewards: {
      ...DEFAULTS.rewards,
      ...(parsed as any)?.rewards,
    },

    // ✅ keep Pro Odds + Rare merch chance if saved
    rarityWeights: {
      ...DEFAULTS.rarityWeights,
      ...(parsed as any)?.rarityWeights,
    },
    rareMerchChance: safeNum((parsed as any)?.rareMerchChance, DEFAULTS.rareMerchChance),

    prizePools: {
      ...DEFAULTS.prizePools,
      ...(parsed as any)?.prizePools,
      none: Array.isArray((parsed as any)?.prizePools?.none) ? (parsed as any).prizePools.none : DEFAULTS.prizePools.none,
      common: Array.isArray((parsed as any)?.prizePools?.common) ? (parsed as any).prizePools.common : DEFAULTS.prizePools.common,
      rare: Array.isArray((parsed as any)?.prizePools?.rare) ? (parsed as any).prizePools.rare : DEFAULTS.prizePools.rare,
      ultra: Array.isArray((parsed as any)?.prizePools?.ultra) ? (parsed as any).prizePools.ultra : DEFAULTS.prizePools.ultra,
    },
  };

  return res.status(200).json({ ok: true, pointsConfig: merged });
}
   if (req.method === "POST") {
  const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;

  // ✅ accept BOTH shapes:
  // 1) { pointsConfig: {...} }  (admin.tsx sends this)
  // 2) { shuffleCost, dailyClaim, ... } (flat)
  const incoming = body?.patch ?? body?.pointsConfig ?? body ?? {};
  // Start from what is saved (over the defaults), so a partial save keeps every other setting.
  const rawPrev = await redis.get(KEY);
  const prev: any = rawPrev ? (typeof rawPrev === "string" ? JSON.parse(rawPrev) : rawPrev) : {};
  const nest = (k: string) => ({ ...((DEFAULTS as any)[k] || {}), ...(prev?.[k] || {}), ...(incoming?.[k] || {}) });
  const src: any = {
    ...DEFAULTS,
    ...prev,
    ...incoming,
    rewards: nest("rewards"),
    rarityWeights: nest("rarityWeights"),
    gameDailyCaps: nest("gameDailyCaps"),
    gamesOff: nest("gamesOff"),
    heckleGamesOff: nest("heckleGamesOff"),
  };

const rawRareMerch = Number(src?.rareMerchChance ?? DEFAULTS.rareMerchChance);
const rareMerchDecimal = Number.isFinite(rawRareMerch)
  ? (rawRareMerch > 1 ? rawRareMerch / 100 : rawRareMerch) // if 100 => 1.0
  : DEFAULTS.rareMerchChance;

  const next = {
  shuffleCost: Number(src?.shuffleCost ?? DEFAULTS.shuffleCost),
  shuffleSwaps: Math.max(3, Math.min(20, Number(src?.shuffleSwaps ?? DEFAULTS.shuffleSwaps))),
  shuffleTrackBonus: Math.max(0, Math.min(100, Number(src?.shuffleTrackBonus ?? DEFAULTS.shuffleTrackBonus))),
  shuffleFavorPity: Math.max(1, Math.min(50, Number(src?.shuffleFavorPity ?? DEFAULTS.shuffleFavorPity))),
  shuffleRoyalEnabled: src?.shuffleRoyalEnabled !== false,
  shuffleRoyalUltraMult: Math.max(1, Math.min(20, Number(src?.shuffleRoyalUltraMult ?? DEFAULTS.shuffleRoyalUltraMult))),
  shuffleFollowEasy: Math.max(0, Math.min(5000, Math.floor(Number(src?.shuffleFollowEasy ?? DEFAULTS.shuffleFollowEasy)) || 0)),
  shuffleFollowFast: Math.max(0, Math.min(5000, Math.floor(Number(src?.shuffleFollowFast ?? DEFAULTS.shuffleFollowFast)) || 0)),
  shuffleFollowVeryFast: Math.max(0, Math.min(5000, Math.floor(Number(src?.shuffleFollowVeryFast ?? DEFAULTS.shuffleFollowVeryFast)) || 0)),
  shuffleFollowPerDay: Math.max(0, Math.min(1000, Math.floor(Number(src?.shuffleFollowPerDay ?? DEFAULTS.shuffleFollowPerDay)) || 0)),
  dailyClaim: Number(src?.dailyClaim ?? DEFAULTS.dailyClaim),
  dailyEarnCap: Number(src?.dailyEarnCap ?? DEFAULTS.dailyEarnCap),
  currency: String(src?.currency ?? DEFAULTS.currency),

  tunnelCost: Number(src?.tunnelCost ?? DEFAULTS.tunnelCost),
  tunnelRunSeconds: Number(src?.tunnelRunSeconds ?? DEFAULTS.tunnelRunSeconds),
  tunnelCrystalCount: Number(src?.tunnelCrystalCount ?? DEFAULTS.tunnelCrystalCount),
  tunnelSugarCount: Number(src?.tunnelSugarCount ?? DEFAULTS.tunnelSugarCount),
  tunnelCrumbCount: Number(src?.tunnelCrumbCount ?? DEFAULTS.tunnelCrumbCount),
  tunnelWallBreaks: Number(src?.tunnelWallBreaks ?? DEFAULTS.tunnelWallBreaks),
  tunnelSpiderSpeedMs: Number(src?.tunnelSpiderSpeedMs ?? DEFAULTS.tunnelSpiderSpeedMs),
  tunnelLives: Math.max(0, Math.min(9, Number(src?.tunnelLives ?? DEFAULTS.tunnelLives))),
  tunnelPowerups: src?.tunnelPowerups !== false,
  tunnelFloorBonus: Number(src?.tunnelFloorBonus ?? DEFAULTS.tunnelFloorBonus),
  tunnelFloorTimeBonus: Number(src?.tunnelFloorTimeBonus ?? DEFAULTS.tunnelFloorTimeBonus),
  tunnelRocks: Math.max(0, Math.min(9, Number(src?.tunnelRocks ?? DEFAULTS.tunnelRocks))),
  tunnelLivesCap: Math.max(1, Math.min(20, Number(src?.tunnelLivesCap ?? DEFAULTS.tunnelLivesCap))),
  tunnelPowFreeze: Math.max(0, Math.min(9, Number(src?.tunnelPowFreeze ?? DEFAULTS.tunnelPowFreeze))),
  tunnelPowClaw: Math.max(0, Math.min(9, Number(src?.tunnelPowClaw ?? DEFAULTS.tunnelPowClaw))),
  tunnelPowDecoy: Math.max(0, Math.min(9, Number(src?.tunnelPowDecoy ?? DEFAULTS.tunnelPowDecoy))),
  tunnelPowRush: Math.max(0, Math.min(9, Number(src?.tunnelPowRush ?? DEFAULTS.tunnelPowRush))),
  tunnelPointsPerRebel: Math.max(1, Math.min(1000, Math.floor(Number(src?.tunnelPointsPerRebel ?? DEFAULTS.tunnelPointsPerRebel)) || DEFAULTS.tunnelPointsPerRebel)),
  tunnelTopPrize: Math.max(0, Math.min(5000, Math.floor(Number(src?.tunnelTopPrize ?? DEFAULTS.tunnelTopPrize)) || 0)),
  descentCost: Number(src?.descentCost ?? DEFAULTS.descentCost),
  bountyCost: Number(src?.bountyCost ?? DEFAULTS.bountyCost),
  gpCost: Number(src?.gpCost ?? DEFAULTS.gpCost),
  raidCost:            Number(src?.raidCost            ?? DEFAULTS.raidCost),
  raidCarrierSurvival: Number(src?.raidCarrierSurvival ?? DEFAULTS.raidCarrierSurvival),
  raidUltraCarriers:   Number(src?.raidUltraCarriers   ?? DEFAULTS.raidUltraCarriers),
  raidUltraRatio:      Number(src?.raidUltraRatio      ?? DEFAULTS.raidUltraRatio),
  raidRareCarriers:    Math.max(0, Math.floor(safeNum(src?.raidRareCarriers, DEFAULTS.raidRareCarriers))),
  raidRareRatio:       clamp(safeNum(src?.raidRareRatio, DEFAULTS.raidRareRatio), 0, 1),
  raidCommonSurvivors: Math.max(0, Math.floor(safeNum(src?.raidCommonSurvivors, DEFAULTS.raidCommonSurvivors))),
  shuffleEggCount:     clamp(Math.floor(safeNum(src?.shuffleEggCount, DEFAULTS.shuffleEggCount)), 3, 7),
  gamesOff: Object.fromEntries(
    ["shuffle", "tunnel", "gp", "descent", "bounty", "faction-wars", "raid"].filter((g) => src?.gamesOff?.[g] === true).map((g) => [g, true])
  ),

  // ── Game payouts (lib/server/gameRuns.ts): the most a run pays, the daily caps per account ──
  payoutGuard: src?.payoutGuard === "watch" ? "watch" : "enforce",
  descentMaxPayout:     Math.max(0, Math.floor(safeNum(src?.descentMaxPayout, DEFAULTS.descentMaxPayout))),
  bountyMaxPayout:      Math.max(0, Math.floor(safeNum(src?.bountyMaxPayout, DEFAULTS.bountyMaxPayout))),
  tunnelMaxPayout:      Math.max(0, Math.floor(safeNum(src?.tunnelMaxPayout, DEFAULTS.tunnelMaxPayout))),
  factionWarsMaxPayout: Math.max(0, Math.floor(safeNum(src?.factionWarsMaxPayout, DEFAULTS.factionWarsMaxPayout))),
  gameDailyCapMode: src?.gameDailyCapMode === "enforce" ? "enforce" : "watch",
  gameDailyCaps: Object.fromEntries(
    Object.keys(RUN_RULES).filter((g) => g !== "shuffle").map((g) => [g, Math.max(0, Math.floor(safeNum(src?.gameDailyCaps?.[g], 0)))])
  ),

  // ── Faction Wars (AI mode) ──────────────────────────────────────────────
  factionWarsCost:          Number(src?.factionWarsCost          ?? 150),
  factionWarsAIDifficulty:  Number(src?.factionWarsAIDifficulty  ?? 0.65),
  factionWarsHealCost:      Math.max(0, Math.floor(safeNum(src?.factionWarsHealCost, DEFAULTS.factionWarsHealCost))),
  factionWarsHealAmt:       Math.max(0, Math.floor(safeNum(src?.factionWarsHealAmt, DEFAULTS.factionWarsHealAmt))),
  factionWarsHealMax:       Math.max(0, Math.floor(safeNum(src?.factionWarsHealMax, DEFAULTS.factionWarsHealMax))),
  factionWarsPlunderBonus:  Math.max(0, Math.floor(safeNum(src?.factionWarsPlunderBonus, DEFAULTS.factionWarsPlunderBonus))),

  // ── Faction Wars PvP (Commit C + Layer 2A/2B/2C) ────────────────────────
  factionWarsPvpEnabled: src?.factionWarsPvpEnabled !== false,
  factionWarsPvpCost:    Number(src?.factionWarsPvpCost ?? 300),
  factionWarsPvpPayoutMode: "pot",
  // Variable wager tiers (Layer 2A) — accept array; sanitize to non-negative finite ints.
  factionWarsPvpWagerTiers: Array.isArray(src?.factionWarsPvpWagerTiers)
    ? src.factionWarsPvpWagerTiers
        .map((n: any) => Number(n))
        .filter((n: number) => Number.isFinite(n) && n >= 0)
        .map((n: number) => Math.floor(n))
    : [100, 300, 500, 1000, 3000, 5000, 10000],
  // Crate REBEL per Rebel Economy account per UTC day (0 = no cap)
  factionWarsPvpCrateDailyCap: Math.max(0, Math.floor(safeNum(src?.factionWarsPvpCrateDailyCap, DEFAULTS.factionWarsPvpCrateDailyCap))),
  // Spectator side bets (Layer 2B)
  factionWarsBetEnabled: src?.factionWarsBetEnabled !== false,
  factionWarsBetMin:     Math.max(0, Number(src?.factionWarsBetMin ?? 50)),
  factionWarsBetMax:     Math.max(0, Number(src?.factionWarsBetMax ?? 25000)),
  factionWarsBetPoolCap: Math.max(0, Number(src?.factionWarsBetPoolCap ?? 100000)),
  factionWarsBetLockTerritory: Math.min(5, Math.max(1, Math.floor(Number(src?.factionWarsBetLockTerritory ?? 3)))),
  // Per-match chat (Layer 2D)
  factionWarsChatEnabled: src?.factionWarsChatEnabled !== false,
  factionWarsChatPostCleanupMins: Math.max(0, Number(src?.factionWarsChatPostCleanupMins ?? 30)),
  factionWarsChatFilter: src?.factionWarsChatFilter !== false,
  heckleOn: src?.heckleOn !== false,
  heckleChance: Math.max(0, Math.min(100, Math.round(safeNum(src?.heckleChance, DEFAULTS.heckleChance)))),
  heckleCooldownSec: Math.max(0, Math.min(3600, Math.round(safeNum(src?.heckleCooldownSec, DEFAULTS.heckleCooldownSec)))),
  heckleGamesOff: Object.fromEntries(
    ["shuffle", "tunnel", "gp", "descent", "bounty", "siege", "faction-wars", "raid"].filter((g) => src?.heckleGamesOff?.[g] === true).map((g) => [g, true])
  ),
  // Death Spell (Spell A-D)
  factionWarsSpellEnabled: src?.factionWarsSpellEnabled !== false,
  factionWarsSpellCost: Math.max(0, Number(src?.factionWarsSpellCost ?? 1000)),
  factionWarsSpellDot: Math.max(1, Number(src?.factionWarsSpellDot ?? 2)),
  factionWarsSpellDuration: Math.max(1, Number(src?.factionWarsSpellDuration ?? 15)),
  // Tournaments
  factionWarsTournamentEnabled: src?.factionWarsTournamentEnabled !== false,
  factionWarsTournamentMaxSize: Math.min(32, Math.max(4, Number(src?.factionWarsTournamentMaxSize ?? 32))),
  factionWarsTournamentDefaultFee: Math.max(0, Number(src?.factionWarsTournamentDefaultFee ?? 300)),
  factionWarsTournamentDefaultPots: Array.isArray(src?.factionWarsTournamentDefaultPots)
    ? (src.factionWarsTournamentDefaultPots as any[]).map((n: any) => Math.max(0, Number(n) || 0))
    : DEFAULTS.factionWarsTournamentDefaultPots,
  // Featured match (Layer 2C cont.) — empty string = unset
  featuredMatchId: typeof src?.featuredMatchId === "string" ? src.featuredMatchId.trim().slice(0, 64) : "",

  rewards: {
    none: Number(src?.rewards?.none ?? DEFAULTS.rewards.none),
    common: Number(src?.rewards?.common ?? DEFAULTS.rewards.common),
    rare: Number(src?.rewards?.rare ?? DEFAULTS.rewards.rare),
    ultra: Number(src?.rewards?.ultra ?? DEFAULTS.rewards.ultra),
  },

  // ✅ Pro Odds (weights) — SAVE THEM
  rarityWeights: {
    none: safeNum(src?.rarityWeights?.none, DEFAULTS.rarityWeights.none),
    common: safeNum(src?.rarityWeights?.common, DEFAULTS.rarityWeights.common),
    rare: safeNum(src?.rarityWeights?.rare, DEFAULTS.rarityWeights.rare),
    ultra: safeNum(src?.rarityWeights?.ultra, DEFAULTS.rarityWeights.ultra),
  },

  // ✅ Rare merch chance — SAVE IT (clamp 0..1)
  rareMerchChance: clamp(
    safeNum(src?.rareMerchChance, DEFAULTS.rareMerchChance),
    0,
    1
  ),

  ultraMerchChance: clamp(safeNum(src?.ultraMerchChance, DEFAULTS.ultraMerchChance), 0, 1),

  // ✅ ultraMinReward (must be >= 1)
  ultraMinReward: Math.max(
    1,
    Number(src?.ultraMinReward ?? DEFAULTS.ultraMinReward ?? 50)
  ),

  prizePools: {
    none: Array.isArray(src?.prizePools?.none) ? src.prizePools.none : DEFAULTS.prizePools.none,
    common: Array.isArray(src?.prizePools?.common) ? src.prizePools.common : DEFAULTS.prizePools.common,
    rare: Array.isArray(src?.prizePools?.rare) ? src.prizePools.rare : DEFAULTS.prizePools.rare,
    ultra: Array.isArray(src?.prizePools?.ultra) ? src.prizePools.ultra : DEFAULTS.prizePools.ultra,
  },
};
  await redis.set(KEY, JSON.stringify(next));
  return res.status(200).json({ ok: true, pointsConfig: next });
}

    res.setHeader("Allow", "GET,POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (e: any) {
    console.error("admin/config error", e);
    return res.status(500).json({ ok: false, error: "Server error" });
  }
}
