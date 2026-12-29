// lib/descentCards.ts
// Hive Descent v3 — the card pool. Pure data; the engine interprets `effect`.

export type CardType = "attack" | "skill" | "power";
export type CardTarget = "enemy" | "all" | "self";
export type CardRarity = "starter" | "common" | "rare" | "legendary" | "faction";

export type CardEffect = {
  dmg?: number;            // damage per hit (attack cards)
  hits?: number;           // number of hits (default 1)
  ignoreBlock?: boolean;
  block?: number;
  heal?: number;
  draw?: number;
  energy?: number;         // gain energy now
  strength?: number;       // permanent +damage per hit for the run (this combat only)
  tempStrength?: number;   // +damage per hit this turn
  poison?: number;         // apply poison (dmg per turn, decays by 1)
  burn?: number;           // apply burn turns (fixed dmg per turn)
  stun?: number;           // enemy skips N turns
  vulnerable?: number;     // enemy takes +50% for N turns
  weak?: number;           // enemy deals -25% for N turns
  selfDamage?: number;
  rebel?: number;          // loot REBEL on play
  exhaust?: boolean;       // removed for the rest of the combat
  power?: string;          // persistent effect id (see POWERS)
  xCost?: boolean;         // spend all energy; effect scales per energy
  lifesteal?: number;      // fraction of damage dealt healed (0..1)
};

export type Card = {
  id: string;
  name: string;
  type: CardType;
  cost: number;
  target: CardTarget;
  rarity: CardRarity;
  text: string;
  effect: CardEffect;
  factionId?: string;
  up?: boolean;            // upgraded in a camp, a shrine or by the smuggler
};

export const POWERS: Record<string, { name: string; text: string }> = {
  iron_skin: { name: "Iron Skin", text: "Gain 3 Block at the start of every turn" },
  regen: { name: "Regeneration", text: "Heal 3 at the start of every turn" },
  momentum: { name: "Momentum", text: "+1 Energy every turn" },
  thorns: { name: "Thorned Husk", text: "Enemies that hit you take 4 damage" },
  bloodlust: { name: "Bloodlust", text: "Killing an enemy grants +2 Strength" },
  ember_heart: { name: "Ember Heart", text: "Attacks also apply 2 Burn" },
  mandible: { name: "Mandible", text: "Draw 1 extra card every turn" },
};

const C = (c: Card) => c;

// ── starter cards ─────────────────────────────────────────────────────────────
export const STRIKE = C({ id: "strike", name: "Strike", type: "attack", cost: 1, target: "enemy", rarity: "starter", text: "Deal 6 damage.", effect: { dmg: 6 } });
export const GUARD = C({ id: "guard", name: "Power Up", type: "skill", cost: 1, target: "self", rarity: "starter", text: "Gain 5 Block.", effect: { block: 5 } });
export const FOCUS = C({ id: "focus", name: "Focus", type: "skill", cost: 0, target: "self", rarity: "starter", text: "Draw 2 cards. Once per fight.", effect: { draw: 2, exhaust: true } });

// ── faction specials (one per faction, in the starter deck) ───────────────────
export const FACTION_CARDS: Record<string, Card> = {
  ashigaru:  C({ id: "spear_wall", name: "Spear Wall", type: "attack", cost: 2, target: "enemy", rarity: "faction", factionId: "ashigaru", text: "Deal 10 damage. Gain 8 Block.", effect: { dmg: 10, block: 8 } }),
  ronin:     C({ id: "iaido", name: "Iaido", type: "attack", cost: 2, target: "enemy", rarity: "faction", factionId: "ronin", text: "Deal 20 damage. Gain 6 Block. Draw 1.", effect: { dmg: 20, block: 6, draw: 1 } }),
  samurai:   C({ id: "bushido_cut", name: "Bushido Cut", type: "attack", cost: 2, target: "enemy", rarity: "faction", factionId: "samurai", text: "Deal 15 damage. Apply 2 Vulnerable.", effect: { dmg: 15, vulnerable: 2 } }),
  bushi:     C({ id: "fortify", name: "Fortify", type: "skill", cost: 2, target: "self", rarity: "faction", factionId: "bushi", text: "Gain 13 Block. Heal 2.", effect: { block: 13, heal: 2 } }),
  warrior:   C({ id: "berserk", name: "Berserk", type: "attack", cost: 2, target: "enemy", rarity: "faction", factionId: "warrior", text: "Deal 24 damage. Gain 1 Strength. Lose 2 health.", effect: { dmg: 24, strength: 1, selfDamage: 2 } }),
  shogun:    C({ id: "command", name: "Command", type: "skill", cost: 1, target: "self", rarity: "faction", factionId: "shogun", text: "Gain 2 Strength and 3 Block. Draw 1.", effect: { strength: 2, block: 3, draw: 1 } }),
  buke:      C({ id: "poison_blade", name: "Poison Blade", type: "attack", cost: 1, target: "enemy", rarity: "faction", factionId: "buke", text: "Deal 5 damage. Apply 6 Poison.", effect: { dmg: 5, poison: 6 } }),
  kenshi:    C({ id: "twin_strike", name: "Twin Strike", type: "attack", cost: 1, target: "enemy", rarity: "faction", factionId: "kenshi", text: "Deal 5 damage twice.", effect: { dmg: 5, hits: 2 } }),
  wokou:     C({ id: "plunder", name: "Plunder", type: "attack", cost: 1, target: "enemy", rarity: "faction", factionId: "wokou", text: "Deal 10 damage. Loot 2 REBEL.", effect: { dmg: 10, rebel: 2 } }),
  sohei:     C({ id: "prayer", name: "Prayer", type: "skill", cost: 1, target: "self", rarity: "faction", factionId: "sohei", text: "Heal 12. Once per fight.", effect: { heal: 12, exhaust: true } }),
  yamabushi: C({ id: "mountain_wind", name: "Mountain Wind", type: "attack", cost: 2, target: "enemy", rarity: "faction", factionId: "yamabushi", text: "Deal 9 damage. Stun 1 turn.", effect: { dmg: 9, stun: 1 } }),
};

