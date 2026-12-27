// @ts-nocheck
// components/Raid3D/battle.ts — The Raid as a real field battle: your 20 ants against theirs, in front of their fortress.
// A replay: every outcome comes in with the slots (slots[i].survived). Nothing here changes a result.
// Told like a film: the two lines face each other, then your ants go in waves by what they are — scouts, bombers,
// soldiers, and last the guards round the carriers. The odds, the order in the report and the prize are untouched.
// One axis runs from your side (-z) to their gate (+z); the camera watches from the flank (-x).
// The castle, the weather and the footsteps are The Siege's own (SiegeWar/castle.ts, weather.ts, steps.ts).
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { loader, normSword, slim } from "../SiegeWar/rig";
import { makeArm } from "../SiegeWar/arms";
import { buildWorld, groundY, U } from "../SiegeWar/world";
import { castleTex } from "../SiegeWar/castle";
import { Weather, roll, wetSnow } from "../SiegeWar/weather";
import { Steps } from "../SiegeWar/steps";
import { SKIES } from "../SiegeWar/stage";
import { SIGNS } from "../../lib/raidRules";
import { Particles, Rings } from "../SiegeWar/fx";
import { CHAMPS } from "../SiegeWar/kits";
import { Army, SLUNG } from "./army";
import { Captain } from "./captain";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), cl = (v, a, b) => Math.max(a, Math.min(b, v));
const cache = new Map(); const load = (u) => { if (!cache.has(u)) { const p = loader.loadAsync(u); p.catch(() => cache.delete(u)); cache.set(u, p); } return cache.get(u); };
const armyUrl = (f) => (CHAMPS[f] ? `/raid3d/army_${f}.glb` : "/siege-war/m/grunt_near.glb");
/** a brought Rebel: the light copy the Playground makes; the full one from Universe if that fails. Never holds up the raid. */
const rebelBody = async (c) => { for (const u of [c.url, c.raw].filter(Boolean)) { try { const g = await Promise.race([load(u), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 16000))]); let ok = false; g.scene.traverse((o) => { if (o.isBone && /^mixamorig_?Hips$/.test(o.name)) ok = true; }); if (ok) return g; } catch (e) { console.warn("raid captain", c.name, e?.message); } } return null; };
export const captainUrl = (f) => (CHAMPS[f] ? `/siege-war/m/champ_${f}.glb` : null);
let stones = null; const isLow = () => matchMedia("(pointer:coarse)").matches || innerWidth < 760;
const stoneTex = () => (stones ||= castleTex(isLow()).catch((e) => { stones = null; throw e; }));
/** also = the bodies of whoever leads: he must never miss his own raid because his file was still on the way */
export const preloadRaid = (f, also = []) => Promise.all([...also.map((u) => load(u).catch(() => null)), stoneTex(), load("/raid3d/army_clips.glb"), load("/siege-war/m/stormbringer_blade_drawn.glb"), load(armyUrl(f))]);

const GZ = 2.75, GATE = 8.2 + GZ, // GZ: how much further back the stone castle's gate stands than the first fortress's
  SPEED = { scout: 8.4, soldier: 7, carrier: 7.2, guard: 6.2, bomber: 6.6 }, SIZE = { scout: 0.94, soldier: 1, carrier: 1, guard: 1.09, bomber: 1 };

/** the wall flies the colours of whoever you are raiding */
async function banner(f) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 640; const g = c.getContext("2d");
  g.fillStyle = "#17141a"; g.fillRect(0, 0, 256, 640); g.strokeStyle = "#b28a45"; g.lineWidth = 7; g.strokeRect(12, 5, 232, 622); g.fillStyle = f.colors.primary; g.fillRect(40, 70, 176, 15); g.fillRect(40, 540, 176, 15);
  await new Promise((done) => { const im = new Image(); im.onload = () => { g.save(); g.beginPath(); g.arc(128, 300, 88, 0, 7); g.clip(); const k = 176 / Math.min(im.width, im.height); g.drawImage(im, 128 - (im.width * k) / 2, 300 - (im.height * k) / 2, im.width * k, im.height * k); g.restore(); done(); }; im.onerror = () => done(); setTimeout(done, 4000); im.src = `/factions/${f.id}-symbol.${f.id === "bushi" ? "jpg" : "PNG"}`; });
  return new THREE.CanvasTexture(c);
}

