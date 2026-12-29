// components/HiveDescent/HiveDescent.tsx
// Hive Descent v2 — lobby → faction pick → turn-based 3D descent → result. Daily seed: everyone fights the same hive today.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GoBack, MainMenu } from "../arena/GameNav";
import dynamic from "next/dynamic";
import { usePoints } from "../../lib/usePoints";
import { loadProfile, getEffectivePlayerId } from "../../lib/profile";
import { pointsConfig as defaultPointsConfig } from "../../lib/pointsConfig";
import { DESCENT_DEFAULT_COST, DESCENT_TOTAL_FLOORS, DESCENT_FACTIONS, DESCENT_DEATH_PENALTY, todaySeed } from "../../lib/descentConfig";
import { DESCENT_LEVELS, descentLevel, floorPrize, type DescentLevelId } from "../../lib/descentLevels";
import { BIOMES } from "./biomes";
import { newRun, rarityForRun, totalPossibleRebel, type Run } from "./descentEngine";
import GameBoards, { recordBoardRun } from "../GameBoards";
import PlayerBar from "../arena/PlayerBar";
import { GameLegends } from "../arena/Legends";
import { TEXT, TITLE } from "./CardFace";
import { GLORY, SORROW } from "../arena/celebrate";
import type { DescentOwn } from "./FactionPicker";

const ChampionPreview = dynamic(() => import("./ChampionPreview"), { ssr: false });
const FactionPicker = dynamic(() => import("./FactionPicker"), { ssr: false });
const DescentBattle = dynamic(() => import("./DescentBattle"), { ssr: false });

type RunState = "lobby" | "picking" | "running" | "result";
const FONT = TITLE;
const BEST_KEY = "ra:descent:best";

type Best = { seed: string; floor: number; banked: number; faction: string; victory: boolean };
function loadBest(): Best | null { try { const v = localStorage.getItem(BEST_KEY); return v ? JSON.parse(v) : null; } catch { return null; } }

