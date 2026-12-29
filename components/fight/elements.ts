// components/fight/elements.ts — every faction's own magic: what burns round its fists and blade, what a blow leaves on
// the other one, and the spell it throws. Spirits (ghost fighters made of light) are copies of the real fighter playing
// recorded moves, so they can fight.
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Fighter, FightStage } from "./stage";
import type { FxSystem } from "./fx";
import { bolt, crackFloor, crawl, GLSL_NOISE, heave, shockwave, stormDragon } from "./mythic";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export type Kind = "storm" | "spirit" | "fire" | "shadow" | "nature" | "holy" | "tide" | "gale" | "moon" | "magma" | "mountain";
export interface Element { kind: Kind; c: string; c2: string; sound: string }
export const ELEMENTS: Record<string, Element> = {
  ronin: { kind: "storm", c: "#7cc8ff", c2: "#e6f6ff", sound: "zap" }, shogun: { kind: "spirit", c: "#ffc24a", c2: "#fff0c0", sound: "gold" },
  samurai: { kind: "fire", c: "#ff6a1e", c2: "#ffd27a", sound: "fire" }, kenshi: { kind: "shadow", c: "#2fe0c0", c2: "#b6fff0", sound: "vanish" },
  ashigaru: { kind: "nature", c: "#6fe05a", c2: "#e4ffb0", sound: "spikes" }, sohei: { kind: "holy", c: "#ffb23e", c2: "#fff4d0", sound: "seal" },
  wokou: { kind: "tide", c: "#28c8d8", c2: "#c8fbff", sound: "splash" }, buke: { kind: "gale", c: "#c8e07a", c2: "#f6ffd8", sound: "wind_short" },
  bushi: { kind: "moon", c: "#8aa8ff", c2: "#eef2ff", sound: "magic_launch" }, warrior: { kind: "magma", c: "#ff3d1a", c2: "#ffb04a", sound: "rocks" },
  yamabushi: { kind: "mountain", c: "#3fe0a0", c2: "#d6ffe8", sound: "stone" },
};
export const elementOf = (f: string) => ELEMENTS[f] || ELEMENTS.samurai;

