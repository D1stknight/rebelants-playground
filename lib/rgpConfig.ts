// lib/rgpConfig.ts
// Rebel Grand Prix. Entry costs REBEL (admin key `gpCost`), the finishing place pays out. Layouts: components/RebelGP/tracks.ts.

export const GP_DEFAULT_COST = 100;
export const GP_LAPS = 3;
export const GP_RACERS = 8;
/** payout multipliers of the entry cost by finishing place (1st..8th) */
export const GP_PAYOUT = [3.0, 2.0, 1.4, 1.0, 0.6, 0.3, 0.15, 0];

export type ChassisId = "scout" | "soldier" | "tank" | "drone" | "royal" | "knight";
export type Chassis = { id: ChassisId; name: string; blurb: string; top: number; accel: number; handling: number; weight: number };
/** five open war cars with Formula lines, and one Knight's Car */
export const CHASSIS: Chassis[] = [
  { id: "scout",   name: "Scout",        blurb: "Quickest away and sharpest in corners. Easy to push around.", top: 0.955, accel: 1.25, handling: 1.18, weight: 0.7 },
  { id: "soldier", name: "Soldier",      blurb: "Good at everything. The easy one to start with.",             top: 1.0,   accel: 1.0,  handling: 1.0,  weight: 1.0 },
  { id: "tank",    name: "Tank",         blurb: "Slow to wake up, then very fast. Shoves everyone aside.",     top: 1.045, accel: 0.8,  handling: 0.86, weight: 1.5 },
  { id: "drone",   name: "Drone",        blurb: "Long and low. Slides best, so it earns the most turbos.",     top: 1.01,  accel: 0.95, handling: 1.1,  weight: 0.85 },
  { id: "royal",   name: "Royal",        blurb: "Fast and heavy, with gold on it. Wide in tight corners.",     top: 1.025, accel: 1.02, handling: 0.9,  weight: 1.25 },
  { id: "knight",  name: "Knight's Car", blurb: "A supercar in plate armour. Pulls hardest out of corners.",   top: 1.02,  accel: 1.15, handling: 0.95, weight: 1.1 },
];

export type CupId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type Biome = "jungle" | "sewers" | "fortress" | "throne" | "garden" | "harbor" | "snow" | "sky" | "volcano" | "city";
export type TrackMeta = { id: string; n: number; cup: CupId; name: string; biome: Biome; diff: number };
export const CUPS: { id: CupId; name: string; biome: Biome; accent: string; where: string }[] = [
  { id: 1, name: "Jungle Cup", biome: "jungle", accent: "#7ad27a", where: "Rivers and giant trees" },
  { id: 2, name: "Sewer Cup", biome: "sewers", accent: "#5ff0b4", where: "Pipes and green acid" },
  { id: 3, name: "Fortress Cup", biome: "fortress", accent: "#ffa03c", where: "Castle walls at sunset" },
  { id: 4, name: "Throne Cup", biome: "throne", accent: "#ff50c8", where: "The Queen's hive" },
  { id: 5, name: "Garden Cup", biome: "garden", accent: "#ffe066", where: "Ant size, giant flowers" },
  { id: 6, name: "Harbor Cup", biome: "harbor", accent: "#4fd0e8", where: "Ships, piers and open sea" },
  { id: 7, name: "Snow Cup", biome: "snow", accent: "#bfe4ff", where: "Ice peaks in a snowstorm" },
  { id: 8, name: "Sky Cup", biome: "sky", accent: "#ffd6a0", where: "Temples above the clouds" },
  { id: 9, name: "Volcano Cup", biome: "volcano", accent: "#ff5a2a", where: "Lava, ash and fire" },
  { id: 10, name: "Midnight Cup", biome: "city", accent: "#a98bff", where: "Lantern city in the rain" },
];
const T = (cup: CupId, biome: Biome, k: string, names: string[]): TrackMeta[] => names.map((name, i) => ({ id: k + (i + 1), n: (cup - 1) * 3 + i + 1, cup, name, biome, diff: (cup - 1) * 1.5 + i * 0.5 + 1 }));
/** the first fifteen are the ones the badges of the Rebel Economy know */
export const TRACKS: TrackMeta[] = [
  ...T(1, "jungle", "j", ["Canopy Loop", "River Bend", "Grub Hollow GP"]), ...T(2, "sewers", "s", ["Drain Circuit", "Acid Run", "The Sump 500"]),
  ...T(3, "fortress", "f", ["Outer Wall Sprint", "Cannon Gallery", "Warden's Keep"]), ...T(4, "throne", "t", ["Brood Chambers", "Royal Gauntlet", "Corrupted Throne"]),
  ...T(5, "garden", "g", ["Picnic Table", "Lawnmower Alley", "Rebel Grand Prix"]), ...T(6, "harbor", "h", ["Smuggler's Pier", "Tidebreaker", "Ghost Ship Leap"]),
  ...T(7, "snow", "w", ["Frozen Pass", "Avalanche Run", "White Dragon"]), ...T(8, "sky", "k", ["Cloud Gate", "Thousand Steps", "Heaven's Drop"]),
  ...T(9, "volcano", "v", ["Ash Road", "Magma Leap", "Mouth of Fire"]), ...T(10, "city", "c", ["Lantern Street", "Rooftop Run", "Midnight Rebellion"]),
];

