// components/Raid3D/CaptainPicker.tsx — every platoon has a captain: any character of the game, or a Rebel you forged in Universe.
// Where nobody is chosen, the faction's own champion leads. The first pick leads the whole raid. Captains change nothing about the odds.
// Rebels are chosen on the same "Your Rebels" screen as in every game (arena/MyRebels.tsx); they carry their Forge weapon.
import React, { useEffect, useState } from "react";
import MyRebels from "../arena/MyRebels";
import { CHAMPS } from "../SiegeWar/kits";

export type Role = "scout" | "soldier" | "carrier" | "guard" | "bomber" | "archer";
export type CaptainPick = { kind: "cast" | "rebel"; token?: string; buildId?: string; thumb?: string | null; /** the body and the weapon he comes with */ light?: string; weapon?: string; faction?: string; role: Role; /** his place in the line, 0 to 19 */ at?: number };
export type BattleCaptain = { i: number; url: string; raw?: string; weapon?: string; faction?: string; name: string; sub: string; /** the faction's own captain, where nobody was chosen */ plain?: boolean };
const KEY = "ra:raid:captains", ROLES: Role[] = ["soldier", "scout", "guard", "carrier", "bomber", "archer"];
export const loadPicks = (): CaptainPick[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); if (Array.isArray(v) && v.length) return v.filter((p) => ROLES.includes(p?.role) && (p.kind === "cast" || (p.kind === "rebel" && /^\d+$/.test(p.token)))).slice(0, 20); } catch { /* ok */ } return [{ kind: "cast", role: "soldier" }]; };
export const savePicks = (p: CaptainPick[]) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ok */ } };
const modelUrl = (p: CaptainPick) => p.light || `/api/rebels/model?token=${p.token}&build=${encodeURIComponent(p.buildId || "")}&kind=raid`;

/** the place in the line of each pick: the one he was put on, else the first soldier's that is free */
export function seats(picks: CaptainPick[], squad: string[]): number[] {
  const used = new Set<number>(), own = picks.map((p) => { const i = p.at; if (typeof i !== "number" || !(i in squad) || used.has(i)) return -1; used.add(i); return i; });
  return own.map((i) => { if (i >= 0) return i; let f = squad.findIndex((r, q) => r === "soldier" && !used.has(q)); if (f < 0) f = squad.findIndex((_, q) => !used.has(q)); if (f >= 0) used.add(f); return f; });
}
export function captainsFor(picks: CaptainPick[], squad: string[], factionId: string, factionName: string): BattleCaptain[] {
  const at = seats(picks, squad);
  const cast = (f: string) => ((CHAMPS as any)[f] ? `/siege-war/m/champ_${f}.glb` : ""), had = new Set(at);
  const own: BattleCaptain[] = squad.map((_, i) => ({ i, url: cast(factionId), faction: factionId, name: factionName, sub: "", plain: true })).filter((c) => !had.has(c.i));
  return [...picks.map((p, q) => ({ i: at[q], url: p.kind === "cast" ? cast(p.faction || factionId) : modelUrl(p), weapon: p.weapon, faction: p.kind === "cast" ? p.faction || factionId : p.faction, name: p.kind === "cast" ? (p.faction ? kind(p.faction) : `${factionName} champion`) : `Rebel #${p.token}`, sub: q === 0 ? "Leads the raid" : "Captain" })), ...own].filter((c) => c.i >= 0 && c.url);
}

