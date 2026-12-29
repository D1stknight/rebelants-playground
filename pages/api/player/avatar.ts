// POST /api/player/avatar { playerId, avatar } -> the player's round picture: one of the ants (lib/avatars.ts), or "discord" for the Discord picture.
// Only for the player a signed session proves.
import type { NextApiRequest, NextApiResponse } from "next";
import { isAvatar } from "../../../lib/avatars";
import { actingPlayer } from "../../../lib/server/player-auth";
import { readCards, saveAvatar } from "../../../lib/server/cards";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Method not allowed" });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {}, id = body.avatar;
    if (!isAvatar(id) && id !== "discord") return res.status(400).json({ ok: false, error: "Pick one of the pictures." });
    const who = await actingPlayer(req, body.playerId);
    if (!who.ok) return res.status(401).json({ ok: false, error: "Sign in first.", signIn: who.signIn });
    if (id === "discord" && !who.playerId.startsWith("discord:")) return res.status(400).json({ ok: false, error: "That picture comes with a Discord sign-in." });
    await saveAvatar(who.playerId, id);
    return res.status(200).json({ ok: true, card: (await readCards([who.playerId]))[who.playerId] });
  } catch { return res.status(500).json({ ok: false, error: "Server error" }); }
}
