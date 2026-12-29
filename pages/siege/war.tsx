// pages/siege/war.tsx — The Siege, rebuilt: launch from the wall, jump down and fight, climb back up (components/SiegeWar).
// Full page, one engine per page load: links out are plain <a>, and coming back by client navigation reloads.
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { NextPage } from "next";
import Head from "next/head";
import { CSS, HTML } from "../../components/SiegeWar/markup";
import MyRebels from "../../components/arena/MyRebels";
import { recordBoardRun } from "../../components/GameBoards";
import PlayerBar from "../../components/arena/PlayerBar";
import { GameLegends } from "../../components/arena/Legends";
import { loadProfile, getEffectivePlayerId } from "../../lib/profile";

const HALL = `body #hall{position:fixed;z-index:60;top:calc(12px + env(safe-area-inset-top));right:128px;display:flex;gap:10px;align-items:center}#hall>button{min-height:46px;padding:0 17px;border-radius:999px;border:1px solid rgba(255,214,150,.4);background:rgba(12,9,8,.78);color:#f3dfb8;font:700 15px "Zen Kaku Gothic New",sans-serif;cursor:pointer}body.hud #hall{display:none}@media(max-width:1240px){body #title>h1{visibility:hidden}}@media(max-width:700px){body:not(.hud) #hall{top:calc(66px + env(safe-area-inset-top));right:14px;gap:7px}#hall>button{padding:0 13px}}`;

const SiegeWar: NextPage = () => {
  const [open, setOpen] = useState(false), [wallet, setWallet] = useState(false);
  const close = useCallback(() => setWallet(false), []);
  // the server opens a session when a defence begins; the result goes on the boards once per session
  const sess = useRef<Promise<string | null>>(Promise.resolve(null)), last = useRef<Promise<string | null>>(Promise.resolve(null));
  useEffect(() => {
    const who = () => { try { return getEffectivePlayerId(loadProfile()) || "guest"; } catch { return "guest"; } };
    const start = (faction: string, after?: string | null) => fetch("/api/boards/siege-start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ game: "war", playerId: who(), faction, ...(after ? { after } : {}) }) }).then((r) => r.json()).then((j) => (j?.session as string) || null).catch(() => null);
    const w = window as any;
    w.__warRebels = () => setWallet(true);
    w.__warBegin = (e: { faction: string }) => { setOpen(false); sess.current = start(e.faction); };
    w.__warEndless = (e: { faction: string }) => { setOpen(false); const prev = last.current; sess.current = prev.then((id) => (id ? start(e.faction, id) : null)); };
    w.__warEnd = (r: { won: boolean; score: number; kills: number; own: number; waves: number }) => {
      const s = sess.current; sess.current = Promise.resolve(null); let name = "defender"; try { const p = loadProfile(); name = (p?.discordName || p?.name || name).trim() || name; } catch {}
      last.current = s.then(async (id) => { if (!id) return null; await recordBoardRun({ game: "war", playerId: who(), playerName: name, session: id, stats: { wave: r.waves, score: r.score, kills: r.kills, own: r.own, won: r.won } }); return id; });
    };
  }, []);
  useEffect(() => {
    const w = window as any;
    if (w.__siegeWar) { if (!document.getElementById("c")?.dataset.live) window.location.reload(); return; }
    w.__siegeWar = true; w.__warBase = "/siege-war/"; w.__warGate = "/api/siege/rebel";
    const c = document.getElementById("c"); if (c) c.dataset.live = "1";
    void import("../../components/SiegeWar/war");
  }, []);
  return (
    <>
      <Head>
        <title>The Siege — Rebel Ants Playground</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no" />
        <meta name="robots" content="noindex" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@700;800&family=Zen+Kaku+Gothic+New:wght@500;700&display=swap" />
      </Head>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div dangerouslySetInnerHTML={{ __html: HTML }} />
      <style dangerouslySetInnerHTML={{ __html: HALL }} />
      <div id="hall"><button type="button" onClick={() => setOpen(true)}>Leaderboards</button><PlayerBar small /></div>
      {wallet && <MyRebels go="Take the wall" onClose={close} powers={(f) => (((window as any).__war?.MYTH?.[f] || []) as string[][]).map((x) => x[0]).join(", ")} onPick={(t) => (window as any).__warBring?.(t) ?? Promise.resolve("The castle is still loading. One moment.")} />}
      {open && <GameLegends game="war" title="Legends of the Wall" accent="#ffb45c" families={["siege"]} onClose={() => setOpen(false)} />}
    </>
  );
};
export default SiegeWar;
