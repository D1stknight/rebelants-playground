// components/Raid3D/CaptainPicker.tsx — who leads the raid: your faction's champion, or Rebels you forged in Universe.
// The first pick is the captain. Each takes one of the 20 spots, in the role you give him, with that role's gear and odds.
// Rebels are chosen on the same "Your Rebels" screen as in every game (arena/MyRebels.tsx); they carry their Forge weapon.
import React, { useEffect, useState } from "react";
import MyRebels from "../arena/MyRebels";
import { CHAMPS } from "../SiegeWar/kits";

export type Role = "scout" | "soldier" | "carrier" | "guard" | "bomber" | "archer";
export type CaptainPick = { kind: "cast" | "rebel"; token?: string; buildId?: string; thumb?: string | null; /** the body and the weapon he comes with */ light?: string; weapon?: string; faction?: string; role: Role; /** his place in the line, 0 to 19 */ at?: number };
export type BattleCaptain = { i: number; url: string; raw?: string; weapon?: string; faction?: string; name: string; sub: string };
export const MAX_REBELS = 5;
const KEY = "ra:raid:captains", ROLES: Role[] = ["soldier", "scout", "guard", "carrier", "bomber", "archer"];
export const loadPicks = (): CaptainPick[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); if (Array.isArray(v) && v.length) return v.filter((p) => ROLES.includes(p?.role) && (p.kind === "cast" || (p.kind === "rebel" && /^\d+$/.test(p.token)))).slice(0, MAX_REBELS + 1); } catch { /* ok */ } return [{ kind: "cast", role: "soldier" }]; };
export const savePicks = (p: CaptainPick[]) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ok */ } };
const modelUrl = (p: CaptainPick) => p.light || `/api/rebels/model?token=${p.token}&build=${encodeURIComponent(p.buildId || "")}&kind=raid`;

/** the place in the line of each pick: the one he was put on, else the first soldier's that is free */
export function seats(picks: CaptainPick[], squad: string[]): number[] {
  const used = new Set<number>(), own = picks.map((p) => { const i = p.at; if (typeof i !== "number" || !(i in squad) || used.has(i)) return -1; used.add(i); return i; });
  return own.map((i) => { if (i >= 0) return i; let f = squad.findIndex((r, q) => r === "soldier" && !used.has(q)); if (f < 0) f = squad.findIndex((_, q) => !used.has(q)); if (f >= 0) used.add(f); return f; });
}
export function captainsFor(picks: CaptainPick[], squad: string[], factionId: string, factionName: string): BattleCaptain[] {
  const at = seats(picks, squad);
  return picks.map((p, q) => ({ i: at[q], url: p.kind === "cast" ? ((CHAMPS as any)[factionId] ? `/siege-war/m/champ_${factionId}.glb` : "") : modelUrl(p), weapon: p.weapon, faction: p.kind === "cast" ? factionId : p.faction, name: p.kind === "cast" ? `${factionName} champion` : `Rebel #${p.token}`, sub: q === 0 ? "Your captain" : "Your Rebel" })).filter((c) => c.i >= 0 && c.url);
}

const kind = (r?: string) => (r ? r.charAt(0).toUpperCase() + r.slice(1) : "");
/** who goes: the faction's champion, or your own Rebels in his place. What each one does is decided in the line (SquadBuilder.tsx) */
export default function CaptainPicker({ picks, onChange, squad, faction, disabled, onShow }: { picks: CaptainPick[]; onChange: (p: CaptainPick[]) => void; squad: string[]; faction: any; disabled: boolean; /** show him in the line */ onShow: (place: number) => void }) {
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
    // everyone keeps his place; the newcomer takes a soldier's
    const at = seats(picks, squad); set([...rebels.map((r) => ({ ...r, at: at[picks.indexOf(r)] })), { kind: "rebel", token: t, light: g.light, weapon: g.weapon, faction: g.faction, thumb: g.thumb, role: "soldier", ...(isCast ? { at: at[0] } : {}) }]); return ""; // the first Rebel takes over from the champion
  };
  const at = seats(picks, squad), card: React.CSSProperties = { position: "relative", display: "flex", alignItems: "center", gap: 9, height: 62, borderRadius: 11, overflow: "hidden", border: "2px solid rgba(251,191,36,.75)", background: "rgba(0,0,0,.4)" };
  const pic = (src?: string | null) => <span style={{ width: 50, height: "100%", flex: "none", background: "linear-gradient(180deg,#2a2430,#100d14)" }}>{src ? <img src={src} alt="" draggable={false} onError={(e) => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 12%", display: "block" }} /> : null}</span>;
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 14, lineHeight: 1.3, color: "rgba(255,255,255,.9)" }}>
      {picks.map((p, q) => { const who = p.kind === "cast" ? `${faction.name} champion` : `Rebel #${p.token}`; return (
        <div key={p.token || "cast"} style={card}>
          <button type="button" disabled={disabled} onClick={() => onShow(at[q])} aria-label={`${who}, ${kind(squad[at[q]])}, place ${at[q] + 1}. Show him in the line`} style={{ font: "inherit", color: "inherit", display: "flex", alignItems: "center", gap: 9, height: "100%", padding: 0, paddingRight: p.kind === "rebel" ? 2 : 13, border: 0, background: "none", cursor: "pointer", textAlign: "left" }}>
            {pic(p.kind === "cast" ? `/descent/portraits/${faction.id}.png` : p.thumb)}<span><b style={{ fontSize: 15, color: "#fbbf24" }}>{p.kind === "cast" ? "Champion" : `#${p.token}`}</b>{q === 0 ? " leads" : ""}<br />{kind(squad[at[q]])}, place {at[q] + 1}</span>
          </button>
          {p.kind === "rebel" && <button type="button" disabled={disabled} aria-label={`Send ${who} home`} title="Send him home" onClick={() => set(picks.map((x, k) => ({ ...x, at: at[k] })).filter((x) => x.token !== p.token))} style={{ font: "inherit", fontSize: 20, width: 36, height: "100%", border: 0, background: "rgba(255,255,255,.08)", color: "#fff", cursor: "pointer" }}>×</button>}
        </div>); })}
      {rebels.length < MAX_REBELS && <button type="button" disabled={disabled} onClick={() => setOpen(true)} style={{ ...card, font: "inherit", fontWeight: 800, fontSize: 15, border: `2px dashed ${c.primary}`, color: "#fff", cursor: "pointer", padding: "0 15px" }}><span style={{ fontSize: 26, lineHeight: 1 }}>+</span>{rebels.length ? "Another Rebel" : "Bring your Rebel"}</button>}
      {open && <MyRebels go="Bring him on the raid" onClose={() => setOpen(false)} onPick={bring} />}
    </div>
  );
}
