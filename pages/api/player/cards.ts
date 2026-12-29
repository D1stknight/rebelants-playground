// POST /api/player/cards { ids } -> the round picture and best badges of these players (lib/server/cards.ts). Everything in it is already public on the boards.
import type { NextApiRequest, NextApiResponse } from "next";
import { readCards } from "../../../lib/server/cards";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Method not allowed" });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
    return res.status(200).json({ ok: true, cards: await readCards(Array.isArray(body.ids) ? body.ids : []) });
  } catch { return res.status(500).json({ ok: false, error: "Server error" }); }
}
