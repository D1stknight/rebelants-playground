// POST /api/faction-wars/pvp/finisher { challengeId, playerId, territory, finisher }: the winner's finishing move, so the
// other player and the spectators see the same one. A picture only: it changes nothing in the match.
import type { NextApiRequest, NextApiResponse } from "next";
import { chooseFinisher } from "../../../../lib/server/fwpvp-duel";
import { PvpRuleError } from "../../../../lib/server/fwpvp-rules";
import { withSignedPlayer } from "../../../../lib/server/player-auth";

async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Method not allowed" });
  try {
    const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {}, t = Number(b.territory), f = String(b.finisher || "");
    if (!Number.isInteger(t) || t < 0 || t > 4 || !/^[a-z0-9-]{3,40}$/.test(f)) return res.status(400).json({ ok: false, error: "Which finisher?" });
    await chooseFinisher(String(b.challengeId || "").trim().slice(0, 64), String(b.playerId || "").trim().slice(0, 64), t, f);
    return res.status(200).json({ ok: true });
  } catch (e: any) { return res.status(e instanceof PvpRuleError ? e.status : 500).json({ ok: false, error: e?.message || "Internal error" }); }
}
export default withSignedPlayer("playerId", handler);
