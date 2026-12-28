// components/Raid3D/signs.ts — the sign of each kind: on the flags over the battle and on the cards under it.
export const KINDS = ["scout", "soldier", "archer", "guard", "carrier", "bomber"];
/** how many ants there are in a platoon of each kind */
export const MEN: Record<string, number> = { soldier: 24, guard: 20, archer: 18, scout: 14, carrier: 12, bomber: 8 };
/** a sign for each kind, drawn in a 100 × 100 box (also used for the cards under the battle) */
export const SIGN: Record<string, string> = {
  scout: "M8 50Q50 8 92 50Q50 92 8 50ZM50 34A16 16 0 1 0 50 66A16 16 0 1 0 50 34Z",
  soldier: "M80 8L90 18L46 66L34 54ZM30 52L48 70L42 76L36 70L18 90L10 82L30 64L24 58Z",
  archer: "M26 8Q92 24 92 50Q92 76 26 92L22 84Q74 68 74 50Q74 32 22 16ZM6 46H60V38L78 50L60 62V54H6Z",
  guard: "M50 6L88 20V48Q88 78 50 94Q12 78 12 48V20ZM50 18L24 28V48Q24 70 50 81Z",
  carrier: "M38 8H62L56 26Q90 46 86 74Q84 92 50 92Q16 92 14 74Q10 46 44 26ZM46 46V54H38V62H46V70H54V62H62V54H54V46Z",
  bomber: "M44 34A29 29 0 1 0 44 92A29 29 0 1 0 44 34ZM58 34L66 24Q74 14 84 22L92 14L96 20L86 32Q76 24 72 30L66 40Z",
};
