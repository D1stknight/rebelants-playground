// lib/server/rebelGate.ts — bringing your own forged Rebel into the games.
// Who owns what is read from Universe's public wallet route (Alchemy, delegate.xyz vaults included) for the wallets a
// signed cookie proves; what is forged comes from Universe's Forge. Read-only: nothing here moves points or tokens.
import type { NextApiRequest } from "next";
import { readCookie } from "../economy";
import { WALLET_SESSION_COOKIE, verifyWalletSession } from "../player-session";

export const UNIVERSE = process.env.UNIVERSE_ORIGIN || "https://rebel-ants-village.vercel.app";
export const BLOB = /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/[\w./-]+\.glb$/i;
/** proves a wallet for the Rebel Gate only; it never decides who plays with which points */
export const GATE_COOKIE = "ra_rebel_wallet";
const LIVE_HOST = "play.rebelants.io";
export const TOKEN = /^[1-9][0-9]{0,4}$/;

/** the live site only lets a player bring a Rebel they own; Testing and previews let anyone try any forged one */
export const isLive = (req: NextApiRequest) => String(req.headers.host || "").toLowerCase() === LIVE_HOST;

export async function universe(path: string): Promise<any> {
  const r = await fetch(UNIVERSE + path, { signal: AbortSignal.timeout(9000), cache: "no-store" });
  if (!r.ok) throw new Error(`universe ${r.status}`);
  return r.json();
}
export async function limited(req: NextApiRequest, what: string, limit: number): Promise<boolean> {
  try {
    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
    const { rateLimit } = await import("./ratelimit");
    return !(await rateLimit({ key: `ra:rebels:${what}:${ip}`, limit, windowSec: 600 })).allowed;
  } catch { return false; } // no counter: these are look-ups
}
export function provenWallets(req: NextApiRequest): string[] {
  const out = [GATE_COOKIE, WALLET_SESSION_COOKIE].map((c) => verifyWalletSession(readCookie(req, c))).filter(Boolean) as string[];
  return [...new Set(out)];
}
/** every Rebel the wallets hold (or hold through a vault that delegated to them) */
export async function ownedTokens(wallets: string[]): Promise<string[]> {
  const all = await Promise.all(wallets.map((w) => universe(`/api/nft-wallet?address=${w}&collections=battle_for_colony&delegates=1`)));
  return [...new Set(all.flatMap((r) => (Array.isArray(r?.tokens) ? r.tokens : []).map((t: any) => String(t?.tokenId || ""))).filter((t) => TOKEN.test(t)))];
}
export async function forgedAmong(tokens: string[]): Promise<Record<string, { buildId: string; thumb: string | null }>> {
  const out: Record<string, any> = {};
  for (let i = 0; i < tokens.length && i < 1200; i += 100) Object.assign(out, (await universe(`/api/forge-forged?t=${tokens.slice(i, i + 100).join(",")}`))?.forged || {});
  return out;
}
/** the newest finished rig of a Rebel */
export async function newestRig(token: string): Promise<{ buildId: string; rig: string; thumb: string | null } | null> {
  const list = await universe(`/api/forge-builds-list?collectionKey=battle_for_colony&tokenId=${token}`);
  const b = (Array.isArray(list?.builds) ? list.builds : [])
    .filter((x: any) => String(x?.tokenId) === token && BLOB.test(String(x?.output?.forgeRigGlbUrl || "")))
    .sort((x: any, y: any) => Date.parse(y.createdAt || "") - Date.parse(x.createdAt || ""))[0];
  return b ? { buildId: String(b.buildId || ""), rig: b.output.forgeRigGlbUrl, thumb: b.output.forgeRigThumbUrl || null } : null;
}
export async function movesOf(rig: string): Promise<string | null> {
  const pack = await universe(`/api/forge-weapon?action=moves&rig=${encodeURIComponent(rig)}`);
  return BLOB.test(String(pack?.moves || "")) ? pack.moves : null;
}
/** the weapon the owner put on it in the Forge, if any */
export async function chosenWeapon(token: string): Promise<string | null> {
  try { return String((await universe(`/api/forge-weapon?action=choice&collectionKey=battle_for_colony&tokenId=${token}`))?.choice?.weaponId || "").replace(/_2$/, "") || null; } catch { return null; }
}
