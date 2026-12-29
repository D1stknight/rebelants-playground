// components/AntTunnel/TunnelGame.tsx — the start page (fighter, place and maze, all on one screen), the run and the result. The entry costs REBEL;
// what you collect counts as points for the boards, and the points pay REBEL (tunnelPointsPerRebel points for one, at most tunnelTopPrize).
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePoints } from "../../lib/usePoints";
import { loadProfile, getEffectivePlayerId } from "../../lib/profile";
import { pointsConfig as defaultPointsConfig } from "../../lib/pointsConfig";
import { FACTION_PAINT, GP_POWER } from "../../lib/rgpConfig";
import { DESCENT_FACTIONS } from "../../lib/descentConfig";
import type { FactionId } from "../../lib/factionWarsSoloRules";
import { back, START_CSS, Stand } from "../BountyHunters/BountyHunters";
import MyRebels from "../arena/MyRebels";
import PlayerBar from "../arena/PlayerBar";
import { GameLegends } from "../arena/Legends";
import { useOwnRebels } from "../useOwnRebels";
import { TITLE, TEXT } from "../HiveDescent/CardFace";
import { MAZES } from "./mazes";
import { PLACES, type Cfg, type End, type PlaceId } from "./sim";
import { drawMaze, TONE } from "./TunnelPlay";

