// GET  /api/heckle/mute?playerId=      -> { muted } (is Ant-Thony muted for this player?)
// POST /api/heckle/mute { playerId, muted } -> mute (or unmute) Ant-Thony's heckles for this player.
import type { NextApiRequest, NextApiResponse } from "next";
import { actingPlayer } from "../../../lib/server/player-auth";
import { isMuted, setMuted } from "../../../lib/server/heckle";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "GET") {
      const who = await actingPlayer(req, String(req.query.playerId || "guest"));
      if (!who.ok) return res.status(200).json({ ok: true, muted: false });
      return res.status(200).json({ ok: true, muted: await isMuted(who.user.userId) });
    }
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Method not allowed" });
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
    const who = await actingPlayer(req, body.playerId);
    if (!who.ok) return res.status(401).json({ ok: false, error: "Sign in first." });
    await setMuted(who.user.userId, body.muted !== false);
    return res.status(200).json({ ok: true, muted: body.muted !== false });
  } catch {
    return res.status(500).json({ ok: false, error: "Try again." });
  }
}
