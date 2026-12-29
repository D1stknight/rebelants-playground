// components/arena/MyRebels.tsx — "Your Rebels": choose the Rebel you forged in Universe, in 3D on a summoning circle
// (rebelStage.ts). One wallet signature shows them; it says which wallet they are read from, and Disconnect forgets it.
// The model is loaded while you look at it, so picking one is quick. Each game says what picking does.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDisconnect } from "wagmi";
import WalletProof from "./WalletProof";

type Rebel = { token: string; buildId: string; thumb: string | null; faction?: string; where?: string; vault?: boolean };
type Mine = { ok: boolean; wallet: string | null; owned: number; rebels: Rebel[]; open: boolean; error?: string };
type Gate = { ok: boolean; token: string; faction: string; light: string; weapon: string; hilt?: string; error?: string };
export const FORGE_URL = "https://rebeluniverse.io";
const COL: Record<string, string> = { ronin: "#ff4a3a", samurai: "#ff6a1e", kenshi: "#2fe0c0", shogun: "#ffc04a", ashigaru: "#7be06a", sohei: "#ffa53a", wokou: "#35c6e6", buke: "#cfe88a", bushi: "#8aa8ff", warrior: "#ff4a1a", yamabushi: "#3fe0a0" };
const BLADE: Record<string, string> = { eclipse_edge: "Eclipse Edge", celestial_fang: "Celestial Fang", whisper_of_dawn: "Whisper of Dawn", stormbringer_blade: "Stormbringer Blade", soulrender: "Soulrender" };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const CSS = `#yr{position:fixed;inset:0;z-index:80;background:#07060a;color:#f6efe4;font:500 15px/1.45 "Zen Kaku Gothic New",system-ui,sans-serif;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:none;animation:yrin .35s ease-out}
@keyframes yrin{from{opacity:0}}#yr *{box-sizing:border-box}#yr canvas{position:absolute;inset:0;width:100%;height:100%;cursor:grab}#yr canvas:active{cursor:grabbing}
#yr button,#yr input,#yr a{font:inherit;color:inherit}#yr button{cursor:pointer;background:none;border:0;padding:0}#yr button:focus-visible,#yr input:focus-visible,#yr a:focus-visible{outline:2px solid #fff;outline-offset:3px}
#yr .yh{position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,rgba(7,6,10,.82),rgba(7,6,10,0) 42%),linear-gradient(0deg,rgba(7,6,10,.92),rgba(7,6,10,0) 34%)}
#yr .yt{position:absolute;top:calc(18px + env(safe-area-inset-top));left:28px;right:28px;display:flex;justify-content:space-between;align-items:center;gap:14px}#yr h2{margin:0;font:800 26px/1.1 "Shippori Mincho B1",serif;color:#f6e3bc}
#yr .w{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end}#yr .yp{min-height:40px;padding:0 14px;border-radius:10px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:14px}#yr button.yp:hover{background:rgba(255,255,255,.18)}#yr .yp i{width:8px;height:8px;border-radius:50%;background:#6fe08a}
#yr .yw{position:absolute;left:28px;top:50%;transform:translateY(-58%);width:min(340px,30vw)}#yr .yw em{display:block;font-style:normal;font-weight:700;color:var(--c);transition:color .4s;font-size:17px}#yr .yw b.n{display:block;font:800 clamp(64px,9vw,128px)/.95 "Shippori Mincho B1",serif;letter-spacing:-.02em;text-shadow:0 0 44px color-mix(in srgb,var(--c) 60%,transparent);margin:2px 0 18px}
#yr dl{margin:0;display:grid;gap:11px}#yr dt{font-size:13px;color:#b9ab9a}#yr dd{margin:1px 0 0;font-weight:700;font-size:16px}
#yr .ya{position:absolute;top:46%;width:54px;height:88px;font:700 46px/1 "Shippori Mincho B1",serif;color:#fff;opacity:.55;text-shadow:0 0 18px var(--c)}#yr .ya:hover{opacity:1}#yr .ya.l{left:max(calc(50% - 270px),calc(28px + min(340px,30vw)))}#yr .ya.r{right:calc(50% - 270px)}
#yr .yb{position:absolute;left:0;right:0;bottom:calc(18px + env(safe-area-inset-bottom));padding:0 28px;display:flex;align-items:flex-end;gap:22px}
#yr .ys{flex:1;min-width:0;display:flex;gap:10px;overflow-x:auto;touch-action:pan-x;padding:12px 4px 8px;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.25) transparent}
#yr .yc{flex:0 0 84px;height:112px;border-radius:9px;overflow:hidden;position:relative;background:linear-gradient(180deg,#2a2430,#100d14)!important;border:2px solid transparent!important;opacity:.62;transition:transform .18s,opacity .18s,border-color .18s}#yr .yc img{width:100%;height:100%;object-fit:cover;object-position:50% 12%;display:block}#yr .yc span{position:absolute;left:0;right:0;bottom:0;padding:14px 0 4px;text-align:center;font-weight:700;font-size:14px;background:linear-gradient(0deg,rgba(0,0,0,.85),transparent)}#yr .yc:hover{opacity:1}#yr .yc[aria-pressed=true]{opacity:1;transform:translateY(-8px);border-color:var(--c)!important;box-shadow:0 0 26px color-mix(in srgb,var(--c) 55%,transparent)}
#yr .yn{flex:0 0 118px;height:112px;border-radius:9px;border:1px dashed rgba(255,255,255,.35);padding:9px;display:grid;align-content:space-between;font-size:12.5px;line-height:1.3;color:#cfc3b4}#yr .yn input{width:100%;font-size:16px;padding:5px 8px;border-radius:7px;border:1px solid rgba(255,255,255,.3);background:#0c0a10;user-select:text;-webkit-user-select:text}
#yr .yg{flex:none;min-width:236px;min-height:72px;padding:0 28px!important;border-radius:12px;font:800 24px/1.1 "Shippori Mincho B1",serif!important;color:#160b05!important;background:linear-gradient(180deg,#ffd08a,#ff8a34)!important;box-shadow:0 0 34px rgba(255,140,50,.35)}#yr .yg:hover{filter:brightness(1.1)}#yr .yg:disabled{filter:saturate(.25) brightness(.62);box-shadow:none;cursor:default}
#yr .yl{position:absolute;left:50%;top:63%;transform:translateX(-50%);width:210px;text-align:center;font-weight:700;pointer-events:none;text-shadow:0 1px 6px #000}#yr .yl i{display:block;height:4px;margin-top:8px;border-radius:3px;background:rgba(255,255,255,.18);overflow:hidden}#yr .yl i b{display:block;height:100%;background:var(--c);transition:width .25s}
#yr .ym{position:absolute;left:50%;bottom:172px;transform:translateX(-50%);max-width:min(560px,88vw);padding:10px 18px;border-radius:10px;background:rgba(60,14,10,.92);color:#ffd9cf;text-align:center;font-weight:700}
#yr .yd{position:absolute;left:28px;bottom:calc(44px + env(safe-area-inset-bottom));width:min(480px,calc(100vw - 56px));display:grid;gap:14px;font-size:17px}#yr .yd h3{margin:0;font:800 clamp(38px,5vw,64px)/1.02 "Shippori Mincho B1",serif;color:#fff}#yr .yd a{color:#ffc27a;font-weight:700}
#yr .yf{position:absolute;inset:0;background:#fff;pointer-events:none;opacity:0}#yr .yf.on{animation:yrfl .9s ease-out forwards}@keyframes yrfl{0%{opacity:0}18%{opacity:1}100%{opacity:1}}
@media (max-height:680px) and (min-width:761px){#yr .yq{display:none}#yr .yw{transform:translateY(-68%)}#yr .yw b.n{font-size:76px;margin-bottom:10px}}
@media (max-width:760px),(max-aspect-ratio:1/1){#yr .yh{background:linear-gradient(0deg,rgba(7,6,10,.96) 24%,rgba(7,6,10,0) 56%),linear-gradient(180deg,rgba(7,6,10,.7),transparent 20%)}#yr .yt{left:16px;right:16px;align-items:flex-start}#yr h2{font-size:21px;line-height:40px}#yr .yt.c h2{display:none}#yr .yt.c .w{width:100%}#yr .yt.c .yp:last-child{margin-left:auto}#yr .yw{left:18px;right:18px;top:auto;width:auto;transform:none;bottom:calc(232px + env(safe-area-inset-bottom))}#yr .yw b.n{font-size:62px;margin:0 0 8px}#yr dl{grid-template-columns:1fr 1fr;gap:6px 14px}#yr dt{font-size:12px}#yr dd{font-size:14px;line-height:1.25}#yr .yq{display:none}#yr .yb{flex-direction:column;align-items:stretch;padding:0 16px;gap:8px}#yr .ys{flex:none}#yr .yc{flex-basis:70px;height:92px}#yr .yn{height:92px;flex-basis:112px;padding:7px;font-size:11.5px}#yr .yg{min-height:58px}#yr .ya{top:34%}#yr .ya.l{left:6px}#yr .ya.r{right:6px}#yr .yl{top:44%}#yr .ym{bottom:auto;top:92px}}
@media (max-height:480px) and (min-aspect-ratio:1/1){#yr .yq,#yr .yo{display:none}#yr .yc,#yr .yn{height:78px}#yr .yc{flex-basis:60px}#yr .yg{min-height:56px;min-width:180px}#yr .yw b.n{font-size:56px;margin-bottom:6px}#yr .yw{transform:translateY(-66%)}}
@media (prefers-reduced-motion:reduce){#yr,#yr .yf.on{animation-duration:.01s}}`;

