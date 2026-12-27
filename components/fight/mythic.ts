// components/fight/mythic.ts — the big powers: a storm dragon that swims through the air, forked lightning, a floor that
// splits open, slabs thrown up by an impact, a body burning away along a glowing edge, a blade carrying lightning.
// Everything is generated (no model files) and runs on the fight engine's clock, so hit-stop and slow motion reach it.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FxSystem } from "./fx";
import type { Fighter } from "./stage";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const GLSL_NOISE = `
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb3(vec3 p){return vn3(p)*.55+vn3(p*2.1+3.7)*.3+vn3(p*4.3+9.1)*.15;}`;

// ── lightning ────────────────────────────────────────────────────────────────
function jag(a: THREE.Vector3, b: THREE.Vector3, rough: number, depth: number): THREE.Vector3[] {
  let p = [a, b]; let r = a.distanceTo(b) * rough;
  for (let d = 0; d < depth; d++) { const q = [p[0]]; for (let i = 0; i < p.length - 1; i++) { q.push(p[i].clone().lerp(p[i + 1], rnd(0.4, 0.6)).add(V(rnd(-r, r), rnd(-r, r) * 0.6, rnd(-r, r)))); q.push(p[i + 1]); } p = q; r *= 0.52; }
  return p;
}
/** a forked bolt: camera-facing ribbons with a white-hot core, rebuilt a few times while it lives */
export function bolt(fx: FxSystem, from: () => THREE.Vector3, to: () => THREE.Vector3, o: { color?: string; width?: number; life?: number; forks?: number; rough?: number; depth?: number; every?: number } = {}) {
  const life = o.life ?? 0.35, width = o.width ?? 0.05, forks = o.forks ?? 5, depth = o.depth ?? 5, MAX = (1 << depth) * 6 * (1 + forks);
  const pos = new Float32Array(MAX * 3), uv = new Float32Array(MAX * 2), g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(o.color || "#7cc8ff") }, k: { value: 1 }, h: { value: fx.hdr } },
    vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "uniform vec3 c; uniform float k,h; varying vec2 u; void main(){ float d=abs(u.x); float core=smoothstep(.24,.05,d), halo=pow(max(0.,1.-d),2.6); vec3 col=c*halo*.75+mix(c,vec3(1.),.75)*core*(.6+h*.8); gl_FragColor=vec4(col*k*u.y,1.); }" });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 8; fx.group.add(mesh);
  let n = 0; const side = V(), dir = V(), eye = V();
  const strip = (p: THREE.Vector3[], w: number, b: number) => {
    const L: THREE.Vector3[] = [];
    for (let i = 0; i < p.length; i++) { dir.copy(p[Math.min(p.length - 1, i + 1)]).sub(p[Math.max(0, i - 1)]).normalize(); if (fx.camera) eye.copy(fx.camera.position).sub(p[i]); else eye.set(0, 0, 1); side.crossVectors(dir, eye).normalize().multiplyScalar(w * (1 - 0.55 * (i / (p.length - 1)) * (b < 1 ? 1 : 0.3))); L.push(p[i].clone().add(side), p[i].clone().sub(side)); }
    for (let i = 0; i < p.length - 1; i++) for (const [k, s] of [[0, -1], [1, 1], [2, -1], [1, 1], [3, 1], [2, -1]] as const) { if (n >= MAX) return; const q = L[i * 2 + k]; pos[n * 3] = q.x; pos[n * 3 + 1] = q.y; pos[n * 3 + 2] = q.z; uv[n * 2] = s; uv[n * 2 + 1] = b; n++; }
  };
  const build = () => {
    n = 0; const a = from(), b = to(), main = jag(a, b, o.rough ?? 0.13, depth); strip(main, width * 2.6, 1);
    const L = a.distanceTo(b); for (let f = 0; f < forks; f++) { const i = Math.floor(rnd(0.12, 0.8) * main.length), s = main[i]; const d = b.clone().sub(a).normalize().multiplyScalar(L * rnd(0.12, 0.34)).add(V(rnd(-1, 1), rnd(-0.5, 0.3), rnd(-1, 1)).multiplyScalar(L * 0.17)); strip(jag(s, s.clone().add(d), 0.16, Math.max(2, depth - 2)), width * 1.4, 0.55); }
    g.setDrawRange(0, n); g.attributes.position.needsUpdate = true; g.attributes.uv.needsUpdate = true;
  };
  build(); let t = 0, k = 0;
  return fx.add({ update: (dt) => { t += dt; k += dt; const u = t / life; if (u >= 1) return false; if (k > (o.every ?? 0.05)) { k = 0; build(); } m.uniforms.k.value = (1 - u * u) * (0.7 + Math.random() * 0.5); return true; }, dispose: () => { fx.group.remove(mesh); g.dispose(); m.dispose(); } });
}
/** electricity crawling over a body */
export function crawl(fx: FxSystem, F: Fighter, life: number, color = "#8fd2ff", rate = 26) {
  let t = 0, acc = 0;
  return fx.add({ update: (dt) => { t += dt; acc += dt * rate; if (t > life || !F.rig.model.visible) return false;
    while (acc > 1) { acc--; const p = F.bodyPoints(); const a = p[Math.floor(Math.random() * p.length)]; let b = a, bd = 9; for (let i = 0; i < 6; i++) { const q = p[Math.floor(Math.random() * p.length)], d = q.distanceTo(a); if (d > 0.15 && d < bd) { bd = d; b = q; } }
      const off = () => V(rnd(-0.1, 0.1), rnd(-0.05, 0.05), rnd(0.05, 0.16)); const s = a.clone().add(off()), e = b.clone().add(off()); bolt(fx, () => s, () => e, { color, width: 0.011, life: rnd(0.05, 0.11), forks: 1, rough: 0.24, depth: 3 }); }
    return true; } });
}
/** lightning living on a recorded sword: a glowing sheath and arcs along the edge. stop() lets it die */
export function chargeBlade(fx: FxSystem, F: Fighter, color = "#7cc8ff") {
  const sword = F.mo?.sword; if (!sword) return { stop() {} };
  const g = new THREE.PlaneGeometry(0.34, 1.16, 1, 1); g.translate(0, 0.46, 0); const g2 = g.clone().rotateY(Math.PI / 2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, k: { value: 0 }, t: { value: 0 }, h: { value: fx.hdr } },
    vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `uniform vec3 c; uniform float k,t,h; varying vec2 u; ${GLSL_NOISE} void main(){ float n=fb3(vec3(u.x*5.,u.y*9.-t*7.,t*3.)); float d=abs(u.x-.5)*2.+(n-.5)*.55; float e=smoothstep(0.,.12,u.y)*smoothstep(1.,.86,u.y); float a=pow(max(0.,1.-d),2.4)*e; float z=smoothstep(.05,.0,abs(n-.52))*max(0.,1.-abs(u.x-.5)*2.4)*e; gl_FragColor=vec4((c*a*.5+mix(c,vec3(1.),.6)*(pow(max(a,0.),4.)*h*.55+z*.8*h))*k,1.); }` });
  const a = new THREE.Mesh(g, m), b = new THREE.Mesh(g2, m); a.frustumCulled = b.frustumCulled = false; a.renderOrder = b.renderOrder = 7; const ud = sword.userData as any; a.position.y = b.position.y = ud.base > 0.5 ? Math.max(ud.base, ud.len - 0.95) : 0; sword.add(a, b); const li = new THREE.PointLight(color, 0, 4.5, 1.6); li.position.y = 0.6; sword.add(li);
  let on = true, acc = 0;
  fx.add({ update: (dt) => { const u = m.uniforms; u.t.value += dt; u.k.value += ((on ? 1 : 0) - u.k.value) * Math.min(1, dt * 9); li.intensity = u.k.value * (2 + Math.random() * 2.2); acc += dt * 22;
    while (acc > 1) { acc--; const s = F.blade(); if (!s || !on) continue; const p = () => s[0].clone().lerp(s[1], rnd(-0.2, 1.05)); const q = p(), r = p().add(V(rnd(-0.16, 0.16), rnd(-0.16, 0.16), rnd(-0.1, 0.16))); bolt(fx, () => q, () => r, { color, width: 0.009, life: 0.07, forks: 1, rough: 0.22, depth: 3 }); }
    return on || u.k.value > 0.02; }, dispose: () => { sword.remove(a, b, li); g.dispose(); g2.dispose(); m.dispose(); } });
  return { stop: () => { on = false; } };
}

