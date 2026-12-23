// components/Raid3D/CaptainPicker.tsx — who leads the raid: your faction's champion, or Rebels you forged in Universe.
// The first pick is the captain. Each takes one of the 20 spots, in the role you give him, with that role's gear and odds.
import React, { useCallback, useEffect, useState } from "react";
import WalletProof from "../arena/WalletProof";
import { CHAMPS } from "../SiegeWar/kits";

export type Role = "scout" | "soldier" | "carrier" | "guard" | "bomber";
export type CaptainPick = { kind: "cast" | "rebel"; token?: string; buildId?: string; thumb?: string | null; role: Role };
export type BattleCaptain = { i: number; url: string; name: string; sub: string };
type Mine = { wallet: string | null; owned: number; rebels: { token: string; buildId: string; thumb: string | null }[]; open: boolean };
export const MAX_REBELS = 5;
const KEY = "ra:raid:captains", ROLES: Role[] = ["soldier", "scout", "guard", "carrier", "bomber"];
const GEAR: Record<Role, string> = { scout: "Torch", soldier: "Sword", guard: "Shield", carrier: "Loot pack", bomber: "Powder keg" };

export const loadPicks = (): CaptainPick[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); if (Array.isArray(v) && v.length) return v.filter((p) => ROLES.includes(p?.role) && (p.kind === "cast" || (p.kind === "rebel" && /^\d+$/.test(p.token)))).slice(0, MAX_REBELS + 1); } catch { /* ok */ } return [{ kind: "cast", role: "soldier" }]; };
const savePicks = (p: CaptainPick[]) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ok */ } };
const modelUrl = (p: CaptainPick) => `/api/rebels/model?token=${p.token}&build=${encodeURIComponent(p.buildId || "")}&kind=raid`;

/** the spot in the marching order each pick takes: the first free ant of its role, else the first free ant */
export function seats(picks: CaptainPick[], squad: string[]): number[] {
  const used = new Set<number>(); return picks.map((p) => { let i = squad.findIndex((r, q) => r === p.role && !used.has(q)); if (i < 0) i = squad.findIndex((_, q) => !used.has(q)); if (i >= 0) used.add(i); return i; });
}
export function captainsFor(picks: CaptainPick[], squad: string[], factionId: string, factionName: string): BattleCaptain[] {
  const at = seats(picks, squad);
  return picks.map((p, q) => ({ i: at[q], url: p.kind === "cast" ? ((CHAMPS as any)[factionId] ? `/siege-war/m/champ_${factionId}.glb` : "") : modelUrl(p), name: p.kind === "cast" ? `${factionName} champion` : `Rebel #${p.token}`, sub: q === 0 ? "Your captain" : "Your Rebel" })).filter((c) => c.i >= 0 && c.url);
}

