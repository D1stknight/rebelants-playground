// components/arena/touchpad.tsx — the controls on phones and tablets, the same in every game and in the look of Rebel Universe:
// a stick that stands wherever the left thumb comes down, and small round buttons in an arc under the right one.
import React, { useRef, useState } from "react";

export const TOUCH_CSS = `
.tp-jz{position:absolute;left:0;top:92px;bottom:0;width:46%;touch-action:none}.tp-jb{position:absolute;width:132px;height:132px;margin:-66px 0 0 -66px;border-radius:50%;background:radial-gradient(circle,rgba(10,16,32,.28) 0 55%,rgba(10,16,32,.42) 56%);border:2px solid rgba(232,197,106,.45);pointer-events:none}.tp-jb i{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:rgba(232,197,106,.55);border:2px solid rgba(255,240,200,.8);box-shadow:0 2px 10px rgba(0,0,0,.4)}
.tp-rb{position:absolute;border-radius:50%!important;border:2px solid rgba(232,197,106,.65)!important;background:rgba(10,16,32,.62)!important;color:#f3e3b5!important;display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:800 10px/1 "Zen Kaku Gothic New",system-ui,sans-serif!important;box-shadow:0 2px 10px rgba(0,0,0,.35);touch-action:none;-webkit-tap-highlight-color:transparent}.tp-rb::before{content:"";position:absolute;inset:-5px;border-radius:50%}.tp-rb svg{width:20px;height:20px;pointer-events:none}.tp-rb img{width:24px;height:24px;pointer-events:none}.tp-rb.m{font-size:12px!important}.tp-rb.m svg{width:28px;height:28px;stroke:#ffd36e}.tp-rb.d{background:rgba(232,197,106,.5)!important;border-color:#ffe08a!important;color:#1a1206!important}.tp-rb.d svg{stroke:#1a1206}.tp-rb.on{animation:hprb 1.6s ease-in-out infinite}@keyframes hprb{0%,100%{box-shadow:0 0 0 2px rgba(232,197,106,.35),0 0 12px rgba(232,197,106,.45)}50%{box-shadow:0 0 0 5px rgba(232,197,106,.16),0 0 22px rgba(232,197,106,.75)}}
@media (prefers-reduced-motion:reduce){.tp-rb.on{animation:none}}`;
/** how the pictures on the buttons are drawn */
export const IC = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

/** onMove gets the push of the stick, -1 to 1 each way (up is positive), 0,0 in the middle and when let go */
export function Stick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const [at, setAt] = useState<[number, number] | null>(null), [k, setK] = useState<[number, number]>([0, 0]), id = useRef<number | null>(null), o = useRef<[number, number]>([0, 0]);
  const move = (x: number, y: number) => { let dx = x - o.current[0], dy = y - o.current[1]; const r = Math.hypot(dx, dy), M = 47; if (r > M) { /* past the rim the stick comes along, so turning back works at once */ const ex = dx * (1 - M / r), ey = dy * (1 - M / r); o.current = [o.current[0] + ex, o.current[1] + ey]; setAt((p) => (p ? [p[0] + ex, p[1] + ey] : p)); dx *= M / r; dy *= M / r; } setK([dx, dy]); if (r < 13) onMove(0, 0); else onMove(dx / M, -dy / M); };
  const end = (e: React.PointerEvent) => { if (e.pointerId !== id.current) return; id.current = null; setAt(null); setK([0, 0]); onMove(0, 0); };
  return <div className="tp-jz" onContextMenu={(e) => e.preventDefault()} onPointerDown={(e) => { if (id.current !== null) return; e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); e.currentTarget.setPointerCapture?.(e.pointerId); id.current = e.pointerId; const x = Math.max(74, e.clientX - b.left), y = Math.min(b.height - 74, e.clientY - b.top); o.current = [x + b.left, y + b.top]; setAt([x, y]); move(e.clientX, e.clientY); }} onPointerMove={(e) => { if (e.pointerId === id.current) move(e.clientX, e.clientY); }} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
    <div className="tp-jb" style={at ? { left: at[0], top: at[1] } : { left: "calc(84px + env(safe-area-inset-left))", top: "calc(100% - 88px - env(safe-area-inset-bottom))", opacity: 0.85 }}><i style={{ transform: `translate(${k[0]}px,${k[1]}px)` }} /></div></div>;
}

/** a round button; without `far` the big one in the corner, else its middle `far` from the big one's at an angle (180 = left of it, 90 = above) */
export function Round({ word, name, size = 50, far = 0, deg = 0, on = false, press, children }: { word: string; name?: string; size?: number; far?: number; deg?: number; on?: boolean; press: (v: boolean) => void; children: React.ReactNode }) {
  const [d, setD] = useState(false), w = (deg * Math.PI) / 180, x = 52 - Math.cos(w) * far - size / 2, y = 56 + Math.sin(w) * far - size / 2;
  const set = (v: boolean) => (e: React.PointerEvent) => { e.preventDefault(); if (v) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); setD(v); press(v); };
  return <button type="button" aria-label={name || word} className={`tp-rb${far ? "" : " m"}${on ? " on" : ""}${d ? " d" : ""}`} style={{ width: size, height: size, right: `calc(${x}px + env(safe-area-inset-right))`, bottom: `calc(${y}px + env(safe-area-inset-bottom))` }} onPointerDown={set(true)} onPointerUp={set(false)} onPointerCancel={set(false)} onContextMenu={(e) => e.preventDefault()}>{children}{word}</button>;
}
