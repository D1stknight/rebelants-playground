// components/Raid3D/SquadBuilder.tsx — the line of 20, always full. Drag an ant onto another and they change places; drag a kind onto
// a place and he becomes that. Without dragging: tap a place, then a kind, or move him with the arrows. On a phone, hold an ant
// for a moment to pick him up (a quick swipe scrolls the page as usual).
import React, { useEffect, useRef, useState } from "react";
import { ANT_ROLES, BASE_SURVIVAL, NEED, ROLE_COST, RONIN_BONUS, signCost, SIGNS, SQUAD_SIZE, type AntRole, type Fort, type SignId } from "../../lib/raidRules";
import { MEN } from "./signs";
import { faceOf, seats, type CaptainPick } from "./CaptainPicker";

const KINDS = ANT_ROLES, name = (r: AntRole) => r.charAt(0).toUpperCase() + r.slice(1);
const DOES: Record<AntRole, string> = { scout: "In the first 4 places they help everyone.", soldier: "They fight off the elite guard.", archer: "They shoot over the others: behind the first 6 places each platoon, up to 4, helps your soldiers, guards and carriers and keeps the archers on the wall down.", carrier: "They bring the crate home. You need 2 for a Rare, 4 for an Ultra.", guard: "They shield the platoons right next to them.", bomber: "They blow up the gate and never come home. The next 3 platoons get through easier." };
/** signs that hit a place in the line, the word on the ant and what helps him; the other signs count the whole squad */
const PLACE: Partial<Record<SignId, [string, string]>> = { archers: ["Archers", "Put guards right next to them, or bring archers of your own"], oil: ["Oil", "Only soldiers are safe in the first 6 places"], bridge: ["Bridge", "The platoon before them is the same kind: change one"], riders: ["Riders", "Only guards are safe in the last 5 places"] };
/** the four waves of the attack, with a colour each (Raid3D/war.ts, ROWS) */
const WAVE: [string, string][] = [["1 to 6", "#ffd166"], ["7 to 11", "#8fe3a8"], ["12 to 15", "#8fc9ff"], ["16 to 20", "#e3a8ff"]], waveOf = (i: number) => (i < 6 ? 0 : i < 11 ? 1 : i < 15 ? 2 : 3);
type Hold = { from: number | AntRole; x: number; y: number };

