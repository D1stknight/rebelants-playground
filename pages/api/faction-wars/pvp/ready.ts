// POST /api/faction-wars/pvp/ready { challengeId, playerId }: "I am here". The clock of a secret-move match starts when both are.
import type { NextApiRequest, NextApiResponse } from "next";
import { lockedMatch, readyForDuel } from "../../../../lib/server/fwpvp-duel";
import { PvpRuleError } from "../../../../lib/server/fwpvp-rules";
import { withPlaygroundMatchExperience } from "../../../../lib/server/raap-fwpvp-experience";
import { withSignedPlayer } from "../../../../lib/server/player-auth";

async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Method not allowed" });
  try {
    const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    return res.status(200).json({ ok: true, match: await readyForDuel(String(b.challengeId || "").trim().slice(0, 64), String(b.playerId || "").trim().slice(0, 64)) });
  } catch (e: any) { return res.status(e instanceof PvpRuleError ? e.status : 500).json({ ok: false, error: e?.message || "Internal error" }); }
}
export default withSignedPlayer("playerId", withPlaygroundMatchExperience("ready", lockedMatch(handler)));