// ── building blocks ──────────────────────────────────────────────────────────
/** a rising tongue of living flame / water / light: camera-facing, shaped by noise */
export function plume(fx: FxSystem, at: () => THREE.Vector3, o: { color: string; core?: string; w?: number; h?: number; life?: number; speed?: number; grow?: number; follow?: boolean }) {
  const life = o.life ?? 0.7, w = o.w ?? 0.8, h = o.h ?? 1.6; const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(o.color) }, d: { value: new THREE.Color(o.core || "#ffffff") }, t: { value: Math.random() * 9 }, k: { value: 1 }, h: { value: fx.hdr }, s: { value: o.speed ?? 2.4 } }, vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `uniform vec3 c,d; uniform float t,k,h,s; varying vec2 u; ${GLSL_NOISE} void main(){ float x=(u.x-.5)*2.; float n=fb3(vec3(u.x*3.2,u.y*2.6-t*s,t*.6)); float n2=fb3(vec3(u.x*7.,u.y*5.-t*s*1.7,t)); float wd=mix(.50,.10,pow(clamp(u.y,0.,1.),.8))+(n-.5)*.5; float a=smoothstep(wd,wd*.25,abs(x+(n2-.5)*.45*u.y))*smoothstep(1.,.55,u.y+(n2-.5)*.5)*smoothstep(0.,.22,u.y); float hot=smoothstep(.45,1.,a*(1.15-u.y)+n2*.25); gl_FragColor=vec4((c*a*.75+d*hot*(.22+h*.22))*k*smoothstep(1.,.7,abs(x)),1.); }` });
  const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = 6; fx.group.add(q); let t = 0; q.position.copy(at());
  return fx.add({ update: (dt) => { t += dt; const u = t / life; if (u >= 1) return false; if (o.follow) q.position.copy(at()); if (fx.camera) q.rotation.y = Math.atan2(fx.camera.position.x - q.position.x, fx.camera.position.z - q.position.z); const e = 1 - Math.pow(1 - Math.min(1, u * 4), 3); q.scale.set(w * (0.6 + 0.4 * e) * (1 + (o.grow ?? 0.2) * u), h * e * (1 + (o.grow ?? 0.2) * u), 1); m.uniforms.t.value += dt; m.uniforms.k.value = u > 0.55 ? (1 - u) / 0.45 : 1; return true; }, dispose: () => { fx.group.remove(q); g.dispose(); m.dispose(); } });
}
/** a column of light from the sky */
export function pillar(fx: FxSystem, at: THREE.Vector3, color: string, r = 0.5, life = 0.9, h = 9) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true); g.translate(0, 0.5, 0); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, t: { value: 0 }, k: { value: 1 }, h: { value: fx.hdr } },
    vertexShader: "varying vec2 u; varying float s; void main(){ u=uv; vec4 p=modelViewMatrix*vec4(position,1.); s=abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz))); gl_Position=projectionMatrix*p; }", fragmentShader: `uniform vec3 c; uniform float t,k,h; varying vec2 u; varying float s; ${GLSL_NOISE} void main(){ float n=fb3(vec3(cos(u.x*6.283)*3.,sin(u.x*6.283)*3.,u.y*5.-t*5.)); float s1=clamp(s,0.,1.); float a=pow(s1,1.6)*(.45+n)*smoothstep(1.,.3,u.y)*k; gl_FragColor=vec4((c*a*.75+mix(c,vec3(1.),.6)*pow(s1,9.)*h*.20*k)*.7,1.); }` });
  const q = new THREE.Mesh(g, m); q.position.set(at.x, 0, at.z); q.frustumCulled = false; q.renderOrder = 6; fx.group.add(q); let t = 0;
  return fx.add({ update: (dt) => { t += dt; const u = t / life; if (u >= 1) return false; const e = Math.min(1, u * 7); q.scale.set(r * e * (1 - 0.35 * u), h, r * e * (1 - 0.35 * u)); m.uniforms.t.value = t; m.uniforms.k.value = 1 - u * u; return true; }, dispose: () => { fx.group.remove(q); g.dispose(); m.dispose(); } });
}
/** water thrown up in a crown */
export function splash(fx: FxSystem, at: THREE.Vector3, color: string, size = 1, n = 46) {
  const g = new THREE.SphereGeometry(1, 6, 5), m = new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(color), emissiveIntensity: 0.5, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.85 }), im = new THREE.InstancedMesh(g, m, n); im.frustumCulled = false; fx.group.add(im);
  const P = Array.from({ length: n }, () => { const a = rnd(0, 6.283), s = rnd(1, 2.6) * size; return { p: at.clone(), v: V(Math.cos(a) * s, rnd(1.5, 4.5) * size, Math.sin(a) * s), r: rnd(0.015, 0.055) * size }; }); let t = 0; const M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  return fx.add({ update: (dt) => { t += dt; if (t > 1) return false; P.forEach((q, i) => { q.v.y -= 11 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.02) { q.p.y = 0.02; q.v.set(0, 0, 0); } const st = Math.min(3, 1 + q.v.length() * 0.3); Q.setFromUnitVectors(V(0, 1, 0), q.v.lengthSq() > 0.01 ? q.v.clone().normalize() : V(0, 1, 0)); M.compose(q.p, Q, V(q.r, q.r * st, q.r).multiplyScalar(1 - t * 0.6)); im.setMatrixAt(i, M); }); im.instanceMatrix.needsUpdate = true; m.opacity = 0.85 * (1 - t); return true; }, dispose: () => { fx.group.remove(im); g.dispose(); m.dispose(); im.dispose(); } });
}
/** a falling block / fist of the mountain that lands on a point */
function boulder(S: FightStage, at: THREE.Vector3, color: string, dur: number, land: () => void) {
  const g = new THREE.IcosahedronGeometry(0.62, 1), p = g.attributes.position; const J: Record<string, number> = {}; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(); const f = (J[k] ||= rnd(0.8, 1.15)); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 1.2, p.getZ(i) * f); } g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: "#3a4a44", emissive: new THREE.Color(color), emissiveIntensity: 0.55, roughness: 0.6, flatShading: true }), q = new THREE.Mesh(g, m); q.castShadow = true; let t = 0, hit = false; S.fx.group.add(q);
  S.fx.add({ update: (dt) => { t += dt; const u = Math.min(1, t / dur); q.position.set(at.x, 6 - (6 - at.y) * u * u, at.z); q.rotation.set(t * 2, t * 3, 0); if (u >= 1 && !hit) { hit = true; land(); return false; } return true; }, dispose: () => { S.fx.group.remove(q); g.dispose(); m.dispose(); } });
}

