// components/FactionWarsArena.tsx
//
// PRESENTATION ONLY. The shared 3D duel stage for Faction Wars (solo + PvP): both fighters in one r3f scene,
// lit in the defending faction's colour. Game logic never changes here — it still drives the fighters through
// `player.anim` / `enemy.anim` and the legacy `window.__fw3dPlayPlayer(anim)` / `window.__fw3dPlayEnemy(anim)` globals.
//
// The fighters are driven by the code fight engine (components/fight): real punches, kicks, blocks, thrown stars and
// spells that land on the opponent, hit-stop and sparks — and when a fighter is knocked out, a finishing move
// (two per faction, stylised, no gore). The winner picks one when `finisherChoice` is on (solo), otherwise it's automatic.
// `window.__fwArenaFinish()` resolves once the finishing move is over, so the game can wait for it before moving on.
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { uniKit, hasChampion, championUrl, forgeSword } from "./fight/mocap";
import { useGLTF, PerformanceMonitor } from "@react-three/drei";
import { makeSafe } from "./fight/safePass";
import { EffectComposer, Bloom, ChromaticAberration, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode, type ChromaticAberrationEffect } from "postprocessing";
import { Color, Fog, HalfFloatType, Object3D as Object3DCtor, Vector2, type PerspectiveCamera, type PointLight, type SpotLight } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { FightStage, type StageEvent } from "./fight/stage";
import { autoFinisher, finishersFor, type Finisher } from "./fight/finishers";
import { addHorns, ashen } from "./arena/husk";
import { fightAudio } from "./fight/audio";
import { LightPool, keepShaders } from "./fight/lights";
import { arenaFor, homeOf, buildArena, THEMES, type ArenaScene } from "./fight/arenas";

export type FWAnim = "idle" | "attack" | "magic" | "trick" | "defend" | "hit" | "win" | "lose";
export type FWBattleAnim = "idle" | "clash" | "win" | "lose";

export type ArenaFighter = {
  id: string;            // faction id
  name: string;
  color: string;         // faction colour (#rrggbb)
  borderColor: string;
  anim: FWAnim;
  hp: number;            // 0..100
  label: string;         // "Warrior 2/5" / "Territory Defender"
  symbolSrc: string;     // faction symbol image
  /** a Rebel its owner forged in Universe: his own body and the sword he was given there */
  own?: { body: string; sword: string } | null;
  /** one of the hive's hollow soldiers in this fighter's place (Hive Descent) */
  husk?: { look: number; tint: string; boss?: boolean } | null;
};

export type FactionWarsArenaProps = {
  player: ArenaFighter;
  enemy: ArenaFighter;
  battleAnim: FWBattleAnim;
  /** Register the legacy window.__fw3dPlay* globals (solo mode calls them). Default true. */
  registerGlobals?: boolean;
  height?: string;       // CSS height; default clamp(250px, 44vw, 380px)
  /** Faction ids to warm up in the background (the whole team + all defenders) so rotations are instant. */
  preload?: string[];
  /** Banner shown during the fly-in when a new match-up starts, e.g. "TERRITORY 3 · SHOGUN'S HOLD". */
  title?: string;
  /** picks which of the two home arenas is used; the same seed always gives the same place */
  arenaSeed?: string;
  /** PvP: both players see the same place, whoever is on the left */
  arenaShared?: boolean;
  /** a fixed place (a key of THEMES), used by previews */
  arena?: string;
  /** Let the player pick the finishing move when they win (solo). Otherwise it's picked automatically. */
  finisherChoice?: boolean;
  /** PvP: tells the game which finisher was picked here (also when the time ran out) */
  onFinisher?: (id: string) => void;
  /** PvP: somebody else chooses. The winner's pick arrives in finisherId; until then this screen waits */
  finisherRemote?: boolean; finisherId?: string | null;
  /** fighting-game bars over the picture (names, health); `center` goes between them */
  hud?: { center: string };
  /** another place than the faction arenas (Hive Descent films its finishers in the cave), with its own colours */
  place?: { node: (stage: FightStage) => React.ReactNode; fog: string; ambient: string; key: string; motes: string };
  /** play this finisher once behind a curtain before onReady */ rehearse?: string;
  /** both fighters are loaded and drawn */
  onReady?: () => void;
  /** optional game sound hooks (useFWAudio().sfx) for the finishing moves */
  sfx?: Partial<Record<"clash" | "hitLight" | "hitHeavy" | "imperial" | "ultra" | "berserker", () => void>>;
};

declare global {
  interface Window {
    __fw3dPlayPlayer?: (a: FWAnim) => void;
    __fw3dPlayEnemy?: (a: FWAnim) => void;
    __fwArenaFinish?: () => Promise<void>;
    __fwStrike?: (side: "player" | "enemy", move: string) => Promise<void>;
  }
}

type Side = "player" | "enemy";
const SIDE_X: Record<Side, number> = { player: -0.78, enemy: 0.78 };
const SUPPORTED = ["ashigaru", "buke", "bushi", "kenshi", "ronin", "samurai", "shogun", "sohei", "warrior", "wokou", "yamabushi"];
const modelPath = (f: string) => hasChampion(f) ? championUrl(f) : `/faction-wars/characters/${SUPPORTED.includes(f) ? f : "samurai"}/${SUPPORTED.includes(f) ? f : "samurai"}.glb`;
// a faction whose Universe fighter is not forged yet has no sword of its own; any small file keeps the hook order
export function preloadFaction(f: string) { useGLTF.preload(modelPath(f)); }
export function preloadOwn(o: { body: string; sword: string }) { useGLTF.preload(o.body); useGLTF.preload(forgeSword(o.sword)); }

// ── palette from a faction colour ─────────────────────────────────────────────
function mix(a: string, b: string, t: number) { return "#" + new Color(a).lerp(new Color(b), t).getHexString(); }
function palette(defenderColor: string, playerColor: string) {
  return {
    skyTop: mix(defenderColor, "#000000", 0.62),
    skyBottom: mix(defenderColor, "#05060a", 0.88),
    fog: mix(defenderColor, "#05060a", 0.84),
    ambient: mix(defenderColor, "#ffffff", 0.6),
    key: mix(defenderColor, "#ffffff", 0.7),
    rim: mix(playerColor, "#ffffff", 0.65),
    ring: defenderColor,
    motes: mix(defenderColor, "#ffffff", 0.3),
  };
}

// ── shared mutable "director" state, read by useFrame components ─────────────
type Director = { punch: number; shake: number; intro: number | null; ko: { side: Side; at: number } | null; lowHp: { player: boolean; enemy: boolean } };
const newDirector = (): Director => ({ punch: 0, shake: 0, intro: null, ko: null, lowHp: { player: false, enemy: false } });

