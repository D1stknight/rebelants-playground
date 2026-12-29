// components/HiveDescent/DescentStage.tsx
// Hive Descent v3 stage: over-the-shoulder view down the tunnel. Your champion stands with its back
// to the camera; 1–3 corrupted enemies face you in an arc. Presentation only — driven by props.
import React, { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, useTexture } from "@react-three/drei";
import { AdditiveBlending, BackSide, HalfFloatType, Color, CylinderGeometry, DoubleSide, Fog, RepeatWrapping, ShaderMaterial, SRGBColorSpace, type Group, type Mesh, type PerspectiveCamera, type Texture } from "three";
import ArenaCharacter, { type ArenaAnim } from "../arena/ArenaCharacter";
import QueenBoss from "./QueenBoss";
import UniverseCharacter, { hasChampion, StandIn } from "../arena/UniverseCharacter";
import BlockAura, { auraOf } from "../arena/BlockAura";
import { ELEMENTS } from "../fight/elements";
import { makeSafe } from "../fight/safePass";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ShaderPass, ToneMappingMode } from "postprocessing";
import type { Biome } from "./biomes";

export type StageActor = { id: number; factionId: string; anim: ArenaAnim; animKey: number; dead: boolean; scale: number; flashKey: number; pos: [number, number, number]; dissolveAt?: number | null; boss?: boolean; queen?: boolean; stage?: number; look?: number; /** Block now, and how often it was charged */ block?: number; burst?: number };
export type StageFx = { id: number; kind: "sparks" | "slash" | "glyph" | "dome" | "poison" | "dust" | "dissolve" | "aura" | "clash"; x: number; z: number; color: string; t0: number; life: number };

type Props = {
  biome: Biome;
  own?: { body: string; sword: string } | null;
  player: StageActor;
  enemies: StageActor[];
  targetId: number | null;
  /** the fight is won: he turns round to you and celebrates */ cheer?: boolean;
  /** nobody sees it now (a finishing move plays on top): stop drawing */ paused?: boolean;
  /** swing → contact in ms, per "player:attack" / "enemy:magic" … (the UI waits exactly this long) */
  impact: Record<string, number>;
  onPickTarget: (id: number) => void;
  shake: number;
  speedRef: React.MutableRefObject<number>;
  fx: StageFx[];
  /** DOM to draw above each enemy's head (name, HP, intent…) */
  renderEnemyLabel: (id: number) => React.ReactNode;
  /** Floating numbers anchored to enemies */
  renderEnemyFloats: (id: number) => React.ReactNode;
};

// Dev tuning without a rebuild: ?hdp=x,y,z (player) ?hdcam=x,y,z (camera) ?hdlook=x,y,z (look-at)
function q3(name: string, def: [number, number, number]): [number, number, number] {
  if (typeof window === "undefined") return def;
  const raw = new URLSearchParams(window.location.search).get(name); if (!raw) return def;
  const p = raw.split(",").map(Number); return p.length === 3 && p.every(Number.isFinite) ? (p as [number, number, number]) : def;
}
export const PLAYER_POS: [number, number, number] = q3("hdp", [0.95, 0, 0.2]);
const CAM_POS = q3("hdcam", [-0.9, 1.85, 3.9]);
const HFOV_DEG = 64;
// The Mixamo clips open with long wind-ups (attack: 0.8s before the blade moves, hit: 0.5s before the flinch).
// Skip them so a card feels like a swing, not a stance. Contact frames measured on the shared clips:
// attack ≈ 1.05s, magic ≈ 1.0s, trick ≈ 0.36s, hit recoil ≈ 0.84s (at 1×).
export const CLIP_OFFSETS = { attack: 0.5, magic: 0.4, hit: 0.45 } as const;
const CAM_LOOK = q3("hdlook", [0.1, 0.74, -1.3]);
export function enemySlots(n: number): [number, number, number][] {
  if (n <= 1) return [[-0.1, 0, -1.5]];
  if (n === 2) return [[-1.0, 0, -1.4], [0.9, 0, -2.1]];
  return [[-1.6, 0, -1.2], [-0.25, 0, -2.3], [0.85, 0, -1.9]];
}
/** the older bodies (and the Queen) know one guard only */
const plain = (a: ArenaAnim): ArenaAnim => (a === "combo" ? "attack" : a === "guard" || a === "guardHit" || a === "charge" ? "defend" : a);
export const FX_LIFE: Record<StageFx["kind"], number> = { sparks: 450, slash: 280, glyph: 900, dome: 700, poison: 800, dust: 900, dissolve: 1400, aura: 1200, clash: 420 };

