// pages/api/boards/record.ts — a finished run goes on its game's boards, once (lib/server/gameBoards.ts)
import type { NextApiRequest, NextApiResponse } from "next";
import { actingPlayer } from "../../../lib/server/player-auth";
import { firstRecord, runOutcome } from "../../../lib/server/gameRuns";
import { checkSiege, checkWar, saveWarHold, entryFor, isBoardGame, readSiegeSession, recordBoards } from "../../../lib/server/gameBoards";
import { redis } from "../../../lib/server/redis";
import { TRACKS } from "../../../lib/rgpConfig";
import { resultEvent, runEvent, sendBadges, type BadgeOp } from "../../../lib/server/badges";
import { queueHeckle } from "../../../lib/server/heckle";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Method not allowed" });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body ?? {};
    const game = body.game;
    if (!isBoardGame(game) || game === "shuffle") return res.status(400).json({ ok: false, error: "Unknown game" });
    const who = await actingPlayer(req, body.playerId);
    if (!who.ok) return res.status(401).json({ ok: false, error: "Sign in to get on the boards.", signIn: who.signIn });
    const playerName = String(body.playerName || who.playerId).trim().slice(0, 40) || "player";
    const stats = body.stats && typeof body.stats === "object" ? body.stats : {};

    if (game === "war") {
      const sess = await readSiegeSession(body.session);
      if (!sess || sess.game !== "war" || sess.userId !== who.user.userId || !(await firstRecord("gb-war", sess.id))) return res.status(200).json({ ok: true, recorded: false });
      const checked = checkWar(stats, sess); if (checked.held) await saveWarHold(sess, checked);
      await recordBoards({ game, playerId: who.playerId, playerName, ...entryFor("war", checked, 0) });
      // the Siege badges, by the same rules: "reach wave N" counts the wave he fell in; the endless fight after a held gate is the same defence
      await boardBadges("siege", who.user.userId, who.playerId, { ...checked, kills: Math.min(checked.kills, checked.own), wave: Math.min(12, checked.wave + (checked.held ? 0 : 1)), after: !!sess.base, board: "ra:gb:war:points" }, 0).catch(() => undefined);
      return res.status(200).json({ ok: true, recorded: true });
    }
    if (game === "siege") {
      const sess = await readSiegeSession(body.session);
      if (!sess || sess.game === "war" || sess.userId !== who.user.userId || !(await firstRecord("gb-siege", sess.id))) return res.status(200).json({ ok: true, recorded: false });
      const checked = checkSiege(stats, sess);
      const e = entryFor("siege", checked, 0);
      await recordBoards({ game, playerId: who.playerId, playerName, ...e });
      await boardBadges("siege", who.user.userId, who.playerId, checked, 0).catch(() => undefined);
      return res.status(200).json({ ok: true, recorded: true });
    }
    const out = await runOutcome({ runId: body.runId, userId: who.user.userId });
    if (!out || out.game !== game || !(await firstRecord(`gb-${game}`, out.id))) return res.status(200).json({ ok: true, recorded: false });
    // a race can't be quicker than the run that paid for it
    if (game === "gp" && out.run && Number(stats.timeMs) > 0) stats.timeMs = Math.max(Number(stats.timeMs || 0), Date.now() - out.run.startedAt - 30000);
    if (game === "descent") stats.level = out.run?.level;   // the level the entry was paid for, never the page's word
    const e = entryFor(game, stats, out.points);
    await recordBoards({ game, playerId: who.playerId, playerName, ...e });
    await boardBadges(game, who.user.userId, who.playerId, stats, out.points).catch(() => undefined);
    return res.status(200).json({ ok: true, recorded: true });
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e?.message || "Failed" });
  }
}

const isTop = async (key: string, pid: string) => (await redis.zrevrank(key, pid).catch(() => null)) === 0;

