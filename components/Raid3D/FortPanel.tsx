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

export default function FortPanel({ level, onLevel, fort, squad, disabled, error, onRetry, currency = "REBEL" }: { level: RaidLevelId; onLevel: (l: RaidLevelId) => void; fort: Fort | null; squad: AntRole[]; disabled: boolean; error?: string; onRetry: () => void; currency?: string }) {
  const L = raidLevel(level), card: React.CSSProperties = { borderRadius: 12, padding: 14, background: "rgba(0,0,0,.42)", border: "1px solid rgba(255,255,255,.13)" };
  const status = (id: SignId) => { const a = answered(squad, id); return squad.length ? <span style={{ color: a.ok ? GOOD : BAD, fontWeight: 800 }}>{a.ok ? "Answered" : a.have}</span> : null; };
  return (
    <section aria-label="The fortress" style={{ marginBottom: 16, borderRadius: 18, padding: 18, background: "linear-gradient(160deg,rgba(30,20,14,.92),rgba(8,10,20,.95))", border: "1px solid rgba(255,190,110,.28)", fontSize: 15, lineHeight: 1.45, color: "rgba(255,255,255,.88)" }}>
      <h2 style={{ margin: 0, fontSize: 24, fontWeight: 900, color: "#ffe2b0" }}>The fortress</h2>
      <p style={{ margin: "4px 0 14px" }}>Every raid is a different fortress. Read its signs, then build a squad that answers them.</p>
      <div role="group" aria-label="Level" className="rf-lv">
        {RAID_LEVELS.map((l) => { const on = l.id === level; return (
          <button key={l.id} type="button" disabled={disabled} aria-pressed={on} onClick={() => onLevel(l.id)} style={{ font: "inherit", textAlign: "left", cursor: disabled ? "default" : "pointer", color: "inherit", padding: "11px 13px", borderRadius: 12, background: on ? `${l.color}22` : "rgba(0,0,0,.35)", border: `2px solid ${on ? l.color : "rgba(255,255,255,.14)"}` }}>
            <span style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}><b style={{ fontSize: 17, color: l.color }}>{l.name}</b><span style={{ fontSize: 13 }}>{l.tag}</span></span>
            <span style={{ display: "block", fontSize: 13.5, marginTop: 3 }}>{l.text}</span>
          </button>); })}
      </div>
      <div className="rf-pay">
        {(["common", "rare", "ultra"] as const).map((k) => <div key={k} style={{ ...card, padding: "9px 12px" }}><b style={{ color: { common: "#34d399", rare: "#60a5fa", ultra: "#fbbf24" }[k], fontSize: 16 }}>{{ common: "Common", rare: "Rare", ultra: "Ultra" }[k]} +{L.pay[k].toLocaleString("en-US")} {currency}</b><div style={{ fontSize: 13.5 }}>{CRATES[k].home} ants home{CRATES[k].carriers ? `, ${CRATES[k].carriers} of them carriers` : ""}{k === "ultra" && L.nft ? ". Can hold an NFT" : ""}</div></div>)}
      </div>
      {error ? <div role="status" style={{ ...card, color: "#ffd0c4" }}>{error} <button type="button" onClick={onRetry} style={{ font: "inherit", fontWeight: 800, marginLeft: 8, padding: "7px 13px", borderRadius: 9, border: "1px solid rgba(255,255,255,.3)", background: "rgba(255,255,255,.1)", color: "#fff", cursor: "pointer" }}>Try again</button></div>
        : !fort ? <div role="status" style={{ ...card, minHeight: 120, display: "grid", placeItems: "center" }}>Your scouts are looking at the walls</div>
        : <div className="rf-signs" aria-live="polite">
          {fort.signs.map((id) => { const ok = answered(squad, id).ok; return <article key={id} style={{ ...card, borderColor: ok ? `${GOOD}88` : "rgba(255,190,110,.4)" }}><div style={{ display: "flex", gap: 10, alignItems: "center" }}><SignMark id={id} color={ok ? GOOD : "#ffc27a"} /><b style={{ fontSize: 17 }}>{SIGNS[id].name}</b></div><div style={{ margin: "7px 0 5px" }}>{SIGNS[id].danger}</div><div><b>{SIGNS[id].answer}.</b> {status(id)}</div></article>; })}
          {fort.maybe && <article style={{ ...card, borderStyle: "dashed", borderColor: "rgba(255,107,94,.65)" }}><div style={{ display: "flex", gap: 10, alignItems: "center" }}><SignMark id="hidden" color="#ff8a72" /><b style={{ fontSize: 17 }}>Hidden in the dark</b></div><div style={{ margin: "7px 0 5px" }}>One of these two is waiting for you.</div>{fort.maybe.map((id) => <div key={id} style={{ marginTop: 4 }}><b>{SIGNS[id].name}:</b> {SIGNS[id].answer.charAt(0).toLowerCase() + SIGNS[id].answer.slice(1)}. {status(id)}</div>)}</article>}
        </div>}
      <style>{`.rf-lv{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.rf-pay{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:10px 0}.rf-signs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:10px}@media(max-width:760px){.rf-lv{grid-template-columns:1fr 1fr}.rf-pay{grid-template-columns:1fr}}`}</style>
    </section>
  );
}