export function Atmosphere({ biome }: { biome: Biome }) {
  const { scene } = useThree();
  useEffect(() => { scene.fog = new Fog(new Color(biome.fogColor).multiplyScalar(0.45), 4, 15); return () => { scene.fog = null; }; }, [scene, biome.fogColor]);
  return null;
}

const TEX = ["/descent/tex/cave_diff.jpg", "/descent/tex/cave_nrm.jpg", "/descent/tex/cave_rough.jpg"];
function prepTex(t: Texture, rx: number, ry: number, srgb = false) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; if (srgb) t.colorSpace = SRGBColorSpace; t.needsUpdate = true; return t; }
function wallTint(biome: Biome) { return new Color("#ffffff").lerp(new Color(biome.particleColor), 0.18); }

/** Packed-earth shaft: a lumpy inverted cylinder with a tiled rock texture + normal map, so the walls catch the lights. */
export function Tunnel({ biome }: { biome: Biome }) {
  const [map, nrm, rough] = useTexture(TEX) as Texture[];
  const maps = useMemo(() => [prepTex(map.clone(), 4, 4, true), prepTex(nrm.clone(), 4, 4), prepTex(rough.clone(), 4, 4)], [map, nrm, rough]);
  const geo = useMemo(() => {
    const g = new CylinderGeometry(3.7, 3.0, 22, 56, 28, true);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); const a = Math.atan2(z, x); const r = Math.hypot(x, z);
      const n = Math.sin(a * 3 + y * 0.7) * 0.22 + Math.sin(a * 7 - y * 1.3) * 0.1 + Math.sin(a * 13 + y * 2.9) * 0.05 + Math.sin(y * 0.9) * 0.12;
      const k = (r + n) / r; pos.setX(i, x * k); pos.setZ(i, z * k);
    }
    g.computeVertexNormals(); return g;
  }, []);
  const roots = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const side = i % 2 ? 1 : -1; const r = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1); const r2 = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1);
    const x = side * (1.6 + r * 1.4); const h = 0.9 + r2 * 1.6; const ceil = 1.35 + Math.sqrt(Math.max(0, 3.4 * 3.4 - x * x));
    return { x, y: ceil - h / 2 + 0.15, z: -2.2 - (i / 14) * 10, h, tilt: side * (0.1 + r * 0.25), w: 0.05 + r2 * 0.06 };
  }), []);
  const tint = useMemo(() => wallTint(biome), [biome]);
  return (
    <group>
      <mesh geometry={geo} position={[0, 1.35, -7]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <meshStandardMaterial map={maps[0]} normalMap={maps[1]} roughnessMap={maps[2]} normalScale={[1.4, 1.4] as any} side={BackSide} color={tint} roughness={1} metalness={0} />
      </mesh>
      {roots.map((r, i) => (
        <mesh key={`r${i}`} position={[r.x, r.y, r.z]} rotation={[0, 0, r.tilt]} castShadow>
          <cylinderGeometry args={[r.w * 0.3, r.w, r.h, 6]} />
          <meshStandardMaterial color="#2a1a12" roughness={1} />
        </mesh>
      ))}
      {/* far end: darkness with a faint glow the fog eats into */}
      <mesh position={[0, 1.35, -17.9]}>
        <circleGeometry args={[4.2, 32]} />
        <meshBasicMaterial color="#000000" />
      </mesh>
      <pointLight position={[0, 2.2, -6]} intensity={2.2} distance={7} color={biome.particleColor} />
      <pointLight position={[0, 1.8, -11]} intensity={1.6} distance={7} color={biome.keyLightColor} />
    </group>
  );
}

