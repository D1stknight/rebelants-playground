// @ts-nocheck
// components/SiegeWar/weather.ts — the weather over a battle: picked at random, changes between waves. Rain and snow are
// one draw call (every drop falls and wraps round the camera in the vertex shader); wet ground and lying snow are drawn by
// the stone and mud materials themselves (wetSnow), so nothing here costs anything while the sky is dry.
import * as THREE from "three";
import { U, NOISE, groundY } from "./world";
import { SKIES } from "./stage";
import { DECK, FRONT, BACK } from "./defend";

U.wet = { value: 0 }; U.snow = { value: 0 }; U.rain = { value: 0 };
const C = (h) => new THREE.Color(h), NUM = ["sunK", "warK", "hemK", "env", "fogD", "rain", "flakes", "wind", "wet", "cover"], COLS = ["sun", "war", "sky", "gnd", "fog"], VEC = ["lo", "hi", "hz", "moon"];
const full = (k) => { const s = SKIES[k], o = { bolts: s.bolts || 0 }; for (const n of NUM) o[n] = s[n] ?? (n === "fogD" ? 0.0085 : 0); for (const n of COLS) o[n] = C(s[n]); for (const n of VEC) o[n] = s[n].slice(); return o; };
const HARSH = ["storm", "blizzard"], KEY = "ra:war:wx";
/** a weather by chance, never the one before */
export function roll(harsh, not) { let last = not; try { last = last || localStorage.getItem(KEY); } catch (e) {} const p = (harsh ? HARSH : Object.keys(SKIES)).filter((k) => k !== last); const k = p[(Math.random() * p.length) | 0]; try { localStorage.setItem(KEY, k); } catch (e) {} return k; }