/** @param o slots, faction, enemy, stepMs, on(event) — events: hud, feed, unit, done, sfx */
export async function createBattle(canvas, o) {
  const low = isLow();
  const [clips, swd, ga, ge, sym, own, tex, blades, ...bodies] = await Promise.all([load("/raid3d/army_clips.glb"), load("/siege-war/m/stormbringer_blade_drawn.glb"), load(armyUrl(o.faction.id)), load(armyUrl(o.enemy.id)), banner(o.enemy), banner(o.faction), stoneTex(), Promise.all((o.captains || []).map((c) => (c.weapon ? load(`/siege-war/m/${c.weapon}_drawn.glb`).catch(() => null) : null))), ...(o.captains || []).map(rebelBody)]);
  const ren = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.25;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.1, 900); sym.colorSpace = own.colorSpace = THREE.SRGBColorSpace;
  const world = buildWorld(scene, ren, low, sym, tex);
  const fill = new THREE.DirectionalLight(0xffd9b0, 1.1); fill.position.set(-14, 9, -5); scene.add(fill);
  const comp = new EffectComposer(ren, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: low ? 2 : 4 })); comp.addPass(new RenderPass(scene, cam)); /* one bad pixel would be blown up into a flash of the whole screen by the glow */ comp.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: "varying vec2 u;uniform sampler2D tDiffuse;void main(){vec4 c=texture2D(tDiffuse,u);bvec3 ok=greaterThanEqual(c.rgb,vec3(0.));gl_FragColor=vec4(ok.r&&ok.g&&ok.b?min(c.rgb,vec3(9.)):vec3(0.),1.);}" })); const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 1.5); comp.addPass(bloom); comp.addPass(new OutputPass());
  const sparks = new Particles(scene, low ? 500 : 1100, true), smoke = new Particles(scene, low ? 160 : 380, false), rings = new Rings(scene, 8);
  const face = new THREE.PointLight(0xffd8b0, 0, 9, 1.4); scene.add(face); const blast = new THREE.PointLight(0xff8a3c, 0, 16, 1.6); scene.add(blast);
  scene.traverse((m) => { if (m.geometry?.parameters?.width === 320) m.material.roughness = 1.5; /* the camera looks into the low sun here: less glare on the mud */ for (const x of [m.material].flat()) if (x) wetSnow(x, low, m.geometry?.parameters?.width === 320); });
  let mute = false; const wx = new Weather(scene, world, { bed: (n, v) => o.on({ k: "bed", n, v }) }, low); wx.set(SKIES[o.sky] ? o.sky : roll());
  const steps = new Steps(scene, { step: (G, v, pan, rate) => { if (!mute) o.on({ k: "step", G, v, pan, rate }); } }, smoke, sparks, low);
  const R = Math.random, sword = normSword(swd, 1.0).geometry, N = o.slots.length;
  const cA = new THREE.Color(o.faction.colors.primary), cE = new THREE.Color(o.enemy.colors.primary);
  const armyOf = (g, f, c, n) => new Army(scene, { scene: g.scene }, clips.animations, sword, n, { tint: CHAMPS[f.id] ? null : c, side: c, shadow: !low });
  const same = ga === ge; if (same) ge.scene = ga.scene; // a mirror match shares one model; the rim light tells the sides apart
  const army = { ally: armyOf(ga, o.faction, cA, N), enemy: armyOf(ge, o.enemy, cE, N) };

  // gear, strapped to bones: a guard's shield, a carrier's sack (full once the loot is in it), a bomber's keg
  const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = !low; m.frustumCulled = false; m.count = 0; scene.add(m); return m; };
  const std = (color, r = 0.75, m = 0.05, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, ...extra });
  const shieldG = new THREE.CylinderGeometry(0.3, 0.27, 0.05, 20), bossG = new THREE.SphereGeometry(0.085, 14, 8), sackG = new THREE.SphereGeometry(0.2, 14, 10); { const p = sackG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * (1 - Math.max(0, y) * 2.6), y * 1.25, p.getZ(i) * (1 - Math.max(0, y) * 2.6)); } sackG.computeVertexNormals(); }
  const kegG = new THREE.CylinderGeometry(0.13, 0.13, 0.34, 14); { const p = kegG.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.0 * i; p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); } }
  const gear = { shieldA: inst(shieldG, std(cA.clone().multiplyScalar(0.55), 0.5, 0.3), N), shieldE: inst(shieldG, std(cE.clone().multiplyScalar(0.55), 0.5, 0.3), N), boss: inst(bossG, std("#c9a45a", 0.35, 0.7), N * 2), sack: inst(sackG, std("#8a6a3e", 0.9), N * 2), gold: inst(sackG, std("#ffc84a", 0.4, 0.4, { emissive: new THREE.Color("#ff9a1a"), emissiveIntensity: 0.22 }), N), keg: inst(kegG, std("#6b3b1c", 0.8), N * 2) };
  const flying = []; // kegs in the air

  // the scouts' signal fire, the torch they carry, the captains' back banners, the gate that comes down
  const fireBowl = new THREE.Group(); { const wood = std("#3a2414", 0.9); for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.5, 6), wood); const a = (i / 3) * 6.283; l.position.set(Math.cos(a) * 0.26, 0.68, Math.sin(a) * 0.26); l.rotation.set(-Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3); l.castShadow = !low; fireBowl.add(l); } const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.2, 0.3, 14), std("#2b2c30", 0.5, 0.7)); bowl.position.y = 1.35; bowl.castShadow = !low; fireBowl.add(bowl); }
  const FIRE = V(-3.4, 0, -7.6); fireBowl.position.copy(FIRE).setY(groundY(FIRE.x, FIRE.z)); scene.add(fireBowl); const fireL = new THREE.PointLight(0xff8a3c, 0, 13, 1.7); fireL.position.set(FIRE.x, 2.3, FIRE.z); scene.add(fireL); let lit = 0;
  const torchG = new THREE.CylinderGeometry(0.02, 0.026, 0.6, 7), planeG = new THREE.PlaneGeometry(0.3, 0.72), poleG = new THREE.CylinderGeometry(0.012, 0.012, 1.4, 6);
  gear.torch = inst(torchG, std("#4a2f1a", 0.9), N); gear.flag = inst(planeG, new THREE.MeshStandardMaterial({ map: own, side: THREE.DoubleSide, roughness: 0.85 }), 8); gear.pole = inst(poleG, std("#1d1510", 0.8), 8);
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(7, 8), new THREE.ShaderMaterial({ vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec2 u;void main(){float g=exp(-length((u-vec2(.5,.06))*vec2(1.5,2.3))*2.4);gl_FragColor=vec4(vec3(1.5,.55,.14)*g*.8+vec3(.012,.01,.012),1.);}" })); inside.rotation.y = Math.PI; inside.position.set(0, 4, 12.57); inside.visible = false; scene.add(inside);
  const planks = Array.from({ length: low ? 18 : 34 }, (_, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.28 + (i % 3) * 0.14, 1.3 + (i % 4) * 0.55, 0.1), world.woodM); m.visible = false; m.castShadow = !low; scene.add(m); return { m, v: V(), w: V(), t: 0 }; });
  const hoard = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), gear.gold.material, 26); { const q = new THREE.Matrix4(); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * 1.5; q.makeTranslation(Math.cos(a) * r, 0.12 + (1.5 - r) * 0.34 * ((i % 3) / 2), 9.1 + GZ + Math.sin(a) * r * 0.3); hoard.setMatrixAt(i, q); } } hoard.visible = false; scene.add(hoard);
  let gateDown = 0; { const q = new THREE.Matrix4(), at = V(); for (let i = 0; i < world.rocks.count; i++) { world.rocks.getMatrixAt(i, q); at.setFromMatrixPosition(q); if (Math.abs(at.x) < 10.5 && at.z > -26) world.rocks.setMatrixAt(i, q.makeScale(0, 0, 0)); } world.rocks.instanceMatrix.needsUpdate = true; } // the way to the gate is clear

  const waits = []; const setTimeout0 = (t, fn) => waits.push({ t, fn });
  // ── the two armies
  const WAVES = [{ k: "scout", roles: ["scout"], lead: 2.1, gap: 0.8, cap: 5.2, tail: 1.3 }, { k: "bomber", roles: ["bomber"], lead: 2.3, gap: 0.95, cap: 5.5, tail: 1.9 }, { k: "soldier", roles: ["soldier"], lead: 2.9, gap: 0.85, cap: 10.5, tail: 0.7 }, { k: "run", roles: ["guard", "carrier"], lead: 2.7, gap: 0.78, cap: 10, tail: 2.6 }];
  const TITLE = { scout: ["The scouts", "Light the signal"], bomber: ["The bombers", "Bring down the gate"], soldier: ["The soldiers", "Charge"], run: ["The guards and the carriers", "Shield wall. Get the loot home"] };
  const waveOf = (r) => WAVES.findIndex((w) => w.roles.includes(r)); const STEP = 1.15, STAND = 5.0, FIN = 8.6;
  const start = new Array(N); let tt = STAND; const plan = [];
  WAVES.forEach((w, k) => { const ids = o.slots.map((s, i) => i).filter((i) => waveOf(o.slots[i].role) === k); if (!ids.length) return; if (w.k === "run") ids.sort((a, b) => (o.slots[a].role === "carrier" ? 1 : 0) * 0.6 + a / 100 - (o.slots[b].role === "carrier" ? 1 : 0) * 0.6 - b / 100); const gap = Math.min(w.gap, w.cap / ids.length); const p = { ...w, i: k, t0: tt, ids, fight: tt + w.lead }; ids.forEach((id, q) => { start[id] = p.fight + q * gap; }); p.end = p.fight + (ids.length - 1) * gap + STEP; p.t1 = p.end + w.tail; tt = p.t1; plan.push(p); });
  const END = tt; const order = o.slots.map((_, i) => i).sort((a, b) => start[a] - start[b]);
  const eRoles = o.slots.map((s) => (s.role === "scout" ? "scout" : s.role === "guard" || s.role === "carrier" ? (R() < 0.5 ? "guard" : "soldier") : R() < 0.35 ? "guard" : "soldier"));
  const inWave = (i) => { const p = plan.find((q) => q.ids.includes(i)); return [p, p.ids.indexOf(i), p.ids.length]; };
  // where they stand before it starts, and where each one's fight is
  const caps = (o.captains || []).map((c, q) => ({ ...c, body: bodies[q] })).filter((c) => c.body && o.slots[c.i]); const lead = caps[0]?.i ?? -1;
  const stand = (i) => { const [p, q, n] = inWave(i), u = n > 1 ? q / (n - 1) - 0.5 : 0, j = (i * 7 % 5) * 0.09; if (i === lead) return V(0, 0, -17.6); if (p.k === "soldier") return V(u * Math.min(15, n * 1.7), 0, -20 - j); if (p.k === "scout") return V((q % 2 ? 1 : -1) * (6.2 + Math.floor(q / 2) * 1.3), 0, -18.8 - j - Math.floor(q / 2) * 0.6); if (p.k === "bomber") return V((u < 0 || (n % 2 && !u) ? -1 : 1) * 2.1 + u * Math.min(8, n * 2.2), 0, -18.7 - j); return V(u * Math.min(14, n * 1.55), 0, -24.3 - j - (o.slots[i].role === "carrier" ? 1.3 : 0)); };
  const spot = (i) => { const [p, q, n] = inWave(i), u = n > 1 ? q / (n - 1) - 0.5 : 0; const s = Math.sin(i * 2.4); if (p.k === "scout") return V(u * Math.min(9, n * 2.4) + 0.4, 0, -4.6 + s * 0.9); if (p.k === "bomber") return V(u * Math.min(9, n * 2.6), 0, 6.2); if (p.k === "soldier") return V(u * Math.min(15, n * 1.9), 0, -2.6 + s * 1.5); return o.slots[i].role === "guard" ? V((q % 2 ? 1 : -1) * (2.6 + (q % 3) * 0.7), 0, 3.4 + s * 1.2) : V((q % 2 ? 1 : -1) * (0.7 + (q % 3) * 0.45), 0, 5.2 + s * 0.9); };
  const estand = (i) => { const [p, q, n] = inWave(i), u = n > 1 ? q / (n - 1) - 0.5 : 0; if (p.k === "scout") return V(u * Math.min(9, n * 2.4) + 0.4, 0, -3.4 + (i % 3) * 0.5); if (p.k === "soldier") return V(u * Math.min(15, n * 1.9), 0, 2.6 + (i % 2) * 0.5); if (p.k === "bomber") return V(u * Math.min(9, n * 2.6), 0, 6.8); return V((q % 2 ? 1 : -1) * (2.0 + (q >> 1) * 0.95), 0, 7.6 - (q % 3) * 0.5); };
  const mk = (side, role, i) => { const ally = side === "ally", home = ally ? stand(i) : estand(i); return { side, role, i, home, p: home.clone(), v: V(), yaw: ally ? 0 : Math.PI, clip: i % 3 === 1 ? "idle" : "rest", t: R() * 9, until: 0, alive: true, dead: 0, foe: null, next: 0, seed: R() * 10, k: SIZE[role] * (0.97 + R() * 0.07), gone: false, go: false, wave: inWave(i)[0], settled: !ally, gold: false, sp: SPEED[role] * (0.93 + R() * 0.14) }; };
  const A = o.slots.map((s, i) => mk("ally", s.role, i)), E = eRoles.map((r, i) => mk("enemy", r, i)), all = [...A, ...E];
  const steel = (m) => { m = m.clone(); m.material = m.material.clone(); Object.assign(m.material, { metalness: 0.75, roughness: 0.26, envMapIntensity: 1.5 }); return m; };
  for (const c of caps) { const u = A[c.i]; const q = (o.captains || []).findIndex((x) => x.i === c.i), sw = c.weapon && blades[q] ? steel(slim(normSword(blades[q], 1.12))) : CHAMPS[c.faction || o.faction.id] ? makeArm(CHAMPS[c.faction || o.faction.id].s) : steel(normSword(swd, 1.05)); if (!sw.userData.len) sw.userData = { len: 1.12, base: 0.2 }; u.cap = new Captain(scene, c.body, clips.animations, sw, !low, u.role === "guard" || u.role === "scout"); u.capt = c; u.k = SIZE[u.role]; }
  A.forEach((u, i) => { u.mate = E[i]; E[i].mate = u; u.spot = E[i].spot = spot(i); });
  (o.captains || []).forEach((c, q) => { if (!bodies[q]) setTimeout0(3, () => feed(`${c.name} could not reach the field in time`, "bad")); });
  const act = o.slots.map(() => ({ on: false, wind: false, hit: false, done: false, foe: null }));

  // ── helpers
  let T = 0, stop = 0, slow = 1, slowT = 0, shake = 0, fin = false, completed = false, homeN = 0, doneN = 0, quiet = false, shot = null; const fired = new Set();
  const once = (k, t, fn) => { if (T >= t && !fired.has(k)) { fired.add(k); fn(); } };
  const label = (u) => (u.capt ? u.capt.name : `${o.faction.roles[u.role]?.label || u.role} #${u.i + 1}`), elabel = (u) => `${o.enemy.name} ${o.enemy.roles[u.role]?.label || u.role}`;
  const sfx = (n, v = 1, r = 1) => { if (!quiet) o.on({ k: "sfx", n, v, r }); }, feed = (text, tone) => { if (!quiet) o.on({ k: "feed", text, tone }); }, title = (text, sub, who) => { if (!quiet) o.on({ k: "title", text, sub, who: !!who }); };
  const hud = (x = {}) => o.on({ k: "hud", ally: A.filter((u) => u.alive).length, enemy: E.filter((u) => u.alive).length, home: homeN, ...x });
  const slowmo = (k, sec) => { if (!quiet) { slow = k; slowT = sec; } };
  const play = (u, clip, sec = 0, from = 0, sp = 1) => { u.clip = clip; u.t = from; u.until = sec; u.sp2 = sp; };
  const spark = (p, d, k = 1, c = [4, 2.4, 1]) => { if (quiet || p.distanceTo(cam.position) < 3) return; for (let i = 0; i < 12 * k; i++) { const s = 2 + R() * 7 * k; sparks.emit(p.x, p.y, p.z, d.x * s + (R() - 0.5) * 5, R() * 5 * k, d.z * s + (R() - 0.5) * 5, ...c, 1, 0.026 + R() * 0.028, 0.2 + R() * 0.35, { st: 0.026, gr: 13, dr: 1.6 }); } sparks.emit(p.x, p.y, p.z, 0, 0, 0, c[0] * 0.8, c[1] * 0.8, c[2], 0.8, 0.7 * k, 0.1); };
  const dust = (p, n, s = 1) => { if (quiet) return; for (let i = 0; i < n; i++) { const a = R() * 6.28, v = (1.2 + R() * 2.4) * s; smoke.emit(p.x, p.y + 0.12, p.z, Math.cos(a) * v, 0.4 + R() * 0.8 * s, Math.sin(a) * v, 0.17, 0.13, 0.11, 0.4, 0.45 * s, 0.7 + R() * 0.6, { dr: 2.6, grow: 1.4 * s }); } };
  const pay = (u, d, pow = 1) => { // cut down
    if (!u.alive) return; u.alive = false; if (u.foe) { u.foe.foe = null; u.foe = null; } play(u, "die", 99, 0.22, 1.15); u.v.copy(d).multiplyScalar(3.4 * pow).setY(1.5 * pow); u.yaw = Math.atan2(-d.x, -d.z); u.dead = 0.001; dust(u.p, 6);
    const c = u.side === "ally" ? cA : cE; if (!quiet) for (let i = 0; i < 12; i++) sparks.emit(u.p.x, u.p.y + 0.6 + R(), u.p.z, (R() - 0.5) * 3, 1 + R() * 3, (R() - 0.5) * 3, c.r * 3 + 0.4, c.g * 3 + 0.4, c.b * 3 + 0.4, 0.9, 0.03 + R() * 0.03, 0.5 + R() * 0.6, { dr: 1, gr: 2 });
    sfx("body_fall_1", 0.5);
  };
  const boom = (p, k = 1) => { if (quiet) return; sfx("explosion_1", 0.85 * k); rings.fire(p, 5.5 * k, [3.6, 1.4, 0.4], 0.55); dust(p, 20, 1.7 * k); blast.position.copy(p).setY(p.y + 1.4); blast.intensity = 90 * k; shake = Math.max(shake, 0.75 * k);
    for (let i = 0; i < 60 * k; i++) { const a = R() * 6.28, s = 3 + R() * 11; sparks.emit(p.x, p.y + 0.3, p.z, Math.cos(a) * s, 3 + R() * 8, Math.sin(a) * s, 4.4, 1.5, 0.3, 1, 0.04 + R() * 0.05, 0.5 + R() * 0.8, { st: 0.02, gr: 11, dr: 0.9 }); }
    for (let i = 0; i < 9 * k; i++) sparks.emit(p.x + (R() - 0.5) * k, p.y + 0.6 + R() * k, p.z + (R() - 0.5), (R() - 0.5) * 3, 1 + R() * 3, (R() - 0.5) * 3, 3.2, 1.05, 0.2, 0.9, 1.3, 0.25 + R() * 0.25, { grow: 3 }); };
  const openGate = () => { if (gateDown) return; gateDown = 0.001; world.gate.forEach((m) => (m.visible = false)); inside.visible = hoard.visible = true; const c = V(0, 1.6, 9.0 + GZ); boom(c, 1.6); if (!quiet) for (let q = 0; q < 3; q++) setTimeout0(0.08 + q * 0.09, () => boom(V((q - 1) * 1.6, 1 + q, 8.8 + GZ), 0.8)); slowmo(0.35, 0.8); feed("The gate is down!", "boom");
    planks.forEach((b, i) => { b.m.visible = true; b.m.position.set((R() - 0.5) * 4.4, 0.8 + R() * 5, 9 + GZ); b.m.rotation.set(R() * 3, R() * 3, R() * 3); b.v.set((R() - 0.5) * 9, 2 + R() * 6, -4 - R() * 8); b.w.set((R() - 0.5) * 9, (R() - 0.5) * 9, (R() - 0.5) * 9); b.t = 0; if (quiet) { b.m.position.set((R() - 0.5) * 9, 0.1, 8.2 + GZ - R() * 4); b.v.set(0, 0, 0); b.w.set(0, 0, 0); } }); };
  const dirTo = (a, b) => { const d = V(b.p.x - a.p.x, 0, b.p.z - a.p.z); const l = d.length() || 1; return d.multiplyScalar(1 / l); };
  const nearest = (u, list, ok) => { let b = null, bd = 1e9; for (const x of list) if (x.alive && !x.gone && (!ok || ok(x))) { const d = x.p.distanceTo(u.p); if (d < bd) { bd = d; b = x; } } return b; };
  const pair = (a, b, at) => { if (a.foe && a.foe !== b) a.foe.foe = null; if (b.foe && b.foe !== a) b.foe.foe = null; a.foe = b; b.foe = a; if (at !== undefined) a.spot = b.spot = at || a.p.clone().add(b.p).multiplyScalar(0.5); };
  const between = (a, b) => a.p.clone().add(b.p).multiplyScalar(0.5).setY(1.25);
  const open = (x) => x.go || !x.mate || act[x.mate.i].done; // an enemy whose own fight has begun, or is over

  // ── one ant's moment
  const windup = (i) => { const u = A[i], a = act[i]; if (!u.alive) return; let f = u.foe?.alive ? u.foe : nearest(u, E, (x) => open(x) && (!x.foe || x.foe.settled)) || nearest(u, E, open) || nearest(u, E); if (f && f !== u.foe) pair(u, f, null); a.foe = f || null; const win = !!o.slots[i].survived;
    if (u.role === "bomber") { play(u, "toss", 1.1, 0.35, 1.35); u.hold = 1.1; return; }
    const w = win ? u : f, l = win ? f : u; if (w) { play(w, "atk", 0.85, 0.05, 1.25); w.hold = 0.85; } if (l) { play(l, R() < 0.5 ? "block" : "idle", 0.5, 0.1, 1); l.hold = 0.5; } sfx("swing_blade_" + (1 + Math.floor(R() * 3)), 0.6); if (u.cap) slowmo(0.45, 0.8); };
  const lastBomb = Math.max(-1, ...plan.filter((p) => p.k === "bomber").flatMap((p) => p.ids.slice(-1)));
  const bombLand = (i, at) => { const u = A[i]; boom(at); let n = 0; for (const e of E.filter((x) => x.alive && (open(x) || x.mate === u)).sort((a, b) => a.p.distanceTo(at) - b.p.distanceTo(at))) { if (n >= 2) break; if (n === 0 || e.p.distanceTo(at) < 3.2) { const d = V(e.p.x - at.x, 0, e.p.z - at.z); pay(e, d.lengthSq() > 0.01 ? d.normalize() : V(0, 0, 1), 1.7); n++; } } if (!o.slots[i].survived) pay(u, V(0, 0, -1), 1.4); feed(`${label(u)} blew up ${n || "the wall of"} ${o.enemy.name}`, "boom"); if (i === lastBomb) setTimeout0(0.25, openGate); hud(); };
  const down = (u, t) => (u.capt ? `${label(u)} is knocked out, but he'll be back` : t);
  const strike = (i) => { const u = A[i], a = act[i], win = !!o.slots[i].survived; let f = a.foe?.alive ? a.foe : null;
    if (u.role === "bomber") { const at = f ? f.p.clone() : V(u.p.x * 0.6, 0, 7.4); at.z = Math.max(at.z, 5.6) + 0.6; if (i === lastBomb) at.set(at.x * 0.4, 0, 8.4 + GZ); flying.push({ from: u.p.clone().setY(1.9), to: at, t: 0, i }); return; }
    stop = 0.07; shake = Math.max(shake, 0.3); sfx("slash_hit_" + (1 + Math.floor(R() * 2)), 0.9);
    if (win) { const d = f ? dirTo(u, f) : V(0, 0, 1); spark(f ? between(u, f) : u.p.clone().setY(1.2), d, 1.3); if (f) pay(f, d, 1.1); const n = f ? elabel(f) : "the gate guard"; feed(u.role === "carrier" ? `${label(u)} breaks through for the loot` : u.role === "guard" ? `${label(u)} held the line against ${n}` : u.role === "scout" ? `${label(u)} slipped past ${n}` : `${label(u)} cut down ${n}`, "good"); }
    else { const d = f ? dirTo(f, u) : V(0, 0, -1); spark(f ? between(u, f) : u.p.clone().setY(1.2), d, 1.2, [4, 1.1, 0.7]); pay(u, d, 1.1); feed(down(u, o.slots[i].why ? `${label(u)} was ${SIGNS[o.slots[i].why].fell}` : `${label(u)} fell to ${f ? elabel(f) : "the " + o.enemy.name}`), "bad"); } };
  const settle = (i) => { const u = A[i], win = !!o.slots[i].survived; u.settled = true; doneN++; if (win && u.alive) { if (u.foe) { u.foe.foe = null; u.foe = null; } if (u.role === "carrier") { u.run = "loot"; homeN++; } else if (u.role === "scout") u.run = "fire"; else if (u.role === "bomber") u.run = "back"; } hud({ current: doneN }); o.on({ k: "unit", i, survived: win }); };

  // ── the ending: whoever is left, together, each in his own way
  const won = o.slots.filter((s) => s.survived).length >= N * 0.4, WIN = ["bow", "cheer", "look", "nod", "rally", "no", "clap", "bow", "look", "cheer", "nod"], LOSE = ["no", "look", "bow", "nod"];
  const G = V(0, 0, won ? -2.4 : -13.5);
  const ending = () => { fin = true; hud({ phase: "FINALE", done: true }); title(null); sfx(won ? "gold_1" : "horn_boss", 0.9); if (!gateDown && won) openGate(); slow = 1; slowT = 0;
    const L = A.filter((u) => u.alive || u.cap).sort((a, b) => (b.i === lead) - (a.i === lead) || (b.capt ? 1 : 0) - (a.capt ? 1 : 0) || (b.gold ? 1 : 0) - (a.gold ? 1 : 0)); const off = Math.floor(R() * 6); L.forEach((u, q) => { const ko = !u.alive; u.alive = true; u.gone = false; u.dead = 0; u.foe = null; u.run = null; u.hold = 0; u.v.set(0, 0, 0); u.calm = "end"; u.go = true; const row = q === 0 ? 0 : 1 + Math.floor((q - 1) / 6), c = q === 0 ? 0 : ((q - 1) % 6) - 2.5; u.p.set(G.x + c * 1.35 + (row % 2) * 0.5 + (R() - 0.5) * 0.3, 0, G.z + row * 1.25 + (R() - 0.5) * 0.3); if (q > 0 && row === 1 && Math.abs(c) < 0.6) u.p.x += c > 0 ? 0.4 : -0.4; u.p.y = groundY(u.p.x, u.p.z); u.yaw = Math.PI + (R() - 0.5) * 0.7; u.t = R() * 9; u.until = 0; u.clip = "rest"; u.slung = false;
      const pool = won ? WIN : LOSE; u.act = ko ? "up" : q === 0 ? (won ? "bow" : "no") : pool[(q + off) % pool.length]; u.at = ko ? 0.1 : q === 0 ? 1.0 : 0.4 + ((q * 0.73) % 3.1); if (ko) play(u, "up", 9, 0, 0); else if (SLUNG.has(u.act)) { if (u.cap) { u.cap.tuck(); u.at = Math.max(u.at, 0.85); } else { u.slung = true; u.clip = "ease"; } } });
    for (const u of E) { u.foe = null; if (!u.alive) { if (won) u.gone = u.dead > 0.6; continue; } if (won) u.gone = true; else { u.calm = "taunt"; u.p.set((u.i % 7 - 3) * 1.6, 0, 1 + Math.floor(u.i / 7) * 1.3); u.yaw = Math.PI; u.at = R() * 2; u.act = "rally"; play(u, "idle", 0, R() * 2); } }
    for (const u of A) if (!L.includes(u)) u.gone = true; };

  const step = (dt) => {
    // ── the clock
    T += dt;
    once("horn", 0.2, () => { sfx("horn", 0.8); }); once("d1", 1.9, () => sfx("taiko", 0.7)); once("d2", 2.6, () => sfx("taiko", 0.8)); once("d3", 3.3, () => sfx("taiko", 0.9)); once("d4", 3.9, () => sfx("horn_boss", 0.5));
    for (const p of plan) { if (T < p.t0) break; once("w" + p.k, p.t0, () => { hud({ phase: "BATTLE", wave: TITLE[p.k][0] }); title(...TITLE[p.k]); sfx(p.k === "soldier" ? "horn" : "taiko", 0.9); p.ids.forEach((i, q) => { const r = p.k === "run" ? 0 : (q % 4) * 0.12; setTimeout0(r, () => { const u = A[i], e = E[i]; if (!u.alive) return; u.go = true; if (e.alive) { e.go = true; pair(u, e, spot(i)); if (u.role === "bomber") u.foe = e.foe = null; } }); }); });
      if (p.k === "soldier") { once("clash", p.fight - 0.75, () => { sfx("block_1", 0.9); sfx("block_2", 0.8); sfx("taiko", 1); shake = 0.6; slowmo(0.22, 1.1); for (const i of p.ids) { const u = A[i], f = u.foe; if (f) { spark(between(u, f), dirTo(u, f), 0.8); play(u, "atk", 0.8, 0.3, 1.2); play(f, "block", 0.7, 0.12, 1.2); u.hold = f.hold = 0.35; } } }); }
      if (p.k === "scout") once("signal", p.end + 0.25, () => { if (!p.ids.some((i) => o.slots[i].survived)) { feed("No one is left to light the signal", "bad"); return; } lit = 0.01; sfx("explosion_1", 0.35, 1.5); feed("The signal fire is lit", "good"); });
      if (p.k === "run") once("ram", p.t0 + 0.9, () => { if (!gateDown) openGate(); });
      once("t" + p.k, p.t0 + 2.6, () => title(null)); }
    for (const i of order) { const a = act[i], s = start[i]; if (T < s) break; const p = (T - s) / STEP; a.on = true;
      if (!a.wind && p >= 0.06) { a.wind = true; windup(i); } if (!a.hit && p >= 0.46) { a.hit = true; strike(i); } if (!a.done && p >= (A[i].role === "bomber" ? 0.98 : 0.74)) { a.done = true; settle(i); } }
    if (T > END && !fin) ending();
    if (T > END + FIN && !completed) { completed = true; o.on({ k: "done" }); }
    for (const b of flying) { if (b.done) continue; b.t += dt / 0.52; const k = cl(b.t, 0, 1); b.p = b.from.clone().lerp(b.to, k); b.p.y = b.from.y * (1 - k) + 0.2 * k + Math.sin(k * Math.PI) * 2.6; if (!quiet) sparks.emit(b.p.x, b.p.y + 0.2, b.p.z, (R() - 0.5), 1, (R() - 0.5), 4, 2, 0.5, 1, 0.04, 0.3); if (k >= 1) { b.done = true; bombLand(b.i, b.to); } }
    if (gateDown) for (const b of planks) { if (b.v.lengthSq() < 0.01) continue; b.v.y -= 12 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += b.w.x * dt; b.m.rotation.y += b.w.y * dt; b.m.rotation.z += b.w.z * dt; if (b.m.position.y < 0.12) { b.m.position.y = 0.12; b.v.set(b.v.x * 0.4, b.v.y < -3 ? 1.6 : 0, b.v.z * 0.4); b.w.multiplyScalar(0.35); if (Math.abs(b.v.y) < 0.1 && b.v.length() < 0.6) { b.v.set(0, 0, 0); b.m.rotation.set(Math.PI / 2, b.m.rotation.y, 0); } } }
    if (lit) { lit = Math.min(1, lit + dt * 2.5); if (!quiet && R() < dt * 90) { const y = fireBowl.position.y + 1.6; sparks.emit(FIRE.x + (R() - 0.5) * 0.4, y, FIRE.z + (R() - 0.5) * 0.4, (R() - 0.5) * 0.5, 2 + R() * 2.2, (R() - 0.5) * 0.5, 1.7, 0.52, 0.09, 0.8, 0.5, 0.45 + R() * 0.3, { grow: -0.7 }); if (R() < 0.3) sparks.emit(FIRE.x, y, FIRE.z, (R() - 0.5) * 1.4, 4 + R() * 3, (R() - 0.5) * 1.4, 4, 2, 0.6, 1, 0.035, 1.2, { st: 0.02 }); } }
    // ── everyone
    for (const u of all) {
      u.t += dt * (u.sp2 ?? 1); if (u.until < 90) u.until -= dt; u.hold = Math.max(0, (u.hold || 0) - dt);
      if (!u.alive) { u.p.addScaledVector(u.v, dt); u.v.y -= 9 * dt; if (u.p.y < 0) { u.p.y = 0; u.v.multiplyScalar(0.55); u.v.y = 0; } u.v.x *= Math.exp(-dt * 2.4); u.v.z *= Math.exp(-dt * 2.4); if (u.t > 3 && !u.cap) u.dead = Math.min(1, u.dead + dt * 0.55); if (u.dead >= 1) u.gone = true; continue; }
      if (u.gone) continue;
      let to = null, face = null, near = 0.25; const s = u.side === "ally" ? -1 : 1;
      if (u.calm) { const q = T - END; if (!u.did && q > u.at) { u.did = true; if (u.act === "up") play(u, "up", 2.6, 0, 1); else play(u, u.act, u.act === "rally" || u.act === "look" ? 5.2 : u.act === "cheer" ? 2.7 : 2.5, 0, 0.9 + R() * 0.15); } else if (u.did && u.until <= 0 && u.act === "up") { u.act = "rally"; play(u, "rally", 4.6, 2, 0.8); } }
      else if (!u.go) { to = u.home; near = 0.15; face = V(0, 0, -s); if (u.side === "ally" && T > STAND && T < END && plan[plan.length - 1] !== u.wave && u.until <= 0 && R() < dt * 0.05) play(u, "rally", 2.4, R() * 2); }
      else if (u.run === "loot") { to = u.gold ? V(u.p.x * 0.6, 0, -27) : V(cl(u.p.x, -2.4, 2.4), 0, GATE + 0.3); if (!u.gold && u.p.distanceTo(to) < 0.6) { u.gold = true; sfx("gold_1", 0.5); if (!quiet) for (let i = 0; i < 14; i++) sparks.emit(u.p.x, 1.2, u.p.z, (R() - 0.5) * 3, 2 + R() * 2, (R() - 0.5) * 3, 4, 2.6, 0.6, 1, 0.04, 0.6, { gr: 6 }); } if (u.gold && u.p.z < -24) u.gone = true; }
      else if (u.run === "fire") { to = V(FIRE.x + Math.cos(u.seed) * 1.5, 0, FIRE.z + Math.sin(u.seed) * 1.2 - 0.3); face = V(0, 0, 1); }
      else if (u.run === "back") { to = V(u.home.x * 0.8, 0, -10.5); if (u.p.distanceTo(to) < 1) face = V(0, 0, 1); }
      else if (u.role === "bomber" && !act[u.i].hit && u.side === "ally") { to = V(u.spot.x, 0, 0.2 + Math.sin(u.seed) * 0.7); face = V(0, 0, 1); }
      else if (u.foe) { const f = u.foe, d = u.p.distanceTo(f.p); const hold = u.spot ? V(u.spot.x + (u.side === "ally" ? -0.25 : 0.25), 0, u.spot.z + s * 0.78) : null; face = V(f.p.x - u.p.x, 0, f.p.z - u.p.z); if (hold && u.p.distanceTo(hold) > 0.3) to = hold; else if (d < 2.4 && u.hold <= 0 && f.hold <= 0 && T > u.next && u.side === "ally") spar(u, f); }
      else { const f = u.side === "ally" && u.settled ? nearest(u, E, (x) => !x.foe && open(x)) : null; if (f && f.p.distanceTo(u.p) < 9) pair(u, f, null); else if (u.side === "enemy") { to = V(u.p.x, 0, Math.max(u.p.z, 5.2)); face = V(0, 0, -1); } else face = V(0, 0, 1); }
      let sp = 0; if (to && u.hold <= 0) { const d = V(to.x - u.p.x, 0, to.z - u.p.z), l = d.length(); if (l > near) { sp = Math.min(u.sp, l * 5); d.multiplyScalar(1 / l); u.p.addScaledVector(d, sp * dt); if (sp > 1.4 || !face) face = d; if (R() < dt * 5) dust(u.p, 1, 0.55); } }
      if (face) { const w = Math.atan2(face.x, face.z); let q = (w - u.yaw) % 6.2832; if (q > Math.PI) q -= 6.2832; if (q < -Math.PI) q += 6.2832; u.yaw += q * Math.min(1, dt * 11); }
      u.p.y = groundY(u.p.x, u.p.z); if (u.until <= 0 && u.hold <= 0) { const c = sp > 2.4 ? "run" : sp > 0.5 ? "walk" : u.calm ? (u.slung ? "ease" : "rest") : !u.go && (u.cap || u.i % 3 !== 1) ? "rest" : "idle"; if (u.clip !== c) { u.clip = c; u.t = u.seed; u.sp2 = 1; } u.sp2 = c === "run" ? sp / 6.2 : 1; }
    }
    // keep bodies from standing in each other
    if (!fin) for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (!a.alive || !b.alive || a.gone || b.gone) continue; const dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, d = dx * dx + dz * dz; if (d < 0.8 && d > 1e-5) { const l = Math.sqrt(d), k = ((0.9 - l) / l) * 0.5 * Math.min(1, dt * 9); a.p.x -= dx * k; a.p.z -= dz * k; b.p.x += dx * k; b.p.z += dz * k; } }
    for (let i = waits.length - 1; i >= 0; i--) { waits[i].t -= dt; if (waits[i].t <= 0) { const w = waits.splice(i, 1)[0]; w.fn(); } }
  };
  const spar = (a, b) => { const [x, y] = R() < 0.5 ? [a, b] : [b, a]; const two = R() < 0.35; a.next = T + 1.05 + R() * 0.7; play(x, two ? "atk2" : "atk", two ? 0.95 : 0.9, two ? 0.4 : 0.05, 1.2); x.hold = 0.3; setTimeout0(0.26, () => { if (y.alive && y.hold <= 0) play(y, "block", 0.55, 0.12, 1.2); }); setTimeout0(0.46, () => { if (!x.alive || !y.alive || fin) return; spark(between(x, y), dirTo(x, y), 0.5, [3.8, 3.4, 2.8]); if (R() < 0.4) sfx("block_" + (1 + Math.floor(R() * 2)), 0.28); }); };

  // ── camera: a list of shots; a new shot is a cut, and inside one the camera glides
  const cp = V(-8, 1.6, -16), look = V(0, 1.4, -20), tp = V(), tl = V(); let W = 1, H = 1, named = "";
  const mean = (l) => { const c = V(); let n = 0; for (const u of l) if (u.alive && !u.gone) { c.add(u.p); n++; } return n ? c.multiplyScalar(1 / n) : c.set(0, 0, -4); };
  const pick = () => { // [name, ease, camera, target, field of view]
    const narrow = cam.aspect < 1.1, z = narrow ? 1.35 : 1, k = (a, b) => cl((T - a) / (b - a), 0, 1), S = (x) => x * x * (3 - 2 * x), Cp = A[lead];
    if (fin) { const q = T - END, first = A.filter((u) => u.calm).sort((a, b) => (a.i === lead ? -1 : b.i === lead ? 1 : a.p.z - b.p.z || a.p.x - b.p.x)), m = first[0]; if (!m) { return ["void", 1.4, V(-9 + q * 0.3, 4.6, -12), V(0, 0.6, 0), 40]; }
      if (q < 2.6) return ["e0", 1.5, V(m.p.x + 0.7 - q * 0.16, 1.62, m.p.z - 2.25 * z), V(m.p.x, 1.36, m.p.z), 34];
      if (q < 5.0 && first.length > 3) { const g = first.slice(1, 5), c = mean(g); return ["e1", 1.2, V(c.x - 2.6 + (q - 2.6) * 0.45, 1.5, G.z - 1.9 * z), V(c.x + 0.4, 1.3, c.z + 0.2), 40]; }
      return ["e2", 0.9, V(-2.4 + (q - 5) * 0.35, 2.5 + (q - 5) * 0.42, G.z - 6.4 * z - (q - 5) * 0.5), V(0, 1.7 + (q - 5) * 0.12, G.z + 5), 44]; }
    if (T < STAND) { if (T < 1.8) return ["s0", 3, V(-7.4 + 4.6 * S(k(0, 1.8)), 1.35, -15.4), V(-3.4 + 5 * S(k(0, 1.8)), 1.35, -20.4), 38]; if (Cp && T < 3.3) return ["s1", 2.4, V(Cp.p.x + 0.95 - 0.35 * k(1.8, 3.3), 1.5, Cp.p.z + 1.9 * z), V(Cp.p.x - 0.1, 1.42, Cp.p.z), 34]; const a = Cp ? 3.3 : 1.8; return ["s2", 2, V(-4.5 + 1.5 * k(a, STAND), 3.0 + 2.4 * S(k(a, STAND)), -28.5), V(0, 1.8, 4), 42]; }
    const p = [...plan].reverse().find((q) => T >= q.t0) || plan[0]; const now = order.filter((i) => T >= start[i]).pop(); const mine = p.ids.map((i) => A[i]);
    if (T < p.fight) { const q = T - p.t0;
      if (p.k === "scout") { const u = mine[0]; return ["w0", 5, V(u.p.x - 2.6 * z, 1.0, u.p.z + 2.4), V(u.p.x + 0.4, 1.15, u.p.z - 0.3), 42]; }
      if (p.k === "bomber") { if (q < 1.5) { const c = mean(mine); return ["w1", 6, V(mine[0].p.x - 1.5, 0.95, mine[0].p.z + 3.3 * z), V(mine[0].p.x + 0.5, 1.2, c.z), 42]; } return ["w1b", 2, V(-10.5 * z, 3.3, -3.5), V(0.5, 1.8, 5.4), 42]; }
      if (p.k === "soldier") { if (q < 1.15) { const c = mean(mine); return ["w2", 6, V(c.x - 5.2, 0.85, c.z + 3.6), V(c.x + 1.5, 1.2, c.z - 0.6), 42]; } if (q < 2.05) return ["w2b", 3, V(-3 + q * 0.4, 5.6, -13.5), V(0, 0.8, 0), 44]; return ["w2c", 2, V(-6.6 * z, 1.15, -4.2), V(0.6, 1.15, -2.4), 40]; }
      const c = mean(mine); return q < 1.7 ? ["w3", 5, V(c.x - 5.4 * z, 1.5, c.z + 4.2), V(c.x, 1.15, c.z), 42] : ["w3b", 2.4, V(-7.4 * z, 3.2, -4.6), V(0, 1.5, 5.2), 42]; }
    if (T > p.end) { if (p.k === "scout" && lit) return ["fire", 1.6, V(FIRE.x - 3.1, 1.3, FIRE.z - 2.6), V(FIRE.x + 0.4, 2.0, FIRE.z + 1), 42]; if (p.k === "bomber") return ["gate", 1.6, V(-6.2 * z, 2.0, -0.4), V(0, 2.9, 9 + GZ), 44]; if (p.k === "run") { const g = mine.filter((u) => u.gold && !u.gone); if (g.length) { const c = mean(g); return ["loot", 4, V(c.x - 2.6, 1.35, c.z - 5.6 * z), V(c.x, 1.2, c.z), 40]; } } }
    if (p.k === "bomber" && now != null) { return ["b" , 2, V(-9.6 * z, 2.7, -3.2), V(0.4, 1.7, 4.6), 42]; }
    const i = now ?? p.ids[0], u = A[i], f = act[i].foe, c = u.p.clone(); if (f) c.lerp(f.p, 0.5); const near = u.cap ? 0.72 : 1; return [u.cap ? "cap" + i : "m" + p.k, 3.4, V(c.x - 5.5 * z * near, 1.95 * near + 0.1, c.z - 2.0), V(c.x + 0.8, 1.15, c.z + 0.4), u.cap ? 36 : 40]; };
  const camera = (dt, raw) => { const s = pick(); if (!s) return; tp.copy(s[2]); tl.copy(s[3]); const f = s[4] + (cam.aspect < 1.1 ? 12 : 0); if (shot !== s[0]) { shot = s[0]; cp.copy(tp); look.copy(tl); cam.fov = f; if (shot === "s1" || /^cap/.test(shot)) { const u = shot === "s1" ? A[lead] : A[+shot.slice(3)]; if (u.capt && named !== shot) { named = shot; title(u.capt.name, u.capt.sub || "Captain", true); setTimeout0(1.6, () => title(null)); } } }
    const a = 1 - Math.exp(-raw * s[1]); cp.lerp(tp, a); look.lerp(tl, a); cam.fov += (f - cam.fov) * a; cam.updateProjectionMatrix(); shake *= Math.exp(-raw * 6); const t = performance.now() * 0.04; cam.position.set(cp.x + Math.sin(t * 1.3) * shake * 0.12, cp.y + Math.sin(t * 1.7) * shake * 0.12, cp.z); cam.position.y = Math.max(cam.position.y, groundY(cp.x, cp.z) + 0.6); cam.lookAt(look); face.position.copy(cam.position).add(V(-0.8, 1.1, 0)); face.intensity += ((/^(s0|s1|e0|e1|w0|w1|w2|w3|cap)/.test(shot || "") ? 4.5 : 2) - face.intensity) * a; };
  const Mx = new THREE.Matrix4(), S = new THREE.Matrix4(), Q = new THREE.Quaternion(), Up = V(0, 1, 0), Sc = V(), Z = new THREE.Matrix4(), hd = V(); let drawT = performance.now();
  const Flat = new THREE.Matrix4().makeRotationZ(Math.PI / 2), tip = V();
  const draw = () => {
    const n0 = performance.now(), ddt = Math.min(0.05, (n0 - drawT) / 1000); drawT = n0;
    for (const g of Object.values(gear)) g.count = 0; const add = (m, mat) => { if (m.count < m.instanceMatrix.count) m.setMatrixAt(m.count++, mat); };
    army.ally.begin(); army.enemy.begin();
    const eye = cam.position, close = /^(m|cap)/.test(shot || ""), nowI = close ? order.filter((i) => T >= start[i]).pop() : null;
    for (const u of all) { const hide = u.gone || (nowI != null && u !== A[nowI] && u !== act[nowI].foe && Math.hypot(u.p.x - eye.x, u.p.z - eye.z) < 3.2) || (/^(w2|w3|gate|b$|loot|fire|s2)/.test(shot || "") && Math.hypot(u.p.x - eye.x, u.p.z - eye.z) < 2.5); /* nobody walks across the lens */ if (u.cap) u.cap.root.visible = !hide; if (hide) continue; const a = army[u.side];
      if (u.cap) u.cap.pose(u.clip, u.t, ddt, u.p, u.yaw, u.k); else { Mx.compose(u.p, Q.setFromAxisAngle(Up, u.yaw), Sc.setScalar(u.k)); a.put(Mx, u.clip, u.t, u.alive ? 0 : Math.max(0, u.dead - 0.002), u.seed); }
      if (u.dead > 0.35) continue;
      const strap = (bone, off, m2, extra) => { if (u.cap) u.cap.strap(bone, off, S); else { a.strap(bone, u.clip, u.t, off, S); S.premultiply(Mx); } if (extra) S.multiply(extra); add(m2, S); };
      if (u.role === "guard") { strap("LeftForeArm", V(0.14, 0.07, 0), u.side === "ally" ? gear.shieldA : gear.shieldE); strap("LeftForeArm", V(0.14, 0.1, 0), gear.boss); }
      const busy = u.cap && (u.cap.hung || u.cap.put != null); /* his weapon goes where the pack was */
      if (u.role === "carrier" && !busy) strap("Spine2", V(0, 0, -0.24), u.gold ? gear.gold : gear.sack, u.gold ? Z.makeScale(1.35, 1.35, 1.35) : Z.makeScale(0.85, 0.85, 0.85));
      if (u.role === "bomber" && !busy && !(u.side === "ally" && act[u.i].hit)) strap("Spine2", V(0, 0.02, -0.25), gear.keg);
      if (u.role === "scout" && u.side === "ally" && !fin) { strap("LeftHand", V(0.06, 0.0, 0.26), gear.torch, Z.makeRotationX(Math.PI / 2 - 0.35)); tip.set(0, 0.32, 0).applyMatrix4(S); if (R() < ddt * 40) sparks.emit(tip.x, tip.y, tip.z, (R() - 0.5) * 0.3, 0.9 + R() * 0.6, (R() - 0.5) * 0.3, 3.2, 1.2, 0.25, 0.8, 0.2, 0.28 + R() * 0.15, { grow: -0.3 }); }
      if (u.cap) { const x = u.role === "carrier" || u.role === "bomber" ? 0.17 : 0.1; strap("Spine2", V(x, 0.42, -0.22), gear.pole); strap("Spine2", V(x + 0.16, 0.74, -0.22), gear.flag); } }
    for (const b of flying) if (!b.done && b.p) add(gear.keg, S.compose(b.p, Q.setFromEuler(new THREE.Euler(b.t * 7, 0, b.t * 5)), Sc.setScalar(1.25)));
    army.ally.end(); army.enemy.end(); for (const g of Object.values(gear)) g.instanceMatrix.needsUpdate = true;
    comp.render();
  };
  const size = (w, h) => { W = w; H = h; let pr = Math.min(devicePixelRatio || 1, low ? 1.5 : 1.6); ren.setPixelRatio(pr); ren.setSize(w, h, false); comp.setPixelRatio(pr); comp.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  const update = (ms) => { const raw = Math.min(0.05, ms / 1000); const sp = o.speed ? o.speed() : 1; let left = raw * sp; if (slowT > 0) { slowT -= raw; left *= slow; } if (stop > 0 && sp === 1) { stop -= raw; left *= 0.12; } const fx = slowT > 0 ? slow : 1; while (left > 1e-5) { const d = Math.min(0.034, left); step(d); left -= d; } const f = raw * Math.min(2, sp) * fx; fireL.intensity = lit * (11 + 3 * Math.sin(T * 17)); world.update(f, look); sparks.update(f); smoke.update(f); rings.update(f); blast.intensity *= Math.exp(-raw * 9); camera(f, raw * Math.min(2.2, sp)); cam.updateMatrixWorld(); wx.update(f, cam, look); if (wx.cur.bolts && R() < f * 0.16) { U.flash.value = 0.35 + R() * 0.6; sfx("thunder_1", 0.35, 0.8); } walk(f); };
  // ── footsteps: read from the feet, so sound and print come where and when a foot lands
  const foot = V(), toe = V(), FM = new THREE.Matrix4(), ZERO = V(), FEET = ["Left", "Right"];
  const walk = (dt) => { if (T >= END + 0.02) return; for (const u of all) { if (u.gone || !u.alive) continue; if (!u.was) { u.was = u.p.clone(); u.ft = [{ up: 0, at: 0 }, { up: 0, at: 0 }]; u.vel = V(); } if (dt > 1e-4) u.vel.copy(u.p).sub(u.was).divideScalar(dt); u.was.copy(u.p); if (u.vel.lengthSq() < 0.25 || u.p.distanceTo(cam.position) > 30) continue;
    const a = army[u.side]; if (!u.cap) FM.compose(u.p, Q.setFromAxisAngle(Up, u.yaw), Sc.setScalar(u.k)); FEET.forEach((s, q) => { const x = u.ft[q], get = (b, out) => { if (u.cap) u.cap.strap(b, ZERO, S); else { a.strap(b, u.clip, u.t, ZERO, S); S.premultiply(FM); } return out.setFromMatrixPosition(S); }; get(s + "Foot", foot); const rest = u.side + (u.cap ? "c" + u.i : ""); const hf = (FOOT[rest] ||= u.cap ? V().setFromMatrixPosition(u.cap.binds.mixamorig_LeftFoot).y : Math.min(...FEET.map((n) => { a.strap(n + "Foot", "idle", 0.2, ZERO, S); return S.elements[13]; }))); const h = foot.y - u.p.y - hf * u.k; x.at += dt; if (h > 0.085) { x.up = 1; return; } if (!x.up || h > 0.04 || x.at < 0.13) return; x.up = 0; x.at = 0; get(s + "ToeBase", toe); steps.step({ root: { position: u.p }, vel: u.vel, scale: u.k, mud: 0 }, foot, toe, q ? -1 : 1, cam.position, { hero: !!u.cap }); }); } }; const FOOT = {};
  /** straight to the ending: everything still happens, unseen */
  const skip = () => { if (fin) return; quiet = mute = true; let g = 0; while (T < END + 0.02 && g++ < 6000) step(0.034); quiet = mute = false; slowT = stop = 0; };
  hud({ phase: "MARCH", current: 0 });
  return { size, update, draw, skip, times: { END, FIN, plan: plan.map((p) => [p.k, p.t0, p.fight, p.end]) }, sky: () => SKIES[wx.id].n, info: () => ({ T, shot, sky: wx.id, calls: ren.info.render.calls, tris: ren.info.render.triangles, homeN, ally: A.map((u) => u.alive) }), dispose() { A.forEach((u) => u.cap?.dispose()); army.ally.dispose(); army.enemy.dispose(); scene.traverse((m) => { if (m.isMesh || m.isInstancedMesh) { m.geometry?.dispose?.(); for (const x of [].concat(m.material || [])) { for (const k of ["map", "normalMap", "roughnessMap"]) x[k]?.dispose?.(); x.dispose?.(); } } }); comp.dispose?.(); ren.dispose(); ren.forceContextLoss?.(); } };
}
