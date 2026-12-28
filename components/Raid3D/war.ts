// @ts-nocheck
// components/Raid3D/war.ts — The Raid as a medieval field battle seen from above: each of the 20 places in the marching order
// is a block of soldiers with its own flag, standing in formation in front of the fortress.
// The story: take the castle back. They attack in the order they stand in line, in four waves, each closer to the wall.
// A replay: every outcome comes in with the slots (slots[i].survived = this block still stands). Nothing here changes a result.
// One axis runs from your side (-z) to their gate (+z). Castle, weather and footsteps are The Siege's own.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { loader, normSword, slim } from "../SiegeWar/rig";
import { makeArm } from "../SiegeWar/arms";
import { buildWorld, groundY, U } from "../SiegeWar/world";
import { castleTex, TOWERS } from "../SiegeWar/castle";
import { Weather, roll, wetSnow } from "../SiegeWar/weather";
import { Steps } from "../SiegeWar/steps";
import { SKIES } from "../SiegeWar/stage";
import { SIGNS } from "../../lib/raidRules";
import { Particles, Rings } from "../SiegeWar/fx";
import { CHAMPS } from "../SiegeWar/kits";
import { Army, SLUNG } from "./army";
import { Captain } from "./captain";
import { MEN } from "./signs";
import { Flags, Arrows, Swords, bowGeo } from "./field";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), cl = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (x) => { x = cl(x, 0, 1); return x * x * (3 - 2 * x); };
const cache = new Map(); const load = (u) => { if (!cache.has(u)) { const p = loader.loadAsync(u); p.catch(() => cache.delete(u)); cache.set(u, p); } return cache.get(u); };
const nearUrl = (f) => (CHAMPS[f] ? `/raid3d/army_${f}.glb` : "/siege-war/m/grunt_near.glb"), farUrl = (f) => (CHAMPS[f] ? `/raid3d/far_${f}.glb` : "/siege-war/m/grunt_far.glb");
/** a brought Rebel: the light copy the Playground makes; the full one from Universe if that fails. Never holds up the raid. */
const rebelBody = async (c) => { for (const u of [c.url, c.raw].filter(Boolean)) { try { const g = await Promise.race([load(u), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 16000))]); let ok = false; g.scene.traverse((o) => { if (o.isBone && /^mixamorig_?Hips$/.test(o.name)) ok = true; }); if (ok) return g; } catch (e) { console.warn("raid captain", c.name, e?.message); } } return null; };
export const captainUrl = (f) => (CHAMPS[f] ? `/siege-war/m/champ_${f}.glb` : null);
let stones = null; const isLow = () => matchMedia("(pointer:coarse)").matches || innerWidth < 760;
const stoneTex = () => (stones ||= castleTex(isLow()).catch((e) => { stones = null; throw e; }));
/** also = the bodies of whoever leads: he must never miss his own raid because his file was still on the way */
export const preloadRaid = (f, also = []) => Promise.all([...also.map((u) => load(u).catch(() => null)), stoneTex(), load("/raid3d/army_clips.glb"), load("/raid3d/bow_clips.glb"), load("/siege-war/m/stormbringer_blade_drawn.glb"), load(nearUrl(f)), load(farUrl(f))]);

/** the wall flies the colours of whoever you are raiding */
async function banner(f) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 640; const g = c.getContext("2d");
  g.fillStyle = "#17141a"; g.fillRect(0, 0, 256, 640); g.strokeStyle = "#b28a45"; g.lineWidth = 7; g.strokeRect(12, 5, 232, 622); g.fillStyle = f.colors.primary; g.fillRect(40, 70, 176, 15); g.fillRect(40, 540, 176, 15);
  await new Promise((done) => { const im = new Image(); im.onload = () => { g.save(); g.beginPath(); g.arc(128, 300, 88, 0, 7); g.clip(); const k = 176 / Math.min(im.width, im.height); g.drawImage(im, 128 - (im.width * k) / 2, 300 - (im.height * k) / 2, im.width * k, im.height * k); g.restore(); done(); }; im.onerror = () => done(); setTimeout(done, 4000); im.src = `/factions/${f.id}-symbol.${f.id === "bushi" ? "jpg" : "PNG"}`; });
  return new THREE.CanvasTexture(c);
}

// men in a block, files wide, how far apart, how fast
const KIND = { soldier: { n: MEN.soldier, w: 6, gx: 0.95, gz: 1.05, sp: 6.4 }, guard: { n: MEN.guard, w: 5, gx: 0.98, gz: 1.1, sp: 5.6 }, archer: { n: MEN.archer, w: 6, gx: 1.05, gz: 1.35, sp: 5.8 }, scout: { n: MEN.scout, w: 5, gx: 1.35, gz: 1.5, sp: 7.8 }, carrier: { n: MEN.carrier, w: 4, gx: 1.15, gz: 1.25, sp: 6.8 }, bomber: { n: MEN.bomber, w: 2, gx: 1.3, gz: 1.35, sp: 7 } };
/** where block q of n stands, left to right. The middle stays open: the road to the gate */
const across = (q, n, gap = 7) => { const x = (q - (n - 1) / 2 + (n % 2 ? 0.5 : 0)) * gap; return x + Math.sign(x) * 1.9; };
const ROWS = [6, 5, 4, 5], FRONTS = [-16, -10.5, -5.5, -1]; // the four waves (lib/raidRules.ts: the first 6, the last 5) · where each one meets the enemy

