// components/HiveDescent/CardFace.tsx — one look for every Hive Descent card: hand, boons, rooms, piles, champion picker.
// Pictures: public/descent/cards/<card id>.webp, taken from the fight engine itself (tools note in claude/hive-descent-v4.md).
import React from "react";
import type { Card } from "../../lib/descentCards";

export const TITLE = `"Shippori Mincho B1","Noto Serif JP",serif`, TEXT = `"Zen Kaku Gothic New",system-ui,sans-serif`;
export const TYPE = { attack: { name: "Attack", c: "#ff6b5e" }, skill: { name: "Skill", c: "#5ecbf0" }, power: { name: "Power", c: "#c48bff" }, finisher: { name: "Finisher", c: "#ff4b3a" } } as const;
export const RARE: Record<string, { name: string; c: string }> = { starter: { name: "", c: "#8d8792" }, common: { name: "Common", c: "#c9d3da" }, rare: { name: "Rare", c: "#b07bff" }, legendary: { name: "Legendary", c: "#ffb545" }, faction: { name: "Yours only", c: "#ff7ab8" } };
const base = (id: string) => id.replace(/\+$/, "");

export const CARD_CSS = `
.hc{--w:132px;position:relative;width:var(--w);height:calc(var(--w)*1.42);flex:0 0 auto;border-radius:calc(var(--w)*.085);padding:0;text-align:left;color:#f7f1e8;font-family:${TEXT};background:#17121b;border:2px solid var(--r);box-shadow:0 8px 22px rgba(0,0,0,.6);display:flex;flex-direction:column;overflow:visible;transition:transform .16s cubic-bezier(.2,.9,.3,1.3),box-shadow .16s,filter .16s;user-select:none;-webkit-user-select:none;touch-action:manipulation}
button.hc{cursor:pointer}button.hc:focus-visible{outline:3px solid #fff;outline-offset:3px}
.hc-art{position:relative;height:46%;border-radius:calc(var(--w)*.065) calc(var(--w)*.065) 0 0;overflow:hidden;background:radial-gradient(circle at 50% 60%,color-mix(in srgb,var(--t) 45%,#17121b),#17121b 75%)}
.hc-art img{width:100%;height:100%;object-fit:cover;display:block}.hc-art:after{content:"";position:absolute;inset:auto 0 0;height:45%;background:linear-gradient(transparent,#17121b)}
.hc-cost{position:absolute;top:calc(var(--w)*-.075);left:calc(var(--w)*-.075);width:calc(var(--w)*.25);height:calc(var(--w)*.25);border-radius:50%;display:grid;place-items:center;font:800 calc(var(--w)*.15)/1 ${TITLE};color:#1b1204;background:radial-gradient(circle at 38% 30%,#fff0b8,#f2b02e 60%,#b97408);border:2px solid #17121b;z-index:2}
.hc-cost.low{background:radial-gradient(circle at 38% 30%,#d9ffe9,#36d38a 60%,#0c7a48)}
.hc-n{margin:calc(var(--w)*-.07) calc(var(--w)*.075) 0;position:relative;font:800 calc(var(--w)*.118)/1.12 ${TITLE};font-size:min(var(--nf,calc(var(--w)*.118)),calc(var(--w)*var(--fit,1)))}.hc-n.up{color:#ffd76b}
.hc-k{margin:2px calc(var(--w)*.075) 0;font-size:max(11px,calc(var(--w)*.085));color:var(--t);font-weight:700}
.hc-x{margin:calc(var(--w)*.035) calc(var(--w)*.075);font-size:max(11.5px,calc(var(--w)*.098));line-height:1.3;color:rgba(247,241,232,.93)}.hc-x b{color:#7df0b0}.hc-x b.dn{color:#ff9d8f}
.hc-on{display:block;margin-top:4px;font-weight:800;color:#d9b8ff}.hc.pw{box-shadow:0 0 16px rgba(178,112,255,.55),0 8px 22px rgba(0,0,0,.6);background:#1f1430}.hc.pw .hc-art:after{background:linear-gradient(transparent,#1f1430)}
.hc.fin{border-width:3px;background:linear-gradient(#3a0d10,#17080b);box-shadow:0 0 24px rgba(255,75,58,.6),0 8px 22px rgba(0,0,0,.6)}.hc.fin .hc-art:after{background:linear-gradient(transparent,#350c0f)}.hc.fin .hc-cost{background:radial-gradient(circle at 38% 30%,#ffd9b0,#ff4b3a 60%,#8f1717);color:#fff}
.hc.off{filter:saturate(.35) brightness(.55)}.hc.sel{transform:translateY(-26px) scale(1.08);box-shadow:0 0 0 3px #ffd76b,0 0 34px rgba(255,215,107,.6);z-index:5}
.hc-key{position:absolute;right:7px;bottom:5px;font-size:11px;opacity:.45}
@media(hover:hover){button.hc:not(.off):not(.sel):hover{transform:translateY(-18px) scale(1.06);z-index:4;box-shadow:0 0 0 2px var(--t),0 14px 34px rgba(0,0,0,.7)}}
`;

