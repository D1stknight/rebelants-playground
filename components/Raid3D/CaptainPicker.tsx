// components/Raid3D/CaptainPicker.tsx — who leads the raid: your faction's champion, or Rebels you forged in Universe.
// The first pick is the captain. Each takes one of the 20 spots, in the role you give him, with that role's gear and odds.
// Rebels are chosen on the same "Your Rebels" screen as in every game (arena/MyRebels.tsx); they carry their Forge weapon.
import React, { useEffect, useState } from "react";
import MyRebels from "../arena/MyRebels";
import { CHAMPS } from "../SiegeWar/kits";

export type Role = "scout" | "soldier" | "carrier" | "guard" | "bomber";
export type CaptainPick = { kind: "cast" | "rebel"; token?: string; buildId?: string; thumb?: string | null; /** the body and the weapon he comes with */ light?: string; weapon?: string; faction?: string; role: Role };
export type BattleCaptain = { i: number; url: string; raw?: string; weapon?: string; faction?: string; name: string; sub: string };
export const MAX_REBELS = 5;
const KEY = "ra:raid:captains", ROLES: Role[] = ["soldier", "scout", "guard", "carrier", "bomber"];
const SQUAD = 20, CHOICES: Role[] = ["scout", "soldier", "carrier", "guard", "bomber"];
const DOES: Record<Role, string> = { scout: "He goes first with a torch.", soldier: "He fights with his weapon.", carrier: "He carries the loot home.", guard: "He holds a shield and protects the ants next to him.", bomber: "He blows up the gate. A bomber never makes it home from the raid, but you don't lose him." };

export const loadPicks = (): CaptainPick[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); if (Array.isArray(v) && v.length) return v.filter((p) => ROLES.includes(p?.role) && (p.kind === "cast" || (p.kind === "rebel" && /^\d+$/.test(p.token)))).slice(0, MAX_REBELS + 1); } catch { /* ok */ } return [{ kind: "cast", role: "soldier" }]; };
const savePicks = (p: CaptainPick[]) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ok */ } };
const modelUrl = (p: CaptainPick) => p.light || `/api/rebels/model?token=${p.token}&build=${encodeURIComponent(p.buildId || "")}&kind=raid`;

/** the spot in the marching order each pick takes: the first free ant of its role, else the first free ant */
export function seats(picks: CaptainPick[], squad: string[]): number[] {
  const used = new Set<number>(); return picks.map((p) => { let i = squad.findIndex((r, q) => r === p.role && !used.has(q)); if (i < 0) i = squad.findIndex((_, q) => !used.has(q)); if (i >= 0) used.add(i); return i; });
}
export function captainsFor(picks: CaptainPick[], squad: string[], factionId: string, factionName: string): BattleCaptain[] {
  const at = seats(picks, squad);
  return picks.map((p, q) => ({ i: at[q], url: p.kind === "cast" ? ((CHAMPS as any)[factionId] ? `/siege-war/m/champ_${factionId}.glb` : "") : modelUrl(p), weapon: p.weapon, faction: p.kind === "cast" ? factionId : p.faction, name: p.kind === "cast" ? `${factionName} champion` : `Rebel #${p.token}`, sub: q === 0 ? "Your captain" : "Your Rebel" })).filter((c) => c.i >= 0 && c.url);
}