// ── the floor and the body ───────────────────────────────────────────────────
/** the floor splits: glowing cracks run out from a point and cool down */
export function crackFloor(fx: FxSystem, at: THREE.Vector3, size: number, life: number, color = "#6fc0ff") {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { c: { value: new THREE.Color(color) }, r: { value: 0 }, k: { value: 1 }, t: { value: 0 }, h: { value: fx.hdr }, sd: { value: Math.random() * 50 } },
    vertexShader: "varying vec2 p; void main(){ p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `uniform vec3 c; uniform float r,k,t,h,sd; varying vec2 p; ${GLSL_NOISE}
      vec2 hh(vec2 q){ return vec2(h31(vec3(q,sd)),h31(vec3(q,sd+7.))); }
      float edge(vec2 x){ vec2 n=floor(x),f=fract(x),mr; float md=8.; vec2 mg; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),o=hh(n+g),q=g+o-f; float d=dot(q,q); if(d<md){md=d;mr=q;mg=g;} } md=8.; for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(i,j),o=hh(n+g),q=g+o-f; if(dot(mr-q,mr-q)>1e-5) md=min(md,dot(.5*(mr+q),normalize(q-mr))); } return md; }
      void main(){ float d=length(p); float a=atan(p.y,p.x); vec2 w=p*3.+vec2(vn3(vec3(p*4.,sd)),vn3(vec3(p*4.,sd+3.)))*.55; float e=min(edge(w*(1.+.6*(1.-d))),edge(w*2.3)*1.7+.035+d*.05);
        float reach=r*(.72+.28*vn3(vec3(cos(a)*3.,sin(a)*3.,sd))); float in_=smoothstep(reach,reach-.12,d); float wd=.055*(1.-d*.75); float line=smoothstep(wd,wd*.25,e)*in_; float glow=smoothstep(wd*4.,0.,e)*in_*(1.-d);
        float hole=smoothstep(.16*r,.05*r,d); float hot=k*(.75+.25*sin(t*31.+d*20.));
        vec3 col=mix(vec3(.004,.006,.012),c*(1.+h)+vec3(.5)*h*.5,clamp(line*hot*(1.15-d),0.,1.)); col+=c*glow*hot*.7+c*hole*hot*h*.8; gl_FragColor=vec4(col,clamp(max(line,max(glow*.75*k,hole)),0.,1.)*smoothstep(1.,.8,d)); }` });
  const g = new THREE.PlaneGeometry(size * 2, size * 2); const q = new THREE.Mesh(g, m); q.rotation.x = -Math.PI / 2; q.rotation.z = Math.random() * 6; q.position.set(at.x, 0.012, at.z); q.renderOrder = 1; fx.group.add(q); let t = 0;
  return fx.add({ update: (dt) => { t += dt; const u = t / life; if (u >= 1) return false; m.uniforms.t.value = t; m.uniforms.r.value = 1 - Math.pow(1 - Math.min(1, t / 0.28), 3); m.uniforms.k.value = Math.max(0, 1 - Math.max(0, t - 0.7) / (life * 0.6)); return true; }, dispose: () => { fx.group.remove(q); g.dispose(); m.dispose(); } });
}
/** broken slabs heaved up in a ring, pebbles hanging in the air for a moment */
export function heave(fx: FxSystem, at: THREE.Vector3, r: number, life: number, color = "#3b4048") {
  const n = 18, peb = 80; const g = new THREE.DodecahedronGeometry(1, 0), m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.1, flatShading: true });
  const a = new THREE.InstancedMesh(g, m, n + peb); a.castShadow = true; a.receiveShadow = true; a.frustumCulled = false; fx.group.add(a);
  const S = Array.from({ length: n }, (_, i) => { const w = (i / n) * 6.283 + rnd(-0.12, 0.12), rr = r * rnd(0.75, 1.15); return { x: at.x + Math.cos(w) * rr, z: at.z + Math.sin(w) * rr, w, s: V(rnd(0.10, 0.20), rnd(0.035, 0.06), rnd(0.13, 0.26)), up: rnd(0.02, 0.13), tilt: rnd(0.35, 0.85) }; });
  const B = Array.from({ length: peb }, () => { const w = rnd(0, 6.283), rr = rnd(0.1, r); return { p: V(at.x + Math.cos(w) * rr, 0.05, at.z + Math.sin(w) * rr), v: V(Math.cos(w) * rnd(0.5, 3), rnd(2.5, 7), Math.sin(w) * rnd(0.5, 3)), s: rnd(0.012, 0.055), q: new THREE.Euler(rnd(0, 6), rnd(0, 6), 0), w: rnd(-8, 8) }; });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); let t = 0;
  return fx.add({ update: (dt) => { t += dt; const u = t / life; if (u >= 1) return false; const k = 1 - Math.pow(1 - Math.min(1, t / 0.16), 3), out = u > 0.85 ? (1 - u) / 0.15 : 1;
    S.forEach((s, i) => { E.set(0, -s.w + Math.PI / 2, 0); Q.setFromEuler(E).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), s.tilt * k)); M.compose(V(s.x, s.up * k * out - 0.1 * (1 - out), s.z), Q, s.s); a.setMatrixAt(i, M); });
    B.forEach((b, i) => { b.v.y -= (b.v.y > -0.4 && b.v.y < 1.2 ? 3.2 : 10) * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < b.s) { b.p.y = b.s; b.v.multiplyScalar(0.3); b.v.y = Math.abs(b.v.y); if (b.v.y < 0.3) { b.v.set(0, 0, 0); b.w = 0; } } b.q.x += b.w * dt; b.q.y += b.w * 0.7 * dt; Q.setFromEuler(b.q); M.compose(b.p, Q, V(b.s, b.s, b.s).multiplyScalar(out)); a.setMatrixAt(n + i, M); });
    a.instanceMatrix.needsUpdate = true; return true; }, dispose: () => { fx.group.remove(a); g.dispose(); m.dispose(); a.dispose(); } });
}
/** a wall of light and dust rolling out over the floor */
export function shockwave(fx: FxSystem, at: THREE.Vector3, r: number, life: number, color = "#8fd2ff") {
  const g = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true); g.translate(0, 0.5, 0);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, k: { value: 1 }, t: { value: 0 }, h: { value: fx.hdr } }, vertexShader: "varying vec2 u; varying float s; void main(){ u=uv; vec4 p=modelViewMatrix*vec4(position,1.); s=abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)))*smoothstep(.5,2.,-p.z); gl_Position=projectionMatrix*p; }",
    fragmentShader: `uniform vec3 c; uniform float k,t,h; varying vec2 u; varying float s; ${GLSL_NOISE} void main(){ float n=fb3(vec3(cos(u.x*6.283)*4.,sin(u.x*6.283)*4.,u.y*2.-t*3.)); float a=pow(clamp(1.-u.y,0.,1.),2.2)*smoothstep(.15,.75,n+.35*(1.-u.y)); gl_FragColor=vec4(c*a*k*smoothstep(0.,.45,s)*(.7+h*pow(clamp(1.-u.y,0.,1.),9.)),1.); }` });
  const q = new THREE.Mesh(g, m); q.position.set(at.x, 0.01, at.z); q.frustumCulled = false; fx.group.add(q); let t = 0;
  return fx.add({ update: (dt) => { t += dt; const u = t / life; if (u >= 1) return false; const e = 1 - Math.pow(1 - u, 3); q.scale.set(0.2 + r * e, 0.9 * (1 - u * 0.6), 0.2 + r * e); m.uniforms.k.value = (1 - u) * (1 - u); m.uniforms.t.value = t; return true; }, dispose: () => { fx.group.remove(q); g.dispose(); m.dispose(); } });
}
/** the body burns away along a glowing edge: k 0 → 1 (0 puts it back) */
export function burnAway(F: Fighter, color = "#7cc8ff", hdr = 1) {
  const k = { value: 0 }, c = { value: new THREE.Color(color) }, h = { value: hdr }, y0 = { value: 0 };
  for (const m of F.rig.mats as THREE.MeshStandardMaterial[]) {
    if (m.userData.burn) { m.userData.burn.k = k; }
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => { prev?.call(m, s, r); s.uniforms.bK = k; s.uniforms.bC = c; s.uniforms.bH = h; s.uniforms.bY = y0;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 bP;").replace("#include <skinning_vertex>", "#include <skinning_vertex>\nbP=(modelMatrix*vec4(transformed,1.)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 bP; uniform float bK,bH,bY; uniform vec3 bC; ${GLSL_NOISE}`).replace("#include <dithering_fragment>", `#include <dithering_fragment>\nif(bK>0.001){ float n=fb3(bP*9.)*.62+clamp((bP.y-bY)*.45,0.,.38); float e=n-bK*1.12; if(e<0.) discard; float g=smoothstep(.09,0.,e); gl_FragColor.rgb=mix(gl_FragColor.rgb*(1.-.8*smoothstep(.0,.25,bK)),bC*(1.+bH)+vec3(.6)*bH*g,g); }`); };
    m.customProgramCacheKey = () => "burn"; m.needsUpdate = true; m.userData.burn = { k };
  }
  return { set: (v: number) => { k.value = v; }, base: (y: number) => { y0.value = y; } };
}

