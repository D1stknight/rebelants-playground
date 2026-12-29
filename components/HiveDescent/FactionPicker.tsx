// components/HiveDescent/FactionPicker.tsx
// Before a run: the champion (or your own forged Rebel) stands in the hive in 3D, his cards beside him, the roster below.
import React, { useEffect, useState } from "react";
import { GameLobby } from "../arena/GameNav";
import dynamic from "next/dynamic";
import { DESCENT_FACTIONS } from "../../lib/descentConfig";
import { FACTION_CARDS, FACTION_POOL } from "../../lib/descentCards";
import CardFace, { CARD_CSS, TEXT, TITLE } from "./CardFace";
import { finishersFor } from "../fight/finishers";
import MyRebels from "../arena/MyRebels";
import { useOwnRebels } from "../useOwnRebels";
import type { FactionId } from "../../lib/factionWarsSoloRules";

const ChampionPreview = dynamic(() => import("./ChampionPreview"), { ssr: false });
export interface DescentOwn { token: string; body: string; sword: string }
type Props = { onConfirm: (factionId: string, own: DescentOwn | null, finisher: string) => void; onCancel: () => void; cost?: number };
const LAST_KEY = "ra:hd:lastFaction", FIN_KEY = "ra:hd:finishers";
const LINE: Record<string, string> = {
  ashigaru: "Hits and braces in one motion. The safest first run.", ronin: "The strongest of all. Huge cuts, and nobody to patch the wounds.",
  samurai: "Marks an enemy, so every hit after lands harder.", bushi: "Block and healing together. Outlasts anything early on.",
  warrior: "The biggest numbers in the hive, paid for in blood.", shogun: "Grows stronger all fight long, and every card with it.",
  buke: "Poison works while you hide behind Block.", kenshi: "Many small cuts. Strength counts on every one.",
  wokou: "Loots REBEL with every plunder. Richer runs, if you live.", sohei: "Carries healing in his deck. One life goes further.", yamabushi: "Stuns. A stunned enemy loses its whole turn.",
};
const css = `
#rebel-support{display:none!important}
.hp{position:fixed;inset:0;z-index:50;background:#000;color:#f7f1e8;overflow:hidden;font:500 16px/1.45 ${TEXT}}.hp button{font:inherit;color:inherit;cursor:pointer}.hp h1{font:800 clamp(40px,5.4vw,72px)/1 ${TITLE};margin:0}
.hp-sh{position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,transparent 40%,rgba(4,2,6,.82) 78%),linear-gradient(transparent 62%,rgba(4,2,6,.95))}
.hp-b{border:1px solid rgba(255,255,255,.24);background:rgba(10,7,12,.72);border-radius:10px;min-height:44px;padding:0 16px;font-weight:700}
.hp-r{position:absolute;right:34px;top:20px;bottom:142px;width:min(500px,42vw);display:flex;flex-direction:column;justify-content:center;gap:14px}.hp-r>p{margin:0;font-size:18px}
.hp-c{display:flex;gap:16px;padding:10px 0 4px 10px}.hp-c>div{font-size:14px;opacity:.85}
.hp-fin>b{font:800 18px/1.2 ${TITLE};color:#ff9d8f}.hp-fin>div{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin-top:8px}.hp-fin button{position:relative;padding:0;border:2px solid rgba(255,255,255,.22);border-radius:11px;overflow:hidden;background:#1d0b0d;height:84px}.hp-fin img{width:100%;height:100%;object-fit:cover;display:block;opacity:.75}.hp-fin span{position:absolute;inset:auto 0 0;padding:16px 5px 5px;font-weight:800;font-size:14px;line-height:1.15;background:linear-gradient(transparent,rgba(12,3,5,.95) 60%)}.hp-fin button[aria-checked=true]{border-color:#ff4b3a;box-shadow:0 0 20px rgba(255,75,58,.6)}.hp-fin button[aria-checked=true] img{opacity:1}
.hp-ro{padding:9px 13px;border-left:4px solid #ff5a50;background:rgba(120,14,18,.42);border-radius:0 10px 10px 0;font-size:15.5px}
.hp-go{border:0;border-radius:13px;min-height:66px;padding:0 26px;background:linear-gradient(#ffd77a,#e09a1c);color:#1b1204!important;font:800 24px/1.1 ${TITLE}!important;box-shadow:0 8px 28px rgba(0,0,0,.6)}.hp-go:disabled{filter:grayscale(.8) brightness(.7)}
.hp-own{border:1px solid #ffd77a;background:rgba(255,215,122,.12);color:#ffd77a!important;border-radius:12px;min-height:50px;padding:0 20px;font-weight:800}.hp-two{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.hp-l{position:absolute;left:0;right:0;bottom:0;display:flex;gap:9px;justify-content:center;padding:10px 18px calc(14px + env(safe-area-inset-bottom));overflow-x:auto;scrollbar-width:none}
.hp-f{position:relative;flex:0 0 auto;width:92px;padding:0 0 6px;border-radius:12px;overflow:hidden;border:2px solid rgba(255,255,255,.18);background:#17121b;font-size:13.5px!important;font-weight:700!important}.hp-f span{display:block;height:80px;background:radial-gradient(circle at 50% 90%,#4a3a4c,#17121b)}.hp-f img{width:100%;height:100%;object-fit:contain;object-position:bottom;display:block}.hp-f.th img{object-fit:cover;object-position:top}.hp-f[aria-pressed=true]{border-color:#ffd77a;box-shadow:0 0 22px rgba(255,215,122,.45)}.hp-f mark{position:absolute;top:0;left:0;right:0;background:#c81e1e;color:#fff;font-size:11.5px;line-height:1.6;z-index:1}.hp-f.ro{border-color:#ff5a50}
@media(max-width:760px),(max-aspect-ratio:1/1){.hp-sh{background:linear-gradient(transparent 34%,rgba(4,2,6,.93) 66%)}.hp-r{left:14px;right:14px;top:auto;width:auto;bottom:138px;gap:9px}.hp-r>p{font-size:15.5px}.hp h1{font-size:38px}.hp-c{gap:12px}.hp-fin button{height:62px}.hp-fin>b{font-size:16px}.hp-fin span{font-size:12.5px}.hp-l{justify-content:flex-start}.hp-f{width:80px}.hp-f span{height:66px}.hp-go{min-height:58px;font-size:20px!important;flex:1 0 100%}}
@media(max-height:800px) and (min-aspect-ratio:1/1){.hp-r{gap:9px;bottom:122px;top:12px}.hp h1{font-size:44px}.hp-c .hc{--w:112px!important}.hp-fin button{height:62px}.hp-go{min-height:52px;font-size:20px!important}.hp-f{width:80px}.hp-f span{height:62px}}
@media(max-height:690px) and (min-aspect-ratio:1/1){.hp-c{display:none}}
`;

