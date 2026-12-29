// components/FactionWarsDuel.tsx — Faction Wars PvP with secret moves (matches with rules: 2): picking the team, the fight
// card with Ready, and the fight itself, for both players and for spectators. It looks and plays like the campaign
// (fwLook, FactionWarsArena); the server decides every round (lib/server/fwpvp-duel.ts), this only shows it.
import { playExchange } from "./fight/exchange";
import { createPortal } from "react-dom";
import React, { useEffect, useMemo, useRef, useState } from "react";
import FactionWarsArena from "./FactionWarsArena";
import { BATTLE_CSS } from "./fwLook";
import MyRebels from "./arena/MyRebels";
import { useOwnRebels } from "./useOwnRebels";
import { LevelStyles, RulesWindow, TYPE_LOOK, TypeRing } from "./FactionWarsDraft";
import { useMovePeek, noTouchSelect } from "./fight/useMovePeek";
import { FACTIONS, FACTION_IDS, MAX_HP, TERRITORY_COUNT, type FactionId, type Move } from "../lib/factionWarsSoloRules";
import { RONIN_CATCH, TYPES, canHeal, matchup, whyLost, type Level } from "../lib/factionWarsLevels";
import { MISSES, ROUND_MS, blockedMove, duelBonus, duelDesc, duelMove, powerLeft, typeCount } from "../lib/factionWarsDuel";
import type { PvpMatch, PvpSide } from "../lib/types/fwpvp";
import type { useFWAudio } from "../lib/useFWAudio";

type Sfx = ReturnType<typeof useFWAudio>["sfx"];
type Anim = "idle" | "attack" | "magic" | "trick" | "defend" | "win" | "lose";
const img = (f: string, t: "symbol" | "char") => `/factions/${f}-${t}.${f === "bushi" ? "jpg" : f === "shogun" && t === "char" ? "JPG" : "PNG"}`;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const nameOf = (m: PvpMatch, s: PvpSide) => (s === "challenger" ? m.challengerDisplayName : m.opponentDisplayName) || (s === "challenger" ? "Challenger" : "Opponent");
const teamOf = (m: PvpMatch, s: PvpSide) => s === "challenger" ? m.challengerTeam : m.opponentTeam;
const ownOf = (m: PvpMatch, s: PvpSide) => (s === "challenger" ? m.challengerOwn : m.opponentOwn) || {};
const wonBy = (m: PvpMatch, s: PvpSide) => s === "challenger" ? m.challengerTerritoriesWon : m.opponentTerritoriesWon;
const flip = (s: PvpSide): PvpSide => s === "challenger" ? "opponent" : "challenger";

