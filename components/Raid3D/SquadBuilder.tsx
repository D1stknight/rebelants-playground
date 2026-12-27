// components/Raid3D/SquadBuilder.tsx — 20 ants in marching order. Tap a kind to add one. Tap a place and then a kind to change it,
// or a second place to swap the two. A red mark = one of the fortress's signs will hit that place.
import React, { useState } from "react";
import { BASE_SURVIVAL, calcSquadCost, ROLE_COST, RONIN_BONUS, signCost, SIGNS, SQUAD_SIZE, type AntRole, type Fort } from "../../lib/raidRules";

const WHAT: Record<AntRole, string> = { scout: "Among the first 4 they help everyone", soldier: "Hold off the elite guard", carrier: "Bring the crate home", guard: "Shield whoever walks next to them", bomber: "Never come back, but the next 3 ants get through easier" };
const ROLES: AntRole[] = ["scout", "soldier", "carrier", "guard", "bomber"], one = (r: AntRole) => ({ scout: "Scout", soldier: "Soldier", carrier: "Carrier", guard: "Guard", bomber: "Bomber" }[r]);

/** signs that hit a place in the line; the others hit everyone and are counted on the fortress's card */
const PLACE = new Set(["archers", "oil", "bridge", "riders"]);

export default function SquadBuilder({ squad, onChange, disabled, lastSquad, faction, captains, fort, auto, children }: { /** shown between the kinds and the line */ children?: React.ReactNode; squad: AntRole[]; onChange: (s: AntRole[]) => void; disabled: boolean; lastSquad?: AntRole[] | null; faction: any; captains: Record<number, { name: string; short: string; pic?: string | null }>; fort: Fort | null; auto: AntRole[] }) {
  const [at, setAt] = useState<number | null>(null), c = faction.colors, ronin = faction.id === "ronin", sel = at !== null && at < squad.length ? at : null, full = squad.length >= SQUAD_SIZE;
  const signs = fort ? [...fort.signs, ...(fort.maybe || [])] : [], hits = (i: number) => signs.filter((s) => PLACE.has(s) && signCost(squad, s, i) > 0);
  const place = (r: AntRole) => { if (disabled) return; if (sel !== null) { const n = squad.slice(); n[sel] = r; onChange(n); setAt(sel + 1 < n.length ? sel + 1 : null); } else if (!full) onChange([...squad, r]); };
  const tap = (i: number) => { if (disabled) return; if (sel === null) return setAt(i); if (sel !== i) { const n = squad.slice(); [n[sel], n[i]] = [n[i], n[sel]]; onChange(n); } setAt(null); };
  const btn: React.CSSProperties = { font: "inherit", fontWeight: 800, fontSize: 14, minHeight: 40, padding: "8px 15px", borderRadius: 10, border: `1px solid ${c.primary}55`, background: c.bg, color: c.text, cursor: disabled ? "default" : "pointer" };
  const chance = (r: AntRole) => (r === "bomber" ? "0% come home" : `${Math.round((BASE_SURVIVAL[r] + (ronin ? RONIN_BONUS : 0)) * 100)}% come home`);
  const h = sel !== null ? hits(sel) : [];
  return (
    <div style={{ fontSize: 14, lineHeight: 1.35, color: "rgba(255,255,255,.86)" }}>
      {ronin && <div style={{ marginBottom: 12, padding: "11px 14px", borderRadius: 12, border: "1px solid #ef4444aa", background: "rgba(120,16,16,.35)", fontSize: 15 }}><b style={{ color: "#ff9d8c" }}>The strongest of all.</b> Out of every 100 ants, {Math.round(RONIN_BONUS * 100)} more come home than with anyone else. <b>But no master, so nobody shields his carriers:</b> guards next to them do not help them survive.</div>}
      <div className="sb-roles">
        {ROLES.map((r) => { const n = squad.filter((x) => x === r).length, off = disabled || (full && sel === null); return (
          <button key={r} type="button" disabled={off} onClick={() => place(r)} style={{ font: "inherit", color: "inherit", padding: 0, borderRadius: 14, overflow: "hidden", textAlign: "center", border: `2px solid ${n ? c.primary : "rgba(255,255,255,.14)"}`, background: n ? c.bg : "rgba(255,255,255,.04)", cursor: off ? "default" : "pointer", opacity: disabled ? 0.5 : 1, position: "relative", display: "flex", flexDirection: "column", justifyContent: "flex-start", alignItems: "stretch" }}>
            <span style={{ display: "block", height: 96, background: n ? c.gradient : "rgba(0,0,0,.3)" }}><img src={faction.roles[r]?.img} alt="" style={{ height: "100%", width: "100%", objectFit: "contain" }} onError={(e) => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} /></span>
            {n > 0 && <b style={{ position: "absolute", top: 7, right: 7, minWidth: 26, height: 26, lineHeight: "26px", borderRadius: 13, background: c.primary, color: "#000", fontSize: 14 }}>{n}</b>}
            <span style={{ display: "block", padding: "8px 7px 10px" }}><b style={{ display: "block", fontSize: 16, color: c.text }}>{one(r)}</b><span style={{ display: "block", fontSize: 13, margin: "3px 0 5px" }}>{WHAT[r]}</span><span style={{ display: "block", fontSize: 13, color: "rgba(255,255,255,.72)" }}>{chance(r)}</span><b style={{ fontSize: 13, color: "#fbbf24" }}>{ROLE_COST[r]} REBEL</b></span>
          </button>); })}
      </div>
      {children}
      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8, margin: "16px 0 8px", fontSize: 15 }}><b>Marching order, {squad.length} of {SQUAD_SIZE}</b><span>Squad: {calcSquadCost(squad)} REBEL</span></div>
      <div className="sb-line">
        {Array.from({ length: SQUAD_SIZE }, (_, i) => { const r = squad[i]; if (!r) return <div key={i} style={{ minHeight: 78, borderRadius: 10, border: "1px dashed rgba(255,255,255,.2)", display: "grid", placeItems: "center", color: "rgba(255,255,255,.45)" }}>{i + 1}</div>; const bad = hits(i).length > 0, on = sel === i, who = captains[i]; return (
          <button key={i} type="button" disabled={disabled} aria-pressed={on} aria-label={`Place ${i + 1}, ${one(r)}${bad ? ", in danger" : ""}${who ? `, ${who.name}` : ""}`} onClick={() => tap(i)} style={{ font: "inherit", color: "inherit", padding: "3px 0 4px", minHeight: 78, borderRadius: 10, position: "relative", cursor: disabled ? "default" : "pointer", background: on ? "rgba(255,255,255,.24)" : who ? "rgba(251,191,36,.2)" : c.bg, boxShadow: who ? "0 0 0 2px #fbbf24, 0 0 16px rgba(251,191,36,.45)" : "none", border: `2px solid ${on ? "#fff" : bad ? "#ff8a72" : `${c.primary}66`}` }}>
            <img key={who?.pic || r} src={who?.pic || faction.roles[r]?.img} alt="" style={{ display: "block", margin: "0 auto", height: 44, maxWidth: "88%", objectFit: who ? "cover" : "contain", objectPosition: "50% 15%", borderRadius: who ? 6 : 0 }} onError={(e) => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} />
            {who && <b style={{ display: "block", fontSize: 13, color: "#fbbf24", lineHeight: 1.15 }}>{who.short}</b>}<span style={{ display: "block", fontSize: 12, fontWeight: 700 }}>{one(r)}</span>
            <span style={{ position: "absolute", top: 3, left: 5, fontSize: 12, textShadow: "0 0 4px #000,0 0 4px #000" }}>{i + 1}</span>
            {bad && <span aria-hidden="true" style={{ position: "absolute", top: 3, right: 4, width: 17, height: 17, lineHeight: "17px", borderRadius: "50%", background: "#ff5c40", color: "#fff", fontSize: 13, fontWeight: 900 }}>!</span>}
          </button>); })}
      </div>
      <div role="status" style={{ minHeight: 44, margin: "9px 0 4px", fontSize: 14.5, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        {sel !== null ? <><span><b>Place {sel + 1}, {captains[sel] ? `${captains[sel].name}, ` : ""}{one(squad[sel])}.</b> {h.length ? `In danger: ${h.map((s) => SIGNS[s].name.toLowerCase()).join(", ")}.` : "Safe place."} Tap a kind to change him, or another place to swap.</span><button type="button" style={btn} onClick={() => { onChange(squad.filter((_, i) => i !== sel)); setAt(null); }}>Take him out</button></> : <span>{full ? "Tap a place to change it, or two places to swap them." : "Tap a kind to add it to the line."}{squad.some((_, i) => hits(i).length > 0) ? " A red mark means one of the signs will hit that ant." : ""}</span>}
      </div>
      <div style={{ display: "flex", gap: 9, flexWrap: "wrap", marginTop: 6 }}>
        <button type="button" disabled={disabled} style={btn} onClick={() => { setAt(null); onChange([...auto]); }}>Basic squad</button>
        {lastSquad?.length === SQUAD_SIZE && <button type="button" disabled={disabled} style={btn} onClick={() => { setAt(null); onChange([...lastSquad]); }}>Last squad</button>}
        <button type="button" disabled={disabled} style={{ ...btn, background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.18)", color: "rgba(255,255,255,.8)" }} onClick={() => { setAt(null); onChange([]); }}>Clear</button>
        <span style={{ alignSelf: "center", fontSize: 13.5, color: "rgba(255,255,255,.72)" }}>Send the same squad twice in a row and 10% fewer come home.</span>
      </div>
      <style>{`.sb-roles{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}.sb-line{display:grid;grid-template-columns:repeat(10,1fr);gap:6px}@media(max-width:760px){.sb-roles{grid-template-columns:repeat(3,1fr);gap:8px}.sb-line{grid-template-columns:repeat(5,1fr)}}`}</style>
    </div>
  );
}
