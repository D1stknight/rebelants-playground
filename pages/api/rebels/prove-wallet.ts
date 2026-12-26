// pages/api/rebels/prove-wallet.ts — a signature that only shows which Rebels a player holds.
// DELETE = Disconnect: the gate forgets it. It does not sign the player out of the Playground.
// Unlike identity/link-wallet it moves no balance and does not change who the player is: it sets the Rebel Gate's own cookie.
import type { NextApiRequest, NextApiResponse } from "next";
import { recoverMessageAddress } from "viem";
import { redis } from "../../../lib/server/redis";
import { sessionSetCookie, signWalletSession } from "../../../lib/player-session";
import { GATE_COOKIE, GATE_OFF, limited } from "../../../lib/server/rebelGate";

export const gateMessage = (wallet: string, nonce: string) => `Rebel Ants: show my Rebels\nThis only proves the wallet is yours. Nothing is moved or approved.\nWallet: ${wallet}\nNonce: ${nonce}`;
const key = (w: string) => `ra:rebels:nonce:${w}`;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (await limited(req, "prove", 30)) return res.status(429).json({ ok: false, error: "Too many tries. Wait a few minutes." });
  try {
    if (req.method === "DELETE") { res.setHeader("Set-Cookie", sessionSetCookie(GATE_COOKIE, GATE_OFF)); return res.status(200).json({ ok: true }); }
    const body = req.method === "POST" ? (typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {}) : req.query;
    const wallet = String(body.wallet || "").trim().toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(wallet)) return res.status(400).json({ ok: false, error: "Invalid wallet" });
    if (req.method === "GET") {
      const { randomBytes } = await import("crypto"); const nonce = randomBytes(12).toString("hex");
      await redis.set(key(wallet), nonce, { ex: 600 });
      return res.status(200).json({ ok: true, message: gateMessage(wallet, nonce) });
    }
    if (req.method !== "POST") { res.setHeader("Allow", "GET, POST, DELETE"); return res.status(405).json({ ok: false, error: "Method not allowed" }); }
    const nonce = String((await redis.get<string>(key(wallet))) || "");
    if (!nonce) return res.status(400).json({ ok: false, error: "That took too long. Try again." });
    await redis.del(key(wallet));
    const who = (await recoverMessageAddress({ message: gateMessage(wallet, nonce), signature: String(body.signature || "") as `0x${string}` }).catch(() => "")).toLowerCase();
    if (who !== wallet) return res.status(400).json({ ok: false, error: "The signature does not match that wallet" });
    const s = signWalletSession(wallet); if (!s) return res.status(503).json({ ok: false, error: "Could not save the proof" });
    res.setHeader("Set-Cookie", sessionSetCookie(GATE_COOKIE, s));
    return res.status(200).json({ ok: true });
  } catch { return res.status(500).json({ ok: false, error: "Server error" }); }
}