/** @param o slots, faction, enemy, signs, captains, sky, on(event) — events: hud, units, feed, unit, title, done, sfx, bed, step */
export async function createBattle(canvas, o) {
  const low = isLow();
  const [clips, bowClips, swd, na, ne, fa, fe, sym, own, tex, blades, ...bodies] = await Promise.all([load("/raid3d/army_clips.glb"), load("/raid3d/bow_clips.glb"), load("/siege-war/m/stormbringer_blade_drawn.glb"), load(nearUrl(o.faction.id)), load(nearUrl(o.enemy.id)), load(farUrl(o.faction.id)), load(farUrl(o.enemy.id)), banner(o.enemy), banner(o.faction), stoneTex(), Promise.all((o.captains || []).map((c) => (c.weapon ? load(`/siege-war/m/${c.weapon}_drawn.glb`).catch(() => null) : null))), ...(o.captains || []).map(rebelBody)]);
  const moves = [...clips.animations, ...bowClips.animations];
  const ren = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.3;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.1, 900); sym.colorSpace = own.colorSpace = THREE.SRGBColorSpace;
  const world = buildWorld(scene, ren, low, sym, tex, true);
  const fill = new THREE.DirectionalLight(0xffd9b0, 1.0); fill.position.set(-14, 16, -12); scene.add(fill); let sun = null; scene.traverse((l) => { if (l.isDirectionalLight && l.castShadow) sun = l; });
  const comp = new EffectComposer(ren, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: low ? 2 : 4 })); comp.addPass(new RenderPass(scene, cam)); /* one bad pixel would be blown up into a flash of the whole screen by the glow */ comp.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: "varying vec2 u;uniform sampler2D tDiffuse;void main(){vec4 c=texture2D(tDiffuse,u);bvec3 ok=greaterThanEqual(c.rgb,vec3(0.));gl_FragColor=vec4(ok.r&&ok.g&&ok.b?min(c.rgb,vec3(9.)):vec3(0.),1.);}" })); const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.55, 1.5); comp.addPass(bloom); comp.addPass(new OutputPass());
  const sparks = new Particles(scene, low ? 500 : 1300, true), smoke = new Particles(scene, low ? 200 : 600, false), rings = new Rings(scene, 8), blast = new THREE.PointLight(0xff8a3c, 0, 26, 1.6), face = new THREE.PointLight(0xffd8b0, 0, 9, 1.4); scene.add(blast, face);
  scene.traverse((m) => { if (m.geometry?.parameters?.width === 320) m.material.roughness = 1.5; for (const x of [m.material].flat()) if (x) wetSnow(x, low, m.geometry?.parameters?.width === 320); });
  let mute = false; const wx = new Weather(scene, world, { bed: (n, v) => o.on({ k: "bed", n, v }) }, low); wx.set(SKIES[o.sky] ? o.sky : roll());
  const steps = new Steps(scene, { step: (G, v, pan, rate) => { if (!mute) o.on({ k: "step", G, v, pan, rate }); } }, smoke, sparks, low);
  const R = Math.random, sword = normSword(swd, 1.0).geometry, N = o.slots.length, signs = o.signs || [];
  const cA = new THREE.Color(o.faction.colors.primary), cE = new THREE.Color(o.enemy.colors.primary);
  const blade = new THREE.BoxGeometry(0.035, 0.92, 0.012).toNonIndexed(); blade.translate(0, 0.5, 0); { const n = blade.attributes.position.count; blade.setIndex([...Array(n).keys()]); }
  const NEAR = low ? 26 : 84, MEN = 540; if (na === ne) ne.scene = na.scene; if (fa === fe) fe.scene = fa.scene;
  const mkArmy = (g, geo, f, c, n, sh, wash) => new Army(scene, { scene: g.scene }, moves, geo, n, { tint: CHAMPS[f.id] ? null : c, side: c, shadow: sh, wash });
  const army = { ally: [mkArmy(na, sword, o.faction, cA, NEAR, !low, 0.08), mkArmy(fa, blade, o.faction, cA, MEN, !low, 0.2)], enemy: [mkArmy(ne, sword, o.enemy, cE, NEAR, !low, 0.22), mkArmy(fe, blade, o.enemy, cE, MEN, !low, 0.42)] };

  // ── what they carry, strapped to bones
  const inst = (geo, mat, n, sh = !low) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = sh; m.frustumCulled = false; m.count = 0; scene.add(m); return m; };
  const std = (color, r = 0.75, m = 0.05, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, ...extra });
  const shieldG = new THREE.CylinderGeometry(0.36, 0.33, 0.05, low ? 10 : 16), sackG = new THREE.SphereGeometry(0.2, 10, 8); { const p = sackG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * (1 - Math.max(0, y) * 2.6), y * 1.25, p.getZ(i) * (1 - Math.max(0, y) * 2.6)); } sackG.computeVertexNormals(); }
  const kegG = new THREE.CylinderGeometry(0.15, 0.15, 0.36, 12), poleG = new THREE.CylinderGeometry(0.018, 0.018, 2.5, 5), clothG = new THREE.PlaneGeometry(0.62, 1.35, 1, 5);
  const flagM = (map) => { const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.85 }); m.onBeforeCompile = (s) => { s.uniforms.t = U.t; s.vertexShader = "uniform float t;\n" + s.vertexShader.replace("#include <begin_vertex>", "vec3 transformed=position;transformed.z+=sin(t*3.+position.y*3.+float(gl_InstanceID))*.09*(position.x+.31);"); }; return m; };
  const gear = { shieldA: inst(shieldG, std(cA.clone().multiplyScalar(0.55), 0.5, 0.3), 200), shieldE: inst(shieldG, std(cE.clone().multiplyScalar(0.55), 0.5, 0.3), 260), sack: inst(sackG, std("#8a6a3e", 0.9), 260), gold: inst(sackG, std("#ffc84a", 0.4, 0.4, { emissive: new THREE.Color("#ff9a1a"), emissiveIntensity: 0.22 }), 260), keg: inst(kegG, std("#6b3b1c", 0.8), 200), bow: inst(bowGeo(), std("#5a2416", 0.5, 0.2, { side: THREE.DoubleSide }), 460), pole: inst(poleG, std("#1d1510", 0.8), 60), clothA: inst(clothG, flagM(own), 30), clothE: inst(clothG, flagM(sym), 30) };
  const flags = new Flags(scene, 44, o.faction.colors.primary, o.enemy.colors.primary), arrows = new Arrows(scene, low ? 160 : 420), swords = new Swords(scene, low ? 90 : 320, o.faction.colors.primary, o.enemy.colors.primary, blade), lost = []; // lost: flags of platoons that broke, on their way down
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(7, 8), new THREE.ShaderMaterial({ vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec2 u;void main(){float g=exp(-length((u-vec2(.5,.06))*vec2(1.5,2.3))*2.4);gl_FragColor=vec4(vec3(1.5,.55,.14)*g*.8+vec3(.012,.01,.012),1.);}" })); inside.rotation.y = Math.PI; inside.position.set(0, 4, 12.57); inside.visible = false; scene.add(inside);
  const planks = Array.from({ length: low ? 18 : 34 }, (_, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.28 + (i % 3) * 0.14, 1.3 + (i % 4) * 0.55, 0.1), world.woodM); m.visible = false; m.castShadow = !low; scene.add(m); return { m, v: V(), w: V() }; });
  const flying = new Set(); scene.traverse((m) => { for (const x of [m.material].flat()) if (x?.map === sym) flying.add(x); }); // the castle's banners
  let gateDown = 0; { const q = new THREE.Matrix4(), at = V(); for (let i = 0; i < world.rocks.count; i++) { world.rocks.getMatrixAt(i, q); at.setFromMatrixPosition(q); if (Math.abs(at.x) < 31) world.rocks.setMatrixAt(i, q.makeScale(0, 0, 0)); } world.rocks.instanceMatrix.needsUpdate = true; }

  const waits = []; const later = (t, fn) => waits.push({ t, fn });
  // ── the order of the battle
  const STEP = 1.2, STAND = 7, FIN = 9, LEAD = 4.9, STORM = 6; const start = new Array(N), plan = []; let tt = STAND;
  { let a = 0; ROWS.forEach((n, w) => { const ids = o.slots.map((_, i) => i).slice(a, a + n); a += n; if (!ids.length) return; const p = { k: "wave", w, ids, F: FRONTS[w], t0: tt, lead: LEAD, fight: tt + LEAD }; ids.forEach((id, q) => { start[id] = p.fight + q * 1.15; }); p.end = start[ids[ids.length - 1]] + STEP; p.t1 = tt = p.end + 0.8; plan.push(p); }); }
  const TS = tt, END = tt + STORM, order = o.slots.map((_, i) => i);

  // ── the blocks
  const caps = (o.captains || []).map((c, q) => ({ ...c, q, body: bodies[q] })).filter((c, q) => c.body && o.slots[c.i] && (!low || (!c.plain && q < 6))), lead = caps[0]?.i ?? -1; // plain = the faction's own captain of a platoon nobody else was chosen for
  const men = [], units = [];
  const mkUnit = (side, role, i, x, z) => { const K = KIND[role], n = low ? Math.max(5, Math.round(K.n * 0.5)) : K.n, w = low ? Math.min(K.w, 4) : K.w, d = Math.ceil(n / w), f = side === "ally" ? 1 : -1; const u = { side, role, i, f, K, w, d, n0: n, n, c: V(x, 0, z), home: V(x, 0, z), goal: V(x, 0, z), sp: K.sp, yaw: f > 0 ? 0 : Math.PI, face: null, mode: "form", foe: null, push: 0, alive: true, men: [], t0: R() * 9, hot: 0 };
    for (let q = 0; q < n; q++) { const m = { u, side, file: q % w, rank: Math.floor(q / w), p: V(), v: V(), yaw: u.yaw, clip: "rest", t: R() * 9, until: 0, next: R(), alive: true, dead: 0, gone: false, k: (role === "guard" ? 1.07 : role === "scout" ? 0.95 : 1) * (0.95 + R() * 0.1), jx: (R() - 0.5) * 0.16, jz: (R() - 0.5) * 0.18, sv: 0.92 + R() * 0.16, seed: R() * 10, gold: false }; u.men.push(m); men.push(m); place(m); m.p.copy(m.g); m.p.y = groundY(m.p.x, m.p.z); }
    units.push(u); return u; };
  const place = (m) => { // where he belongs in his block
    const u = m.u, K = u.K, row = Math.min(u.w, u.n0 - m.rank * u.w); const lx = (m.file - (row - 1) / 2) * K.gx + m.jx + (m.rank % 2 ? 0.14 : 0), lz = ((u.d - 1) / 2 - m.rank) * K.gz + m.jz, c = Math.cos(u.yaw), s = Math.sin(u.yaw); (m.g ||= V()).set(u.c.x + lx * c + lz * s, 0, u.c.z - lx * s + lz * c); if (m.cap && u.mode !== "melee") { m.g.x += s * 1.5; m.g.z += c * 1.5; } };
  { let i = 0; ROWS.forEach((n, r) => { for (let q = 0; q < n && i < N; q++, i++) mkUnit("ally", o.slots[i].role, i, (q - (n - 1) / 2) * 7.1, -26 - r * 6.6); }); }
  const A = units.slice(), E = new Array(N);
  // theirs: one block against each of yours, the first wave's furthest out, the last one's under the wall
  for (const p of plan) { const n = p.ids.length; p.ids.forEach((i, q) => { E[i] = mkUnit("enemy", o.slots[i].role === "archer" ? "archer" : q % 2 ? "guard" : "soldier", i, across(q, n), [-9.8, -5.4, -1, 3.4][p.w]); }); }
  A.forEach((u, i) => { u.mate = E[i]; E[i].mate = u; });
  // their archers stand on the wall in every raid; twice as many when the fortress is known for them
  // they stand on the walk behind the battlements: over the gate, beside it, and beyond the two big towers
  const POST = [0, 1.45, -1.45, 2.9, -2.9, ...[7.7, 8.8, 9.9, 11].flatMap((x) => [x, -x]), ...[23.4, 24.7, 26, 27.3, 28.6, 29.9].flatMap((x) => [x, -x])];
  const deck = (signs.includes("archers") ? [...POST.map((x) => [x, 13.72]), ...POST.map((x) => [x + (x < 0 ? -0.6 : 0.6), 15.1])] : POST.map((x) => [x, 13.72])).filter((_, i) => !low || i % 2 === 0).map(([x, z]) => { const m = { u: { role: "archer", mode: "deck" }, side: "enemy", deck: true, p: V(x, 10.1, z), v: V(), g: V(x, 0, z), yaw: Math.PI, clip: "bidle", t: R() * 5, until: 0, alive: true, dead: 0, k: 1.04, seed: R() * 10 }; men.push(m); return m; });

  const steel = (m) => { m = m.clone(); m.material = m.material.clone(); Object.assign(m.material, { metalness: 0.75, roughness: 0.26, envMapIntensity: 1.5 }); return m; };
  for (const c of caps) { const u = A[c.i], m = u.men[Math.floor(u.w / 2)], q = c.q, sw = c.weapon && blades[q] ? steel(slim(normSword(blades[q], 1.12))) : CHAMPS[c.faction || o.faction.id] ? makeArm(CHAMPS[c.faction || o.faction.id].s) : steel(normSword(swd, 1.05)); if (!sw.userData.len) sw.userData = { len: 1.12, base: 0.2 }; m.cap = new Captain(scene, c.body, moves, sw, !low, false); m.k = 1.06; m.capt = c; if (!c.plain) u.capt = c; u.capm = m; if (u.role === "archer") { m.bow = true; m.cap.hung = 1; m.cap.sw.visible = false; m.cap.back.visible = true; } /* his own weapon on his back, a bow in his hands */ place(m); m.p.copy(m.g); m.p.y = groundY(m.p.x, m.p.z); }
  (o.captains || []).forEach((c, q) => { if (!bodies[q] && !c.plain) later(3, () => feed(`${c.name} could not reach the field in time`, "bad")); });

  // ── helpers
  let T = 0, slow = 1, slowT = 0, shake = 0, fin = false, completed = false, homeN = 0, doneN = 0, quiet = false, shot = null, hudT = 0, watch = null; const fired = new Set(), once = (k, t, fn) => { if (T >= t && !fired.has(k)) { fired.add(k); fn(); } };
  const many = { scout: "Scouts", soldier: "Soldiers", archer: "Archers", guard: "Guards", carrier: "Carriers", bomber: "Bombers" }, label = (u) => (u.capt ? `${u.capt.name}'s ${many[u.role].toLowerCase()}` : `${many[u.role]} #${u.i + 1}`), elabel = (u) => `the ${o.enemy.name} ${many[u.role].toLowerCase()}`;
  const sfx = (n, v = 1, r = 1) => { if (!quiet) o.on({ k: "sfx", n, v, r }); }, feed = (text, tone) => { if (!quiet) o.on({ k: "feed", text, tone }); }, title = (text, sub, who) => { if (!quiet) o.on({ k: "title", text, sub, who: !!who }); };
  const hud = (x = {}) => o.on({ k: "hud", ally: A.filter((u) => u.alive).length, enemy: E.filter((u) => u.alive).length, home: homeN, ...x }), slowmo = (k, s) => { if (!quiet) { slow = k; slowT = s; } };
  const play = (m, clip, sec = 0, from = 0, sp = 1) => { m.clip = clip; m.t = from; m.until = sec; m.sp2 = sp; };
  const spark = (p, d, k = 1, c = [4, 2.4, 1]) => { if (quiet || p.distanceTo(cam.position) < 3) return; for (let i = 0; i < 8 * k; i++) { const s = 2 + R() * 6 * k; sparks.emit(p.x, p.y, p.z, d.x * s + (R() - 0.5) * 5, R() * 5 * k, d.z * s + (R() - 0.5) * 5, ...c, 1, 0.026 + R() * 0.028, 0.2 + R() * 0.3, { st: 0.026, gr: 13, dr: 1.6 }); } sparks.emit(p.x, p.y, p.z, 0, 0, 0, c[0] * 0.8, c[1] * 0.8, c[2], 0.7, 0.6 * k, 0.09); };
  const dust = (p, n, s = 1) => { if (quiet) return; for (let i = 0; i < n; i++) { const a = R() * 6.28, v = (0.8 + R() * 2) * s; smoke.emit(p.x + (R() - 0.5) * s, p.y + 0.15, p.z + (R() - 0.5) * s, Math.cos(a) * v, 0.4 + R() * 0.7 * s, Math.sin(a) * v, 0.24, 0.18, 0.14, 0.32, 0.6 * s, 0.9 + R() * 0.8, { dr: 2.2, grow: 1.5 * s }); } };
  const boom = (p, k = 1) => { if (quiet) return; sfx("explosion_1", 0.85 * k); rings.fire(p, 5.5 * k, [3.6, 1.4, 0.4], 0.55); dust(p, 14, 2 * k); blast.position.copy(p).setY(p.y + 1.8); blast.intensity = 140 * k; shake = Math.max(shake, 0.7 * k);
    for (let i = 0; i < 50 * k; i++) { const a = R() * 6.28, s = 3 + R() * 11; sparks.emit(p.x, p.y + 0.3, p.z, Math.cos(a) * s, 3 + R() * 9, Math.sin(a) * s, 4.4, 1.5, 0.3, 1, 0.05 + R() * 0.06, 0.5 + R() * 0.8, { st: 0.02, gr: 11, dr: 0.9 }); }
    for (let i = 0; i < 10 * k; i++) sparks.emit(p.x + (R() - 0.5) * k * 1.6, p.y + 0.6 + R() * k, p.z + (R() - 0.5) * 1.6, (R() - 0.5) * 3, 1 + R() * 3, (R() - 0.5) * 3, 3.2, 1.05, 0.2, 0.9, 1.6, 0.25 + R() * 0.3, { grow: 3.4 }); };
  /** one man goes down; the man behind him steps up */
  const fall = (m, d, pow = 1) => { if (!m || !m.alive) return; m.alive = false; const u = m.u; if (u.men) u.n--; const c = m.side === "ally" ? cA : cE, near = m.p.distanceTo(cam.position);
    // four ways to go down: on his back, on his face, spun round, thrown through the air
    m.how = m.cap ? 0 : pow > 1.25 ? 3 : R() < 0.34 ? 0 : R() < 0.55 ? 1 : 2; if (m.how === 0) play(m, "die", 99, 0.22, 1.1 + R() * 0.3); else play(m, "hit", 99, 0.1, 0.55); m.v.copy(d).multiplyScalar((m.how === 1 ? -0.5 : 2.6) * pow).setY(m.how === 3 ? 4.5 + R() * 3.5 : 1.2 * pow); if (d.lengthSq() > 0.01) m.yaw = Math.atan2(-d.x, -d.z); m.turn = (R() < 0.5 ? -1 : 1) * (m.how === 2 ? 3.4 + R() * 2 : 1 + R() * 5); m.lean = 0;
    // the blow that did it: a flash, and a burst in his colour that shows from far above
    if (!quiet) { sparks.emit(m.p.x, m.p.y + 1.2, m.p.z, 0, 0, 0, 2.2, 1.7, 1.1, 0.6, 0.6, 0.11); for (let q = 0; q < (near < 30 ? 9 : 5); q++) sparks.emit(m.p.x, m.p.y + 1.1, m.p.z, (R() - 0.5) * 4 - d.x * 2, 1.5 + R() * 3.5, (R() - 0.5) * 4 - d.z * 2, c.r * 2.6 + 0.3, c.g * 2.6 + 0.3, c.b * 2.6 + 0.3, 1, 0.06 + R() * 0.07, 0.5 + R() * 0.5, { gr: 8, dr: 1.2 }); dust(m.p, near < 30 ? 3 : 1, 0.9); if (near < 46) sfx("cry_" + (1 + Math.floor(R() * 8)), cl(1.15 - near / 46, 0.12, 0.85), 0.9 + R() * 0.25); }
    if (!m.cap && R() < 0.62) later(m.how === 3 ? 1.2 : 0.65, () => swords.add(V(m.p.x + (R() - 0.5) * 0.7, groundY(m.p.x, m.p.z), m.p.z + (R() - 0.5) * 0.7), m.side === "enemy"));
    let hole = m; if (u.men) for (;;) { const b = u.men.find((x) => x.alive && !x.cap && x.file === hole.file && x.rank === hole.rank + 1); if (!b) break; const r = b.rank; b.rank = hole.rank; hole = { file: b.file, rank: r }; } };
  const back = (u) => V(0, 0, -u.f), alive = (u) => u.men.filter((m) => m.alive && !m.fled), front = (u) => { const l = alive(u).filter((m) => !m.cap); l.sort((a, b) => a.rank - b.rank + (R() - 0.5) * 1.2); return l[0]; };
  /** a block breaks: some go down at once, the rest run for it */
  const breaks = (u, pow = 1) => { if (!u.alive) return; u.alive = false; u.mode = "rout"; if (u.foe) u.foe.foe = null; u.foe = null; const l = alive(u); lost.push({ x: u.c.x, z: u.c.z, y: 3.1, e: u.side === "enemy", t: 0 }); if (!quiet) { rings.fire(V(u.c.x, groundY(u.c.x, u.c.z), u.c.z), 6, u.side === "ally" ? [2.6, 0.35, 0.2] : [cA.r * 2 + 0.3, cA.g * 2 + 0.3, cA.b * 2 + 0.3], 0.7); sfx(u.side === "ally" ? "horn_boss" : "gold_1", u.side === "ally" ? 0.32 : 0.22, u.side === "ally" ? 0.8 : 1.2); } l.forEach((m, q) => { if (m.cap || R() < 0.62) later(R() * 0.8, () => fall(m, V((R() - 0.5) * 0.5, 0, -u.f), pow)); else { m.fled = true; m.g.set(m.p.x * 1.15 + (R() - 0.5) * 7, 0, u.f > 0 ? -58 - R() * 6 : 10.5); if (u.f < 0) m.g.x = Math.sign(m.p.x || 1) * (24 + R() * 12); } }); sfx("body_fall_1", 0.5); };
  const meet = (a, b, at) => { a.foe = b; b.foe = a; a.line = b.line = at; for (const u of [a, b]) { u.mode = "melee"; u.hot = 0; } };
  const go = (u, x, z, sp) => { u.goal.set(x, 0, z); u.sp = sp || u.K.sp; if (u.mode !== "melee") u.mode = "form"; };
  const openGate = () => { if (gateDown) return; gateDown = 0.001; world.gate.forEach((m) => (m.visible = false)); inside.visible = true; boom(V(0, 1.6, 11.6), 1.7); if (!quiet) for (let q = 0; q < 3; q++) later(0.08 + q * 0.09, () => boom(V((q - 1) * 1.6, 1 + q, 11.4), 0.8)); slowmo(0.35, 0.8); feed("The gate is down!", "boom");
    planks.forEach((b) => { b.m.visible = true; b.m.position.set((R() - 0.5) * 4.4, 0.8 + R() * 5, 11.7); b.m.rotation.set(R() * 3, R() * 3, R() * 3); b.v.set((R() - 0.5) * 9, 2 + R() * 6, -4 - R() * 8); b.w.set((R() - 0.5) * 9, (R() - 0.5) * 9, (R() - 0.5) * 9); if (quiet) { b.m.position.set((R() - 0.5) * 9, 0.1, 10.9 - R() * 4); b.v.set(0, 0, 0); b.w.set(0, 0, 0); } }); };
  /** a volley: every archer of a block draws, looses, and his arrow comes down among a block */
  const volley = (l, to, wave = 0.5) => { for (const m of l) { if (!m.alive) continue; const at = R() * wave; later(at, () => { if (m.alive) play(m, "aim", 1.55, 0.5, 1.15); }); later(at + 1.5, () => { if (!m.alive || quiet) return; play(m, "loose", 0.6, 0.05, 1.3); const u = to[Math.floor(R() * to.length)]; if (!u) return; const q = u.men[Math.floor(R() * u.men.length)], h = q.alive ? q.p : u.c, e = V(h.x + (R() - 0.5) * 1.6, 0, h.z + (R() - 0.5) * 1.6); e.y = groundY(e.x, e.z); arrows.fire(V(m.p.x, m.p.y + 1.5, m.p.z), e); }); } const mine = l[0]?.side === "ally", far = l[0] ? l[0].p.distanceTo(cam.position) : 40; later(1.5, () => sfx("volley", cl(1.1 - far / 70, 0.3, 0.9), mine ? 1 : 0.9)); later(flight - 0.25, () => { const u = to[Math.floor(to.length / 2)]; if (u) sfx("arrows_land", cl(1.1 - u.c.distanceTo(cam.position) / 60, 0.25, 0.9)); }); };
  const flight = 3.25; // from the order to the arrows landing
  const pepper = (us, share) => { for (const u of us) { if (!u.alive) continue; const n = Math.round(u.n0 * share * (0.5 + R())); for (let i = 0; i < n; i++) later(R() * 0.7, () => { const l = alive(u).filter((m) => !m.cap); if (l.length > u.n0 * 0.55) fall(l[Math.floor(R() * l.length)], back(u), 0.5); }); } };

  const lastBomb = o.slots.reduce((a, x, i) => (x.role === "bomber" ? i : a), -1);
  // ── one block's moment
  const settle = (i) => { const u = A[i], win = !!o.slots[i].survived; if (u.done) return; u.done = true; doneN++; const f = u.mate, why = o.slots[i].why;
    if (u.role === "bomber") { const c = V(u.goal.x, 0.2, u.goal.z + (i === lastBomb ? 3.2 : 2.6)); boom(c, 1.25); later(0.18, () => boom(V(c.x + 1.8, 0.2, c.z - 0.8), 0.8)); breaks(f, 1.7); breaks(u, 1.4); feed(`${label(u)} blew a hole in ${elabel(f)}`, "boom"); if (i === lastBomb) later(0.5, openGate); }
    else if (win) { if (f.alive) breaks(f); feed(u.role === "carrier" ? `${label(u)} grabbed the loot` : u.role === "guard" ? `${label(u)} held the shield wall` : u.role === "scout" ? `${label(u)} slipped through ${elabel(f)}` : u.role === "archer" ? `${label(u)} silenced ${elabel(f)}` : `${label(u)} broke ${elabel(f)}`, "good"); if (u.mode === "melee") u.mode = "form"; u.goal.copy(u.c); if (u.role !== "carrier") { for (const m of alive(u)) if (R() < 0.7) later(0.3 + R() * 0.7, () => { if (m.alive && !m.until) play(m, "rally", 1.8, 0, 1.1); }); } else { homeN++; for (const m of u.men) m.gold = true; } }
    else { breaks(u); feed(u.capt ? `${u.capt.name} is knocked out, but he'll be back` : why ? `${label(u)}: ${SIGNS[why].fell}` : `${label(u)} fell to ${elabel(f)}`, "bad"); if (f.alive && f.mode === "melee") { f.mode = "form"; f.goal.copy(f.c); } }
    if (/soldier|scout|guard/.test(u.role)) { sfx("slash_hit_" + (1 + Math.floor(R() * 2)), 0.8); shake = Math.max(shake, 0.2); } hud({ current: doneN }); o.on({ k: "unit", i, survived: win }); };
  

  /** blocks with nothing left to decide find each other: nobody stands idle next to an enemy */
  const mingle = () => { for (const e of E) { if (!e.alive || e.mode !== "form" || e.role === "archer" || !e.mate.done || e.goal.distanceTo(e.c) > 1) continue; const a = A.filter((u) => u.alive && u.done && u.mode === "form" && !/bomber|archer/.test(u.role) && u.c.distanceTo(e.c) < 17).sort((x, y) => x.c.distanceTo(e.c) - y.c.distanceTo(e.c))[0]; if (!a) continue; a.extra = e.extra = true; a.span = e.span = 14; meet(a, e, V((a.c.x + e.c.x) / 2, 0, (a.c.z + e.c.z) / 2)); } };
  const names = ["First wave", "Second wave", "Third wave", "Last wave"], few = (r) => many[r].toLowerCase();
  const begin = (p) => { const { w, F, ids } = p, us = ids.map((i) => A[i]), n = us.length, kinds = [...new Set(us.map((u) => u.role))].map(few); hud({ phase: "BATTLE", wave: `Wave ${w + 1} of ${plan.length}` }); title(p === plan[plan.length - 1] && w ? names[3] : names[w], kinds.length > 1 ? `${kinds.slice(0, -1).join(", ")} and ${kinds[kinds.length - 1]}`.replace(/^./, (c) => c.toUpperCase()) : kinds[0].replace(/^./, (c) => c.toUpperCase())); later(2.2, () => title(null)); sfx(w % 2 ? "taiko" : "horn", 1);
    theirs(); later(5.4, () => T < p.end && theirs());
    // whoever has not gone yet closes up behind them
    for (const q of plan) if (q.w > w) for (const i of q.ids) { const u = A[i]; if (u.alive) go(u, u.home.x, F - 15 - 6.4 * (q.w - w - 1), 3.4); }
    us.forEach((u, q) => { const x = across(q, n), f = u.mate, bow = u.role === "archer", bomb = u.role === "bomber", z0 = F - (bow ? 10 : 8.5); u.line = V(x, 0, F); go(u, x, z0, Math.max(3.6, Math.hypot(u.c.x - x, u.c.z - z0) / 2.1));
      if (bow) { const shoot = () => u.alive && volley(alive(u), [f, ...E.filter((e) => e.alive && e.mode !== "melee").slice(0, 3)].filter((e) => e.alive)); later(1.3, shoot); later(3.5, shoot); return; }
      if (bomb) { // up to the enemy's front rank with the kegs; the last bombers run up the open road to the gate
        const last = u.i === lastBomb, gz = last ? 8.2 : F - 2.4, at = start[u.i] + STEP * 0.5 - p.t0; u.goal.x = u.c.x; if (last) { const run = (gz - z0) / 8.4; go(u, 0, z0 - 1, Math.max(4.5, Math.hypot(u.c.x, u.c.z - z0) / 2)); later(Math.max(1.6, at - run - 0.3), () => go(u, 0, gz, 8.8)); }
        else { later(1.5, () => f.alive && go(f, x, F + 1.5, 6)); later(Math.max(1.8, at - 1.3), () => go(u, x, gz, 8.4)); } return; }

      const fast = u.role === "scout" ? 0.5 : 0; later(1.5 - fast, () => f.alive && go(f, x, F + 1.5, 6)); later(2.4 - fast + R() * 0.12, () => u.alive && go(u, x, F - 1.5, 7.8)); later(3.7 - fast, () => u.alive && f.alive && !u.done && meet(u, f, V(x, 0, F))); });
    later(2.25, () => { sfx("roar", 1); sfx("taiko", 0.8); }); later(2.9, () => sfx("roar_foe", 0.7)); later(3.7, () => { sfx("block_1", 1); sfx("block_2", 0.9); sfx("explosion_1", 0.35, 0.7); shake = Math.max(shake, 0.6); if (w === 0) slowmo(0.35, 0.9); for (const u of us) if (u.mode === "melee") { dust(V(u.line.x, groundY(u.line.x, F), F), 6, 1.5); for (let q = 0; q < 3; q++) spark(V(u.line.x + (R() - 0.5) * 5, 1.4, F), V(0, 0, 1), 0.7); } });
    // archers who went before keep shooting over their heads
    for (const t of [2.6, 6.6]) later(t, () => { const l = A.filter((u) => u.alive && u.role === "archer" && u.done); if (T < p.end && l.length) volley(l.flatMap(alive), E.filter((e) => e.alive && e.mode !== "melee")); }); };
  /** the gate is open: into the castle, and your colours on its walls */
  const storm = () => { if (!won) { title("The castle holds", "Fall back!"); sfx("horn_boss", 0.9); feed("Too few are left. Fall back!", "bad"); for (const u of A) if (u.alive) { u.mode = "form"; if (u.foe) { u.foe.mode = "form"; u.foe.foe = null; u.foe.goal.copy(u.foe.c); u.foe = null; } go(u, u.c.x, -48, 6.4); } return; }
    if (!gateDown) openGate(); title("Storm the castle", "Take it back!"); sfx("horn", 0.9); later(0.5, () => sfx("roar", 1, 1.05)); later(3.6, () => sfx("cheer", 1)); later(2.6, () => title(null)); for (const e of E) if (e.alive) later(0.2 + R() * 1.6, () => breaks(e, 1)); deck.forEach((m) => later(1 + R() * 2.2, () => { m.gone = true; }));
    A.filter((u) => u.alive).sort((a, b) => b.c.z - a.c.z).forEach((u, q) => { if (u.foe) u.foe.foe = null; u.foe = null; u.mode = "form"; if (u.role === "archer") return; later(0.3 + q * 0.16, () => { go(u, u.c.x * 0.12, 5, 7.4); later(Math.max(0.5, u.c.distanceTo(u.goal) / 7.4 - 0.3), () => go(u, 0, 19, 7.4)); }); });
    later(3.5, () => { for (const m of flying) m.map = own; sfx("gold_1", 0.9); title(o.faction.name, "The castle is yours again"); feed("Your banners fly over the castle!", "good"); }); };
  /** the other side shoots too: from the wall, and whatever archers they have left */
  const theirs = () => { const l = [...deck.filter((m) => !m.gone), ...E.filter((e) => e.alive && e.role === "archer").flatMap(alive)]; if (!l.length) return; const us = A.filter((u) => u.alive && u.c.z > -38); if (!us.length) return; volley(l, us, 0.9); later(flight, () => pepper(us, 0.05)); };

  // ── the ending: whoever is left, together, each in his own way
  const won = o.slots.filter((s) => s.survived).length >= N * 0.4, WIN = ["bow", "cheer", "look", "nod", "rally", "no", "clap", "bow", "look", "cheer", "nod"], LOSE = ["no", "look", "bow", "nod"], G = V(0, 0, won ? -3 : -24);
  const ending = () => { fin = true; hud({ phase: "FINALE", done: true }); title(null); sfx(won ? "cheer" : "horn_boss", 0.9, won ? 0.94 : 1); if (!gateDown && won) openGate(); if (won) for (const m of flying) m.map = own; slow = 1; slowT = 0; waits.length = 0; swords.clear(G.x, G.z + 2, 15);
    const L = [], rest = []; for (const u of A) { const l = u.men.filter((m) => (m.alive && !m.fled && u.alive) || (m.cap && !m.capt.plain)); l.sort((a, b) => (b.cap ? 1 : 0) - (a.cap ? 1 : 0) || a.rank - b.rank); L.push(...l.slice(0, 1 + (u.role === "carrier" ? 1 : 0))); rest.push(...l.slice(1 + (u.role === "carrier" ? 1 : 0))); }
    for (const m of men) if (m.side === "ally" && !m.deck && !L.includes(m) && !rest.includes(m) && (m.alive || !won)) m.gone = true;
    for (const m of men) if (!m.alive && !m.cap && Math.hypot(m.p.x, m.p.z - G.z - 5) < 12) m.gone = true; // nobody stands on the fallen
    L.sort((a, b) => (b.u.i === lead && b.cap ? 1 : 0) - (a.u.i === lead && a.cap ? 1 : 0) || (b.cap ? 1 : 0) - (a.cap ? 1 : 0) || (b.gold ? 1 : 0) - (a.gold ? 1 : 0)); const off = Math.floor(R() * 6), W0 = low ? 9 : 17;
    const put = (m, x, z) => { m.alive = true; m.gone = m.fled = false; m.v.set(0, 0, 0); m.end = true; m.p.set(x, groundY(x, z), z); m.g.copy(m.p); m.yaw = Math.PI + (R() - 0.5) * 0.5; m.t = R() * 9; m.until = 0; m.clip = "rest"; };
    L.forEach((m, q) => { const ko = !m.alive; const row = q === 0 ? 0 : 1 + Math.floor((q - 1) / 6), c = q === 0 ? 0 : ((q - 1) % 6) - 2.5; let x = c * 1.35 + (row % 2) * 0.5 + (R() - 0.5) * 0.3; if (q > 0 && row === 1 && Math.abs(c) < 0.6) x += c > 0 ? 0.4 : -0.4; put(m, x, G.z + row * 1.25 + (R() - 0.5) * 0.3);
      const pool = won ? WIN : LOSE; m.act = ko ? "up" : q === 0 ? (won ? "bow" : "no") : pool[(q + off) % pool.length]; m.at = ko ? 0.1 : q === 0 ? 1.0 : 0.4 + ((q * 0.73) % 3.1); if (ko) play(m, "up", 9, 0, 0); else if (SLUNG.has(m.act)) { if (m.cap) { m.cap.tuck(); m.at = Math.max(m.at, 0.85); } else { m.slung = true; m.clip = "ease"; } } });
    const z0 = G.z + 2.6 + Math.ceil((L.length - 1) / 6) * 1.25; rest.forEach((m, q) => { const row = Math.floor(q / W0), c = (q % W0) - (W0 - 1) / 2; put(m, c * 1.12 + (row % 2) * 0.5 + (R() - 0.5) * 0.25, z0 + row * 1.15); m.act = won ? (R() < 0.6 ? "rally" : "cheer") : "look"; m.at = 0.3 + R() * 2.4; m.again = won; if (m.act !== "rally") { m.slung = true; m.clip = "ease"; } });
    for (const m of men) if (m.side === "enemy" && m.alive && m.deck) { if (won) m.gone = true; } else if (m.side === "enemy" && m.alive) { if (won) m.gone = true; else if (m.p.z < -8 && !m.fled) { m.act = "rally"; m.at = R() * 2; m.again = true; m.end = true; m.g.copy(m.p); m.v.set(0, 0, 0); m.yaw = Math.PI; m.clip = "idle"; } } };

  // ── time
  const LOOP = new Set(["run", "idle", "walk", "rest", "ease", "bidle", "brun"]), to = V(), Dm = V();
  const mind = (m, dt) => { const u = m.u, ad = m.deck;
    if (m.until > 0) { m.until -= dt; m.t += dt * (m.sp2 || 1); if (m.until <= 0 && m.alive && !m.end) m.clip = "idle"; } else m.t += dt * (m.rate || 1);
    if (!m.alive) { if (m.dead > 2.6) return; m.dead += dt; if (m.how) { if (m.how === 3) { const air = m.p.y > groundY(m.p.x, m.p.z) + 0.05; if (air || m.dead < 0.1) { m.lean -= dt * (4.5 + m.turn * 0.4); m.yaw += dt * m.turn; } else m.lean += (-1.5 - 6.283 * Math.round((m.lean + 1.5) / 6.283) * -1 - m.lean) * Math.min(1, dt * 14); } else { const to = m.how === 1 ? 1.5 : -1.5; m.fallV = (m.fallV || 0) + dt * 9 * Math.sign(to); m.lean += m.fallV * dt; if (Math.abs(m.lean) >= 1.5) { m.lean = to; m.fallV *= -0.22; } if (m.how === 2) m.yaw += dt * m.turn * Math.max(0, 1 - m.dead * 1.4); } } m.v.y -= 9 * dt; m.p.addScaledVector(m.v, dt); m.v.x *= Math.exp(-dt * 3); m.v.z *= Math.exp(-dt * 3); const y = groundY(m.p.x, m.p.z); if (m.p.y < y) { m.p.y = y; m.v.y = 0; } return; }
    if (m.end) { if (m.at != null) { m.at -= dt; if (m.at <= 0) { m.at = null; const d = m.act === "up" ? 2.4 : 3; play(m, m.act, d * (m.act === "up" ? 1 : 1), 0, 1); m.cyc = d; } } else if (m.until <= 0) { if (m.again) { m.at = 0.2 + R() * 1.4; } m.until = 0; if (!LOOP.has(m.clip)) { m.clip = m.slung || m.cap?.hung ? "ease" : "rest"; m.t = R() * 3; } } return; }
    if (ad) { if (m.until <= 0) m.clip = "bidle"; return; }
    let face = u.yaw;
    if (!m.fled) { if (u.mode === "melee" && u.foe) { // rank against rank, the lines bite into each other
        const f = u.f, L0 = u.line, w = u.w, K = u.K; let x = L0.x + (m.file - (w - 1) / 2) * K.gx * 1.06 + m.jx + (m.rank % 2 ? 0.45 : 0), z = L0.z + u.push * 1 - f * (0.62 + m.rank * 0.92) + m.jz + Math.sin(m.seed * 7 + T * 0.7) * 0.16; if (m.rank === 1) z += f * 0.42; m.g.set(x, 0, z); }
      else place(m); }
    to.copy(m.g).sub(m.p).setY(0); const d = to.length(), top = (m.fled ? 6.6 : u.sp) * m.sv * (d > 5 ? 1.12 : 1), hold = m.until > 0 && u.mode === "melee"; const want = hold ? 0 : Math.min(top, d * 3.4); if (d > 1e-3) to.multiplyScalar(want / d); m.v.lerp(to, 1 - Math.exp(-dt * 7)); m.v.y = 0; m.p.addScaledVector(m.v, dt); m.p.y = groundY(m.p.x, m.p.z); const sp = m.v.length();
    if (m.fled && d < 1) m.gone = true;
    if (sp > 1.1) face = Math.atan2(m.v.x, m.v.z); let a = face - m.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); m.yaw += a * (1 - Math.exp(-dt * 9));
    if (m.until <= 0) { const bow = u.role === "archer", c = sp > 2.7 ? (bow ? "brun" : "run") : sp > 0.45 ? "walk" : u.mode === "melee" ? "idle" : bow ? "bidle" : T < STAND ? "rest" : "idle"; if (c !== m.clip) { m.clip = c; m.t = R() * 3; } m.rate = c === "run" || c === "brun" ? cl(sp / 5.2, 0.7, 1.4) : c === "walk" ? cl(sp / 1.5, 0.6, 1.8) : 1;
      if (u.mode === "melee" && u.foe && m.rank < 2 && d < 1.3) { m.next -= dt; if (m.next <= 0) { m.next = 0.5 + R() * 1.5; const two = R() < 0.3; play(m, two ? "atk2" : "atk", two ? 1.0 : 0.85, two ? 0.4 : 0.08, 1.15 + R() * 0.25); const y = u.foe.men[Math.min(u.foe.men.length - 1, m.rank * u.foe.w + m.file)]; later(0.4, () => { if (fin || !m.alive) return; if (y?.alive && y.until <= 0.1 && !y.end) play(y, R() < 0.6 ? "block" : "hit", 0.5, 0.12, 1.2); if (m.p.distanceTo(cam.position) < 26) { Dm.set(Math.sin(m.yaw), 0, Math.cos(m.yaw)); if (R() < 0.4) spark(V(m.p.x + Dm.x * 0.6, m.p.y + 1.25, m.p.z + Dm.z * 0.6), Dm, 0.45, [3.8, 3.4, 2.8]); } if (R() < 0.12) sfx("block_" + (1 + Math.floor(R() * 2)), 0.3); }); } } } };
  /** the loops: loud where the camera is, and only while there is something to hear */
  let bedT = 0; const bed = { fight_loop: 0, march_loop: 0, drums_loop: 0 };
  const beds = () => { if (quiet || T - bedT < 0.2) return; bedT = T; let f = 0, mv = 0; for (const u of units) { if (!u.alive) continue; const k = cl(1.15 - u.c.distanceTo(cam.position) / 62, 0.12, 1); if (u.mode === "melee" && u.foe) f += k * 0.16; else if (u.goal.distanceTo(u.c) > 1) mv += k * 0.12; } bed.fight_loop = fin ? 0 : Math.min(1, f); bed.march_loop = fin ? 0 : Math.min(0.75, mv); bed.drums_loop = fin || T < 3 ? 0 : T >= TS ? 0.55 : 0.4; for (const [n, v] of Object.entries(bed)) o.on({ k: "bed", n, v }); };
  /** nobody stands inside anybody: living neighbours push each other aside */
  const grid = new Map(), elbows = (dt) => { grid.clear(); const k = Math.min(0.5, dt * 9); for (const m of men) { if (!m.alive || m.gone || m.deck) continue; const c = Math.floor(m.p.x * 1.4) * 4096 + Math.floor(m.p.z * 1.4); let l = grid.get(c); if (!l) grid.set(c, (l = [])); l.push(m); m.cell = c; }
    // stone is solid: the towers, and the wall beside the gate
    const stone = (m) => { for (const t of TOWERS) { const dx = m.p.x - t.x, dz = m.p.z - t.z, d = Math.hypot(dx, dz), r = t.r + 0.55; if (d < r) { m.p.x = t.x + (dx / (d || 1)) * r; m.p.z = t.z + (dz / (d || 1)) * r; } } if (m.p.z > 11.5 && Math.abs(m.p.x) > 2.9) m.p.z = 11.5; };
    for (const [c, l] of grid) for (const o of [0, 1, 4096, 4097, 4095]) { const l2 = o ? grid.get(c + o) : l; if (!l2) continue; for (let i = 0; i < l.length; i++) for (let j = o ? 0 : i + 1; j < l2.length; j++) { const a = l[i], b = l2[j], dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, d2 = dx * dx + dz * dz, w = a.side === b.side ? 0.56 : 0.68; if (d2 >= w * w) continue; const d = Math.sqrt(d2) || 0.01, q = ((w - d) / d) * k * 0.5, x = d2 ? dx * q : 0.02, z = d2 ? dz * q : 0.02; a.p.x -= x; a.p.z -= z; b.p.x += x; b.p.z += z; } } for (const m of men) if (m.alive && !m.gone && !m.deck && m.p.z > 3) stone(m); };
  const step = (dt) => { T += dt;
    once("horn", 0.2, () => sfx("horn", 0.8)); if (o.taunt) once("taunt", 0.5, () => title(o.taunt, `The ${o.enemy.name} commander`, true)); once("d1", 3.4, () => sfx("taiko", 0.7)); once("d2", 4.3, () => sfx("taiko", 0.8)); once("d3", 5.2, () => sfx("taiko", 0.9)); once("d4", 6.1, () => sfx("horn_boss", 0.5));
    for (const p of plan) { if (T < p.t0) break; once("w" + p.w, p.t0, () => begin(p)); }
    once("storm", TS, storm);
    for (const i of order) { if (T < start[i] + STEP * 0.5) break; if (!A[i].done) settle(i); }
    for (const u of units) { const d = to.copy(u.goal).sub(u.c).setY(0).length(); if (d > 0.02 && u.mode === "form") { const v = Math.min(u.sp, d * 2.5); u.c.addScaledVector(to, (v * dt) / d); const y = d > 6 && Math.abs(to.x) > Math.abs(to.z) * 0.8 && u.sp > 5 ? Math.atan2(to.x, to.z) : u.f > 0 ? 0 : Math.PI; let a = y - u.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); u.yaw += a * (1 - Math.exp(-dt * 3)); } else { let a = (u.f > 0 ? 0 : Math.PI) - u.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); u.yaw += a * (1 - Math.exp(-dt * 4)); }
      if (u.mode === "melee" && u.foe) { u.hot += dt; u.c.set(u.line.x, 0, u.line.z + u.push - u.f * (0.4 + (u.d * 0.92) / 2)); if (u.side === "ally") { const i = u.i, T1 = start[i] + STEP * 0.5, k = cl(1 - (T1 - T) / 7, 0, 1), win = o.slots[i].survived; u.push = u.foe.push = (u.done ? 0 : (win ? 1 : -1) * k * k * 2.2) + Math.sin(T * 0.9 + i) * 0.5; }
        const wins = u.side === "ally" ? o.slots[u.i].survived : !o.slots[u.i].survived, left = 1 - cl(u.hot / Math.max(2, u.span ||= Math.max(2, start[u.i] + STEP * 0.5 - T)), 0, 1) * (u.extra ? (u.side === "ally" ? 0.4 : 0.65) : wins ? 0.3 : 0.55); u.bleed = (u.bleed || 0) - dt; if (u.n > u.n0 * left && u.bleed <= 0) { u.bleed = 0.12 + R() * 0.2; const m = front(u); if (m) { fall(m, back(u), 0.7); if (R() < 0.3) sfx("slash_hit_" + (1 + Math.floor(R() * 2)), 0.35); } } } }
    if (Math.floor(T) !== Math.floor(T - dt) && T < TS) mingle();
    for (let i = lost.length - 1; i >= 0; i--) { const l = lost[i]; l.t += dt; l.y = 3.1 + Math.sin(Math.min(1, l.t * 3) * Math.PI) * 0.8 - Math.max(0, l.t - 1.6) * 1.3; if (l.t > 3.2) lost.splice(i, 1); }
    for (const m of men) if (!m.gone) mind(m, dt); if (!quiet && !fin) elbows(dt);
    if (T > END && !fin) ending(); if (T > END + FIN && !completed) { completed = true; o.on({ k: "done" }); }
    if (gateDown) for (const b of planks) { if (b.v.lengthSq() < 0.01) continue; b.v.y -= 12 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += b.w.x * dt; b.m.rotation.y += b.w.y * dt; b.m.rotation.z += b.w.z * dt; if (b.m.position.y < 0.12) { b.m.position.y = 0.12; b.v.set(b.v.x * 0.4, b.v.y < -3 ? 1.6 : 0, b.v.z * 0.4); b.w.multiplyScalar(0.35); if (Math.abs(b.v.y) < 0.1 && b.v.length() < 0.6) { b.v.set(0, 0, 0); b.m.rotation.set(Math.PI / 2, b.m.rotation.y, 0); } } }
    for (let i = waits.length - 1; i >= 0; i--) { waits[i].t -= dt; if (waits[i].t <= 0) { const w = waits.splice(i, 1)[0]; w.fn(); } }
    beds();
    hudT -= dt; if (hudT <= 0 && !quiet) { hudT = 0.3; o.on({ k: "units", list: A.map((u) => ({ i: u.i, role: u.role, left: u.alive ? u.n / u.n0 : 0, on: u.mode === "melee", done: !!u.done, capt: !!u.capt })), men: [A.reduce((n, u) => n + (u.alive ? u.n : 0), 0), E.reduce((n, u) => n + (u.alive ? u.n : 0), 0)] }); } };

  // ── camera: a list of shots; a new shot is a cut, and inside one the camera glides
  const cp = V(-8, 1.6, -16), look = V(0, 1.4, -20), tp = V(), tl = V(); let W = 1, H = 1, named = "";
  const pick = () => { // [name, ease, camera, target, field of view, men seen close]
    const narrow = cam.aspect < 1.1, z = narrow ? 1.3 : 1, k = (a, b) => cl((T - a) / (b - a), 0, 1), Cp = A[lead]?.capm;
    if (fin) { const q = T - END, L = men.filter((m) => m.end && m.side === "ally"), m = L.find((x) => x.cap && x.u.i === lead) || L[0]; if (!m) return ["void", 1.4, V(-16 + q * 0.3, 9, -30), V(0, 0.6, -4), 42];
      if (q < 2.6) return ["e0", 1.5, V(m.p.x + 0.7 - q * 0.16, m.p.y + 1.62, m.p.z - 2.25 * z), V(m.p.x, m.p.y + 1.36, m.p.z), 34];
      return ["e2", 0.8, V(-2.4 + (q - 2.6) * 0.3, G.y + 2.2 + (q - 2.6) * 0.85, G.z - 5.6 * z - (q - 2.6) * 1.1), V(0, 1.5 + (q - 2.6) * 0.1, G.z + 6), 46]; }
    if (watch != null && A[watch]) { const u = A[watch], l = alive(u), c = u.alive || !l.length ? u.c : l[0].p; return ["u" + watch, 3, V(c.x - 8 * z, 6.5 * z, c.z - 9 * z), V(c.x + 0.6, 1, c.z + 2), 42]; }
    if (T < STAND) { if (T < 2.4) { const u = A[0], q = sm(k(0, 2.4)); return ["s0", 3, V(-21 + 9 * q, 1.7, -20.4), V(-13 + 9 * q, 1.35, -25.4), 38]; } if (Cp && T < 3.9) return ["s1", 2.4, V(Cp.p.x + 0.95 - 0.35 * k(2.4, 3.9), Cp.p.y + 1.5, Cp.p.z + 1.9 * z), V(Cp.p.x - 0.1, Cp.p.y + 1.42, Cp.p.z), 34]; const a = Cp ? 3.9 : 2.4, q = sm(k(a, STAND)); return ["s2", 2, V(-20 + 7 * q, 9 + 11 * q, -58 * (narrow ? 1.12 : 1) + 2 * q), V(0, 0.5, -16 + 4 * q), 44]; }
    if (T >= TS) { const q = T - TS; if (!won) return ["st2", 1.6, V(-20 * z, 9, -22 - q), V(0, 1, -12 - q), 44]; if (q < 3.3) return ["st0", 1.4, V(-10 * z + q, 5.2 + q * 0.5, -9), V(0, 2.2, 9), 44]; return ["st1", 1.6, V(-5.6, 4.6 + (q - 3.3) * 0.4, 0.5 - (q - 3.3) * 0.8), V(-9.6, 6.4, 12), 44]; }
    const p = [...plan].reverse().find((q) => T >= q.t0) || plan[0], q = T - p.t0, F = p.F, mid = A[p.ids[Math.floor(p.ids.length / 2)]], wall = () => ["wall" + p.w, 1.4, V(10.6 - (q % 3) * 0.4, 13.7, 18), V(7.6, 5.2, F + 4), 50];
    if (q < 1.6) return ["h" + p.w, 1.8, V(-24 + q * 1.5, 12.5, F - 21), V(0, 0, F + 3), 44];
    if (q < 3.3) { const b = p.ids.map((i) => A[i]).find((u) => u.alive && u.role === "archer"); if (p.w === 1 || (p.w === 3 && !b)) return wall(); if (b) return ["low_a" + p.w, 2, V(b.c.x - 5.2, 1.8, b.c.z + 4.2 * z), V(b.c.x + 0.5, 1.4, b.c.z + 0.4), 42]; return ["low_c" + p.w, 5, V(mid.c.x - 5.6, 1.15, mid.c.z + 8.4), V(mid.c.x + 0.6, 1.25, mid.c.z), 44]; }
    if (q < p.lead + 0.5) return ["clash" + p.w, 2, V(-15 * z, 3, F - 5.5), V(0, 1, F + 0.6), 44];
    const i = p.ids.filter((x) => T >= start[x] - 0.55).pop() ?? p.ids[0], u = A[i], c = u.line || u.c; if (u.role === "bomber") return i === lastBomb ? ["gate", 1.4, V(-15 * z, 7, -8), V(0, 2.4, 8), 44] : ["bomb" + i, 1.6, V(c.x - 10 * z, 5, F - 7), V(c.x, 1, F + 2), 44];
    if (u.role === "archer") return p.ids.indexOf(i) % 2 ? wall() : ["high" + i, 1.4, V(-20, 11, F - 13), V(0, 0, F + 3), 44];
    const m = u.capm, v = i % 3; if (m?.alive && !m.fled && (u.capt || v === 0)) return ["cap" + i, 4, V(m.p.x - 2.9, m.p.y + 3.0, m.p.z - 2.3), V(m.p.x + 0.5, m.p.y + 1.0, m.p.z + 0.6), 40];
    if (v === 1) return ["top" + i, 1.4, V(c.x * 0.5 - 6, 15, F - 13), V(c.x * 0.6, 0, F + 1.5), 42]; return ["side" + i, 2.4, V(c.x - 7 * z, 3.4, c.z - 4.6), V(c.x + 1.2, 0.9, c.z + 0.4), 42]; };
  const camera = (raw) => { const s = pick(); tp.copy(s[2]); tl.copy(s[3]); const f = s[4] + (cam.aspect < 1.1 ? 12 : 0); if (shot !== s[0]) { shot = s[0]; cp.copy(tp); look.copy(tl); cam.fov = f; if (shot === "s1" && named !== shot) { const c = A[lead].capm.capt; named = shot; title(c.name, c.sub || "Captain", true); later(1.4, () => title(null)); } }
    const a = 1 - Math.exp(-raw * s[1]); cp.lerp(tp, a); look.lerp(tl, a); cam.fov += (f - cam.fov) * a; cam.updateProjectionMatrix(); shake *= Math.exp(-raw * 6); const t = performance.now() * 0.04; cam.position.set(cp.x + Math.sin(t * 1.3) * shake * 0.12, cp.y + Math.sin(t * 1.7) * shake * 0.12, cp.z); cam.position.y = Math.max(cam.position.y, groundY(cp.x, cp.z) + 0.6); cam.lookAt(look); face.position.copy(cam.position).add(V(-0.8, 1.1, 0)); face.intensity += ((/^(s0|s1|e0)/.test(shot) ? 4.5 : 0.5) - face.intensity) * a;
    /* the sun stands behind your side: whoever is seen from the front gets light from the camera */ const front = cam.position.z > look.z + 0.5; fill.position.copy(cam.position).sub(look).normalize().multiplyScalar(20).add(V(0, front ? 7 : 16, 0)); fill.intensity = front ? 2.3 : 1;
    if (sun) { const far = cam.position.distanceTo(look), r = far > 22 ? 42 : /^(s1|e0)/.test(shot) ? 15 : 30, c = sun.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.far = 120; c.updateProjectionMatrix(); } } };

  // ── the picture
  const Mx = new THREE.Matrix4(), S = new THREE.Matrix4(), S2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Up = V(0, 1, 0), Sc = V(), Z = new THREE.Matrix4(), a1 = V(), a2 = V(), a3 = V(), O0 = V(); let drawT = performance.now();
  const draw = () => { const n0 = performance.now(), ddt = Math.min(0.05, (n0 - drawT) / 1000); drawT = n0; for (const g of Object.values(gear)) g.count = 0; const add = (m, mat) => { if (m.count < m.instanceMatrix.count) m.setMatrixAt(m.count++, mat); };
    for (const s of ["ally", "enemy"]) for (const a of army[s]) a.begin(); const eye = cam.position, high = eye.y - 0 > 8;
    const vis = []; for (const m of men) { if (m.gone) { if (m.cap) m.cap.root.visible = false; continue; } m.q = Math.hypot(m.p.x - eye.x, m.p.y + 1 - eye.y, m.p.z - eye.z); if (m.cap) { m.cap.root.visible = m.q > 1; m.cap.pose(m.clip, m.t, ddt, m.p, m.yaw, m.k); } if (m.q < 2.3 && !m.end && !m.cap) continue; vis.push(m); } vis.sort((a, b) => a.q - b.q);
    for (const m of vis) { const pair = army[m.side], a = m.q < 24 && pair[0].n < NEAR ? pair[0] : pair[1], u = m.u; if (!m.cap) { Mx.compose(m.p, Q.setFromAxisAngle(Up, m.yaw), Sc.setScalar(m.k)); if (!m.alive && m.how) { const flat = Math.abs(Math.sin(m.lean)); Mx.multiply(Z.makeTranslation(0, 0.16 * flat, 0)).multiply(Z.makeRotationX(m.lean)); } a.put(Mx, m.clip, m.t, m.alive ? 0 : -cl(m.dead * 1.5 - 0.3, 0, 0.9), m.seed); } if (!m.alive || m.q > 75) continue;
      const strap = (bone, off, m2, extra) => { if (m.cap) m.cap.strap(bone, off, S); else { a.strap(bone, m.clip, m.t, off, S); S.premultiply(Mx); } if (extra) S.multiply(extra); if (m2) add(m2, S); return S; };
      if (u.role === "guard" && !m.cap) strap("LeftForeArm", a1.set(0.14, 0.07, 0), m.side === "ally" ? gear.shieldA : gear.shieldE);
      const busy = m.slung || (m.cap && (m.cap.hung || m.cap.put != null)); if (u.role === "carrier" && !busy) strap("Spine2", a1.set(0, 0, -0.24), m.gold ? gear.gold : gear.sack, m.gold ? Z.makeScale(1.4, 1.4, 1.4) : Z.makeScale(0.9, 0.9, 0.9)); if (u.role === "bomber" && !busy) strap("Spine2", a1.set(0, 0.02, -0.27), gear.keg);
      if (u.role === "archer" && !(m.end && m.clip !== "bidle" && !LOOP.has(m.clip))) { // the bow in the left hand, pointing where he aims
        a1.setFromMatrixPosition(strap("LeftHandMiddle1", O0)); a2.setFromMatrixPosition(strap("RightHandIndex1", O0)); const f = a3.copy(a1).sub(a2).normalize(), dx = Math.sin(m.yaw), dz = Math.cos(m.yaw); if (m.clip !== "aim" && m.clip !== "loose") f.set(dx, -0.5, dz).normalize(); else if (f.x * dx + f.z * dz < 0.3) f.set(dx, 0.35, dz).normalize(); const up = V(0, 1, 0).addScaledVector(f, -f.y).normalize(), y = f.clone().negate(); S.makeBasis(up, y, V().crossVectors(up, y)).setPosition(a1); add(gear.bow, S); }
      if (u.men && m.rank === 0 && m.file === 0 && u.alive && !m.end) { strap("Spine2", a1.set(0.1, 0.75, -0.2), gear.pole); strap("Spine2", a1.set(0.42, 1.3, -0.2), m.side === "ally" ? gear.clothA : gear.clothE); } }
    // the unit flags: not in close-ups
    flags.begin(); if (!fin && !/^(s0|s1|low|st1|wall)/.test(shot || "")) for (const u of units) { if (!u.alive ) continue; const c = u.c; flags.put(c.x, groundY(c.x, c.z) + 3.1, c.z, u.role, u.side === "enemy", u.n / u.n0, watch === u.i && u.side === "ally"); } if (!fin && !/^(wall|st1)/.test(shot || "")) for (const l of lost) flags.put(l.x, groundY(l.x, l.z) + l.y, l.z, "lost", l.e, cl(3.2 - l.t, 0, 1), false); flags.end(cam);
    for (const s of ["ally", "enemy"]) for (const a of army[s]) a.end(); for (const g of Object.values(gear)) g.instanceMatrix.needsUpdate = true; comp.render(); };
  const size = (w, h) => { W = w; H = h; const pr = Math.min(devicePixelRatio || 1, low ? 1.4 : 1.6); ren.setPixelRatio(pr); ren.setSize(w, h, false); comp.setPixelRatio(pr); comp.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  const update = (ms) => { const raw = Math.max(0, Math.min(0.05, ms / 1000)); /* the first frame can be stamped before the clock was read */ let left = raw; if (slowT > 0) { slowT -= raw; left *= slow; } const f = left; while (left > 1e-5) { const d = Math.min(0.034, left); step(d); left -= d; } world.update(f, look); sparks.update(f); smoke.update(f); rings.update(f); arrows.update(f, (p) => { if (R() < 0.25) dust(p, 1, 0.4); }); blast.intensity *= Math.exp(-raw * 9); camera(raw); cam.updateMatrixWorld(); wx.update(f, cam, look); if (wx.cur.bolts && R() < f * 0.16) { U.flash.value = 0.35 + R() * 0.6; sfx("thunder_1", 0.35, 0.8); } if (!fin) walk(f); };
  // ── footsteps of whoever is near: read from the feet, so sound and print come where and when a foot lands
  const foot = V(), toe = V(), FM = new THREE.Matrix4(), FEET = ["Left", "Right"], FOOT = {}; let tramp = 0;
  const walk = (dt) => { let n = 0; for (const m of men) { if (m.gone || !m.alive || m.deck || m.v.lengthSq() < 0.25 || n > 22) continue; if (m.p.distanceTo(cam.position) > 13) continue; n++; m.ft ||= [{ up: 0, at: 0 }, { up: 0, at: 0 }]; const a = army[m.side][0]; if (!m.cap) FM.compose(m.p, Q.setFromAxisAngle(Up, m.yaw), Sc.setScalar(m.k)); FEET.forEach((s, q) => { const x = m.ft[q], get = (b, out) => { if (m.cap) m.cap.strap(b, O0, S); else { a.strap(b, m.clip, m.t, O0, S); S.premultiply(FM); } return out.setFromMatrixPosition(S); }; get(s + "Foot", foot); const key = m.side + (m.cap ? "c" + m.u.i : ""), hf = (FOOT[key] ||= m.cap ? V().setFromMatrixPosition(m.cap.binds.mixamorig_LeftFoot).y : Math.min(...FEET.map((g) => { a.strap(g + "Foot", "idle", 0.2, O0, S); return S.elements[13]; }))), h = foot.y - m.p.y - hf * m.k; x.at += dt; if (h > 0.085) { x.up = 1; return; } if (!x.up || h > 0.04 || x.at < 0.13) return; x.up = 0; x.at = 0; get(s + "ToeBase", toe); steps.step({ root: { position: m.p }, vel: m.v, scale: m.k, mud: 0 }, foot, toe, q ? -1 : 1, cam.position, { hero: !!m.cap }); }); }
    tramp -= dt; if (tramp <= 0) { tramp = 0.11; const u = units.filter((x) => x.alive && x.goal.distanceTo(x.c) > 1); for (const x of u) if (R() < 0.5) dust(V(x.c.x + (R() - 0.5) * 5, groundY(x.c.x, x.c.z), x.c.z + (R() - 0.5) * 3), 1, 0.9); } };
  /** straight to the ending: everything still happens, unseen */
  const skip = () => { if (fin) return; quiet = mute = true; let g = 0; while (T < END + 0.02 && g++ < 6000) step(0.034); quiet = mute = false; slowT = 0; };
  hud({ phase: "MARCH", current: 0 });
  return { dbg: { scene, men, units, THREE }, size, update, draw, skip, /** follow one of your blocks; null = the film */ watch: (i) => { watch = i; }, times: { END, FIN, TS, plan: plan.map((p) => [p.w, p.t0, p.fight, p.end]) }, sky: () => SKIES[wx.id].n, info: () => ({ T, shot, sky: wx.id, calls: ren.info.render.calls, tris: ren.info.render.triangles, homeN, men: men.length, ally: A.map((u) => u.alive), fov: cam.fov }), dispose() { men.forEach((m) => m.cap?.dispose()); for (const s of ["ally", "enemy"]) army[s].forEach((a) => a.dispose()); scene.traverse((m) => { if (m.isMesh || m.isInstancedMesh) { m.geometry?.dispose?.(); for (const x of [].concat(m.material || [])) { for (const k of ["map", "normalMap", "roughnessMap"]) x[k]?.dispose?.(); x.dispose?.(); } } }); comp.dispose?.(); ren.dispose(); ren.forceContextLoss?.(); } };
}
