// pages/api/rebels/mine.ts — the forged Rebels this player can bring into a game.
// GET -> { ok, wallet, owned, rebels: [{ token, buildId, thumb, where, vault }], open }. `open`: any forged Rebel may be tried (not live).
// GET ?token=N -> the same for one number, checked: owned on the live site, any forged one elsewhere.
import type { NextApiRequest, NextApiResponse } from "next";
import { forgedAmong, isLive, limited, ownedTokens, ownedWhere, provenWallets, TOKEN } from "../../../lib/server/rebelGate";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ ok: false, error: "Method not allowed" }); }
  if (await limited(req, "mine", 60)) return res.status(429).json({ ok: false, error: "Too many tries. Wait a few minutes." });
  const open = !isLive(req), wallets = provenWallets(req);
  const view = (f: Record<string, any>) => Object.keys(f).sort((a, b) => Number(a) - Number(b)).map((t) => ({ token: t, buildId: f[t].buildId, thumb: f[t].thumb || null }));
  try {
    if (req.query.token !== undefined) {
      const t = String(req.query.token); if (!TOKEN.test(t)) return res.status(400).json({ ok: false, error: "Type a Rebel number" });
      if (!open && !(await ownedTokens(wallets)).includes(t)) return res.status(403).json({ ok: false, error: wallets.length ? `Rebel #${t} is not in your wallet` : "Connect the wallet that holds your Rebel first" });
      const f = view(await forgedAmong([t])); return f.length ? res.status(200).json({ ok: true, open, rebels: f }) : res.status(404).json({ ok: false, error: `Rebel #${t} is not forged yet. Forge it in Universe first.` });
    }
    if (!wallets.length) return res.status(200).json({ ok: true, wallet: null, owned: 0, rebels: [], open });
    const own = await ownedWhere(wallets), forged = own.size ? view(await forgedAmong([...own.keys()])) : [];
    return res.status(200).json({ ok: true, wallet: `${wallets[0].slice(0, 6)}…${wallets[0].slice(-4)}`, owned: own.size, rebels: forged.map((r) => ({ ...r, ...own.get(r.token) })), open });
  } catch { return res.status(503).json({ ok: false, error: "Universe did not answer. Try again." }); }
}