// ── spirits ──────────────────────────────────────────────────────────────────
export interface Spirit { root: THREE.Group; play: (clip: string, o?: { from?: number; sp?: number; loop?: boolean; fade?: number }) => void; k: number; end: (sec?: number) => void; stop: boolean }
/** a fighter of light: a copy of this one's body, playing recorded moves on its own */
export function spirit(S: FightStage, F: Fighter, o: { color: string; scale?: number; life?: number; k?: number; solid?: number }): Spirit | null {
  const kit = F.kit; if (!kit) return null; const fx = S.fx, root = new THREE.Group();
  const model = cloneSkinned(F.rig.model) as THREE.Object3D; model.position.set(0, 0, 0); model.rotation.set(0, 0, 0); model.visible = true;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.FrontSide, uniforms: { c: { value: new THREE.Color(o.color) }, k: { value: 0 }, t: { value: Math.random() * 9 }, h: { value: fx.hdr }, s: { value: o.solid ?? 0.35 } },
    vertexShader: "#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 n,v,w; void main(){ #include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\nvec4 p=modelMatrix*vec4(transformed,1.); w=p.xyz; n=normalize(mat3(modelMatrix)*objectNormal); v=normalize(cameraPosition-p.xyz); gl_Position=projectionMatrix*viewMatrix*p; }".replace(/ #include/g, "\n#include"),
    fragmentShader: `uniform vec3 c; uniform float k,t,h,s; varying vec3 n,v,w; ${GLSL_NOISE} void main(){ float f=pow(clamp(1.-abs(dot(normalize(n),normalize(v))),0.,1.),1.8); float e=fb3(vec3(w.x*4.,w.y*3.-t*2.,w.z*4.)); float vein=smoothstep(.04,0.,abs(e-.5)); float l=max(0.,dot(normalize(n),normalize(vec3(.3,.8,.5)))); vec3 col=c*(.10+.30*l)+c*f*(.9+h*.6)+mix(c,vec3(1.),.5)*vein*.36*h; float a=clamp((s+f*.8+vein*.5),0.,1.)*k*smoothstep(-.1,.5,w.y+e*.5); if(e>k*1.6) discard; gl_FragColor=vec4(col*k,a); }` });
  model.traverse((x: any) => { if (x.isMesh) { x.material = mat; x.castShadow = false; x.frustumCulled = false; x.renderOrder = 4; } if (/sword|blade/i.test(x.name)) x.visible = true; });
  root.add(model); root.scale.setScalar(o.scale ?? 1); S.props.add(root); const mx = new THREE.AnimationMixer(model); let cur: THREE.AnimationAction | null = null, t = 0, out = 0; const life = o.life ?? 3, K = o.k ?? 1;
  const sp: Spirit = { root, k: K, stop: false, end: (sec = 0.4) => { if (!out) out = sec; },
    play: (n, q = {}) => { const c = kit.clips.find((x) => x.name === n); if (!c) return; const a = mx.clipAction(c); a.reset(); a.setLoop(q.loop ? THREE.LoopRepeat : THREE.LoopOnce, q.loop ? Infinity : 1); a.clampWhenFinished = true; a.time = q.from ?? 0; a.timeScale = q.sp ?? 1; a.play(); if (cur && cur !== a) a.crossFadeFrom(cur, q.fade ?? 0.12, false); cur = a; } };
  sp.play("sword_idle", { loop: true, from: Math.random() });
  fx.add({ update: (dt) => { t += dt; if (t > life - 0.4) sp.end(); if (out) { out -= dt; if (out <= 0) return false; } const want = out ? Math.min(1, out / 0.4) : Math.min(1, t / 0.35); mat.uniforms.k.value = want * sp.k; mat.uniforms.t.value += dt; mx.update(dt); return true; }, dispose: () => { S.props.remove(root); mat.dispose(); mx.stopAllAction(); } });
  return sp;
}

