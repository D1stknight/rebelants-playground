// components/arena/GameNav.tsx — the way back, the same in every game. Two places, always with the same two names:
//   Main menu   the page with all the games
//   Game lobby  the first page of the game you are in (choose your fighter, level, track …)
// Start pages show MainMenu, top left. While playing there is one Leave button; it asks once (LeaveSheet).
// Every end screen shows both, side by side (GoBack). components/SiegeWar/markup.ts carries the same look by hand.
import React, { useEffect, useRef } from "react";

const HOUSE = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11.2 12 4l8.5 7.2M6 9.6V19a1 1 0 0 0 1 1h3.4v-5.2h3.2V20H17a1 1 0 0 0 1-1V9.6" /></svg>;
const ARROW = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" /></svg>;
const DOOR = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4.5H6a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h4M14.5 8l4 4-4 4M18 12H9.5" /></svg>;

export const NAV_CSS = `a.gn.gn.gn.gn,button.gn.gn.gn.gn{box-sizing:border-box;display:inline-flex!important;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:0 19px 0 14px!important;margin:0;border-radius:999px!important;border:1px solid rgba(255,221,150,.42)!important;background:linear-gradient(180deg,rgba(255,236,200,.15),rgba(255,236,200,.03) 46%,rgba(0,0,0,.14)),rgba(17,13,20,.74)!important;-webkit-backdrop-filter:blur(16px) saturate(1.4);backdrop-filter:blur(16px) saturate(1.4);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 6px 20px rgba(0,0,0,.34)!important;color:#fff4dc!important;font:700 15px/1 'Zen Kaku Gothic New',system-ui,sans-serif!important;letter-spacing:.01em!important;text-transform:none!important;text-decoration:none!important;text-shadow:none!important;white-space:nowrap;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:border-color .18s,transform .12s,filter .18s;flex:0 0 auto;width:auto}
.gn.gn.gn.gn svg{position:static;width:19px;height:19px;flex:0 0 auto;fill:none!important;stroke:#ffd77a;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;filter:none}
@media(hover:hover){.gn.gn.gn.gn:hover{border-color:#ffd77a!important;filter:brightness(1.14)}}.gn.gn.gn.gn:active{transform:scale(.97)}.gn.gn.gn.gn:focus-visible{outline:2px solid #fff;outline-offset:2px}
.gn-two{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%;max-width:460px;margin-top:4px}.gn-two .gn.gn.gn.gn{width:100%;min-height:54px;padding:0 12px!important}
.gn-ask{position:fixed;inset:0;z-index:3000;display:grid;place-items:center;padding:18px;background:rgba(5,3,8,.62);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);animation:gnIn .18s ease-out}.gn-ask>div{width:min(420px,100%);padding:26px 24px 22px;border-radius:24px;border:1px solid rgba(255,221,150,.4);background:linear-gradient(180deg,rgba(58,44,40,.94),rgba(19,14,22,.97));box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 30px 80px rgba(0,0,0,.6);color:#fff4dc;text-align:center;font:500 16px/1.45 'Zen Kaku Gothic New',system-ui,sans-serif}.gn-ask h2{margin:0 0 8px!important;font:800 27px/1.15 'Shippori Mincho B1',serif!important;color:#ffe3ab!important;letter-spacing:0!important;text-transform:none!important}.gn-ask p{margin:0 0 18px;opacity:.9}.gn-ask>div>div{display:grid;gap:10px}.gn-ask .gn.gn.gn.gn{width:100%;min-height:54px}
button.gn.gn.gn.gn.gold{background:linear-gradient(180deg,#ffe6a3,#ffd77a 45%,#e0901c)!important;color:#1b1204!important;border-color:#ffe6a3!important;font-weight:800!important;font-size:17px!important}
@keyframes gnIn{from{opacity:0}}@media(max-width:820px),(max-height:520px){a.gn.gn.gn.gn,button.gn.gn.gn.gn{min-height:44px;padding:0 15px 0 11px!important;font-size:14px!important;gap:7px}}`;
const Css = () => <style dangerouslySetInnerHTML={{ __html: NAV_CSS }} />;

export const MainMenu = () => <><Css /><a href="/" className="gn">{HOUSE}Main menu</a></>;
/** back to this game's own first page: a link, or a function where the game keeps running on the same page */
export const GameLobby = ({ to }: { to: string | (() => void) }) => <><Css />{typeof to === "string" ? <a href={to} className="gn">{ARROW}Game lobby</a> : <button type="button" className="gn" onClick={to}>{ARROW}Game lobby</button>}</>;
/** both, for every end screen */
export const GoBack = ({ lobby }: { lobby: string | (() => void) }) => <div className="gn-two"><GameLobby to={lobby} /><MainMenu /></div>;
export const Leave = ({ onClick }: { onClick: () => void }) => <><Css /><button type="button" className="gn" onClick={onClick}>{DOOR}Leave</button></>;
/** asked once, before a game that is under way is left */
export function LeaveSheet({ text, stay = "Keep playing", onStay, leave = "Leave", onLeave, children }: { text: string; stay?: string; onStay: () => void; leave?: string; onLeave?: () => void; children?: React.ReactNode }) {
  const first = useRef<HTMLButtonElement>(null), close = useRef(onStay); close.current = onStay;
  useEffect(() => { first.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close.current(); } }; window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true); }, []);
  return <div className="gn-ask" role="dialog" aria-modal="true" aria-label="Leave the game?" onPointerDown={(e) => { if (e.target === e.currentTarget) onStay(); }}><Css /><div><h2>Leave the game?</h2><p>{text}</p><div><button ref={first} type="button" className="gn gold" onClick={onStay}>{stay}</button>{onLeave && <button type="button" className="gn" onClick={onLeave}>{DOOR}{leave}</button>}{children}</div></div></div>;
}