function Atmosphere({ fog, dir, deep }: { fog: string; dir: React.MutableRefObject<Director>; deep?: boolean }) {
  const { scene } = useThree();
  const fogRef = useRef<Fog | null>(null);
  useEffect(() => { const f = new Fog(new Color(fog), 4.5, 15); fogRef.current = f; scene.fog = f; return () => { scene.fog = null; }; }, [scene, fog]);
  useFrame((_, dt) => {
    const f = fogRef.current; if (!f) return;
    const low = dir.current.lowHp.player || dir.current.lowHp.enemy;
    const targetFar = deep ? 30 : dir.current.ko ? 12 : low ? 11 : 15;
    f.far += (targetFar - f.far) * Math.min(1, dt * 2);
  });
  return null;
}


const CAM_BASE = { y: 1.02, z: 4.35, lookY: 1.16, fov: 40 };

/** the place the duel is fought in: built once per arena, ticked with the stage's mood */
function ArenaPlace({ stage, low, home }: { stage: FightStage; low: boolean; home: string }) {
  const { gl, scene } = useThree(); const ref = useRef<ArenaScene | null>(null);
  useEffect(() => { const a = buildArena(gl, home, low); a.group.userData.guardians = a.guardians; ref.current = a; scene.add(a.group); const env = scene.environment; scene.environment = a.env; (scene as any).environmentIntensity = 0.7; return () => { scene.remove(a.group); scene.environment = env; a.dispose(); ref.current = null; }; }, [gl, scene, low, home]);
  useFrame((_, dt) => ref.current?.update(Math.min(0.05, dt) * Math.max(0.3, stage.timeScale), stage.mood, !!stage.cam));
  return null;
}

/** the few lights the powers borrow, and shaders kept for the next time they are needed (see fight/lights.ts) */
function Borrowed() {
  const { gl, scene } = useThree(); const pool = useRef<LightPool | null>(null);
  useEffect(() => { gl.debug.checkShaderErrors = false; const p = pool.current = new LightPool(scene, 3); return () => { p.dispose(); pool.current = null; }; }, [gl, scene]);
  useFrame(() => { pool.current?.update(); keepShaders(gl); });
  return null;
}

/** the home fighter, twice, as giants of stone (once its model is there) */
function Guardians({ home, low }: { home: string; low: boolean }) {
  const g = useGLTF(modelPath(homeOf(home))) as any; const { scene } = useThree(); const done = useRef<any>(null);
  useFrame(() => { const a = scene.getObjectByName("arena-" + home); if (a && done.current !== a) { done.current = a; if (!low && hasChampion(homeOf(home))) a.userData.guardians?.(g); } });
  return null;
}

function CameraRig({ dir, stage }: { dir: React.MutableRefObject<Director>; stage: FightStage }) {
  const { camera } = useThree();
  const cur = useRef({ x: 0, y: CAM_BASE.y, z: CAM_BASE.z, lx: 0, ly: CAM_BASE.lookY, lz: 0, fov: CAM_BASE.fov });
  useEffect(() => { stage.fx.camera = camera; }, [camera, stage]);
  useFrame(({ clock }, dt) => {
    const d = dir.current; const t = clock.getElapsedTime(); const now = performance.now();
    let tx = Math.sin(t * 0.22) * 0.42, ty = CAM_BASE.y - 0.12 + Math.sin(t * 0.31) * 0.08, tz = CAM_BASE.z, lx = 0, ly = CAM_BASE.lookY, lz = 0, ease = 6, fov = CAM_BASE.fov;
    const shot = stage.cam;
    if (shot) {
      tx = shot.pos.x; ty = shot.pos.y; tz = shot.pos.z; lx = shot.look.x; ly = shot.look.y; lz = shot.look.z; ease = shot.ease || 4; fov = shot.fov || CAM_BASE.fov;
    } else if (d.intro != null) {
      const k = Math.min(1, (now - d.intro) / 1500);
      const e = 1 - Math.pow(1 - k, 3);
      // start low over the player's shoulder, swing round to the duel angle
      tx = -2.6 * (1 - e); ty = 1.25 - (1.25 - CAM_BASE.y) * e; tz = 1.9 + (CAM_BASE.z - 1.9) * e;
      lx = 0.9 * (1 - e); ly = 1.0 - 0.08 * e; ease = 30;
      if (k >= 1) d.intro = null;
    } else if (d.ko) {
      const sx = SIDE_X[d.ko.side];
      tx = sx * 0.35; ty = 1.18; tz = 3.6; lx = sx * 0.45; ly = 1.0; ease = 3;
    }
    d.punch *= Math.exp(-dt * 9); tz -= d.punch * 0.25;
    d.shake *= Math.exp(-dt * 7);
    const s = d.shake;
    const c = cur.current; const a = Math.min(1, dt * ease);
    c.x += (tx - c.x) * a; c.y += (ty - c.y) * a; c.z += (tz - c.z) * a; c.lx += (lx - c.lx) * a; c.ly += (ly - c.ly) * a; c.lz += (lz - c.lz) * a; c.fov += (fov - c.fov) * a;
    camera.position.set(c.x + (Math.random() - 0.5) * s * 0.09, Math.max(0.2, c.y + (Math.random() - 0.5) * s * 0.06), c.z);
    const pc = camera as PerspectiveCamera;
    // a tall, narrow arena keeps both fighters in frame by widening the lens
    const want = pc.aspect < 1.2 ? (2 * Math.atan(Math.tan((c.fov * Math.PI) / 360) * (1.2 / pc.aspect)) * 180) / Math.PI : c.fov;
    if (Math.abs(pc.fov - want) > 0.01) { pc.fov = want; pc.updateProjectionMatrix(); }
    camera.lookAt(c.lx, c.ly, c.lz);
  });
  return null;
}