export default function CaptainPicker({ picks, onChange, squad, onSquad, faction, disabled }: { picks: CaptainPick[]; onChange: (p: CaptainPick[]) => void; squad: string[]; onSquad: (s: string[]) => void; faction: any; disabled: boolean }) {
  const [open, setOpen] = useState(false), c = faction.colors, isCast = picks[0]?.kind === "cast", rebels = picks.filter((p) => p.kind === "rebel");
  const set = (p: CaptainPick[]) => { const v: CaptainPick[] = p.length ? p : [{ kind: "cast", role: "soldier" }]; onChange(v); savePicks(v); };
  // on the live site a remembered Rebel must still be in the wallet; and if he was forged again since, he comes as he is now
  useEffect(() => { let off = false; const had = loadPicks(); if (!had.some((p) => p.kind === "rebel")) return;
    void (async () => { try { const m = await (await fetch("/api/rebels/mine", { cache: "no-store" })).json(); if (off || !m?.ok) return; const ok = new Set((m.rebels || []).map((r: any) => String(r.token))); let v = m.open ? had : had.filter((p) => p.kind === "cast" || ok.has(p.token!));
      v = await Promise.all(v.map(async (p) => { if (p.kind === "cast") return p; const g = await (await fetch(`/api/siege/rebel?token=${p.token}`, { cache: "no-store" })).json().catch(() => null); return g?.ok ? { ...p, light: g.light, weapon: g.weapon, faction: g.faction } : p; })); if (!off && JSON.stringify(v) !== JSON.stringify(had)) set(v); } catch { /* the champion still leads */ } })();
    return () => { off = true; }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const bring = async (t: string) => {
    if (picks.some((p) => p.token === t)) return ""; if (rebels.length >= MAX_REBELS) return `Up to ${MAX_REBELS} Rebels can march at once. Send one home first.`;
    const g = await (await fetch(`/api/siege/rebel?token=${t}`, { cache: "no-store" })).json().catch(() => null); if (!g?.ok) return g?.error || "Universe did not answer. Try again.";
    set([...rebels, { kind: "rebel", token: t, light: g.light, weapon: g.weapon, faction: g.faction, thumb: g.thumb, role: ROLES[rebels.length % ROLES.length] }]); return ""; // the first Rebel takes over from the champion
  };
  const at = seats(picks, squad), btn: React.CSSProperties = { fontFamily: "inherit", fontSize: 13, fontWeight: 800, padding: "9px 14px", minHeight: 40, borderRadius: 10, border: `1px solid ${c.primary}55`, background: c.bg, color: c.text, cursor: disabled ? "default" : "pointer" };
  const chip = (on: boolean): React.CSSProperties => ({ ...btn, padding: 0, width: 108, overflow: "hidden", border: `2px solid ${on ? c.primary : "rgba(255,255,255,0.14)"}`, background: "rgba(0,0,0,0.35)", color: on ? c.text : "rgba(255,255,255,0.8)", textAlign: "center" });
  const pic = (src?: string | null) => <div style={{ width: "100%", height: 116, background: "linear-gradient(180deg,#2a2430,#100d14)" }}>{src ? <img src={src} alt="" onError={(e) => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 15%", display: "block" }} /> : null}</div>;
  const word: React.CSSProperties = { display: "block", padding: "7px 4px 8px", fontSize: 13, lineHeight: 1.2 };
  const names = picks.map((p) => (p.kind === "cast" ? `the ${faction.name} champion` : `Rebel #${p.token}`)), others = SQUAD - at.filter((i) => i >= 0).length, label = (r: Role) => r.charAt(0).toUpperCase() + r.slice(1);
  // he marches as what you choose: in the place of an ant of that kind, or, if there is none, his own place becomes that kind
  const role = (q: number, r: Role) => { const next = picks.map((x, k) => (k === q ? { ...x, role: r } : x)), seat = seats(next, squad)[q]; if (seat >= 0 && squad[seat] !== r) onSquad(squad.map((x, i) => (i === seat ? r : x))); set(next); };
  const badge = (on: boolean, words: string) => <span style={{ display: "block", padding: "4px 0", fontSize: 12.5, fontWeight: 800, background: on ? c.primary : "rgba(255,255,255,0.1)", color: on ? "#06120a" : "rgba(255,255,255,0.75)" }}>{words}</span>;
  return (
    <section aria-label="Who leads the raid" style={{ margin: "16px 0", padding: 16, borderRadius: 14, background: "rgba(0,0,0,0.35)", border: `1px solid ${c.primary}55`, fontSize: 15, lineHeight: 1.5, color: "rgba(255,255,255,0.88)" }}>
      <div style={{ fontWeight: 900, fontSize: 19, color: c.text }}>Who leads the raid?</div>
      <div style={{ marginBottom: 12 }}>{squad.length < SQUAD ? <>20 ants go on a raid. Your line has {squad.length} so far.</> : <><b>20 ants go: {names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0]}, with {others} {faction.name} ants.</b></>}</div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "stretch" }}>
        {/* the champion only stands in while no Rebel of yours goes */ isCast && <div style={{ ...chip(true), cursor: "default" }}>{badge(true, "Leads")}{pic(`/descent/portraits/${faction.id}.png`)}<span style={word}>{faction.name} champion</span></div>}
        {rebels.map((r, k) => <button key={r.token} type="button" disabled={disabled} aria-label={`Send Rebel #${r.token} home`} title="Send him home" onClick={() => set(picks.filter((p) => p.token !== r.token))} style={{ ...chip(true), position: "relative" }}>{badge(true, k ? "Goes too" : "Leads")}{pic(r.thumb)}<span style={word}>Rebel #{r.token}</span><i aria-hidden="true" style={{ position: "absolute", top: 32, right: 6, width: 24, height: 24, borderRadius: "50%", background: "rgba(0,0,0,0.75)", color: "#fff", fontStyle: "normal", lineHeight: "24px" }}>×</i></button>)}
        {rebels.length < MAX_REBELS && <button type="button" disabled={disabled} onClick={() => setOpen(true)} style={{ ...chip(false), borderStyle: "dashed", minHeight: 150, display: "grid", placeContent: "center", gap: 6 }}><b style={{ fontSize: 34, lineHeight: 1 }}>+</b><span style={{ fontSize: 14, lineHeight: 1.25, padding: "0 8px" }}>{rebels.length ? "Another Rebel" : "Bring your Rebel"}</span></button>}
      </div>
      {rebels.length > 0 && <div style={{ marginTop: 8, fontSize: 14, color: "rgba(255,255,255,0.78)" }}>Tap a Rebel to send him home. With none of yours, the {faction.name} champion leads.</div>}
      {open && <MyRebels go="Bring him on the raid" onClose={() => setOpen(false)} onPick={bring} />}
      {picks.map((p, q) => { const seat = at[q], is = (squad[seat] as Role) || p.role; return (
        <div key={p.token || "cast"} style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.12)" }}>
          <div style={{ marginBottom: 7 }}><b>What does {names[q]} do?</b> {seat >= 0 ? `He is number ${seat + 1} in the line.` : "Add ants to the line to give him a place."}</div>
          <div role="group" aria-label={`What ${names[q]} does`} style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
            {CHOICES.map((r) => { const on = is === r; return <button key={r} type="button" disabled={disabled} aria-pressed={on} onClick={() => role(q, r)} style={{ ...btn, fontSize: 14, border: `2px solid ${on ? c.primary : "rgba(255,255,255,0.18)"}`, background: on ? c.primary : "rgba(255,255,255,0.05)", color: on ? "#06120a" : "#fff" }}>{label(r)}</button>; })}
            {q > 0 && <button type="button" disabled={disabled} style={btn} onClick={() => set([p, ...picks.filter((_, k) => k !== q)])}>Let him lead</button>}
          </div>
          <div style={{ marginTop: 6, fontSize: 14, color: "rgba(255,255,255,0.78)" }}>{DOES[is]}</div>
        </div>); })}
    </section>
  );
}
