// @ts-nocheck
// components/Raid3D/army.ts — one faction's soldiers, all drawn in one call: a low-poly version of its Universe fighter,
// moved on the GPU by the recorded sword moves. Factions without a forged fighter yet use the common soldier in their own colour.
import * as THREE from "three";
import { bake } from "../SiegeWar/grunts";
import { NOISE } from "../SiegeWar/world";

export const FPS = 24;
export const CLIPS = { run: "sword_run", idle: "sword_idle", walk: "sword_walk", atk: "sword_down_slash", atk2: "sword_combo", block: "sword_block", hit: "sword_hit", die: "knockdown", cheer: "game_cheer", toss: "game_throw", up: "get_up", bow: "do_bow", nod: "nod_yes", no: "shake_no", look: "look_around", rally: "rallying", clap: "clapping", rest: "idle", ease: "idle", aim: "bow_aim", loose: "bow_shoot", bidle: "bow_idle", brun: "bow_run" };
/** done with free hands: the sword hangs on the back (ease = standing at rest after the battle) */
export const SLUNG = new Set(["bow", "nod", "no", "look", "clap", "cheer", "ease", "aim", "loose", "bidle", "brun"]);
const LOOP = new Set(["run", "idle", "walk", "rest", "ease", "bidle", "brun"]);
const VS = `attribute vec4 aJ,aW,aA;uniform sampler2D tB;varying vec3 vO;varying vec4 vA;
mat4 bm(float j,int r){int x=int(j+.5)*3;vec4 a=texelFetch(tB,ivec2(x,r),0),b=texelFetch(tB,ivec2(x+1,r),0),c=texelFetch(tB,ivec2(x+2,r),0);return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.);}
mat4 sr(int r){return bm(aJ.x,r)*aW.x+bm(aJ.y,r)*aW.y+bm(aJ.z,r)*aW.z+bm(aJ.w,r)*aW.w;}
mat4 sk(){int r=int(aA.x);float f=fract(aA.x);mat4 A=sr(r);if(f<.02)return A;mat4 B=sr(int(aA.y));return A*(1.-f)+B*f;}\n`;
function patch(m, tex, tint, side, wash = 0) {
  m.onBeforeCompile = (s) => {
    s.uniforms.tB = { value: tex }; s.uniforms.uT = { value: tint || new THREE.Color(1, 1, 1) }; s.uniforms.uM = { value: tint ? 1 : 0 }; s.uniforms.uS = { value: side }; s.uniforms.uW = { value: wash }; // wash: how much of his side's colour he takes on, so the armies tell apart from far off
    s.vertexShader = VS + s.vertexShader.replace("#include <beginnormal_vertex>", "mat4 S=sk();vec3 objectNormal=mat3(S)*normal;").replace("#include <begin_vertex>", (m.isMeshDepthMaterial ? "mat4 S=sk();" : "") + "vec3 transformed=(S*vec4(position,1.)).xyz;vO=position;vA=aA;");
    s.fragmentShader = "varying vec3 vO;varying vec4 vA;uniform vec3 uT,uS;uniform float uM,uW;" + NOISE + s.fragmentShader
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nfloat dn=vn3(vO*9.+vA.w*31.);float gone=clamp(-vA.z,0.,1.);if(vA.z>0.&&dn<vA.z*1.1)discard;")
      .replace("#include <color_fragment>", "bool bl=vColor.r>.7&&vColor.g<.55&&vColor.b<.45&&vColor.g>.45*vColor.r;float lm=dot(vColor,vec3(.3,.6,.1));diffuseColor.rgb=bl?vec3(.42,.44,.48):mix(vColor*.95,(lm*1.4+.03)*mix(vec3(1.),uT*1.25+.12,.62),uM);if(!bl)diffuseColor.rgb=mix(diffuseColor.rgb,uS*(lm*1.3+.1),uW);diffuseColor.rgb=mix(diffuseColor.rgb,(vec3(.055,.05,.048)+lm*.16)*mix(vec3(1.),uS+.35,.35),gone);")
      .replace("#include <emissivemap_fragment>", "if(vA.z>0.)totalEmissiveRadiance+=(uS*3.+vec3(1.4,.6,.2))*smoothstep(.12,0.,dn-vA.z*1.1);")
      .replace("#include <opaque_fragment>", "#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "army" + (m.isMeshDepthMaterial ? "d" : ""); return m;
}
export class Army {
  constructor(scene, gltf, clips, swordGeo, max, { tint = null, side, shadow, wash = 0 }) {
    this.b = bake(gltf, clips, swordGeo, CLIPS, SLUNG); this.max = max; this.n = 0; const g = this.b.geo;
    this.aA = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.aA.setUsage(THREE.DynamicDrawUsage); g.setAttribute("aA", this.aA);
    this.m = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 }), this.b.tex, tint, side, wash), max);
    this.m.frustumCulled = false; this.m.castShadow = shadow; this.m.receiveShadow = shadow;
    if (shadow) this.m.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.b.tex, tint, side);
    this.nb = this.b.bones.length; scene.add(this.m);
  }
  dur(c) { return this.b.rows[c].d; }
  /** frame → [row + blend, next row] */
  rowOf(clip, t) { const r = this.b.rows[clip]; const f = LOOP.has(clip) ? (t * FPS) % r.n : Math.min(t * FPS, r.n - 1); const i = Math.floor(f); return [r.r + i + Math.min(0.98, f - i), r.r + (LOOP.has(clip) ? (i + 1) % r.n : Math.min(i + 1, r.n - 1))]; }
  begin() { this.n = 0; }
  put(mat, clip, t, dis, seed) { if (this.n >= this.max) return; const [a, b] = this.rowOf(clip, t); this.m.setMatrixAt(this.n, mat); this.aA.setXYZW(this.n, a, b, dis, seed); this.n++; }
  end() { this.m.count = this.n; this.m.instanceMatrix.needsUpdate = true; this.aA.needsUpdate = true; }
  /** where something strapped to a bone is this frame, relative to the unit (off = metres from the bone in the bind pose) */
  strap(bone, clip, t, off, out) {
    const i = this.b.bones.indexOf("mixamorig_" + bone); const r = Math.floor(this.rowOf(clip, t)[0]); const d = this.b.tex.image.data, k = (r * this.nb + i) * 12;
    out.set(d[k], d[k + 1], d[k + 2], d[k + 3], d[k + 4], d[k + 5], d[k + 6], d[k + 7], d[k + 8], d[k + 9], d[k + 10], d[k + 11], 0, 0, 0, 1);
    const p = new THREE.Vector3().setFromMatrixPosition(this.b.binds[i]).add(off); return out.multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
  }
  dispose() { this.m.geometry.dispose(); this.m.material.dispose(); this.b.tex.dispose(); this.m.dispose(); }
}