const css = `
.fwd-ready{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:14px 0}.fwd-ready div{display:flex;flex-direction:column;gap:2px;padding:12px 14px;border-radius:12px;border:2px solid rgba(255,255,255,.14);background:rgba(0,0,0,.45);font-size:15px;min-width:0}.fwd-ready div.on{border-color:#34d399;background:rgba(4,60,42,.45)}.fwd-ready b{font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fwd-mid{text-align:center}.fwd-mid p{font-size:15px;line-height:1.5;color:rgba(255,255,255,.78);margin:12px auto;max-width:560px}
.fwd-read{border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.45);border-radius:12px;padding:8px 12px;margin-bottom:8px;display:flex;gap:4px 18px;flex-wrap:wrap;align-items:center;font-size:14px}.fwd-read>b{font-size:16px;margin-right:auto}.fwd-read>span{white-space:nowrap}
.fwd-clock{display:inline-flex;align-items:center;gap:8px;font-weight:800;font-variant-numeric:tabular-nums}.fwd-clock i{display:block;width:90px;height:7px;border-radius:4px;background:rgba(255,255,255,.18);overflow:hidden}.fwd-clock u{display:block;height:100%;background:#fbbf24;transition:width .3s linear}.fwd-clock.low{color:#ff8f86}.fwd-clock.low u{background:#f87171}
.fwd-spell{border:1px solid rgba(192,132,252,.6);background:rgba(192,132,252,.14);color:#dcbcff;font:inherit;font-weight:800;font-size:15px;border-radius:20px;padding:9px 16px;cursor:pointer;white-space:nowrap}.fwd-spell small{font-weight:500;font-size:12.5px;opacity:.85}.fwd-spell:disabled{opacity:.45;cursor:default}
.fwd-quit{background:none;border:0;color:rgba(255,255,255,.6);text-decoration:underline;font:inherit;font-size:14px;cursor:pointer;padding:10px 6px}
.fwd-on{--stage:max(250px,calc(100dvh - 385px))}.fwd-on .fwb-foot{padding-right:112px}
.fwb-move.mine{border-color:#fbbf24;opacity:1!important;box-shadow:0 0 18px rgba(251,191,36,.45)}
@media(max-width:1000px){.fwd-on{--stage:max(250px,calc(100dvh - 450px))}}@media(max-width:760px){.fwd-on{--stage:max(230px,calc(100dvh - 560px));padding-bottom:70px}.fwd-on .fwb-foot{padding-right:0}.fwd-read>b{flex-basis:100%}.fwd-clock i{width:60px}}
`;
export const DuelStyles = () => <><LevelStyles /><style dangerouslySetInnerHTML={{ __html: BATTLE_CSS + css }} /></>;

export function DuelRules({ match, heals, spell, onClose }: { match: PvpMatch; heals: { max: number; amount: number; cost: number }; spell: { on: boolean; cost: number; dot: number; seconds: number }; onClose: () => void }) {
  const secs = ROUND_MS / 1000, pot = Number(match.pvpCost || 0) * 2;
  return <RulesWindow onClose={onClose} rows={[
    ["The goal", <>Five territories, one fight for each. Win three and the match is yours{pot > 0 ? <>, with the {pot.toLocaleString()} REBEL pot</> : null}. All five are played: 3 wins open a Common crate, 4 a Rare, 5 an Ultra.</>],
    ["Secret moves", <>You both choose at the same time and nobody sees the other&apos;s choice. When both are in, both moves play together. Nobody goes first.</>],
    ["What beats what", <><TypeRing />The better type hits a third harder and takes a third less. The number on a move is its power.</>],
    ["Read the other player", <>Under the picture you see what your rival has used so far. People repeat themselves: answer what they like.</>],
    ["Do not repeat yourself", <>Each repeat makes a move weaker for the rest of the fight, and easier to read.</>],
    ["Teams", <>Both teams are picked in secret and shown when both are locked. Your first pick fights in territory 1, your second in territory 2, and so on.</>],
    ["The clock", <>{secs} seconds for every move. Miss it and a move is picked for you. Miss {MISSES} in a row and you lose the match. If both of you walk away, both get the entry back.</>],
    ["Healing", <>{heals.max} heals for the whole match, +{heals.amount} health for {heals.cost} REBEL each.</>],
    ...(spell.on ? [["Death Spell", <>Once a match, {spell.cost.toLocaleString()} REBEL: the rival loses {spell.dot} health a second for {spell.seconds} seconds. It cannot finish a fighter, only a blow can.</>] as [string, React.ReactNode]] : []),
    ["Ronin", <>{RONIN_CATCH}</>],
    ["Finishing move", <>The winner of a territory chooses it, and both players see it.</>],
    ["Your own Rebels", <>A Rebel you forged fights in the place of his faction&apos;s champion, with his own look and sword. The moves and the strength stay the faction&apos;s, so he is no advantage.</>],
  ]} />;
}

