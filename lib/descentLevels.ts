// lib/descentLevels.ts — the four levels of Hive Descent, named as in Faction Wars. All numbers were set with a simulator that plays
// the real engine (claude/hive-descent-v4.md). Harder first of all means that the enemies think: see planIntent in descentEngine.ts.
export type DescentLevelId = "recruit" | "veteran" | "warlord" | "legend";
export interface DescentLevel {
  id: DescentLevelId; name: string; tag: string; color: string; text: string;
  /** enemy health and damage, against the numbers in descentEngine.ts */ hp: number; dmg: number;
  /** the last floor: the Queen's health, her damage and her two guards' health */ queen: number; queenDmg: number; guards: number;
  /** how often an enemy answers what you did instead of rolling its next move */ mind: number;
  /** what the REBEL of floors 1 to 9 and the smuggler's prices are multiplied by, and what the Queen's floor pays */ prize: number; crown: number;
}
export const DESCENT_LEVELS: DescentLevel[] = [
  { id: "recruit", name: "Recruit", tag: "Easy", color: "#7df0b0", text: "Weaker enemies. A good place to learn the cards.", hp: 0.76, dmg: 0.66, queen: 0.68, queenDmg: 0.66, guards: 0.66, mind: 0, prize: 0.12, crown: 250 },
  { id: "veteran", name: "Veteran", tag: "Normal", color: "#8fd0ff", text: "The hive as it is.", hp: 0.84, dmg: 0.76, queen: 0.75, queenDmg: 0.76, guards: 0.74, mind: 0, prize: 0.15, crown: 500 },
  { id: "warlord", name: "Warlord", tag: "Hard", color: "#fbbf24", text: "Enemies think. They break through your Block and cover each other.", hp: 0.9, dmg: 0.87, queen: 0.85, queenDmg: 0.86, guards: 0.78, mind: 0.6, prize: 0.2, crown: 850 },
  { id: "legend", name: "Legend", tag: "Very hard", color: "#ff6b5e", text: "Every enemy answers what you do, every turn.", hp: 0.99, dmg: 0.96, queen: 0.95, queenDmg: 0.95, guards: 0.88, mind: 1, prize: 0.25, crown: 1600 },
];
export const descentLevel = (id?: string | null): DescentLevel => DESCENT_LEVELS.find((l) => l.id === id) || DESCENT_LEVELS[1];
/** REBEL waiting on a floor */
export const floorPrize = (l: DescentLevel, floor: number, base: number) => (floor >= 10 ? l.crown : Math.max(5, Math.round((base * l.prize) / 5) * 5));
export const isDescentLevel = (id: unknown): id is DescentLevelId => DESCENT_LEVELS.some((l) => l.id === id);