// If the game chunk fails to load (stale page after a new build), reload once instead of showing a blank page.
function retryChunk(e: any): never { try { const key = "ra:at:chunkRetry", last = Number(sessionStorage.getItem(key) || 0); if (Date.now() - last > 30000) { sessionStorage.setItem(key, String(Date.now())); const u = new URL(location.href); u.searchParams.set("r", String(Date.now())); location.replace(u.toString()); } } catch { /* */ } throw e; }
const TunnelPlay = dynamic(() => import("./TunnelPlay").catch(retryChunk), { ssr: false, loading: () => <div style={{ position: "fixed", inset: 0, background: "#07060a" }} /> });
type Champ = { layoutIndex: number; layoutName: string; topScores: { playerName: string; score: number }[]; fastestClears: { playerName: string; clearTimeMs: number }[] };
const get = (k: string, d: string) => { try { return localStorage.getItem(k) || d; } catch { return d; } }, put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* */ } };
const MAZE_NAMES = MAZES.map((m) => m.name);
const IDS = Object.keys(PLACES) as PlaceId[], pic = (p: PlaceId) => `/tunnel/p_${p}.webp`, secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`, KEY = "ra:tunnel:faction";

const CSS = `.bq .pl{display:flex;gap:8px;min-width:0;flex:1 1 auto;max-width:1120px}.bq .pl .t{width:auto;flex:1 1 0;min-width:0;padding:8px 9px!important}.bq .pl .t b{font-size:16px}.bq .pl .t::before{background:linear-gradient(transparent 42%,rgba(6,4,9,.88) 90%)}.bq .bt.an{height:176px;grid-template-rows:1fr;padding-top:0}.bq .nm.an{bottom:192px}.bq .nm.an p b{color:var(--k)}.bq .sa canvas:first-of-type{}
.bq>.an-st>canvas{height:calc(100% - 262px)}.bq .mz{border-radius:12px;overflow:hidden;border:2px solid rgba(255,255,255,.2)!important;background:rgba(12,9,15,.62)!important;padding:0!important;width:100%;display:block}.bq .mz canvas{position:static!important;display:block;width:100%!important;height:auto!important;-webkit-mask:none!important;mask:none!important;cursor:pointer}.bq .mz span{display:block;padding:8px 12px 10px}.bq .mz b{font:800 20px/1.1 ${TITLE};display:block}.bq .tw{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}.bq .tw .b{justify-content:center;padding:0 8px!important}.bq .tw .b[aria-pressed=true]{border-color:#ffd77a!important;color:#ffd77a!important}
.bq .gr{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-top:18px}.bq .gr .mz[aria-pressed=true]{border-color:#ffd77a!important}.bq .gr .mz b{font-size:15.5px}
@media(max-width:1180px) and (min-width:821px) and (min-height:561px){.bq .pl .t b{font-size:13.5px}.bq .pl .t{padding:7px!important}}
@media(max-height:720px) and (min-width:821px) and (min-height:561px){.bq .bt.an{height:142px}.bq .nm.an{bottom:152px}.bq .r .ky{display:none}.bq .mz canvas{max-height:150px;object-fit:contain}}
@media(max-width:820px),(max-height:560px){.bq .bt.an{height:auto}.bq .nm.an{bottom:0;margin-bottom:12px}.bq .pl{display:grid;grid-template-columns:repeat(5,1fr);flex:1 1 100%}.bq .pl .t{height:74px}.bq .pl .t b{font-size:11.5px}.bq .mz{display:grid;grid-template-columns:132px 1fr;align-items:center}.bq .gr .mz{display:block}}`;

/** a maze as a small map */
function MazeMap({ maze, place }: { maze: number | null; place: PlaceId }) { const c = useRef<HTMLCanvasElement>(null); useEffect(() => { drawMaze(c.current, maze === null ? new Set() : new Set(MAZES[maze].walls), place); if (maze === null) { const x = c.current?.getContext("2d"); if (x && c.current) { x.fillStyle = "#ffd77a"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = `800 96px ${TITLE}`; x.fillText("?", c.current.width / 2, c.current.height / 2 + 6); } } }, [maze, place]); return <canvas ref={c} width={330} height={210} />; }

export default function TunnelGame() {
  const [pid, setPid] = useState("guest"); useEffect(() => { const u = () => { try { setPid(getEffectivePlayerId(loadProfile()) || "guest"); } catch { setPid("guest"); } }; u(); window.addEventListener("ra:identity-changed", u); return () => window.removeEventListener("ra:identity-changed", u); }, []);
  const pts = usePoints(pid), { balance, spend, earn, refresh, runOf, totalEarnRoom } = pts as any, [cfg, setCfg] = useState<any>(defaultPointsConfig);
  useEffect(() => { void (async () => { try { const r = await fetch("/api/config", { cache: "no-store" }), j = await r.json().catch(() => null); if (r.ok && j?.pointsConfig) setCfg((p: any) => ({ ...p, ...j.pointsConfig })); } catch { /* */ } })(); }, []);
  const cost = Number(cfg.tunnelCost ?? 50), per = Math.max(1, Number(cfg.tunnelPointsPerRebel ?? 30)), cap = Number(cfg.tunnelTopPrize ?? 300);
  const rules: Cfg = useMemo(() => ({ seconds: Number(cfg.tunnelRunSeconds) || 60, crystals: Number(cfg.tunnelCrystalCount) || 8, sugars: Number(cfg.tunnelSugarCount ?? 18), crumbs: Number(cfg.tunnelCrumbCount ?? 95), breaks: Number(cfg.tunnelWallBreaks ?? 5), spiderMs: Number(cfg.tunnelSpiderSpeedMs) || 160, lives: Math.max(1, Number(cfg.tunnelLives) || 5), livesCap: Number(cfg.tunnelLivesCap) || 10, powerups: cfg.tunnelPowerups !== false, floorBonus: Number(cfg.tunnelFloorBonus ?? 25), floorTime: Number(cfg.tunnelFloorTimeBonus ?? 20), freeze: Number(cfg.tunnelPowFreeze ?? 2), claw: Number(cfg.tunnelPowClaw ?? 1), decoy: Number(cfg.tunnelPowDecoy ?? 1), rush: Number(cfg.tunnelPowRush ?? 1) }), [cfg]);
  const [phase, setPhase] = useState<"lobby" | "run" | "result">("lobby"), [go, setGo] = useState(0), [run, setRun] = useState(0), [ov, setOv] = useState<"" | "how" | "boards" | "rebels" | "mazes">("");
  const [faction, setFaction] = useState(() => { const f = get(KEY, "samurai"); return FACTION_PAINT[f] ? f : "samurai"; }), [place, setPlace] = useState<PlaceId>(() => { const p = get("ra:at:place", "colony") as PlaceId; return PLACES[p] ? p : "colony"; }), [maze, setMaze] = useState<number | null>(() => { const v = Number(get("ra:at:maze", "-1")); return v >= 0 && v < MAZES.length ? v : null; });
  useEffect(() => { put(KEY, faction); put("ra:at:place", place); put("ra:at:maze", String(maze ?? -1)); }, [faction, place, maze]);
  const { own, keepOwn, arrived, chooseOwn } = useOwnRebels(); useEffect(() => { if (arrived) setFaction(arrived.f); }, [arrived]); const me = own[faction as FactionId] || null, mine = useMemo(() => (me ? { token: me.token, body: me.body, sword: me.sword } : null), [me]);
  const [champs, setChamps] = useState<Champ[]>([]); const boards = useCallback(async () => { try { const r = await fetch(`/api/tunnel/leaderboard?playerId=${encodeURIComponent(pid)}`, { cache: "no-store" }), j = await r.json().catch(() => null); if (j?.ok) { setChamps(j.layoutChampions || []); } } catch { /* */ } }, [pid]); useEffect(() => { void boards(); }, [boards]);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [res, setRes] = useState<(End & { paid: number; note?: string }) | null>(null); const f = DESCENT_FACTIONS.find((x) => x.id === faction) || DESCENT_FACTIONS[0], poor = balance < cost, none = Number(totalEarnRoom || 0) < cost, top = maze !== null ? champs[maze]?.topScores?.[0] : null;

  async function start() {
    if (busy || poor) return; if (none) { setErr("No plays left today"); return; } setBusy(true); setErr(""); try { if (matchMedia("(pointer:coarse)").matches) { const el: any = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el, { navigationUI: "hide" })?.catch?.(() => {}); } } catch { /* */ }
    const s: any = await spend(cost, "tunnel"); setBusy(false); if (!s?.ok) { setErr("The entry fee could not be paid"); setPhase("lobby"); return; } try { window.scrollTo(0, 0); } catch { /* */ } setRun(maze ?? Math.floor(Math.random() * MAZES.length)); setGo((k) => k + 1); setPhase("run"); void refresh().catch(() => {});
  }
  const onEnd = useCallback(async (r: End) => {
    const paid = Math.min(cap, Math.floor(r.points / per)), runId = runOf("tunnel"); setRes({ ...r, paid }); setPhase("result"); try { if (document.fullscreenElement || (document as any).webkitFullscreenElement) (document.exitFullscreen || (document as any).webkitExitFullscreen)?.call(document); } catch { /* */ }
    try { const p = loadProfile(), name = (p?.discordName || p?.name || "guest").trim() || "guest"; await fetch("/api/tunnel/record", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ playerId: pid, runId, playerName: name, score: r.points, fullClear: r.floors > 0, clearTimeMs: r.clearMs || 0, crystalsCollected: r.crystals, layoutIndex: run, layoutName: MAZES[run].name }) }); } catch { /* the run counts even if the boards do not answer */ }
    if (paid > 0) { try { const e: any = await earn(paid, "tunnel"); if (!e?.ok) setRes({ ...r, paid, note: e?.error || "The prize could not be paid out" }); else if (Number(e.added ?? paid) !== paid) setRes({ ...r, paid: Number(e.added) }); } catch { setRes({ ...r, paid, note: "The prize could not be paid out" }); } } await refresh().catch(() => {}); void boards();
  }, [cap, per, pid, run, runOf, earn, refresh, boards]);

  if (phase === "run") return <TunnelPlay key={go} cfg={rules} maze={run} place={place} faction={faction} own={mine} image={pic(place)} per={per} cap={cap} onEnd={onEnd} />;
  const vars = { ["--c" as any]: FACTION_PAINT[faction].paint, ["--k" as any]: TONE[place][1] } as React.CSSProperties, style = <style dangerouslySetInnerHTML={{ __html: START_CSS + CSS }} />;
  if (phase === "result" && res) return <div className="bq" style={vars}>{style}<div className="rs"><Stand faction={faction} style="blade" own={mine} />
    <div className="q"><div style={{ color: TONE[place][1], fontSize: 19, fontWeight: 700 }}>{MAZES[run].name}, {PLACES[place].name}</div><h2 style={{ color: res.floors ? "#ffd77a" : "#fff", fontSize: "clamp(42px,5.2vw,78px)" }}>{res.floors ? `${res.floors} ${res.floors === 1 ? "floor" : "floors"} cleared` : res.caught ? "They got you" : "Time is up"}</h2>
      <dl><dt>You won</dt><dd style={{ color: res.paid > cost ? "#8ff07a" : undefined }}>{res.paid.toLocaleString()} REBEL{res.paid >= cap ? ", the most a run pays" : ""}</dd><dt>Entry was</dt><dd>{cost} REBEL</dd><dt>Points</dt><dd>{res.points.toLocaleString()}</dd><dt>Crystals</dt><dd>{res.crystals}</dd><dt>Creatures killed</dt><dd>{res.kills}</dd>{res.clearMs !== null && <><dt>First floor in</dt><dd>{secs(res.clearMs)}</dd></>}</dl>{res.note && <p style={{ color: "#ff9d8f" }}>{res.note}</p>}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><button type="button" className="go" style={{ minHeight: 74 }} onClick={() => void start()} disabled={busy || poor || none}>Go in again<small>{none ? "No plays left today" : poor ? `You need ${cost} REBEL` : `${cost} REBEL`}</small></button><button type="button" className="b" style={{ minHeight: 74 }} onClick={() => setPhase("lobby")}>Change fighter or tunnel</button></div>{err && <p style={{ color: "#ff9d8f" }}>{err}</p>}</div></div></div>;

  return (
    <div className="bq" style={{ ...vars, ...back("/tunnel/bg.webp") }}>{style}
      <div className="top"><a href="/" className="b" style={{ color: "inherit", textDecoration: "none" }}>Playground</a><h1>Ant Tunnel</h1><i /><button type="button" className="b" onClick={() => setOv("how")}>How to play</button><button type="button" className="b" onClick={() => setOv("boards")}>Leaderboards</button><PlayerBar pts={pts} /></div>
      <Stand faction={faction} style="blade" own={mine} />
      <div className="l"><h3>Your fighter</h3><div className="fs">{DESCENT_FACTIONS.map((x) => { const o = own[x.id as FactionId]; return <button key={x.id} type="button" className={`f${o?.thumb ? " th" : ""}`} aria-pressed={x.id === faction} onClick={() => setFaction(x.id)}>{x.id === "ronin" && <mark>Strongest</mark>}<span><img src={o?.thumb || `/descent/portraits/${x.id}.png`} alt="" /></span>{o ? `#${o.token}` : x.name}</button>; })}</div>
        <button type="button" className="b own" onClick={() => setOv("rebels")}>Bring your own Rebel</button>{me && <button type="button" className="b" style={{ marginTop: 7, width: "100%", justifyContent: "center" }} onClick={() => { const o = { ...own }; delete o[faction as FactionId]; keepOwn(o); }}>Send #{me.token} home</button>}
        {faction === "ronin" ? <div className="ro"><b>One blow kills anything, but hearts do not heal him.</b> He starts with 3 more, and his kills count double.</div> : <div className="ds">Power: <b>{GP_POWER[faction].name}</b>. It kills everything near him and freezes the rest.</div>}</div>
      <div className="r"><h3>Your tunnel</h3><button type="button" className="mz" onClick={() => setOv("mazes")}><MazeMap maze={maze} place={place} /><span><b>{maze === null ? "Surprise me" : MAZES[maze].name}</b>{maze === null ? `One of ${MAZES.length} tunnels` : top ? `Best: ${top.playerName}, ${top.score.toLocaleString()}` : "Nobody has a score here yet"}</span></button>
        <div className="tw"><button type="button" className="b" aria-pressed={maze === null} onClick={() => setMaze(null)}>Surprise me</button><button type="button" className="b" aria-pressed={maze !== null} onClick={() => setOv("mazes")}>Choose</button></div>
        <div className="ky"><kbd>ARROWS</kbd><span>run</span><kbd>SPACE</kbd><span>strike, or break a wall</span><kbd>Q</kbd><span>power, when it is full</span></div></div>
      <div className="nm an"><h2>{me ? `Rebel #${me.token}` : f.name}</h2><p><b>{PLACES[place].name}.</b> {PLACES[place].say}</p></div>
      <div className="bt an"><div className="ts"><div className="pl">{IDS.map((p) => <button key={p} type="button" className="t" aria-pressed={p === place} onClick={() => setPlace(p)} style={{ ["--k" as any]: TONE[p][1], backgroundImage: `url(${pic(p)})` }}><b>{PLACES[p].name.replace("The ", "")}</b></button>)}</div>
        <button type="button" className="go" onClick={() => void start()} disabled={busy || poor || none}>{busy ? "Going in…" : "Go in"}<small>{err || (poor ? `You need ${cost} REBEL` : none ? "No plays left today" : `${cost} REBEL, win up to ${cap}`)}</small></button></div></div>
      {ov === "rebels" && <MyRebels go="Send him in" onClose={() => setOv("")} onPick={async (t) => { const e = await chooseOwn(t); if (!e) setOv(""); return e; }} powers={(id) => GP_POWER[id]?.name || ""} />}
      {ov === "mazes" && <div className="ov"><div className="in" style={{ maxWidth: 1180 }}><div style={{ display: "flex", gap: 14, alignItems: "center" }}><h2 style={{ flex: 1 }}>{MAZES.length} tunnels</h2><button type="button" className="b" onClick={() => setOv("")}>Close</button></div><div className="gr">{MAZES.map((m, i) => <button key={i} type="button" className="mz" aria-pressed={i === maze} onClick={() => { setMaze(i); setOv(""); }}><MazeMap maze={i} place={place} /><span><b>{i + 1}. {m.name}</b></span></button>)}</div></div></div>}
      {ov === "boards" && <GameLegends game="tunnel" title="Legends of the Tunnels" art="/tunnel/bg.webp" families={["tunnel"]} mazes={MAZE_NAMES} onClose={() => setOv("")} />}
      {ov === "how" && <div className="ov"><div className="in"><div style={{ display: "flex", gap: 16, alignItems: "center" }}><h2 style={{ flex: 1 }}>How to play</h2><button type="button" className="b" onClick={() => setOv("")}>Close</button></div><div className="hw">
        <div><h3>The run</h3><p>You have <b>{rules.seconds} seconds</b>. Collect all {rules.crystals} crystals and the next floor opens: another tunnel, another place, more creatures, and more time.</p><p>The run ends when the time is up or your last heart is gone. What you collected is yours.</p></div>
        <div><h3>Fight back</h3><p><b>Space</b> strikes with his own weapon. Most creatures take two blows, a beetle one. They come back after a while.</p><p><b>Q</b> is his power, when the ring is full. Crystals and kills fill it.</p></div>
        <div><h3>Break a wall</h3><p>Stand in front of it and strike. Two blows and it is gone. You have {rules.breaks} on the first floor and fewer the deeper you go.</p></div>
        <div><h3>Who is after you</h3><p><b>Tarantula and wolf spider</b> hunt you. <b>The stag beetle</b> wanders about. <b>The scorpion</b> guards a crystal and strikes when you come close.</p></div>
        <div><h3>Lying about</h3><p><b>Pick:</b> two more walls. <b>Flask:</b> they follow the scent instead of you. <b>Web star:</b> all of them freeze. <b>Lightning:</b> you run faster. <b>Heart:</b> one heart back, but not for a Ronin. Sometimes it is buried in a wall.</p></div>
        <div><h3>Dark places</h3><p>You see only what is near you and what glows. The little lights lead to the next crystal, and the map shows them all.</p></div>
        <div><h3>What it pays</h3><div className="py"><span>Crumb</span><b>1 point</b><span>Sugar</span><b>5 points</b><span>Crystal</span><b>20 points</b><span>Creature</span><b>15 points</b><span>Floor</span><b>{rules.floorBonus} × floor + seconds left</b></div><p style={{ marginTop: 8 }}>Collect quickly one after the other and it counts double, then three times.</p><p><b>Every {per} points pay 1 REBEL</b>, at most {cap} for a run.</p><p><a href="/tunnel-rules" style={{ color: "#ffd77a" }}>Official rules</a></p></div></div></div></div>}
    </div>
  );
}
