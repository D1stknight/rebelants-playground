// lib/shuffleRules.ts — Queen's Egg Shuffle: how fast the beetles run, what following the right egg pays, and the Ronin's bargain. Used by the
// server (shuffle/start, prizes/roll) and the page.
export type ShuffleSpeed = "easy" | "fast" | "veryfast";
/** swaps: how often two beetles trade places; from/to: how long one trade takes at first and at the end, in ms; pair: two trades at once; gap: the breath between trades, in ms.
 *  Dec 28: Miguel won most rounds on every speed, so Easy is what Very fast used to be, and the others go up from there */
export const SPEEDS: Record<ShuffleSpeed, { name: string; say: string; swaps: number; from: number; to: number; pair: boolean; gap: number }> = {
  easy: { name: "Easy", say: "Two pairs at once", swaps: 18, from: 520, to: 330, pair: true, gap: 40 }, fast: { name: "Fast", say: "Quicker and longer", swaps: 26, from: 420, to: 250, pair: true, gap: 20 }, veryfast: { name: "Very fast", say: "Hardly a pause", swaps: 36, from: 350, to: 190, pair: true, gap: 0 },
};
export const isSpeed = (v: unknown): v is ShuffleSpeed => v === "easy" || v === "fast" || v === "veryfast";
/** what following the right egg pays on top of the egg (config shuffleFollowEasy, …Fast, …VeryFast); a Ronin gets RONIN_FOLLOW times as much */
export const RONIN_FOLLOW = 1.3;
export function followPay(cfg: any, speed: ShuffleSpeed, ronin: boolean) { const n = Number(speed === "easy" ? cfg?.shuffleFollowEasy ?? 100 : speed === "fast" ? cfg?.shuffleFollowFast ?? 200 : cfg?.shuffleFollowVeryFast ?? 300); return Math.max(0, Math.round((Number.isFinite(n) ? n : 0) * (ronin ? RONIN_FOLLOW : 1))); }
/** when trade k starts and how long it takes; the page and the server count alike */
export function timetable(speed: ShuffleSpeed, n: number) { const S = SPEEDS[speed], out: { at: number; ms: number }[] = []; let t = 0; for (let k = 0; k < n; k++) { const ms = Math.round(S.from + (S.to - S.from) * (k / Math.max(1, n - 1))); out.push({ at: t, ms }); if (!S.pair || k % 2) t += ms + S.gap; } return { list: out, ms: t }; }