function Lights({ pal, playerColor, enemyColor, dir, stage }: { pal: ReturnType<typeof palette>; playerColor: string; enemyColor: string; dir: React.MutableRefObject<Director>; stage: FightStage }) {
  const amb = useRef<any>(null); const key = useRef<any>(null); const pl = useRef<PointLight | null>(null); const el = useRef<PointLight | null>(null); const spot = useRef<SpotLight | null>(null);
  const red = useMemo(() => new Color("#ff3b3b"), []);
  const pc = useMemo(() => new Color(playerColor), [playerColor]); const ec = useMemo(() => new Color(enemyColor), [enemyColor]);
  useFrame(({ clock }, dt) => {
    const d = dir.current; const t = clock.getElapsedTime(); const a = Math.min(1, dt * 4);
    const dim = (d.ko ? 0.6 : 1) * (1 - stage.mood.dark * 0.45);
    if (amb.current) amb.current.intensity += (1.15 * dim - amb.current.intensity) * a;
    if (key.current) key.current.intensity += (1.9 * dim - key.current.intensity) * a;
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    if (pl.current) { pl.current.color.copy(pc); if (d.lowHp.player) pl.current.color.lerp(red, 0.5 + 0.5 * pulse); pl.current.intensity += ((d.lowHp.player ? 2.2 + pulse * 1.6 : 2.2) - pl.current.intensity) * a; }
    if (el.current) { el.current.color.copy(ec); if (d.lowHp.enemy) el.current.color.lerp(red, 0.5 + 0.5 * pulse); el.current.intensity += ((d.lowHp.enemy ? 2.2 + pulse * 1.6 : 2.2) - el.current.intensity) * a; }
    if (spot.current) {
      const winnerX = d.ko ? -SIDE_X[d.ko.side] : 0;
      spot.current.intensity += ((d.ko && !stage.fin ? 10 : 0) - spot.current.intensity) * a;
      spot.current.position.set(winnerX, 4.2, 1.2); spot.current.target.position.set(winnerX, 0.8, 0.1); spot.current.target.updateMatrixWorld();
    }
  });
  return (
    <>
      <ambientLight ref={amb} color={pal.ambient} intensity={1.15} />
      <hemisphereLight args={[pal.key, "#05060a", 0.6]} />
      <directionalLight ref={key} position={[2.5, 4, 3]} intensity={1.9} color={pal.key} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-3, 2.5, 2]} intensity={1.1} color={mix(pal.rim, "#ffffff", 0.6)} />
      <pointLight ref={pl} position={[-1.4, 1.6, 0.8]} intensity={1.5} distance={4} color={mix(playerColor, "#ffffff", 0.75)} />
      <pointLight ref={el} position={[1.4, 1.6, 0.8]} intensity={1.5} distance={4} color={mix(enemyColor, "#ffffff", 0.75)} />
      <spotLight ref={spot} position={[0, 4.2, 1.2]} angle={0.5} penumbra={0.6} intensity={0} color="#fff3d6" distance={9} />
    </>
  );
}


/** a faint light behind each fighter, only enough to lift dark armour off the backdrop (Miguel: characters must not look like they glow) */
function RimLights({ playerColor, enemyColor, dir }: { playerColor: string; enemyColor: string; dir: React.MutableRefObject<Director> }) {
  const a = useRef<SpotLight | null>(null), b = useRef<SpotLight | null>(null);
  const ta = useMemo(() => { const o = new Object3DCtor(); o.position.set(SIDE_X.player, 1.1, 0); return o; }, []);
  const tb = useMemo(() => { const o = new Object3DCtor(); o.position.set(SIDE_X.enemy, 1.1, 0); return o; }, []);
  useFrame(() => {
    for (const [l, t] of [[a.current, ta], [b.current, tb]] as const) { if (!l) continue; l.target = t; t.updateMatrixWorld(); }
    const k = dir.current.ko ? 0.7 : 1; if (a.current) a.current.intensity = 6 * k; if (b.current) b.current.intensity = 6 * k;
  });
  return (
    <>
      <primitive object={ta} /><primitive object={tb} />
      <spotLight ref={a} position={[SIDE_X.player - 0.6, 2.7, -2.6]} angle={0.55} penumbra={0.9} distance={9} decay={1.6} color={mix(playerColor, "#ffffff", 0.7)} intensity={6} />
      <spotLight ref={b} position={[SIDE_X.enemy + 0.6, 2.7, -2.6]} angle={0.55} penumbra={0.9} distance={9} decay={1.6} color={mix(enemyColor, "#ffffff", 0.7)} intensity={6} />
    </>
  );
}

/** glow, film tone, soft vignette, and a colour-split kick on big hits; switches itself off on devices that can't keep up */
function ArenaPost({ dir, stage, on }: { dir: React.MutableRefObject<Director>; stage: FightStage; on: boolean }) {
  const ca = useRef<ChromaticAberrationEffect | null>(null);
  const off = useMemo(() => new Vector2(0, 0), []), safe = useMemo(makeSafe, [on]);
  useEffect(() => { stage.fx.hdr = on ? 2.4 : 1; return () => { stage.fx.hdr = 1; }; }, [on, stage]);
  useFrame(() => { const s = Math.min(1, dir.current.shake * 0.5); off.set(0.0022 * s, 0.0012 * s); if (ca.current) (ca.current as any).offset = off; });
  // too slow for the glow: only the film tone stays. (Leaving the composer altogether would rebuild every surface, a freeze at the worst moment)
  if (!on) return <EffectComposer key="plain" multisampling={0} frameBufferType={HalfFloatType} enableNormalPass={false}><primitive object={safe} /><ToneMapping mode={ToneMappingMode.ACES_FILMIC} /></EffectComposer>;
  return (
    <EffectComposer key="full" multisampling={0} frameBufferType={HalfFloatType} enableNormalPass={false}>
      <primitive object={safe} />
      <Bloom mipmapBlur intensity={0.8} luminanceThreshold={1.35} luminanceSmoothing={0.25} radius={0.72} />
      <ChromaticAberration ref={ca as any} offset={off} radialModulation={false} modulationOffset={0} blendFunction={BlendFunction.NORMAL} />
      <Vignette offset={0.32} darkness={0.55} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <SMAA />
    </EffectComposer>
  );
}


