// GET /api/heckle/next?playerId=&release=1 -> Ant-Thony's line about this player's last run, once
// (lib/server/heckle.ts). { line } | { waitMs } (ask again then) | { hold } (the game is still showing the
// result: ask again with release=1 when it is done) | {} (nothing). Also says whether they muted him.
import type { NextApiRequest, NextApiResponse } from "next";
import { actingPlayer } from "../../../lib/server/player-auth";
import { isMuted, takeHeckle } from "../../../lib/server/heckle";

export const config = { maxDuration: 20 };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const who = await actingPlayer(req, String(req.query.playerId || "guest"));
    if (!who.ok) return res.status(200).json({ ok: true });
    if (await isMuted(who.user.userId)) return res.status(200).json({ ok: true, muted: true });
    const out = await takeHeckle(who.user.userId, req.query.release === "1");
    return res.status(200).json({ ok: true, ...out });
  } catch {
    return res.status(200).json({ ok: true });
  }
}
