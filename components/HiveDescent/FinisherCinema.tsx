// components/HiveDescent/FinisherCinema.tsx
// The finishing move in Hive Descent, filmed with the fight engine of Faction Wars but inside the hive: the tunnel opens up into a
// high chamber (HiveHall) in the colours of this floor, your fighter ends the hollow soldier, and the fight goes on.
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Color } from "three";
import FactionWarsArena, { type ArenaFighter } from "../FactionWarsArena";
import { DESCENT_FACTIONS } from "../../lib/descentConfig";
import { FACTIONS } from "../../lib/factionWarsCore";
import HiveHall from "./HiveHall";
import QueenPuppet from "./QueenPuppet";
import type { Biome } from "./biomes";
import type { Enemy } from "./descentEngine";
import type { DescentOwn } from "./FactionPicker";
import { TEXT, TITLE } from "./CardFace";

type Props = { factionId: string; own: DescentOwn | null; finisher: string; title: string; foe: Enemy; biome: Biome; /** the picture starts to fade: the hive below is needed again */ onFade: () => void; onDone: () => void };
export default function FinisherCinema({ factionId, own, finisher, title, foe, biome, onFade, onDone }: Props) {
  const f = DESCENT_FACTIONS.find((x) => x.id === factionId) || DESCENT_FACTIONS[0], [down, setDown] = useState(false), [out, setOut] = useState(false), over = useRef(false);
  const end = useCallback(() => { if (over.current) return; over.current = true; setOut(true); onFade(); setTimeout(onDone, 450); }, [onDone, onFade]);
  const ready = useCallback(() => { setTimeout(() => setDown(true), 350); }, []);
  useEffect(() => { if (!down) return; let on = true; const t = setTimeout(() => { void (window.__fwArenaFinish?.() ?? Promise.resolve()).then(() => { if (on) end(); }); }, 400); return () => { on = false; clearTimeout(t); }; }, [down, end]);
  // whatever goes wrong, the run goes on: not loaded in 22 s, or no end 24 s after the start
  useEffect(() => { const t = setTimeout(end, down ? 24000 : 22000); return () => clearTimeout(t); }, [down, end]);
  useEffect(() => { const k = (e: KeyboardEvent) => { e.stopImmediatePropagation(); if (e.key === "Escape") end(); }; window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true); }, [end]);
  const queen = foe.kind === "the_queen", tint = biome.particleColor, place = useMemo(() => ({ node: (stage: any) => <><Suspense fallback={null}><HiveHall biome={biome} mood={stage.mood} /></Suspense>{queen && <Suspense fallback={null}><QueenPuppet stage={stage} /></Suspense>}</>, fog: "#" + new Color(biome.fogColor).multiplyScalar(0.3).getHexString(), ambient: biome.ambientColor, key: biome.keyLightColor, motes: biome.particleColor }), [biome, queen]);
  const base = { id: factionId, borderColor: "#fff", anim: "idle" as const, symbolSrc: `/factions/sym/${factionId}.webp` };
  const me: ArenaFighter = { ...base, name: own ? `Rebel #${own.token}` : f.name, color: (FACTIONS as any)[factionId]?.color || "#ffd76b", hp: 100, label: "", own };
  const him: ArenaFighter = { ...base, name: foe.name, color: tint, hp: down ? 0 : 1, label: "", husk: { look: foe.id, tint, boss: foe.isBoss } };
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(4,2,6,.55)", overflow: "hidden", opacity: out ? 0 : 1, transition: "opacity .45s", animation: "hdCine .35s ease-out" }}>
      <style>{`@keyframes hdCine{from{opacity:0}}.fwa-hud{display:none!important}`}</style>
      <div style={{ position: "absolute", inset: -2, opacity: down ? 1 : 0, transition: "opacity .5s" }}><FactionWarsArena player={me} enemy={him} battleAnim="idle" registerGlobals={false} height="calc(100dvh + 4px)" place={place} finisherRemote finisherId={finisher} hud={{ center: "" }} rehearse={queen ? undefined : finisher} onReady={ready} /></div>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", textAlign: "center", pointerEvents: "none", opacity: down ? 0 : 1, transition: "opacity .4s", color: "#fff", textShadow: "0 3px 24px #000", font: `800 clamp(34px,6vw,72px)/1.1 ${TITLE}` }}><span style={{ color: "#ff6b5e" }}>{title}</span></div>
      <button type="button" onClick={end} style={{ position: "absolute", right: 16, bottom: "calc(16px + env(safe-area-inset-bottom))", zIndex: 5, minHeight: 44, padding: "0 18px", borderRadius: 10, border: "1px solid rgba(255,255,255,.3)", background: "rgba(0,0,0,.6)", color: "#fff", font: `700 15px/1 ${TEXT}`, cursor: "pointer" }}>Skip</button>
    </div>
  );
}