// ── the pool offered between floors ───────────────────────────────────────────
export const CARD_POOL: Card[] = [
  // common attacks
  C({ id: "heavy_strike", name: "Heavy Strike", type: "attack", cost: 2, target: "enemy", rarity: "common", text: "Deal 13 damage.", effect: { dmg: 13 } }),
  C({ id: "cleave", name: "Cleave", type: "attack", cost: 1, target: "all", rarity: "common", text: "Deal 5 damage to ALL enemies.", effect: { dmg: 5 } }),
  C({ id: "pierce", name: "Pierce", type: "attack", cost: 1, target: "enemy", rarity: "common", text: "Deal 7 damage. Ignores Block.", effect: { dmg: 7, ignoreBlock: true } }),
  C({ id: "flurry", name: "Flurry", type: "attack", cost: 1, target: "enemy", rarity: "common", text: "Deal 3 damage three times.", effect: { dmg: 3, hits: 3 } }),
  C({ id: "venom_dart", name: "Venom Dart", type: "attack", cost: 0, target: "enemy", rarity: "common", text: "Deal 2 damage. Apply 3 Poison.", effect: { dmg: 2, poison: 3 } }),
  C({ id: "crippling_blow", name: "Crippling Blow", type: "attack", cost: 1, target: "enemy", rarity: "common", text: "Deal 6 damage. Apply 2 Weak.", effect: { dmg: 6, weak: 2 } }),
  // common skills
  C({ id: "brace", name: "Brace", type: "skill", cost: 1, target: "self", rarity: "common", text: "Gain 9 Block.", effect: { block: 9 } }),
  C({ id: "battle_cry", name: "Battle Cry", type: "skill", cost: 0, target: "self", rarity: "common", text: "+3 damage on every hit this turn.", effect: { tempStrength: 3 } }),
  C({ id: "second_wind", name: "Second Wind", type: "skill", cost: 1, target: "self", rarity: "common", text: "Heal 8. Once per fight.", effect: { heal: 8, exhaust: true } }),
  C({ id: "quick_draw", name: "Quick Draw", type: "skill", cost: 1, target: "self", rarity: "common", text: "Draw 3 cards.", effect: { draw: 3 } }),
  C({ id: "adrenaline", name: "Adrenaline", type: "skill", cost: 0, target: "self", rarity: "common", text: "Gain 2 Energy. Once per fight.", effect: { energy: 2, exhaust: true } }),
  C({ id: "sacrifice", name: "Blood Price", type: "skill", cost: 0, target: "self", rarity: "common", text: "Lose 6 health. Gain 2 Strength.", effect: { selfDamage: 6, strength: 2 } }),
  // rare
  C({ id: "whirlwind", name: "Whirlwind", type: "attack", cost: 0, target: "all", rarity: "rare", text: "Spend all Energy: deal 5 damage to ALL enemies per Energy spent.", effect: { dmg: 5, xCost: true } }),
  C({ id: "execute", name: "Execute", type: "attack", cost: 2, target: "enemy", rarity: "rare", text: "Deal 22 damage. Once per fight.", effect: { dmg: 22, exhaust: true } }),
  C({ id: "venom_cloud", name: "Venom Cloud", type: "skill", cost: 1, target: "all", rarity: "rare", text: "Apply 5 Poison to ALL enemies.", effect: { poison: 5 } }),
  C({ id: "leech", name: "Leech", type: "attack", cost: 1, target: "enemy", rarity: "rare", text: "Deal 8 damage. Heal for half.", effect: { dmg: 8, lifesteal: 0.5 } }),
  C({ id: "shatter", name: "Shatter", type: "attack", cost: 1, target: "enemy", rarity: "rare", text: "Deal 8 damage. Apply 2 Vulnerable.", effect: { dmg: 8, vulnerable: 2 } }),
  C({ id: "bulwark", name: "Bulwark", type: "skill", cost: 2, target: "self", rarity: "rare", text: "Gain 20 Block.", effect: { block: 20 } }),
  C({ id: "iron_skin", name: "Iron Skin", type: "power", cost: 1, target: "self", rarity: "rare", text: "Gain 3 Block at the start of every turn.", effect: { power: "iron_skin" } }),
  C({ id: "regen", name: "Regeneration", type: "power", cost: 1, target: "self", rarity: "rare", text: "Heal 3 at the start of every turn.", effect: { power: "regen" } }),
  C({ id: "thorns", name: "Thorned Husk", type: "power", cost: 1, target: "self", rarity: "rare", text: "Enemies that hit you take 4 damage.", effect: { power: "thorns" } }),
  C({ id: "war_drums", name: "War Drums", type: "skill", cost: 1, target: "self", rarity: "rare", text: "Gain 3 Strength. Once per fight.", effect: { strength: 3, exhaust: true } }),
  // legendary
  C({ id: "queens_wrath", name: "Queen's Wrath", type: "attack", cost: 3, target: "all", rarity: "legendary", text: "Deal 18 damage to ALL enemies.", effect: { dmg: 18 } }),
  C({ id: "momentum", name: "Momentum", type: "power", cost: 2, target: "self", rarity: "legendary", text: "+1 Energy every turn.", effect: { power: "momentum" } }),
  C({ id: "bloodlust", name: "Bloodlust", type: "power", cost: 1, target: "self", rarity: "legendary", text: "Every kill grants +2 Strength.", effect: { power: "bloodlust" } }),
  C({ id: "ember_heart", name: "Ember Heart", type: "power", cost: 1, target: "self", rarity: "legendary", text: "Your attacks also apply 2 Burn.", effect: { power: "ember_heart" } }),
  C({ id: "mandible", name: "Mandible", type: "power", cost: 1, target: "self", rarity: "legendary", text: "Draw 1 extra card every turn.", effect: { power: "mandible" } }),
  C({ id: "thunderclap", name: "Thunderclap", type: "attack", cost: 2, target: "all", rarity: "legendary", text: "Deal 9 damage to ALL enemies. Stun them for 1 turn.", effect: { dmg: 9, stun: 1 } }),
];