// ── the storm dragon ─────────────────────────────────────────────────────────
const RINGS = 120, SIDES = 14;
function dragonMat(color: string, hdr: number, body: boolean) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, t: { value: 0 }, h: { value: hdr }, k: { value: 1 }, fl: { value: 0 } },
    vertexShader: `varying vec2 u; varying vec3 n,v,w; void main(){ u=uv; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; n=normalize(mat3(modelMatrix)*normal); v=normalize(cameraPosition-p.xyz); gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: `uniform vec3 c; uniform float t,h,k,fl; varying vec2 u; varying vec3 n,v,w; ${GLSL_NOISE}
      void main(){ vec3 N=normalize(n); if(!gl_FrontFacing) N=-N; float f=pow(clamp(1.-abs(dot(N,normalize(v))),0.,1.),2.6); float up=N.y*.5+.5;
        vec3 col=mix(c*c*.035+vec3(.002),c*c*.17+c*.02,up*up); float vein=0.;
        ${body ? `vec2 q=vec2(u.x*150.,u.y*16.); q.x+=mod(floor(q.y),2.)*.5; vec2 s=fract(q)-vec2(.5); float sc=length(s*vec2(1.,.9)+vec2(.25,0.)); float rim=smoothstep(.42,.60,sc); col*=mix(1.45,.35,rim); col+=c*.20*smoothstep(.34,.10,sc)*up;
        float belly=smoothstep(.32,.18,abs(u.y-.75)); float bar=smoothstep(.35,.5,abs(fract(u.x*78.)-.5)); col=mix(col,(c*.13+vec3(.03))*(1.-.75*bar),belly*.8);
        float e=fb3(vec3(u.x*34.-t*5.,u.y*7.,t*1.4)); vein=smoothstep(.035,.0,abs(e-.5))*(.35+.65*smoothstep(.3,.9,sin(u.x*26.-t*11.)*.5+.5));` : `float e=fb3(w*7.+vec3(0.,-t*2.,t)); vein=smoothstep(.03,.0,abs(e-.5))*.6; col*=.7+.6*e;`}
        col+=c*pow(f,1.35)*(.9+h*.75)+mix(c,vec3(1.),.35)*vein*(.45+h*.55)+fl*(c*.35+vec3(.12))*up; gl_FragColor=vec4(col*k,1.); #include <colorspace_fragment>
      }`.replace("; #include", ";\n#include") });
}
function headGeo() {
  const parts: THREE.BufferGeometry[] = [], jaw: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, p: number[], s = [1, 1, 1], r = [0, 0, 0], to = parts) => { let q = g.index ? g.toNonIndexed() : g; q.scale(s[0], s[1], s[2]); q.rotateX(r[0]); q.rotateY(r[1]); q.rotateZ(r[2]); q.translate(p[0], p[1], p[2]); to.push(q); };
  const sph = () => new THREE.SphereGeometry(1, 14, 10), cone = (h: number, r: number) => { const g = new THREE.ConeGeometry(r, h, 6); g.translate(0, h / 2, 0); return g; };
  const tube = (pts: number[][], r0: number, r1: number, to = parts, seg = 18) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2]))); const g = new THREE.TubeGeometry(c, seg, 1, 7, false); const a = g.attributes.position as THREE.BufferAttribute, q = V(); for (let i = 0; i <= seg; i++) { const o = c.getPointAt(i / seg), r = r0 + (r1 - r0) * (i / seg); for (let j = 0; j <= 7; j++) { const k = i * 8 + j; q.fromBufferAttribute(a, k).sub(o).multiplyScalar(r).add(o); a.setXYZ(k, q.x, q.y, q.z); } } g.computeVertexNormals(); to.push(g.toNonIndexed()); };
  // +z is forward
  put(sph(), [0, 0.05, 0], [0.34, 0.30, 0.42]); put(sph(), [0, 0.02, 0.42], [0.23, 0.16, 0.42]); put(sph(), [0, 0.06, 0.78], [0.19, 0.13, 0.17]);
  for (const s of [-1, 1]) {
    put(sph(), [s * 0.10, 0.15, 0.85], [0.075, 0.06, 0.09]); put(sph(), [s * 0.19, 0.20, 0.24], [0.11, 0.075, 0.24], [0.15, s * 0.12, s * -0.35]); put(sph(), [s * 0.26, -0.04, 0.08], [0.13, 0.17, 0.24]);
    put(sph(), [s * 0.215, 0.115, 0.325], [0.05, 0.034, 0.075], [0, s * 0.25, s * -0.3], glow);
    tube([[s * 0.16, 0.26, 0.02], [s * 0.26, 0.50, -0.22], [s * 0.30, 0.62, -0.62], [s * 0.42, 0.86, -0.98]], 0.07, 0.008); tube([[s * 0.29, 0.58, -0.48], [s * 0.46, 0.66, -0.62], [s * 0.56, 0.84, -0.66]], 0.04, 0.005); tube([[s * 0.27, 0.52, -0.28], [s * 0.36, 0.70, -0.20], [s * 0.38, 0.86, -0.28]], 0.035, 0.005);
    tube([[s * 0.13, 0.08, 0.86], [s * 0.42, 0.16, 0.98], [s * 0.72, 0.02, 0.62], [s * 0.92, 0.20, 0.10], [s * 1.18, 0.04, -0.42], [s * 1.30, 0.22, -0.95]], 0.026, 0.004, parts, 30);
    for (let i = 0; i < 6; i++) put(cone(0.10 - i * 0.006, 0.02), [s * (0.17 - i * 0.004), -0.05 + i * 0.001, 0.80 - i * 0.10], [1, 1, 1], [Math.PI, 0, 0]); put(cone(0.19, 0.03), [s * 0.12, -0.03, 0.87], [1, 1, 1], [Math.PI + 0.12, 0, 0]);
    for (let i = 0; i < 5; i++) put(cone(0.09, 0.018), [s * (0.14 - i * 0.002), 0.03, 0.70 - i * 0.10], [1, 1, 1], [0, 0, 0], jaw); put(cone(0.15, 0.026), [s * 0.10, 0.02, 0.76], [1, 1, 1], [-0.1, 0, 0], jaw);
    for (let i = 0; i < 9; i++) { const a = -0.5 + i * 0.27; put(cone(rnd(0.55, 0.95), 0.075), [s * Math.cos(a) * 0.25, 0.04 + Math.sin(a) * 0.27, -0.12 - (i % 3) * 0.05], [1, 1, 0.5], [-Math.PI / 2 - 0.25 + a * 0.1 + rnd(-0.12, 0.12), s * -(0.55 - a * 0.16), 0]); }
  }
  put(sph(), [0, -0.02, 0.36], [0.17, 0.06, 0.44], [0, 0, 0], jaw); put(sph(), [0, 0, 0.72], [0.13, 0.055, 0.12], [0, 0, 0], jaw); for (let i = 0; i < 5; i++) put(cone(0.30, 0.04), [(i - 2) * 0.05, -0.05, 0.62 - Math.abs(i - 2) * 0.05], [1, 1, 1], [Math.PI - 0.7, 0, (i - 2) * -0.12], jaw);
  put(sph(), [0, -0.05, 0.12], [0.13, 0.09, 0.26], [0, 0, 0], glow);
  const M = (l: THREE.BufferGeometry[]) => { l.forEach((g) => { for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k); }); return mergeGeometries(l, false)!; };
  return { head: M(parts), jaw: M(jaw), glow: M(glow) };
}
let HEAD: ReturnType<typeof headGeo> | null = null;
export interface Dragon { head: THREE.Vector3; light: THREE.PointLight; set: (k: number) => void }
/** a serpent dragon whose head runs along `path`; progress(t) = metres travelled. Its body follows exactly where the head went. */
export function stormDragon(fx: FxSystem, path: THREE.Vector3[], progress: (t: number, len: number) => number, life: number, o: { color?: string; length?: number; radius?: number; head?: number; roar?: (t: number) => number; quiet?: boolean } = {}): Dragon {
  const color = o.color || "#6fc0ff", LEN = o.length ?? 11, R = o.radius ?? 0.36, HS = o.head ?? 1.25; HEAD ||= headGeo();
  const curve = new THREE.CatmullRomCurve3(path, false, "centripetal"); curve.arcLengthDivisions = 600; const total = curve.getLength();
  const grp = new THREE.Group(); fx.group.add(grp); const mb = dragonMat(color, fx.hdr, true), mh = dragonMat(color, fx.hdr, false);
  const N = (RINGS + 1) * (SIDES + 1), pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), idx: number[] = [];
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SIDES; j++) { const k = i * (SIDES + 1) + j; uv[k * 2] = i / RINGS; uv[k * 2 + 1] = j / SIDES; if (i < RINGS && j < SIDES) idx.push(k, k + 1, k + SIDES + 1, k + 1, k + SIDES + 2, k + SIDES + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); const body = new THREE.Mesh(g, mb); body.frustumCulled = false; body.castShadow = false; grp.add(body);
  // the mane down its back: a strip of flames
  const FN = (RINGS + 1) * 2, fp = new Float32Array(FN * 3), fu = new Float32Array(FN * 2), fi: number[] = []; for (let i = 0; i <= RINGS; i++) { fu[i * 4] = i / RINGS; fu[i * 4 + 1] = 0; fu[i * 4 + 2] = i / RINGS; fu[i * 4 + 3] = 1; if (i < RINGS) fi.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.BufferAttribute(fp, 3)); fg.setAttribute("uv", new THREE.BufferAttribute(fu, 2)); fg.setIndex(fi);
  const fm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, t: { value: 0 }, h: { value: fx.hdr }, k: { value: 1 } }, vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `uniform vec3 c; uniform float t,h,k; varying vec2 u; ${GLSL_NOISE} void main(){ float n=fb3(vec3(u.x*62.+t*5.,u.y*1.6-t*2.5,t)); float sp=abs(fract(u.x*34.+u.y*.8)-.5)*2.; float a=smoothstep(u.y,u.y-.45,(1.-sp)*.75+n*.42)*(1.-u.y*.55); gl_FragColor=vec4(c*a*(.55+h*.5*pow(clamp(1.-u.y,0.,1.),2.))*k,1.); }` });
  const fin = new THREE.Mesh(fg, fm); fin.frustumCulled = false; grp.add(fin);
  // head, jaw, burning eyes and throat
  const head = new THREE.Group(), jaw = new THREE.Mesh(HEAD.jaw, mh); const mg = new THREE.MeshBasicMaterial({ color: new THREE.Color("#dff3ff").multiplyScalar(1 + fx.hdr) }); head.add(new THREE.Mesh(HEAD.head, mh), jaw, new THREE.Mesh(HEAD.glow, mg)); jaw.position.set(0, -0.1, 0.06); head.traverse((x) => { x.frustumCulled = false; }); grp.add(head);
  const light = new THREE.PointLight(color, 0, 11, 1.4); grp.add(light);
  // four clawed legs
  const lg = (() => { const l: THREE.BufferGeometry[] = []; const cyl = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => { const h = a.distanceTo(b), q = new THREE.CylinderGeometry(r1, r0, h, 7); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())); q.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); l.push(q.toNonIndexed()); };
    const A = V(0, 0, 0), B = V(0.34, -0.20, -0.20), C = V(0.42, -0.52, 0.06); cyl(A, B, 0.15, 0.09); cyl(B, C, 0.09, 0.055); for (const [x, z] of [[-0.12, 0.2], [0.02, 0.25], [0.15, 0.18], [0.04, -0.16]]) { const D = C.clone().add(V(x, -0.07, z)); cyl(C, D, 0.045, 0.03); cyl(D, D.clone().add(V(x * 0.25, -0.13, z * 0.35)), 0.032, 0.002); } return mergeGeometries(l, false)!; })();
  const legs = [[0.20, 1], [0.20, -1], [0.56, 1], [0.56, -1]].map(([u, s]) => { const m = new THREE.Mesh(lg, mh); const ls = 1.05 * Math.min(1, R / 0.4); m.scale.set(s * ls, ls, ls); m.frustumCulled = false; grp.add(m); return { m, u }; });
  const D: Dragon = { head: V(), light, set: (k) => { mb.uniforms.k.value = mh.uniforms.k.value = fm.uniforms.k.value = k; } };
  const at = (s: number, out: THREE.Vector3) => { const u = Math.max(0, Math.min(1, s / total)); curve.getPointAt(u, out); return out; };
  const P = Array.from({ length: RINGS + 1 }, () => V()), T = V(), X = V(), Y = V(), up = V(0, 1, 0), Mx = new THREE.Matrix4(), q = V(); let t = 0, arc = 0;
  fx.add({ update: (dt) => { t += dt; if (t > life) return false; const s0 = progress(t, total); mb.uniforms.t.value = mh.uniforms.t.value = fm.uniforms.t.value = t;
    for (let i = 0; i <= RINGS; i++) { const u = i / RINGS, s = s0 - u * LEN; at(s, P[i]); if (s < 0) P[i].copy(path[0]).addScaledVector(q.copy(path[1]).sub(path[0]).normalize(), s); }
    X.set(1, 0, 0);
    for (let i = 0; i <= RINGS; i++) { const u = i / RINGS; T.copy(P[Math.max(0, i - 1)]).sub(P[Math.min(RINGS, i + 1)]).normalize();
      // the back stays up where it can, and carries over where it dives
      if (i === 0) { X.crossVectors(up, T); if (X.lengthSq() < 0.02) X.set(1, 0, 0); } else { q.crossVectors(up, T); const w = q.length(); if (q.dot(X) < 0) q.negate(); X.addScaledVector(q, 0.12 * w); } X.addScaledVector(T, -X.dot(T)).normalize(); Y.crossVectors(T, X).normalize();
      const wig = Math.sin(u * 20 - t * 8) * 0.13 * (R / 0.46) * Math.min(1, u * 6) * (1 - u * 0.3); P[i].addScaledVector(X, wig);
      const r = R * (0.62 + 0.38 * Math.min(1, u * 5)) * Math.pow(1 - Math.max(0, (u - 0.32) / 0.68), 0.8) + 0.004;
      for (let j = 0; j <= SIDES; j++) { const a = (j / SIDES) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), k = (i * (SIDES + 1) + j) * 3; nor[k] = X.x * ca + Y.x * sa; nor[k + 1] = X.y * ca + Y.y * sa; nor[k + 2] = X.z * ca + Y.z * sa; pos[k] = P[i].x + nor[k] * r; pos[k + 1] = P[i].y + nor[k + 1] * r * 1.08; pos[k + 2] = P[i].z + nor[k + 2] * r; }
      const f = i * 6, hgt = (R / 0.46) * (0.42 * (1 - u * 0.55) + 0.05) * (1 + 0.15 * Math.sin(u * 60 - t * 12)); fp[f] = P[i].x + Y.x * r * 0.8; fp[f + 1] = P[i].y + Y.y * r * 0.8; fp[f + 2] = P[i].z + Y.z * r * 0.8; const lean = -0.22 * (R / 0.46); fp[f + 3] = fp[f] + Y.x * hgt + T.x * lean; fp[f + 4] = fp[f + 1] + Y.y * hgt + T.y * lean; fp[f + 5] = fp[f + 2] + Y.z * hgt + T.z * lean;
      if (i === 0) { Mx.makeBasis(X, Y, T); head.quaternion.setFromRotationMatrix(Mx); head.position.copy(P[0]).addScaledVector(T, 0.1); head.scale.setScalar(HS); D.head.copy(P[0]).addScaledVector(T, HS * 0.7); }
      for (const L of legs) if (i === Math.round(L.u * RINGS)) { Mx.makeBasis(X, Y, T); L.m.quaternion.setFromRotationMatrix(Mx).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.sin(t * 5 + L.u * 20 + Math.sign(L.m.scale.x)) * 0.35)); L.m.position.copy(P[i]).addScaledVector(X, Math.sign(L.m.scale.x) * r * 0.8).addScaledVector(Y, -r * 0.35); } }
    for (const n of ["position", "normal"]) (g.attributes[n] as THREE.BufferAttribute).needsUpdate = true; fg.attributes.position.needsUpdate = true;
    jaw.rotation.x = 0.12 + 0.55 * (o.roar ? o.roar(t) : 0.5); light.position.copy(D.head); light.intensity = (o.quiet ? 5 : 26) + Math.random() * (o.quiet ? 3 : 14); mb.uniforms.fl.value = mh.uniforms.fl.value = Math.max(0, (mb.uniforms.fl.value as number) - dt * 6); 
    arc += dt * (o.quiet ? 0 : 15); while (arc > 1) { arc--; const i = Math.floor(rnd(2, RINGS * 0.8)), a = P[i].clone().add(V(rnd(-0.4, 0.4), rnd(0, 0.5), rnd(-0.4, 0.4))), b = P[Math.min(RINGS, i + Math.floor(rnd(4, 12)))].clone().add(V(rnd(-0.5, 0.5), rnd(-0.2, 0.6), rnd(-0.5, 0.5))); if (a.y > 0.1 && b.y > 0.1) { bolt(fx, () => a, () => b, { color, width: 0.018, life: 0.12, forks: 2, depth: 4, rough: 0.2 }); if (Math.random() < 0.15) mb.uniforms.fl.value = mh.uniforms.fl.value = 1; } }
    return true; }, dispose: () => { fx.group.remove(grp); g.dispose(); fg.dispose(); lg.dispose(); mb.dispose(); mh.dispose(); fm.dispose(); mg.dispose(); } });
  return D;
}
