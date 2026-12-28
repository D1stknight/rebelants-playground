// lib/raidRules.ts
// The Raid's rules. Every raid is a fortress with signs you can read before you pick your 20 ants. The server deals the fortress
// (pages/api/raid/scout.ts) and fights the battle (pages/api/raid/launch.ts); the page (components/Raid.tsx) uses the same rules
// to say which sign your squad answers. All numbers were set with a simulator (claude/raid-fortresses.md): change them only there.

export type Rarity = "none" | "common" | "rare" | "ultra";
export type AntRole = "scout" | "soldier" | "carrier" | "guard" | "bomber" | "archer";
export type SignId = "archers" | "gate" | "traps" | "elite" | "oil" | "bridge" | "riders";
export type RaidLevelId = "recruit" | "veteran" | "warlord" | "legend";
export type AntSlot = { role: AntRole; survived: boolean | null; boosted?: boolean; /** the sign that cost a fallen ant most */ why?: SignId };

export const SQUAD_SIZE = 20;
export const ANT_ROLES: AntRole[] = ["scout", "soldier", "archer", "guard", "carrier", "bomber"];
/** what an ant's chance to come home starts from */
export const BASE_SURVIVAL: Record<AntRole, number> = { scout: 0.62, soldier: 0.48, carrier: 0.18, guard: 0.58, archer: 0.5, bomber: 0 };
/** REBEL for each ant, on top of the entry (raidCost) */
export const ROLE_COST: Record<AntRole, number> = { scout: 10, soldier: 15, guard: 20, carrier: 30, archer: 15, bomber: 5 };
const SCOUT_LEAD = 0.03, BOMB = 0.18, SHIELD = 0.25, MOST = 0.88, LEAST = 0.02;
/** archers shoot over the others: up to 4 of them count, each only behind the first 6 places. There every one helps the soldiers, guards
 *  and carriers (not a Ronin's carriers) and takes a quarter off the archers on the wall. In the first 6 places an archer is easy prey */
export const ARCHERS = { most: 4, help: 0.02, close: 0.25 };
/** nobody stands up for a man without a master: guards do not shield his carriers. Every one of his ants is that much better */
export const RONIN_BONUS = 0.18;
export const RAID_FACTIONS = ["ashigaru", "ronin", "samurai", "bushi", "warrior", "shogun", "buke", "kenshi", "wokou", "sohei", "yamabushi"];

export interface RaidLevel { id: RaidLevelId; name: string; tag: string; color: string; text: string; signs: number; /** one more sign: only that it is one of two is known */ hidden: boolean; luck: number; pay: { common: number; rare: number; ultra: number }; /** an Ultra crate can hold an NFT */ nft: boolean }
export const RAID_LEVELS: RaidLevel[] = [
  { id: "recruit", name: "Recruit", tag: "Easy", color: "#7df0b0", text: "One sign to answer.", signs: 1, hidden: false, luck: 0.02, pay: { common: 200, rare: 550, ultra: 700 }, nft: false },
  { id: "veteran", name: "Veteran", tag: "Normal", color: "#8fd0ff", text: "Two signs to answer.", signs: 2, hidden: false, luck: 0, pay: { common: 200, rare: 600, ultra: 1000 }, nft: false },
  { id: "warlord", name: "Warlord", tag: "Hard", color: "#fbbf24", text: "Three signs. Some pull against each other.", signs: 3, hidden: false, luck: 0, pay: { common: 200, rare: 700, ultra: 1400 }, nft: true },
  { id: "legend", name: "Legend", tag: "Very hard", color: "#ff6b5e", text: "Three signs, and a fourth you can only guess at.", signs: 3, hidden: true, luck: 0, pay: { common: 200, rare: 850, ultra: 2200 }, nft: true },
];
export const raidLevel = (id?: unknown): RaidLevel => RAID_LEVELS.find((l) => l.id === id) || RAID_LEVELS[1];
export const isRaidLevel = (id: unknown): id is RaidLevelId => RAID_LEVELS.some((l) => l.id === id);
/** what has to come home for each crate */
export const CRATES = { ultra: { carriers: 4, home: 13 }, rare: { carriers: 2, home: 10 }, common: { carriers: 0, home: 8 } };

