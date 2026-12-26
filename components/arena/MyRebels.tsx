// components/arena/MyRebels.tsx — "Your Rebels": the Rebels a player forged in Universe, as pictures to press. One wallet
// signature shows them (api/rebels/prove-wallet, remembered); each game says what picking one does.
import React, { useCallback, useEffect, useState } from "react";
import WalletProof from "./WalletProof";

type Rebel = { token: string; buildId: string; thumb: string | null };
type Mine = { ok: boolean; wallet: string | null; owned: number; rebels: Rebel[]; open: boolean; error?: string };
export const FORGE_URL = "https://rebeluniverse.io";
const btn: React.CSSProperties = { fontFamily: "inherit", fontSize: 15, fontWeight: 700, padding: "10px 18px", minHeight: 44, borderRadius: 10, border: "1px solid rgba(255,214,150,.4)", background: "rgba(255,214,150,.1)", color: "#f7e6c4", cursor: "pointer" };

/** onPick returns "" when the Rebel is in, or what went wrong */
export default function MyRebels({ onPick, onClose, line }: { onPick: (token: string) => Promise<string>; onClose: () => void; line: string }) {
  const [mine, setMine] = useState<Mine | null>(null), [msg, setMsg] = useState(""), [busy, setBusy] = useState(""), [num, setNum] = useState("");
  const load = useCallback(async () => { setMsg(""); try { const j = (await (await fetch("/api/rebels/mine", { cache: "no-store" })).json()) as Mine; if (j?.ok) setMine(j); else setMsg(j?.error || "Universe did not answer. Try again."); } catch { setMsg("Universe did not answer. Try again."); } }, []);
  useEffect(() => { void load(); const esc = (e: KeyboardEvent) => { e.stopPropagation(); if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", esc, true); return () => window.removeEventListener("keydown", esc, true); }, [load, onClose]);
  const pick = async (t: string) => { if (busy || !t) return; setBusy(t); setMsg(""); let e = ""; try { e = await onPick(t); } catch { e = "That Rebel could not be loaded. Try again."; } setBusy(""); if (e) setMsg(e); else onClose(); };
  const none = mine?.wallet && !mine.rebels.length;
  return (
    <div role="dialog" aria-modal="true" aria-label="Your Rebels" style={{ position: "fixed", inset: 0, zIndex: 80, overflow: "auto", background: "rgba(8,6,6,.975)", color: "#f3ece2", font: '500 16px/1.5 "Zen Kaku Gothic New",system-ui,sans-serif', userSelect: "none", touchAction: "pan-y" }}>
      <div style={{ maxWidth: 860, margin: "0 auto", padding: "calc(28px + env(safe-area-inset-top)) 20px calc(40px + env(safe-area-inset-bottom))", display: "grid", gap: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}><h2 style={{ margin: 0, font: '800 34px/1.15 "Shippori Mincho B1",serif', color: "#f1dcae" }}>Your Rebels</h2><button type="button" style={btn} onClick={onClose}>Close</button></div>
        <div>{line}</div>
        {!mine && !msg && <div>Looking for your Rebels…</div>}
        {mine && !mine.wallet && <div style={{ display: "grid", gap: 10 }}><b>Connect the wallet that holds your Rebels.</b><WalletProof buttonStyle={btn} onDone={() => { setMine(null); void load(); }} /></div>}
        {!!mine?.rebels.length && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(132px,1fr))", gap: 12 }}>
          {mine.rebels.map((r) => <button key={r.token} type="button" disabled={!!busy} aria-label={`Rebel #${r.token}`} onClick={() => void pick(r.token)} style={{ ...btn, padding: 0, overflow: "hidden", opacity: busy && busy !== r.token ? 0.45 : 1, borderColor: busy === r.token ? "#ff9a3c" : "rgba(255,214,150,.3)" }}>
            <span style={{ display: "block", aspectRatio: "3 / 4", background: "#171315" }}>{r.thumb && <img src={r.thumb} alt="" loading="lazy" draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}</span>
            <span style={{ display: "block", padding: "8px 4px" }}>{busy === r.token ? "On the way…" : `#${r.token}`}</span></button>)}
        </div>}
        {none && <div>{mine!.owned ? `You hold ${mine!.owned} Rebel${mine!.owned === 1 ? "" : "s"} in ${mine!.wallet}, and none is forged yet.` : `There are no Rebels in ${mine!.wallet}.`}</div>}
        {mine && (none || !mine.wallet) && <div>Not forged yet? <a href={FORGE_URL} target="_blank" rel="noreferrer" style={{ color: "#ffc27a" }}>Forge your Rebel in Rebel Universe</a>, then come back here.</div>}
        {mine?.open && <form onSubmit={(e) => { e.preventDefault(); void pick(num.replace(/\D/g, "")); }} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", borderTop: "1px solid rgba(255,255,255,.12)", paddingTop: 16 }}><label htmlFor="rebno">Test site only, any forged Rebel:</label><input id="rebno" value={num} onChange={(e) => setNum(e.target.value)} inputMode="numeric" placeholder="Number" style={{ width: 120, fontSize: 16, padding: "9px 12px", borderRadius: 10, border: "1px solid rgba(255,255,255,.3)", background: "rgba(0,0,0,.5)", color: "#fff", userSelect: "text" }} /><button type="submit" style={btn} disabled={!!busy}>{busy && busy === num.replace(/\D/g, "") ? "On the way…" : "Bring it in"}</button></form>}
        {msg && <div role="status" style={{ color: "#ffb0a0" }}>{msg}</div>}
      </div>
    </div>
  );
}
