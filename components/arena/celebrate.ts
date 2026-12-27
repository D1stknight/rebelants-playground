// components/arena/celebrate.ts
// What a fighter does when he has won, and for a card without a blow: recorded moves, one after the other.
// [clip, from, to (seconds in the clip), speed, sword still in the hand]. After SHEATHE it hangs on the back.
export type Move = [string, number, number, number, boolean];
export const SHEATHE: Move = ["sword_sheathe", 0.1, 0.92, 1.35, true];
/** the other way round: the hand goes to the hilt over the shoulder and brings the sword back to the guard */
export const DRAW: Move = ["sword_sheathe", 0.9, 0.12, -1.5, true];
export const WINS: Move[][] = [
  [SHEATHE, ["do_bow", 0.15, 1.9, 1.05, false]],
  [["rallying", 1.8, 4.6, 1.15, true]],
  [SHEATHE, ["nod_yes", 0, 2, 1.1, false]],
  [["backflip", 0.1, 1.95, 1.25, true], SHEATHE, ["nod_yes", 0.1, 1.4, 1.2, false]],
  [SHEATHE, ["clapping", 0, 1.17, 1, false], ["clapping", 0.35, 1.17, 1, false]],
  [SHEATHE, ["game_cheer", 0.1, 2.5, 1.1, false]],
];
/** the longer version, for the screen after a run: bow, nod, clap, cheer, over and over */
export const GLORY: Move[] = [SHEATHE, ["do_bow", 0.15, 2.4, 0.95, false], ["clapping", 0, 1.17, 1, false], ["clapping", 0.35, 1.17, 1, false], ["nod_yes", 0, 2.4, 1, false], ["game_cheer", 0.1, 2.8, 1, false]];
export const SORROW: Move[] = [SHEATHE, ["shake_no", 0, 1.75, 0.8, false], ["look_around", 3.4, 5.6, 0.7, false], ["do_bow", 0.15, 2.4, 0.8, false]];
