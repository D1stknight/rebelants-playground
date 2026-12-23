// pages/siege/war.tsx — The Siege, rebuilt: launch from the wall, jump down and fight, climb back up (components/SiegeWar).
// Full page, one engine per page load: links out are plain <a>, and coming back by client navigation reloads.
import React, { useEffect, useRef, useState } from "react";
import type { NextPage } from "next";
import Head from "next/head";
import { CSS, HTML } from "../../components/SiegeWar/markup";
import WalletProof from "../../components/arena/WalletProof";
import GameBoards, { recordBoardRun } from "../../components/GameBoards";
import { loadProfile, getEffectivePlayerId } from "../../lib/profile";

const HALL = `#hall{position:fixed;z-index:60;top:calc(66px + env(safe-area-inset-top));right:14px;padding:10px 16px;border-radius:10px;border:1px solid rgba(255,214,150,.35);background:rgba(12,9,8,.72);color:#f3dfb8;font:700 14px "Zen Kaku Gothic New",sans-serif;cursor:pointer}body.hud #hall{display:none}#hallp{position:fixed;inset:0;z-index:70;overflow:auto;background:rgba(8,6,6,.93);padding:120px 0 40px}`;

const SiegeWar: NextPage = () => {
  const [open, setOpen] = useState(false), [wallet, setWallet] = useState(false), [pid, setPid] = useState("guest");
  // the server opens a session when a defence begins; the result goes on the boards once per session
  const sess = useRef<Promise<string | null>>(Promise.resolve(null)), last = useRef<Promise<string | null>>(Promise.resolve(null));
  useEffect(() => {
    const who = () => { try { return getEffectivePlayerId(loadProfile()) || "guest"; } catch { return "guest"; } }; const u = () => setPid(who()); u(); window.addEventListener("ra:identity-changed", u);
    const start = (faction: string, after?: string | null) => fetch("/api/boards/siege-start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ game: "war", playerId: who(), faction, ...(after ? { after } : {}) }) }).then((r) => r.json()).then((j) => (j?.session as string) || null).catch(() => null);
    const w = window as any;
    w.__warWallet = () => setWallet(true);
    w.__warBegin = (e: { faction: string }) => { setOpen(false); sess.current = start(e.faction); };
    w.__warEndless = (e: { faction: string }) => { setOpen(false); const prev = last.current; sess.current = prev.then((id) => (id ? start(e.faction, id) : null)); };
    w.__warEnd = (r: { won: boolean; score: number; kills: number; waves: number }) => {
      const s = sess.current; sess.current = Promise.resolve(null); let name = "defender"; try { const p = loadProfile(); name = (p?.discordName || p?.name || name).trim() || name; } catch {}
      last.current = s.then(async (id) => { if (!id) return null; await recordBoardRun({ game: "war", playerId: who(), playerName: name, session: id, stats: { wave: r.waves, score: r.score, kills: r.kills, won: r.won } }); return id; });
    };
    return () => { window.removeEventListener("ra:identity-changed", u); };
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
      <button id="hall" type="button" onClick={() => setOpen(true)}>Hall of the Gate</button>
      {wallet && <div id="hallp" role="dialog" aria-label="Your Rebels"><button id="hall" type="button" onClick={() => setWallet(false)} style={{ zIndex: 71 }}>Close</button><div style={{ maxWidth: 520, margin: "0 auto", padding: "0 20px", color: "#f3ece2", display: "grid", gap: 14 }}><b style={{ fontSize: 24 }}>Bring your own Rebel</b><span>Connect the wallet that holds the Rebel you forged in Universe, then sign once.</span><WalletProof onDone={() => { setWallet(false); (document.querySelector("#gate button") as HTMLButtonElement | null)?.click(); }} /></div></div>}
      {open && <div id="hallp" role="dialog" aria-label="Hall of the Gate"><button id="hall" type="button" onClick={() => setOpen(false)} style={{ zIndex: 71 }}>Close</button><GameBoards game="war" playerId={pid} accent="#e8b45c" title="HALL OF THE GATE" /></div>}
    </>
  );
};
export default SiegeWar;
