// components/HiveDescent/DescentBattle.tsx
// Hive Descent v3 battle UI: card hand + energy on top of the over-the-shoulder stage.
// Drives the pure engine, animates its events, offers boons between floors.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Leave, LeaveSheet } from "../arena/GameNav";
import dynamic from "next/dynamic";
import type { ArenaAnim } from "../arena/ArenaCharacter";
import type { StageActor, StageFx } from "./DescentStage";
import { enemySlots, PLAYER_POS, FX_LIFE } from "./DescentStage";
import { biomeOf, beginBattle, playCard, endTurn, chooseReward, choosePath, roomAct, pickCardFor, cancelPick, leaveRoom, actBlocked, isBossFloor, TUNNELS, canPlay, cardCost, aliveEnemies, RONIN_BLOOD, levelOf, finishBlocked, playFinisher, type Run, type Ev, type RewardOffer, type TunnelKind, type Enemy, type Who } from "./descentEngine";
import { getRarityColor } from "./relics";
import { upgradeCard, POWERS, type Card } from "../../lib/descentCards";
import { DESCENT_TOTAL_FLOORS } from "../../lib/descentConfig";
import { useDescentAudio } from "../../lib/useDescentAudio";
import CardFace, { CARD_CSS, RARE, TEXT, TITLE } from "./CardFace";
import { finishersFor } from "../fight/finishers";
import type { DescentOwn } from "./FactionPicker";

const DescentStage = dynamic(() => import("./DescentStage"), { ssr: false });

const FONT = TEXT;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// swing → contact, from the measured contact frames minus CLIP_OFFSETS, over the actor's clip speed (player 1.25×, enemy 1.15×)
const COMBO = 270;   // ms from the start of a chained swing to its contact
const IMPACT: Record<string, number> = { "player:attack": 440, "player:magic": 480, "player:trick": 300, "player:power": 700, "player:cast": 450, "player:focus": 420, "enemy:attack": 480, "enemy:magic": 520, "enemy:trick": 320 };

type Float = { id: number; who: "player" | number; text: string; color: string; big?: boolean };
type Log = { id: number; text: string; tone: string };
type AnimState = { anim: ArenaAnim; key: number };

type Props = { run: Run; own?: DescentOwn | null; onRun: (r: Run) => void; onAbandon: () => void };

const FinisherCinema = dynamic(() => import("./FinisherCinema"), { ssr: false });
const TUT_KEY = "ra:hd:tut:v1";