/** picking five, in fighting order, without seeing the other team */
export function DuelTeam({ match, me, busy, sfx, onLock }: { match: PvpMatch; me: PvpSide; busy: boolean; sfx: Sfx; onLock: (team: FactionId[], own: string[]) => void }) {
  const [picks, setPicks] = useState<(FactionId | null)[]>(Array(TERRITORY_COUNT).fill(null)), [slot, setSlot] = useState(0), [window_, setWindow] = useState(false);
  const { own, keepOwn, arrived, chooseOwn } = useOwnRebels(), full = picks.every(Boolean), rival = nameOf(match, flip(me));
  const put = (f: FactionId, brought = false) => {
    const n = [...picks], was = n.indexOf(f); if (brought && was >= 0) return;
    if (was === slot) { n[was] = null; sfx.cardDeselect(); setPicks(n); return; }
    if (was >= 0) n[was] = null; n[slot] = f; sfx.cardSelect(); setPicks(n);
    const empty = Array.from({ length: TERRITORY_COUNT }, (_, k) => (slot + 1 + k) % TERRITORY_COUNT).find(k => !n[k]); if (empty !== undefined) setSlot(empty);
  };
  useEffect(() => { if (arrived) put(arrived.f, true); }, [arrived]); // eslint-disable-line react-hooks/exhaustive-deps
  const pic = (f: FactionId) => own[f]?.thumb || img(f, "char"), called = (f: FactionId) => own[f] ? `#${own[f]!.token}` : FACTIONS[f].name;
  return (
    <div className="fwl"><DuelStyles />
      {window_ && createPortal(<><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@700;800&family=Zen+Kaku+Gothic+New:wght@500;700&display=swap" />
        <MyRebels go="Bring him to the match" onClose={() => setWindow(false)} onPick={chooseOwn} powers={f => FACTIONS[f as FactionId]?.moves.map(m => m.label).join(", ") || ""} /></>, document.body)}
      <div className="fwl-board">
        <div className="fwl-say" aria-live="polite">{full ? <>Your five are ready<small>Lock them in. {rival} sees them only when both teams are locked.</small></> : <>Who fights in territory {slot + 1}?<small>You pick in secret, and so does {rival}. Tap a fighter, tap a spot to change it.</small></>}</div>
        <div className="fwl-cols">{picks.map((p, i) => <div className="fwl-col" key={i}><em>{i + 1}</em>
          <button type="button" className={`fwl-slot${slot === i ? " now" : ""}${p ? " has" : ""}`} style={p && slot !== i ? { borderColor: FACTIONS[p].borderColor, background: FACTIONS[p].bgColor } : undefined} aria-label={`Territory ${i + 1}: ${p ? FACTIONS[p].name : "empty"}`}
            onClick={() => { if (slot === i && p) { const n = [...picks]; n[i] = null; sfx.cardDeselect(); setPicks(n); } setSlot(i); }}>{p ? <><img src={pic(p)} alt="" /><strong>{called(p)}</strong></> : <q>+</q>}</button></div>)}</div>
        <div className="fwl-grid">{FACTION_IDS.map(f => { const used = picks.includes(f); return (
          <div key={f} className="fwl-cell"><button type="button" className={`fwl-f${used ? " used" : ""}${f === "ronin" ? " top" : ""}`} onClick={() => put(f)} title={f === "ronin" ? RONIN_CATCH : FACTIONS[f].role}>
            {f === "ronin" && <mark>Strongest</mark>}<img src={pic(f)} alt="" /><b>{called(f)}</b>{own[f] && <span>{FACTIONS[f].name}</span>}{used && <small>In team</small>}{f === "ronin" && <span className="price">No healing</span>}</button>
            {own[f] && <button type="button" className="fwl-x" onClick={() => { sfx.cardDeselect(); const o = { ...own }; delete o[f]; keepOwn(o); }} aria-label={`Send Rebel #${own[f]!.token} home`}>×</button>}</div>); })}</div>
        <div className="fwl-own"><button type="button" onClick={() => setWindow(true)}>Bring your own Rebels</button><span>The ones you forged. Each takes the place of his faction&apos;s fighter, for looks only.</span></div>
        <div className="fwl-note"><img src={img("ronin", "char")} alt="" /><p><b>Ronin, the strongest of all</b>Hits harder than anyone, on your side or theirs. The price: no master, so no healing in the fight.</p></div>
      </div>
      <div style={{ textAlign: "center" }}><button type="button" className="fwl-go" disabled={!full || busy} style={!full || busy ? { opacity: 0.45, cursor: "default" } : undefined} onClick={() => onLock(picks as FactionId[], picks.filter(f => own[f!]).map(f => own[f!]!.token))}>{busy ? "Locking…" : full ? "Lock in my team" : `Pick ${picks.filter(x => !x).length} more`}</button></div>
    </div>
  );
}

