// components/FactionWarsDraft.tsx
// Before a Faction Wars campaign against the computer: choose the level, watch the enemy pick its five, then answer
// each of them with a fighter of your own. Rules and numbers: lib/factionWarsLevels.ts.
import { createPortal } from "react-dom";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { FACTIONS, FACTION_IDS, TERRITORY_COUNT, type FactionId } from "../lib/factionWarsSoloRules";
import { BEATS, HABITS, LEVELS, RONIN_CATCH, TYPES, draftEnemy, levelOf, levelPrize, matchup, type Hint, type Level, type LevelId, type MoveType } from "../lib/factionWarsLevels";

export interface Draft { level: LevelId; defenders: FactionId[]; hidden: number[] }
/** a Rebel the player forged in Universe. He fights in the place of his faction's champion, with that faction's moves and strength */
export interface OwnRebel { token: string; faction: FactionId; body: string; sword: string; thumb: string | null }
export type OwnRebels = Partial<Record<FactionId, OwnRebel>>;
export const TYPE_LOOK: Record<MoveType, { name: string; icon: string; color: string }> = {
  attack: { name: "Attack", icon: "⚔️", color: "#f87171" }, trick: { name: "Trick", icon: "🌀", color: "#fbbf24" },
  magic: { name: "Magic", icon: "✨", color: "#c084fc" }, defend: { name: "Defend", icon: "🛡️", color: "#34d399" },
};

// A draw stays until it is played: leaving the page or changing the level does not give an easier enemy.
const draftKey = (player: string, level: LevelId) => `ra:fw:draft:${player}:${level}`;
export function savedDraft(player: string, level: LevelId): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(player, level)) || "null");
    if (d && Array.isArray(d.defenders) && d.defenders.length === TERRITORY_COUNT && d.defenders.every((f: any) => FACTIONS[f as FactionId]) && Array.isArray(d.hidden)) return { level, defenders: d.defenders, hidden: d.hidden };
  } catch { /* no storage: a fresh draw */ }
  return null;
}
export function clearDraft(player: string, level: LevelId) { try { localStorage.removeItem(draftKey(player, level)); } catch { /* */ } }

