// pages/api/raid/scout.ts
// The fortress in front of the player: GET ?playerId=&level= → { ok, fort }. Dealt once per player and level and kept until he
// raids it (raid/launch.ts), so loading the page again does not bring an easier one. A guest gets one to look at only.
import type { NextApiRequest, NextApiResponse } from "next";
import { randomBytes } from "crypto";
import { redis } from "../../../lib/server/redis";
import { actingPlayer } from "../../../lib/server/player-auth";
import { dealFort, isRaidLevel, isSquad, shownFort, type AntRole, type Fort, type RaidLevelId } from "../../../lib/raidRules";

export const FORT_KEY = (userId: string, level: string) => `ra:raid:fort:${userId}:${level}`;
const newId = () => `f${Date.now().toString(36)}${randomBytes(6).toString("hex")}`;
const read = (raw: unknown): Fort | null => { try { return raw ? (typeof raw === "string" ? JSON.parse(raw) : (raw as Fort)) : null; } catch { return null; } };

/** the line this account sent last: the commander remembers it (raid/launch.ts writes it) */
export const LAST_KEY = (userId: string) => `ra:raid:last:${userId}`;
export async function lastLine(userId: string): Promise<AntRole[] | null> { const v = await redis.get(LAST_KEY(userId)); try { const s = typeof v === "string" ? JSON.parse(v) : v; return isSquad(s) ? s : null; } catch { return null; } }

export async function fortFor(userId: string, level: RaidLevelId): Promise<Fort> {
  const key = FORT_KEY(userId, level), had = read(await redis.get(key)); if (had?.id) return had;
  const fort = dealFort(level, newId(), Math.random, await lastLine(userId)); const set = await redis.set(key, JSON.stringify(fort), { nx: true, ex: 30 * 24 * 60 * 60 });
  return set ? fort : read(await redis.get(key)) || fort;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Method not allowed" });
  const level = req.query.level; if (!isRaidLevel(level)) return res.status(400).json({ ok: false, error: "Which level?" });
  try {
    const who = await actingPlayer(req, String(req.query.playerId || "guest").trim().slice(0, 64) || "guest");
    const fort = who.ok ? await fortFor(who.user.userId, level) : dealFort(level, "look");
    return res.status(200).json({ ok: true, fort: shownFort(fort), look: !who.ok, last: who.ok ? await lastLine(who.user.userId) : null });
  } catch (e) { console.error("raid/scout", e); return res.status(500).json({ ok: false, error: "Your scouts are not back yet. Try again." }); }
}