export default function CaptainPicker({ picks, onChange, squad, faction, disabled }: { picks: CaptainPick[]; onChange: (p: CaptainPick[]) => void; squad: string[]; faction: any; disabled: boolean }) {
  const [mine, setMine] = useState<Mine | null>(null), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [num, setNum] = useState(""), [link, setLink] = useState(false);
  const c = faction.colors, cast = !!(CHAMPS as any)[faction.id];
  const set = (p: CaptainPick[]) => { const v: CaptainPick[] = p.length ? p : [{ kind: "cast", role: "soldier" }]; onChange(v); savePicks(v); };
  const load = useCallback(async () => { try { const j = await (await fetch("/api/rebels/mine", { cache: "no-store" })).json(); if (j?.ok) { setMine(j); if (!j.wallet) setLink(false); } else setMsg(j?.error || ""); } catch { /* the champion still leads */ } }, []);
  useEffect(() => { void load(); }, [load]);
  // on the live site a remembered Rebel must still be in the wallet
  useEffect(() => { if (!mine || mine.open) return; const ok = new Map(mine.rebels.map((r) => [r.token, r])); const v = picks.filter((p) => p.kind === "cast" || ok.has(p.token!)); if (v.length !== picks.length) set(v); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [mine]);

  const toggle = (r: { token: string; buildId: string; thumb: string | null }) => {
    const on = picks.some((p) => p.token === r.token); if (on) return set(picks.filter((p) => p.token !== r.token));
    const rebels = picks.filter((p) => p.kind === "rebel"); if (rebels.length >= MAX_REBELS) return setMsg(`Up to ${MAX_REBELS} Rebels can march at once.`);
    setMsg(""); const p: CaptainPick = { kind: "rebel", ...r, role: ROLES[rebels.length % ROLES.length] }; void fetch(modelUrl(p)).catch(() => {}); set([...rebels, p]); // the first Rebel takes over from the champion
  };
  const add = async () => { const t = num.replace(/\D/g, ""); if (!t || busy) return; setBusy(true); setMsg(""); try { const j = await (await fetch(`/api/rebels/mine?token=${t}`, { cache: "no-store" })).json(); if (!j?.ok) return setMsg(j?.error || "Try again."); setNum(""); if (!picks.some((p) => p.token === t)) toggle(j.rebels[0]); } catch { setMsg("Universe did not answer. Try again."); } finally { setBusy(false); } };

  const at = seats(picks, squad), btn: React.CSSProperties = { fontFamily: "inherit", fontSize: 12, fontWeight: 800, padding: "9px 14px", minHeight: 40, borderRadius: 10, border: `1px solid ${c.primary}55`, background: c.bg, color: c.text, cursor: disabled ? "default" : "pointer" };
  const chip = (on: boolean): React.CSSProperties => ({ ...btn, padding: 0, width: 84, overflow: "hidden", border: `2px solid ${on ? c.primary : "rgba(255,255,255,0.12)"}`, background: "rgba(0,0,0,0.35)", color: on ? c.text : "rgba(255,255,255,0.7)", textAlign: "center" });
  const pic = (src?: string | null) => <div style={{ width: "100%", height: 84, background: "#14181f" }}>{src ? <img src={src} alt="" onError={(e) => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : null}</div>;
  const list = [...(mine?.rebels || []), ...picks.filter((p) => p.kind === "rebel" && !mine?.rebels.some((r) => r.token === p.token)).map((p) => ({ token: p.token!, buildId: p.buildId!, thumb: p.thumb || null }))];
  const isCast = picks[0]?.kind === "cast";
  return (
    <section aria-label="Your captain" style={{ marginBottom: 16, padding: 14, borderRadius: 14, background: "rgba(0,0,0,0.35)", border: `1px solid ${c.primary}33`, fontSize: 13, lineHeight: 1.5, color: "rgba(255,255,255,0.8)" }}>
      <div style={{ fontWeight: 900, fontSize: 15, color: c.text }}>Your captain</div>
      <div style={{ marginBottom: 10 }}>Send your faction&apos;s champion, or Rebels you forged in Universe. Each takes one of your 20 spots with the same odds as anyone in that role. If he falls he is knocked out, never lost.</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "stretch" }}>
        <button type="button" disabled={disabled} aria-pressed={isCast} onClick={() => set([{ kind: "cast", role: picks[0]?.role || "soldier" }])} style={chip(isCast)}>{pic(faction.roles?.soldier?.img)}<span style={{ display: "block", padding: "6px 4px", fontSize: 11 }}>{faction.name} champion</span></button>
        {list.map((r) => { const on = picks.some((p) => p.token === r.token); return <button key={r.token} type="button" disabled={disabled} aria-pressed={on} onClick={() => toggle(r)} style={chip(on)}>{pic(r.thumb)}<span style={{ display: "block", padding: "6px 4px", fontSize: 11 }}>Rebel #{r.token}</span></button>; })}
      </div>
      {!cast && isCast && <div style={{ marginTop: 8 }}>The {faction.name} champion is still being forged, so a soldier leads for now.</div>}
      {mine && !mine.wallet && !link && <div style={{ marginTop: 10 }}><button type="button" disabled={disabled} style={btn} onClick={() => setLink(true)}>Show my forged Rebels</button></div>}
      {link && !mine?.wallet && <div style={{ marginTop: 10 }}><WalletProof buttonStyle={btn} onDone={() => { setLink(false); void load(); }} /></div>}
      {mine?.wallet && !mine.rebels.length && <div style={{ marginTop: 8 }}>{mine.owned ? `You hold ${mine.owned} Rebel${mine.owned === 1 ? "" : "s"}, and none is forged yet. Forge one in Universe and it can lead your raid.` : `No Rebels in ${mine.wallet}.`}</div>}
      {mine?.open && <form onSubmit={(e) => { e.preventDefault(); void add(); }} style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}><input value={num} onChange={(e) => setNum(e.target.value)} inputMode="numeric" aria-label="Rebel number" placeholder="Rebel number" disabled={disabled} style={{ width: 140, fontSize: 16, padding: "8px 12px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(0,0,0,0.5)", color: "white" }} /><button style={btn} disabled={disabled || busy}>{busy ? "Looking" : "Bring him"}</button><span style={{ alignSelf: "center", opacity: 0.7 }}>Test site only: any forged Rebel</span></form>}
      {msg && <div role="status" style={{ marginTop: 8, color: "#fca5a5" }}>{msg}</div>}
      <div style={{ marginTop: 12, display: "grid", gap: 6 }}>
        {picks.map((p, q) => { const seat = at[q], role = (squad[seat] as Role) || p.role, off = seat >= 0 && role !== p.role; return (
          <div key={p.token || "cast"} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <b style={{ minWidth: 118 }}>{p.kind === "cast" ? `${faction.name} champion` : `Rebel #${p.token}`}</b>
            <label style={{ display: "flex", gap: 6, alignItems: "center" }}>marches as <select value={p.role} disabled={disabled} onChange={(e) => set(picks.map((x, k) => (k === q ? { ...x, role: e.target.value as Role } : x)))} style={{ fontSize: 14, padding: "7px 10px", borderRadius: 8, background: "#10151d", color: "white", border: `1px solid ${c.primary}55` }}>{ROLES.map((r) => <option key={r} value={r}>{(faction.roles?.[r]?.label || r) + " · " + GEAR[r]}</option>)}</select></label>
            <span style={{ opacity: 0.75 }}>{q === 0 ? "Captain. " : ""}{seat < 0 ? "Fill your squad to give him a spot" : off ? `No ${p.role} in your squad, so he takes spot ${seat + 1} (${role})` : `Spot ${seat + 1}`}</span>
            {q > 0 && <button type="button" disabled={disabled} style={{ ...btn, minHeight: 32, padding: "5px 10px" }} onClick={() => set([p, ...picks.filter((_, k) => k !== q)])}>Make captain</button>}
          </div>); })}
      </div>
    </section>
  );
}