/** onPick returns "" when the Rebel is in, or what went wrong. go = the button's words, powers(faction) = a line about them */
export default function MyRebels({ onPick, onClose, go, powers }: { onPick: (token: string) => Promise<string>; onClose: () => void; go: string; powers?: (faction: string) => string }) {
  const [mine, setMine] = useState<Mine | null>(null), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [flash, setFlash] = useState(false), [num, setNum] = useState(""), [sel, setSel] = useState(""), [extra, setExtra] = useState<Rebel[]>([]), [info, setInfo] = useState<Record<string, Gate>>({}), [prog, setProg] = useState<number | null>(null), [ready, setReady] = useState("");
  const cv = useRef<HTMLCanvasElement>(null), stage = useRef<any>(null), selR = useRef(""), gates = useRef(new Map<string, Promise<Gate>>()), strip = useRef<HTMLDivElement>(null), alive = useRef(true), up = useRef(false);
  const { disconnect } = useDisconnect();
  const list = [...(mine?.rebels || []), ...extra.filter((e) => !mine?.rebels.some((r) => r.token === e.token))];
  const snd = (n: string, v = 0.5) => { try { const a = new Audio(`/siege-war/snd/${n}.mp3`); a.volume = v; void a.play().catch(() => {}); } catch {} };
  const gate = useCallback((t: string) => { let j = gates.current.get(t); if (!j) { j = fetch(`/api/siege/rebel?token=${t}`, { cache: "no-store" }).then((r) => r.json()).then((g: Gate) => { if (!g?.ok) gates.current.delete(t); else if (alive.current) setInfo((x) => ({ ...x, [t]: g })); return g; }); j.catch(() => gates.current.delete(t)); gates.current.set(t, j); } return j; }, []);

  const load = useCallback(async () => { setMsg(""); try { const j = (await (await fetch("/api/rebels/mine", { cache: "no-store" })).json()) as Mine; if (!alive.current) return; if (j?.ok) setMine(j); else setMsg(j?.error || "Universe did not answer. Try again."); } catch { if (alive.current) setMsg("Universe did not answer. Try again."); } }, []);
  useEffect(() => { alive.current = true; void load(); return () => { alive.current = false; }; }, [load]);

  // the 3D stage, and the game behind it stands still meanwhile
  useEffect(() => {
    let st: any = null, off = false; const w = window as any; w.__warHold = true; const low = matchMedia("(pointer:coarse)").matches || innerWidth < 760;
    void import("./rebelStage").then(({ RebelStage }) => { if (off || !cv.current) return; try { st = stage.current = new (RebelStage as any)(cv.current, low); if (process.env.NEXT_PUBLIC_VERCEL_ENV !== "production") w.__stage = st; up.current = true; setReady((r) => r || "stage"); } catch { /* no second 3D view on this device: the pictures still work */ } });
    const rs = () => st?.size(); addEventListener("resize", rs); return () => { off = true; w.__warHold = false; removeEventListener("resize", rs); stage.current = null; up.current = false; st?.dispose(); };
  }, []);

  const focus = useCallback(async (t: string, quiet = false) => {
    if (!t) return; selR.current = t; setSel(t); setMsg(""); setProg(0); if (!quiet) snd("swing_blade_" + (1 + Math.floor(Math.random() * 3)), 0.35);
    const st = stage.current; if (st) { st.busy = true; st.yawTo = null; st.sink(); }
    try {
      const g = await gate(t); if (selR.current !== t || !alive.current) return; if (!g.ok) { setMsg(g.error || "That Rebel could not be found."); setProg(null); if (st) st.busy = false; return; }
      if (!st) { setProg(null); return; } st.look(g.faction, COL[g.faction] || "#ffb45a"); const m = await st.get(g.light, g.weapon, (k: number) => selR.current === t && alive.current && setProg(k), g.hilt); if (selR.current !== t || !alive.current || stage.current !== st) return;
      st.show(m); st.busy = false; setProg(null); snd("taiko", 0.4);
      // the neighbours next, so the arrows are quick
      const i = listR.current.findIndex((r) => r.token === t); for (const n of [listR.current[i + 1], listR.current[i - 1]]) if (n) void gate(n.token).then((x) => x.ok && stage.current?.warm(x.light)).catch(() => {});
    } catch { if (selR.current === t && alive.current) { setMsg("This Rebel did not load. Try again."); setProg(null); if (st) st.busy = false; } }
  }, [gate]);
  const listR = useRef<Rebel[]>([]); listR.current = list;
  const first = mine?.rebels[0]?.token || "", have = list.length > 0;
  useEffect(() => { if (!ready) return; if (have) { if (!selR.current) void focus(first || list[0].token, true); return; }
    const st = stage.current; if (!mine || !st) return; st.look("ronin", "#ffb45a"); void st.get("/siege-war/m/champ_ronin.glb", "eclipse_edge").then((m: any) => { if (stage.current === st && !selR.current) st.show(m, 1); }).catch(() => {});
  }, [ready, have, mine, first]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { strip.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); }, [sel]);

  const move = useCallback((d: number) => { const l = listR.current; if (l.length < 2) return; const i = l.findIndex((r) => r.token === selR.current); void focus(l[(i + d + l.length) % l.length].token); }, [focus]);
  const take = useCallback(async () => {
    const t = selR.current, st = stage.current; if (!t || busy) return; setBusy(true); setMsg(""); snd("draw_1", 0.7); try { await st?.strike(); } catch {} if (!alive.current) return; setFlash(true); snd("thunder_1", 0.7); let e = ""; try { e = await onPick(t); } catch { e = "That Rebel could not be loaded. Try again."; } if (!e) return onClose(); if (!alive.current) return; setFlash(false); setBusy(false); setMsg(e); if (st) { st.yawTo = null; st.stand(); }
  }, [busy, onPick, onClose]);
  useEffect(() => { const k = (e: KeyboardEvent) => { e.stopImmediatePropagation(); if (e.key === "Escape") return onClose(); if ((e.target as HTMLElement)?.tagName === "INPUT") return; if (e.key === "ArrowRight" || e.key === "d") move(1); else if (e.key === "ArrowLeft" || e.key === "a") move(-1); else if (e.key === "Enter" && (e.target as HTMLElement)?.tagName !== "BUTTON") void take(); }; window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true); }, [move, take, onClose]);

  const leave = async () => { try { await fetch("/api/rebels/prove-wallet", { method: "DELETE" }); } catch {} try { disconnect(); } catch {} selR.current = ""; setSel(""); setExtra([]); setProg(null); stage.current?.hide(); if (stage.current) { stage.current.busy = false; stage.current.sf = ""; } setMine(null); void load(); };
  const any = async (e: React.FormEvent) => { e.preventDefault(); const t = num.replace(/\D/g, ""); if (!t || busy) return; setMsg(""); try { const j = await (await fetch(`/api/rebels/mine?token=${t}`, { cache: "no-store" })).json(); if (!j?.ok) return setMsg(j?.error || "Try again."); setExtra((x) => [...x.filter((r) => r.token !== t), { ...j.rebels[0], where: "" }]); setNum(""); void focus(t); } catch { setMsg("Universe did not answer. Try again."); } };
  const drag = useRef<{ x: number; m: number } | null>(null);
  const g = info[sel], r = list.find((x) => x.token === sel), c = COL[g?.faction || r?.faction || ""] || "#ffb45a", loading = prog !== null;
  const src = r?.where ? (r.vault ? `Vault ${r.where}, shared with your wallet` : `Your wallet ${r.where}`) : "Forged by another player (test site)";
  return (
    <div id="yr" role="dialog" aria-modal="true" aria-label="Your Rebels" style={{ ["--c" as any]: c }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <canvas ref={cv} aria-hidden="true" onPointerDown={(e) => { drag.current = { x: e.clientX, m: 0 }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); if (stage.current) { stage.current.drag = true; stage.current.yawTo = null; } }} onPointerMove={(e) => { const d = drag.current, st = stage.current; if (!d || !st) return; const dx = e.clientX - d.x; d.x = e.clientX; d.m += dx; st.yaw += dx * 0.012; st.spin = dx * 0.5; }} onPointerUp={() => { drag.current = null; if (stage.current) stage.current.drag = false; }} onPointerCancel={() => { drag.current = null; if (stage.current) stage.current.drag = false; }} />
      <div className="yh" />
      {have && sel && <>
        <div className="yw"><em>{g ? cap(g.faction) : r?.faction ? cap(r.faction) : "Rebel"}</em><b className="n">#{sel}</b>
          <dl><div><dt>Weapon</dt><dd>{g ? BLADE[g.weapon] || "Eclipse Edge" : "…"}</dd></div>{powers && g && <div className="yq"><dt>{cap(g.faction)} powers</dt><dd>{powers(g.faction)}</dd></div>}<div className="yo"><dt>Where it comes from</dt><dd>{src}</dd></div></dl></div>
        {list.length > 1 && <><button type="button" className="ya l" aria-label="Previous Rebel" onClick={() => move(-1)}>‹</button><button type="button" className="ya r" aria-label="Next Rebel" onClick={() => move(1)}>›</button></>}
      </>}
      {loading && have && <div className="yl" role="status">{prog && prog > 0.02 ? "Rising" : "Calling Rebel #" + sel}<i><b style={{ width: `${Math.max(6, (prog || 0) * 100)}%` }} /></i></div>}
      {!mine && !msg && <div className="yl" role="status">Looking for your Rebels</div>}
      {mine && !have && <div className="yd">
        {!mine.wallet ? <><h3>Your Rebel is waiting</h3><div>Connect the wallet that holds your Rebels. Every one you forged in Rebel Universe can step into this circle.</div><WalletProof buttonStyle={{ minHeight: 52, padding: "0 24px", borderRadius: 12, background: "linear-gradient(180deg,#ffd08a,#ff8a34)", color: "#160b05", fontWeight: 800, fontSize: 18 }} onDone={() => { setMine(null); void load(); }} /></>
          : <><h3>{mine.owned ? "None forged yet" : "No Rebels here"}</h3><div>{mine.owned ? `Wallet ${mine.wallet} holds ${mine.owned} Rebel${mine.owned === 1 ? "" : "s"}, and none has been forged yet.` : `There are no Rebels in wallet ${mine.wallet}. Is it in another one?`}</div></>}
        <div><a href={FORGE_URL} target="_blank" rel="noreferrer">Forge a Rebel in Rebel Universe</a></div>
        {mine.open && <form className="yn" style={{ height: "auto", width: 250, gap: 8 }} onSubmit={(e) => void any(e)}><label htmlFor="yrn">Test site only: try any forged Rebel by number</label><input id="yrn" value={num} onChange={(e) => setNum(e.target.value)} inputMode="numeric" placeholder="Number, then Enter" enterKeyHint="go" /></form>}
      </div>}
      {have && <div className="yb"><div className="ys" ref={strip}>
        {list.map((x) => <button key={x.token} type="button" className="yc" aria-pressed={x.token === sel} aria-label={`Rebel #${x.token}`} disabled={busy} onClick={() => x.token !== sel && void focus(x.token)}>{x.thumb && <img src={x.thumb} alt="" loading="lazy" draggable={false} />}<span>#{x.token}</span></button>)}
        {mine?.open && <form className="yn" onSubmit={(e) => void any(e)}><label htmlFor="yrn">Test site: any forged Rebel</label><input id="yrn" value={num} onChange={(e) => setNum(e.target.value)} inputMode="numeric" placeholder="Number" enterKeyHint="go" /></form>}
      </div><button type="button" className="yg" disabled={busy || !g || (loading && up.current)} onClick={() => void take()}>{go}</button></div>}
      <div className={mine?.wallet ? "yt c" : "yt"}><h2>Your Rebels</h2><div className="w">{mine?.wallet && <><span className="yp"><i />{mine.wallet}</span><button type="button" className="yp" disabled={busy} onClick={() => void leave()}>Disconnect</button></>}<button type="button" className="yp" onClick={onClose}>Close</button></div></div>
      {msg && <div className="ym" role="status">{msg}</div>}
      <div className={flash ? "yf on" : "yf"} />
    </div>
  );
}