const css = `
.fwl{--ink:rgba(255,255,255,.92);--dim:rgba(255,255,255,.62);--line:rgba(255,255,255,.12)}
.fwl-levels{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 18px}
.fwl-level{text-align:left;color:var(--ink);background:rgba(0,0,0,.45);border:2px solid var(--line);border-radius:14px;padding:12px 13px;cursor:pointer;transition:border-color .2s,background .2s,transform .2s;font:inherit;display:flex;flex-direction:column;gap:5px}
.fwl-level:hover{transform:translateY(-2px)}
.fwl-level[aria-pressed=true]{border-color:var(--c);background:color-mix(in srgb,var(--c) 14%,rgba(0,0,0,.5));box-shadow:0 0 22px color-mix(in srgb,var(--c) 30%,transparent)}
.fwl-level b{font-size:17px;color:var(--c);line-height:1.1}.fwl-level i{font-style:normal;font-size:12px;color:var(--dim)}
.fwl-level p{margin:0;font-size:12.5px;line-height:1.35;color:var(--dim);flex:1}
.fwl-level span{font-size:12.5px;font-weight:700}
.fwl-board{border:1px solid var(--line);background:rgba(0,0,0,.5);border-radius:16px;padding:14px;margin-bottom:14px}
.fwl-say{display:flex;align-items:center;justify-content:center;gap:10px;min-height:44px;text-align:center;font-size:17px;font-weight:800;margin-bottom:10px;flex-wrap:wrap}
.fwl-say small{font-size:13px;font-weight:500;color:var(--dim);flex-basis:100%}
.fwl-side{text-align:center;font-size:13px;font-weight:800;color:var(--dim);margin:4px 0}
.fwl-cols{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
.fwl-col{display:flex;flex-direction:column;align-items:stretch;gap:5px;min-width:0}
.fwl-col>em{font-style:normal;font-size:11px;letter-spacing:.06em;color:var(--dim);text-align:center}
.fwl-slot{position:relative;aspect-ratio:1/1;border-radius:12px;overflow:hidden;border:2px solid var(--line);background:rgba(255,255,255,.04);display:flex;align-items:center;justify-content:center;padding:0;color:var(--ink);font:inherit;width:100%}
.fwl-slot img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.fwl-slot img.sym{object-fit:contain;padding:12%}
.fwl-slot strong{color:#fff;position:absolute;left:0;right:0;bottom:0;padding:14px 2px 5px;font-size:11.5px;text-align:center;background:linear-gradient(transparent,rgba(0,0,0,.88));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fwl-slot.spin{border-color:#fbbf24;box-shadow:0 0 22px rgba(251,191,36,.4)}.fwl-slot.spin{background:#efe9dc}
.fwl-slot.lock{animation:fwl-lock .45s cubic-bezier(.2,1.5,.4,1)}
@keyframes fwl-lock{0%{transform:scale(1.28);filter:brightness(2.4)}100%{transform:none;filter:none}}
.fwl-slot q{quotes:none;line-height:1;transform:translateY(-12%);font-size:34px;font-weight:900;color:var(--dim)}
button.fwl-slot{cursor:pointer}.fwl-slot.now{border-color:#fbbf24;border-style:dashed;animation:fwl-now 1.4s ease-in-out infinite}
.fwl-slot.now.has{border-style:solid}
@keyframes fwl-now{50%{box-shadow:0 0 20px rgba(251,191,36,.5)}}
.fwl-vs{height:24px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;border-radius:12px;color:var(--dim);white-space:nowrap}
.fwl-vs.up{color:#34d399;background:rgba(52,211,153,.13)}.fwl-vs.down{color:#f87171;background:rgba(248,113,113,.13)}
.fwl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(68px,1fr));gap:7px;margin-top:14px}
.fwl-f{position:relative;border:2px solid var(--line);background:rgba(0,0,0,.5);border-radius:12px;padding:0 0 6px;color:var(--ink);font:inherit;cursor:pointer;overflow:hidden;display:flex;flex-direction:column;align-items:center;gap:3px;transition:transform .15s}
.fwl-f:hover{transform:translateY(-2px)}.fwl-f img{width:100%;aspect-ratio:1;object-fit:cover;object-position:top;display:block}
.fwl-f b{font-size:12px}.fwl-f small{font-size:11.5px;font-weight:800;color:var(--dim)}
.fwl-f.up{border-color:rgba(52,211,153,.75)}.fwl-f.up small{color:#34d399}.fwl-f.down{border-color:rgba(248,113,113,.5)}.fwl-f.down small{color:#f87171}
.fwl-f.used{opacity:.42}.fwl-cell{position:relative;display:flex}.fwl-cell .fwl-f{flex:1;min-width:0}.fwl-f span{font-size:11px;color:var(--dim);line-height:1}
.fwl-x{position:absolute;top:0;right:0;width:30px;height:30px;border:0;border-radius:0 10px 0 10px;background:rgba(0,0,0,.78);color:#fff;font:700 18px/1 system-ui;cursor:pointer}
.fwl-own{display:flex;align-items:center;justify-content:center;gap:6px 14px;flex-wrap:wrap;margin-top:14px;font-size:13px;color:var(--dim)}.fwl-own button{border:1px solid #fbbf24;background:rgba(251,191,36,.12);color:#fbbf24;font:inherit;font-weight:800;font-size:15px;border-radius:22px;padding:10px 20px;cursor:pointer}.fwl-own button:hover{background:rgba(251,191,36,.24)}
.fwl-note{display:flex;align-items:center;gap:12px;max-width:560px;margin:14px auto 0;padding:8px 14px 8px 8px;border:1px solid rgba(255,90,80,.55);border-radius:12px;background:rgba(120,14,18,.28)}.fwl-note img{width:54px;height:54px;object-fit:cover;object-position:top;border-radius:9px;flex-shrink:0}.fwl-note p{margin:0;font-size:14px;line-height:1.4;color:rgba(255,255,255,.86)}.fwl-note b{display:block;color:#ff9d94;font-size:15px}
.fwl-f.top{border-color:#ff5a50;box-shadow:0 0 14px rgba(255,70,60,.35)}.fwl-f mark{position:absolute;top:0;left:0;right:0;background:#c81e1e;color:#fff;font-size:10.5px;font-weight:800;line-height:1.7;text-align:center;z-index:1}.fwl-f .price{color:#ff9d94;font-weight:700}
.fwl-f:focus-visible,.fwl-slot:focus-visible,.fwl-level:focus-visible,.fwl-go:focus-visible{outline:3px solid #fff;outline-offset:2px}
.fwl-go{border:0;border-radius:24px;padding:14px 30px;font:inherit;font-size:16px;font-weight:900;cursor:pointer;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#1a1204}
.fwl-link{background:none;border:0;color:var(--dim);text-decoration:underline;font:inherit;font-size:13px;cursor:pointer;padding:6px}
.fwl-ring{display:flex;gap:4px 12px;flex-wrap:wrap;justify-content:center;font-size:12.5px;color:var(--dim);margin:2px 0 16px}.fwl-ring b{font-weight:800}
@media(max-width:700px){.fwl-levels{grid-template-columns:repeat(2,minmax(0,1fr))}.fwl-cols{gap:5px}.fwl-slot strong{font-size:10px}.fwl-vs{font-size:10.5px}.fwl-board{padding:10px 8px}.fwl-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(prefers-reduced-motion:reduce){.fwl *{animation:none!important;transition:none!important}}
`;
export const LevelStyles = () => <style dangerouslySetInnerHTML={{ __html: css }} />;