// ── a blow's mark ────────────────────────────────────────────────────────────
export function strikeMark(S: FightStage, A: Fighter, D: Fighter, at: THREE.Vector3, power: number, spell = false) {
  const e = elementOf(A.faction), fx = S.fx, ground = D.rig.root.position.clone().setY(0.02), big = spell || power >= 3; if (!big && power < 2) { fx.sprite(at, e.c, 0.35, 0.16, { grow: 1 }); return; }
  if (big) S.mood.flash = Math.max(S.mood.flash, spell ? 0.7 : 0.35); S.mood.color = e.c;
  switch (e.kind) {
    case "storm": crawl(fx, D, spell ? 0.8 : 0.35, e.c); if (big) { const p = at.clone(), top = p.clone().add(V(rnd(-0.6, 0.6), 6, -1.5)); bolt(fx, () => top, () => p, { color: e.c, width: 0.045, life: 0.3 }); } break;
    case "fire": plume(fx, () => at.clone().add(V(0, -0.35, 0)), { color: e.c, core: e.c2, w: big ? 1.1 : 0.6, h: big ? 1.7 : 0.9, life: big ? 0.65 : 0.35 }); fx.motes([at], e.c, "embers", big ? 22 : 8, 0.9); break;
    case "shadow": fx.smoke(at, "#0b1a1c", big ? 10 : 5, 0.45, true); for (let i = 0; i < (big ? 3 : 1); i++) { const a = rnd(-0.9, 0.9), d = V(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.12); fx.beam(at.clone().sub(d), at.clone().add(d), e.c, 0.012, 0.22 + i * 0.06); } break;
    case "nature": fx.spikes(ground, e.c, big ? 9 : 5, 0.42, big ? 0.9 : 0.5, big ? 0.9 : 0.5, 0.35); fx.motes([at], "#b6f58a", "petals", big ? 22 : 8, 1.1); break;
    case "holy": fx.seal(at.clone().add(V(0, 0, 0.15)), e.c, big ? 1.2 : 0.7, 0.45, { ch: "光", normal: V(0, 0, 1), spin: 4 }); if (big) pillar(fx, ground, e.c, 0.45, 0.7); break;
    case "tide": splash(fx, at, e.c, big ? 1.1 : 0.6, big ? 50 : 20); if (big) plume(fx, () => ground, { color: e.c, core: e.c2, w: 1.3, h: 1.7, life: 0.55, speed: 3.4 }); break;
    case "gale": fx.tornado(() => ground, e.c, big ? 0.8 : 0.4, big ? 2.2 : 1.4); fx.ring(at, e.c, big ? 0.9 : 0.5, 0.25); break;
    case "moon": crescent(fx, at, e.c, big ? 1.25 : 0.7, 0.32); fx.sparks(at, e.c2, big ? 22 : 10, 4, 0.35); break;
    case "magma": crackFloor(fx, ground, big ? 1.1 : 0.6, big ? 1.6 : 0.9, e.c); plume(fx, () => ground, { color: e.c, core: e.c2, w: big ? 1 : 0.6, h: big ? 1.5 : 0.8, life: 0.5 }); if (big) fx.rocks(ground, 7, 0.5, 1.1, "#3a2420"); break;
    case "mountain": fx.rocks(ground, big ? 9 : 5, 0.5, big ? 1.2 : 0.7, "#4a5a52"); fx.seal(at.clone().add(V(0, 0, 0.15)), e.c, big ? 1 : 0.6, 0.45, { ch: "山", normal: V(0, 0, 1), spin: -3 }); break;
    case "spirit": fx.shards([at], "#ffcc55", { n: big ? 34 : 14, speed: 2.4, emissive: 0.6, metal: 1, size: 0.028, life: 0.9, from: at.clone().add(V(0, -0.1, 0)) }); fx.ring(at, e.c, big ? 0.9 : 0.5, 0.25); if (big) fx.seal(ground.clone().setY(0.04), e.c, 1.7, 0.7, { ch: "将", spin: 2 }); break;
  }
}
export function crescent(fx: FxSystem, at: THREE.Vector3, color: string, size: number, life: number, move?: THREE.Vector3, rz = rnd(-0.8, 0.8)) {
  const g = new THREE.PlaneGeometry(2, 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, k: { value: 1 }, h: { value: fx.hdr } }, vertexShader: "varying vec2 p; void main(){ p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "uniform vec3 c; uniform float k,h; varying vec2 p; void main(){ float o=length(p),i=length(p+vec2(.34,0.)); float a=smoothstep(.96,.90,o)*smoothstep(.80,.98,i); float e=smoothstep(.80,.93,o)*a; gl_FragColor=vec4((c*a*.8+vec3(1.)*e*(.3+h*.5))*k,1.); }" });
  const q = new THREE.Mesh(g, m); q.position.copy(at); q.rotation.z = rz; q.frustumCulled = false; q.renderOrder = 6; fx.group.add(q); let t = 0;
  return fx.add({ update: (dt) => { t += dt; const u = t / life; if (u >= 1) return false; if (move) q.position.addScaledVector(move, dt); q.scale.setScalar(size * (move ? 1 : 0.6 + 0.6 * u)); m.uniforms.k.value = move ? Math.min(1, (1 - u) * 5) : 1 - u; return true; }, dispose: () => { fx.group.remove(q); g.dispose(); m.dispose(); } });
}

