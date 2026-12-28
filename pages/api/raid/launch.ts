// pages/api/raid/launch.ts
// The Raid, fought on the server: it charges the entry (the live raidCost + the squad's role costs), rolls
// each ant's survival against the fortress he scouted (lib/raidRules.ts, raid/scout.ts), picks the crate's prize (the level's
// pay, lib/server/prizeTable.ts) and pays its points. The page only shows the battle it is sent.
// POST { playerId, squad, level, faction, fort } → { raidId, slots, rarity, prize, credited, balance, fort (all its signs), next }. If the prize's credit failed (502 with raidId), POST { playerId, raidId }
// pays it (the same idempotency key, so never twice).
import type { NextApiRequest, NextApiResponse } from "next";
import { randomBytes } from "crypto";
import { redis } from "../../../lib/server/redis";
import { actingPlayer } from "../../../lib/server/player-auth";
import { economyCredit, economyDebit, idemKey } from "../../../lib/economy";
import { isFirstMinuteAfterMidnight, runEvent, sendBadges, type BadgeOp } from "../../../lib/server/badges";
import { queueHeckle } from "../../../lib/server/heckle";
import { loadLiveConfig } from "../../../lib/server/gameRuns";
import { prizeFor } from "../../../lib/server/prizeTable";
import { saveWonPrize } from "../../../lib/server/prizesWon";
import { addToEarnedTotal, updateBalanceLeaderboard } from "../../../lib/server/leaderboards";
import { calcSquadCost, isRaidLevel, isSquad, knowsLine, raidLevel, raidRarity, RAID_FACTIONS, shownFort, simulateBattle } from "../../../lib/raidRules";
import { FORT_KEY, fortFor, LAST_KEY, lastLine } from "./scout";

const RESULT_KEY = (id: string) => `ra:raid:result:${id}`;

async function payPrize(result: any): Promise<{ ok: boolean; credited: number; balance?: number }> {
  const pts = result.prize?.type === "points" ? Math.max(0, Math.floor(Number(result.prize.points || 0))) : 0;
  if (pts <= 0) return { ok: true, credited: 0 };
  const credit = await economyCredit({
    userId: result.userId,
    amount: pts,
    reason: "Playground Raid crate",
    idempotencyKey: idemKey(["raid", result.raidId, "prize"]),
    metadata: { playerId: result.playerId, game: "expedition", raidId: result.raidId, rarity: result.rarity },
  });
  return credit.ok ? { ok: true, credited: pts, balance: credit.balance } : { ok: false, credited: 0 };
}