export default function DescentBattle({ run, own = null, onRun, onAbandon }: Props) {
  const biome = biomeOf(run);
  const alive = aliveEnemies(run);
  const [busy, setBusy] = useState(false);
  const [pAnim, setPAnim] = useState<AnimState>({ anim: "idle", key: 0 });
  const [eAnims, setEAnims] = useState<Record<number, AnimState>>({});
  const [flashes, setFlashes] = useState<Record<string, number>>({});
  const [dead, setDead] = useState<Record<string, boolean>>({});
  const [dispHp, setDispHp] = useState<Record<string, number>>({});
  const [bursts, setBursts] = useState<Record<string, number>>({});
  const [dispBlock, setDispBlock] = useState<Record<string, number>>({});
  const [floats, setFloats] = useState<Float[]>([]);
  const [fx, setFx] = useState<StageFx[]>([]);
  const [log, setLog] = useState<Log[]>([]);
  const [shake, setShake] = useState(0);
  const [flash, setFlash] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [targetId, setTargetId] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [strike, setStrike] = useState<number | null>(null);   // whom the blow now playing is meant for (the next target is chosen only after it)
  const [finSel, setFinSel] = useState(false), [cinema, setCinema] = useState<{ foe: Enemy; fade: () => void; go: () => void; fading?: boolean } | null>(null);
  const [showPile, setShowPile] = useState<"draw" | "discard" | "exhaust" | null>(null);
  const [dissolve, setDissolve] = useState<Record<string, number>>({});   // enemy id → when it started disintegrating
  const [gone, setGone] = useState<Record<string, boolean>>({});          // fully disintegrated → unmounted
  const audio = useDescentAudio();
  const [showHelp, setShowHelp] = useState(false);
  const helpShown = useRef(false);
  const lowHpFired = useRef(false);
  const speedRef = useRef(1);
  const idRef = useRef(1);
  const timers = useRef<number[]>([]);
  const later = useCallback((ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)); }, []);
  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);
  const [isMobile, setMobile] = useState(false), [leaving, setLeaving] = useState(false);
  useEffect(() => { const f = () => setMobile(window.innerWidth < 700); f(); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);

  useEffect(() => { if (!busy) setStrike(null); }, [busy]);
  // displayed HP/block follow the run when not animating
  useEffect(() => {
    if (busy) return;
    const hp: Record<string, number> = { player: run.player.hp }; const bl: Record<string, number> = { player: run.player.block };
    run.enemies.forEach((e) => { hp[e.id] = e.hp; bl[e.id] = e.block; });
    setDispHp(hp); setDispBlock(bl);
  }, [run, busy]);

  // default target = first living enemy
  useEffect(() => { if (targetId == null || !alive.some((e) => e.id === targetId)) setTargetId(alive[0]?.id ?? null); }, [alive, targetId]);

  const pushLog = useCallback((text: string, tone = "info") => setLog((l) => [...l.slice(-5), { id: idRef.current++, text, tone }]), []);
  const float = useCallback((who: "player" | number, text: string, color: string, big = false) => {
    const id = idRef.current++;
    setFloats((f) => [...f, { id, who, text, color, big }]);
    later(1100, () => setFloats((f) => f.filter((x) => x.id !== id)));
  }, [later]);
  const spawnFx = useCallback((kind: StageFx["kind"], who: Who, color: string) => {
    const id = idRef.current++; const life = FX_LIFE[kind];
    let x = PLAYER_POS[0], z = PLAYER_POS[2];
    if (who !== "player") { const idx = run.enemies.findIndex((e) => e.id === who.enemy); const s = enemySlots(run.enemies.length)[Math.max(0, idx)]; if (s) { x = s[0]; z = s[2]; } }
    setFx((f) => [...f, { id, kind, x, z, color, t0: performance.now(), life }]);
    later(life + 50, () => setFx((f) => f.filter((v) => v.id !== id)));
  }, [later, run]);
  const playAnim = useCallback((who: Who, anim: ArenaAnim) => {
    if (who === "player") setPAnim((a) => ({ anim, key: a.key + 1 }));
    else setEAnims((m) => ({ ...m, [who.enemy]: { anim, key: (m[who.enemy]?.key || 0) + 1 } }));
  }, []);
  const hitFlash = useCallback((who: Who) => { const k = who === "player" ? "player" : String(who.enemy); setFlashes((f) => ({ ...f, [k]: (f[k] || 0) + 1 })); }, []);
  const hitStop = useCallback((ms = 80) => { speedRef.current = 0.02; later(ms, () => { speedRef.current = 1; }); }, [later]);

  // ── floor intro
  useEffect(() => {
    if (run.phase !== "intro") return;
    setDead({}); setEAnims({}); setPAnim({ anim: "idle", key: 0 }); setSelected(null); setDissolve({}); setGone({}); lowHpFired.current = false;
    setBanner(`FLOOR ${run.floor} · ${biome.name}`);
    audio.music("hd-war", biome.kind === "combat" ? 0.38 : 0.48);
    if (biome.kind !== "combat") audio.sfx.ambush();
    const t = setTimeout(() => { setBanner(null); const r = beginBattle(run); onRun(r.run); pushLog(`${aliveEnemies(r.run).map((e) => e.name).join(", ")} — ${aliveEnemies(r.run).length > 1 ? "step forward" : "steps forward"}`, "info"); }, 1900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.phase, run.floor]);

  // first-ever battle: explain the hand before the first card is played
  useEffect(() => {
    if (run.phase !== "battle" || helpShown.current) return;
    helpShown.current = true;
    try { if (localStorage.getItem(TUT_KEY) !== "1") setShowHelp(true); } catch {}
  }, [run.phase]);
  const closeHelp = useCallback(() => { setShowHelp(false); try { localStorage.setItem(TUT_KEY, "1"); } catch {} }, []);

  // ── event playback
  const playEvents = useCallback(async (evs: Ev[], opts: { fast?: boolean } = {}) => {
    const f = opts.fast ? 0.55 : 1;
    const key = (w: Who) => (w === "player" ? "player" : String(w.enemy));
    // a blow is shown together with the one who takes it: who is striking, how often he has struck, was the last one stopped
    let by: Who | null = null, move: ArenaAnim = "attack", held = false; const struck = new Set<string>(); const same = (a: Who, b: Who) => key(a) === key(b);
    // a card that hits everybody twice: first blow on all of them, then the second
    evs = evs.slice(); for (let a = 0; a < evs.length; a++) { let z = a; const plain = (q?: Ev) => !!q && q.t === "dmg" && !q.kind; while (plain(evs[z])) z++; if (z - a > 2) { const seen: Record<string, number> = {}, run = evs.slice(a, z).map((q, i) => { const w = key((q as any).who); return { q, i, r: (seen[w] = (seen[w] || 0) + 1) }; }); if (Object.keys(seen).length > 1) evs.splice(a, z - a, ...run.sort((x, y) => x.r - y.r || x.i - y.i).map((x) => x.q)); } if (z > a) a = z; }
    for (let i = 0; i < evs.length; i++) {
      const ev = evs[i];
      /** the blows still to come in this strike */
      const blows = () => { const l: { who: Who; blocked: number }[] = []; for (let j = i + 1; j < evs.length; j++) { const q = evs[j]; if (q.t === "anim" && (q.anim === "attack" || q.anim === "magic" || q.anim === "trick" || q.anim === "cast" || q.anim === "hit")) break; if (q.t === "dmg" && !q.kind && !(by && same(q.who, by))) l.push(q); } return l; };
      switch (ev.t) {
        case "play": pushLog(`${ev.card.name}`, ev.card.type === "attack" ? "bad" : "info"); break;
        case "anim": {
          if (ev.anim === "hit" && ev.who === "player" && held) { held = false; await sleep(240 * f); playAnim("player", "idle"); break; }   // he stopped it all: no stagger, the guard comes down
          // a guard is charged now and used later: he powers up; the block itself is shown when a blow lands on it
          playAnim(ev.who, ev.anim === "defend" ? "charge" : ev.anim); held = false;
          if (ev.anim === "attack" || ev.anim === "magic" || ev.anim === "trick" || ev.anim === "cast") { by = ev.who; move = ev.anim; struck.clear(); if (ev.anim !== "cast") { const heavy = ev.anim !== "attack"; later((IMPACT[`${ev.who === "player" ? "player" : "enemy"}:${ev.anim}`] ?? 400) - 150, () => audio.sfx.swing(heavy)); } const seen = new Set<string>(); for (const b of blows()) if (b.blocked > 0 && !seen.has(key(b.who))) { seen.add(key(b.who)); playAnim(b.who, "guard"); } }
          if (ev.anim === "lose") setDead((d) => ({ ...d, [key(ev.who)]: true }));
          if (ev.who === "player" && (ev.anim === "power" || ev.anim === "cast" || ev.anim === "focus")) { audio.sfx.magic(); const c = ev.anim === "power" ? "#c48bff" : ev.anim === "cast" ? biome.particleColor : "#ffd76b"; spawnFx("aura", "player", c); if (ev.anim === "power") spawnFx("glyph", "player", c); }
          if (ev.anim === "magic") audio.sfx.magic(); else if (ev.anim === "trick") audio.sfx.trick(); else if (ev.anim === "defend") audio.sfx.charge();
          if (ev.anim !== "defend" && ev.anim !== "lose" && ev.anim !== "hit" && ev.anim !== "win") await sleep(IMPACT[`${ev.who === "player" ? "player" : "enemy"}:${ev.anim}`] ?? 400);
          else if (ev.anim === "defend") await sleep(400);
          else if (ev.anim === "lose") await sleep(150 * f);
          break;
        }
        case "dmg": {
          const k = key(ev.who);
          const total = ev.amount + ev.blocked, stopped = !ev.kind && ev.amount === 0 && ev.blocked > 0;
          // two, three, five blows: he swings for every one of them (one swing takes everybody in reach)
          if (!ev.kind && by && !same(by, ev.who) && move !== "cast") { if (struck.has(k)) { struck.clear(); if (ev.blocked > 0) playAnim(ev.who, "guard"); playAnim(by, "combo"); later(COMBO - 150, () => audio.sfx.swing()); await sleep(COMBO); } struck.add(k); }
          const nx = evs[i + 1], chain = !ev.kind && !!nx && nx.t === "dmg" && !nx.kind && !(by && same(nx.who, by));
          if (ev.kind === "poison") { float(ev.who === "player" ? "player" : ev.who.enemy, `☠ -${ev.amount}`, "#a3e635"); spawnFx("poison", ev.who, "#a3e635"); }
          else if (ev.kind === "burn") float(ev.who === "player" ? "player" : ev.who.enemy, `🔥 -${ev.amount}`, "#fb923c");
          else if (ev.kind === "thorns") float(ev.who === "player" ? "player" : ev.who.enemy, `⚘ -${ev.amount}`, "#f472b6");
          else if (ev.kind === "self") float("player", `-${ev.amount}`, "#f87171");
          else {
            const big = ev.amount >= 15;
            const txt = stopped ? `Blocked ${ev.blocked}` : `${ev.crit ? "CRIT " : ""}-${ev.amount}`;
            if (!stopped && ev.blocked > 0) { const w = ev.who === "player" ? "player" as const : ev.who.enemy; float(w, `Blocked ${ev.blocked}`, "#ffe3ab"); await sleep(230); }
            float(ev.who === "player" ? "player" : ev.who.enemy, txt, stopped ? "#ffe3ab" : ev.who === "player" ? "#f87171" : ev.crit ? "#fde68a" : "#ffffff", big || stopped);
            if (ev.blocked > 0) { playAnim(ev.who, "guardHit"); spawnFx("clash", ev.who, biome.particleColor); held = stopped; } else held = false;
            if (stopped) { audio.sfx.parry(); hitStop(ev.blocked >= 12 ? 130 : 95); setShake(ev.blocked >= 12 ? 0.9 : 0.55); later(240, () => setShake(0)); }
            else if (ev.who !== "player") { spawnFx("slash", ev.who, "#ffb27a"); spawnFx("sparks", ev.who, biome.particleColor); }
            else { spawnFx("sparks", "player", "#ff6b6b"); }
            if (total > 0 && !stopped) { hitFlash(ev.who); hitStop(big ? 110 : 70); setShake(ev.who === "player" ? (big ? 1.6 : 1) : big ? 1.1 : 0.6); if (ev.who === "player") audio.sfx.playerHit(); else if (big) audio.sfx.heavy(); else audio.sfx.hit(); }
            if (ev.who === "player" && ev.amount > 0) setFlash("rgba(255,40,60,0.3)");
            if (ev.who !== "player" && ev.amount > 0) playAnim(ev.who, "hit");
            later(240, () => { setShake(0); setFlash(null); });
          }
          setDispBlock((b) => ({ ...b, [k]: Math.max(0, (b[k] ?? 0) - ev.blocked) }));
          setDispHp((h) => ({ ...h, [k]: Math.max(0, (h[k] ?? 0) - ev.amount) }));
          if (stopped && ev.who !== "player" && !chain) { const w = ev.who; later(420, () => playAnim(w, "idle")); }
          await sleep(chain ? (struck.has(key((nx as any).who)) ? 110 : 20) : (ev.kind ? 260 : 380) * f);
          break;
        }
        case "dodge": float("player", "DODGE", "#67e8f9"); await sleep(300 * f); break;
        case "block": { const k = key(ev.who); setBursts((b) => ({ ...b, [k]: (b[k] || 0) + 1 })); setShake(0.35); later(200, () => setShake(0)); setDispBlock((b) => ({ ...b, [k]: (b[k] ?? 0) + ev.amount })); float(ev.who === "player" ? "player" : ev.who.enemy, `+${ev.amount} Block`, "#ffe3ab"); await sleep(760 * f); break; }
        case "heal": { const k = key(ev.who); setDispHp((h) => ({ ...h, [k]: (h[k] ?? 0) + ev.amount })); float(ev.who === "player" ? "player" : ev.who.enemy, `+${ev.amount}`, "#4ade80"); await sleep(260 * f); break; }
        case "status": { const label = ev.status === "energy" ? `⚡ +${ev.amount}` : POWERS[ev.status] ? POWERS[ev.status].name : `${ev.status} +${ev.amount}`; float(ev.who === "player" ? "player" : ev.who.enemy, label, ev.who === "player" ? "#fbbf24" : "#c084fc"); if (ev.status === "poison") spawnFx("poison", ev.who, "#a3e635"); if (POWERS[ev.status]) spawnFx("glyph", "player", "#c084fc"); await sleep(220 * f); break; }
        case "draw": await sleep(120 * f); break;
        case "text": pushLog(ev.text, ev.tone ?? "info"); if (ev.text.startsWith("The Queen")) { setBanner(ev.text.includes("steals") ? "THE QUEEN RISES" : "THE QUEEN'S FURY"); setShake((k) => k + 1); later(2400, () => setBanner(null)); } await sleep(160 * f); break;
        case "turn": if (ev.n > 1) pushLog(`— turn ${ev.n} —`, "info"); break;
        case "enemyDown": { pushLog(`${ev.name} destroyed · +${ev.rebel} REBEL`, "good"); audio.sfx.enemyDie(); const id = ev.enemy; later(350, () => { setDissolve((d) => ({ ...d, [String(id)]: performance.now() })); spawnFx("dissolve", { enemy: id }, biome.particleColor); }); later(1900, () => setGone((g) => ({ ...g, [String(id)]: true }))); await sleep(900); break; }
        case "floorClear": await sleep(2300); pushLog(`Floor ${ev.floor} cleared`, "boom"); audio.sfx.floorClear(); setFlash("rgba(255,255,255,0.35)"); later(300, () => setFlash(null)); await sleep(1000); break;
        case "playerDown": if (ev.revived) { audio.sfx.rally(); setDead((d) => ({ ...d, player: false })); setPAnim((a) => ({ anim: "idle", key: a.key + 1 })); } else { audio.music(null); audio.sfx.lose(); } await sleep(ev.revived ? 900 : 2400); break;
      }
    }
  }, [biome.particleColor, float, hitFlash, hitStop, later, playAnim, pushLog, spawnFx, audio]);

  // ── actions
  const doPlay = useCallback((idx: number) => {
    if (busy || run.phase !== "battle" || !canPlay(run, idx)) return;
    const card = run.hand[idx];
    const tgt = card.target === "enemy" ? (targetId ?? alive[0]?.id ?? null) : null;
    const { run: next, evs } = playCard(run, idx, tgt);
    if (next === run) return;
    setSelected(null); setFinSel(false); setStrike(tgt ?? targetId);
    setBusy(true); audio.sfx.card();
    if (next.phase === "battle") onRun(next);   // hand + energy update instantly; visuals catch up
    void (async () => { await playEvents(evs, { fast: true }); if (next.phase !== "battle") onRun(next); setBusy(false); })();
  }, [busy, run, targetId, alive, onRun, playEvents, audio]);

  const doEndTurn = useCallback(() => {
    if (busy || run.phase !== "battle") return;
    const { run: next, evs } = endTurn(run);
    setBusy(true); setSelected(null);
    void (async () => {
      pushLog("Enemy turn", "bad"); audio.sfx.deselect();
      await playEvents(evs);
      onRun(next);
      setBusy(false);
    })();
  }, [busy, run, onRun, playEvents, pushLog, audio]);

  // once the hand is spent the enemies act on their own — END TURN is only for passing early
  useEffect(() => {
    if (busy || run.phase !== "battle" || showHelp) return;
    if (run.hand.some((_, i) => canPlay(run, i))) return;
    const t = window.setTimeout(() => doEndTurn(), 750);
    return () => clearTimeout(t);
  }, [busy, run, doEndTurn, showHelp]);

  const onCardClick = useCallback((idx: number) => {
    if (busy) return;
    const card = run.hand[idx];
    if (!canPlay(run, idx)) return;
    setFinSel(false);
    if (selected !== idx && (isMobile || card.target === "enemy" && alive.length > 1)) { setSelected(idx); return; }  // a phone reads the card first; with several enemies, pick a target next
    doPlay(idx);
  }, [busy, run, alive.length, selected, doPlay, isMobile]);

  // the finishing move, once per run: a film of its own, then the enemy is gone
  const fin = run.finisher ? finishersFor(run.factionId).find((f) => f.id === run.finisher) || null : null;
  const doFinish = useCallback((id: number) => {
    const foe = run.enemies.find((e) => e.id === id); if (busy || !foe) return;
    const { run: next, evs } = playFinisher(run, id); if (next === run) return;
    setFinSel(false); setSelected(null); setStrike(id); setBusy(true); audio.sfx.card();
    const rest = async (list: Ev[]) => { await playEvents(list); onRun(next); setBusy(false); };
    const fade = () => { setCinema((c) => c && { ...c, fading: true }); setGone((g) => ({ ...g, [String(id)]: true })); setDead((d) => ({ ...d, [String(id)]: true })); };
    const go = () => { setCinema(null); void rest(evs.filter((v) => v.t !== "finisher" && !(v.t === "dmg") && !(v.t === "anim" && v.anim === "lose"))); };
    setCinema({ foe, fade, go });
  }, [busy, run, playEvents, onRun, playAnim, spawnFx, audio]);
  const canFin = !!fin && !run.finisherUsed && run.phase === "battle" && !busy, finOk = alive.filter((e) => !finishBlocked(run, e)), finWhy = alive.map((e) => finishBlocked(run, e)).find(Boolean) || null;
  const onFin = () => { if (!canFin) return; if (finSel && finOk.length === 1) { doFinish(finOk[0].id); return; } setSelected(null); setFinSel(!finSel); };

  const onPickTarget = useCallback((id: number) => {
    setTargetId(id);
    if (finSel) { doFinish(id); return; }
    if (selected != null) { const idx = selected; setSelected(null); if (canPlay(run, idx)) { const { run: next, evs } = playCard(run, idx, id); if (next !== run) { setStrike(id); setBusy(true); audio.sfx.card(); if (next.phase === "battle") onRun(next); void (async () => { await playEvents(evs, { fast: true }); if (next.phase !== "battle") onRun(next); setBusy(false); })(); } } }
  }, [selected, run, onRun, playEvents, audio, finSel, doFinish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (showHelp) { if (e.key === "Escape" || e.key === "Enter") closeHelp(); return; } if (e.key === "e" || e.key === "Enter") doEndTurn(); const n = parseInt(e.key, 10); if (n >= 1 && n <= run.hand.length) onCardClick(n - 1); if (e.key.toLowerCase() === "f") onFin(); if (e.key === "Escape") { setSelected(null); setFinSel(false); } };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [doEndTurn, onCardClick, run.hand.length, showHelp, closeHelp]);

  // ── stage props
  const p = run.player;
  const playerActor: StageActor = { id: -1, factionId: run.factionId, anim: pAnim.anim, animKey: pAnim.key, dead: !!dead.player, scale: 1, flashKey: flashes.player || 0, pos: PLAYER_POS, block: dispBlock.player ?? run.player.block, burst: bursts.player || 0 };
  const slots = enemySlots(run.enemies.length);
  const enemyActors: StageActor[] = run.enemies.map((e, i) => ({ e, i })).filter(({ e }) => !gone[String(e.id)])   /* a fallen enemy stays until his fall has been shown */.map(({ e, i }) => ({ id: e.id, factionId: e.factionId, boss: e.isBoss, queen: e.kind === "the_queen", stage: e.stage || 1, look: i, anim: eAnims[e.id]?.anim ?? "idle", animKey: eAnims[e.id]?.key ?? 0, dead: !!dead[String(e.id)] || (!e.alive && !busy), scale: e.scale, flashKey: flashes[String(e.id)] || 0, pos: slots[i], block: dispBlock[String(e.id)] ?? e.block, burst: bursts[String(e.id)] || 0, dissolveAt: dissolve[String(e.id)] ?? null }));
  const enemyById = useMemo(() => Object.fromEntries(run.enemies.map((e) => [e.id, e])) as Record<number, Enemy>, [run.enemies]);

  const renderEnemyLabel = useCallback((id: number) => {
    const e = enemyById[id]; if (!e || dead[String(id)]) return null;
    const hp = dispHp[String(id)] ?? e.hp; if (hp <= 0) return null; const bl = dispBlock[String(id)] ?? e.block, isT = id === targetId, k = e.intent.kind;
    const marks: [number, string, string, string][] = [[e.poison, "Poison", "#a3e635", "loses this much health each turn"], [e.burn, "Burn", "#ff9a4a", "loses 3 health for this many turns"], [e.vulnerable, "Vulnerable", "#ff7a8a", "takes half as much again"], [e.weak, "Weak", "#9fc4ff", "hits a quarter less"], [e.strength, "Strength", "#ffd166", "added to every hit"]];
    const hit = Math.round(Math.max(0, e.intent.dmg) * (e.weak > 0 ? 0.75 : 1)), what = e.stun > 0 ? "Stunned" : k === "guard" ? `Powers up ${e.intent.hint.replace(/\D/g, "")}` : k === "buff" ? "Gets stronger" : k === "hex" ? "Weakens you" : k === "cover" ? "Shields a friend" : k === "pierce" ? `Breaks Block ${hit}` : `${k === "heavy" ? "Heavy hit" : k === "special" ? "Unleashes" : "Hits"} ${hit}${e.intent.hits > 1 ? ` × ${e.intent.hits}` : ""}`;
    return (
      <div className={`hb-en${isT ? " t" : ""}`} style={{ ["--b" as any]: biome.particleColor }}>
        <div className={`hb-in ${e.stun > 0 ? "off" : k === "guard" || k === "buff" || k === "cover" || k === "hex" ? "calm" : k === "heavy" || k === "special" || k === "pierce" ? "big" : ""}`}>{what}</div>{e.intent.why && e.stun <= 0 && <div className="hb-why">{e.intent.why}</div>}
        <b>{e.name}{(e.stage || 1) > 1 ? (e.stage === 3 ? ", in fury" : ", winged") : ""}</b>
        <div className="hb-eh"><i style={{ width: `${Math.max(0, Math.min(1, hp / e.maxHp)) * 100}%` }} /><span>{hp}</span>{bl > 0 && <em title="Block">{bl}</em>}</div>
        {marks.some(m => m[0] > 0) && <div className="hb-mk">{marks.filter(m => m[0] > 0).map(m => <span key={m[1]} title={`${m[1]}: ${m[3]}`} style={{ color: m[2] }}>{m[1]} {m[0]}</span>)}</div>}
      </div>
    );
  }, [enemyById, dispHp, dispBlock, targetId, biome.particleColor, dead]);

  const renderEnemyFloats = useCallback((id: number) => (
    <div style={{ position: "relative", width: 160, height: 60, fontFamily: FONT }}>
      {floats.filter((f) => f.who === id).map((f) => (
        <div key={f.id} style={{ position: "absolute", left: "50%", bottom: 0, transform: "translateX(-50%)", fontWeight: 900, fontSize: f.big ? 40 : 27, color: f.color, whiteSpace: "nowrap", textShadow: `0 0 16px ${f.color}aa, 0 2px 4px #000`, animation: "hdFloat 1s cubic-bezier(0.2,0.9,0.3,1) both" }}>{f.text}</div>
      ))}
    </div>
  ), [floats]);

  const hpPct = Math.max(0, Math.min(1, (dispHp.player ?? p.hp) / p.maxHp));
  useEffect(() => { if (hpPct > 0 && hpPct < 0.25 && !lowHpFired.current) { lowHpFired.current = true; audio.sfx.lowHp(); } if (hpPct >= 0.25) lowHpFired.current = false; }, [hpPct, audio]);
  useEffect(() => { if (run.phase === "victory") { audio.music(null); audio.sfx.win(); } if (run.phase === "cashout") { audio.music(null); audio.sfx.floorClear(); } }, [run.phase, audio]);
  const pBlock = dispBlock.player ?? p.block;
  // what comes this turn, enemy by enemy: a blow that breaks Block goes straight to your health
  let left = pBlock, incoming = 0, through = 0;
  for (const e of alive) { const it = e.intent; if (e.stun > 0 || !["attack", "heavy", "multi", "special", "pierce"].includes(it.kind)) continue; const hit = Math.round(Math.max(0, it.dmg) * (e.weak > 0 ? 0.75 : 1)); for (let h = 0; h < Math.max(1, it.hits); h++) { const b = it.kind === "pierce" ? 0 : Math.min(left, hit); left -= b; incoming += hit; through += hit - b; } }
  const canEnd = run.phase === "battle" && !busy;
  const powers = Object.entries(p.powers).filter(([, n]) => n > 0);

  // what one hit of a card does now, so the number on the card is the number on the enemy
  const hitNow = (c: Card) => c.effect.dmg == null ? undefined : Math.max(0, Math.round((c.effect.dmg + p.strength + p.tempStrength) * p.dmgMult * (p.weak > 0 ? 0.75 : 1)));
  const n = run.hand.length, selCard = selected != null ? run.hand[selected] : null, shownHp = dispHp.player ?? p.hp;
  // the cards always fit: the more there are, the more they overlap
  const cw = isMobile ? 92 : 138, room = (typeof window === "undefined" ? 1200 : window.innerWidth) - (isMobile ? 34 : canFin || fin && !run.finisherUsed ? 540 : 380), lap = n > 1 ? Math.min(10, (room - cw) / (n - 1) - cw) : 0;

  return (
    <div className="hb" style={{ ["--b" as any]: biome.particleColor }}>
      <style dangerouslySetInnerHTML={{ __html: CARD_CSS + BATTLE_CSS }} />
      <DescentStage biome={biome} own={own} player={playerActor} enemies={enemyActors} impact={IMPACT} targetId={strike ?? targetId} cheer={pAnim.anim === "win"} paused={!!cinema && !cinema.fading} onPickTarget={onPickTarget} shake={shake} speedRef={speedRef} fx={fx} renderEnemyLabel={renderEnemyLabel} renderEnemyFloats={renderEnemyFloats} />
      {flash && <div style={{ position: "absolute", inset: 0, background: flash, pointerEvents: "none", animation: "hdFlash .35s ease-out both" }} />}

      <div className="hb-top">
        <div className="hb-where"><h2>Floor {run.floor}<small> of {DESCENT_TOTAL_FLOORS}, {levelOf(run).name}</small></h2><p>{biome.name === biome.name.toUpperCase() ? "The Corrupted Queen" : biome.name}</p>
          {(run.relics.length > 0 || powers.length > 0) && <div className="hb-rel">{powers.length > 0 && <b style={{ color: "#d6b3ff" }}>Working now:</b>}{powers.map(([k, c]) => <span key={k} title={POWERS[k]?.text} style={{ color: "#d6b3ff" }}>{POWERS[k]?.name || k}{c > 1 ? ` ×${c}` : ""}</span>)}{run.relics.map(r => <span key={r.id} title={describeRelic(r.effect)} style={{ color: getRarityColor(r.rarity) }}>{r.name}</span>)}</div>}
        </div>
        <div className="hb-btn"><span className="hb-gold" title="Found, not yet yours. Escape or win to keep it all, fall and you keep half">{run.unbanked} REBEL</span>
          <button type="button" onClick={() => setShowHelp(true)}>How to play</button><button type="button" onClick={audio.toggleMute}>{audio.muted ? "Sound off" : "Sound on"}</button><Leave onClick={() => setLeaving(true)} /></div>
      </div>

      {banner && <div className="hb-ban"><h1>{banner.replace(/^FLOOR (\d+) · /, "")}</h1>{/^FLOOR/.test(banner) && <p>{biome.subtitle}</p>}</div>}

      <div style={{ position: "absolute", left: isMobile ? "52%" : "62%", bottom: isMobile ? 330 : 320, width: 200, height: 80, pointerEvents: "none" }}>
        {floats.filter((f) => f.who === "player").map((f) => (<div key={f.id} style={{ position: "absolute", left: "50%", bottom: 0, transform: "translateX(-50%)", fontWeight: 900, fontSize: f.big ? 40 : 28, color: f.color, whiteSpace: "nowrap", textShadow: "0 2px 6px #000", animation: "hdFloat 1s cubic-bezier(0.2,0.9,0.3,1) both" }}>{f.text}</div>))}
      </div>

      <div className="hb-low" style={pAnim.anim === "win" ? { opacity: 0, transition: "opacity .4s", visibility: busy ? "visible" : "hidden" } : undefined}>
        <div className="hb-me">
          <div className="hb-hp" title={`${shownHp} of ${p.maxHp} health`}><i style={{ width: `${hpPct * 100}%` }} className={hpPct < 0.25 ? "bad" : ""} />{run.phase === "battle" && through > 0 && <u style={{ left: `${Math.max(0, hpPct - through / p.maxHp) * 100}%`, width: `${Math.min(hpPct, through / p.maxHp) * 100}%` }} />}<b>{shownHp}<small> / {p.maxHp}</small></b></div>
          <div className="hb-info">{pBlock > 0 && <span className="bl">{pBlock} Block</span>}{p.strength > 0 && <span className="st">+{p.strength} Strength</span>}{p.weak > 0 && <span className="in" title="Your hits are a quarter lower">You are Weak</span>}{p.tempStrength > 0 && <span className="st">+{p.tempStrength} this turn</span>}
            {run.phase === "battle" && <span className={through > 0 ? "in" : "ok"}>{incoming <= 0 ? "No attack coming" : through > 0 ? `${through} damage coming${pBlock > 0 ? ` after Block` : ""}` : "All of it blocked"}</span>}</div>
        </div>
        {finSel && fin ? <p className="hb-say"><b>{fin.name}:</b> {finOk.length === 0 ? `${finWhy}.` : finOk.length === 1 ? `ends ${finOk[0].name}, once per run. ${isMobile ? "Tap" : "Click"} it again.` : `${isMobile ? "tap" : "click"} the enemy to finish. Only once per run.`}</p> : null}
        {selCard ? <p className="hb-say">{isMobile && <><b>{selCard.name}:</b> {selCard.text} {selCard.type === "power" ? "Lasts the whole fight. " : ""}</>}{selCard.target === "enemy" && alive.length > 1 ? "Tap the enemy to hit." : "Tap the card again to play it."}</p> : null}
        <div className="hb-row">
          <div className="hb-en3"><div className={`hb-orb${p.energy ? "" : " out"}`} title="Energy: every card costs some, it is back next turn">{p.energy}</div><button type="button" onClick={() => setShowPile("draw")}>Draw {run.draw.length}</button>{isMobile && fin && !run.finisherUsed && <button type="button" className={`hb-fin${finSel ? " on" : ""}`} disabled={!canFin} onClick={onFin}>Finisher</button>}</div>
          {fin && !run.finisherUsed && !isMobile && <CardFace fin={{ id: fin.id, name: fin.name, text: "Ends one enemy. Once per run." }} w={cw} sel={finSel} off={!canFin} onClick={onFin} />}
          <div className="hb-hand" style={{ ["--w" as any]: `${cw}px` }}>
            {run.hand.map((c, i) => { const mid = (n - 1) / 2, ok = canPlay(run, i) && run.phase === "battle", d = isMobile ? 0 : i - mid; return (
              <span key={`${c.id}-${i}`} style={{ marginLeft: i ? lap : 0, transform: `translateY(${d * d * 1.6}px) rotate(${d * 1.7}deg)`, animation: `hdCard .35s ${i * 0.05}s ease-out both`, zIndex: selected === i ? 9 : i, position: "relative", display: "block" }}>
                <CardFace c={c} w={cw} cost={cardCost(run, c)} dmg={hitNow(c)} sel={selected === i} off={!ok} hotkey={isMobile ? undefined : i + 1} onClick={() => ok && onCardClick(i)} /></span>); })}
          </div>
          <div className="hb-end"><button type="button" className="go" onClick={doEndTurn} disabled={!canEnd}>{busy ? "…" : "End turn"}</button><button type="button" onClick={() => setShowPile("discard")}>Used {run.discard.length}</button></div>
        </div>
      </div>

      {showPile && <div className="hb-over" onClick={() => setShowPile(null)}><div className="hb-pan"><h2>{showPile === "draw" ? "Still to draw" : "Used cards"}</h2><p>{showPile === "draw" ? "In no particular order." : "They are shuffled back in when the draw pile is empty."}</p>
        <div className="hb-cards">{(showPile === "draw" ? [...run.draw].sort((x, y) => x.name.localeCompare(y.name)) : run.discard).map((c, i) => <CardFace key={i} c={c} w={isMobile ? 104 : 132} />)}</div><button type="button" className="hb-pill">Close</button></div></div>}
      {leaving && <LeaveSheet text={run.unbanked > 0 ? `It counts as falling: you keep half, ${Math.floor(run.unbanked / 2)} of ${run.unbanked} REBEL.` : "You have found nothing yet, and the entry is not given back."} onStay={() => setLeaving(false)} onLeave={onAbandon} />}
      {showHelp && <HelpOverlay onClose={closeHelp} ronin={run.factionId === "ronin"} />}
      {run.phase === "reward" && !busy && <RewardOverlay run={run} onChoose={(o) => onRun(chooseReward(run, o))} />}
      {cinema && fin && <FinisherCinema factionId={run.factionId} own={own} finisher={fin.id} title={fin.name} foe={cinema.foe} biome={biome} onFade={cinema.fade} onDone={cinema.go} />}
      {run.phase === "path" && <PathOverlay run={run} onPick={(k) => { audio.sfx.card(); onRun(choosePath(run, k)); }} />}
      {run.phase === "room" && <RoomOverlay run={run} onRun={(r) => { audio.sfx.card(); onRun(r); }} />}
    </div>
  );
}

const BATTLE_CSS = `
.hb-shield{position:relative;width:40px;height:46px;display:grid;place-items:center;animation:hbShield .32s cubic-bezier(.2,1.6,.4,1)}.hb-shield svg{position:absolute;inset:0;width:100%;height:100%;fill:rgba(12,9,15,.82);stroke:var(--a);stroke-width:1.6;filter:drop-shadow(0 0 7px var(--a))}.hb-shield b{position:relative;top:-2px;font:800 21px/1 ${TITLE};color:#fff}@keyframes hbShield{from{transform:scale(1.55)}}
#rebel-support{display:none!important}
.hb{position:fixed;inset:0;background:#000;color:#f7f1e8;overflow:hidden;font:500 16px/1.45 ${TEXT}}
.hb h1,.hb h2{font-family:${TITLE};font-weight:800;margin:0;text-wrap:balance}.hb p{margin:0}.hb button{font:inherit;color:inherit}
.hb-top{position:absolute;top:0;left:0;right:0;padding:14px 18px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;pointer-events:none;background:linear-gradient(rgba(0,0,0,.6),transparent);text-shadow:0 1px 6px #000;z-index:21}
.hb-where h2{font-size:28px;line-height:1}.hb-where small{font-size:16px;opacity:.7}.hb-where p{color:var(--b);font-weight:700;margin-top:4px}
.hb-rel{display:flex;gap:4px 12px;flex-wrap:wrap;margin-top:6px;font-size:14px;font-weight:700;pointer-events:auto;max-width:420px}.hb-rel span{cursor:help}
.hb-btn{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;align-items:center;pointer-events:auto}.hb-btn button,.hb-pill,.hb-en3 button,.hb-end button:not(.go){border:1px solid rgba(255,255,255,.22);background:rgba(10,7,12,.72);border-radius:10px;min-height:40px;padding:0 14px;cursor:pointer;font-weight:700;font-size:15px}.hb-btn button:hover,.hb-pill:hover{background:rgba(60,45,66,.9)}
.hb-gold{font:800 20px/1 ${TITLE};color:#ffd166;padding:0 6px}
.hb-ban{position:absolute;inset:0 0 22%;display:grid;place-content:center;text-align:center;pointer-events:none;animation:hdBanner 1.9s ease-out both;text-shadow:0 2px 24px #000;z-index:22}.hb-ban h1{font-size:clamp(38px,7vw,78px);line-height:1.05}.hb-ban p{font-size:19px;color:var(--b);margin-top:8px}
.hb-en{width:184px;text-align:center;font-family:${TEXT};color:#fff;text-shadow:0 1px 4px #000,0 0 10px rgba(0,0,0,.8);transform:translateY(-8px)}.hb-en b{display:block;font-size:15px;line-height:1.2;margin:5px 0 3px}.hb-en.t b{color:#ffd76b}
.hb-in{display:inline-block;font:800 19px/1 ${TITLE};padding:7px 12px;border-radius:9px;background:rgba(20,10,14,.86);border:2px solid #ff8a7a;color:#ffd5cd;text-shadow:none;white-space:nowrap}.hb-in.big{background:#8f1717;border-color:#ff6b5e;color:#fff}.hb-in.calm{border-color:#7fb8d6;color:#d5eefb}.hb-in.off{border-color:#c48bff;color:#e8d5ff}
.hb-why{font-size:13.5px;font-weight:700;color:#ffd9a8;margin-top:3px}
.hb-eh{position:relative;height:15px;border-radius:5px;background:rgba(0,0,0,.72);border:1px solid rgba(255,255,255,.35);width:138px;margin:0 auto}.hb-eh i{display:block;height:100%;border-radius:4px;background:linear-gradient(#ff8a78,#c81e2e);transition:width .3s}.hb-eh span{position:absolute;inset:0;font-size:13px;font-weight:800;line-height:13px}.hb-eh em{position:absolute;right:-15px;top:-6px;min-width:26px;height:26px;border-radius:7px 7px 13px 13px;background:#2f7fa8;border:2px solid #bfe9ff;font:800 13px/22px ${TEXT};text-shadow:none}
.hb-mk{display:flex;gap:0 9px;justify-content:center;flex-wrap:wrap;font-size:13.5px;font-weight:800;margin-top:3px}
.hb-low{position:absolute;left:0;right:0;bottom:0;padding:44px 18px calc(12px + env(safe-area-inset-bottom));background:linear-gradient(transparent,rgba(4,2,6,.72) 34%,rgba(4,2,6,.94));z-index:21;pointer-events:none}.hb-low button,.hb-low .hc{pointer-events:auto}
.hb-me{display:flex;align-items:center;gap:6px 18px;max-width:900px;margin:0 auto}.hb-hp{position:relative;flex:1;min-width:0;height:24px;border-radius:7px;background:rgba(0,0,0,.7);border:1px solid rgba(255,255,255,.35);overflow:hidden}.hb-hp i{display:block;height:100%;background:linear-gradient(#7df0b0,#17935a);transition:width .3s}.hb-hp i.bad{background:linear-gradient(#ff9a8a,#c81e2e)}
.hb-hp u{position:absolute;top:0;bottom:0;background:repeating-linear-gradient(45deg,#ff5a4a 0 6px,#a31414 6px 12px);animation:hbThreat 1s ease-in-out infinite}@keyframes hbThreat{50%{opacity:.55}}.hb-hp b{position:absolute;inset:0;text-align:center;font-size:16px;line-height:22px;text-shadow:0 1px 4px #000,0 0 6px #000}.hb-hp small{opacity:.8}
.hb-info{display:flex;gap:4px 14px;font-weight:800;white-space:nowrap}.hb-info .bl{color:#9fdcff}.hb-info .st{color:#ffd166}.hb-info .in{color:#ff9d8f}.hb-info .ok{color:#7df0b0}
.hb-say{text-align:center;font-size:17px;font-weight:700;color:#ffd76b;margin:10px auto -4px!important;max-width:640px;text-shadow:0 1px 5px #000;position:relative;z-index:12}
.hb-row{display:flex;align-items:flex-end;justify-content:center;gap:16px;margin-top:22px}.hb-hand{display:flex;justify-content:center;align-items:flex-end;flex:1;min-width:0;min-height:196px;padding-bottom:12px}
.hb-en3,.hb-end{display:grid;justify-items:center;gap:9px;flex:0 0 138px;padding-bottom:10px}.hb-orb{width:76px;height:76px;border-radius:50%;display:grid;place-items:center;font:800 40px/1 ${TITLE};color:#1b1204;background:radial-gradient(circle at 38% 30%,#fff3c4,#f2b02e 58%,#a86406);box-shadow:0 0 30px rgba(242,176,46,.55),inset 0 -6px 12px rgba(90,40,0,.5)}.hb-orb.out{filter:grayscale(.9) brightness(.6);box-shadow:none}
.hb-row>.hc.fin{margin-bottom:22px}.hb-en3 button.hb-fin{background:linear-gradient(#c8261c,#5c0d0d);border-color:#ff8a6b;box-shadow:0 0 16px rgba(255,75,58,.55)}.hb-fin.on{outline:3px solid #ffd76b}.hb-fin:disabled{filter:grayscale(.7) brightness(.6)}
.hb-end .go{min-width:138px;min-height:62px;border-radius:12px;border:2px solid #ffd9b0;background:linear-gradient(#e8472f,#8f1717);font:800 22px/1 ${TITLE};cursor:pointer;color:#fff;box-shadow:0 6px 20px rgba(0,0,0,.6)}.hb-end .go:disabled{filter:grayscale(.8) brightness(.6);cursor:default}
.hb-over{position:absolute;inset:0;background:rgba(6,3,9,.88);backdrop-filter:blur(7px);z-index:50;overflow-y:auto;display:flex;padding:22px 16px}.hb-pan{margin:auto;width:100%;max-width:1060px;text-align:center}.hb-pan h2{font-size:clamp(28px,4.4vw,44px);line-height:1.1}.hb-pan>p{font-size:17px;opacity:.85;margin-top:8px}
.hb-cards{display:flex;flex-wrap:wrap;gap:22px 18px;justify-content:center;margin:26px 0}.hb-pill{min-height:50px;padding:0 26px;font-size:17px;border-radius:12px}.hb-pill.red{background:#8f1717;border-color:#ff8a7a}.hb-pill.main{background:linear-gradient(#ffd77a,#e09a1c);color:#1b1204;border:0;font:800 21px/1 ${TITLE};min-height:58px;padding:0 34px}.hb-pill.main:disabled{filter:grayscale(1) brightness(.55);cursor:default}.hb-two{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:22px}
.hb-tile{--c:#fff;display:flex;flex-direction:column;gap:6px;text-align:left;width:190px;min-height:150px;padding:16px;border-radius:14px;border:2px solid color-mix(in srgb,var(--c) 65%,transparent);background:linear-gradient(170deg,color-mix(in srgb,var(--c) 26%,#17121b),#17121b 62%);cursor:pointer;transition:transform .16s,box-shadow .16s}.hb-tile b{font:800 21px/1.15 ${TITLE};color:var(--c)}.hb-tile small{font-size:13.5px;opacity:.8}.hb-tile span{font-size:15.5px;line-height:1.4}.hb-tile i{font-style:normal;margin-top:auto;font-weight:800;color:#ffd166}
.hb-tile:disabled{opacity:.5;cursor:default}.hb-tile.sel{transform:translateY(-8px);box-shadow:0 0 0 3px #ffd76b,0 0 34px rgba(255,215,107,.5)}.hb-buy{display:grid;gap:10px;justify-items:center;font-weight:800;color:#ffd166}
.hb-way{display:flex;gap:16px;justify-content:center;margin-top:26px}.hb-way .hb-tile{flex:0 1 280px;width:auto;align-items:center;text-align:center}
.hb-rule{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:4px 30px;text-align:left;margin:20px 0}.hb-rule div{padding:11px 0;border-top:1px solid rgba(255,255,255,.14)}.hb-rule b{color:#ffd166;display:block;font-size:17px}
@media(max-width:699px){.hb{font-size:15px}.hb-top{padding:10px 10px}.hb-where h2{font-size:22px}.hb-where p{font-size:14px;margin-top:2px}.hb-btn{gap:5px;max-width:58%}.hb-btn button{min-height:38px;padding:0 9px;font-size:13px}.hb-gold{flex-basis:100%;text-align:right;font-size:18px}.hb-rel{font-size:12.5px;max-width:200px}
.hb-low{padding:34px 10px calc(10px + env(safe-area-inset-bottom))}.hb-me{flex-direction:column;align-items:stretch}.hb-hp{flex:none}.hb-info{justify-content:center}.hb-row{flex-wrap:wrap;gap:6px 10px;margin-top:16px;justify-content:space-between}.hb-hand{order:-1;flex:1 0 100%;min-height:136px;padding:0 0 4px}.hb-en3,.hb-end{display:flex;align-items:center;flex:0 0 auto;padding:0}.hb-end{flex-direction:row-reverse}.hb-orb{width:46px;height:46px;font-size:26px}.hb-end .go{min-width:98px;min-height:50px;font-size:18px}.hb-en3,.hb-end{gap:6px}.hb-en3 button,.hb-end button:not(.go){padding:0 9px;font-size:13.5px}
.hc.sel{transform:translateY(-16px) scale(1.12)}.hb-hand .hc-x,.hb-hand .hc-k{display:none}.hb-hand .hc-art{height:62%}.hb-hand .hc-n{font-size:14.5px;margin-top:-4px}.hb-en{width:130px}.hb-in{font-size:16px;padding:6px 9px}.hb-en b{font-size:13.5px}.hb-eh{width:104px}.hb-say{font-size:15px;margin:6px auto 12px!important}.hb-way{flex-direction:column}.hb-way .hb-tile{flex:none;flex-direction:row;min-height:0;text-align:left;gap:14px}.hb-way .hb-tile .m{flex:0 0 84px;width:84px}.hb-tile{width:calc(50% - 10px);min-height:120px;padding:13px}.hb-cards{gap:18px 14px}}
@media(prefers-reduced-motion:reduce){.hb *{animation-duration:.01s!important}}
@keyframes hdFlash{from{opacity:.9}to{opacity:0}}
@keyframes hdFloat{0%{opacity:0;transform:translate(-50%,10px) scale(.6)}18%{opacity:1;transform:translate(-50%,-4px) scale(1.15)}70%{opacity:1;transform:translate(-50%,-26px) scale(1)}100%{opacity:0;transform:translate(-50%,-46px) scale(.95)}}
@keyframes hdBanner{0%{opacity:0;transform:scale(1.1)}15%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0}}
@keyframes hdCard{from{opacity:0;transform:translateY(46px)}}
`;

function HelpOverlay({ onClose, ronin }: { onClose: () => void; ronin: boolean }) {
  const rows: [string, string][] = [
    ["Play cards", "Every turn you draw 5 cards and get 3 energy. The gold number on a card is what it costs."],
    ["Read the enemy", "The sign over an enemy is what it does next. The striped part of your health bar is what you will lose if you do nothing."],
    ["Power Up and Block", "Power Up gives you Block: the glow round you and the number on your back. A hit takes it from there first, then from your health. It lasts for this turn only."],
    ["One life", "Your health is not refilled between the ten floors."],
    ["Between floors", "Take a boon, then choose a tunnel: easier, richer, or with a stop on the way."],
    ["REBEL", "Escape after floor 3, 6 or 9 and keep everything. Fall and you keep half. Bosses wait on 4, 8 and 10."],
    ["Strength", "Added to every hit for the rest of the fight."],
    ["Vulnerable, Weak", "Vulnerable takes half as much again. Weak hits a quarter less."],
    ["Poison, Burn", "Poison takes its number in health each turn, then drops by 1. Burn takes 3 a turn."],
    ["Stun", "The enemy loses its next turn."],
    ["Once per fight", "The card is gone after you play it, and back on the next floor."],
    ["Power cards", "Purple. Play one once and it keeps working until the fight ends. Play them early."],
    ["Finisher", `The move you chose before the run, once per run and free. It ends any enemy, a boss when he is below half health, the Queen below a third.`],
    ["Warlord and Legend", "The enemies think. Small words under the sign say what made them choose it: hide behind Block every turn and one will break through it."],
    ["Ronin", `The strongest of all, but no master, so nobody can heal the Ronin. Only cutting down an enemy gives ${RONIN_BLOOD} health back.${ronin ? " That is you." : ""}`],
  ];
  return <div className="hb-over" style={{ zIndex: 60 }} onClick={onClose}><div className="hb-pan" style={{ maxWidth: 860 }} onClick={(e) => e.stopPropagation()}><h2>How to play</h2><div className="hb-rule">{rows.map(([a, b]) => <div key={a}><b>{a}</b>{b}</div>)}</div><button type="button" className="hb-pill main" onClick={onClose}>Into the hive</button></div></div>;
}

function RewardOverlay({ run, onChoose }: { run: Run; onChoose: (o: RewardOffer) => void }) {
  const offers = run.rewardOffers.filter((o) => o.kind !== "cashout"), rested = offers.every((o) => o.kind === "skip"), cash = run.rewardOffers.find((o) => o.kind === "cashout");
  const [sel, setSel] = useState<number | null>(rested ? 0 : null), m = window.innerWidth < 700;
  return (
    <div className="hb-over"><div className="hb-pan">
      <h2>{rested ? `Floor ${run.floor} cleared` : "Choose a boon"}</h2>
      <p>{rested ? "You rested at the camp, so there is no boon this time. " : `Floor ${run.floor} cleared. `}Health {run.player.hp} of {run.player.maxHp}, {run.deck.length} cards, {run.unbanked} REBEL found.</p>
      {!rested && <div className="hb-cards">{offers.map((o, i) => o.kind === "card"
        ? <span key={i} style={{ display: "grid", gap: 8, justifyItems: "center" }}><CardFace c={o.card} w={m ? 136 : 172} sel={sel === i} onClick={() => setSel(i)} /><small style={{ color: RARE[o.card.rarity]?.c, fontWeight: 800, fontSize: 15 }}>{RARE[o.card.rarity]?.name}</small></span>
        : <button key={i} type="button" className={`hb-tile${sel === i ? " sel" : ""}`} aria-pressed={sel === i} onClick={() => setSel(i)} style={{ ["--c" as any]: o.kind === "relic" ? getRarityColor(o.relic.rarity) : o.kind === "heal" ? "#7df0b0" : "#ffd166" }}><b>{o.title}</b><small>{o.kind === "relic" ? "Relic, works for the whole run" : o.kind === "heal" ? "Healing" : "Upgrade"}</small><span>{o.kind === "relic" ? describeRelic(o.relic.effect) : o.desc}</span></button>)}</div>}
      <div className="hb-two" style={{ position: "sticky", bottom: 0, zIndex: 6, padding: "14px 0 10px", alignSelf: "stretch", justifyContent: "center", background: "linear-gradient(transparent, rgba(8,5,12,.96) 26%)" }}><button type="button" className="hb-pill main" disabled={sel == null} onClick={() => sel != null && onChoose(offers[sel])}>{rested ? "On to the tunnels" : sel == null ? "Pick one" : "Take it"}</button>
        {cash && <button type="button" className="hb-pill" onClick={() => onChoose(cash)}>Escape now with {run.unbanked} REBEL</button>}</div>
      <p style={{ fontSize: 15 }}>{cash ? "Escaping ends the run and keeps everything. " : ""}{DESCENT_TOTAL_FLOORS - run.floor} floors to go. If you fall you keep half.</p>
    </div></div>
  );
}

/** A tunnel mouth, lit from inside by what waits in it. */
function Mouth({ kind }: { kind: TunnelKind }) {
  const c = TUNNELS[kind].color; const id = `hdm-${kind}`;
  const glyph: Record<TunnelKind, React.ReactNode> = {
    hunt: <path d="M42 92 L70 58 M64 56 L73 55 L72 64 M78 92 L50 58 M56 56 L47 55 L48 64" />,
    royal: <path d="M40 84 L36 58 L50 70 L60 50 L70 70 L84 58 L80 84 Z" />,
    camp: <path d="M60 50 C74 64 76 74 70 84 C68 78 65 76 62 72 C60 80 52 80 50 86 C44 74 54 66 60 50 Z M42 94 L78 94" />,
    shrine: <path d="M38 58 L82 58 M43 66 L77 66 M48 58 L46 94 M72 58 L74 94" />,
    smuggler: <path d="M50 58 C38 72 38 94 60 94 C82 94 82 72 70 58 Z M50 58 L70 58 M54 50 L66 50" />,
  };
  return (
    <svg viewBox="0 0 120 112" width="100%" aria-hidden style={{ display: "block" }}>
      <defs><radialGradient id={id} cx="50%" cy="74%" r="62%"><stop offset="0" stopColor={c} stopOpacity=".85" /><stop offset=".5" stopColor={c} stopOpacity=".28" /><stop offset="1" stopColor="#050208" /></radialGradient></defs>
      <path d="M4 112 L8 62 L18 34 L38 14 L62 5 L86 15 L103 36 L112 66 L116 112 Z" fill="#1d1620" stroke="#3a2d3c" strokeWidth="1.5" />
      <path d="M18 112 L20 68 L30 42 L46 25 L62 19 L79 27 L92 44 L100 70 L102 112 Z" fill={`url(#${id})`} />
      <g fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity=".95">{glyph[kind]}</g>
    </svg>
  );
}

function PathOverlay({ run, onPick }: { run: Run; onPick: (k: TunnelKind) => void }) {
  const next = run.floor + 1, boss = isBossFloor(next);
  return (
    <div className="hb-over"><div className="hb-pan"><h2>Choose your tunnel</h2><p>{boss ? `A boss waits on floor ${next}. One stop before it. ` : `All of them lead to floor ${next}. `}Health {run.player.hp} of {run.player.maxHp}, {run.unbanked} REBEL found.</p>
      <div className="hb-way">{run.paths.map((k, i) => <button key={k} type="button" className="hb-tile" onClick={() => onPick(k)} style={{ ["--c" as any]: TUNNELS[k].color, animation: `hdCard .4s ${i * 0.07}s ease-out both` }}><span className="m" style={{ width: "78%" }}><Mouth kind={k} /></span><span><b style={{ display: "block", marginBottom: 5 }}>{TUNNELS[k].name}</b>{TUNNELS[k].text}</span></button>)}</div>
    </div></div>
  );
}

function RoomOverlay({ run, onRun }: { run: Run; onRun: (r: Run) => void }) {
  const room = run.room!, t = TUNNELS[room.kind], pend = run.pending, m = window.innerWidth < 700; const [sel, setSel] = useState<number | null>(null);
  useEffect(() => { setSel(null); }, [pend]);
  if (pend) {
    const c = sel != null ? run.deck[sel] : null, verb = pend.pick === "upgrade" ? "Upgrade" : pend.pick === "remove" ? "Remove" : "Copy", w = m ? 104 : 132;
    return (
      <div className="hb-over"><div className="hb-pan"><h2 style={{ color: t.color }}>{verb} which card?</h2><p>{pend.pick === "remove" ? "It is gone for the rest of the run." : pend.pick === "copy" ? "You will have two of it." : "A card can be upgraded once."}</p>
        <div className="hb-cards">{run.deck.map((x, i) => { const no = pend.pick === "upgrade" && x.up; return <CardFace key={i} c={sel === i && pend.pick === "upgrade" ? upgradeCard(x) : x} w={w} sel={sel === i} off={no} onClick={no ? undefined : () => setSel(i)} />; })}</div>
        <div className="hb-two" style={{ position: "sticky", bottom: 0, padding: "22px 0 10px", zIndex: 6, alignSelf: "stretch", justifyContent: "center", background: "linear-gradient(transparent, rgba(8,5,12,.96) 26%)" }}><button type="button" className="hb-pill" onClick={() => onRun(cancelPick(run))}>Back</button><button type="button" className="hb-pill main" disabled={!c} onClick={() => sel != null && onRun(pickCardFor(run, sel))}>{verb}{c ? ` ${c.name}` : ""}</button></div>
      </div></div>
    );
  }
  return (
    <div className="hb-over"><div className="hb-pan"><div style={{ width: 110, margin: "0 auto 8px" }}><Mouth kind={room.kind} /></div><h2 style={{ color: t.color }}>{t.name}</h2>
      <p>{room.kind === "camp" ? "Pick one, then the fight." : room.kind === "shrine" ? "Take one bargain, or walk past." : `You carry ${run.unbanked} REBEL you have not banked. Buy as much as you like.`} Health {run.player.hp} of {run.player.maxHp}.</p>
      <div className="hb-cards">{room.acts.map((a) => { const no = actBlocked(run, a), take = () => { if (!no) onRun(roomAct(run, a.id)); }; return a.card
        ? <span key={a.id} className="hb-buy"><CardFace c={a.card} w={m ? 136 : 160} off={!!no} onClick={take} /><span style={no ? { color: "#ff9d8f" } : undefined}>{no || `${a.cost} REBEL`}</span></span>
        : <button key={a.id} type="button" disabled={!!no} className="hb-tile" onClick={take} style={{ ["--c" as any]: a.relic ? getRarityColor(a.relic.rarity) : t.color }}><b>{a.title}</b>{a.relic && <small>Relic, works for the whole run</small>}<span>{a.relic ? describeRelic(a.relic.effect) : a.desc}</span>{(a.cost || no) && <i style={no ? { color: "#ff9d8f" } : undefined}>{no || `${a.cost} REBEL`}</i>}</button>; })}</div>
      {room.kind !== "camp" && <button type="button" className="hb-pill" onClick={() => onRun(leaveRoom(run))}>{room.kind === "smuggler" ? `On to floor ${run.floor + 1}` : "Walk past"}</button>}
    </div></div>
  );
}

function describeRelic(e: import("./relics").RelicEffect): string {
  const bits: string[] = [];
  if (e.damageMult) bits.push(`${e.damageMult > 1 ? "+" : ""}${Math.round((e.damageMult - 1) * 100)}% damage`);
  if (e.maxHpAdd) bits.push(`${e.maxHpAdd > 0 ? "+" : ""}${e.maxHpAdd} max health`);
  if (e.critChanceAdd) bits.push(`+${Math.round(e.critChanceAdd * 100)}% crit`);
  if (e.critDamageAdd) bits.push(`+${Math.round(e.critDamageAdd * 30)}% damage`);
  if (e.healOnKill) bits.push(`heal ${e.healOnKill} per kill`);
  if (e.ignite) bits.push("attacks burn");
  if (e.reviveOnce) bits.push("revive once at 40%");
  if (e.dodgeIframesAdd) bits.push(`+${Math.round(e.dodgeIframesAdd / 20)}% dodge`);
  if (e.speedMult) bits.push(`+${Math.round((e.speedMult - 1) * 50)}% dodge`);
  if (e.attackSpeedMult) bits.push(`${Math.round((e.attackSpeedMult - 1) * 100)}% follow-up hit`);
  if (e.specialCooldownMult) bits.push("faction card costs 1 less");
  if (e.rebelGainMult) bits.push(`+${Math.round((e.rebelGainMult - 1) * 100)}% REBEL`);
  return bits.join(", ").replace(/^./, (x) => x.toUpperCase());
}
