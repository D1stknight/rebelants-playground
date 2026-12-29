// @ts-nocheck
// components/SiegeWar/steps.ts — footsteps from the feet themselves. Every frame the foot bones of each fighter are read:
// a foot that was up and touches down is a step, there and then: its sound (Universe's recordings, by what is underfoot and
// the weather), a print where that foot stands and pointing where it points, a little dust, spray or snow.
import * as THREE from "three";
import { U, groundY } from "./world";

const DOWN = 0.035, UP = 0.085, LIFE = 26, FADE = 8, V = () => new THREE.Vector3();
const a = V(), b = V(), c = V();
export class Steps {
  constructor(scene, sfx, smoke, sparks, low) {
    this.sfx = sfx; this.smoke = smoke; this.sparks = sparks; this.nh = low ? 60 : 130; this.nc = low ? 70 : 260; this.ih = 0; this.ic = 0; this.log = null; const n = this.nh + this.nc, q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute("position", q.attributes.position); g.setAttribute("uv", q.attributes.uv);
    const A = (k, m) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(n * m), m); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; }; this.p = A("p", 4); this.d = A("d", 4); this.s = A("s", 4); this.p.array.fill(-999);
    // p: x y z born · d: yaw, slope x, slope z, side · s: width, length, strength, snow
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { t: U.t, sky: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec4 p,d,s;uniform float t;varying vec2 u;varying float k,sn;void main(){u=vec2((uv.x*2.-1.)*d.w,1.-uv.y*2.);float age=t-p.w;k=s.z*(1.-smoothstep(${LIFE}.,${LIFE + FADE}.,age))*step(0.,age);sn=s.w;float c=cos(d.x),e=sin(d.x);vec2 l=vec2(position.x*s.x,-position.z*s.y);vec2 w=vec2(l.x*c+l.y*e,-l.x*e+l.y*c);vec4 m=viewMatrix*vec4(p.x+w.x,p.y+.022+w.x*d.y+w.y*d.z,p.z+w.y,1.);k*=smoothstep(34.,20.,-m.z);gl_Position=k<.004?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
      // the shape of a sandal: sole and heel, a dark bed and a lit far edge so it looks pressed in
      fragmentShader: `uniform vec3 sky;varying vec2 u;varying float k,sn;float sh(vec2 p){float o=1.-length((p-vec2(.06,.34))/vec2(.74,.58)),h=1.-length((p-vec2(-.04,-.62))/vec2(.56,.33)),w=1.-length((p-vec2(.0,-.2))/vec2(.46,.5));return smoothstep(0.,.3,max(max(o,h),w));}
void main(){float f=sh(u),r=sh(u-vec2(.16,.13)),e=clamp(r-f,0.,1.)*.5,i=clamp(f-r,0.,1.);vec3 dk=mix(vec3(.012,.009,.007),vec3(.12,.16,.25)*sky,sn),lt=mix(vec3(.16,.12,.09)*sky,vec3(.62,.68,.78)*sky,sn);float A=f*mix(.62,.5,sn)+i*.22;vec3 c=mix(dk,lt,e/max(A+e,.001));gl_FragColor=vec4(c,min(.85,A+e)*k);}` }));
    this.m.frustumCulled = false; this.m.renderOrder = 1; scene.add(this.m);
  }
  /** the feet of a fighter, and how high they sit when he stands */
  add(f) {
    const get = (n) => { let r = null; f.body.traverse((o) => { if (!r && o.isBone && o.name.replace(/^mixamorig[_:]?/, "") === n) r = o; }); return r; }; const F = ["Left", "Right"].map((s) => ({ f: get(s + "Foot"), t: get(s + "ToeBase"), up: 0, at: -9, side: s === "Left" ? 1 : -1 })); if (F.some((x) => !x.f || !x.t)) { f.feet = []; return; }
    const act = f.acts.sword_idle; if (act) { act.reset().play(); act.time = 0.2; f.mx.update(0); f.root.updateMatrixWorld(true); } for (const x of F) { x.hf = x.f.getWorldPosition(a).y - f.root.position.y; x.ht = x.t.getWorldPosition(b).y - f.root.position.y; } if (act) act.stop(); f.cur = null; f.feet = F;
  }
  ground(deck) { const w = U.wet.value, s = U.snow.value; return s > 0.45 ? "snow" : deck ? (w > 0.4 ? "wet-stone" : "stone") : w > 0.4 ? "mud" : "dirt"; }
  print(hero, x, y, z, yaw, side, sc, k, snow, flat) { const i = hero ? (this.ih = (this.ih + 1) % this.nh) : this.nh + (this.ic = (this.ic + 1) % this.nc); this.p.setXYZW(i, x, y, z, U.t.value); const sx = flat ? 0 : (groundY(x + 0.3, z) - groundY(x - 0.3, z)) / 0.6, sz = flat ? 0 : (groundY(x, z + 0.3) - groundY(x, z - 0.3)) / 0.6; this.d.setXYZW(i, yaw, sx, sz, side); this.s.setXYZW(i, 0.19 * sc, 0.4 * sc, k, snow ? 1 : 0); this.p.needsUpdate = this.d.needsUpdate = this.s.needsUpdate = true; }
  /** on = he stands on something (not flying through the air). ear = where the listener is */
  tick(f, on, ear, o = {}) {
    if (!f.feet) this.add(f); if (!f.feet.length) return; const y0 = f.root.position.y, sc = f.scale || 1, now = U.t.value;
    for (const x of f.feet) {
      if (o.now) { x.f.updateWorldMatrix(true, false); x.t.updateWorldMatrix(false, false); } a.setFromMatrixPosition(x.f.matrixWorld); b.setFromMatrixPosition(x.t.matrixWorld); const h = Math.min(a.y - y0 - x.hf, b.y - y0 - x.ht) / sc; x.h = h;
      if (!on) { x.up = 1; continue; } if (h > UP) { x.up = 1; continue; } if (!x.up || h > DOWN || now - x.at < 0.13) continue; x.up = 0; x.at = now;
      this.land(f, x, ear, o);
    }
  }
  /** a soldier drawn in a crowd: he has no bones of his own, so the caller says where his foot and toes are */
  step(f, foot, toe, side, ear, o) { a.copy(foot); b.copy(toe); this.land(f, { side, h: 0 }, ear, o); }
  land(f, x, ear, o) {
    const deck = !!o.deck, G = this.ground(deck), snow = G === "snow", hero = !!o.hero, sc = f.scale || 1, v = Math.hypot(f.vel.x, f.vel.z), hard = o.hard || 0; c.copy(a).lerp(b, 0.62); const yaw = Math.atan2(b.x - a.x, b.z - a.z), y = f.root.position.y;
    if (!deck) f.mud = 7; else if (f.mud > 0) f.mud--; const k = snow ? 1 : deck ? (f.mud > 0 ? (0.5 * f.mud) / 7 : 0) : G === "mud" ? 0.95 : 0.7;
    if (k > 0.02) this.print(hero, c.x, y, c.z, yaw, x.side, sc * (f.col ? 1 : 1), k, snow, deck);
    const d = c.distanceTo(ear), lvl = (0.5 + Math.min(0.4, v * 0.07) + hard) * (hero ? 1 : (sc > 1.3 ? 1.1 : 0.5) / (1 + d * 0.16)); if (lvl > 0.05) this.sfx.step(G, lvl, x.side * -0.1, sc > 1.3 ? 0.72 : 1);
    if (this.log) this.log.push({ t: U.t.value, side: x.side, G, h: x.h, x: c.x, z: c.z, clip: f.name });
    if (d > 22) return; const R = Math.random, n = v > 3 || hard ? 2 : 1;
    if (G === "mud" || G === "wet-stone") for (let i = 0; i < n * 3; i++) this.sparks.emit(c.x, y + 0.04, c.z, (R() - 0.5) * 1.8 + f.vel.x * 0.12, 0.9 + R() * 1.3, (R() - 0.5) * 1.8 + f.vel.z * 0.12, 0.3, 0.34, 0.4, 0.7, 0.018, 0.3, { gr: 9, st: 0.02 });
    else if (snow) for (let i = 0; i < n; i++) this.smoke.emit(c.x, y + 0.06, c.z, (R() - 0.5) * 0.9 + f.vel.x * 0.1, 0.35 + R() * 0.4, (R() - 0.5) * 0.9 + f.vel.z * 0.1, 0.5, 0.55, 0.64, 0.34, 0.16, 0.5, { dr: 3, grow: 0.7 });
    else if (!deck && n > 1) this.smoke.emit(c.x, y + 0.08, c.z, (R() - 0.5) * 0.8, 0.3 + R() * 0.3, (R() - 0.5) * 0.8, 0.17, 0.13, 0.11, 0.34, 0.2, 0.6, { dr: 2.6, grow: 0.8 });
  }
  /** the horde on foot: prints only, one every stride */
  crowd(gr, dt) { const snow = U.snow.value > 0.45; for (const g of gr) { if (g.bug || g.deck || g.st === "die" || g.st === "off" || g.st === "climb" || !(g.mv > 0.7)) continue; g.sd = (g.sd || 0) + g.mv * dt; if (g.sd < 1.05) continue; g.sd = 0; g.sf = -(g.sf || 1); const s = Math.sin(g.yaw), q = Math.cos(g.yaw); this.print(false, g.p.x + q * 0.13 * g.sf, g.p.y, g.p.z - s * 0.13 * g.sf, g.yaw, g.sf, g.k, snow ? 0.9 : 0.5, snow, false); } }
  clear() { this.p.array.fill(-999); this.p.needsUpdate = true; }
}
