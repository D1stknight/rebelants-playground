// pages/api/rebels/model.ts — GET ?token=N&build=ID&kind=raid|fight -> the light copy of a forged Rebel (lib/server/lightRig.ts).
// Made once per forge and kept by the CDN: a new forge has a new build id. The model itself is public in Universe.
import type { NextApiRequest, NextApiResponse } from "next";
import { limited, movesOf, newestRig, TOKEN } from "../../../lib/server/rebelGate";
import { lightRig } from "../../../lib/server/lightRig";

// Making a copy takes seconds, and the CDN forgets it with every deployment: the store keeps the ones made lately, in pieces.
const MADE = "ra:rebels:light:v2", PIECE = 700_000, MOST = 60, DAYS = 45 * 86400;
const store = async () => (await import("../../../lib/server/redis")).redis;
async function kept(id: string): Promise<Buffer | null> {
  try { const redis = await store(), n = Number(await redis.get(`${MADE}:${id}`)); if (!(n > 0 && n < 12)) return null; const p = await Promise.all(Array.from({ length: n }, (_, i) => redis.get<string>(`${MADE}:${id}:${i}`))); return p.every((x) => typeof x === "string" && x[0] === "b") ? Buffer.from(p.map((x) => x!.slice(1)).join(""), "base64") : null; } catch { return null; }
}
async function keep(id: string, b: Buffer) {
  try { const redis = await store(); if (Number(await redis.scard(MADE)) >= MOST && !(await redis.sismember(MADE, id))) return; const s = b.toString("base64"), n = Math.ceil(s.length / PIECE); if (n > 11) return; await Promise.all(Array.from({ length: n }, (_, i) => redis.set(`${MADE}:${id}:${i}`, "b" + s.slice(i * PIECE, (i + 1) * PIECE), { ex: DAYS }))); await redis.set(`${MADE}:${id}`, n, { ex: DAYS - 3600 }); await redis.sadd(MADE, id); await redis.expire(MADE, DAYS); } catch {}
}

export const config = { maxDuration: 60, api: { responseLimit: false } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ ok: false, error: "Method not allowed" }); }
  const token = String(req.query.token || ""), build = String(req.query.build || ""), kind = req.query.kind === "fight" ? "fight" : "raid";
  res.setHeader("Cache-Control", "no-store");
  if (!TOKEN.test(token) || !/^[\w-]{4,60}$/.test(build)) return res.status(400).json({ ok: false, error: "Which Rebel?" });
  if (await limited(req, "model", 40)) return res.status(429).json({ ok: false, error: "Too many tries. Wait a few minutes." });
  try {
    const b = await newestRig(token);
    if (!b || b.buildId !== build) return res.status(404).json({ ok: false, error: "No such forge" });
    const id = `${build}:${kind}`; let out: Uint8Array | null = await kept(id);
    if (!out) { out = await lightRig(b.rig, kind === "fight" ? await movesOf(b.rig) : null, kind); if (out.byteLength <= 4_300_000) await keep(id, Buffer.from(out)); }
    if (out.byteLength > 4_300_000) return res.status(413).json({ ok: false, error: "Too heavy" }); // Vercel's reply limit: the game then loads the full one
    res.setHeader("Content-Type", "model/gltf-binary"); res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=31536000, immutable");
    return res.status(200).send(Buffer.from(out));
  } catch (e: any) { console.error("light rig", token, e?.message); return res.status(503).json({ ok: false, error: "The Forge did not answer. Try again." }); }
}
