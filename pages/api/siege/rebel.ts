// pages/api/siege/rebel.ts — the Rebel Gate: a Rebel forged in Rebel Universe, ready to fight in The Siege.
// GET ?token=N -> { ok, token, faction, rig, moves, weapon, thumb }. Reads Universe's public routes only.
// On the live site a player can only bring a Rebel from a wallet they proved is theirs (api/rebels/prove-wallet);
// previews and Testing let anyone try any forged Rebel.
import type { NextApiRequest, NextApiResponse } from "next";
import { isLive, limited, ownedTokens, provenWallets } from "../../../lib/server/rebelGate";
import { rebelFor } from "../../../lib/server/rebelFor";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ ok: false, error: "Method not allowed" }); }
  const token = String(req.query.token || "");
  if (!/^[1-9][0-9]{0,4}$/.test(token)) return res.status(400).json({ ok: false, error: "Type a Rebel number" });
  if (await limited(req, "gate", 40)) return res.status(429).json({ ok: false, error: "Too many tries. Wait a few minutes." });
  try {
    if (isLive(req)) { const w = provenWallets(req); if (!(await ownedTokens(w)).includes(token)) return res.status(403).json({ ok: false, wallet: !w.length, error: w.length ? `Rebel #${token} is not in your wallet` : "Connect the wallet that holds your Rebel first" }); }
    const r = await rebelFor(token);
    return res.status(r.ok ? 200 : r.status).json(r.ok ? r : { ok: false, error: r.error });
  } catch {
    return res.status(503).json({ ok: false, error: "The Forge did not answer. Try again." });
  }
}
