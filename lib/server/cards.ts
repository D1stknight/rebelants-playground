// What the boards and the player bar show of a player: the round picture and the best badges of each game. Kept here so a leaderboard needs one
// read, not one call to the Rebel Economy per row: the picture when it is chosen (or at the Discord sign-in), the badges when the player's own case is read.
import { redis } from "./redis";
import { avatarUrl, isAvatar, ownAnt } from "../avatars";

const PIC = "ra:player:avatar", DISCORD = "ra:player:discordpic", BADGES = "ra:player:badges";
export type CardBadge = { id: string; name: string; tier: string };
export type Card = { pic: string; /** the ant to show when a Discord picture no longer loads */ ant: string; pick: string; discord: string | null; n: number; badges: Record<string, CardBadge[]> };

const okHash = (h: unknown) => typeof h === "string" && /^(a_)?[0-9a-f]{32}$/.test(h);
const discordUrl = (pid: string, h: unknown) => (pid.startsWith("discord:") && /^\d{5,32}$/.test(pid.slice(8)) && okHash(h) ? `https://cdn.discordapp.com/avatars/${pid.slice(8)}/${h}.png?size=128` : null);

/** at the Discord sign-in: which picture the player has there ("" = none) */
export const saveDiscordPic = (discordId: string, hash: unknown) => redis.hset(DISCORD, { [`discord:${discordId}`]: okHash(hash) ? String(hash) : "" });
/** a chosen ant, or "discord" for the Discord picture */
export const saveAvatar = (pid: string, id: string) => redis.hset(PIC, { [pid]: id });

const RANK = ["mythic", "legendary", "epic", "rare", "common"];
/** the best four of every game, from the badge case the player just opened. The arcade's secrets stay secret */
export async function saveBadges(pid: string, badges: any[], catalog: any[]) {
  const fam = new Map((catalog || []).map((c: any) => [c.id, String(c.family || "")])), out: Record<string, CardBadge[]> = {}; let n = 0;
  const list = (badges || []).filter((b: any) => String(b?.id || "").startsWith("playground:") && fam.has(b.id) && fam.get(b.id) !== "pgsecret").sort((a: any, b: any) => RANK.indexOf(a.tier) - RANK.indexOf(b.tier));
  for (const b of list) { n++; const f = fam.get(b.id)!; (out[f] ||= []).length < 4 && out[f].push({ id: String(b.id).slice(0, 80), name: String(b.name || "").slice(0, 60), tier: String(b.tier || "common") }); }
  await redis.hset(BADGES, { [pid]: JSON.stringify({ n, f: out }) });
}

async function pickAll(key: string, ids: string[]): Promise<any[]> { const r = (await redis.hmget(key, ...ids).catch(() => null)) as any; return ids.map((id, i) => (Array.isArray(r) ? r[i] : r ? r[id] : null) ?? null); }
export async function readCards(ids: string[]): Promise<Record<string, Card>> {
  const list = [...new Set(ids.map((x) => String(x || "").trim().slice(0, 64)).filter(Boolean))].slice(0, 160); if (!list.length) return {};
  const [p, d, b] = await Promise.all([pickAll(PIC, list), pickAll(DISCORD, list), pickAll(BADGES, list)]), out: Record<string, Card> = {};
  list.forEach((id, i) => {
    const ant = avatarUrl(ownAnt(id)), disc = discordUrl(id, d[i]); let B: any = {}; try { B = typeof b[i] === "string" ? JSON.parse(b[i]) : b[i] || {}; } catch { /* */ }
    out[id] = { pic: isAvatar(p[i]) ? avatarUrl(p[i]) : disc || ant, ant, pick: isAvatar(p[i]) ? p[i] : disc ? "discord" : ownAnt(id), discord: disc, n: Number(B?.n || 0), badges: B?.f || {} };
  });
  return out;
}