const kind = (r?: string) => (r ? r.charAt(0).toUpperCase() + r.slice(1) : "");
export const CAST = ["ashigaru", "ronin", "samurai", "bushi", "warrior", "shogun", "buke", "kenshi", "wokou", "sohei", "yamabushi"];
/** what a pick is called and looks like, everywhere on the page */
export const faceOf = (p: CaptainPick, factionId: string) => (p.kind === "rebel" ? { name: `#${p.token}`, pic: p.thumb || "" } : { name: p.faction ? kind(p.faction) : "Champion", pic: `/descent/portraits/${p.faction || factionId}.png` });
const keyOf = (p: CaptainPick) => p.token || `${p.faction || "own"}-${p.at ?? ""}`;
/** place = the platoon a captain is being chosen for (null: the window is shut) */
export default function CaptainPicker({ picks, onChange, squad, faction, disabled, onShow, place, onPlace }: { picks: CaptainPick[]; onChange: (p: CaptainPick[]) => void; squad: string[]; faction: any; disabled: boolean; /** show him in the line */ onShow: (place: number) => void; place: number | null; onPlace: (i: number | null) => void }) {
  const [mine, setMine] = useState(false), c = faction.colors, isOwn = (p: CaptainPick) => p.kind === "cast" && !p.faction, chosen = picks.filter((p) => !isOwn(p)), at = seats(picks, squad);
  const set = (p: CaptainPick[]) => { const v: CaptainPick[] = p.length ? p : [{ kind: "cast", role: "soldier" }]; onChange(v); savePicks(v); };
  // on the live site a remembered Rebel must still be in the wallet; and if he was forged again since, he comes as he is now
  useEffect(() => { let off = false; const had = loadPicks(); if (!had.some((p) => p.kind === "rebel")) return;
    void (async () => { try { const m = await (await fetch("/api/rebels/mine", { cache: "no-store" })).json(); if (off || !m?.ok) return; const ok = new Set((m.rebels || []).map((r: any) => String(r.token))); let v = m.open ? had : had.filter((p) => p.kind === "cast" || ok.has(p.token!));
      v = await Promise.all(v.map(async (p) => { if (p.kind === "cast") return p; const g = await (await fetch(`/api/siege/rebel?token=${p.token}`, { cache: "no-store" })).json().catch(() => null); return g?.ok ? { ...p, light: g.light, weapon: g.weapon, faction: g.faction } : p; })); if (!off && JSON.stringify(v) !== JSON.stringify(had)) set(v); } catch { /* the champion still leads */ } })();
    return () => { off = true; }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  /** everyone else keeps his place; whoever led this platoon goes home */
  const put = (i: number, n: CaptainPick | null) => { const rest = picks.map((p, q) => ({ ...p, at: at[q] })).filter((p) => !isOwn(p) && p.at !== i && (!n?.token || p.token !== n.token)); const led = picks[0] && !isOwn(picks[0]) && at[0] === i; set(n ? (led ? [{ ...n, at: i }, ...rest] : [...rest, { ...n, at: i }]) : rest); };
  const bring = async (t: string) => { const i = place ?? 0; const g = await (await fetch(`/api/siege/rebel?token=${t}`, { cache: "no-store" })).json().catch(() => null); if (!g?.ok) return g?.error || "Universe did not answer. Try again."; put(i, { kind: "rebel", token: t, light: g.light, weapon: g.weapon, faction: g.faction, thumb: g.thumb, role: "soldier" }); onPlace(null); return ""; };
  /** the next platoon still led by the faction's own champion: soldiers first */
  const next = () => { const has = new Set(picks.map((p, q) => (isOwn(p) ? -1 : at[q]))); const f = (ok: (r: string) => boolean) => squad.findIndex((r, i) => ok(r) && !has.has(i)); const i = f((r) => r === "soldier"); return i >= 0 ? i : f(() => true); };
  useEffect(() => { if (place === null) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !mine) onPlace(null); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [place, mine, onPlace]);
  const card: React.CSSProperties = { position: "relative", display: "flex", alignItems: "center", gap: 8, height: 54, borderRadius: 11, overflow: "hidden", border: "2px solid rgba(251,191,36,.75)", background: "rgba(0,0,0,.4)", flex: "none" };
  const pic = (src?: string | null) => <span style={{ width: 44, height: "100%", flex: "none", background: "linear-gradient(180deg,#2a2430,#100d14)" }}>{src ? <img src={src} alt="" draggable={false} onError={(e) => { (e.target as HTMLImageElement).style.visibility = "hidden"; }} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 12%", display: "block" }} /> : null}</span>;
  const now = place === null ? null : picks.find((p, q) => !isOwn(p) && at[q] === place) || null;
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, lineHeight: 1.3, color: "rgba(255,255,255,.9)", flexWrap: chosen.length > 4 ? "nowrap" : "wrap", overflowX: "auto", maxWidth: "100%", scrollbarWidth: "thin" }}>
      {picks.map((p, q) => { const f = faceOf(p, faction.id); return (
        <div key={keyOf(p)} style={card}>
          <button type="button" disabled={disabled} onClick={() => onShow(at[q])} aria-label={`${f.name} leads platoon ${at[q] + 1}, ${kind(squad[at[q]])}. Show it in the line`} style={{ font: "inherit", color: "inherit", display: "flex", alignItems: "center", gap: 8, height: "100%", padding: 0, paddingRight: isOwn(p) ? 12 : 2, border: 0, background: "none", cursor: "pointer", textAlign: "left" }}>
            {pic(f.pic)}<span style={{ whiteSpace: "nowrap" }}><b style={{ fontSize: 15, color: "#fbbf24" }}>{f.name}</b><br />Platoon {at[q] + 1}</span>
          </button>
          {!isOwn(p) && <button type="button" disabled={disabled} aria-label={`Send ${f.name} home`} title="Send him home" onClick={() => put(at[q], null)} style={{ font: "inherit", fontSize: 20, width: 32, height: "100%", border: 0, background: "rgba(255,255,255,.08)", color: "#fff", cursor: "pointer" }}>×</button>}
        </div>); })}
      {chosen.length < squad.length && <button type="button" disabled={disabled} onClick={() => onPlace(next())} style={{ ...card, font: "inherit", fontWeight: 800, fontSize: 15, border: `2px dashed ${c.primary}`, color: "#fff", cursor: "pointer", padding: "0 14px", whiteSpace: "nowrap" }}><span style={{ fontSize: 24, lineHeight: 1 }}>+</span>{chosen.length ? "Another captain" : "Choose captains"}</button>}
      {place !== null && !mine && (
        <div role="dialog" aria-modal="true" aria-label={`Captain of platoon ${place + 1}`} onClick={(e) => { if (e.target === e.currentTarget) onPlace(null); }} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(3,5,10,.78)", display: "grid", placeItems: "center", padding: 14 }}>
          <div style={{ width: "min(720px,100%)", maxHeight: "92vh", overflowY: "auto", borderRadius: 18, padding: 16, background: "#0c1420", border: `2px solid ${c.primary}`, color: "#fff" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}><b style={{ fontSize: 20 }}>Who leads platoon {place + 1}? <span style={{ fontWeight: 500, fontSize: 16, opacity: 0.85 }}>{kind(squad[place])}s</span></b><button type="button" autoFocus onClick={() => onPlace(null)} aria-label="Close" style={{ font: "inherit", fontSize: 24, width: 42, height: 42, borderRadius: 10, border: "1px solid rgba(255,255,255,.3)", background: "rgba(255,255,255,.08)", color: "#fff", cursor: "pointer" }}>×</button></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(96px,1fr))", gap: 9 }}>
              <button type="button" onClick={() => setMine(true)} style={{ font: "inherit", fontWeight: 800, fontSize: 16, lineHeight: 1.2, minHeight: 138, borderRadius: 12, border: "2px dashed #fbbf24", background: now?.kind === "rebel" ? "rgba(251,191,36,.3)" : "rgba(251,191,36,.1)", color: "#ffe2a0", cursor: "pointer", padding: 8 }}><span style={{ display: "block", fontSize: 30 }}>+</span>{now?.kind === "rebel" ? `#${now.token}, change` : "Your own Rebel"}</button>
              {CAST.map((id) => { const on = now ? now.kind === "cast" && now.faction === id : id === faction.id; return (
                <button key={id} type="button" aria-pressed={on} onClick={() => { put(place, id === faction.id ? null : { kind: "cast", faction: id, role: "soldier" }); onPlace(null); }} style={{ font: "inherit", padding: 0, borderRadius: 12, overflow: "hidden", border: `2px solid ${on ? "#fbbf24" : "rgba(255,255,255,.2)"}`, background: "linear-gradient(180deg,#2a2430,#100d14)", color: on ? "#fbbf24" : "#fff", cursor: "pointer" }}>
                  <img src={`/descent/portraits/${id}.png`} alt="" draggable={false} style={{ display: "block", width: "100%", height: 104, objectFit: "cover", objectPosition: "50% 12%" }} /><b style={{ display: "block", fontSize: 14.5, padding: "5px 2px 7px" }}>{kind(id)}</b></button>); })}
            </div>
            <p style={{ margin: "12px 0 0", fontSize: 14.5, opacity: 0.88 }}>Captains lead and fight in front. They don't change your chances.</p>
          </div>
        </div>)}
      {mine && <MyRebels go={`Lead platoon ${(place ?? 0) + 1}`} onClose={() => { setMine(false); }} onPick={async (t) => { const e = await bring(t); if (!e) setMine(false); return e; }} />}
    </div>
  );
}