const HiveDescent: React.FC = () => {
  const [pid, setPid] = useState<string>("guest");
  useEffect(() => {
    const u = () => { try { setPid(getEffectivePlayerId(loadProfile()) || "guest"); } catch { setPid("guest"); } };
    u(); window.addEventListener("ra:identity-changed", u); return () => window.removeEventListener("ra:identity-changed", u);
  }, []);
  const pts = usePoints(pid), { balance, spend, earn, refresh, runOf } = pts;

  const [cfg, setCfg] = useState<any>(defaultPointsConfig);
  useEffect(() => { (async () => { try { const r = await fetch("/api/config", { cache: "no-store" }); const j = await r.json().catch(() => null); if (r.ok && j?.pointsConfig) setCfg((p: any) => ({ ...p, ...j.pointsConfig })); } catch {} })(); }, []);
  const cost = Number(cfg?.descentCost ?? DESCENT_DEFAULT_COST);

  const [runState, setRunState] = useState<RunState>("lobby");
  const [run, setRun] = useState<Run | null>(null);
  const [best, setBest] = useState<Best | null>(null);
  const [starting, setStarting] = useState(false);
  const [err, setErr] = useState("");
  const [tall, setTall] = useState(false);
  useEffect(() => { const u = () => setTall(window.innerWidth < 760 || window.innerWidth < window.innerHeight); u(); window.addEventListener("resize", u); return () => window.removeEventListener("resize", u); }, []);
  const seed = useMemo(() => todaySeed(), []);
  useEffect(() => { setBest(loadBest()); }, []);

  const [level, setLevelId] = useState<DescentLevelId>("veteran"), L = descentLevel(level);
  useEffect(() => { try { setLevelId(descentLevel(localStorage.getItem("ra:hd:level")).id); } catch {} }, []);
  const setLevel = (id: DescentLevelId) => { setLevelId(id); try { localStorage.setItem("ra:hd:level", id); } catch {} };
  const canStart = balance >= cost && !starting;

  const [own, setOwn] = useState<DescentOwn | null>(null);   // your forged Rebel, in the champion's place: looks and sword only
  async function handleConfirmFaction(id: string, mine: DescentOwn | null, finisher: string) {
    if (!canStart) return;
    setOwn(mine); setStarting(true); setErr("");
    const s = await spend(cost, "descent", level);
    if (!s?.ok) { setStarting(false); setErr("The entry could not be paid. Check your REBEL and try again."); setRunState("lobby"); return; }
    setRun(newRun(seed, id, finisher, level)); setRunState("running"); setStarting(false);
  }

  // ── finish (once per run)
  const finishedRef = useRef<string | null>(null);
  const finishRun = useCallback(async (r: Run) => {
    const key = `${r.seed}-${r.startedAt}`; if (finishedRef.current === key) return; finishedRef.current = key;
    const banked = Math.max(0, Math.round(r.banked));
    if (banked > 0) { try { await earn(banked, "descent"); } catch {} }
    const prof = loadProfile();
    const pname = (prof?.discordName || prof?.name || "guest").trim() || "guest";
    const rarity = rarityForRun(r);
    try {
      await recordBoardRun({ game: "descent", playerId: pid, playerName: pname, runId: runOf("descent"), stats: { floor: r.maxFloorReached, victory: r.phase === "victory", kills: r.kills } });
      await fetch("/api/wins/add", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ts: Date.now(), game: "descent", runId: runOf("descent"), playerId: pid, playerName: pname, rarity, pointsAwarded: banked, survivors: r.maxFloorReached, prize: null }) });
    } catch {}
    try {
      const prev = loadBest();
      if (!prev || prev.seed !== r.seed || r.maxFloorReached > prev.floor || (r.maxFloorReached === prev.floor && banked > prev.banked)) {
        const b: Best = { seed: r.seed, floor: r.maxFloorReached, banked, faction: r.factionId, victory: r.phase === "victory" }; localStorage.setItem(BEST_KEY, JSON.stringify(b)); setBest(b);
      }
    } catch {}
    window.dispatchEvent(new Event("ra:leaderboards-refresh"));
    await refresh().catch(() => {});
  }, [earn, pid, refresh, runOf]);

  const onRun = useCallback((r: Run) => {
    setRun(r);
    if (r.phase === "dead" || r.phase === "victory" || r.phase === "cashout") { setRunState("result"); void finishRun(r); }
  }, [finishRun]);

  function handleAbandon() {
    if (run && runState === "running" && run.unbanked > 0) {
      // abandoning mid-run counts as death: keep the death share
      const r: Run = { ...run, phase: "dead", banked: Math.floor(run.unbanked * DESCENT_DEATH_PENALTY) }; setRun(r); setRunState("result"); void finishRun(r); return;
    }
    setRunState("lobby"); setRun(null);
  }

  // ===================== RUNNING =====================
  if (runState === "running" && run) return <><Style /><DescentBattle run={run} own={own} onRun={onRun} onAbandon={handleAbandon} /></>;

  // ===================== PICKING =====================
  if (runState === "picking") return <><Style /><FactionPicker onConfirm={handleConfirmFaction} onCancel={() => setRunState("lobby")} cost={cost} /></>;

  // ===================== RESULT =====================
  if (runState === "result" && run) {
    const victory = run.phase === "victory", cashed = run.phase === "cashout", who = own ? `Rebel #${own.token}` : run.faction.name;
    const stats: [string, string][] = [["Level", descentLevel(run.level).name], ["Floor", String(run.maxFloorReached)], ["Enemies down", String(run.kills)], ["Cards played", String(run.cardsPlayed)], ["Turns", String(run.turns)]];
    return (
      <div className="hd" style={{ ["--c" as any]: victory ? "#ffd76b" : cashed ? "#7df0b0" : "#ff7a6b" }}><Style />
        <div className="hd-end"><div className="hd-him"><ChampionPreview factionId={run.factionId} own={own} moves={victory || cashed ? GLORY : SORROW} x={tall ? 0 : 1.05} y={tall ? 0.42 : 0} /></div><div className="hd-res">
          <h1>{victory ? "The Queen falls" : cashed ? "You escaped the hive" : "The hive claims you"}</h1>
          <p>{victory ? `Ten floors, and ${who} walks out.` : cashed ? `${who} left with the loot after floor ${run.floor}.` : `${who} fell on floor ${run.floor}. Half of what you found went with it.`}</p>
          <div className="hd-won">+{run.banked} REBEL</div>
          <dl>{stats.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>
          {run.relics.length > 0 && <p style={{ fontSize: 16 }}>Relics: {run.relics.map((x) => x.name).join(", ")}</p>}
          <div className="hd-two"><button type="button" className="hd-go" disabled={!canStart} onClick={() => { setRun(null); setRunState("picking"); }}>Descend again, {cost} REBEL</button></div><div style={{ display: "grid", placeItems: "center", marginTop: 12 }}><GoBack lobby={() => { setRunState("lobby"); setRun(null); }} /></div>
          <div style={{ width: "100%", maxWidth: 560, margin: "34px auto 0", textAlign: "left" }}><GameBoards game="descent" playerId={pid} accent="#ffd76b" font={TEXT} compact /></div>
        </div></div>
      </div>
    );
  }

  // ===================== LOBBY =====================
  const steps: [string, string][] = [
    ["Fight with cards", "Draw 5 a turn, spend 3 energy. Strike hits, Power Up blocks, and your faction's own card does what nobody else can."],
    ["See it coming", "Every enemy shows its next move. Block when it is big, hit when it is not."],
    ["One life", "Your health is not refilled between floors. What you lose on floor 1 is gone on floor 10."],
    ["Get out, or go deeper", "Escape after floor 3, 6 or 9 and keep everything. Fall, and you keep half."],
  ];
  return (
    <div className="hd"><Style />
      <div className="hd-hero">
        <div className="hd-top"><MainMenu /><span style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}><a href="#boards" className="hd-lb">Leaderboards</a><PlayerBar pts={pts} /></span></div>
        <div className="hd-say">
          <h1>The Hive Descent</h1>
          <p>Ten floors, one life. Build your deck on the way down, and get your REBEL out before the hive takes it back.</p>
          <div className="hd-lv" role="radiogroup" aria-label="Level">{DESCENT_LEVELS.map((x) => <button key={x.id} type="button" role="radio" aria-checked={x.id === level} onClick={() => setLevel(x.id)} style={{ ["--c" as any]: x.color }}><b>{x.name}</b><span>{x.tag}</span><i>up to {totalPossibleRebel(x.id).toLocaleString()}</i></button>)}</div>
          <p className="lt">{L.text}</p>
          <button type="button" className="hd-go" onClick={() => canStart && setRunState("picking")} disabled={!canStart}>Descend, {cost} REBEL</button>
          {!canStart && !starting && <p className="bad">You need {cost} REBEL. You have {balance || 0}.</p>}{err && <p className="bad" role="alert">{err}</p>}
          <p className="sm">{level === "recruit" ? "For learning: the Queen and the deepest floor do not count for the boards here. " : ""}Today everyone meets the same floors.{best && best.seed === seed ? ` Your best today: floor ${best.floor}, ${best.banked} REBEL.` : ""}</p>
        </div>
      </div>
      <div className="hd-w"><div className="hd-steps">{steps.map(([a, b]) => <div key={a}><b>{a}</b><p>{b}</p></div>)}</div>
        <h2>The way down, {L.name}</h2>
        <div className="hd-way">{BIOMES.map((b) => { const boss = b.kind !== "combat", exit = [3, 6, 9].includes(b.floor); return (
          <div key={b.floor} style={{ background: `linear-gradient(170deg, ${b.particleColor}33, ${b.skyBottom} 70%)`, borderColor: boss ? b.particleColor : undefined }}><b>{b.floor}</b><span>{b.name === b.name.toUpperCase() ? "The Corrupted Queen" : b.name}</span><i>+{floorPrize(L, b.floor, b.rebelReward)}</i>{(boss || exit) && <em className={boss ? "x" : ""}>{b.kind === "final_boss" ? "Queen" : boss ? "Boss" : "Way out"}</em>}</div>); })}</div>
      </div>
      <div id="boards" style={{ maxWidth: 1240, margin: "0 auto", padding: "0 14px" }}><GameLegends game="descent" title="Hall of the Deep" art="/descent/lobby-hero.jpg" families={["descent"]} /></div>
      <div style={{ textAlign: "center", padding: "36px 16px 30px", fontSize: 13, opacity: 0.5 }}>© 2026 Rebel Ants Playground</div>
    </div>
  );
};

