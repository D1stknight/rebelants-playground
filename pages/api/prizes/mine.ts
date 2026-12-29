// GET /api/prizes/mine?playerId= -> the signed-in player's own NFT and merch prizes that still wait for a wallet or an address
import type { NextApiRequest, NextApiResponse } from "next";
import { actingPlayer } from "../../../lib/server/player-auth";
import { waitingPrizes } from "../../../lib/server/prizesWon";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Method not allowed" });
  try {
    const who = await actingPlayer(req, String(req.query.playerId || ""));
    if (!who.ok) return res.status(200).json({ ok: true, prizes: [] });
    return res.status(200).json({ ok: true, prizes: await waitingPrizes(who.playerId) });
  } catch { return res.status(200).json({ ok: true, prizes: [] }); }
}