export interface Fort { id: string; level: RaidLevelId; signs: SignId[]; /** Legend: the fourth sign is one of these */ maybe?: SignId[]; /** which one (known to the server, told after the raid) */ secret?: SignId; /** the sign the commander put there because of your last line */ knows?: SignId }
export const SIGN_IDS: SignId[] = ["archers", "gate", "traps", "elite", "oil", "bridge", "riders"];
export const NEED = { bombers: 3, scouts: 4, soldiers: 7, front: 6, back: 5 };
export const SIGNS: Record<SignId, { name: string; danger: string; answer: string; fell: string; /** the commander's words when he prepared it for you */ words: string }> = {
  archers: { name: "Archers on the wall", danger: "Every platoon without guards right next to it is an easy target.", answer: "Spread your guards through the line, or bring 4 archers", fell: "shot by archers", words: "My archers saw who marches without a shield." },
  gate: { name: "Thick gate", danger: "Too few bombers and the whole squad is stuck in front of it.", answer: "Bring 3 bombers", fell: "stuck at the gate", words: "I made the gate thicker. You never bring enough bombers." },
  traps: { name: "Pits and traps", danger: "Nobody sees them coming unless scouts go first.", answer: "4 scouts among the first 6", fell: "caught in a trap", words: "I dug pits where you send no scouts." },
  elite: { name: "Elite guard", danger: "They hunt your guards and carriers.", answer: "Bring 7 soldiers", fell: "cut down by the elite guard", words: "My best guard is waiting for your carriers." },
  oil: { name: "Boiling oil", danger: "It is poured over whoever arrives first.", answer: "Only soldiers in the first 6 places", fell: "burned by oil", words: "The oil is hot, right where you always come first." },
  bridge: { name: "Narrow bridge", danger: "Two of the same kind in a row get in each other's way.", answer: "Never two of the same kind in a row", fell: "pushed off the bridge", words: "You march two by two. I left you one narrow bridge." },
  riders: { name: "Riders from behind", danger: "They hit the end of your line.", answer: "Guards in the last 5 places", fell: "ridden down from behind", words: "This time my riders wait behind you." },
};

export function calcSquadCost(squad: AntRole[]): number { return squad.reduce((sum, role) => sum + ROLE_COST[role], 0); }
export function isSquad(v: unknown): v is AntRole[] { return Array.isArray(v) && v.length === SQUAD_SIZE && v.every((r) => (ANT_ROLES as unknown[]).includes(r)); }

/** The castle's commander learns (from Veteran up). Whoever comes with a line he knows, at least this many places the same as last time,
 *  has 10% fewer come home. On Recruit only the very same line counts */
export const ALIKE = 15;
export const alike = (a: AntRole[], b?: AntRole[] | null): number => (b && b.length === a.length ? a.filter((r, i) => b[i] === r).length : 0);
export const knowsLine = (level: RaidLevelId, squad: AntRole[], last?: AntRole[] | null): boolean => alike(squad, last) >= (level === "recruit" ? SQUAD_SIZE : ALIKE);
/** the sign that would hurt a line most: he prepares it for the next raid */
export function worstSign(last: AntRole[], random: () => number = Math.random): SignId {
  const sum = (s: SignId[]) => chances(last, s, raidLevel("veteran"), "samurai").reduce((n, x) => n + x.p, 0), all = sum([]);
  return SIGN_IDS.map((id) => ({ id, harm: all - sum([id]) + random() * 1e-6 })).sort((a, b) => b.harm - a.harm)[0].id;
}
/** a new fortress; id comes from the server. last = the player's last line: from Veteran up one of the signs is meant for it */
export function dealFort(level: RaidLevelId, id: string, random: () => number = Math.random, last?: AntRole[] | null): Fort {
  const l = raidLevel(level), p = SIGN_IDS.slice(); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  const knows = last && l.id !== "recruit" ? worstSign(last, random) : undefined; if (knows) { p.splice(p.indexOf(knows), 1); p.unshift(knows); }
  const f: Fort = { id, level: l.id, signs: p.slice(0, l.signs), ...(knows ? { knows } : {}) }; if (l.hidden) { f.maybe = p.slice(l.signs, l.signs + 2); f.secret = f.maybe[random() < 0.5 ? 0 : 1]; } return f;
}
/** the fortress as the player may see it before the raid */
export function shownFort({ secret: _s, ...f }: Fort): Fort { return f; }
export const allSigns = (f: Fort): SignId[] => (f.secret ? [...f.signs, f.secret] : f.signs);

