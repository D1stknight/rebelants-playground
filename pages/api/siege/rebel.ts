// pages/api/siege/rebel.ts — the Rebel Gate: a Rebel forged in Rebel Universe, ready to fight in The Siege.
// GET ?token=N -> { ok, token, faction, rig, moves, weapon, thumb }. Reads Universe's public routes only.
// On the live site a player can only bring a Rebel from a wallet they proved is theirs (api/rebels/prove-wallet);
// previews and Testing let anyone try any forged Rebel.
import type { NextApiRequest, NextApiResponse } from "next";
import { chosenWeapon, isLive, limited, movesOf, newestRig, ownedTokens, provenWallets, universe } from "../../../lib/server/rebelGate";

const FACTIONS = ["ronin", "samurai", "kenshi", "shogun", "ashigaru", "sohei", "wokou", "buke", "bushi", "warrior", "yamabushi"];
const WEAPON: Record<string, string> = { "Celestial-Fang": "celestial_fang", "Eclipse-Edge": "eclipse_edge", Soulrender: "soulrender", "Stormbringer-Blade": "stormbringer_blade", "Whisper-of-Dawn": "whisper_of_dawn" };
const LEFT = new Set(["soulrender", "stormbringer_blade", "whisper_of_dawn"]); // hilt over the left shoulder
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ ok: false, error: "Method not allowed" }); }
  const token = String(req.query.token || "");
  if (!/^[1-9][0-9]{0,4}$/.test(token)) return res.status(400).json({ ok: false, error: "Type a Rebel number" });
  if (await limited(req, "gate", 40)) return res.status(429).json({ ok: false, error: "Too many tries. Wait a few minutes." });
  try {
    if (isLive(req)) { const w = provenWallets(req); if (!(await ownedTokens(w)).includes(token)) return res.status(403).json({ ok: false, wallet: !w.length, error: w.length ? `Rebel #${token} is not in your wallet` : "Connect the wallet that holds your Rebel first" }); }
    const [build, nft, chosen] = await Promise.all([newestRig(token), universe(`/api/nft-token?tokenId=${token}`), chosenWeapon(token)]);
    if (!build) return res.status(404).json({ ok: false, error: `Rebel #${token} is not forged yet. Forge it in Universe first.` });
    const moves = await movesOf(build.rig); if (!moves) return res.status(409).json({ ok: false, error: `Rebel #${token} has no weapon moves yet` });
    const trait = (n: string) => String((nft?.traits || []).find((t: any) => t?.trait_type === n)?.value || "");
    const gang = trait("Gang Names").toLowerCase();
    // its weapon: the owner's choice, else its trait ("-2" = worn over the other shoulder). Arrows are no blade: Eclipse Edge then
    const worn = trait("Weapons"), own = WEAPON[worn.replace(/-2$/, "")], pick = chosen && Object.values(WEAPON).includes(chosen.id) ? chosen : null, weapon = pick?.id || own || "eclipse_edge", side = LEFT.has(weapon) ? "L" : "R";
    const hilt = pick ? pick.hilt : own && /-2$/.test(worn) ? (side === "L" ? "R" : "L") : side;
    return res.status(200).json({ ok: true, token, faction: FACTIONS.includes(gang) ? gang : "ronin", light: `/api/rebels/model?token=${token}&build=${encodeURIComponent(build.buildId)}&kind=fight`, rig: build.rig, moves, weapon, hilt, thumb: build.thumb });
  } catch {
    return res.status(503).json({ ok: false, error: "The Forge did not answer. Try again." });
  }
}
