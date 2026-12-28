// @ts-nocheck
// components/Raid3D/field.ts — what a big battle needs besides its men: a flag over every block, arrows in the air, the bow.
import * as THREE from "three";

import { KINDS, SIGN } from "./signs";

const CW = 128, CH = 160;
function atlas(a, e) {
  const c = document.createElement("canvas"); c.width = CW * 7; c.height = CH * 2; const g = c.getContext("2d");
  for (let r = 0; r < 2; r++) KINDS.forEach((k, i) => { const x = i * CW, y = r * CH; g.fillStyle = r ? e : a; g.fillRect(x + 4, y + 4, CW - 8, CH - 8); g.fillStyle = "#12100f"; g.fillRect(x + 12, y + 12, CW - 24, CH - 24); g.save(); g.translate(x + 22, y + 20); g.scale(0.84, 0.84); g.fillStyle = r ? "#ffd9cf" : "#ffffff"; g.fill(new Path2D(SIGN[k]), "evenodd"); g.restore(); });
  for (let r = 0; r < 2; r++) { const x = 6 * CW, y = r * CH; g.fillStyle = r ? e : a; g.fillRect(x + 4, y + 4, CW - 8, CH - 8); g.fillStyle = "#7a1208"; g.fillRect(x + 12, y + 12, CW - 24, CH - 24); g.save(); g.translate(x + 22, y + 26); g.scale(0.84, 0.84); g.fillStyle = "#ffe3da"; g.fill(new Path2D("M20 8L50 38L80 8L92 20L62 50L92 80L80 92L50 62L20 92L8 80L38 50L8 20Z")); g.restore(); } // a lost platoon
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
export class Flags {
  constructor(scene, n, a, e) {
    const q = new THREE.PlaneGeometry(1, 1.25), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute("position", q.attributes.position); g.setAttribute("uv", q.attributes.uv); const A = (k, m) => { const t = new THREE.InstancedBufferAttribute(new Float32Array(n * m), m); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; }; this.o = A("o", 3); this.d = A("d", 4); this.max = n; this.g = g;
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { tA: { value: atlas(a, e) }, cA: { value: new THREE.Color(a) }, cE: { value: new THREE.Color(e) }, k: { value: 1 } },
      vertexShader: "attribute vec3 o;attribute vec4 d;varying vec2 u;varying vec4 D;varying float N;uniform float k;void main(){u=uv;D=d;vec4 m=viewMatrix*vec4(o,1.);N=smoothstep(8.,13.,-m.z);float s=clamp(-m.z*.031,.5,3.4)*k*(d.w>.5?1.35:1.);m.xy+=vec2(position.x,position.y+.5)*s;gl_Position=projectionMatrix*m;}",
      fragmentShader: "uniform sampler2D tA;uniform vec3 cA,cE;varying vec2 u;varying vec4 D;varying float N;void main(){vec4 c=texture2D(tA,vec2((D.x+u.x)/7.,D.y>.5?u.y*.5:.5+u.y*.5));if(D.x<5.5&&u.y<.17&&u.y>.06&&u.x>.08&&u.x<.92){float x=(u.x-.08)/.84;c.rgb=x<D.z?mix(vec3(.9,.12,.05),mix(vec3(.95,.62,.1),vec3(.3,.85,.35),smoothstep(.4,.8,D.z)),smoothstep(.1,.45,D.z)):vec3(.03);}gl_FragColor=vec4(pow(c.rgb,vec3(2.2))*1.15,.96*N*(D.x>5.5?D.z:1.));}" }));
    this.m.frustumCulled = false; this.m.renderOrder = 20; scene.add(this.m); this.l = [];
  }
  begin() { this.l.length = 0; }
  put(x, y, z, kind, enemy, left, on) { if (this.l.length < this.max) this.l.push([x, y, z, kind === "lost" ? 6 : KINDS.indexOf(kind), enemy ? 1 : 0, left, on ? 1 : 0]); }
  end(cam) { const p = cam.position; this.l.sort((a, b) => (b[0] - p.x) ** 2 + (b[2] - p.z) ** 2 - (a[0] - p.x) ** 2 - (a[2] - p.z) ** 2); this.m.material.uniforms.k.value = cam.aspect < 1.1 ? 1.35 : 1; this.l.forEach((q, i) => { this.o.setXYZ(i, q[0], q[1], q[2]); this.d.setXYZW(i, q[3], q[4], q[5], q[6]); }); this.g.instanceCount = this.l.length; this.o.needsUpdate = this.d.needsUpdate = true; }
}