type Enter = (g: any, sword?: any) => void;
function Body({ url, enter }: { url: string; enter: Enter }) { const g = useGLTF(url) as any; useEffect(() => { enter(g); }, [g.scene, enter]); return null; }
/** a forged body knows fewer moves than a champion: the missing ones are his faction champion's (same skeleton) */
function OwnBody({ url, sword, champion, enter }: { url: string; sword: string; champion: string; enter: Enter }) {
  const g = useGLTF(url) as any, w = useGLTF(sword) as any, c = useGLTF(champion) as any;
  const full = useMemo(() => { const has = new Set(g.animations.map((a: any) => a.name)); return { scene: g.scene, animations: [...g.animations, ...c.animations.filter((a: any) => !has.has(a.name))] }; }, [g, c]);
  useEffect(() => { enter(full, w); }, [full, w.scene, enter]); return null;
}
/** a hollow soldier of the hive: ash grey, with a little of the cave's glow */
function HuskBody({ look, boss, champion, enter }: { look: number; tint: string; boss?: boolean; champion: string; enter: Enter }) {
  const g = useGLTF(`/siege-war/m/${look % 2 ? "foe2" : "foe1"}.glb`) as any, w = useGLTF(forgeSword("soulrender")) as any, c = useGLTF(champion) as any;
  const full = useMemo(() => {
    const scene = cloneSkinned(g.scene);
    if (boss) addHorns(scene);
    const has = new Set(g.animations.map((a: any) => a.name)); return { scene, animations: [...g.animations, ...c.animations.filter((a: any) => !has.has(a.name))] };
  }, [g, c, boss]);
  useEffect(() => { enter(full, w); }, [full, w.scene, enter]); return null;
}
/** if a player's own Rebel cannot be loaded, the faction's champion fights for him */
class Substitute extends React.Component<{ instead: React.ReactNode; children: React.ReactNode }, { failed: boolean }> { state = { failed: false }; static getDerivedStateFromError() { return { failed: true }; } render() { return this.state.failed ? this.props.instead : this.props.children; } }
function FighterModel({ stage, side, f }: { stage: FightStage; side: Side; f: ArenaFighter }) {
  const { id, color } = f, ash = f.husk?.tint;
  const enter = useCallback<Enter>((g, sword) => {
    if (hasChampion(id)) { const { model, kit } = uniKit(g, id, cloneSkinned, sword); const F = stage.setFighter(side, model, id, color, 0.78, kit); if (ash) { const t = new Color(ash); F.rig.mats.forEach((m) => ashen(m, t)); } }
    else { const m = cloneSkinned(g.scene); m.scale.setScalar(0.011); stage.setFighter(side, m, id, color); }
  }, [stage, side, id, color, ash]);
  const cast = <Body key={id} url={modelPath(id)} enter={enter} />;
  if (f.husk) return <Substitute key="husk" instead={cast}><HuskBody {...f.husk} champion={modelPath(id)} enter={enter} /></Substitute>;
  return f.own ? <Substitute key={f.own.body} instead={cast}><OwnBody url={f.own.body} sword={forgeSword(f.own.sword)} champion={modelPath(id)} enter={enter} /></Substitute> : cast;
}
/** loads both fighters' models into the fight engine and ticks it */
/** `rehearse`: a finisher played once, very fast and without a sound, while a curtain hides the stage. Everything it needs is built and
 *  sent to the graphics chip then; without that the film stops for a moment at every new effect, and picture and sound drift apart */
function Fighters({ stage, player, enemy, onReady, rehearse }: { stage: FightStage; player: ArenaFighter; enemy: ArenaFighter; onReady?: () => void; rehearse?: string }) {
  const [take, setTake] = useState(0), st = useRef({ seen: 0, mode: rehearse ? "wait" : "go", old: null as unknown, n: 0 });
  useFrame((_, dt) => {
    const s = st.current;
    if (s.mode === "run") { for (let i = 0; i < 6 && stage.fin; i++) stage.update(0.05); if (stage.fin && performance.now() - s.n > 3000) { const F = stage.fin; F.def.steps.forEach((_, i) => { if (i < F.def.steps.length - 1) F.fired.add(i); }); F.t = F.def.dur; stage.update(0.05); }   /* a slow device: straight to the last step, which tidies up */ if (!stage.fin) { s.mode = "new"; s.old = stage.f.enemy; setTake(1); } return; }
    if (s.mode === "new") { if (stage.f.enemy === s.old) return; stage.quiet = false; s.mode = "go"; s.seen = 0; }
    stage.update(dt); if (!stage.f.player || !stage.f.enemy || ++s.seen !== 5) return;
    const f = s.mode === "wait" ? finishersFor(player.id).find((q) => q.id === rehearse) : null; s.mode = f ? "run" : "go";
    if (f) { s.n = performance.now(); stage.quiet = true; stage.ko("enemy"); void stage.runFinisher("player", f); } else onReady?.();
  });
  return <>
    <Suspense fallback={null}><FighterModel key={take} stage={stage} side="player" f={player} /></Suspense>
    <Suspense fallback={null}><FighterModel key={take} stage={stage} side="enemy" f={enemy} /></Suspense>
    <primitive object={stage.group} />
  </>;
}

// ── anim plumbing: prop path + legacy globals → (anim, animKey) ───────────────
function useAnimChannel(propAnim: FWAnim) {
  const [state, setState] = useState<{ anim: FWAnim; key: number }>({ anim: propAnim, key: 0 });
  const lastProp = useRef<FWAnim>(propAnim);
  const current = useRef<FWAnim>(propAnim);
  current.current = state.anim;
  const play = useCallback((a: FWAnim) => { setState((s) => ({ anim: a, key: s.key + 1 })); }, []);
  useEffect(() => {
    // mirror the old FactionWars3DCharacter prop semantics: react to prop changes, skip if already playing that action
    if (propAnim === lastProp.current) return;
    lastProp.current = propAnim;
    if (propAnim !== current.current) play(propAnim);
  }, [propAnim, play]);
  return { ...state, play };
}

type Float = { id: number; side: Side; text: string; color: string; big: boolean };
const CHOOSE_MS = 8000;   // time to choose a finisher before one is chosen for you
type Choice = { side: Side; options: Finisher[]; until: number };

