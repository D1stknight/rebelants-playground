// lib/pointsConfig.ts
export type PointsCurrency = "REBEL" | "RANT";

export type PrizeType = "points" | "nft" | "ape" | "merch" | "none";

export type Prize = {
  id: string;            // unique id for this prize option
  type: PrizeType;       // points | nft | ape | merch | none
  label: string;         // what players see (ex: "50 REBEL", "Rebel Ants Tee", "NFT: Ronin #42")
  weight: number;        // higher = more likely
  amount?: number;       // for points/ape (ex: 50)
  meta?: Record<string, any>; // optional extra data (contract, size, sku, shipping notes, etc.)
};

export type PrizePools = {
  none: Prize[];
  common: Prize[];
  rare: Prize[];
  ultra: Prize[];
};

export type PointsConfig = {
  currency: PointsCurrency;
  shuffleCost: number;
  shuffleSwaps: number;          // visible egg swaps per round
  shuffleTrackBonus: number;     // % chance a tracked pick upgrades none→common (common→rare at a third)
  shuffleFavorPity: number;      // empty eggs in a row that guarantee a common
  shuffleRoyalEnabled: boolean;  // daily Royal Egg round
  shuffleRoyalUltraMult: number; // ultra weight multiplier on the Royal Egg round
  shuffleFollowEasy: number;     // REBEL on top for picking the marked egg, by speed (lib/shuffleRules.ts)
  shuffleFollowFast: number;
  shuffleFollowVeryFast: number;
  shuffleFollowPerDay: number;   // rounds a day that can pay it

  rewards: {
    none: number;
    common: number;
    rare: number;
    ultra: number;
  };

  // ✅ PRO: rarity weights (percent-style numbers; treated as weights)
  // Higher = more likely. Does NOT need to add to 100.
  rarityWeights?: {
    none: number;
    common: number;
    rare: number;
    ultra: number;
  };

  // ✅ PRO: Rare → Merch chance as a percent (ex: 10 = 10%)
  rareMerchChancePercent?: number;

  // ✅ Legacy (keep for backward compat)
  // example: 0.01 = 1%
  rareMerchChance: number;

  // ✅ Ultra must always award at least this many points (Model C fallback safety)
  ultraMinReward: number;

  prizePools: PrizePools;

    dailyClaim: number;
  dailyEarnCap: number;

  tunnelCost: number;
  tunnelRunSeconds: number;
  tunnelCrystalCount: number;
  tunnelSugarCount: number;
  tunnelCrumbCount: number;
  tunnelWallBreaks: number;
  tunnelSpiderSpeedMs: number;
  tunnelLives: number;          // hearts per run (0 = time penalty instead)
  tunnelPowerups: boolean;      // floor power-ups on/off
  tunnelFloorBonus: number;     // points banked per floor cleared (× floor)
  tunnelFloorTimeBonus: number; // seconds added back per floor cleared
  tunnelRocks: number;          // rocks per run (usable with 3+ spiders)
  tunnelLivesCap: number;       // hearts cap (max grows +1 per floor)
  tunnelPowFreeze: number;      // Web Freeze pickups per floor
  tunnelPowClaw: number;        // Dig Claw per floor
  tunnelPowDecoy: number;       // Pheromone Decoy per floor
  tunnelPowRush: number;        // Sugar Rush per floor
  tunnelPointsPerRebel: number; // points (leaderboards) that pay 1 REBEL
  tunnelTopPrize: number;       // the most REBEL one run pays
  descentCost: number;          // Hive Descent entry
  bountyCost: number;           // Bounty Hunters entry
  gpCost: number;               // Rebel Grand Prix entry
};

export const pointsConfig: PointsConfig = {
  currency: "REBEL",

  // COST to play 1 shuffle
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

  // ✅ Model C default points (you can override in Admin anytime)
  rewards: {
    none: 0,
    common: 50,
    rare: 100,
    ultra: 300,
  },

  // ✅ PRO: rarity weights (percent-style numbers; treated as weights)
  // Higher = more likely. Does NOT need to add to 100.
  rarityWeights: {
    none: 45,
    common: 37,
    rare: 15,
    ultra: 3,
  },

  // ✅ PRO: Rare → Merch chance percent (ex: 10 = 10%)
  rareMerchChancePercent: 1,

  // ✅ Legacy (keep for backward compat)
  // ✅ 1% rare merch attempt
  rareMerchChance: 0.01,

  // ✅ Ultra fallback floor (should be >= rare)
  ultraMinReward: 300,

  // ✅ Prize pools are Admin-editable.
  // We keep them aligned with Model C to avoid confusion:
  // - common: points only
  // - rare: points + merch
  // - ultra: NFTs only (points fallback handled by code)
  prizePools: {
    none: [{ id: "none-1", type: "none", label: "Nothing", weight: 1 }],

    common: [
      { id: "c-pts-50", type: "points", label: "50 REBEL", amount: 50, weight: 100 },
    ],

    rare: [
      { id: "r-pts-100", type: "points", label: "100 REBEL", amount: 100, weight: 100 },
      {
        id: "r-merch-tee",
        type: "merch",
        label: "Rebel Ants Tee",
        weight: 5,
        meta: { sizes: ["S", "M", "L", "XL", "2XL"] },
      },
    ],

    ultra: [
      {
        id: "u-nft-1",
        type: "nft",
        label: "NFT Prize (manual delivery)",
        weight: 3,
        meta: { note: "Deliver manually for now" },
      },
    ],
  },

   dailyClaim: 200,
  dailyEarnCap: 500,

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
};
