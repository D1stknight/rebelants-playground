// components/Raid3D/RaidBattle3D.tsx — the live raid in 3D (war.ts), with the raid's own scoreboard on top.
// Same props as RaidBattleCanvas. If a device can't run it, or it doesn't load in time, the canvas version plays instead.
import React, { useEffect, useRef, useState } from "react";
import RaidBattleCanvas from "../RaidBattleCanvas";
import type { BattleCaptain } from "./CaptainPicker";
import { SIGN } from "./signs";

type Props = React.ComponentProps<typeof RaidBattleCanvas> & { captains?: BattleCaptain[]; /** the crate they bring home, for the words at the end */ crate?: string; /** the fortress's signs, for what is seen of them */ signs?: string[]; /** what their commander calls out before the fight */ taunt?: string };
type Block = { i: number; role: string; left: number; on: boolean; done: boolean; capt: boolean };
type Feed = { id: number; text: string; tone: "good" | "bad" | "boom" };
const alphaOf = (rgba: string, a: number) => rgba.replace(/[\d.]+\)$/, `${a})`);
const LOAD_MS = 22000;

// the fight sounds the arena already ships, plus the war horn and drum
const FIGHT = new Set(["block_1", "block_2", "body_fall_1", "explosion_1", "gold_1", "slash_hit_1", "slash_hit_2", "swing_blade_1", "swing_blade_2", "swing_blade_3"]), OTHER = ["horn", "horn_boss", "taiko", "thunder_1"];
// a whole army: its shouts, its arrows, single cries, and three loops (the fight, marching feet, the drums)
const WAR = ["roar", "roar_foe", "cheer", "volley", "arrows_land", ...Array.from({ length: 8 }, (_, i) => `cry_${i + 1}`)], LOOPS = new Set(["fight_loop", "march_loop", "drums_loop"]);
class Sounds {
  c: AudioContext | null = null; out: DynamicsCompressorNode | null = null; b: Record<string, AudioBuffer> = {}; last: Record<string, number> = {};
  constructor() { try { const A = (window as any).AudioContext || (window as any).webkitAudioContext; this.c = new A(); const k = (this.out = this.c!.createDynamicsCompressor()); k.threshold.value = -14; k.ratio.value = 5; k.attack.value = 0.004; k.release.value = 0.22; const v = this.c!.createGain(); v.gain.value = 0.42; k.connect(v).connect(this.c!.destination); /* a whole battle at once must not crackle: pressed together, then turned down (the compressor makes everything louder) */ for (const n of [...FIGHT, ...OTHER, ...WAR, "steps"]) void fetch(`${WAR.includes(n) ? "/raid3d/snd" : FIGHT.has(n) ? "/audio/fight" : "/siege-war/snd"}/${n}.mp3`).then((r) => r.arrayBuffer()).then((a) => this.c!.decodeAudioData(a)).then((x) => { this.b[n] = x; }).catch(() => {}); } catch {} }
  play(n: string, v = 1, r = 1) { const c = this.c, b = this.b[n]; if (!c || !b || c.state !== "running" || this.muted()) return; if (c.currentTime - (this.last[n] ?? -1) < 0.05) return; this.last[n] = c.currentTime; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = r * (0.94 + Math.random() * 0.12); g.gain.value = v * 0.6; s.connect(g).connect(this.out!); s.start(); }
  // rain and snow: a loop that comes and goes · footsteps: six takes for each kind of ground, half a second each (steps.mp3)
  beds: Record<string, { g: GainNode; v: number }> = {}; at: number[] | null = null; muted = () => { try { return localStorage.getItem("ra:raid:muted") === "1"; } catch { return false; } };
  bed(n: string, v: number) { const c = this.c; if (!c) return; if (this.muted()) v = 0; let b = this.beds[n]; if (!b) { if (v < 0.01) return; b = this.beds[n] = { g: c.createGain(), v: 0 }; b.g.gain.value = 0; b.g.connect(this.out!); const g = b.g; void fetch(`${LOOPS.has(n) ? "/raid3d/snd" : "/siege-war/snd"}/${n}.mp3`).then((r) => r.arrayBuffer()).then((a) => c.decodeAudioData(a)).then((d) => { const s = c.createBufferSource(); s.buffer = d; s.loop = true; s.loopStart = 0.15; s.loopEnd = 0.15 + Math.round(d.duration - (LOOPS.has(n) ? 0.75 : 0.6)); s.connect(g); s.start(0, 0.15); }).catch(() => {}); } if (Math.abs(b.v - v) > 0.004) { b.v = v; b.g.gain.setTargetAtTime(v * 0.7, c.currentTime, 0.4); } }
  step(G: string, v: number, rate: number) { const c = this.c, d = this.b.steps; if (!c || !d || c.state !== "running" || this.muted() || c.currentTime - (this.last.step ?? -1) < 0.03) return; this.last.step = c.currentTime;
    if (!this.at) { const x = d.getChannelData(0), q = d.sampleRate; this.at = Array.from({ length: 30 }, (_, i) => { const a = (i * 0.5 * q) | 0, e = Math.min(x.length, (a + 0.4 * q) | 0); let m = 0; for (let j = a; j < e; j++) m = Math.max(m, Math.abs(x[j])); let j = a; while (j < e && Math.abs(x[j]) < m * 0.04) j++; return Math.max(0, j / q - 0.002); }); }
    const i = ((Math.random() * 6) | 0) + (({ dirt: 0, mud: 6, stone: 12, "wet-stone": 18, snow: 24 } as Record<string, number>)[G] ?? 0), s = c.createBufferSource(), g = c.createGain(); s.buffer = d; s.playbackRate.value = rate * (0.94 + Math.random() * 0.12); g.gain.value = v * 0.55; s.connect(g).connect(this.out!); s.start(0, this.at[i], 0.42); }
  close() { void this.c?.close().catch(() => {}); }
}

