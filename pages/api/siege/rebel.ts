// pages/api/siege/rebel.ts — the Rebel Gate: a Rebel forged in Rebel Universe, ready to fight in The Siege.
// GET ?token=N -> { ok, token, faction, rig, moves, weapon, thumb }. Reads Universe's public routes only.
// Closed on the live site until ownership is checked (SIEGE_GATE_OPEN=1 opens it): previews and Testing let anyone
// try any forged Rebel.
import type { NextApiRequest, NextApiResponse } from "next";

const UNIVERSE = process.env.UNIVERSE_ORIGIN || "https://rebel-ants-village.vercel.app";
const BLOB = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/[\w./-]+\.glb$/i;
const FACTIONS = ["ronin", "samurai", "kenshi", "shogun", "ashigaru", "sohei", "wokou", "buke", "bushi", "warrior", "yamabushi"];
const WEAPON: Record<string, string> = { "Celestial-Fang": "celestial_fang", "Eclipse-Edge": "eclipse_edge", Soulrender: "soulrender", "Stormbringer-Blade": "stormbringer_blade", "Whisper-of-Dawn": "whisper_of_dawn" };
const LIVE_HOST = "play.rebelants.io";

async function universe(path: string): Promise<any> {
  const r = await fetch(UNIVERSE + path, { signal: AbortSignal.timeout(9000), cache: "no-store" });
  if (!r.ok) throw new Error(`universe ${r.status}`);
  return r.json();
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ ok: false, error: "Method not allowed" }); }
  if (String(req.headers.host || "").toLowerCase() === LIVE_HOST && process.env.SIEGE_GATE_OPEN !== "1") return res.status(403).json({ ok: false, error: "The Rebel Gate opens soon" });
  const token = String(req.query.token || "");
  if (!/^[1-9][0-9]{0,4}$/.test(token)) return res.status(400).json({ ok: false, error: "Type a Rebel number" });
  try {
    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
    const { rateLimit } = await import("../../../lib/server/ratelimit");
    const { allowed } = await rateLimit({ key: `ra:siege:gate:${ip}`, limit: 40, windowSec: 600 });
    if (!allowed) return res.status(429).json({ ok: false, error: "Too many tries. Wait a few minutes." });
  } catch { /* no counter: the lookup is read-only */ }
  try {
    const [list, nft] = await Promise.all([universe(`/api/forge-builds-list?collectionKey=battle_for_colony&tokenId=${token}`), universe(`/api/nft-token?tokenId=${token}`)]);
    const build = (Array.isArray(list?.builds) ? list.builds : [])
      .filter((b: any) => String(b?.tokenId) === token && BLOB.test(String(b?.output?.forgeRigGlbUrl || "")))
      .sort((a: any, b: any) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""))[0];
    if (!build) return res.status(404).json({ ok: false, error: `Rebel #${token} is not forged yet. Forge it in Universe first.` });
    const rig: string = build.output.forgeRigGlbUrl;
    const pack = await universe(`/api/forge-weapon?action=moves&rig=${encodeURIComponent(rig)}`);
    if (!BLOB.test(String(pack?.moves || ""))) return res.status(409).json({ ok: false, error: `Rebel #${token} has no weapon moves yet` });
    const trait = (n: string) => String((nft?.traits || []).find((t: any) => t?.trait_type === n)?.value || "");
    const gang = trait("Gang Names").toLowerCase();
    return res.status(200).json({ ok: true, token, faction: FACTIONS.includes(gang) ? gang : "ronin", rig, moves: pack.moves, weapon: WEAPON[trait("Weapons").replace(/-2$/, "")] || "eclipse_edge", thumb: build.output.forgeRigThumbUrl || null });
  } catch {
    return res.status(503).json({ ok: false, error: "The Forge did not answer. Try again." });
  }
}