export default function FactionPicker({ onConfirm, onCancel, cost }: Props) {
  const [sel, setSel] = useState<string>(() => { try { return localStorage.getItem(LAST_KEY) || "samurai"; } catch { return "samurai"; } });
  const [busy, setBusy] = useState(false), [mine, setMine] = useState(false), [tall, setTall] = useState(false);
  const { own, keepOwn, arrived, chooseOwn } = useOwnRebels();
  useEffect(() => { const u = () => setTall(window.innerWidth < 760 || window.innerWidth < window.innerHeight); u(); window.addEventListener("resize", u); return () => window.removeEventListener("resize", u); }, []);
  useEffect(() => { if (arrived) setSel(arrived.f); }, [arrived]);
  const f = DESCENT_FACTIONS.find((x) => x.id === sel) || DESCENT_FACTIONS[0], card = FACTION_CARDS[f.id], me = own[f.id as FactionId] || null, w = tall ? 104 : 148;
  const [fins, setFins] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem(FIN_KEY) || "{}"); } catch { return {}; } });
  const moves = finishersFor(f.id), fin = moves.find((x) => x.id === fins[f.id]) || moves[0];
  const pickFin = (id: string) => { const n = { ...fins, [f.id]: id }; setFins(n); try { localStorage.setItem(FIN_KEY, JSON.stringify(n)); } catch { /* */ } };
  const go = () => { if (busy || mine) return; setBusy(true); try { localStorage.setItem(LAST_KEY, f.id); } catch { /* */ } onConfirm(f.id, me ? { token: me.token, body: me.body, sword: me.sword } : null, fin.id); };
  useEffect(() => {
    if (mine) return;
    const onKey = (e: KeyboardEvent) => { const i = DESCENT_FACTIONS.findIndex((x) => x.id === sel), n = DESCENT_FACTIONS.length; if (e.key === "ArrowRight") setSel(DESCENT_FACTIONS[(i + 1) % n].id); if (e.key === "ArrowLeft") setSel(DESCENT_FACTIONS[(i - 1 + n) % n].id); if (e.key === "Enter" && (e.target as HTMLElement)?.tagName !== "BUTTON") go(); if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="hp"><style dangerouslySetInnerHTML={{ __html: CARD_CSS + css }} />
      <ChampionPreview factionId={f.id} own={me} x={tall ? 0 : 0.95} y={tall ? 0.45 : 0} />
      <div className="hp-sh" />
      <div style={{ position: "absolute", left: 18, top: 16, zIndex: 5 }}><GameLobby to={onCancel} /></div>
      <div className="hp-r">
        <h1>{me ? `Rebel #${me.token}` : f.name}</h1>
        <p>{me ? `${f.name}. ` : ""}{LINE[f.id]}</p>
        {f.id === "ronin" && <div className="hp-ro"><b>No master, so nobody heals the Ronin.</b> No rest, no Mend, no healing cards. Only cutting down an enemy gives health back.</div>}
        <div className="hp-c">{card && <CardFace c={card} w={w} />}{!tall && FACTION_POOL[f.id]?.[0] && <CardFace c={FACTION_POOL[f.id][0]} w={w} />}<div>{tall ? `You start with 2 × ${card?.name}, 5 Strikes, 4 Guards and a Focus.` : `You start with 2 × ${card?.name}, 5 Strikes, 4 Guards and a Focus. ${FACTION_POOL[f.id]?.map((c) => c.name).join(" and ")} can turn up on the way, only for ${f.name}.`}</div></div>
        <div className="hp-fin"><b>Your finisher, once per run</b><div role="radiogroup" aria-label="Your finisher">{moves.map((x) => <button key={x.id} type="button" role="radio" aria-checked={x.id === fin.id} onClick={() => pickFin(x.id)}><img src={`/descent/fin/${x.id}.webp`} alt="" /><span>{x.name}</span></button>)}</div></div>
        <div className="hp-two"><button type="button" className="hp-go" onClick={go} disabled={busy}>{busy ? "Into the hive…" : `Descend${cost ? `, ${cost} REBEL` : ""}`}</button>
          <button type="button" className="hp-own" onClick={() => setMine(true)}>Bring your own Rebel</button>{me && <button type="button" className="hp-b" onClick={() => { const o = { ...own }; delete o[f.id as FactionId]; keepOwn(o); }}>Send him home</button>}</div>
      </div>
      <div className="hp-l">{DESCENT_FACTIONS.map((x) => { const o = own[x.id as FactionId]; return (
        <button key={x.id} type="button" className={`hp-f${o?.thumb ? " th" : ""}${x.id === "ronin" ? " ro" : ""}`} aria-pressed={x.id === f.id} onClick={() => setSel(x.id)}>{x.id === "ronin" && <mark>Strongest</mark>}<span><img src={o?.thumb || `/descent/portraits/${x.id}.png`} alt="" /></span>{o ? `#${o.token}` : x.name}</button>); })}</div>
      {mine && <MyRebels go="Take him down the hive" onClose={() => setMine(false)} onPick={chooseOwn} powers={(id) => [FACTION_CARDS[id], ...(FACTION_POOL[id] || [])].filter(Boolean).map((c) => c.name).join(", ")} />}
    </div>
  );
}