const view = (r: any, pay: { credited: number; balance?: number }) => ({
  ok: true, raidId: r.raidId, slots: r.slots, rarity: r.rarity, prize: r.prize, cost: r.cost, repeat: r.repeat, level: r.level, faction: r.faction, fort: r.fort,
  credited: pay.credited, balance: pay.balance,
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Method not allowed" });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body ?? {});
    const who = await actingPlayer(req, String(body.playerId || "guest").trim().slice(0, 64) || "guest");
    if (!who.ok) return res.status(401).json({ ok: false, error: who.signIn ? "Sign in again to raid." : "Sign in to raid.", signIn: who.signIn });
    const userId = who.user.userId;

    // a raid whose crate did not get paid: pay it now
    if (body.raidId) {
      const raw = await redis.get(RESULT_KEY(String(body.raidId).slice(0, 40)));
      const r: any = raw ? (typeof raw === "string" ? JSON.parse(raw) : raw) : null;
      if (!r || r.userId !== userId) return res.status(404).json({ ok: false, error: "Raid not found" });
      const pay = await payPrize(r);
      if (!pay.ok) return res.status(502).json({ ok: false, raidId: r.raidId, error: "Your crate is safe: its REBEL could not be paid yet. Try again in a moment." });
      return res.status(200).json(view(r, pay));
    }

    if (!isSquad(body.squad)) return res.status(400).json({ ok: false, error: "A raid needs a full squad of 20 platoons." });
    const squad = body.squad;
    // a page from before the fortresses sends neither: nothing is charged, it has to be loaded again
    if (!isRaidLevel(body.level) || !RAID_FACTIONS.includes(body.faction)) return res.status(409).json({ ok: false, code: "reload", error: "The Raid has new rules. Load the page again." });
    const level = raidLevel(body.level), faction: string = body.faction;
    const cfg = await loadLiveConfig();
    // switched off from the Rebel Console (Apps → Playground → Games)
    if (cfg?.gamesOff?.raid === true) return res.status(423).json({ ok: false, code: "game_off", error: "The Raid is taking a short break. Try another game." });
    const cost = Math.max(0, Math.floor(Number(cfg.raidCost ?? 600))) + calcSquadCost(squad);
    if (Number(who.user.balance) < cost) return res.status(400).json({ ok: false, error: "Not enough REBEL for this raid.", balance: who.user.balance, cost });

    const fort = await fortFor(userId, level.id);
    if (String(body.fort || "") !== fort.id) return res.status(409).json({ ok: false, code: "fort", error: "This is a different fortress. Look at its signs and send your squad again.", fort: shownFort(fort) });
    // one raid per fortress, however often the button is pressed
    const lock = `ra:raid:lock:${fort.id}`; if (!(await redis.set(lock, "1", { nx: true, ex: 120 }))) return res.status(409).json({ ok: false, error: "This raid is already on its way." });

    const raidId = `x${Date.now().toString(36)}${randomBytes(9).toString("hex")}`;
    const debit = await economyDebit({
      userId,
      amount: cost,
      reason: "expedition",
      idempotencyKey: idemKey(["raid", raidId, "entry"]),
      metadata: { playerId: who.playerId, reason: "expedition", raidId },
    });
    if (!debit.ok) await redis.del(lock);
    if (!debit.ok) return res.status(502).json({ ok: false, error: "Couldn't charge the raid: check your REBEL balance." });

    // the commander knows a line much like this account's last one: 10% fewer come home (lib/raidRules.ts, ALIKE)
    const sq = JSON.stringify(squad);
    const last = await lastLine(userId), repeat = knowsLine(level.id, squad, last), same = !!last && JSON.stringify(last) === sq;
    await redis.set(LAST_KEY(userId), sq, { ex: 30 * 24 * 60 * 60 });

    await redis.del(FORT_KEY(userId, level.id));
    const slots = simulateBattle(squad, fort, faction, repeat);
    let rarity: string = raidRarity(slots);
    // the level says what each crate pays; NFTs only from Ultra crates on the two hard levels
    const prize = await prizeFor(rarity as any, { ...cfg, rewards: { ...cfg.rewards, ...level.pay }, ultraMinReward: 0 }, cfg.currency || "REBEL", rarity === "ultra" && !level.nft);
    if (prize.type === "none") rarity = "none";
    if (prize.type === "nft" || prize.type === "merch") {
      prize.wonId = await saveWonPrize({ playerId: who.playerId, userId, game: "expedition", rarity, prize });
    }
    const result = { raidId, userId, playerId: who.playerId, cost, repeat, level: level.id, faction, fort, slots, rarity, prize, at: Date.now() };
    await redis.set(RESULT_KEY(raidId), JSON.stringify(result), { ex: 7 * 24 * 60 * 60 });

    const pay = await payPrize(result);
    await raidBadges(userId, { ...result, repeat: same }).catch(() => undefined);
    if (!pay.ok) return res.status(502).json({ ok: false, raidId, error: "Your crate is safe: its REBEL could not be paid yet. Try again in a moment." });
    if (pay.credited > 0) {
      await addToEarnedTotal(who.playerId, pay.credited).catch(() => {});
      await updateBalanceLeaderboard(who.playerId, Number(pay.balance || 0)).catch(() => {});
    }
    const next = await fortFor(userId, level.id).then(shownFort).catch(() => null);
    return res.status(200).json({ ...view(result, { credited: pay.credited, balance: pay.ok && pay.credited > 0 ? pay.balance : debit.balance }), next });
  } catch (e) {
    console.error("raid/launch", e);
    return res.status(500).json({ ok: false, error: "Server error" });
  }
}