// ── two more cards that only your own faction is offered between floors ───────
const F = (factionId: string, id: string, name: string, type: CardType, cost: number, target: CardTarget, text: string, effect: CardEffect): Card => ({ id, name, type, cost, target, rarity: "faction", factionId, text, effect });
export const FACTION_POOL: Record<string, Card[]> = {
  ronin: [F("ronin", "wandering_edge", "Wandering Edge", "attack", 1, "enemy", "Deal 10 damage. Draw 1.", { dmg: 10, draw: 1 }), F("ronin", "last_stand", "Last Stand", "attack", 2, "enemy", "Deal 13 damage twice. Once per fight.", { dmg: 13, hits: 2, exhaust: true })],
  samurai: [F("samurai", "twin_fang", "Twin Fang", "attack", 1, "enemy", "Deal 6 damage twice.", { dmg: 6, hits: 2 }), F("samurai", "honor_guard", "Honor Guard", "skill", 1, "self", "Gain 7 Block. Gain 1 Strength.", { block: 7, strength: 1 })],
  kenshi: [F("kenshi", "shadow_star", "Shadow Star Storm", "attack", 2, "enemy", "Deal 4 damage four times.", { dmg: 4, hits: 4 }), F("kenshi", "vanish", "Vanish", "skill", 0, "self", "Gain 6 Block. Draw 1. Once per fight.", { block: 6, draw: 1, exhaust: true })],
  shogun: [F("shogun", "imperial_decree", "Imperial Decree", "skill", 1, "all", "Apply 2 Weak and 1 Vulnerable to ALL enemies.", { weak: 2, vulnerable: 1 }), F("shogun", "dragon_fan", "Dragon Fan", "attack", 2, "all", "Deal 9 damage to ALL enemies. Apply 2 Burn.", { dmg: 9, burn: 2 })],
  ashigaru: [F("ashigaru", "spear_volley", "Spear Volley", "attack", 1, "all", "Deal 3 damage to ALL enemies twice.", { dmg: 3, hits: 2 }), F("ashigaru", "shield_line", "Shield Line", "skill", 1, "all", "Gain 8 Block. Apply 1 Weak to ALL enemies.", { block: 8, weak: 1 })],
  sohei: [F("sohei", "temple_bell", "Temple Bell", "attack", 2, "all", "Deal 8 damage to ALL enemies. Apply 2 Weak.", { dmg: 8, weak: 2 }), F("sohei", "thousand_strikes", "Thousand Strikes", "attack", 2, "enemy", "Deal 3 damage six times.", { dmg: 3, hits: 6 })],
  wokou: [F("wokou", "powder_keg", "Powder Keg", "attack", 2, "all", "Deal 11 damage to ALL enemies. Apply 3 Burn. Once per fight.", { dmg: 11, burn: 3, exhaust: true }), F("wokou", "krakens_grip", "Kraken's Grip", "attack", 1, "enemy", "Deal 7 damage. Stun 1 turn. Once per fight.", { dmg: 7, stun: 1, exhaust: true })],
  buke: [F("buke", "piercing_arrow", "Piercing Arrow", "attack", 1, "enemy", "Deal 9 damage. Ignores Block.", { dmg: 9, ignoreBlock: true }), F("buke", "rain_of_a_hundred", "Rain of a Hundred", "attack", 2, "all", "Deal 3 damage to ALL enemies three times.", { dmg: 3, hits: 3 })],
  bushi: [F("bushi", "crescent_moon", "Crescent Moon", "attack", 2, "enemy", "Deal 13 damage. Gain 8 Block.", { dmg: 13, block: 8 }), F("bushi", "code_of_honor", "Code of Honor", "skill", 1, "self", "Gain 8 Block. Draw 1.", { block: 8, draw: 1 })],
  warrior: [F("warrior", "earthbreaker", "Earthbreaker", "attack", 2, "all", "Deal 12 damage to ALL enemies.", { dmg: 12 }), F("warrior", "battle_rage", "Battle Rage", "skill", 0, "self", "Lose 3 health. +5 damage on every hit this turn.", { selfDamage: 3, tempStrength: 5 })],
  yamabushi: [F("yamabushi", "tengu_gale", "Tengu Gale", "attack", 1, "all", "Deal 6 damage to ALL enemies.", { dmg: 6 }), F("yamabushi", "mountain_seal", "Mountain Seal", "skill", 1, "self", "Gain 14 Block. Once per fight.", { block: 14, exhaust: true })],
};

