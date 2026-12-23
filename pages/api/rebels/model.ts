// pages/api/rebels/model.ts — GET ?token=N&build=ID&kind=raid|fight -> the light copy of a forged Rebel (lib/server/lightRig.ts).
// Made once per forge and kept by the CDN: a new forge has a new build id. The model itself is public in Universe.
import type { NextApiRequest, NextApiResponse } from "next";
import { limited, movesOf, newestRig, TOKEN } from "../../../lib/server/rebelGate";
import { lightRig } from "../../../lib/server/lightRig";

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
    const out = await lightRig(b.rig, kind === "fight" ? await movesOf(b.rig) : null, kind);
    if (out.byteLength > 4_300_000) return res.status(413).json({ ok: false, error: "Too heavy" }); // Vercel's reply limit: the game then loads the full one
    res.setHeader("Content-Type", "model/gltf-binary"); res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=31536000, immutable");
    return res.status(200).send(Buffer.from(out));
  } catch (e: any) { console.error("light rig", token, e?.message); return res.status(503).json({ ok: false, error: "The Forge did not answer. Try again." }); }
}