export default function SquadBuilder({ squad, onChange, picks, onPicks, disabled, lastSquad, faction, fort, auto, onCaptain, sel, onSel }: { squad: AntRole[]; onChange: (s: AntRole[]) => void; picks: CaptainPick[]; onPicks: (p: CaptainPick[]) => void; disabled: boolean; lastSquad?: AntRole[] | null; faction: any; fort: Fort | null; auto: AntRole[]; /** choose who leads a platoon */ onCaptain: (i: number) => void; sel: number | null; onSel: (i: number | null) => void }) {
  const c = faction.colors, ronin = faction.id === "ronin", at = seats(picks, squad), signs = fort ? [...fort.signs, ...(fort.maybe || [])] : [];
  const who = (i: number) => { const q = at.indexOf(i); if (q < 0) return null; const f = faceOf(picks[q], faction.id); return { q, p: picks[q], label: f.name, pic: f.pic }; };
  const hits = (i: number) => signs.filter((s) => PLACE[s] && signCost(squad, s, i) > 0);
  const close = (i: number) => squad[i] === "archer" && i < NEED.front; // an archer in the front of the line
  const [hold, setHold] = useState<Hold | null>(null), [over, setOver] = useState<number | null>(null), box = useRef<HTMLDivElement>(null);
  const change = (i: number, r: AntRole) => { if (squad[i] !== r) onChange(squad.map((x, k) => (k === i ? r : x))); };
  /** two ants change places, and a Rebel goes with his place */
  const swap = (i: number, j: number) => { if (i === j) return; const n = squad.slice(); [n[i], n[j]] = [n[j], n[i]]; onPicks(picks.map((p, q) => ({ ...p, at: at[q] === i ? j : at[q] === j ? i : at[q] }))); onChange(n); };

  // ── dragging, with mouse, pen or finger. The handlers live on the window, so they always see the newest state through this ref
  const live = useRef<any>(null); live.current = { swap, change, onSel, sel, disabled };
  const g = useRef<{ from: number | AntRole; x: number; y: number; id: number; on: boolean; timer: number } | null>(null);
  useEffect(() => {
    const placeAt = (x: number, y: number) => { const e = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest?.("[data-place]") as HTMLElement | null; return e && box.current?.contains(e) ? Number(e.dataset.place) : null; };
    const stop = () => { if (g.current) clearTimeout(g.current.timer); g.current = null; setHold(null); setOver(null); };
    const move = (e: PointerEvent) => { const d = g.current; if (!d || e.pointerId !== d.id) return; const far = Math.hypot(e.clientX - d.x, e.clientY - d.y);
      if (!d.on) { if (e.pointerType === "touch") { if (far > 9) stop(); return; } if (far < 5) return; d.on = true; }
      setHold({ from: d.from, x: e.clientX, y: e.clientY }); setOver(placeAt(e.clientX, e.clientY)); };
    const up = (e: PointerEvent) => { const d = g.current; if (!d || e.pointerId !== d.id) return; const L = live.current, on = d.on, to = on ? placeAt(e.clientX, e.clientY) : null; stop();
      if (!on) return; const eat = (x: Event) => { x.stopPropagation(); x.preventDefault(); }; window.addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", eat, true), 60);
      if (to === null) return; if (typeof d.from === "number") { L.swap(d.from, to); L.onSel(to); } else { L.change(to, d.from); L.onSel(to); } };
    const touch = (e: TouchEvent) => { if (g.current?.on) e.preventDefault(); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", stop); window.addEventListener("touchmove", touch, { passive: false });
    return () => { stop(); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", stop); window.removeEventListener("touchmove", touch); };
  }, []);
  const grab = (from: number | AntRole) => (e: React.PointerEvent) => { if (disabled || e.button) return; const d = { from, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, timer: 0 }; g.current = d; if (e.pointerType === "touch") { (e.target as Element).releasePointerCapture?.(e.pointerId); d.timer = window.setTimeout(() => { if (g.current !== d) return; d.on = true; try { navigator.vibrate?.(12); } catch { /* ok */ } setHold({ from, x: d.x, y: d.y }); setOver(typeof from === "number" ? from : null); }, 190); } };

  const face = (r: AntRole, w: ReturnType<typeof who>, h: number) => <img key={w?.pic || r} src={w?.pic || faction.roles[r]?.img} alt="" draggable={false} style={{ display: "block", margin: "0 auto", height: h, maxWidth: "88%", objectFit: w ? "cover" : "contain", objectPosition: "50% 15%", borderRadius: 6 }} onError={(e) => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} />;
  const btn: React.CSSProperties = { font: "inherit", fontWeight: 800, fontSize: 14, minHeight: 38, padding: "6px 12px", borderRadius: 10, border: "1px solid rgba(255,255,255,.28)", background: "rgba(255,255,255,.08)", color: "#fff", cursor: "pointer" };
  const s = sel !== null && sel < squad.length ? sel : null, w = s !== null ? who(s) : null, dragged = hold ? (typeof hold.from === "number" ? { r: squad[hold.from], w: who(hold.from) } : { r: hold.from, w: null }) : null;
  return (
    <div ref={box} className={hold ? "sb held" : "sb"} style={{ fontSize: 15, lineHeight: 1.4, color: "rgba(255,255,255,.88)" }} onContextMenu={(e) => { if (g.current) e.preventDefault(); }}>
      <p style={{ margin: "0 0 8px", fontSize: 14 }}><b>Drag a platoon onto another to swap. Drag a kind onto a platoon to change it.</b> <span className="sb-t">Hold it a moment to pick it up.</span> Or tap a platoon, then a kind.</p>
      <div className="sb-k" role="group" aria-label="Kinds of platoons">
        {KINDS.map((r) => { const on = s !== null && squad[s] === r; return (
          <button key={r} type="button" disabled={disabled} aria-pressed={on} onPointerDown={grab(r)} onClick={() => { if (s !== null) change(s, r); }} title={DOES[r]} className="sb-kind" style={{ font: "inherit", color: on ? "#06120a" : "#fff", borderRadius: 10, border: `2px solid ${on ? c.primary : "rgba(255,255,255,.25)"}`, background: on ? c.primary : "rgba(255,255,255,.06)", cursor: "grab" }}>
            <span style={{ flex: "none" }}>{face(r, null, 38)}</span><span><b style={{ display: "block", fontSize: 14 }}>{name(r)} <span style={{ fontWeight: 600, opacity: 0.85 }}>×{squad.filter((x) => x === r).length}</span></b><span style={{ fontSize: 12.5, opacity: 0.88, whiteSpace: "nowrap" }}>{MEN[r]} ants<i className="sb-c" style={{ fontStyle: "normal" }}> · {ROLE_COST[r]} REBEL</i></span></span>
          </button>); })}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 16px", margin: "0 0 6px", fontSize: 13.5 }}><b>4 waves:</b>{WAVE.map(([t, k], i) => <span key={t} style={{ whiteSpace: "nowrap" }}><i aria-hidden="true" style={{ display: "inline-block", width: 11, height: 11, borderRadius: 3, background: k, marginRight: 6 }} />{["First", "Second", "Third", "Last"][i]}: {t}</span>)}</div>
      <div className="sb-line">
        {squad.map((r, i) => { const m = who(i), bad = hits(i), near = close(i), on = s === i, lit = over === i && hold, from = hold?.from === i; return (
          <button key={i} type="button" data-place={i} disabled={disabled} aria-pressed={on} aria-label={`Place ${i + 1}, ${m ? m.label + ", " : ""}${name(r)}${bad.length ? `, in danger: ${bad.map((x) => PLACE[x]![0]).join(", ")}` : ""}${near ? ", too close to the enemy" : ""}`} onPointerDown={grab(i)} onClick={() => onSel(on ? null : i)}
            style={{ font: "inherit", color: "#fff", padding: "3px 0 0", minHeight: 88, borderRadius: 11, position: "relative", overflow: "hidden", display: "flex", flexDirection: "column", cursor: "grab", opacity: from ? 0.35 : 1, transform: lit && !from ? "scale(1.07)" : on ? "translateY(-3px)" : "none", transition: "transform .12s", background: lit || on ? "rgba(255,255,255,.24)" : m ? "rgba(251,191,36,.2)" : c.bg, border: `2px solid ${lit || on ? "#fff" : m ? "#fbbf24" : `${c.primary}66`}` }}>
            <span style={{ position: "absolute", top: 3, left: 4, minWidth: 20, padding: "0 4px", borderRadius: 6, fontSize: 12.5, lineHeight: "18px", fontWeight: 800, background: WAVE[waveOf(i)][1], color: "#0b0f14" }}>{i + 1}</span>
            {face(r, m, m ? 32 : 44)}
            {m && <b style={{ fontSize: 12.5, lineHeight: 1.1, color: "#fbbf24" }}>{m.label}</b>}<span style={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.2 }}>{name(r)}</span>
            <span style={{ marginTop: "auto", minHeight: 17, fontSize: 11.5, lineHeight: "17px", fontWeight: 800, background: bad.length || near ? "#d8432a" : "transparent" }}>{near ? "Too close" : bad.length ? PLACE[bad[0]]![0] + (bad.length > 1 ? ` +${bad.length - 1}` : "") : ""}</span>
          </button>); })}
      </div>
      <div aria-live="polite" className="sb-info">
        <div style={{ flex: 1, minWidth: 220 }}>{s === null ? <><b>They attack in this order: 1 goes first, 20 last.</b> A red word is a danger in that place: tap it to see what helps, or to choose its captain.</> : <>
          <b>Platoon {s + 1}: {name(squad[s])}s{w ? `, led by ${w.label}` : ""}.</b> {close(s) && <span style={{ color: "#ffb7a6" }}><b>Too close:</b> archers belong behind the first 6 places. </span>}{hits(s).length ? hits(s).map((x) => <span key={x} style={{ color: "#ffb7a6" }}><b>{fort?.maybe?.includes(x) ? "Maybe " : ""}{PLACE[x]![0]}:</b> {PLACE[x]![1]}. </span>) : <>{DOES[squad[s]]} {squad[s] !== "bomber" && `${Math.round((BASE_SURVIVAL[squad[s]] + (ronin ? RONIN_BONUS : 0)) * 100)} of 100 come home without help.`}</>}</>}</div>
        {s !== null && <div style={{ display: "flex", gap: 7 }}>
          <button type="button" aria-label="Move him one place forward" style={{ ...btn, opacity: s === 0 ? 0.4 : 1 }} disabled={disabled || s === 0} onClick={() => { swap(s, s - 1); onSel(s - 1); }}>←</button><button type="button" aria-label="Move him one place back" style={{ ...btn, opacity: s === SQUAD_SIZE - 1 ? 0.4 : 1 }} disabled={disabled || s === SQUAD_SIZE - 1} onClick={() => { swap(s, s + 1); onSel(s + 1); }}>→</button>
          <button type="button" style={{ ...btn, borderColor: "#fbbf24", color: "#ffe2a0" }} disabled={disabled} onClick={() => onCaptain(s)}>{w ? "Change captain" : "Choose captain"}</button>
          {w && w.q > 0 && <button type="button" style={btn} disabled={disabled} onClick={() => { const p = picks.map((x, k) => ({ ...x, at: at[k] })); onPicks([p[w.q], ...p.filter((_, k) => k !== w.q)]); }}>Lead the raid</button>}
        </div>}
        <div style={{ display: "flex", gap: 7 }}><button type="button" disabled={disabled} style={btn} onClick={() => { onSel(null); onChange([...auto]); }}>Start over</button>
          {lastSquad?.length === SQUAD_SIZE && <button type="button" disabled={disabled} title="The same line twice in a row: 10% fewer come home" style={btn} onClick={() => { onSel(null); onChange([...lastSquad]); }}>Last line (-10%)</button>}</div>
      </div>
      {hold && dragged && <div aria-hidden="true" style={{ position: "fixed", left: hold.x, top: hold.y, transform: "translate(-50%,-62%) rotate(-3deg)", zIndex: 3000, pointerEvents: "none", width: 88, padding: "6px 0", borderRadius: 11, textAlign: "center", background: "#17222a", border: `2px solid ${dragged.w ? "#fbbf24" : c.primary}`, boxShadow: "0 14px 34px rgba(0,0,0,.65)", color: "#fff", fontSize: 13, fontWeight: 800 }}>{face(dragged.r, dragged.w, 54)}{dragged.w ? dragged.w.label : name(dragged.r)}</div>}
      <style>{`.sb button{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation}.sb.held,.sb.held button{cursor:grabbing!important}.sb-k{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px;margin-bottom:9px}.sb-kind{display:flex;align-items:center;justify-content:center;gap:9px;padding:4px 6px;text-align:left;line-height:1.2}.sb-line{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:6px}.sb-info{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:9px;font-size:14.5px;min-height:40px}.sb-t{display:none}@media(pointer:coarse){.sb-t{display:inline}}@media(max-width:760px){.sb-line{grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}.sb-k{gap:4px}.sb-kind b{font-size:12.5px!important}.sb-c{display:none}.sb-kind{flex-direction:column;gap:1px;text-align:center;padding:4px 0}}`}</style>
    </div>
  );
}
