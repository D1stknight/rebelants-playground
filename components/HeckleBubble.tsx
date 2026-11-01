// Ant-Thony's heckle bubble: after a run he says one line (lib/server/heckle.ts writes and queues it).
// On every Playground page. It looks right after a game reports a result (it watches the page's own
// calls to the result routes), plus a slow check every 30 s. The Raid keeps the line until its battle
// has played out (components/Raid.tsx fires "pg:heckle"), so he never spoils a result.
// It stays at the top until closed (×, or swipe it away); 🔇 mutes him (saved on the server for this player).
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/router";
import { playerId } from "./BadgeToast";

// Faction Wars PvP matches end on the server (both players), so the 30 s check picks those up.
const RESULT_CALLS = /\/api\/(tunnel\/record|boards\/record|prizes\/roll|raid\/launch|faction-wars\/record)/;
const FACE = "/anthony-mic.webp"; // him with the mic (spotlight poster), Miguel Nov 1

export default function HeckleBubble() {
  const [line, setLine] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [undo, setUndo] = useState(false);
  const router = useRouter();
  const onHome = router.pathname === "/" || router.pathname === "/hall";
  const busy = useRef(false);
  const lastLook = useRef(0);
  const soon = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mutedRef = useRef(false);

  // Muted players get a way back: on the Playground home and the Hall a small "Turn him back on" chip shows.
  useEffect(() => {
    const pid = playerId();
    if (pid === "guest" || pid.startsWith("guest")) return;
    fetch("/api/heckle/mute?playerId=" + encodeURIComponent(pid), { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { if (j?.muted) { mutedRef.current = true; setMuted(true); } })
      .catch(() => {});
  }, []);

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

  // Stays until the player closes it (×, swipe it away, or tap it): it used to fade too fast to read (Nov 1).
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const touch = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => { setDrag({ x: 0, y: 0 }); }, [line]);
  const onTouchStart = (e: React.TouchEvent) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!touch.current) return;
    const t = e.touches[0];
    setDrag({ x: t.clientX - touch.current.x, y: Math.min(0, t.clientY - touch.current.y) });
  };
  const onTouchEnd = () => {
    touch.current = null;
    if (Math.abs(drag.x) > 70 || drag.y < -40) setLine(null);
    else setDrag({ x: 0, y: 0 });
  };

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

  // drawn straight into <body> so no game screen or popup can cover it
  const top = (el: React.ReactElement) => (typeof document === "undefined" ? null : createPortal(el, document.body));
  if (undo) {
    return top(
      <div role="status" style={{ position: "fixed", left: 0, right: 0, margin: "0 auto", width: "max-content", maxWidth: "calc(100vw - 24px)", boxSizing: "border-box", top: "calc(10px + env(safe-area-inset-top, 0px))", zIndex: 2147483647, display: "flex", alignItems: "center", gap: 10, padding: "8px 10px 8px 14px", borderRadius: 999, background: "#07080d", border: "1px solid rgba(251,191,36,.6)", color: "#f1ece4", font: "600 13px system-ui, sans-serif" }}>
        Ant-Thony muted. Turn him back on from the Playground home anytime.
        <button type="button" onClick={() => void unmute()} style={{ padding: "4px 10px", borderRadius: 999, border: "1px solid #fbbf24", background: "transparent", color: "#fbbf24", font: "700 12px system-ui, sans-serif", cursor: "pointer" }}>Undo</button>
      </div>
    );
  }
  if (muted && onHome) {
    return top(
      <div role="status" style={{ position: "fixed", left: 0, right: 0, margin: "0 auto", width: "max-content", maxWidth: "calc(100vw - 24px)", boxSizing: "border-box", bottom: "calc(16px + env(safe-area-inset-bottom, 0px))", zIndex: 2147483647, display: "flex", alignItems: "center", gap: 10, padding: "6px 8px 6px 6px", borderRadius: 999, background: "#07080d", border: "1px solid rgba(251,191,36,.6)", color: "#f1ece4", font: "600 13px system-ui, sans-serif", whiteSpace: "nowrap" }}>
        <img src={FACE} alt="" width={28} height={28} style={{ width: 28, height: 28, borderRadius: "50%", opacity: 0.7 }} />
        Ant-Thony is muted.
        <button type="button" onClick={() => void unmute()} style={{ padding: "5px 12px", borderRadius: 999, border: "1px solid #fbbf24", background: "rgba(251,191,36,.12)", color: "#fbbf24", font: "700 12px system-ui, sans-serif", cursor: "pointer" }}>Turn him back on</button>
      </div>,
    );
  }
  if (!line || muted) return null;
  return top(
    <div
      role="status"
      aria-live="polite"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      style={{
        position: "fixed", left: "50%", top: "calc(10px + env(safe-area-inset-top, 0px))", zIndex: 2147483647,
        transform: `translateX(-50%) translate(${drag.x}px, ${drag.y}px)`, opacity: Math.max(0.25, 1 - (Math.abs(drag.x) + Math.abs(drag.y)) / 200),
        transition: touch.current ? "none" : "transform .2s ease, opacity .2s ease", touchAction: "none",
        display: "flex", alignItems: "flex-start", gap: 10, width: "min(440px, calc(100vw - 20px))",
        animation: "pgHeckleIn .45s cubic-bezier(.3,1.5,.5,1) backwards",
      }}
    >
      <style>{`@keyframes pgHeckleIn{from{opacity:0;transform:translateX(-50%) translateY(-24px) scale(.9)}to{opacity:1}}`}</style>
      <img src={FACE} alt="Ant-Thony" width={52} height={52} style={{ width: 52, height: 52, borderRadius: "50%", flex: "0 0 auto", border: "2px solid #fbbf24", boxShadow: "0 0 18px rgba(251,191,36,.45)" }} />
      <div
        style={{
          position: "relative", flex: 1, minWidth: 0, padding: "10px 72px 10px 14px", borderRadius: "4px 16px 16px 16px",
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
          style={{ position: "absolute", top: 6, right: 40, width: 30, height: 30, borderRadius: "50%", border: "1px solid rgba(255,255,255,.18)", background: "rgba(0,0,0,.45)", color: "#f1ece4", fontSize: 13, cursor: "pointer", display: "grid", placeItems: "center" }}
        >
          🔇
        </button>
        <button
          type="button"
          aria-label="Close"
          title="Close"
          onClick={(e) => { e.stopPropagation(); setLine(null); }}
          style={{ position: "absolute", top: 6, right: 6, width: 30, height: 30, borderRadius: "50%", border: "1px solid rgba(255,255,255,.25)", background: "rgba(0,0,0,.55)", color: "#f1ece4", font: "700 15px/1 system-ui, sans-serif", cursor: "pointer", display: "grid", placeItems: "center" }}
        >
          ×
        </button>
        <div style={{ font: "500 10px system-ui, sans-serif", color: "rgba(241,236,228,.45)", marginTop: 4 }}>swipe away or tap × to close</div>
      </div>
    </div>
  );
}