export default function FactionWarsArena({ player, enemy, battleAnim, registerGlobals = true, height = "clamp(250px, 44vw, 380px)", preload, title, finisherChoice = false, onFinisher, finisherRemote = false, finisherId = null, sfx, arenaSeed = "", arenaShared = false, arena, hud, onReady, rehearse, place: own }: FactionWarsArenaProps) {
  const p = useAnimChannel(player.anim);
  const e = useAnimChannel(enemy.anim);
  const dir = useRef<Director>(newDirector());
  const stage = useMemo(() => new FightStage(), []);
  // glow + film look; turned off for good if the device starts dropping frames
  const [fxOn, setFxOn] = useState(true);
  // sharpness follows the size of the picture, and steps down before the glow is given up
  const box = useRef<HTMLDivElement>(null), [area, setArea] = useState(500000), [step, setStep] = useState(0);
  useEffect(() => { const el = box.current; if (!el || typeof ResizeObserver === "undefined") return; const o = new ResizeObserver(() => setArea(Math.max(1, el.clientWidth * el.clientHeight))); o.observe(el); return () => o.disconnect(); }, []);
  const dpr = Math.max(0.8, Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, [1.5, 1.2, 1, 1][step], Math.sqrt(2.1e6 / area)));
  // (a finishing move is one film: changing the picture under it would show black for a moment, so that waits until it is over)
  const slowed = useRef(false), decline = useCallback(() => setStep((n) => { if (n >= 2) setFxOn(false); return Math.min(3, n + 1); }), []);
  const [floats, setFloats] = useState<Float[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const [whiteFlash, setWhiteFlash] = useState<{ n: number; color: string; a: number }>({ n: 0, color: "#fff", a: 0.75 });
  const [callout, setCallout] = useState<{ text: string; color: string; n: number } | null>(null);
  const [finTitle, setFinTitle] = useState<{ text: string; color: string; n: number } | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const idRef = useRef(1);
  const timers = useRef<number[]>([]);
  const later = useCallback((ms: number, fn: () => void) => { const t = window.setTimeout(fn, ms); timers.current.push(t); return t; }, []);
  const sfxRef = useRef(sfx); sfxRef.current = sfx;
  const finState = useRef<{ active: boolean; running: boolean; picked: boolean; waiters: (() => void)[] }>({ active: false, running: false, picked: false, waiters: [] });
  const pending = useRef<{ float: Partial<Record<Side, Float[]>>; ko: Side | null; koTimer: number | null }>({ float: {}, ko: null, koTimer: null });
  const lastImpact = useRef<Record<Side, number>>({ player: 0, enemy: 0 });
  const colors = useRef({ player: player.color, enemy: enemy.color }); colors.current = { player: player.color, enemy: enemy.color };
  const choiceRef = useRef(finisherChoice); choiceRef.current = finisherChoice;
  const remote = useRef({ on: false, id: null as string | null, tell: onFinisher }); remote.current = { on: finisherRemote, id: finisherId, tell: onFinisher };
  const [awaiting, setAwaiting] = useState(false);
  useEffect(() => () => { timers.current.forEach(clearTimeout); finState.current.waiters.splice(0).forEach((r) => r()); }, []);
  useEffect(() => { fightAudio.preload(); }, []);

  // warm the rest of the roster only after the current pair has had the network to itself
  const preloadKey = (preload || []).join(",");
  useEffect(() => {
    const ids = Array.from(new Set(preloadKey.split(",").filter(Boolean)));
    if (!ids.length) return;
    const t = setTimeout(() => ids.forEach((f) => { try { preloadFaction(f); } catch {} }), 6000);
    return () => clearTimeout(t);
  }, [preloadKey]);

  useEffect(() => {
    if (!registerGlobals || typeof window === "undefined") return;
    window.__fw3dPlayPlayer = p.play; window.__fw3dPlayEnemy = e.play;
    return () => { if (window.__fw3dPlayPlayer === p.play) delete window.__fw3dPlayPlayer; if (window.__fw3dPlayEnemy === e.play) delete window.__fw3dPlayEnemy; };
  }, [registerGlobals, p.play, e.play]);

  // one fighter does his move; the promise is kept when the (last) blow of it has landed (fight/exchange.ts)
  useEffect(() => {
    if (!registerGlobals || typeof window === "undefined") return;
    const fn = (side: Side, move: string) => new Promise<void>((done) => {
      const target: Side = side === "player" ? "enemy" : "player", F = stage.f[side];
      if (!F || F.state !== "fight" || stage.koSide) { later(300, done); return; }
      stage.play(side, move as FWAnim); if (move === "defend") { done(); return; }
      const evs = (F.act?.def.ev || []).map((x: any) => x[1]).filter((x: any) => x.k === "hit" || x.k === "proj");
      let left = evs.reduce((n: number, x: any) => n + (x.k === "hit" || x.what === "wave" || x.what === "orb" ? 1 : x.n || 1), 0) || 1, over = false;
      const end = () => { if (over) return; over = true; off(); clearTimeout(t); done(); };
      const off = stage.on((e) => { if (e.type === "impact" && e.target === target && --left <= 0) end(); }), t = later(2300, end);
    });
    window.__fwStrike = fn; return () => { if (window.__fwStrike === fn) delete window.__fwStrike; };
  }, [registerGlobals, stage, later]);

  // a new match-up drops the previous knock-out's choice and lets anyone waiting on its finisher move on
  useEffect(() => {
    setChoice(null); setAwaiting(false); const fs = finState.current;
    if (fs.active && !stage.fin) { fs.active = false; fs.running = false; fs.waiters.splice(0).forEach((r) => r()); }
  }, [player.id, enemy.id, stage]);

  // the game can wait for the finishing move before it moves on
  useEffect(() => {
    if (typeof window === "undefined") return;
    const fn = () => (finState.current.active ? new Promise<void>((res) => finState.current.waiters.push(res)) : Promise.resolve());
    window.__fwArenaFinish = fn;
    return () => { if (window.__fwArenaFinish === fn) delete window.__fwArenaFinish; };
  }, []);

  const spawnFloat = useCallback((f: Float) => {
    setFloats((x) => [...x, f]);
    later(1150, () => setFloats((x) => x.filter((y) => y.id !== f.id)));
  }, [later]);
  const flushFloats = useCallback((side: Side) => { const list = pending.current.float[side]; if (list?.length) { list.forEach(spawnFloat); pending.current.float[side] = []; } }, [spawnFloat]);

  const finishDone = useCallback(() => {
    const fs = finState.current; fs.running = false;
    later(900, () => { fs.active = false; fs.waiters.splice(0).forEach((r) => r()); });
  }, [later]);
  const runFinisher = useCallback((winner: Side, f: Finisher) => {
    setChoice(null);
    const Wf = stage.f[winner]; if (!stage.koSide || !Wf || !finishersFor(Wf.faction).includes(f)) return;   // stale choice from an earlier match-up
    if (finState.current.picked) return;   // one finisher per knock-out (the auto-pick timer must not start a second one)
    finState.current.running = true; finState.current.picked = true;
    if (winner === "player" && choiceRef.current) remote.current.tell?.(f.id);
    stage.runFinisher(winner, f).then(finishDone);
  }, [stage, finishDone]);

  const startKO = useCallback((loser: Side) => {
    const pd = pending.current; if (pd.koTimer) { clearTimeout(pd.koTimer); pd.koTimer = null; } pd.ko = null;
    if (stage.koSide) return;
    stage.ko(loser); finState.current.picked = false;
    dir.current.ko = { side: loser, at: performance.now() };
    const winner: Side = loser === "player" ? "enemy" : "player";
    const W = stage.f[winner]; if (!W) { finishDone(); return; }
    const options = finishersFor(W.faction);
    later(650, () => { if (stage.f[winner] !== W || stage.koSide !== loser) return; const n = idRef.current++; setCallout({ text: "FINISH THEM!", color: "#ff3b3b", n }); later(1800, () => setCallout((x) => (x?.n === n ? null : x))); fightAudio.play("finish_them"); });
    if (winner === "player" && choiceRef.current) {
      // every delayed step checks it still belongs to this knock-out (a new match-up can arrive before the time to choose runs out)
      const same = () => stage.f[winner] === W && stage.koSide === loser;
      later(1100, () => { if (same()) setChoice({ side: winner, options, until: performance.now() + CHOOSE_MS }); });
      later(1100 + CHOOSE_MS, () => { if (same() && finState.current.active && !finState.current.running && !stage.fin) runFinisher(winner, autoFinisher(W.faction)); });
    } else if (remote.current.on) {
      const same = () => stage.f[winner] === W && stage.koSide === loser, until = performance.now() + 1100 + CHOOSE_MS + 4000;
      later(1100, () => { if (same() && !remote.current.id) setAwaiting(true); });
      const look = () => { if (!same() || finState.current.running) return setAwaiting(false);
        const f = options.find((o) => o.id === remote.current.id);
        if (f || performance.now() > until) { setAwaiting(false); runFinisher(winner, f || autoFinisher(W.faction)); } else later(200, look); };
      later(1300, look);
    } else {
      later(1900, () => { if (stage.f[winner] === W && stage.koSide === loser) runFinisher(winner, autoFinisher(W.faction)); });
    }
  }, [stage, later, runFinisher, finishDone]);

  // engine events → overlays, shake, sounds; the HP numbers pop exactly when the blow lands
  useEffect(() => stage.on((ev: StageEvent) => {
    const d = dir.current;
    if (ev.type === "impact") {
      lastImpact.current[ev.target] = performance.now();
      flushFloats(ev.target);
      if (pending.current.ko === ev.target) startKO(ev.target);
      d.punch = Math.max(d.punch, ev.blocked ? 0.3 : 0.5 + ev.power * 0.2);
    }
    if (ev.type === "shake") d.shake = Math.max(d.shake, ev.amount);
    if (ev.type === "screenFlash") setWhiteFlash((w) => ({ n: w.n + 1, color: ev.color, a: Math.min(0.42, ev.strength * 0.45) }));
    if (ev.type === "title") { const n = idRef.current++; setFinTitle({ text: ev.text, color: ev.color, n }); later(2600, () => setFinTitle((x) => (x?.n === n ? null : x))); }
    // every fight sound is played on the frame the engine reports it (slow motion lowers the pitch a little)
    if (ev.type === "sfx") fightAudio.play(ev.name, { vol: ev.vol, rate: 0.72 + 0.28 * Math.min(1, stage.timeScale) });
  }), [stage, flushFloats, startKO]);

  // ── fresh match-up → fly-in + banner + reset
  const matchKey = `${player.id}|${enemy.id}`;
  useEffect(() => {
    p.play("idle"); e.play("idle");
    const d = dir.current; d.ko = null; d.intro = performance.now();
    pending.current = { float: {}, ko: null, koTimer: null };
    setChoice(null); setCallout(null); setFinTitle(null);
    const fs = finState.current; fs.active = false; fs.running = false; fs.waiters.splice(0).forEach((r) => r());
    if (title) { setBanner(title); later(1700, () => setBanner(null)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchKey]);

  // game anims → engine
  useEffect(() => { if (p.key > 0) stage.play("player", p.anim); }, [p.key, p.anim, stage]);
  useEffect(() => { if (e.key > 0) stage.play("enemy", e.anim); }, [e.key, e.anim, stage]);

  // ── HP deltas → damage / heal numbers, KO
  const prevHp = useRef({ player: player.hp, enemy: enemy.hp, key: matchKey });
  useEffect(() => {
    const prev = prevHp.current;
    if (prev.key !== matchKey) { prevHp.current = { player: player.hp, enemy: enemy.hp, key: matchKey }; return; }
    (["enemy", "player"] as Side[]).forEach((side) => {   // the game checks the defender first: if both drop to 0, the player wins
      const now = side === "player" ? player.hp : enemy.hp; const was = prev[side];
      if (now === was) return;
      const delta = now - was;
      if (delta < 0) {
        const guarded = stage.f[side]?.guarding || (side === "player" ? p.anim : e.anim) === "defend";
        const big = -delta >= 20;
        const f: Float = { id: idRef.current++, side, text: `${guarded ? "🛡 " : ""}-${-delta}`, color: guarded ? "#9ca3af" : big ? "#fde68a" : "#ffffff", big };
        // the blow may already have landed (the result arrives after the swing) — otherwise wait for it
        const landed = performance.now() - lastImpact.current[side] < 700;
        if (landed) spawnFloat(f); else { (pending.current.float[side] ||= []).push(f); later(1100, () => flushFloats(side)); }
        if (big) dir.current.shake = Math.max(dir.current.shake, 0.8);
        if (now <= 0 && !stage.koSide && !pending.current.ko) {
          pending.current.ko = side; finState.current.active = true;
          pending.current.koTimer = later(landed ? 150 : 1200, () => { if (pending.current.ko === side) startKO(side); });
        }
      } else if (delta > 0) {
        spawnFloat({ id: idRef.current++, side, text: `+${delta}`, color: "#4ade80", big: false });
      }
    });
    prevHp.current = { player: player.hp, enemy: enemy.hp, key: matchKey };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player.hp, enemy.hp, matchKey]);

  // low-HP cues
  dir.current.lowHp.player = player.hp > 0 && player.hp < 25;
  dir.current.lowHp.enemy = enemy.hp > 0 && enemy.hp < 25;
  useEffect(() => { if (battleAnim === "clash") dir.current.shake = Math.max(dir.current.shake, 0.4); }, [battleAnim]);

  // finisher-choice countdown
  const [, force] = useState(0);
  useEffect(() => { if (!choice) return; const t = setInterval(() => force((x) => x + 1), 100); return () => clearInterval(t); }, [choice]);

  const place = arena && THEMES[arena] ? arena : arenaFor(enemy.id, player.id, arenaSeed, arenaShared);
  const pal = useMemo(() => { const p0 = palette(enemy.color, player.color); if (own) return { ...p0, skyTop: own.fog, skyBottom: "#000", fog: own.fog, ambient: own.ambient, key: own.key, motes: own.motes }; const th = THEMES[place]; return { ...p0, skyTop: th.fog, skyBottom: "#05070c", fog: th.fog, ambient: th.ambient, key: th.key, motes: th.wc }; }, [enemy.color, player.color, place, own?.fog, own?.key]);
  const low = useMemo(() => typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches || (navigator.hardwareConcurrency || 8) <= 4), []);
  const [bars, setBars] = useState(false);
  useEffect(() => stage.on((ev) => { if (ev.type === "finisherStart") setBars(true); if (ev.type === "finisherEnd") { setBars(false); if (slowed.current) { slowed.current = false; decline(); } } }), [stage, decline]);
  const clash = battleAnim === "clash";
  const playerLost = battleAnim === "lose", enemyLost = battleAnim === "win";

  const nameTag = (f: ArenaFighter, side: "left" | "right", dim: boolean) => (
    <div style={{ position: "absolute", top: 10, left: side === "left" ? 12 : undefined, right: side === "right" ? 12 : undefined, display: "flex", alignItems: "center", gap: 8, flexDirection: side === "left" ? "row" : "row-reverse", opacity: dim ? 0.45 : 1, transition: "opacity .4s", pointerEvents: "none" }}>
      <div style={{ width: 30, height: 30, borderRadius: 7, overflow: "hidden", background: "rgba(0,0,0,0.65)", border: `1px solid ${f.borderColor}`, boxShadow: `0 0 14px ${f.color}55` }}>
        <img src={f.symbolSrc} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", padding: 3 }} />
      </div>
      <div style={{ textAlign: side === "left" ? "left" : "right", textShadow: "0 1px 6px rgba(0,0,0,0.9)" }}>
        <div style={{ fontWeight: 900, fontSize: 12, letterSpacing: "0.06em", color: f.color }}>{f.name.toUpperCase()}</div>
        <div style={{ fontSize: 9, opacity: 0.55 }}>{f.label}</div>
      </div>
    </div>
  );
  // health like in a fighting game: across the top of the picture, emptying towards the middle's opposite end
  const bar = (f: ArenaFighter, side: "left" | "right") => (
    <div className={`fwa-bar ${side}`}>
      <img src={f.symbolSrc} alt="" />
      <div className="fwa-in">
        <div className="fwa-n"><b>{f.name}</b><span>{f.label}</span><em>{Math.max(0, Math.round(f.hp))}</em></div>
        <div className="fwa-t"><i style={{ width: `${Math.max(0, f.hp)}%`, background: f.hp > 50 ? "linear-gradient(180deg,#6ff0b4,#10b981)" : f.hp > 25 ? "linear-gradient(180deg,#ffdf7a,#f59e0b)" : "linear-gradient(180deg,#ff9a8a,#dc2626)" }} /></div>
      </div>
    </div>
  );
  const left = choice ? Math.max(0, choice.until - performance.now()) : 0;

  return (
    <div ref={box} style={{ position: "relative", width: "100%", height, borderRadius: 14, overflow: "hidden", marginBottom: 14, border: "1px solid rgba(255,255,255,0.08)",
      background: `radial-gradient(ellipse at 50% 15%, ${pal.skyTop} 0%, ${pal.skyBottom} 60%, #000 100%)` }}>
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse at 22% 55%, ${player.color}33 0%, transparent 55%), radial-gradient(ellipse at 78% 55%, ${enemy.color}33 0%, transparent 55%)`, transition: "background .5s" }} />
      <Canvas dpr={dpr} shadows gl={{ alpha: false, antialias: true, powerPreference: "high-performance" }} camera={{ position: [0, CAM_BASE.y, CAM_BASE.z], fov: CAM_BASE.fov, near: 0.1, far: 60 }} style={{ position: "absolute", inset: 0 }}>
        <PerformanceMonitor onDecline={() => { if (stage.fin || stage.koSide) { slowed.current = true; return; } decline(); }} />
        <Borrowed />
        {own ? own.node(stage) : <><ArenaPlace stage={stage} low={low} home={place} /><Suspense fallback={null}><Guardians home={place} low={low} /></Suspense></>}
        <Atmosphere fog={pal.fog} dir={dir} deep />
        <CameraRig dir={dir} stage={stage} />
        <Lights pal={pal} playerColor={player.color} enemyColor={enemy.color} dir={dir} stage={stage} />
        <RimLights playerColor={player.color} enemyColor={enemy.color} dir={dir} />
        <ArenaPost dir={dir} stage={stage} on={fxOn} />
        <Suspense fallback={null}>
          <Fighters stage={stage} player={player} enemy={enemy} onReady={onReady} rehearse={rehearse} />
        </Suspense>
      </Canvas>

      {/* damage / heal numbers over the fighters */}
      {floats.map((f) => (
        <div key={f.id} style={{ position: "absolute", left: f.side === "player" ? "32%" : "68%", top: "30%", pointerEvents: "none",
          fontWeight: 900, fontSize: f.big ? 34 : 24, color: f.color, letterSpacing: "0.02em",
          textShadow: `0 0 18px ${f.color}aa, 0 2px 4px rgba(0,0,0,0.9)`, animation: `fwFloat ${f.big ? "1.1s" : "1s"} cubic-bezier(0.2,0.9,0.3,1) both` }}>
          {f.text}
        </div>
      ))}

      {/* film bars while a finishing move plays */}
      {(["top", "bottom"] as const).map((s) => <div key={s} style={{ position: "absolute", left: 0, right: 0, [s]: 0, height: bars ? "8%" : 0, background: "#000", transition: "height .35s ease", pointerEvents: "none", zIndex: 1 }} />)}

      {/* overlays */}
      {hud ? <div className="fwa-hud" style={{ opacity: bars ? 0 : 1 }}>{bar(player, "left")}<div className="fwa-mid"><b>{hud.center}</b></div>{bar(enemy, "right")}</div> : <>{nameTag(player, "left", playerLost)}{nameTag(enemy, "right", enemyLost)}</>}
      {!hud && <div style={{ position: "absolute", top: 8, left: "50%", transform: "translateX(-50%)", textAlign: "center", pointerEvents: "none" }}>
        <div style={{ fontSize: clash ? 40 : 24, fontWeight: 900, transition: "all .2s", lineHeight: 1,
          textShadow: clash ? "0 0 30px #fbbf24" : battleAnim === "win" ? "0 0 20px #34d399" : battleAnim === "lose" ? "0 0 20px #f87171" : "0 0 10px rgba(0,0,0,0.8)",
          transform: clash ? "scale(1.3)" : "scale(1)" }}>
          {clash ? "💥" : battleAnim === "win" ? "✅" : battleAnim === "lose" ? "💀" : "⚔️"}
        </div>
        <div style={{ fontSize: 9, fontWeight: 900, opacity: 0.35, letterSpacing: "0.12em", marginTop: 2 }}>VS</div>
      </div>}
      {banner && (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none", animation: "fwBanner 1.7s ease-out both" }}>
          <div style={{ fontWeight: 900, fontSize: "clamp(16px, 3.2vw, 30px)", letterSpacing: "0.3em", color: "#fff", textShadow: `0 0 30px ${enemy.color}, 0 2px 8px rgba(0,0,0,0.9)`, padding: "10px 22px", borderTop: `1px solid ${enemy.color}88`, borderBottom: `1px solid ${enemy.color}88`, background: "rgba(0,0,0,0.35)" }}>{banner}</div>
        </div>
      )}
      {callout && (
        <div key={callout.n} style={{ position: "absolute", left: 0, right: 0, top: "14%", textAlign: "center", pointerEvents: "none", animation: "fwCallout 1.6s ease-out both" }}>
          <span style={{ fontWeight: 900, fontStyle: "italic", fontSize: "clamp(26px, 6.5vw, 58px)", letterSpacing: "0.04em", color: "#ffe1d0", WebkitTextStroke: "2px #5a0000", textShadow: `0 0 24px ${callout.color}, 0 4px 0 #2a0000` }}>{callout.text}</span>
        </div>
      )}
      {awaiting && <div style={{ position: "absolute", left: 0, right: 0, bottom: "14%", textAlign: "center", pointerEvents: "none", zIndex: 4 }}><span style={{ display: "inline-block", padding: "8px 18px", borderRadius: 22, background: "rgba(0,0,0,.8)", color: "#fff", fontSize: 16, fontWeight: 800 }}>The winner is choosing the finisher…</span></div>}
      {/* on the screen itself, not in the picture: a low window or a scrolled page must never hide it */}
      {choice && createPortal(
        <div className="fwa-pick" role="dialog" aria-label="Choose your finisher" style={{ ["--c" as any]: player.color }}>
          <b>Choose your finisher</b>
          <div>{choice.options.map((f) => <button key={f.id} type="button" onClick={() => runFinisher(choice.side, f)}>{f.name}</button>)}</div>
          <i><u style={{ width: `${(left / CHOOSE_MS) * 100}%` }} /></i>
          <style>{`
            .fwa-pick{position:fixed;z-index:9990;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(760px,calc(100vw - 20px));max-height:calc(100vh - 28px);overflow-y:auto;box-sizing:border-box;padding:14px 16px 16px;border-radius:16px;background:rgba(10,8,12,.94);border:2px solid var(--c);box-shadow:0 10px 50px rgba(0,0,0,.8);color:#fff;text-align:center;animation:fwPick .25s ease-out both}
            .fwa-pick>b{font-size:19px}.fwa-pick>div{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:12px 0}
            .fwa-pick button{min-height:50px;padding:8px 12px;border-radius:11px;border:2px solid var(--c);background:rgba(120,14,18,.6);color:#fff;font:inherit;font-weight:800;font-size:16px;line-height:1.2;cursor:pointer;touch-action:manipulation}.fwa-pick button:hover,.fwa-pick button:focus-visible{background:rgba(190,24,28,.85)}
            .fwa-pick i{display:block;height:5px;border-radius:3px;background:rgba(255,255,255,.18);overflow:hidden}.fwa-pick u{display:block;height:100%;background:#fbbf24}
            @keyframes fwPick{from{opacity:0;translate:0 20px}}
          `}</style>
        </div>, document.body)}
      {finTitle && (
        <div key={finTitle.n} style={{ position: "absolute", left: 0, right: 0, bottom: "16%", textAlign: "center", pointerEvents: "none", animation: "fwTitle 2.4s ease-out both" }}>
          <div style={{ fontWeight: 900, fontSize: "clamp(22px, 5.6vw, 50px)", letterSpacing: "0.12em", color: "#fff", WebkitTextStroke: `1.5px ${finTitle.color}`, textShadow: `0 0 26px ${finTitle.color}, 0 0 60px ${finTitle.color}aa, 0 3px 6px #000` }}>{finTitle.text}</div>
          <div style={{ fontWeight: 900, fontSize: "clamp(10px, 1.8vw, 14px)", letterSpacing: "0.5em", color: finTitle.color, marginTop: 4, textShadow: "0 1px 4px #000" }}>FINISHER</div>
        </div>
      )}
      {player.hp < 25 && player.hp > 0 && <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(90deg, rgba(248,113,113,0.28), transparent 45%)", animation: "fwPulse 1.1s ease-in-out infinite" }} />}
      {enemy.hp < 25 && enemy.hp > 0 && <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "linear-gradient(270deg, rgba(248,113,113,0.28), transparent 45%)", animation: "fwPulse 1.1s ease-in-out infinite" }} />}
      {whiteFlash.n > 0 && <div key={whiteFlash.n} style={{ position: "absolute", inset: 0, pointerEvents: "none", background: whiteFlash.color, opacity: 0, animation: "fwWhite .32s ease-out both", ["--fwA" as any]: whiteFlash.a }} />}
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "radial-gradient(ellipse at 50% 50%, transparent 55%, rgba(0,0,0,0.5) 100%)" }} />
      <style>{`
        .fwa-hud{transition:opacity .3s;z-index:3;position:absolute;top:0;left:0;right:0;padding:10px 12px 26px;display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:12px;align-items:start;pointer-events:none;background:linear-gradient(rgba(4,5,9,.72),transparent)}
        .fwa-bar{display:flex;gap:10px;align-items:center;min-width:0}.fwa-bar.right{flex-direction:row-reverse}.fwa-bar img{width:44px;height:44px;border-radius:10px;background:#efe9dc;object-fit:contain;padding:3px;flex-shrink:0}
        .fwa-in{flex:1;min-width:0}.fwa-n{display:flex;align-items:baseline;gap:8px;color:#fff;text-shadow:0 1px 5px #000;margin-bottom:4px}.right .fwa-n{flex-direction:row-reverse}
        .fwa-n b{font-size:18px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fwa-n span{font-size:13px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}.right .fwa-n span{text-align:right}.fwa-n em{font-style:normal;font-weight:900;font-size:18px;font-variant-numeric:tabular-nums}
        .fwa-t{height:18px;border-radius:5px;background:rgba(0,0,0,.65);border:1px solid rgba(255,255,255,.35);overflow:hidden;display:flex}.left .fwa-t{justify-content:flex-end}.fwa-t i{display:block;height:100%;transition:width .45s ease}
        .fwa-mid{padding-top:14px;text-align:center;color:#ffd876;text-shadow:0 1px 6px #000}.fwa-mid b{font-size:16px;font-weight:900;white-space:nowrap}
        @media(max-width:640px){.fwa-hud{gap:6px;padding:7px 7px 18px}.fwa-bar{gap:6px}.fwa-bar img{width:28px;height:28px;border-radius:7px}.fwa-n b{font-size:13px}.fwa-n span{display:none}.fwa-n{justify-content:space-between}.fwa-n em{font-size:14px}.fwa-t{height:12px}.fwa-mid{padding-top:4px}.fwa-mid b{font-size:12px}}
        @keyframes fwFloat{0%{opacity:0;transform:translate(-50%,14px) scale(.6)}18%{opacity:1;transform:translate(-50%,-4px) scale(1.15)}70%{opacity:1;transform:translate(-50%,-26px) scale(1)}100%{opacity:0;transform:translate(-50%,-46px) scale(.95)}}
        @keyframes fwBanner{0%{opacity:0;transform:scale(1.08)}12%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0}}
        @keyframes fwPulse{0%,100%{opacity:.55}50%{opacity:1}}
        @keyframes fwWhite{0%{opacity:var(--fwA,.75)}100%{opacity:0}}
        @keyframes fwCallout{0%{opacity:0;transform:scale(2.2)}14%{opacity:1;transform:scale(1)}78%{opacity:1;transform:scale(1.04)}100%{opacity:0;transform:scale(1.1)}}
        @keyframes fwTitle{0%{opacity:0;transform:scale(1.5);filter:blur(6px)}12%{opacity:1;transform:scale(1);filter:blur(0)}85%{opacity:1}100%{opacity:0}}
        @keyframes fwRise{0%{opacity:0;transform:translateY(16px)}100%{opacity:1;transform:translateY(0)}}
      `}</style>
    </div>
  );
}

SUPPORTED.forEach((f) => { if (!hasChampion(f)) useGLTF.preload(modelPath(f)); });