/** Badges from a recorded run: what the server checked (and capped) above, plus what it paid. */
async function boardBadges(game: "siege" | "descent" | "bounty" | "gp", userId: string, pid: string, s: any, paid: number) {
  const award: string[] = [];
  const counters: BadgeOp[] = [];
  const n = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
  if (game === "descent") {
    const floor = s.level === "recruit" ? 0 : n(s.floor, 0, 10);
    counters.push({ key: "descent.runs", op: "add" }, { key: "descent.days", op: "dayCount" }, { key: "descent.kills", op: "add", by: n(s.kills, 0, 80) });
    if (floor >= 5) award.push("descent.brood");
    if (floor >= 7) award.push("descent.deep");
    if (floor >= 9) award.push("descent.twins");
    if (s.victory && floor >= 10) counters.push({ key: "descent.queens", op: "add" });
    if (paid >= 2000) award.push("descent.greedy");
    if (paid >= 4000) award.push("descent.hoard");
    if (floor > 0 && (await isTop("ra:gb:descent:floor", pid))) award.push("descent.top");
  } else if (game === "bounty") {
    const board = n(s.boardN, 1, 12);
    counters.push({ key: "bounty.runs", op: "add" }, { key: "bounty.kills", op: "add", by: n(s.kills, 0, 400) });
    if (s.cleared) {
      counters.push({ key: "bounty.boards", op: "distinct", item: String(board) });
      if (board >= 3) award.push("bounty.grub");
      if (board >= 6) award.push("bounty.sludge");
      if (board >= 9) award.push("bounty.warden");
      if (board === 12) counters.push({ key: "bounty.headsman", op: "add" });
      if (await isTop("ra:gb:bounty:board", pid)) award.push("bounty.top");
    }
    if (paid >= 1500) award.push("bounty.king");
    if (paid >= 2400) award.push("bounty.emperor");
  } else if (game === "gp") {
    const place = n(s.place, 1, 8);
    const track = String(s.trackId || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 24);
    const meta = TRACKS.find((t) => t.id === track);
    counters.push({ key: "gp.races", op: "add" });
    if (meta) counters.push({ key: "gp.tracks", op: "distinct", item: track });
    if (place <= 3) counters.push({ key: "gp.podiums", op: "add" });
    if (place === 1) {
      counters.push({ key: "gp.wins", op: "add" });
      if (meta && (meta.cup === 4 || meta.cup === 5)) award.push("gp.throne");
      if (meta) {
        const wonKey = "ra:badge:gpwins:" + userId;
        await redis.sadd(wonKey, track);
        const won = new Set(((await redis.smembers(wonKey)) as string[]) || []);
        if (TRACKS.filter((t) => t.cup === meta.cup).every((t) => won.has(t.id))) award.push("gp.cup");
        if (TRACKS.filter((t) => t.n <= 15).every((t) => won.has(t.id))) award.push("gp.slam");
      }
    }
    if (meta && (await isTop("ra:gb:gp2:track:" + track, pid))) {
      const recKey = "ra:badge:gprecords:" + userId;
      await redis.sadd(recKey, track);
      counters.push({ key: "gp.records", op: "max", by: Number(await redis.scard(recKey)) || 1 });
    }
  } else {
    const wave = n(s.wave, 0, 12);
    if (!s.after) counters.push({ key: "siege.runs", op: "add" });
    counters.push({ key: "siege.kills", op: "add", by: n(s.kills, 0, 2000) });
    if (wave >= 5) award.push("siege.ram");
    if (wave >= 8) award.push("siege.towers");
    if (wave >= 11) award.push("siege.push");
    if (s.held) counters.push({ key: "siege.held", op: "add" }, { key: "siege.helddays", op: "day" });
    if (Number(s.score) >= 15000) award.push("siege.score15k");
    if (Number(s.score) > 0 && (await isTop(s.board || "ra:gb:siege:score", pid))) award.push("siege.top");
  }
  const g = game === "gp" ? "grand-prix" : game;
  // the Siege is free (no paid run): its defence counts as a Playground run here
  await sendBadges([game === "siege" && !s.after ? runEvent(userId, "siege", { award, counters }) : resultEvent(userId, g, { award, counters })]);
  if (!s.after) await heckleBoard(game, userId, s, award).catch(() => undefined);
}

/** Ant-Thony's line about the run (lib/server/heckle.ts): the same checked numbers as the badges above. */
async function heckleBoard(game: "siege" | "descent" | "bounty" | "gp", userId: string, s: any, award: string[]) {
  const n = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || 0)));
  const top = award.some((a) => a.endsWith(".top"));
  if (game === "descent") {
    const floor = n(s.floor, 0, 10);
    const won = !!s.victory && floor >= 10;
    await queueHeckle(userId, "descent", {
      text: (won ? "beat the twin queens on floor 10" : "fell on floor " + floor) + ", " + n(s.kills, 0, 80) + " kills",
      score: floor, good: won ? true : floor < 3 ? false : undefined,
      big: won ? "beat the whole Hive Descent" : top ? "deepest on the leaderboard" : undefined,
    });
  } else if (game === "bounty") {
    const board = n(s.boardN, 1, 12);
    await queueHeckle(userId, "bounty", {
      text: (s.cleared ? "cleared board " + board : "went down on board " + board) + ", " + n(s.kills, 0, 400) + " kills",
      score: s.cleared ? board : board - 1, good: s.cleared ? true : board <= 2 ? false : undefined,
      big: s.cleared && board === 12 ? "cleared the final board, 12" : top ? "top of the leaderboard" : undefined,
    });
  } else if (game === "gp") {
    const place = n(s.place, 1, 8);
    const track = TRACKS.find((t) => t.id === String(s.trackId || ""))?.name || "a track";
    const ord = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"][place];
    await queueHeckle(userId, "gp", {
      text: "finished " + ord + " of 8 on " + track,
      good: place <= 3 ? true : place >= 6 ? false : undefined,
      big: place === 1 ? "won the race on " + track : undefined,
    });
  } else {
    const wave = n(s.wave, 0, 12);
    await queueHeckle(userId, "siege", {
      text: (s.held ? "held the colony through all the waves" : "the walls fell on wave " + wave) + ", score " + Math.floor(Number(s.score) || 0).toLocaleString("en-US") + ", " + n(s.kills, 0, 2000) + " kills",
      score: Math.floor(Number(s.score) || 0), good: s.held ? true : wave < 3 ? false : undefined,
      big: s.held ? "held the colony" : top ? "top score on the leaderboard" : undefined,
    });
  }
}
