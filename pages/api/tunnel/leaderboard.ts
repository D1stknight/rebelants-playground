import type { NextApiRequest, NextApiResponse } from "next";
import { redis } from "../../../lib/server/redis";
import { MAZES } from "../../../components/AntTunnel/mazes";
import { TUNNEL_LAYOUT_COUNT, isRealTunnelSlot, tunnelSlot } from "../../../lib/server/tunnelLayouts";

const PLAYER_NAMES = "ra:player_names_v1";
const TUNNEL_LB_SCORE = "tunnel:top:score";
const TUNNEL_LB_FASTEST_CLEAR = "tunnel:top:clear";

// the same key /api/tunnel/record writes
function tunnelStatsKey(playerId: string) { return `tunnel:player:${playerId}:stats`; }
function cleanPlayerId(v: any) { return String(v || "guest").trim().slice(0, 64) || "guest"; }

function parseZRows(z: any[]) {
  if (!Array.isArray(z)) return [];
  if (z.length && typeof z[0] === "object" && z[0]?.member != null) {
    return z.map((x: any) => ({ playerId: String(x.member), score: Number(x.score || 0) }));
  }
  const out: Array<{ playerId: string; score: number }> = [];
  for (let i = 0; i < z.length; i += 2) {
    out.push({ playerId: String(z[i]), score: Number(z[i + 1] || 0) });
  }
  return out;
}

function parseMember(raw: string) {
  const parts = raw.split("|");
  return { playerId: parts[0] || "guest", playerName: parts[1] || "guest", layoutName: parts[2] || "" };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  try {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return res.status(405).json({ ok: false, error: "Method not allowed" });
    }

    const playerId = cleanPlayerId(req.query.playerId);
    const statsRaw = await redis.hgetall<Record<string, string>>(tunnelStatsKey(playerId));

    // Layout names, in client order
    const LNAMES = MAZES.map((m) => m.name);

    // For each layout fetch top 3 scores AND top 3 fastest clears
    const layoutChampions: {
      layoutIndex: number;
      layoutName: string;
      topScores: { rank: number; playerId: string; playerName: string; score: number }[];
      fastestClears: { rank: number; playerId: string; playerName: string; clearTimeMs: number }[];
    }[] = [];

    await Promise.all(Array.from({ length: TUNNEL_LAYOUT_COUNT }, async (_, idx) => {
      const slot = tunnelSlot(idx);
      const layoutName = LNAMES[idx] || "";
      const [scoresRaw, clearsRaw] = await Promise.all([
        redis.zrange(`tunnel:layout:${slot}:scores`, 0, 2, { rev: true, withScores: true }),
        redis.zrange(`tunnel:layout:${slot}:clears`, 0, 2, { rev: true, withScores: true }),
      ]);

      const scores = parseZRows(scoresRaw).map((row, i) => {
        const m = parseMember(row.playerId);
        return { rank: i + 1, playerId: m.playerId, playerName: m.playerName, score: Number(row.score) };
      });

      const clears = parseZRows(clearsRaw).map((row, i) => {
        const m = parseMember(row.playerId);
        return { rank: i + 1, playerId: m.playerId, playerName: m.playerName, clearTimeMs: Math.abs(Number(row.score)) };
      });

      layoutChampions[idx] = { layoutIndex: idx, layoutName, topScores: scores, fastestClears: clears };
    }));

    // Layouts explored by current player
    let layoutsExplored = 0;
    if (playerId) {
      try {
        const explored = await redis.smembers(`tunnel:player:${playerId}:explored`);
        layoutsExplored = Array.isArray(explored) ? explored.filter((x) => isRealTunnelSlot(x)).length : 0;
      } catch {}
    }

    const personalStats = {
      playerId,
      playerName: String(statsRaw?.playerName || "guest"),
      bestScore: Number(statsRaw?.bestScore || 0),
      bestClearTimeMs: Number(statsRaw?.bestClearTimeMs || 0),
      totalRuns: Number(statsRaw?.totalRuns || 0),
      totalCrystals: Number(statsRaw?.totalCrystals || 0),
    };

    // over all tunnels: a player's best run and quickest floor, and who holds the most tunnel records
    const best = async (key: string) => { const seen = new Set<string>(), out: { playerId: string; playerName: string; layoutName: string; value: number }[] = []; for (const r of parseZRows(await redis.zrange(key, 0, 149, { rev: true, withScores: true }).catch(() => []) as any[])) { const m = parseMember(r.playerId); if (seen.has(m.playerId) || out.length >= 10) continue; seen.add(m.playerId); out.push({ ...m, value: Math.abs(Number(r.score)) }); } return out; };
    const [runs, clears] = await Promise.all([best(TUNNEL_LB_SCORE), best(TUNNEL_LB_FASTEST_CLEAR)]), held = new Map<string, { playerId: string; playerName: string; value: number }>();
    for (const c of layoutChampions) for (const r of [c.topScores[0], c.fastestClears[0]]) if (r) { const h = held.get(r.playerId) || { playerId: r.playerId, playerName: r.playerName, value: 0 }; h.value++; held.set(r.playerId, h); }
    const overall = { runs, clears, holders: [...held.values()].sort((a, b) => b.value - a.value).slice(0, 10) };

    return res.status(200).json({ ok: true, overall, layoutChampions, layoutsExplored, personalStats });
  } catch (e: any) {
    console.error("tunnel leaderboard error:", e);
    return res.status(500).json({ ok: false, error: "Server error" });
  }
}