/** wet stone, puddles and lying snow on a plain standard material */
export function wetSnow(m, low, ground) {
  if (!m.isMeshStandardMaterial || Object.prototype.hasOwnProperty.call(m, "onBeforeCompile") || m.userData.wx) return; m.userData.wx = 1;
  m.onBeforeCompile = (s) => {
    s.uniforms.wWet = U.wet; s.uniforms.wSnow = U.snow; s.uniforms.wRain = U.rain; s.uniforms.wT = U.t;
    s.fragmentShader = "uniform float wWet,wSnow,wRain,wT;\n" + NOISE + s.fragmentShader.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
if(wWet+wSnow>.004){vec3 wN=(vec4(nonPerturbedNormal,0.)*viewMatrix).xyz,wM=(vec4(normal,0.)*viewMatrix).xyz,wP=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
float wn=vn(wP.xz*.31+7.)*.62+vn(wP.xz*1.7)*.26+vn(wP.xz*6.)*.12,sn=smoothstep(.42,.72,wM.y*.45+wN.y*.55+(wn-.5)*.35)*smoothstep(1.-wSnow,1.32-wSnow,wn+.36*wSnow);
float k=wWet*(1.-sn),pd=k*smoothstep(.93,.985,wN.y)*smoothstep(${ground ? ".5,.6" : ".6,.68"},wn+.06*wWet);
diffuseColor.rgb*=1.-k*.42;roughnessFactor=mix(roughnessFactor,roughnessFactor*.5,k);
diffuseColor.rgb*=1.-pd*.35;roughnessFactor=mix(roughnessFactor,.07,pd);normal=normalize(mix(normal,nonPerturbedNormal,pd*.94));
${low ? "" : `if(pd*wRain>.02){vec2 g=vec2(0.);for(int i=0;i<2;i++){vec2 q=wP.xz*(2.1+float(i)*1.3)+float(i)*9.,c=floor(q),f=fract(q)-.5;float h=h21(c+float(i)*31.),a=fract(wT*1.25+h);f-=(vec2(h21(c+3.),h21(c+8.))-.5)*.45;float r=length(f),e=sin((r-a*.5)*46.)*smoothstep(.09,0.,abs(r-a*.5))*(1.-a);g+=f/max(r,.02)*e;}normal=normalize(normal+(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz*.34*pd*wRain);}`}
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.47,.52,.60)*(.86+.2*wn),sn*.96);roughnessFactor=mix(roughnessFactor,.82,sn);metalnessFactor*=1.-sn;normal=normalize(mix(normal,nonPerturbedNormal,sn*.62));}`);
  };
  m.customProgramCacheKey = () => "wx" + (low ? 1 : 0) + (ground ? 1 : 0); m.needsUpdate = true;
}

export class Weather {
  constructor(scene, world, sfx, low) {
    this.scene = scene; this.world = world; this.sfx = sfx; this.low = low; this.cur = full("sunset"); this.k = 1; this.T = 1; this.sp = 0;
    const q = new THREE.PlaneGeometry(1, 1), BOX = new THREE.Vector3(24, 15, 24), n = low ? 750 : 2600;
    const mk = (snow) => {
      const g = new THREE.InstancedBufferGeometry(), s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.index = q.index; g.setAttribute("position", q.attributes.position); g.setAttribute("s", new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = 0;
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { o: { value: new THREE.Vector3() }, v: { value: new THREE.Vector3(0, -20, 0) }, c: { value: C(0xffffff) }, box: { value: BOX }, t: U.t, flash: U.flash, px: { value: 0.001 } },
        // off = how far everything has fallen; a drop's own speed is .8 to 1.2 of it in steps, so it wraps without a jump
        vertexShader: `attribute vec4 s;uniform vec3 o,v,box;uniform float t,px;varying vec2 u;varying float a;void main(){u=position.xy*2.;float j=.8+floor(s.w*5.)*.1;vec3 c=cameraPosition,p=c+mod(s.xyz*box+o*j-c,box)-box*.5;
${snow ? "p.x+=sin(t*1.3+s.w*40.)*.28;p.z+=cos(t*1.1+s.x*40.)*.28;" : ""}vec3 e=p-c;float d=length(e);a=smoothstep(12.,7.,d)*smoothstep(.5,1.6,d);
${snow ? "float w=max((.016+.03*fract(s.w*7.))*2.,d*px*1.6);vec4 m=viewMatrix*vec4(p,1.);vec2 z=(viewMatrix*vec4(v,0.)).xy;m.xy+=position.xy*w+z*position.y*.006;" : "vec3 D=normalize(v),S=normalize(cross(D,e));float w=max(.011,d*px*1.1);a*=min(1.,.011/w+.25);vec4 m=viewMatrix*vec4(p+S*position.x*w+D*position.y*(.42+.35*s.w),1.);"}gl_Position=projectionMatrix*m;}`,
        fragmentShader: `uniform vec3 c;uniform float flash;varying vec2 u;varying float a;void main(){${snow ? "float r=max(0.,1.-dot(u,u));gl_FragColor=vec4(c*(1.+flash),a*r*1.5);" : "float r=(1.-u.x*u.x)*(1.-u.y*u.y);gl_FragColor=vec4(c*(1.+flash*2.),a*r*.42);"}}` }));
      m.frustumCulled = false; m.renderOrder = 7; m.visible = false; scene.add(m); return m;
    };
    this.n = n; this.drops = mk(false); this.fl = mk(true);
    // splashes: small rings that land again and again round the hero
    const sn = (this.sn = low ? 40 : 150), rg = new THREE.InstancedBufferGeometry(), rp = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); rg.index = rp.index; rg.setAttribute("position", rp.attributes.position); rg.setAttribute("uv", rp.attributes.uv); this.sa = new THREE.InstancedBufferAttribute(new Float32Array(sn * 4).fill(-99), 4); this.sa.setUsage(THREE.DynamicDrawUsage); rg.setAttribute("p", this.sa);
    this.spl = new THREE.Mesh(rg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: U.t, c: { value: C(0xffffff) } }, vertexShader: "attribute vec4 p;uniform float t;varying vec2 u;varying float k;void main(){u=uv*2.-1.;k=(t-p.w)/.34;float s=k<0.||k>1.?0.:.05+.17*k;gl_Position=projectionMatrix*viewMatrix*vec4(p.xyz+position*s*2.,1.);}", fragmentShader: "uniform vec3 c;varying vec2 u;varying float k;void main(){float r=length(u);gl_FragColor=vec4(c,smoothstep(.34,0.,abs(r-.78))*(1.-k)*.55);}" }));
    this.spl.frustumCulled = false; this.spl.renderOrder = 3; this.spl.visible = false; scene.add(this.spl); this.si = 0;
  }
  /** go to weather k over sec seconds (0 = at once, the ground already wet or white) */
  set(k, sec = 0) { this.id = k; this.from = { ...this.cur }; for (const c of COLS) this.from[c] = this.cur[c].clone(); for (const v of VEC) this.from[v] = this.cur[v].slice(); this.to = full(k); this.k = 0; this.T = sec; if (!sec) { this.blend(1); U.wet.value = this.cur.wet; U.snow.value = this.cur.cover; } }
  blend(k) { this.k = k; const e = k * k * (3 - 2 * k), a = this.from, b = this.to, o = this.cur; for (const n of NUM) o[n] = a[n] + (b[n] - a[n]) * e; for (const n of COLS) o[n].lerpColors(a[n], b[n], e); for (const n of VEC) o[n] = b[n].map((x, i) => a[n][i] + (x - a[n][i]) * e); o.bolts = b.bolts; this.world.sky(o); }
  update(dt, cam, focus, bed) {
    if (this.k < 1) this.blend(Math.min(1, this.k + dt / this.T)); const o = this.cur, ease = (u, to, up, down) => { const d = to - u.value; u.value += Math.sign(d) * Math.min(Math.abs(d), dt / (d > 0 ? up : down)); };
    ease(U.wet, o.wet, 9, 45); ease(U.snow, o.cover, 26, 30); U.rain.value = o.rain;
    const g = U.t.value, gust = 1 + 0.35 * Math.sin(g * 0.7) + 0.2 * Math.sin(g * 1.9), px = (2 * Math.tan((cam.fov * Math.PI) / 360)) / innerHeight;
    const fall = (m, amt, vy, w, br) => { const on = amt > 0.01; m.visible = on; if (!on) return; const u = m.material.uniforms, B = u.box.value; m.geometry.instanceCount = Math.round(this.n * Math.min(1, amt)); u.v.value.set(w * gust, vy, w * 0.35 * gust); u.o.value.addScaledVector(u.v.value, dt); for (const a of ["x", "y", "z"]) u.o.value[a] %= B[a] * 10; u.px.value = px; u.c.value.copy(o.sky).multiplyScalar(o.hemK * br).lerp(o.sun, 0.22); };
    fall(this.drops, o.rain, -19, -1.2 - o.wind * 5, 0.8); fall(this.fl, o.flakes, -1.5 - o.wind * 2.2, -0.5 - o.wind * 8, 1.0);
    this.spl.visible = o.rain > 0.05; if (this.spl.visible) { this.spl.material.uniforms.c.value.copy(this.drops.material.uniforms.c.value); this.sp += dt * o.rain * this.sn * 2.9; for (; this.sp >= 1; this.sp--) { const a = Math.random() * 6.283, r = 1 + Math.sqrt(Math.random()) * (this.low ? 7 : 11), x = focus.x + Math.cos(a) * r, z = focus.z + Math.sin(a) * r, y = z > FRONT - 0.2 && z < BACK + 0.8 ? DECK : z < 11 ? groundY(x, z) : null; if (y === null) continue; this.sa.setXYZW((this.si = (this.si + 1) % this.sn), x, y + 0.035, z, g); this.sa.needsUpdate = true; } }
    if (bed !== false) { this.sfx.bed("rain_loop", Math.min(0.5, o.rain * 0.42)); this.sfx.bed("snow_loop", o.flakes * (0.1 + o.wind * 0.3)); }
  }
}