/** archers that count: behind the first places, at most 4 */
export const archersIn = (squad: AntRole[]): number => Math.min(ARCHERS.most, squad.filter((r, i) => r === "archer" && i >= NEED.front).length);
/** how much a sign takes from the ant in place i */
export function signCost(squad: AntRole[], sign: SignId, i: number): number {
  const r = squad[i], n = (x: AntRole) => squad.filter((q) => q === x).length; if (r === "bomber") return 0;
  switch (sign) {
    case "archers": return r === "guard" || squad[i - 1] === "guard" || squad[i + 1] === "guard" ? 0 : 0.26 * (1 - archersIn(squad) / ARCHERS.most);
    case "gate": return r === "scout" ? 0 : Math.max(0, NEED.bombers - n("bomber")) * 0.09;
    case "traps": return r === "scout" ? 0 : Math.max(0, NEED.scouts - squad.slice(0, NEED.front).filter((q) => q === "scout").length) * 0.06;
    case "elite": return r === "carrier" || r === "guard" ? Math.min(0.3, Math.max(0, NEED.soldiers - n("soldier")) * 0.05) : 0;
    case "oil": return i < NEED.front && r !== "soldier" ? 0.3 : 0;
    case "bridge": return i > 0 && squad[i - 1] === r ? 0.2 : 0;
    case "riders": return i >= SQUAD_SIZE - NEED.back && r !== "guard" ? 0.34 : 0;
  }
}

/** each ant's chance to come home. again = the same squad as last time, which they were waiting for */
export function chances(squad: AntRole[], signs: SignId[], level: RaidLevel, faction: string, again = false): { p: number; boosted: boolean; why?: SignId }[] {
  const ronin = faction === "ronin", lead = squad.slice(0, 4).filter((r) => r === "scout").length * SCOUT_LEAD, cover = archersIn(squad) * ARCHERS.help; let boost = 0;
  return squad.map((r, i) => {
    if (r === "bomber") { boost = 3; return { p: 0, boosted: false }; }
    const boosted = boost > 0; boost = Math.max(0, boost - 1);
    let p = BASE_SURVIVAL[r] + lead + level.luck + (ronin ? RONIN_BONUS : 0) + (boosted ? BOMB : 0);
    if (r === "soldier" || r === "guard" || (r === "carrier" && !ronin)) p += cover;
    if (r === "archer" && i < NEED.front) p -= ARCHERS.close;
    if (r === "carrier" && !ronin) p += (squad[i - 1] === "guard" ? SHIELD : 0) + (squad[i + 1] === "guard" ? SHIELD : 0);
    let worst = 0, why: SignId | undefined; for (const s of signs) { const c = signCost(squad, s, i); p -= c; if (c > worst) { worst = c; why = s; } }
    return { p: Math.max(LEAST, Math.min(MOST, p)) * (again ? 0.9 : 1), boosted, why };
  });
}

export function simulateBattle(squad: AntRole[], fort: Fort, faction: string, again = false, random: () => number = Math.random): AntSlot[] {
  return chances(squad, allSigns(fort), raidLevel(fort.level), faction, again).map((c, i) => { const survived = random() < c.p; return { role: squad[i], survived, boosted: c.boosted, ...(!survived && c.why ? { why: c.why } : {}) }; });
}

/** The crate the survivors bring home. */
export function raidRarity(slots: AntSlot[]): Rarity {
  const home = slots.filter((s) => s.survived).length, carriers = slots.filter((s) => s.role === "carrier" && s.survived).length;
  for (const r of ["ultra", "rare", "common"] as const) if (carriers >= CRATES[r].carriers && home >= CRATES[r].home) return r;
  return "none";
}

/** how the squad answers a sign: what it has of what it needs, and the places it still hurts */
export function answered(squad: AntRole[], sign: SignId): { ok: boolean; have: string; hurt: number[] } {
  const hurt = squad.map((_, i) => i).filter((i) => signCost(squad, sign, i) > 0), n = (r: AntRole, l = squad) => l.filter((x) => x === r).length;
  const have = sign === "gate" ? `${n("bomber")} of ${NEED.bombers} bombers` : sign === "traps" ? `${n("scout", squad.slice(0, NEED.front))} of ${NEED.scouts} scouts in front` : sign === "elite" ? `${n("soldier")} of ${NEED.soldiers} soldiers`
    : hurt.length ? `${hurt.length} ${hurt.length === 1 ? "platoon" : "platoons"} in danger` : "Nobody in danger";
  const ok = squad.length === SQUAD_SIZE && (sign === "gate" ? n("bomber") >= NEED.bombers : sign === "traps" ? n("scout", squad.slice(0, NEED.front)) >= NEED.scouts : sign === "elite" ? n("soldier") >= NEED.soldiers : hurt.length === 0);
  return { ok, have, hurt };
}