/** both teams face to face; the clock starts when both are here */
export function DuelCard({ match, me, busy, onReady, onRules, onQuit }: { match: PvpMatch; me: PvpSide | null; busy: boolean; onReady: () => void; onRules: () => void; onQuit: () => void }) {
  const a = me || "challenger", b = flip(a), ready = match.duel?.ready || { challenger: false, opponent: false }, A = teamOf(match, a), B = teamOf(match, b);
  const cell = (s: PvpSide, f: FactionId) => { const o = ownOf(match, s)[f]; return <div className="fwl-slot" style={{ borderColor: FACTIONS[f].borderColor, background: FACTIONS[f].bgColor }}><img src={o?.thumb || img(f, "char")} alt="" /><strong>{o ? `#${o.token}` : FACTIONS[f].name}</strong></div>; };
  return (
    <div className="fwl"><DuelStyles />
      <div className="fwl-board">
        <div className="fwl-side" style={{ fontSize: 16, color: "#fff" }}>{nameOf(match, b)}</div>
        <div className="fwl-cols">{B.map((f, i) => { const v = matchup(A[i], f); return <div className="fwl-col" key={i}><em>{i + 1}</em>{cell(b, f)}<div className={`fwl-vs ${v > 0 ? "up" : v < 0 ? "down" : ""}`}>{v > 0 ? "▲ Strong" : v < 0 ? "▼ Weak" : "Even"}</div>{cell(a, A[i])}</div>; })}</div>
        <div className="fwl-side" style={{ fontSize: 16, color: "#fff" }}>{me ? "You" : nameOf(match, a)}</div>
        <div className="fwd-ready">{[a, b].map(s => <div key={s} className={ready[s] ? "on" : ""}><b>{s === me ? "You" : nameOf(match, s)}</b><span>{ready[s] ? "✓ Ready" : "Not ready yet"}</span></div>)}</div>
        <div className="fwd-mid">
          {me && !ready[me] && <button type="button" className="fwl-go" disabled={busy} onClick={onReady}>I&apos;m ready</button>}
          {me && <p>{ready[me] ? <>Waiting for {nameOf(match, b)}. The fight starts the moment they press Ready, so stay on this page. If they do not come within a day, you get your entry back.</> : <>The fight starts when you are both ready. Then you have {ROUND_MS / 1000} seconds for every move, so press it when you have about ten minutes.</>}</p>}
          <button type="button" className="fwl-link" onClick={onRules}>How to play</button>{me && <button type="button" className="fwd-quit" onClick={onQuit}>Give up the match</button>}
        </div>
      </div>
    </div>
  );
}