/** arrows: a high arc, then they stay where they land */
export class Arrows {
  constructor(scene, n) { const s = new THREE.CylinderGeometry(0.014, 0.014, 0.86, 4).rotateX(Math.PI / 2); this.n = n; this.i = 0; this.a = Array.from({ length: n }, () => ({ on: 0 })); this.m = new THREE.InstancedMesh(s, new THREE.MeshStandardMaterial({ color: "#a08a62", roughness: 0.85 }), n); this.m.frustumCulled = false; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < n; i++) this.m.setMatrixAt(i, z); scene.add(this.m); this.X = new THREE.Matrix4(); this.p = new THREE.Vector3(); this.q = new THREE.Vector3(); this.r = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.f = new THREE.Vector3(0, 0, 1); }
  fire(from, to) { const d = from.distanceTo(to), t = 1.35 + d * 0.014; this.a[this.i] = { on: 1, t: 0, T: t, from, to, h: 3 + d * 0.26 }; this.i = (this.i + 1) % this.n; }
  at(a, k, out) { return out.lerpVectors(a.from, a.to, k).setY(a.from.y + (a.to.y - a.from.y) * k + Math.sin(k * Math.PI) * a.h); }
  update(dt, land) { this.a.forEach((a, i) => { if (!a.on || a.done) return; a.t += dt; const k = Math.min(1, a.t / a.T); this.at(a, k, this.p); if (k < 1) this.at(a, k + 0.01, this.q).sub(this.p); else { this.at(a, 0.99, this.q); this.q.subVectors(a.to, this.q); a.done = true; this.p.addScaledVector(this.q.clone().normalize(), -0.28); land?.(a.to); } this.r.setFromUnitVectors(this.f, this.q.normalize()); this.s.setScalar(k < 1 ? 1.3 : 0.8); this.m.setMatrixAt(i, this.X.compose(this.p, this.r, this.s)); }); this.m.instanceMatrix.needsUpdate = true; }
}

/** where someone fell his sword stays, stuck in the ground, with a strip of his colour */
export class Swords {
  constructor(scene, n, a, e, blade) { this.n = n; this.i = 0; const M = (color, m, r, x = {}) => new THREE.MeshStandardMaterial({ color, metalness: m, roughness: r, ...x }), I = (g, m) => { const k = new THREE.InstancedMesh(g, m, n); k.frustumCulled = false; k.count = 0; scene.add(k); return k; };
    this.b = I(blade, M("#b9bec6", 0.6, 0.35)); this.r = I(new THREE.PlaneGeometry(0.26, 0.11).translate(0.14, -0.1, 0), M("#ffffff", 0, 0.9, { side: THREE.DoubleSide})); this.cA = new THREE.Color(a); this.cE = new THREE.Color(e); this.X = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.u = new THREE.Euler(); }
  /** none left within r of a place */
  clear(x, z, r) { const e = this.b.instanceMatrix.array, no = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < this.b.count; i++) if (Math.hypot(e[i * 16 + 12] - x, e[i * 16 + 14] - z) < r) { this.b.setMatrixAt(i, no); this.r.setMatrixAt(i, no); } this.b.instanceMatrix.needsUpdate = this.r.instanceMatrix.needsUpdate = true; }
  add(p, enemy) { const i = this.i; this.i = (i + 1) % this.n; this.q.setFromEuler(this.u.set(Math.PI + (Math.random() - 0.5) * 0.7, Math.random() * 6.28, (Math.random() - 0.5) * 0.7)); this.X.compose(new THREE.Vector3(p.x, p.y + 0.82, p.z), this.q, new THREE.Vector3(1.15, 1.15, 1.15)); this.b.setMatrixAt(i, this.X); this.r.setMatrixAt(i, this.X); this.r.setColorAt(i, enemy ? this.cE : this.cA); this.b.count = this.r.count = Math.max(this.b.count, i + 1); this.b.instanceMatrix.needsUpdate = this.r.instanceMatrix.needsUpdate = this.r.instanceColor.needsUpdate = true; }
}

/** a long war bow: up = +X, the string side = +Y (the same frame as The Siege's) */
export function bowGeo() { const pts = []; for (let i = -7; i <= 7; i++) { const x = (i / 7) * 0.78; pts.push(new THREE.Vector3(x, 0.2 * Math.pow(Math.abs(i / 7), 1.5) - (Math.abs(i) === 7 ? 0.03 : 0), 0)); } const b = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.019, 4), s = new THREE.CylinderGeometry(0.005, 0.005, 1.54, 3).rotateZ(Math.PI / 2).translate(0, 0.18, 0); const P = [...b.attributes.position.array, ...s.attributes.position.array], n = b.attributes.position.count, I = [...b.index.array, ...[...s.index.array].map((i) => i + n)]; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; }