/** what beats what, one line */
export const TypeRing = () => <div className="fwl-ring">{TYPES.map(t => <span key={t}><b style={{ color: TYPE_LOOK[t].color }}>{TYPE_LOOK[t].name}</b> beats <b style={{ color: TYPE_LOOK[BEATS[t]].color }}>{TYPE_LOOK[BEATS[t]].name}</b></span>)}</div>;

interface Props {
  player: string; level: LevelId; onLevel: (l: LevelId) => void; draft: Draft | null; onDraft: (d: Draft | null) => void;
  picks: (FactionId | null)[]; onPicks: (p: (FactionId | null)[]) => void;
  prizes: { common: number; rare: number; ultra: number }; img: (f: string, t: "symbol" | "char") => string;
  sfx: { cardFlip: () => void; cardSelect: () => void; cardDeselect: () => void; roundStart: () => void; clash: () => void }; children?: React.ReactNode;
  own: OwnRebels; onOwn: () => void; onOwnOut: (f: FactionId) => void;
  /** the Rebel who has just been brought: he takes the spot being filled */
  arrived: { f: FactionId; n: number } | null;
}
export default function FactionWarsDraft({ player, level, onLevel, draft, onDraft, picks, onPicks, prizes, img, sfx, children, own, onOwn, onOwnOut, arrived }: Props) {
  const lv = levelOf(level);
  // the draw: how many of the enemy's picks are on the table, and the face going round on the next one
  const [shown, setShown] = useState(draft ? TERRITORY_COUNT : 0), [face, setFace] = useState(0), [slot, setSlot] = useState(0);
  const running = useRef<number[]>([]);
  const stop = () => { running.current.forEach(t => { clearInterval(t); clearTimeout(t); }); running.current = []; };
  useEffect(() => stop, []);
  useEffect(() => { stop(); const d = savedDraft(player, level); onDraft(d); setShown(d ? TERRITORY_COUNT : 0); setSlot(0); onPicks(Array(TERRITORY_COUNT).fill(null)); }, [player, level]);

  const draw = () => {
    if (running.current.length) return;
    const d: Draft = { level, ...draftEnemy(lv) };
    try { localStorage.setItem(draftKey(player, level), JSON.stringify(d)); } catch { /* */ }
    onDraft(d); setShown(0); sfx.roundStart();
    if (typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(TERRITORY_COUNT); return; }
    running.current.push(window.setInterval(() => setFace(n => n + 1), 85));
    for (let i = 1; i <= TERRITORY_COUNT; i++) running.current.push(window.setTimeout(() => {
      setShown(i); if (i === TERRITORY_COUNT) { sfx.clash(); stop(); } else sfx.cardFlip();
    }, i * 1150));
  };
  const skip = () => { stop(); setShown(TERRITORY_COUNT); };
  const drawing = !!draft && shown < TERRITORY_COUNT, ready = !!draft && !drawing, full = picks.every(Boolean);
  const spinFaces = useMemo(() => [...FACTION_IDS].sort((a, b) => (a.charCodeAt(1) * 7) % 11 - (b.charCodeAt(1) * 7) % 11), []);
  const seen = (i: number) => !!draft && i < shown && !draft.hidden.includes(i);

  const put = (f: FactionId, brought = false) => {
    const next = [...picks], was = next.indexOf(f);
    if (brought && was >= 0) return;   // his faction's fighter already had a spot: he is standing in it now
    if (was === slot) { next[was] = null; sfx.cardDeselect(); onPicks(next); return; }
    if (was >= 0) next[was] = null;
    next[slot] = f; sfx.cardSelect(); onPicks(next);
    const order = Array.from({ length: TERRITORY_COUNT }, (_, k) => (slot + 1 + k) % TERRITORY_COUNT), empty = order.find(k => !next[k]);
    if (empty !== undefined) setSlot(empty);
  };
  useEffect(() => { if (arrived && ready) put(arrived.f, true); }, [arrived]); // eslint-disable-line react-hooks/exhaustive-deps
  const pic = (f: FactionId) => own[f]?.thumb || img(f, "char"), called = (f: FactionId) => own[f] ? `#${own[f]!.token}` : FACTIONS[f].name;
  const badge = (mine: FactionId, i: number) => { if (!draft || !seen(i)) return { c: "", t: "Unknown" }; const v = matchup(mine, draft.defenders[i]); return v > 0 ? { c: "up", t: "▲ Strong" } : v < 0 ? { c: "down", t: "▼ Weak" } : { c: "", t: "Even" }; };

  return (
    <div className="fwl">
      <LevelStyles />
      <div className="fwl-levels" role="group" aria-label="Difficulty">
        {LEVELS.map((l: Level) => (
          <button key={l.id} type="button" className="fwl-level" style={{ ["--c" as any]: l.color }} aria-pressed={l.id === level} disabled={drawing} onClick={() => { if (l.id !== level) { sfx.cardSelect(); onLevel(l.id); } }}>
            <div><b>{l.name}</b> <i>{l.tag}</i></div>
            <p>{l.about}</p>
            <span>Win all 5: {levelPrize(prizes.ultra, l, "ultra")} REBEL</span>
          </button>
        ))}
      </div>

      <div className="fwl-board" style={{ borderColor: ready ? undefined : lv.color + "55" }}>
        <div className="fwl-say" aria-live="polite">
          {!draft && <><button type="button" className="fwl-go" onClick={draw}>Call out the enemy</button><small>It picks its five fighters first. Then you answer.</small></>}
          {drawing && <><span>The {lv.name} is choosing… {shown + 1} of {TERRITORY_COUNT}</span><button type="button" className="fwl-link" onClick={skip}>Skip</button></>}
          {ready && !full && <>Your turn: who fights {seen(slot) ? FACTIONS[draft!.defenders[slot]].name : "the hidden fighter"}?<small>Tap a fighter below. Tap a spot to change it.{draft!.hidden.length ? ` ${draft!.hidden.length} of the enemy's fighters stay${draft!.hidden.length === 1 ? "s" : ""} hidden until the fight.` : ""}</small></>}
          {ready && full && <>Your five are ready<small>Tap a spot to change it, or launch the campaign.</small></>}
        </div>
        <div className="fwl-side">Enemy</div>
        <div className="fwl-cols">
          {Array.from({ length: TERRITORY_COUNT }, (_, i) => {
            const open = !!draft && i < shown, hid = open && draft!.hidden.includes(i), spinning = drawing && i === shown;
            const e = open && !hid ? FACTIONS[draft!.defenders[i]] : null, mine = picks[i] ? FACTIONS[picks[i]!] : null, b = mine ? badge(mine.id, i) : null;
            return (
              <div className="fwl-col" key={i}>
                <em>{i + 1}</em>
                <div className={`fwl-slot${spinning ? " spin" : ""}${open ? " lock" : ""}`} style={e ? { borderColor: e.borderColor, background: e.bgColor } : undefined}>
                  {e ? <><img src={img(e.id, "char")} alt="" /><strong>{e.name}</strong></> : spinning ? <img className="sym" src={img(spinFaces[(face + i * 3) % spinFaces.length], "symbol")} alt="" /> : <><q>?</q>{hid && <strong>Hidden</strong>}</>}
                </div>
                <div className={`fwl-vs ${b?.c || ""}`}>{b ? b.t : "vs"}</div>
                <button type="button" className={`fwl-slot${ready && slot === i ? " now" : ""}${mine ? " has" : ""}`} disabled={!ready} style={mine && slot !== i ? { borderColor: mine.borderColor, background: mine.bgColor } : undefined}
                  onClick={() => { if (slot === i && picks[i]) { const n = [...picks]; n[i] = null; sfx.cardDeselect(); onPicks(n); } setSlot(i); }} aria-label={`Your fighter for territory ${i + 1}: ${mine ? mine.name : "empty"}`}>
                  {mine ? <><img src={pic(mine.id)} alt="" /><strong>{called(mine.id)}</strong></> : <q>+</q>}
                </button>
              </div>
            );
          })}
        </div>
        <div className="fwl-side">You</div>
        {ready && <div className="fwl-grid">
          {[...FACTION_IDS].map(f => { const used = picks.includes(f), b = badge(f, slot); return (
            <div key={f} className="fwl-cell">
              <button type="button" className={`fwl-f ${b.c}${used ? " used" : ""}${f === "ronin" ? " top" : ""}`} onClick={() => put(f)} title={f === "ronin" ? RONIN_CATCH : undefined}>
                {f === "ronin" && <mark>Strongest</mark>}<img src={pic(f)} alt="" /><b>{called(f)}</b>{own[f] && <span>{FACTIONS[f].name}</span>}<small>{used ? "In team" : b.t}</small>{f === "ronin" && <span className="price">No healing</span>}
              </button>
              {own[f] && <button type="button" className="fwl-x" onClick={() => { sfx.cardDeselect(); onOwnOut(f); }} aria-label={`Send Rebel #${own[f]!.token} home`}>×</button>}
            </div>); })}
        </div>}
        {ready && <div className="fwl-own"><button type="button" onClick={onOwn}>Bring your own Rebels</button><span>The ones you forged. Each takes the place of his faction's fighter.</span></div>}
        {ready && <div className="fwl-note"><img src={img("ronin", "char")} alt="" /><p><b>Ronin, the strongest of all</b>Hits harder than anyone, on your side or theirs. The price: no master, so no healing in the fight.</p></div>}
      </div>
      {children}
      <TypeRing />
    </div>
  );
}

/** in the fight: what the enemy shows, and how its faction likes to fight */
export function EnemySignal({ hint, defender, level }: { hint: Hint | null; defender: FactionId; level: Level }) {
  const h = HABITS[defender], f = FACTIONS[defender], T = ({ t }: { t: MoveType }) => <b style={{ color: TYPE_LOOK[t].color, whiteSpace: "nowrap" }}>{TYPE_LOOK[t].icon} {TYPE_LOOK[t].name}</b>;
  return (
    <div style={{ border: `1px solid ${level.color}55`, background: "rgba(0,0,0,0.45)", borderRadius: 12, padding: "8px 12px", marginBottom: 8, display: "flex", gap: "2px 16px", flexWrap: "wrap", alignItems: "baseline" }}>
      <div aria-live="polite" style={{ fontSize: 15, fontWeight: 700 }}>
        {!hint ? "…" : hint.kind === "exact" ? <>{f.name} is about to use <T t={hint.types[0]} /></> : hint.kind === "likely" ? <>{f.name} looks ready for <T t={hint.types[0]} /> <span style={{ fontSize: 12, fontWeight: 500, opacity: 0.65 }}>right 3 times out of 4</span></> : hint.kind === "two" ? <>{f.name}: <T t={hint.types[0]} /> or <T t={hint.types[1]} /></> : <>{f.name} shows nothing</>}
      </div>
      <div style={{ fontSize: 12, opacity: 0.75, lineHeight: 1.5 }}>Its habits: opens with {TYPE_LOOK[h.opens].name}, usually {TYPE_LOOK[h.usual].name}, ahead {TYPE_LOOK[h.ahead].name}, badly hurt {TYPE_LOOK[h.hurt].name}</div>
    </div>
  );
}

/** the rules, as they are played on a level */
export function HowToPlay({ level, prizes, heals, onClose }: { level: Level | null; prizes: { common: number; rare: number; ultra: number }; heals: { max: number; amount: number; cost: number }; onClose: () => void }) {
  const p = (c: "common" | "rare" | "ultra") => level ? levelPrize(prizes[c], level, c) : prizes[c];
  const rows: [string, React.ReactNode][] = level ? [
    ["The goal", <>Five territories, one fight for each. Win 1 or 2 for the Common crate ({p("common")} REBEL), 3 or 4 for Rare ({p("rare")}), all five for Ultra ({p("ultra")}).</>],
    ["Before the fight", <>The enemy picks its five first. Put a fighter against each one: Strong hits harder and takes less, Weak is the other way round. Warlord hides 1 of its fighters, Legend 2.</>],
    ["What beats what", <><TypeRing />The better type hits a third harder and takes a third less. The number on a move is its power.</>],
    ["The signal", <>The enemy has already chosen when you pick. {LEVELS.map(l => `${l.name}: ${{ exact: "it shows its move", likely: "its signal is right 3 times out of 4", two: "it shows two moves, one is real", none: "it shows nothing" }[l.signal]}`).join(". ")}. Every faction also has its habits, written next to the signal.</>],
    ["Do not repeat yourself", <>Each repeat makes a move weaker for the rest of the fight. From Veteran up the enemy also learns what you like and answers it.</>],
    ["Healing", <>{heals.max} heals for the whole campaign, +{heals.amount} health for {heals.cost} REBEL each.</>],
    ["Ronin", <>{RONIN_CATCH}</>],
    ["Your own Rebels", <>A Rebel you forged in Universe fights in the place of his faction's champion, with his own look and sword and that faction's moves.</>],
  ] : [
    ["The goal", <>Five territories, one fight for each. Both start at 100 health, the first at 0 loses.</>],
    ["Moves", <>Pick a move each round. More power is more damage, and every repeat makes a move weaker.</>],
    ["Shared campaign", <>A campaign shared with your connected Rebel is played on the classic rules, without levels.</>],
  ];
  return <RulesWindow rows={rows} onClose={onClose} />;
}
/** the window both How to play lists use (campaign and PvP) */
export function RulesWindow({ rows, onClose }: { rows: [string, React.ReactNode][]; onClose: () => void }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return createPortal(
    <div className="fwl" role="dialog" aria-modal="true" aria-label="How to play" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 3000, background: "rgba(0,0,0,.8)", display: "flex", alignItems: "center", justifyContent: "center", padding: 14 }}>
      <LevelStyles />
      <div onClick={e => e.stopPropagation()} style={{ background: "#0d101b", border: "1px solid rgba(255,255,255,.16)", borderRadius: 16, padding: "18px 20px", width: "100%", maxWidth: 680, maxHeight: "88vh", overflowY: "auto", color: "#fff" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}><b style={{ fontSize: 22 }}>How to play</b><button type="button" className="fwl-link" onClick={onClose}>Close</button></div>
        {rows.map(([t, d]) => <div key={t} style={{ padding: "10px 0", borderTop: "1px solid rgba(255,255,255,.09)" }}><div style={{ fontWeight: 800, color: "#fbbf24", fontSize: 15, marginBottom: 3 }}>{t}</div><div style={{ fontSize: 15, lineHeight: 1.5, opacity: 0.92 }}>{d}</div></div>)}
      </div>
    </div>,
    document.body);
}