interface FightProps {
  match: PvpMatch; me: PvpSide | null; sfx: Sfx; busy: boolean; balance: number | null;
  heals: { max: number; amount: number; cost: number; busy: boolean }; spell: { on: boolean; cost: number; dot: number; seconds: number; busy: boolean };
  onMove: (id: string, turn: string) => Promise<boolean>; onHeal: () => void; onSpell: () => void; onFinisher: (territory: number, id: string) => void; onRules: () => void; onQuit: () => void;
  /** the last blow, its finisher and the result have been shown */
  onDone: () => void;
}
interface Shown { t: number; me: number; foe: number }
export function DuelFight({ match, me, sfx, busy, balance, heals, spell, onMove, onHeal, onSpell, onFinisher, onRules, onQuit, onDone }: FightProps) {
  const a: PvpSide = me || "challenger", b = flip(a), A = teamOf(match, a), B = teamOf(match, b), duel = match.duel!;
  // the match keeps two lines per round, one per side
  const rounds = useMemo(() => { const out: { t: number; mine: Move; theirs: Move; dealt: number; taken: number; me: number; foe: number; read: number; autoMe: boolean; autoFoe: boolean }[] = [];
    for (let i = 0; i + 1 < match.roundHistory.length; i += 2) { const p = [match.roundHistory[i], match.roundHistory[i + 1]], x = p.find(r => r.attackerSide === a)!, y = p.find(r => r.attackerSide === b)!; if (!x || !y) continue;
      out.push({ t: x.territory, mine: duelMove(x.attackerFaction, x.moveId)!, theirs: duelMove(y.attackerFaction, y.moveId)!, dealt: x.damageDealt, taken: y.damageDealt, me: y.defenderHpAfter, foe: x.defenderHpAfter, read: x.read || 0, autoMe: !!x.auto, autoFoe: !!y.auto }); }
    return out; }, [match.roundHistory, a, b]);
  const [done, setDone] = useState(rounds.length), [scene, setScene] = useState<Shown | null>(null), [result, setResult] = useState<{ t: number; won: boolean; why: string[] } | null>(null);
  const [animMe, setAnimMe] = useState<Anim>("idle"), [animFoe, setAnimFoe] = useState<Anim>("idle"), [battle, setBattle] = useState<"idle" | "clash" | "win" | "lose">("idle"), [read, setRead] = useState<{ id: number; good: boolean; text: string } | null>(null);
  const alive = useRef(true), playing = useRef(false), last = useRef<Shown>({ t: Math.min(match.currentTerritory, TERRITORY_COUNT - 1), me: MAX_HP, foe: MAX_HP });
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const behind = rounds.length > done || playing.current;
  // up to date: show the match itself (heals and the Death Spell move the bars between rounds). Behind: hold the last picture
  if (!behind && match.status === "active") last.current = { t: match.currentTerritory, me: a === "challenger" ? match.challengerHp : match.opponentHp, foe: a === "challenger" ? match.opponentHp : match.challengerHp };
  const now: Shown = scene || last.current, fMe = FACTIONS[A[now.t]], fFoe = FACTIONS[B[now.t]], oMe = ownOf(match, a)[A[now.t]], oFoe = ownOf(match, b)[B[now.t]];

  const play = (side: "me" | "foe", x: Anim) => { if (side === "me") { setAnimMe(x); window.__fw3dPlayPlayer?.(x); } else { setAnimFoe(x); window.__fw3dPlayEnemy?.(x); } };
  useEffect(() => {
    if (playing.current || rounds.length <= done) return;
    playing.current = true;
    void (async () => {
      const r = rounds[done], from = last.current; setResult(null); setScene({ ...from, t: r.t });
      stage.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      setBattle("clash");
      if (r.read) { const [w, l] = r.read > 0 ? [r.mine.type, r.theirs.type] : [r.theirs.type, r.mine.type], id = Date.now(); setRead({ id, good: r.read > 0, text: `${TYPE_LOOK[w].name} beats ${TYPE_LOOK[l].name}` }); setTimeout(() => alive.current && setRead(x => x?.id === id ? null : x), 1900); }
      const over = r.me <= 0 || r.foe <= 0, won = r.foe <= 0;
      const hp = { ...from, t: r.t }, show = () => { setScene({ ...hp }); last.current = { ...hp }; };
      await playExchange({ me: r.mine.type, foe: r.theirs.type, dealt: r.dealt, taken: r.taken, iFall: r.me <= 0, heFalls: r.foe <= 0, alive: () => alive.current,
        landed: hit => { if (hit === "player") { hp.me = r.me; if (r.me > 0 && r.me < 25) sfx.lowHp(); } else hp.foe = r.foe; show(); } });
      if (!alive.current) return; hp.me = r.me; hp.foe = r.foe; show(); if (over) { await wait(400); if (!alive.current) return; }
      play("me", over ? won ? "win" : "lose" : "idle"); play("foe", over ? won ? "lose" : "win" : "idle"); setBattle(over ? won ? "win" : "lose" : "idle");
      if (over) {
        const t0 = Date.now(); await wait(700); const f = window.__fwArenaFinish; if (f) await Promise.race([f(), wait(27000)]);
        if (Date.now() - t0 < 3000) await wait(3000 - (Date.now() - t0)); if (!alive.current) return;
        const all = rounds.filter(x => x.t === r.t); if (won) sfx.territoryWin(); else sfx.territoryLose();
        setResult({ t: r.t, won, why: won || !me ? [] : whyLost({ faction: A[r.t], defender: B[r.t], rounds: all.map(x => ({ playerMove: x.mine, enemyMove: x.theirs })), healsLeft: 0, level: { reads: 0 } as Level }) });
        await wait(won || !me ? 2600 : 4600); if (!alive.current) return;
        play("me", "idle"); play("foe", "idle"); setBattle("idle"); setResult(null);
      }
      playing.current = false; setScene(null); setDone(n => n + 1);
    })();
  }, [rounds.length, done]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (match.status !== "active" && rounds.length <= done && !playing.current) onDone(); }, [match.status, rounds.length, done]); // eslint-disable-line react-hooks/exhaustive-deps

  // the clock, corrected for this computer's own time
  const skew = useRef(0); useEffect(() => { if (match.live) skew.current = match.live.now - Date.now(); }, [match.live]);
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(n => n + 1), 300); return () => clearInterval(t); }, []);
  const left = Math.max(0, (duel.deadline || 0) - Date.now() - skew.current), secs = Math.ceil(Math.min(left, ROUND_MS + 28_000) / 1000);

  const turn = `${match.currentTerritory}.${duel.round}`, [mine, setMine] = useState<{ turn: string; id: string } | null>(null), [armed, setArmed] = useState<string | null>(null);
  const chosen = !!me && (!!match.live?.picked[me] || mine?.turn === turn), rivalIn = !!match.live?.picked[b], open = !!me && match.status === "active" && !behind && !result;
  const peek = useMovePeek<Move>(), stage = useRef<HTMLDivElement>(null);
  useEffect(() => setArmed(null), [turn]);
  const tap = async (m: Move) => {
    if (!open || chosen || busy) return; if (m.oneTime && armed !== m.id) { setArmed(m.id); return; }
    setArmed(null); setMine({ turn, id: m.id }); sfx.cardSelect(); if (!await onMove(m.id, turn)) setMine(null);
  };
  const side = duel.sides[a], seen = rounds.slice(0, done), count = typeCount(seen.map(r => r.theirs.type)), log = seen.filter(r => r.t === now.t).slice(-2).reverse();
  const healed = a === "challenger" ? match.challengerHealsUsed : match.opponentHealsUsed, cast = a === "challenger" ? match.challengerSpellUsed : match.opponentSpellUsed, bleeding = a === "challenger" ? match.spellOpponentActive : match.spellChallengerActive;
  const alone = !canHeal(fMe.id), noHeal = !open || alone || heals.busy || now.me >= MAX_HP || (balance ?? 0) < heals.cost || healed >= heals.max, noCast = !open || cast || spell.busy || (balance ?? 0) < spell.cost;
  const v = matchup(fMe.id, fFoe.id), label = (f: { id: FactionId; name: string }, own: boolean, w: number) => `${own ? f.name + ", " : ""}${f.id === "ronin" ? "the strongest, no healing" : w > 0 ? "strong here" : w < 0 ? "weak here" : "even match"}`;
  const wins = (s: PvpSide) => match.territoryResults.filter(t => t.winnerSide === s && t.territory < now.t + (result ? 1 : 0)).length;
  const bonus = duelBonus(side), shown = (armed ? fMe.moves.find(m => m.id === armed) : null) || peek.peek;
  const waiting = nameOf(match, b);

  return (
    <div className="fwb fwd-on"><DuelStyles />{/* the help bubble sits on the moves: away while the clock runs */}<style>{"#rebel-support{display:none!important}"}</style>
      <div className="fwb-top">
        <b style={{ color: "#fbbf24" }}>{me ? "You" : nameOf(match, a)} {wins(a)} : {wins(b)} {nameOf(match, b)}</b>
        <div className="fwb-chips">{B.map((f, i) => { const r = match.territoryResults[i], known = r && (i < now.t || i === now.t && result); return (
          <div key={i} className={`fwb-chip${known ? r.winnerSide === a ? " won" : " lost" : i === now.t ? " now" : ""}`} title={FACTIONS[f].name}><img src={img(f, "symbol")} alt={FACTIONS[f].name} />{known && <u>{r.winnerSide === a ? "✓" : "✕"}</u>}</div>); })}</div>
        <button type="button" onClick={onRules}>How to play</button>
      </div>
      <div ref={stage} className="fwb-stage">
        {read && <div key={read.id} className="fwb-read" style={{ ["--r" as any]: !me ? "#fbbf24" : read.good ? "#34d399" : "#f87171" }}><span>{me && <b>{read.good ? "Good read! " : "Out-read! "}</b>}{read.text}</span></div>}
        <FactionWarsArena
          player={{ id: fMe.id, name: oMe ? `#${oMe.token}` : fMe.name, color: fMe.color, borderColor: fMe.borderColor, anim: animMe, hp: now.me, label: me ? label(fMe, !!oMe, v) : nameOf(match, a), symbolSrc: img(fMe.id, "symbol"), own: oMe ? { body: oMe.body, sword: oMe.sword } : null }}
          enemy={{ id: fFoe.id, name: oFoe ? `#${oFoe.token}` : fFoe.name, color: fFoe.color, borderColor: fFoe.borderColor, anim: animFoe, hp: now.foe, label: nameOf(match, b), symbolSrc: img(fFoe.id, "symbol"), own: oFoe ? { body: oFoe.body, sword: oFoe.sword } : null }}
          battleAnim={battle} preload={[...A, ...B]} arenaSeed={`${match.challengeId}|${now.t}`} arenaShared title={`TERRITORY ${now.t + 1} OF ${TERRITORY_COUNT}`}
          finisherChoice={!!me} finisherRemote finisherId={match.live?.finishers[String(now.t)] || null} onFinisher={id => onFinisher(now.t, id)} sfx={sfx} hud={{ center: `Round ${rounds.slice(0, done).filter(r => r.t === now.t).length + 1}` }} height="var(--stage)" />
      </div>
      {result ? (
        <div className={`fwb-result${result.won ? " won" : ""}`}><div><h2>Territory {result.t + 1} {me ? result.won ? "captured" : "lost" : `goes to ${nameOf(match, result.won ? a : b)}`}</h2>
          {result.why.length > 0 && <div className="fwb-why"><b>Why you lost</b>{result.why.map((t, i) => <div key={i}>{t}</div>)}</div>}{result.t + 1 < TERRITORY_COUNT && <p>Next: {FACTIONS[A[result.t + 1]].name} against {FACTIONS[B[result.t + 1]].name}</p>}</div></div>
      ) : (
        <div className="fwb-play">
          <div className="fwd-read">
            <b aria-live="polite">{behind ? "Fighting…" : match.status !== "active" ? "The match is over" : !me ? `${match.live?.picked[a] ? "✓" : "…"} ${nameOf(match, a)}   ${rivalIn ? "✓" : "…"} ${waiting}` : chosen ? `Locked in. Waiting for ${waiting}` : rivalIn ? `${waiting} has chosen. Your move` : "Choose your move"}</b>
            <span>{waiting} has used{TYPES.map(t => <React.Fragment key={t}>{" "}<b style={{ color: TYPE_LOOK[t].color }}>{TYPE_LOOK[t].icon}{count[t]}</b></React.Fragment>)}</span>
            {!behind && match.status === "active" && <span className={`fwd-clock${left < 11_000 ? " low" : ""}`}><i><u style={{ width: `${Math.min(100, left / ROUND_MS * 100)}%` }} /></i>{secs}s</span>}
          </div>
          {me && !chosen && !behind && duel.missed[me] > 0 && <div role="alert" style={{ color: "#ff9d94", fontSize: 15, fontWeight: 700, marginBottom: 8 }}>You missed the last {duel.missed[me] === 1 ? "move, so one was picked for you" : `${duel.missed[me]} moves`}. Miss {MISSES} in a row and you lose the match.</div>}
          {me && <div className="fw-move-grid" style={{ ["--n" as any]: fMe.moves.length }}>{fMe.moves.map(m => { const look = TYPE_LOOK[m.type], why = blockedMove(side, m), p = powerLeft(side, m); return (
            <button key={m.id} {...peek.bind(m, () => void tap(m))} disabled={!open || chosen || busy || !!why} className={`fwb-move${armed === m.id ? " armed" : ""}${chosen && mine?.id === m.id ? " mine" : ""}`} style={{ ...noTouchSelect, ["--t" as any]: look.color }}>
              <strong><i>{m.emoji}</i>{m.label}</strong><span><em>{look.name}</em><b title="Power">{p}{p < m.power && <small>/{m.power}</small>}</b></span>
              {(m.oneTime || why) && <small>{why || "Once per match"}</small>}{armed === m.id && <div>Tap again</div>}</button>); })}</div>}
          <div className="fwb-foot">
            {me && <p>{shown ? <><b>{shown.label}:</b> {duelDesc(shown)}</> : chosen ? "Both moves play as soon as both are in." : "Tap a move. Nobody sees it before both are in. Point at it (or hold it on a phone) to read what it does."}</p>}
            {me && bonus > 0 && <span>+{bonus} damage</span>}{me && bleeding && <span style={{ color: "#ff9d94", background: "rgba(248,113,113,.16)" }}>Death Spell on you</span>}
            {me && <button type="button" className="fwb-heal" disabled={noHeal} title={alone ? RONIN_CATCH : `Spend ${heals.cost} REBEL for +${heals.amount} health`} onClick={onHeal}>{alone ? "Ronin: no master, no healing" : <>Heal +{heals.amount} <small>{heals.cost} REBEL, {Math.max(0, heals.max - healed)} left</small></>}</button>}
            {me && spell.on && <button type="button" className="fwd-spell" disabled={noCast} onClick={onSpell} title={`The rival loses ${spell.dot} health a second for ${spell.seconds} seconds`}>{cast ? "Death Spell used" : <>Death Spell <small>{spell.cost.toLocaleString()} REBEL</small></>}</button>}
            {me && <button type="button" className="fwd-quit" onClick={onQuit}>Give up</button>}
          </div>
          {log.length > 0 && <div className="fwb-log">{log.map((r, i) => <div key={i} style={{ opacity: i ? 0.55 : 1 }}><b>{r.mine.label}</b>{r.autoMe && " (picked by the clock)"} hit for {r.dealt}, {me ? <><b>{r.theirs.label}</b>{r.autoFoe && " (picked by the clock)"} hit you for {r.taken}</> : <>{nameOf(match, b)}&apos;s <b>{r.theirs.label}</b> hit for {r.taken}</>}</div>)}</div>}
        </div>
      )}
    </div>
  );
}