/** the power each faction races with: which of its four mythic powers (SiegeWar/mythic.ts), and its name */
export const GP_POWER: Record<string, { n: number; name: string }> = {
  ronin: { n: 1, name: "Storm Dragon" }, samurai: { n: 3, name: "Phoenix" }, kenshi: { n: 3, name: "Black Moon" }, shogun: { n: 3, name: "Wrath of the Sun" }, ashigaru: { n: 1, name: "Thorn Wall" },
  sohei: { n: 3, name: "Palm of Heaven" }, wokou: { n: 2, name: "Kraken" }, buke: { n: 1, name: "Great Wind" }, bushi: { n: 0, name: "Frost Ring" }, warrior: { n: 3, name: "Titan's Fist" }, yamabushi: { n: 1, name: "Falling Mountain" },
};
/** Ronin: the fastest on the grid, but shields do nothing for him and a hit costs him longer */
export const RONIN = { top: 1.06, accel: 1.08, spin: 1.7 };

export type ItemId = "slick" | "shell" | "wasp" | "spore" | "nectar" | "shield" | "wrath";
export const ITEMS: Record<ItemId, { name: string; blurb: string; icon: number }> = {
  slick:  { name: "Honey Slick",   blurb: "Drop it behind you. Whoever drives through it spins out.", icon: 0 },
  shell:  { name: "Acid Shell",    blurb: "Fires straight ahead, bounces off walls. Spins out what it hits.", icon: 1 },
  wasp:   { name: "Homing Wasp",   blurb: "Hunts the next racer ahead of you.", icon: 2 },
  spore:  { name: "Spore Cloud",   blurb: "Blinds every racer near you for a few seconds.", icon: 3 },
  nectar: { name: "Nectar Boost",  blurb: "A big burst of speed.", icon: 4 },
  shield: { name: "Shell Shield",  blurb: "Blocks the next hit.", icon: 5 },
  wrath:  { name: "Queen's Wrath", blurb: "Finds whoever is in first place. Nobody is safe.", icon: 6 },
};
/** item odds by rank (1st … 8th) — leaders get defensive junk, trailers get the good stuff */
export const ITEM_TABLE: Record<number, Partial<Record<ItemId, number>>> = {
  1: { slick: 45, shield: 30, shell: 20, spore: 5 },
  2: { slick: 35, shell: 30, shield: 20, spore: 10, nectar: 5 },
  3: { shell: 35, slick: 20, wasp: 20, nectar: 15, spore: 10 },
  4: { shell: 25, wasp: 30, nectar: 25, spore: 15, shield: 5 },
  5: { wasp: 35, nectar: 30, shell: 15, spore: 15, wrath: 5 },
  6: { wasp: 30, nectar: 35, spore: 15, wrath: 15, shell: 5 },
  7: { nectar: 40, wasp: 25, wrath: 25, spore: 10 },
  8: { nectar: 40, wrath: 40, wasp: 20 },
};

/** paint and accent of each faction */
export const FACTION_PAINT: Record<string, { paint: string; accent: string }> = {
  ashigaru: { paint: "#2e7d32", accent: "#ffd166" }, ronin: { paint: "#37474f", accent: "#ff5252" }, samurai: { paint: "#c0392b", accent: "#ffd166" },
  bushi: { paint: "#1565c0", accent: "#ffffff" }, warrior: { paint: "#6d1b1b", accent: "#ffb300" }, shogun: { paint: "#6a1b9a", accent: "#ffd700" },
  buke: { paint: "#00897b", accent: "#b2ff59" }, kenshi: { paint: "#e65100", accent: "#fff176" }, wokou: { paint: "#004d40", accent: "#80cbc4" },
  sohei: { paint: "#f9a825", accent: "#ffffff" }, yamabushi: { paint: "#4e342e", accent: "#a5d6a7" },
};
export const FACTION_IDS = Object.keys(FACTION_PAINT);