/** Glowing crystal clusters down the shaft: they light the walls and read as depth. */
export function Crystals({ biome }: { biome: Biome }) {
  const items = useMemo(() => Array.from({ length: 34 }, (_, i) => {
    const r = Math.abs((Math.sin(i * 91.7) * 43758.5) % 1), r2 = Math.abs((Math.sin(i * 47.3) * 15731.7) % 1), side = i % 2 ? 1 : -1, z = -1.2 - Math.floor(i / 2) * 0.72 - r * 0.5;
    const a = 0.03 + r * 0.5, R = 3.15; return { p: [side * Math.cos(a) * R, Math.max(0.02, 0.1 + Math.sin(a) * R * 0.95), z] as [number, number, number], rot: [r * 0.7 - 0.35, r2 * 3, side * (0.35 + a * 0.9)] as [number, number, number], h: 0.28 + r2 * 0.75, w: 0.07 + r * 0.1 };
  }), []);
  const hot = useMemo(() => new Color(biome.particleColor), [biome.particleColor]);
  return (
    <group>
      {items.map((c, i) => (
        <mesh key={i} position={c.p} rotation={c.rot} scale={[c.w, c.h, c.w]}>
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color={biome.particleColor} emissive={hot} emissiveIntensity={i % 4 ? 0.16 : 0.5} roughness={0.18} metalness={0.35} flatShading />
        </mesh>
      ))}
      {[-2.5, -5.5, -9].map((z, i) => <pointLight key={z} position={[i % 2 ? 2.4 : -2.4, 0.9, z]} color={biome.particleColor} intensity={9} distance={7} decay={1.6} />)}
    </group>
  );
}

export function Ground({ biome }: { biome: Biome }) {
  const [map, nrm, rough] = useTexture(TEX) as Texture[];
  const maps = useMemo(() => [prepTex(map.clone(), 2.5, 5, true), prepTex(nrm.clone(), 2.5, 5), prepTex(rough.clone(), 2.5, 5)], [map, nrm, rough]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, -6]} receiveShadow>
        <planeGeometry args={[10, 24]} />
        <meshStandardMaterial map={maps[0]} normalMap={maps[1]} roughnessMap={maps[2]} normalScale={[0.9, 0.9] as any} color="#8a7466" roughness={1} metalness={0} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, -1.7]}>
        <ringGeometry args={[2.3, 2.38, 64]} />
        <meshBasicMaterial color={biome.particleColor} transparent opacity={0.22} />
      </mesh>
    </group>
  );
}

export function Motes({ color, count = 50 }: { color: string; count?: number }) {
  const ref = useRef<Group | null>(null);
  const seeds = useMemo(() => Array.from({ length: count }, (_, i) => ({ x: (Math.sin(i * 12.9898) * 43758.5453) % 1, y: (Math.sin(i * 78.233) * 43758.5453) % 1, z: (Math.sin(i * 39.346) * 43758.5453) % 1, s: 0.5 + ((i * 7) % 5) / 5 })), [count]);
  useFrame(({ clock }) => {
    const g = ref.current; if (!g) return; const t = clock.getElapsedTime();
    g.children.forEach((m, i) => { const sd = seeds[i]; m.position.set(sd.x * 7 - 3.5, ((sd.y * 3 + t * 0.1 * sd.s) % 3) + 0.1, sd.z * 9 - 7); m.scale.setScalar(0.012 + Math.sin(t * 2 + i) * 0.004); });
  });
  return (
    <group ref={ref}>
      {seeds.map((_, i) => (<mesh key={i}><sphereGeometry args={[1, 6, 6]} /><meshBasicMaterial color={color} transparent opacity={0.6} /></mesh>))}
    </group>
  );
}