const css = `
.hd{min-height:100vh;background:#07050a;color:#f7f1e8;font:500 17px/1.5 ${TEXT};overflow-x:hidden}.hd h1,.hd h2{font-family:${TITLE};font-weight:800;margin:0;text-wrap:balance}.hd p{margin:0}.hd a{color:inherit;text-decoration:none}
.hd-hero{position:relative;min-height:min(100vh,820px);display:flex;flex-direction:column;background:linear-gradient(90deg,rgba(7,5,10,0) 38%,rgba(7,5,10,.86) 64%),linear-gradient(transparent 70%,#07050a),url(/descent/lobby-hero.jpg) 30% 40%/cover}
.hd-lb{padding:11px 17px;border-radius:11px;border:1px solid rgba(255,255,255,.28);background:rgba(10,8,13,.7)}.hd-top{display:flex;align-items:center;gap:12px;justify-content:space-between;padding:18px 24px;font-weight:700}@media(max-width:820px){.hd-top{flex-wrap:wrap;padding:14px 14px 6px!important;gap:10px}.hd-top>span{display:contents!important}.hd-top .hd-lb{order:3;margin-left:auto}}.hd-top b{font:800 20px/1 ${TITLE};color:#ffd76b}
.hd-say{margin:auto 5vw auto auto;width:min(520px,46vw);display:grid;gap:18px;justify-items:start}.hd-say h1{font-size:clamp(46px,6.6vw,92px);line-height:.98}.hd-say p{font-size:20px}.hd-say .sm{font-size:16px;opacity:.75}.hd-say .bad{color:#ff9d8f;font-size:17px}
.hd-lv{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;width:100%}.hd-lv button{font:inherit;color:inherit;cursor:pointer;text-align:left;padding:10px 11px;border-radius:12px;border:2px solid rgba(255,255,255,.2);background:rgba(12,8,14,.75);display:grid;gap:1px}.hd-lv b{font:800 19px/1.15 ${TITLE};color:var(--c)}.hd-lv span{font-size:14px;opacity:.85}.hd-lv i{font-style:normal;font-size:14px;font-weight:700;color:#ffd76b}.hd-lv button[aria-checked=true]{border-color:var(--c);box-shadow:0 0 20px color-mix(in srgb,var(--c) 50%,transparent);background:color-mix(in srgb,var(--c) 16%,#0c080e)}.hd-say .lt{font-size:17px;margin-top:-8px}
.hd-go{border:0;border-radius:14px;min-height:70px;padding:0 34px;background:linear-gradient(#ffd77a,#e09a1c);color:#1b1204;font:800 26px/1.1 ${TITLE};cursor:pointer;box-shadow:0 10px 34px rgba(0,0,0,.6)}.hd-go:disabled{filter:grayscale(.8) brightness(.6);cursor:default}.hd-go:not(:disabled):hover{filter:brightness(1.08)}
.hd-b{border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.07);color:inherit;border-radius:12px;min-height:56px;padding:0 24px;font:700 17px/1 ${TEXT};cursor:pointer}.hd-two{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:28px}
.hd-w{max-width:1120px;margin:0 auto;padding:24px 20px 46px}.hd-w h2{font-size:34px;margin:48px 0 18px}.hd-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:26px}.hd-steps b{font:800 23px/1.2 ${TITLE};color:#ffd76b}.hd-steps p{margin-top:6px;opacity:.88}
.hd-way{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px 10px}.hd-way>div{position:relative;border:2px solid rgba(255,255,255,.12);border-radius:13px;padding:13px;min-height:122px;display:flex;flex-direction:column}.hd-way b{font:800 32px/1 ${TITLE}}.hd-way span{margin-top:6px;font-weight:700;line-height:1.25;flex:1}.hd-way i{font-style:normal;color:#ffd76b;font-weight:800}.hd-way em{position:absolute;top:12px;right:12px;font-style:normal;font-size:14px;font-weight:800;color:#7df0b0}.hd-way em.x{color:#ff9d8f}
.hd-end{position:relative;min-height:100vh}.hd-him{position:fixed;inset:0}.hd-him:after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent 34%,rgba(7,5,10,.88) 66%)}.hd-res{position:relative;min-height:100vh;margin-left:46%;display:grid;align-content:center;justify-items:center;text-align:center;padding:40px 24px}.hd-end h1{font-size:clamp(42px,5.6vw,80px);line-height:1;color:var(--c)}.hd-res>p{font-size:20px;margin-top:16px}.hd-won{font:800 clamp(38px,6vw,64px)/1 ${TITLE};color:#ffd76b;margin:26px 0 12px}
.hd-end dl{display:flex;flex-wrap:wrap;gap:12px 38px;justify-content:center;margin:12px 0}.hd-end dt{font-size:16px;opacity:.75}.hd-end dd{margin:0;font:800 30px/1.1 ${TITLE}}
@media(max-width:760px),(max-aspect-ratio:1/1){.hd-him:after{background:linear-gradient(transparent 26%,rgba(7,5,10,.92) 56%)}.hd-res{margin-left:0;padding:42vh 18px 30px;align-content:start}.hd-hero{background:linear-gradient(transparent 26%,rgba(7,5,10,.9) 58%,#07050a),url(/descent/lobby-hero.jpg) 41% 20%/auto 118%}.hd-lv{grid-template-columns:1fr 1fr}.hd-say{width:auto;margin:auto 18px 26px}.hd-say p{font-size:18px}.hd-go{width:100%}.hd-way{grid-template-columns:repeat(2,1fr)}}
`;
const Style = () => <><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@700;800&family=Zen+Kaku+Gothic+New:wght@500;700;900&display=swap" /><style dangerouslySetInnerHTML={{ __html: css }} /></>;

export default HiveDescent;