/** Badges from a raid (decided on the server above). */
async function raidBadges(userId: string, r: { raidId: string; repeat: boolean; slots: { role: string; survived: boolean | null }[]; rarity: string; prize: any }) {
  const award: string[] = [];
  const counters: BadgeOp[] = [{ key: "raid.raids", op: "add" }, { key: "raid.ultrastreak", op: "streak", hit: r.rarity === "ultra" }, { key: "raid.freshstreak", op: "streak", hit: !r.repeat }];
  const slots = r.slots;
  const crate = r.rarity !== "none";
  const carriers = slots.filter((s) => s.role === "carrier");
  const carriersHome = carriers.filter((s) => s.survived).length;
  const survivors = slots.filter((s) => s.survived).length;
  if (r.rarity === "rare") counters.push({ key: "raid.rares", op: "add" });
  if (r.rarity === "ultra") counters.push({ key: "raid.ultras", op: "add" }, { key: "ultras", op: "add" }, { key: "ultrasday", op: "dayAdd" });
  if (carriers.length >= 4 && carriersHome === carriers.length) counters.push({ key: "raid.carriers", op: "add" });
  if (slots.filter((s) => s.role !== "bomber").every((s) => s.survived)) counters.push({ key: "raid.nobody", op: "add" });
  if (carriers.length && slots.every((s, i) => s.role !== "carrier" || (s.survived && slots[i - 1]?.role === "guard" && slots[i + 1]?.role === "guard"))) award.push("raid.wall");
  if (crate && slots.slice(0, 4).every((s) => s.role === "scout")) award.push("raid.scouts");
  if (crate && slots.filter((s) => s.role === "bomber").length >= 3) award.push("raid.bombers");
  if (r.rarity === "rare" && carriersHome === 1) award.push("raid.lone");
  if (r.rarity === "ultra" && !slots.some((s) => s.role === "guard")) award.push("raid.boldultra");
  if (crate && slots.every((s) => s.role === "soldier")) award.push("pgsecret.allsoldiers");
  if (survivors === 0) counters.push({ key: "raid.mourns", op: "add" });
  if (isFirstMinuteAfterMidnight()) award.push("pgsecret.midnight");
  // the first raid of the (Eastern) day earned a crate: counts once a day
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const first = await redis.set("ra:badge:raidday:" + userId + ":" + day, "1", { nx: true, ex: 36 * 3600 }).catch(() => null);
  if (first && crate) counters.push({ key: "raid.morning", op: "dayCount" });
  if (r.prize?.type === "nft") { award.push("raid.nft"); counters.push({ key: "treasures", op: "add" }); }
  else if (r.prize?.type === "merch") counters.push({ key: "treasures", op: "add" });
  await sendBadges([runEvent(userId, "raid", { award, counters, context: { raidId: r.raidId, rarity: r.rarity } })]);
  // Ant-Thony's line about it (lib/server/heckle.ts); the screen shows it after the battle plays out
  const treasure = r.prize?.type === "nft" ? "an NFT" : r.prize?.type === "merch" ? "real merch" : "";
  await queueHeckle(userId, "raid", {
    text: survivors + " of " + slots.length + " platoons came home, " + carriersHome + " of " + carriers.length + " carriers" + (crate ? ", brought back a " + r.rarity + " crate" : ", no crate") + (treasure ? " with " + treasure + " in it" : ""),
    good: !crate ? false : r.rarity === "rare" || r.rarity === "ultra" ? true : undefined,
    big: treasure ? "won " + treasure : r.rarity === "ultra" ? "an ultra crate" : survivors === 0 ? "the whole squad was wiped out" : undefined,
  });
}
