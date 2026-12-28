// components/Raid3D/FortPanel.tsx — the fortress in front of you: choose a level, read its signs, see which ones your squad answers.
import React from "react";
import { answered, CRATES, RAID_LEVELS, raidLevel, SIGNS, type AntRole, type Fort, type RaidLevelId, type SignId } from "../../lib/raidRules";

const INK: Record<SignId, React.ReactNode> = {
  archers: <><path d="M7 4c9 3 13 7 13 12S16 25 7 28" /><path d="M7 4v24M3 16h24M27 16l-5-3.500M27 16l-5 3.500" /></>,
  gate: <><path d="M6 28V14a10 10 0 0 1 20 0v14zM16 4v24M6 14h20M6 21h20" /></>,
  traps: <><ellipse cx="16" cy="21" rx="12" ry="6" /><path d="M9 21l2-7 2 8M15 22l1-9 2 9M20 21l2-7 2 6" /></>,
  elite: <><path d="M16 4l10 4v8c0 6-4 10-10 13C10 26 6 22 6 16V8z" /><path d="M11 20l9-9M12 11l9 9" /></>,
  oil: <><path d="M5 9h16l-2 9H8zM21 10l5 3M7 22c0 3-3 3-3 6M14 21c0 4-3 4-3 8M20 21c0 3 3 4 3 7" /></>,
  bridge: <><path d="M3 12c8 6 18 6 26 0M3 19c8 6 18 6 26 0M3 8v16M29 8v16M10 16v6M16 17v6M22 16v6" /></>,
  riders: <><path d="M4 25l5-8 9-2 4-7 4 2-1 5 4 3-3 2-3-1-3 6M9 17l-1 10M18 21l2 6M4 13l5 1" /></>,
};
export const SignMark = ({ id, size = 34, color = "currentColor" }: { id: SignId | "hidden"; size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{id === "hidden" ? <path d="M11 11a5 5 0 1 1 7 5c-1.500.8-2 1.700-2 3.500M16 25v.5" /> : INK[id]}</svg>
);
const GOOD = "#6fe08a", BAD = "#ff8a72";

export default function FortPanel({ level, onLevel, fort, squad, disabled, error, onRetry }: { level: RaidLevelId; onLevel: (l: RaidLevelId) => void; fort: Fort | null; squad: AntRole[]; disabled: boolean; error?: string; onRetry: () => void }) {
  const L = raidLevel(level), box: React.CSSProperties = { borderRadius: 10, padding: "8px 11px", background: "rgba(0,0,0,.42)", border: "1px solid rgba(255,255,255,.13)" };
  const line = (id: SignId, maybe = false) => { const a = answered(squad, id); return (
    <article key={id} title={SIGNS[id].danger} style={{ ...box, ...(fort?.knows === id ? { boxShadow: "0 0 0 1px #ff6b5e, 0 0 18px rgba(255,90,70,.28)" } : {}), borderStyle: maybe ? "dashed" : "solid", borderColor: a.ok ? `${GOOD}99` : maybe ? "rgba(255,107,94,.7)" : "rgba(255,190,110,.45)", display: "flex", gap: 10, alignItems: "center" }}>
      <SignMark id={id} size={30} color={a.ok ? GOOD : "#ffc27a"} />
      <div style={{ minWidth: 0 }}><b style={{ fontSize: 15.5 }}>{maybe ? "Maybe: " : ""}{SIGNS[id].name}</b>{fort?.knows === id && <span style={{ margin: "0 0 0 7px", padding: "1px 7px", borderRadius: 6, background: "#ff6b5e", color: "#1a0805", fontSize: 12.5, fontWeight: 800, whiteSpace: "nowrap" }}>meant for you</span>} <span style={{ color: a.ok ? GOOD : BAD, fontWeight: 800, fontSize: 14, whiteSpace: "nowrap" }}>{a.ok ? "✓ answered" : a.have}</span><div style={{ fontSize: 14, color: "rgba(255,255,255,.82)" }}>{SIGNS[id].answer}</div></div>
    </article>); };
  return (
    <section aria-label="The fortress" className="rf" style={{ marginBottom: 10, borderRadius: 14, padding: "12px 14px", background: "linear-gradient(160deg,rgba(30,20,14,.92),rgba(8,10,20,.95))", border: "1px solid rgba(255,190,110,.28)", fontSize: 14.5, lineHeight: 1.35, color: "rgba(255,255,255,.9)" }}>
      <div className="rf-top"><h2 style={{ margin: 0, fontSize: 19, fontWeight: 900, color: "#ffe2b0" }}>1. Take back the castle</h2>
        <div role="group" aria-label="Level" className="rf-lv">
          {RAID_LEVELS.map((l) => { const on = l.id === level; return <button key={l.id} type="button" disabled={disabled} aria-pressed={on} title={`${l.tag}. ${l.text}`} onClick={() => onLevel(l.id)} style={{ font: "inherit", fontWeight: 800, cursor: "pointer", padding: "8px 6px", borderRadius: 9, color: on ? "#0b0f14" : l.color, background: on ? l.color : "rgba(0,0,0,.35)", border: `2px solid ${on ? l.color : `${l.color}66`}` }}>{l.name}</button>; })}
        </div></div>
      <div style={{ margin: "8px 0" }}><b>{L.tag}.</b> {(["common", "rare", "ultra"] as const).map((k) => <span key={k} style={{ marginRight: 14, display: "inline-block" }}><b style={{ color: { common: "#34d399", rare: "#60a5fa", ultra: "#fbbf24" }[k] }}>{{ common: "Common", rare: "Rare", ultra: "Ultra" }[k]} {L.pay[k].toLocaleString("en-US")}</b> for {CRATES[k].home}{k === "common" ? " platoons" : ""} home{CRATES[k].carriers ? `, ${CRATES[k].carriers} carriers` : ""}{k === "ultra" && L.nft ? ", can hold an NFT" : ""}</span>)}</div>
      {!error && fort?.knows && <div style={{ margin: "0 0 8px", fontSize: 15.5 }}><b style={{ color: "#ff9d8c" }}>The castle's commander:</b> <i style={{ color: "#ffe2b0" }}>&ldquo;I have seen your line, ant. {SIGNS[fort.knows].words}&rdquo;</i></div>}
      {error ? <div role="status" style={{ ...box, color: "#ffd0c4" }}>{error} <button type="button" onClick={onRetry} style={{ font: "inherit", fontWeight: 800, marginLeft: 8, padding: "6px 13px", borderRadius: 9, border: "1px solid rgba(255,255,255,.3)", background: "rgba(255,255,255,.1)", color: "#fff", cursor: "pointer" }}>Try again</button></div>
        : !fort ? <div role="status" style={{ ...box, minHeight: 56, display: "grid", placeItems: "center" }}>Your scouts are looking at the walls</div>
        : <div className="rf-signs">{fort.signs.map((id) => line(id))}{fort.maybe?.map((id) => line(id, true))}</div>}
      {fort?.maybe && <div style={{ marginTop: 6, fontSize: 14 }}>One of the two "maybe" signs is really there. You find out in the battle.</div>}
      <style>{`.rf-top{display:flex;align-items:center;gap:16px}.rf-lv{flex:1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}.rf-signs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:8px}@media(max-width:760px){.rf-top{flex-direction:column;align-items:stretch;gap:8px}}`}</style>
    </section>
  );
}