/** The same card, sharper: bigger numbers (in the text too), or one Energy cheaper for powers. */
export function upgradeCard(c: Card): Card {
  if (c.up) return c;
  const e: CardEffect = { ...c.effect }; let text = c.text, cost = c.cost;
  const num = (re: RegExp, to: number) => { text = text.replace(re, (m, n) => m.replace(String(n), String(to))); };
  if (e.power) { if (cost > 0) cost -= 1; }
  else if (e.dmg || e.block || (e.heal && !e.dmg)) {
    if (e.dmg) { const v = e.dmg + ((e.hits || 1) > 1 || e.xCost ? Math.max(1, Math.round(e.dmg * 0.35)) : Math.max(3, Math.round(e.dmg * 0.35))); num(/[Dd]eal (\d+)/, v); e.dmg = v; }
    if (e.block) { const v = e.block + Math.max(3, Math.round(e.block * 0.35)); num(/(\d+) Block/, v); e.block = v; }
    if (e.heal) { const v = e.heal + 4; num(/Heal (\d+)/, v); e.heal = v; }
  }
  else if (e.poison) { num(/(\d+) Poison/, e.poison + 3); e.poison += 3; }
  else if (e.strength) { num(/(\d+) Strength/, e.strength + 1); e.strength += 1; }
  else if (e.tempStrength) { num(/\+(\d+) damage/, e.tempStrength + 2); e.tempStrength += 2; }
  else if (e.weak) { num(/(\d+) Weak/, e.weak + 1); e.weak += 1; }
  else if (e.energy) { num(/(\d+) Energy/, e.energy + 1); e.energy += 1; }
  else if (e.draw) { num(/Draw (\d+)/, e.draw + 1); e.draw += 1; }
  return { ...c, up: true, name: `${c.name}+`, text, cost, effect: e };
}

export const CARD_BY_ID: Record<string, Card> = Object.fromEntries([STRIKE, GUARD, FOCUS, ...Object.values(FACTION_CARDS), ...Object.values(FACTION_POOL).flat(), ...CARD_POOL].map((c) => [c.id, c]));

export function starterDeck(factionId: string): Card[] {
  const special = FACTION_CARDS[factionId] || FACTION_CARDS.samurai;
  return [STRIKE, STRIKE, STRIKE, STRIKE, STRIKE, GUARD, GUARD, GUARD, GUARD, FOCUS, special, special];
}

export function rarityColor(r: CardRarity): string {
  return r === "legendary" ? "#ffaa33" : r === "rare" ? "#aa66ff" : r === "faction" ? "#ff66bb" : r === "starter" ? "#9ca3af" : "#88ddff";
}
