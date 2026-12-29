// lib/useDescentAudio.ts
// Hive Descent audio — same shape as useFWAudio (files live in /public/audio/*.mp3), own mute key.
import * as React from "react";
import { fightAudio } from "../components/fight/audio";

const READY = ["fw-card-flip", "fw-card-deselect", "fw-defend-block", "fw-trick-dodge", "spider-hit", "ant-die", "fw-low-hp", "collect-crystal", "fw-rally", "tunnel-win", "tunnel-lose", "fw-ambush", "fight/slash_hit_1", "fight/slash_hit_2", "fight/punch_heavy_1", "fight/block_1", "fight/block_2", "fight/magic_charge_1", "fight/magic_launch_1", "fight/swing_blade_1", "fight/swing_blade_2", "fight/swing_blade_3", "fight/swing_heavy_1", "fight/swing_heavy_2"];
const one = (n: string, k: number) => `fight/${n}_${1 + Math.floor(Math.random() * k)}`;

export function useDescentAudio() {
  const [muted, setMuted] = React.useState<boolean>(() => {
    try { return localStorage.getItem("ra:hd:muted") === "1"; } catch { return false; }
  });
  const mutedRef = React.useRef(muted); mutedRef.current = muted;
  const musicRef = React.useRef<HTMLAudioElement | null>(null);
  const trackRef = React.useRef<string | null>(null);
  const wantRef = React.useRef<{ file: string; vol: number } | null>(null);   // last requested track, so unmuting mid-floor starts it
  const lastPlay = React.useRef<Record<string, number>>({});

  const play = React.useCallback((file: string, vol = 1, minGapMs = 60) => {
    if (typeof window === "undefined" || mutedRef.current) return;
    const now = performance.now(); if (now - (lastPlay.current[file] || 0) < minGapMs) return; lastPlay.current[file] = now;
    fightAudio.file2(file, vol, 0.96 + Math.random() * 0.08);
  }, []);
  // a phone lets a page make sound only from a touch: the first one opens it for good, also for the finishing move later
  React.useEffect(() => { let first = true; const f = () => { fightAudio.ready(first ? READY : []); if (first) fightAudio.preload(); first = false; }; window.addEventListener("pointerdown", f); window.addEventListener("keydown", f); return () => { window.removeEventListener("pointerdown", f); window.removeEventListener("keydown", f); }; }, []);
  React.useEffect(() => { fightAudio.setMuted(muted); return () => fightAudio.setMuted(false); }, [muted]);

  const music = React.useCallback((file: string | null, vol = 0.35) => {
    if (typeof window === "undefined") return;
    wantRef.current = file ? { file, vol } : null;
    if (!file || mutedRef.current) { if (musicRef.current) { musicRef.current.pause(); musicRef.current = null; } trackRef.current = null; return; }
    if (trackRef.current === file && musicRef.current && !musicRef.current.paused) { try { musicRef.current.volume = vol; } catch {} return; }
    if (musicRef.current) { musicRef.current.pause(); musicRef.current = null; }
    try { const a = new Audio("/audio/" + file + ".mp3"); a.loop = true; a.volume = vol; void a.play().catch(() => {}); musicRef.current = a; trackRef.current = file; } catch {}
  }, []);

  const toggleMute = React.useCallback(() => {
    const next = !mutedRef.current;
    try { localStorage.setItem("ra:hd:muted", next ? "1" : "0"); } catch {}
    mutedRef.current = next;
    if (next) { if (musicRef.current) musicRef.current.pause(); }
    else if (musicRef.current) void musicRef.current.play().catch(() => {});
    else if (wantRef.current) music(wantRef.current.file, wantRef.current.vol);
    setMuted(next);
  }, [music]);

  React.useEffect(() => () => { if (musicRef.current) { musicRef.current.pause(); musicRef.current = null; } }, []);

  return React.useMemo(() => ({
    muted, toggleMute, music, play,
    sfx: {
      card: () => play("fw-card-flip", 0.5),
      deselect: () => play("fw-card-deselect", 0.4),
      /** the blade on its way; the blow itself has its own sound */
      swing: (heavy = false) => play(heavy ? one("swing_heavy", 2) : one("swing_blade", 3), 0.5),
      hit: () => play(one("slash_hit", 2), 0.85),
      heavy: () => { play(one("slash_hit", 2), 0.95); play("fight/punch_heavy_1", 0.7); },
      block: () => play("fw-defend-block", 0.6),
      charge: () => { play("fight/magic_charge_1", 0.75); play("fw-rally", 0.3); },
      parry: () => { play(one("block", 2), 0.95); play("fw-defend-block", 0.35); },
      magic: () => play("fight/magic_launch_1", 0.6),
      trick: () => play("fw-trick-dodge", 0.6),
      playerHit: () => { play(one("slash_hit", 2), 0.75); play("spider-hit", 0.8); },
      enemyDie: () => play("ant-die", 0.7),
      lowHp: () => play("fw-low-hp", 0.6, 4000),
      floorClear: () => play("collect-crystal", 0.7),
      rally: () => play("fw-rally", 0.6),
      win: () => play("tunnel-win", 0.8),
      lose: () => play("tunnel-lose", 0.8),
      ambush: () => play("fw-ambush", 0.6),
    },
  }), [muted, toggleMute, music, play]);
}