function CameraRig({ shakeRef, focus, cheer }: { cheer: boolean; shakeRef: React.MutableRefObject<number>; focus: React.MutableRefObject<[number, number, number] | null> }) {
  const { camera, size } = useThree();
  const near = useRef(0);
  const cur = useRef({ lx: CAM_LOOK[0], ly: CAM_LOOK[1], lz: CAM_LOOK[2] });
  useEffect(() => {
    const cam = camera as PerspectiveCamera; const aspect = size.width / Math.max(1, size.height);
    const vf = Math.max(38, Math.min(80, (2 * Math.atan(Math.tan((HFOV_DEG * Math.PI) / 360) / aspect) * 180) / Math.PI));
    cam.fov = vf; cam.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  useFrame(({ clock }, dt) => {
    const t = clock.getElapsedTime(); const s = shakeRef.current; shakeRef.current *= Math.exp(-dt * 7);
    const f = focus.current;
    const tl = f ? [CAM_LOOK[0] + f[0] * 0.45, CAM_LOOK[1], CAM_LOOK[2] + (f[2] - CAM_LOOK[2]) * 0.4] : CAM_LOOK;
    const c = cur.current; const a = Math.min(1, dt * 4);
    c.lx += (tl[0] - c.lx) * a; c.ly += (tl[1] - c.ly) * a; c.lz += (tl[2] - c.lz) * a;
    // a tall phone screen: a little to the side, so your own fighter stays in the picture
    const tall = Math.max(0, Math.min(1, (1 - size.width / Math.max(1, size.height)) / 0.5));
    camera.position.set(CAM_POS[0] + tall * 0.55 + Math.sin(t * 0.3) * 0.05 + (Math.random() - 0.5) * s * 0.08, CAM_POS[1] + Math.sin(t * 0.45) * 0.03 + (Math.random() - 0.5) * s * 0.05, CAM_POS[2]);
    const n = (near.current += ((cheer ? 1 : 0) - near.current) * Math.min(1, dt * 3.2)); if (n > 0.002) { camera.position.x += (PLAYER_POS[0] * 0.55 - camera.position.x) * n; camera.position.y += (1.3 - camera.position.y) * n; camera.position.z -= 0.65 * n; }
    const mx = (a: number, b: number) => a + (b - a) * n;
    camera.lookAt(mx(c.lx + tall * 0.22, PLAYER_POS[0] - 0.05), mx(c.ly - tall * 0.35, 0.95), mx(c.lz, PLAYER_POS[2]));
  });
  return null;
}

function FxNode({ fx }: { fx: StageFx }) {
  const g = useRef<Group | null>(null);
  const seeds = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ a: (i / 14) * Math.PI * 2 + (Math.sin(i * 7.1) % 1) * 0.4, v: 0.9 + ((i * 37) % 10) / 10, r: 0.3 + ((i * 13) % 7) / 10 })), []);
  useFrame(() => {
    const G = g.current; if (!G) return;
    const k = Math.min(1, (performance.now() - fx.t0) / fx.life); const e = 1 - Math.pow(1 - k, 2);
    G.visible = k < 1;
    const { x, z } = fx;
    switch (fx.kind) {
      case "sparks": G.children.forEach((m, i) => { const s = seeds[i]; m.position.set(x + Math.cos(s.a) * e * s.r * 1.2, 1.05 + Math.sin(s.a) * e * s.r - e * e * 0.4, z + 0.3 + Math.sin(i) * 0.1); m.scale.setScalar(0.035 * (1 - k) * s.v); }); break;
      // steel on steel: a white star where the blades meet, sparks thrown out of it
      case "clash": { const side = z > -0.6 ? -0.62 : 0.62; G.children.forEach((m, i) => { if (i > 1) { const s = seeds[i - 2], u = Math.min(1, k * 1.25); m.position.set(x + Math.cos(s.a) * u * s.r * 1.5, 1.32 + Math.sin(s.a) * u * s.r * 1.2 - u * u * 0.75, z + side + Math.sin(i * 5) * u * 0.5); m.rotation.z = s.a - u * 0.6; m.scale.set(0.13 * (1 - u) * s.v, 0.017 * (1 - u * 0.5), 0.017); } else { m.position.set(x, 1.32, z + side); m.rotation.z = 0.5 + i * 1.2; const q = Math.max(0, 1 - k * 3.2); m.scale.set(1.5 * q + 0.001, 0.075 * q + 0.001, 0.075 * q + 0.001); } }); break; }
      case "slash": { const tilt = fx.id % 2 ? 0.75 : 2.35, u = Math.min(1, k * 2.6), q = Math.max(0, 1 - k * 1.15); G.children.forEach((m, i) => { m.position.set(x + Math.cos(tilt) * (u - 0.5) * 0.5, 1.12 + Math.sin(tilt) * (u - 0.5) * 0.5, z + 0.42); m.rotation.z = tilt; m.scale.set((i ? 0.8 : 0.95) * (0.35 + u * 0.65), (i ? 0.014 : 0.05) * q, 0.02); }); break; }
      case "glyph": { const m = G.children[0] as Mesh; m.position.set(x, 0.035, z); m.rotation.z = e * 2.5; m.scale.setScalar(0.6 + e * 0.5); (m.material as any).opacity = 0.9 * (1 - k * k); break; }
      case "dome": { const m = G.children[0] as Mesh; m.position.set(x, 0.85, z); m.scale.setScalar(0.9 + Math.sin(k * Math.PI) * 0.12); (m.material as any).opacity = 0.2 * Math.sin(k * Math.PI); break; }
      case "poison": G.children.forEach((m, i) => { const s = seeds[i]; m.position.set(x + Math.cos(s.a) * s.r * 0.6, 0.2 + e * (1.2 + s.v * 0.6), z + Math.sin(s.a) * s.r * 0.4); m.scale.setScalar(0.03 * (1 - k)); }); break;
      case "aura": G.children.forEach((m, i) => { const s = seeds[i], u = (k * 1.5 + i / 14) % 1, a = s.a + k * 5; m.position.set(x + Math.cos(a) * (0.62 - u * 0.25), 0.05 + u * 2, z + Math.sin(a) * (0.62 - u * 0.25)); m.scale.set(0.022, 0.09, 0.022).multiplyScalar(Math.sin(u * Math.PI) * Math.min(1, (1 - k) * 4)); }); break;
      case "dust": { const m = G.children[0] as Mesh; m.position.set(x, 0.04, z); m.scale.setScalar(0.3 + e * 1.4); (m.material as any).opacity = 0.55 * (1 - k); break; }
      case "dissolve": G.children.forEach((m, i) => { const s = seeds[i]; const kk = Math.min(1, Math.max(0, (k - (i % 5) * 0.08) / 0.8)); m.position.set(x + Math.cos(s.a + kk * 2) * s.r * 0.45, 0.3 + kk * (1.6 + s.v * 0.7), z + Math.sin(s.a + kk * 2) * s.r * 0.3); m.scale.setScalar(0.04 * Math.sin(kk * Math.PI) * s.v); }); break;
    }
  });
  return (
    <group ref={g}>
      {fx.kind === "sparks" && seeds.map((_, i) => (<mesh key={i}><sphereGeometry args={[1, 5, 5]} /><meshBasicMaterial color={i % 3 ? fx.color : "#ffffff"} transparent blending={AdditiveBlending} depthWrite={false} /></mesh>))}
      {fx.kind === "clash" && [0, 1, ...seeds].map((_, i) => (<mesh key={i}><sphereGeometry args={[1, 8, 6]} /><meshBasicMaterial color={i < 2 ? "#ffffff" : i % 3 ? "#ffd77a" : fx.color} transparent blending={AdditiveBlending} depthWrite={false} depthTest={i > 1} /></mesh>))}
      {fx.kind === "slash" && [0, 1].map((i) => (<mesh key={i}><sphereGeometry args={[1, 14, 8]} /><meshBasicMaterial color={i ? "#ffffff" : fx.color} transparent opacity={i ? 1 : 0.55} blending={AdditiveBlending} depthWrite={false} depthTest={false} /></mesh>))}
      {fx.kind === "glyph" && (<mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.45, 0.62, 6, 1]} /><meshBasicMaterial color={fx.color} transparent opacity={0.9} side={DoubleSide} blending={AdditiveBlending} depthWrite={false} /></mesh>)}
      {fx.kind === "dome" && (<mesh><sphereGeometry args={[0.75, 24, 16]} /><meshBasicMaterial color={fx.color} transparent opacity={0.2} side={DoubleSide} blending={AdditiveBlending} depthWrite={false} /></mesh>)}
      {fx.kind === "poison" && seeds.map((_, i) => (<mesh key={i}><sphereGeometry args={[1, 5, 5]} /><meshBasicMaterial color={fx.color} transparent blending={AdditiveBlending} depthWrite={false} /></mesh>))}
      {fx.kind === "aura" && seeds.map((_, i) => (<mesh key={i}><sphereGeometry args={[1, 6, 6]} /><meshBasicMaterial color={fx.color} transparent blending={AdditiveBlending} depthWrite={false} /></mesh>))}
      {fx.kind === "dust" && (<mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.5, 0.9, 32]} /><meshBasicMaterial color="#8a8073" transparent opacity={0.55} side={DoubleSide} depthWrite={false} /></mesh>)}
      {fx.kind === "dissolve" && seeds.map((_, i) => (<mesh key={i}><sphereGeometry args={[1, 5, 5]} /><meshBasicMaterial color={i % 4 ? fx.color : "#ffffff"} transparent blending={AdditiveBlending} depthWrite={false} /></mesh>))}
    </group>
  );
}

