// Ant-Thony's heckle bubble: after a run he says one line (lib/server/heckle.ts writes and queues it).
// On every Playground page. It looks right after a game reports a result (it watches the page's own
// calls to the result routes), plus a slow check every 30 s. The Raid keeps the line until its battle
// has played out (components/Raid.tsx fires "pg:heckle"), so he never spoils a result.
// Tap 🔇 to mute him (saved on the server for this player); the bubble fades by itself.
import { useEffect, useRef, useState } from "react";
import { playerId } from "./BadgeToast";

// Faction Wars PvP matches end on the server (both players), so the 30 s check picks those up.
const RESULT_CALLS = /\/api\/(tunnel\/record|boards\/record|prizes\/roll|raid\/launch|faction-wars\/record)/;
const FACE = "/anthony-face.webp";

export default function HeckleBubble() {
  const [line, setLine] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [undo, setUndo] = useState(false);
  const busy = useRef(false);
  const lastLook = useRef(0);
  const soon = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mutedRef = useRef(false);

  useEffect(() => {
    let stop = false;
    const look = async (release = false) => {
      const pid = playerId();
      if (stop || busy.current || mutedRef.current || document.hidden || pid === "guest" || pid.startsWith("guest")) return;
      busy.current = true;
      lastLook.current = Date.now();
      let again = 0;
      try {
        const r = await fetch("/api/heckle/next?playerId=" + encodeURIComponent(pid) + (release ? "&release=1" : ""), { cache: "no-store" });
        const j = await r.json();
        if (j.muted) { mutedRef.current = true; setMuted(true); }
        else if (typeof j.line === "string" && j.line) { if (!stop) setLine(j.line); }
        else if (j.waitMs) again = Math.min(15000, Math.max(200, Number(j.waitMs)));
        else if (j.hold && !holdTimer.current) {
          // the Raid is still playing: wait for its signal (or give up waiting after 50 s)
          holdTimer.current = setTimeout(() => { holdTimer.current = null; void look(true); }, 50_000);
        }
      } catch { /* next time */ }
      busy.current = false;
      if (again && !stop) setTimeout(() => void look(), again);
    };

    // a game just reported a result: look right after (at most once every 4 s)
    const orig = window.fetch;
    const wrapped: typeof window.fetch = async (input, init) => {
      const res = await orig(input as any, init);
      try {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : (input as Request).url;
        // several result calls in a row (a crate roll, then the record): look once, after the last one
        if (RESULT_CALLS.test(url)) { if (soon.current) clearTimeout(soon.current); soon.current = setTimeout(() => { soon.current = null; void look(); }, 900); }
      } catch { /* ok */ }
      return res;
    };
    window.fetch = wrapped;

    const onRelease = () => { if (holdTimer.current) { clearTimeout(holdTimer.current); holdTimer.current = null; } setTimeout(() => void look(true), 600); };
    window.addEventListener("pg:heckle", onRelease);
    const t = setInterval(() => void look(), 30_000);
    const onVis = () => { if (!document.hidden) void look(); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop = true;
      if (window.fetch === wrapped) window.fetch = orig;
      window.removeEventListener("pg:heckle", onRelease);
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
      if (holdTimer.current) clearTimeout(holdTimer.current);
    };
  }, []);

  // fades by itself: longer lines stay a little longer
  useEffect(() => {
    if (!line) return;
    const t = setTimeout(() => setLine(null), Math.min(11000, 4500 + line.length * 45));
    return () => clearTimeout(t);
  }, [line]);

  const setServerMute = async (m: boolean) => {
    try {
      await fetch("/api/heckle/mute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ playerId: playerId(), muted: m }) });
    } catch { /* ok */ }
  };
  const mute = async () => {
    mutedRef.current = true;
    setMuted(true);
    setLine(null);
    setUndo(true);
    setTimeout(() => setUndo(false), 6000);
    await setServerMute(true);
  };
  const unmute = async () => {
    mutedRef.current = false;
    setMuted(false);
    setUndo(false);
    await setServerMute(false);
  };

  if (undo) {
    return (
      <div role="status" style={{ position: "fixed", left: "calc(12px + env(safe-area-inset-left, 0px))", bottom: "calc(86px + env(safe-area-inset-bottom, 0px))", zIndex: 9998, display: "flex", alignItems: "center", gap: 10, padding: "8px 10px 8px 14px", borderRadius: 999, background: "#07080d", border: "1px solid rgba(251,191,36,.6)", color: "#f1ece4", font: "600 13px system-ui, sans-serif" }}>
        Ant-Thony muted.
        <button type="button" onClick={() => void unmute()} style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid #fbbf24", background: "transparent", color: "#fbbf24", font: "700 12px system-ui, sans-serif", cursor: "pointer" }}>Undo</button>
      </div>
    );
  }
  if (!line || muted) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      onClick={() => setLine(null)}
      style={{
        position: "fixed", left: "calc(12px + env(safe-area-inset-left, 0px))", bottom: "calc(86px + env(safe-area-inset-bottom, 0px))", zIndex: 9998,
        display: "flex", alignItems: "flex-end", gap: 10, maxWidth: "min(380px, calc(100vw - 24px))", cursor: "pointer",
        animation: "pgHeckleIn .45s cubic-bezier(.3,1.5,.5,1) backwards",
      }}
    >
      <style>{`@keyframes pgHeckleIn{from{opacity:0;transform:translateY(24px) scale(.9)}to{opacity:1}}`}</style>
      <img src={FACE} alt="Ant-Thony" width={52} height={52} style={{ width: 52, height: 52, borderRadius: "50%", flex: "0 0 auto", border: "2px solid #fbbf24", boxShadow: "0 0 18px rgba(251,191,36,.45)" }} />
      <div
        style={{
          position: "relative", padding: "10px 38px 10px 14px", borderRadius: "16px 16px 16px 4px",
          background: "linear-gradient(180deg,#1a0d0d,#07080d)", border: "1.5px solid #fbbf24", color: "#f1ece4",
          boxShadow: "0 0 0 4px rgba(0,0,0,.35), 0 0 30px rgba(251,191,36,.25)",
        }}
      >
        <div style={{ font: "800 10px system-ui, sans-serif", letterSpacing: ".2em", color: "#fbbf24", marginBottom: 3 }}>ANT-THONY</div>
        <div style={{ font: "600 14px/1.35 system-ui, sans-serif" }}>{line}</div>
        <button
          type="button"
          aria-label="Mute Ant-Thony"
          title="Mute Ant-Thony"
          onClick={(e) => { e.stopPropagation(); void mute(); }}
          style={{ position: "absolute", top: 6, right: 6, width: 28, height: 28, borderRadius: "50%", border: "1px solid rgba(255,255,255,.18)", background: "rgba(0,0,0,.45)", color: "#f1ece4", fontSize: 13, cursor: "pointer", display: "grid", placeItems: "center" }}
        >
          🔇
        </button>
      </div>
    </div>
  );
}