export default function RaidBattle3D(props: Props) {
  const [flat, setFlat] = useState(false);
  return flat ? <RaidBattleCanvas {...props} /> : <Battle {...props} onFail={() => setFlat(true)} />;
}

function Battle({ slots, faction, enemy, stepMs = 1150, onUnitResolved, onComplete, height, captains, crate, signs, taunt, onFail }: Props & { onFail: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null), wrapRef = useRef<HTMLDivElement | null>(null);
  const [feed, setFeed] = useState<Feed[]>([]), [ready, setReady] = useState(false);
  const [hud, setHud] = useState({ allyAlive: slots.length, enemyAlive: slots.length, carriersHome: 0, current: 0, wave: "", done: false, phase: "MARCH" as "MARCH" | "BATTLE" | "FINALE" });
  const [card, setCard] = useState<{ text: string; sub?: string; who?: boolean; id: number } | null>(null), battle = useRef<any>(null);
  const [blocks, setBlocks] = useState<Block[]>([]), [men, setMen] = useState<[number, number] | null>(null), [follow, setFollow] = useState<number | null>(null);
  const watchBlock = (i: number | null) => { setFollow(i); battle.current?.watch(i); };
  const cb = useRef({ onUnitResolved, onComplete, onFail }); cb.current = { onUnitResolved, onComplete, onFail };
  // the war on the whole screen, always lying down: held upright, a phone gets the picture turned a quarter (an iPhone lets no
  // page turn its screen or go full screen by itself, so this is done with the picture, not with the phone)
  const [full, setFull] = useState(false), [win, setWin] = useState({ w: 0, h: 0 }), turned = full && win.h > win.w;
  useEffect(() => { const f = () => setWin({ w: window.innerWidth, h: window.innerHeight }); f(); window.addEventListener("resize", f); window.visualViewport?.addEventListener("resize", f); return () => { window.removeEventListener("resize", f); window.visualViewport?.removeEventListener("resize", f); }; }, []);
  const wide = (on: boolean) => { setFull(on); const d = document as any, el = document.documentElement as any; try { if (on) { const p = (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el, { navigationUI: "hide" }); p?.then?.(() => (screen.orientation as any)?.lock?.("landscape")?.catch?.(() => {})).catch?.(() => {}); } else if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen)?.call(d); } catch { /* the picture fills the window anyway */ } };
  useEffect(() => {
    if (!full) return; const was = document.body.style.overflow, y = window.scrollY; document.body.style.overflow = "hidden"; document.body.classList.add("raid-full");
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") wide(false); }, out = () => { const d = document as any; if (!d.fullscreenElement && !d.webkitFullscreenElement) setFull(false); };
    window.addEventListener("keydown", k); document.addEventListener("fullscreenchange", out);
    return () => { document.body.style.overflow = was; document.body.classList.remove("raid-full"); window.scrollTo(0, y); window.removeEventListener("keydown", k); document.removeEventListener("fullscreenchange", out); };
  }, [full]);
  useEffect(() => { if (hud.done) { const t = setTimeout(() => wide(false), 5200); return () => clearTimeout(t); } }, [hud.done]);
  useEffect(() => () => { const d = document as any; if (d.fullscreenElement) d.exitFullscreen?.().catch?.(() => {}); }, []);
  const long = Math.max(win.w, win.h), short = Math.min(win.w, win.h);
  const isMobile = full ? short < 520 && long < 640 : typeof window !== "undefined" && window.innerWidth < 640, flatWide = full && short < 520;
  const H = full ? "100%" : height ?? (isMobile ? 380 : 540);

  useEffect(() => {
    const canvas = canvasRef.current, wrap = wrapRef.current; if (!canvas || !wrap) return;
    let dead = false, raf = 0, started = false, B: any = null, fid = 0; const snd = new Sounds();
    const fail = () => { if (dead || started) return; dead = true; cb.current.onFail(); };
    const timer = window.setTimeout(fail, LOAD_MS);
    const on = (e: any) => {
      if (dead) return;
      if (e.k === "sfx") snd.play(e.n, e.v, e.r);
      else if (e.k === "bed") snd.bed(e.n, e.v);
      else if (e.k === "step") snd.step(e.G, e.v, e.rate);
      else if (e.k === "feed") setFeed((f) => [...f.slice(-4), { id: ++fid, text: e.text, tone: e.tone }]);
      else if (e.k === "title") setCard(e.text ? { text: e.text, sub: e.sub, who: e.who, id: ++fid } : null);
      else if (e.k === "unit") cb.current.onUnitResolved?.(e.i, e.survived);
      else if (e.k === "units") { setBlocks(e.list); setMen(e.men); }
      else if (e.k === "done") cb.current.onComplete?.();
      else if (e.k === "hud") setHud((h) => ({ ...h, allyAlive: e.ally, enemyAlive: e.enemy, carriersHome: e.home, ...(e.current != null ? { current: e.current } : {}), ...(e.phase ? { phase: e.phase } : {}), ...(e.wave ? { wave: e.wave } : {}), ...(e.done ? { done: true } : {}) }));
    };
    const size = () => B?.size(canvas.clientWidth || 900, canvas.clientHeight || 540); const watch = typeof ResizeObserver === "function" ? new ResizeObserver(size) : null; watch?.observe(canvas); window.addEventListener("resize", size); // the picture always has the shape of its box
    import("./war").then((m: any) => m.createBattle(canvas, { slots, faction, enemy, captains, signs, taunt, on })).then((b: any) => {
      if (dead) { b.dispose(); return; }
      clearTimeout(timer); started = true; B = b; battle.current = b; size(); setReady(true); let last = performance.now();
      const loop = (now: number) => { if (dead) return; raf = requestAnimationFrame(loop); const ms = Math.min(50, now - last); last = now; b.update(ms); b.draw(); }; raf = requestAnimationFrame(loop);
    }).catch((err: any) => { console.warn("raid 3d", err); fail(); });
    return () => { dead = true; clearTimeout(timer); cancelAnimationFrame(raf); window.removeEventListener("resize", size); watch?.disconnect(); B?.dispose(); snd.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const FONT = "'Noto Serif JP', 'Hiragino Mincho ProN', serif";
  const survivors = slots.filter(s => s.survived).length;
  const carriers = slots.filter(s => s.role === "carrier" && s.survived).length;
  const taken = crate ? crate !== "none" : survivors >= 8, finaleTitle = hud.done ? (taken ? "The castle is yours" : "The castle holds") : "";
  const finaleColor = !taken ? "#f87171" : ({ ultra: "#fbbf24", rare: "#60a5fa" } as Record<string, string>)[crate || ""] || "#34d399";

  return (
    <div ref={wrapRef} style={{ ...(full ? { position: "fixed", zIndex: 2500, left: "50%", top: "50%", width: turned ? win.h : win.w, height: turned ? win.w : win.h, transform: `translate(-50%,-50%)${turned ? " rotate(90deg)" : ""}`, maxWidth: "none" } : { position: "relative", width: "100%" }) as React.CSSProperties, borderRadius: full ? 0 : 18, overflow: "hidden", background: "#050a16", border: `1px solid ${faction.colors.primary}44`, boxShadow: `0 0 60px ${alphaOf(faction.colors.glow, 0.2)}, 0 30px 60px rgba(0,0,0,0.6)` }}>
      <canvas ref={canvasRef} style={{ display: "block", width: "100%", height: H }} />
      {!ready && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "#fde68a", fontFamily: FONT, fontSize: 14 }}>The armies are taking the field…</div>}

      {/* top HUD */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", fontFamily: FONT, fontSize: isMobile ? 10 : 12, letterSpacing: isMobile ? "0.06em" : "0.18em", whiteSpace: "nowrap", textTransform: "uppercase", color: "#cbd5e1", background: `linear-gradient(90deg, ${alphaOf(faction.colors.glow, 0.4)}, rgba(0,0,0,0.45) 42%, rgba(0,0,0,0.45) 58%, ${alphaOf(enemy.colors.glow, 0.4)})`, pointerEvents: "none" }}>
        <span><b style={{ color: faction.colors.text }}>{faction.name}</b>{men ? ` · ${men[0]} ants` : ""} · 🎒 {hud.carriersHome}</span>
        <span style={{ color: "#fde68a", fontWeight: 900 }}>{hud.phase === "MARCH" ? (isMobile ? "" : "⚔ The standoff") : hud.phase === "BATTLE" ? isMobile ? "" : hud.wave : isMobile ? "" : "⚔ BATTLE OVER"}</span>
        <span>{men ? `${men[1]} ants · ` : ""}<b style={{ color: enemy.colors.text }}>{enemy.name}</b></span>
      </div>
      <div style={{ position: "absolute", top: isMobile ? 32 : 40, left: 14, right: 14, display: "flex", gap: 10, pointerEvents: "none" }}>
        <div style={{ flex: 1, height: 5, background: "rgba(0,0,0,0.6)", borderRadius: 3, overflow: "hidden" }}><div style={{ width: `${(hud.allyAlive / slots.length) * 100}%`, height: "100%", background: `linear-gradient(90deg, ${faction.colors.primary}, ${faction.colors.text})`, transition: "width .5s" }} /></div>
        <div style={{ flex: 1, height: 5, background: "rgba(0,0,0,0.6)", borderRadius: 3, overflow: "hidden", display: "flex", justifyContent: "flex-end" }}><div style={{ width: `${(hud.enemyAlive / slots.length) * 100}%`, height: "100%", background: `linear-gradient(90deg, ${enemy.colors.text}, ${enemy.colors.primary})`, transition: "width .5s" }} /></div>
      </div>

      {ready && !hud.done && (
        <button type="button" onClick={() => battle.current?.skip()}
          style={{ position: "absolute", top: isMobile ? 42 : 52, right: 12, fontFamily: FONT, fontSize: 12, padding: "10px 14px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.25)", background: "rgba(0,0,0,0.55)", color: "rgba(255,255,255,0.85)", cursor: "pointer" }}>
          Skip to the ending
        </button>
      )}
      {ready && (
        <button type="button" className="rb-full" onClick={() => wide(!full)} aria-label={full ? "Back to the page" : "Full screen, wide"} style={{ bottom: hud.done ? 14 : isMobile ? 108 : 96 }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={full ? "M9.5 4v5.5H4M14.5 4v5.5H20M9.5 20v-5.5H4M14.5 20v-5.5H20" : "M4 9.5V4h5.5M20 9.5V4h-5.5M4 14.5V20h5.5M20 14.5V20h-5.5"} /></svg>{full ? "Close" : "Full screen"}
        </button>
      )}
      {ready && !hud.done && follow !== null && (
        <button type="button" onClick={() => watchBlock(null)} style={{ position: "absolute", top: isMobile ? 42 : 52, left: 12, fontFamily: FONT, fontSize: 13, fontWeight: 800, padding: "10px 14px", borderRadius: 999, border: "1px solid #fff", background: "#fff", color: "#111", cursor: "pointer" }}>Back to the film</button>
      )}

      {card && !hud.done && (
        <div key={card.id} style={{ position: "absolute", left: isMobile ? 16 : 34, bottom: isMobile ? 138 : 134, pointerEvents: "none", animation: "raidCardIn .35s ease-out both", fontFamily: FONT, color: "white", textShadow: "0 2px 14px rgba(0,0,0,0.85)" }}>
          <div style={{ fontSize: card.who ? "clamp(22px,3.4vw,38px)" : "clamp(26px,4.4vw,52px)", fontWeight: 900, lineHeight: 1.1, maxWidth: isMobile ? 300 : 620 }}>{card.text}</div>
          {card.sub && <div style={{ fontSize: isMobile ? 14 : 17, marginTop: 4, color: "#fde68a" }}>{card.sub}</div>}
        </div>
      )}

      {hud.done && (
        <div style={{ position: "absolute", left: 0, right: 0, top: isMobile ? 46 : 58, display: "grid", placeItems: "center", pointerEvents: "none", animation: "raidBannerIn .7s 2.4s cubic-bezier(.2,.9,.3,1.2) both" }}>
          <div style={{ fontFamily: FONT, fontSize: "clamp(18px,3.4vw,36px)", fontWeight: 900, letterSpacing: isMobile ? "0.06em" : "0.14em", textAlign: "center", textTransform: "uppercase", color: finaleColor, textShadow: `0 0 30px ${finaleColor}, 0 0 80px ${finaleColor}88`, padding: "8px 26px", border: `1px solid ${finaleColor}66`, borderRadius: 999, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(5px)" }}>
            {finaleTitle}
          </div>
        </div>
      )}

      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "22px 10px 9px", background: "linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,0.82) 45%)", pointerEvents: "none", display: "flex", flexDirection: "column", gap: 3 }}>
        {feed.slice(-2).map((f, i, arr) => (
          <div key={f.id} style={{ fontFamily: FONT, fontSize: isMobile ? 10 : 12, letterSpacing: "0.04em", color: f.tone === "good" ? "#86efac" : f.tone === "boom" ? "#fdba74" : "#fca5a5", opacity: 0.4 + (i + 1) / arr.length * 0.6, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textShadow: "0 1px 2px #000" }}>{f.text}</div>
        ))}
        {blocks.length > 0 && !hud.done && <div role="group" aria-label="Your 20 blocks. Tap one to follow it." style={{ display: "grid", gridTemplateColumns: `repeat(${isMobile ? 10 : 20}, minmax(0, 1fr))`, gap: isMobile ? 3 : 4, marginTop: 4, pointerEvents: "auto" }}>
          {blocks.map((b) => { const lost = b.done && b.left <= 0, on = follow === b.i; return (
            <button key={b.i} type="button" title={`${b.i + 1}. ${b.role}: tap to follow`} aria-label={`Block ${b.i + 1}, ${b.role}, ${lost ? "lost" : `${Math.round(b.left * 100)}% standing`}`} aria-pressed={on} disabled={lost} onClick={() => watchBlock(on ? null : b.i)}
              style={{ position: "relative", padding: "4px 0 0", height: isMobile || flatWide ? 36 : 44, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between", borderRadius: 6, overflow: "hidden", cursor: lost ? "default" : "pointer", background: lost ? "rgba(70,12,8,.8)" : on ? "#fff" : "rgba(14,14,18,.86)", border: `2px solid ${on ? "#fff" : b.capt ? "#fbbf24" : b.on ? "#ff7a3c" : lost ? "rgba(120,30,20,.8)" : faction.colors.primary}`, opacity: lost ? 0.6 : 1 }}>
              {!isMobile && <i aria-hidden="true" style={{ position: "absolute", top: 1, left: 3, fontStyle: "normal", fontSize: 11, fontWeight: 800, color: on ? "#111" : "#fff", opacity: 0.85 }}>{b.i + 1}</i>}
              <svg viewBox="0 0 100 100" width={isMobile ? 18 : 25} height={isMobile ? 18 : 25} aria-hidden="true"><path d={lost ? "M20 8L50 38L80 8L92 20L62 50L92 80L80 92L50 62L20 92L8 80L38 50L8 20Z" : SIGN[b.role]} fillRule="evenodd" fill={lost ? "#ff9a86" : on ? "#111" : "#fff"} /></svg>
              <span style={{ alignSelf: "stretch", height: 5, background: "#000" }}><span style={{ display: "block", height: "100%", width: `${b.left * 100}%`, background: b.left > 0.6 ? "#5fd36a" : b.left > 0.35 ? "#f5b52e" : "#ff5a3c", transition: "width .3s" }} /></span>
            </button>); })}
        </div>}
      </div>
      <style>{`.rb-full{position:absolute;right:12px;z-index:3;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px 0 12px;border-radius:999px;border:1px solid rgba(255,221,150,.5);background:linear-gradient(180deg,rgba(255,236,200,.17),rgba(255,236,200,.03) 46%,rgba(0,0,0,.14)),rgba(17,13,20,.72);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 6px 20px rgba(0,0,0,.34);color:#fff4dc;font:700 14px/1 "Zen Kaku Gothic New",system-ui,sans-serif;cursor:pointer;touch-action:manipulation}.rb-full svg{width:19px;height:19px;fill:none;stroke:#ffd77a;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.rb-full:active{transform:scale(.97)}@keyframes raidBannerIn{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:scale(1)}}@keyframes raidCardIn{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}`}</style>
    </div>
  );
}