// ── auras and spells ─────────────────────────────────────────────────────────
/** magic trailing from a hand or foot while a blow is under way */
export function aura(S: FightStage, F: Fighter, p: THREE.Vector3, k: number) {
  const e = elementOf(F.faction), fx = S.fx; if (Math.random() > k) return; const j = V(rnd(-0.05, 0.05), rnd(-0.05, 0.05), rnd(-0.03, 0.06));
  if (e.kind === "shadow") fx.sprite(p.clone().add(j), "#0d2426", 0.24, 0.28, { tex: "smoke", add: false, fade: 0.7, grow: 1 }); else if (e.kind === "storm" && Math.random() < 0.35) { const a = p.clone().add(j), b = a.clone().add(V(rnd(-0.18, 0.18), rnd(-0.18, 0.18), rnd(0, 0.12))); bolt(fx, () => a, () => b, { color: e.c, width: 0.01, life: 0.07, forks: 1, depth: 3, rough: 0.22 }); }
  fx.sprite(p.clone().add(j), Math.random() < 0.3 ? e.c2 : e.c, rnd(0.10, 0.19), rnd(0.16, 0.3), { grow: -0.4, vel: V(rnd(-0.2, 0.2), e.kind === "fire" || e.kind === "magma" ? rnd(0.6, 1.4) : rnd(-0.1, 0.4), 0), fade: 0.75 });
}
/** a faction's spell: something big crosses the arena (or falls out of the sky) and lands after about `dur` seconds */
export function castSpell(S: FightStage, A: Fighter, D: Fighter, from: THREE.Vector3, land: (at: THREE.Vector3, part: "HEAD" | "CHEST" | "BELLY") => void) {
  const e = elementOf(A.faction), fx = S.fx, sx = A.side === "player" ? 1 : -1; const chest = () => D.rig.part("CHEST"), foot = () => D.rig.root.position.clone().setY(0.02); S.sfx("magic_launch"); S.sfx(e.sound, 0.8); S.mood.color = e.c; const done = (t: number) => S.later(t, () => land(chest(), "CHEST"));
  switch (e.kind) {
    case "storm": { const p = from.clone(); for (let i = 0; i < 3; i++) S.later(i * 0.05, () => bolt(fx, () => p, chest, { color: e.c, width: 0.06, life: 0.32, forks: 5, rough: 0.09 })); S.sfx("thunder", 0.8); done(0.1); break; }
    case "fire": case "tide": { const c = chest(), z = 0.0; const path = [from.clone().add(V(-1.4 * sx, 0.2, -1.6)), from.clone().add(V(-0.9 * sx, 0.9, -0.6)), from.clone().add(V(-0.1 * sx, 0.35, 0.05)), c.clone().add(V(-0.35 * sx, 0.02, z)), c.clone().add(V(1.6 * sx, 0.5, -0.5)), c.clone().add(V(3.4 * sx, 2.2, -2.2)), c.clone().add(V(4 * sx, 5, -4))]; const cv = new THREE.CatmullRomCurve3(path, false, "centripetal"), len = cv.getLength(); let hit = 0, bd = 9; for (let i = 0; i <= 200; i++) { const q = cv.getPointAt(i / 200).distanceTo(c); if (q < bd) { bd = q; hit = (i / 200) * len; } }
      stormDragon(fx, path, (t) => (t < 0.34 ? hit * (0.35 + 0.65 * (t / 0.34)) : hit + (t - 0.34) * 11), 0.95, { color: e.c, length: 3.4, radius: 0.13, head: 0.42, roar: () => 1, quiet: true }); S.sfx("dragon", 0.55); for (let i = 0; i < 6; i++) S.later(i * 0.05, () => plume(fx, () => from.clone().lerp(chest(), i / 6).add(V(0, -0.3, 0)), { color: e.c, core: e.c2, w: 0.45, h: 0.8, life: 0.35 })); done(0.33); break; }
    case "spirit": case "shadow": { const n = e.kind === "shadow" ? 2 : 1; for (let i = 0; i < n; i++) { const g = spirit(S, A, { color: e.c, life: 1.15, solid: e.kind === "shadow" ? 0.55 : 0.3, scale: e.kind === "spirit" ? 1.35 : 1 }); if (!g) continue; const x0 = A.rig.root.position.x, x1 = D.rig.root.position.x, z = e.kind === "shadow" ? (i ? 0.7 : -0.8) : -0.35; g.root.rotation.y = sx * Math.PI / 2 - (e.kind === "shadow" ? (i ? 0.4 : -0.45) * sx : 0); g.play(["sword_combo", "sword_down_slash"][i], { from: [0.48, 0.2][i], sp: 1.25 }); let t = 0; fx.add({ update: (dt) => { t += dt; const u = Math.min(1, t / 0.28); g.root.position.set(x0 + (x1 - sx * 0.95 - x0) * (1 - Math.pow(1 - u, 2)), 0, z); return t < 0.7; } }); } done(0.33); if (n > 1) S.later(0.46, () => { strikeMark(S, A, D, D.rig.part("HEAD"), 2); S.sfx("slash_hit", 0.7); }); break; }
    case "moon": { const p = from.clone().add(V(0.1 * sx, 0, 0)), d = chest().sub(p); crescent(fx, p, e.c, 1.15, 0.5, d.clone().multiplyScalar(1 / 0.26), sx > 0 ? 0 : Math.PI); S.later(0.06, () => crescent(fx, p, e.c2, 0.8, 0.45, d.clone().multiplyScalar(1 / 0.28), (sx > 0 ? 0 : Math.PI) + 0.5)); done(0.25); break; }
    case "holy": fx.seal(foot().setY(0.05), e.c, 2.4, 0.9, { ch: "光", spin: 3 }); S.later(0.22, () => { pillar(fx, foot(), e.c, 0.6, 0.8); S.sfx("bell", 0.5); }); done(0.27); break;
    case "nature": for (let i = 0; i < 5; i++) S.later(i * 0.055, () => fx.spikes(A.rig.root.position.clone().lerp(foot(), 0.25 + i * 0.19).setY(0), e.c, 5, 0.22 + i * 0.05, 0.9, 0.5 + i * 0.16, 0.3)); done(0.28); break;
    case "gale": { let t = 0; const a = A.rig.root.position.clone(), b = foot(); fx.tornado(() => a.clone().lerp(b, Math.min(1, t / 0.32)), e.c, 1.0, 2.7); fx.add({ update: (dt) => (t += dt) < 1 }); done(0.3); break; }
    case "magma": for (let i = 0; i < 5; i++) S.later(i * 0.06, () => { const p = A.rig.root.position.clone().lerp(foot(), 0.25 + i * 0.19).setY(0.02); plume(fx, () => p, { color: e.c, core: e.c2, w: 0.6 + i * 0.1, h: 0.8 + i * 0.3, life: 0.55 }); crackFloor(fx, p, 0.55, 1.4, e.c); }); S.sfx("explosion_small", 0.7); done(0.3); break;
    case "mountain": fx.seal(foot().setY(0.05), e.c, 1.8, 0.7, { ch: "山", spin: -2 }); boulder(S, chest().setY(1.2), e.c, 0.3, () => { heave(fx, foot(), 0.7, 1.6, "#44524c"); shockwave(fx, foot(), 1.8, 0.5, e.c); land(chest(), "HEAD"); }); break;
  }
}