interface Props { /** a finishing move in place of a card: his picture and name */ fin?: { id: string; name: string; text: string }; c?: Card; cost?: number; onClick?: () => void; sel?: boolean; off?: boolean; w?: number | string; hotkey?: number; label?: string; style?: React.CSSProperties;
  /** what one hit really does now (strength, relics); shown in place of the printed number */ dmg?: number }
/** the longest word of a name must fit on one line: how big its letters may be, as a part of the width of the card */
const long = (word: string) => [...word].reduce((n, l) => n + (/[mwMW]/.test(l) ? 0.98 : /[A-Z+]/.test(l) ? 0.78 : /[ijlIt'!.-]/.test(l) ? 0.38 : 0.6), 0);
/** the very long words may break in the middle (a soft hyphen, only seen where it is needed) */
const soft = (name: string) => name.replace(/Regeneration|Earthbreaker|Thunderclap|Adrenaline|Whirlwind|Momentum/, (x) => ({ Regeneration: "Regen\u00ADeration", Earthbreaker: "Earth\u00ADbreaker", Thunderclap: "Thunder\u00ADclap", Adrenaline: "Adren\u00ADaline", Whirlwind: "Whirl\u00ADwind", Momentum: "Momen\u00ADtum" } as Record<string, string>)[x]);
const fit = (name: string) => +(0.83 / Math.max(1, ...soft(name).replace(/\u00AD/g, "- ").split(" ").map(long))).toFixed(3);
const NONE = { id: "", name: "", type: "attack", cost: 0, target: "enemy", rarity: "faction", text: "", effect: {} } as Card;
export default function CardFace({ c: card, fin, cost, onClick, sel, off, w, hotkey, label, style, dmg }: Props) {
  const c = fin ? { ...NONE, ...fin } : card || NONE, t = fin ? TYPE.finisher : TYPE[c.type], r = RARE[c.rarity] || RARE.common, shownCost = c.effect.xCost ? "X" : cost ?? c.cost;
  const m = dmg != null && c.effect.dmg != null && dmg !== c.effect.dmg ? c.text.match(/^(.*?[Dd]eal )(\d+)(.*)$/) : null;
  const inside = <>
    <span className={`hc-cost${typeof shownCost === "number" && shownCost < c.cost ? " low" : ""}`}>{fin ? "1×" : shownCost}</span>
    <span className="hc-art"><img src={fin ? `/descent/fin/${c.id}.webp` : `/descent/cards/${base(c.id)}.webp`} alt="" loading="lazy" draggable={false} onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} /></span>
    <span className={`hc-n${c.up ? " up" : ""}`}>{soft(c.name)}</span>
    <span className="hc-k">{t.name}{c.target === "all" ? ", all enemies" : ""}</span>
    <span className="hc-x">{m ? <>{m[1]}<b className={dmg! < c.effect.dmg! ? "dn" : ""}>{dmg}</b>{m[3]}</> : c.text}{c.type === "power" && <span className="hc-on">Lasts the whole fight</span>}</span>
    {hotkey != null && <span className="hc-key">{hotkey}</span>}
  </>;
  const st = { ["--t" as any]: t.c, ["--r" as any]: fin ? t.c : r.c, ["--fit" as any]: fit(c.name), ...(w ? { ["--w" as any]: typeof w === "number" ? `${w}px` : w } : {}), ...style } as React.CSSProperties, cls = `hc${sel ? " sel" : ""}${off ? " off" : ""}${fin ? " fin" : c.type === "power" ? " pw" : ""}`;
  return onClick ? <button type="button" className={cls} style={st} onClick={onClick} aria-label={label || `${c.name}. ${c.text}`} aria-pressed={sel}>{inside}</button> : <span className={cls} style={st}>{inside}</span>;
}