function TargetRing({ pos, color }: { pos: [number, number, number]; color: string }) {
  const ref = useRef<Mesh | null>(null);
  useFrame(({ clock }) => { const m = ref.current; if (!m) return; const t = clock.getElapsedTime(); m.rotation.z = t * 1.2; const s = 1 + Math.sin(t * 4) * 0.06; m.scale.set(s, s, 1); });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[pos[0], 0.04, pos[2]]}>
      <ringGeometry args={[0.55, 0.64, 6, 1]} />
      <meshBasicMaterial color={color} transparent opacity={0.85} side={DoubleSide} blending={AdditiveBlending} depthWrite={false} />
    </mesh>
  );
}

export default function DescentStage({ biome, own = null, player, enemies, targetId, paused = false, cheer = false, impact, onPickTarget, shake, speedRef, fx, renderEnemyLabel, renderEnemyFloats }: Props) {
  const pImp = { attack: impact["player:attack"], magic: impact["player:magic"], trick: impact["player:trick"] }, eImp = { attack: impact["enemy:attack"], magic: impact["enemy:magic"], trick: impact["enemy:trick"] };
  const safe = useMemo(makeSafe, []), mine = { level: player.dead || cheer ? 0 : auraOf(player.block || 0), burst: player.burst || 0, color: ELEMENTS[player.factionId]?.c || "#7fd8ff" };
  const shakeRef = useRef(0); useEffect(() => { if (shake > 0) shakeRef.current = Math.max(shakeRef.current, shake); }, [shake]);
  const focus = useRef<[number, number, number] | null>(null);
  const target = enemies.find((e) => e.id === targetId) || null; focus.current = target ? target.pos : null;
  return (
    <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse at 50% 30%, ${biome.skyTop} 0%, ${biome.skyBottom} 55%, #000 100%)` }}>
      <Canvas frameloop={paused ? "never" : "always"} dpr={[1, 1.5]} shadows gl={{ alpha: true, antialias: false }} onCreated={({ gl }) => { gl.toneMappingExposure = 1.55; }} camera={{ position: CAM_POS, fov: 42, near: 0.1, far: 40 }} style={{ position: "absolute", inset: 0 }}>
        <Atmosphere biome={biome} />
        <CameraRig shakeRef={shakeRef} focus={focus} cheer={cheer} />
        {cheer && <pointLight position={[CAM_POS[0], 2, CAM_POS[2] - 0.2]} intensity={7} distance={6} color="#ffe9d0" />}
        <ambientLight color={biome.ambientColor} intensity={1.0} />
        <hemisphereLight args={[biome.keyLightColor, biome.skyBottom, 0.6]} />
        <directionalLight position={[2, 4, 3]} intensity={2.6} color={biome.keyLightColor} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-3, 3, -4]} intensity={1.1} color={biome.particleColor} />
        <pointLight position={[0.2, 2.0, -1.6]} intensity={3} distance={6} color={biome.particleColor} />
        <pointLight position={[0.2, 1.9, 2.0]} intensity={9} distance={5} color="#ffe9d0" />
        <Suspense fallback={null}><Tunnel biome={biome} /><Ground biome={biome} /><Crystals biome={biome} /></Suspense>
        <Motes color={biome.particleColor} />
        {target && !target.dead && <TargetRing pos={target.pos} color="#ffd166" />}
        <Suspense fallback={<Html center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}><div style={{ fontFamily: "'Noto Serif JP', serif", letterSpacing: "0.4em", fontSize: 12, color: biome.particleColor, whiteSpace: "nowrap", textShadow: "0 0 20px #000", animation: "hdPulse 1.2s ease-in-out infinite" }}>◆ THE HIVE STIRS ◆</div><style>{`@keyframes hdPulse{0%,100%{opacity:.35}50%{opacity:1}}`}</style></Html>}>
          {hasChampion(player.factionId)
            ? <StandIn key={own?.body || "champion"} instead={<UniverseCharacter factionId={player.factionId} anim={player.anim} animKey={player.animKey} aura={mine} position={PLAYER_POS} rotationY={cheer ? 2 * Math.PI - 0.22 : Math.PI - 0.15} speedRef={speedRef} flashKey={player.flashKey} impactMs={pImp} lungeTo={(player.anim === "attack" || player.anim === "combo") && target ? target.pos : null} />}><UniverseCharacter own={own} factionId={player.factionId} anim={player.anim} animKey={player.animKey} aura={mine} position={PLAYER_POS} rotationY={cheer ? 2 * Math.PI - 0.22 : Math.PI - 0.15} speedRef={speedRef} flashKey={player.flashKey} impactMs={pImp} lungeTo={(player.anim === "attack" || player.anim === "combo") && target ? target.pos : null} /></StandIn>
            : <ArenaCharacter scale={0.86} factionId={player.factionId} anim={plain(player.anim)} animKey={player.animKey} position={PLAYER_POS} rotationY={Math.PI - 0.15} dead={player.dead} speedRef={speedRef} flashKey={player.flashKey} holdOn={["lose"]} actionSpeed={1.25} clipOffsets={CLIP_OFFSETS} />}
          {enemies.map((e) => (
            <group key={e.id}>
              {e.queen
                ? <><BlockAura level={e.dead ? 0 : auraOf(e.block || 0)} burst={e.burst || 0} color="#ff5fb0" at={e.pos} scale={1.45} /><QueenBoss anim={plain(e.anim)} animKey={e.animKey} position={e.pos} rotationY={-e.pos[0] * 0.25} stage={e.stage} speedRef={speedRef} flashKey={e.flashKey} dissolveAt={e.dissolveAt ?? null} impactMs={eImp} lungeTo={e.anim === "attack" || e.anim === "combo" || e.anim === "trick" ? PLAYER_POS : null} /></>
                : <UniverseCharacter aura={{ level: e.dead ? 0 : auraOf(e.block || 0), burst: e.burst || 0, color: biome.particleColor }} factionId={e.factionId} anim={e.anim} animKey={e.animKey} position={e.pos} rotationY={-e.pos[0] * 0.25} scale={e.scale} corrupted corruptColor={biome.particleColor} speedRef={speedRef} flashKey={e.flashKey} dissolveAt={e.dissolveAt ?? null} actionSpeed={1.05} impactMs={eImp} boss={e.boss} look={e.look ?? 0} lungeTo={e.anim === "attack" || e.anim === "combo" || e.anim === "magic" || e.anim === "trick" ? PLAYER_POS : null} />}
              {!e.dead && (
                <mesh position={[e.pos[0], 0.95 * e.scale, e.pos[2]]} onClick={(ev) => { ev.stopPropagation(); onPickTarget(e.id); }}>
                  <boxGeometry args={[0.9, 1.9 * e.scale, 0.6]} />
                  <meshBasicMaterial transparent opacity={0} depthWrite={false} />
                </mesh>
              )}
              <Html position={[e.pos[0] - (!e.queen && e.scale > 1.2 && enemies.length === 1 ? 1.0 : 0), e.queen ? 2.3 : e.scale > 1.2 ? (enemies.length === 1 ? 1.85 : 2.5) : Math.min(1.86 * e.scale + 0.12, 2.1), e.pos[2]]} center zIndexRange={[20, 10]} style={{ pointerEvents: "none" }}>
                {renderEnemyLabel(e.id)}
              </Html>
              <Html position={[e.pos[0], 1.3 * e.scale, e.pos[2]]} center zIndexRange={[30, 20]} style={{ pointerEvents: "none" }}>
                {renderEnemyFloats(e.id)}
              </Html>
            </group>
          ))}
        </Suspense>
        {/* what is left of his Block, on him: it drops with every blow it stops */}
        {!cheer && !player.dead && (player.block || 0) > 0 && !["attack", "combo", "magic", "trick"].includes(player.anim) && <Html position={[PLAYER_POS[0], 1.13, PLAYER_POS[2] + 0.2]} center zIndexRange={[19, 10]} style={{ pointerEvents: "none" }}><div className="hb-shield" key={player.block} style={{ ["--a" as any]: mine.color }}><svg viewBox="0 0 24 28" aria-hidden="true"><path d="M12 1.5 22 5v8.5c0 6-4.2 10.4-10 13-5.8-2.6-10-7-10-13V5Z" /></svg><b>{player.block}</b></div></Html>}
        {fx.map((f) => <FxNode key={f.id} fx={f} />)}
        <EffectComposer multisampling={4} frameBufferType={HalfFloatType}>
          <primitive object={safe} />
          <Bloom mipmapBlur intensity={0.7} luminanceThreshold={1.35} luminanceSmoothing={0.25} radius={0.7} />
          <Vignette offset={0.3} darkness={0.6} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      </Canvas>
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "radial-gradient(ellipse at 50% 45%, transparent 50%, rgba(0,0,0,0.55) 100%)" }} />
    </div>
  );
}
