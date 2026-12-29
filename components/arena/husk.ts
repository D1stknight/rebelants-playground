// @ts-nocheck
// components/arena/husk.ts — the look shared by Universe fighters outside The Siege: rim light, hit flash, dissolve, and the ash "husk" for enemies.
import * as THREE from "three";
import { NOISE } from "../SiegeWar/world";
import { bone } from "../SiegeWar/rig";

export type FighterUniforms = { dis: { value: number }; hit: { value: number }; /** charged with energy: how much, which colour */ glow?: { value: number }; glowC?: { value: THREE.Color } };
export const fighterUniforms = (): FighterUniforms => ({ dis: { value: 0 }, hit: { value: 0 }, glow: { value: 0 }, glowC: { value: new THREE.Color("#ffffff") } });

export function dressFighter(root: THREE.Object3D, u: FighterUniforms, husk: boolean, tint: THREE.Color, rot?: { value: number }) {
  root.traverse((o: any) => {
    if (!o.isMesh) return;
    o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true;
    const m = (o.material = o.material.clone());
    if (m.roughness !== undefined) m.roughness = Math.min(m.roughness, 0.62);
    m.onBeforeCompile = (s: any) => {
      Object.assign(s.uniforms, { uD: u.dis, uH: u.hit, uK: { value: husk ? 1 : 0 }, uT: { value: tint }, uR: rot || { value: 0 }, uG: u.glow || { value: 0 }, uGC: u.glowC || { value: tint } });
      s.vertexShader = "varying vec3 vO;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvO=position;");
      s.fragmentShader = "varying vec3 vO;uniform float uD,uH,uK,uR,uG;uniform vec3 uT,uGC;" + NOISE + s.fragmentShader
        .replace("#include <map_fragment>", "#include <map_fragment>\nfloat dn=vn3(vO*11.);if(uD>0.&&dn<uD*1.1)discard;if(uK>.5){float l=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb=mix(vec3(l)*vec3(.62,.54,.56),diffuseColor.rgb*.3,.3);}if(uR>0.){float bl=smoothstep(.62-uR*.4,.75-uR*.3,vn3(vO*6.+3.));diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.62,.42,.5),vec3(.035,.018,.03),bl*.9);}")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif(uK>.5){totalEmissiveRadiance*=0.;float ck=abs(vn3(vO*vec3(13.,9.,13.))-.5);totalEmissiveRadiance+=uT*1.35*smoothstep(.024,0.,ck);}if(uR>0.){float cq=abs(vn3(vO*vec3(9.,7.,9.))-.5);totalEmissiveRadiance+=uT*(.7+uR*1.3)*smoothstep(.012+uR*.016,0.,cq);}if(uD>0.)totalEmissiveRadiance+=(uT*3.+vec3(1.5,.5,.1))*smoothstep(.12,0.,dn-uD*1.1);")
        .replace("#include <opaque_fragment>", "float fr=pow(1.-max(dot(normalize(vViewPosition),normal),0.),3.2);outgoingLight+=fr*uT*.12*uK;outgoingLight+=uH*vec3(2.4,1.5,.9)*(.09+fr*1.1);outgoingLight+=uG*(uGC*(.045+fr*1.5)+vec3(.5)*pow(fr,2.));\n#include <opaque_fragment>");
    };
    m.customProgramCacheKey = () => "uni" + (husk ? 1 : 0) + (rot ? "r" : "");
  });
}

/** the same ash and glowing cracks, on materials somebody else owns (the fight engine) */
export function ashen(m: any, tint: THREE.Color) {
  m.emissiveMap = null; m.emissive?.setRGB(0, 0, 0);
  m.onBeforeCompile = (s: any) => {
    s.uniforms.hT = { value: tint }; s.vertexShader = "varying vec3 hO;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nhO=position;");
    s.fragmentShader = "varying vec3 hO;uniform vec3 hT;" + NOISE + s.fragmentShader
      .replace("#include <map_fragment>", "#include <map_fragment>\n{float l=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb=mix(vec3(l)*vec3(.62,.54,.56),diffuseColor.rgb*.3,.3);}")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n{float ck=abs(vn3(hO*vec3(13.,9.,13.))-.5);totalEmissiveRadiance+=hT*1.1*smoothstep(.024,0.,ck);}");
  };
  m.customProgramCacheKey = () => "ashen"; m.needsUpdate = true;
}

/** Bosses carry a crown of horns; they ride the head bone. */
export function addHorns(body: THREE.Object3D, size = 1) {
  const hd: any = bone(body, "Head"); if (!hd) return;
  body.updateMatrixWorld(true);
  const ws = hd.getWorldScale(new THREE.Vector3()).x, g = new THREE.Group(); g.quaternion.copy(hd.getWorldQuaternion(new THREE.Quaternion()).invert());
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b1a20, roughness: 0.42, metalness: 0.6 });
  for (const sd of [-1, 1]) {
    const pts = Array.from({ length: 9 }, (_, i) => { const k = i / 8; return new THREE.Vector3(sd * (0.13 + 0.27 * Math.sin(k * 1.9)), 0.16 + 0.42 * k * k + 0.06 * k, 0.05 - 0.12 * k).multiplyScalar(size / ws); });
    const cv = new THREE.CatmullRomCurve3(pts), tg = new THREE.TubeGeometry(cv, 18, (0.05 * size) / ws, 8), p = tg.attributes.position, cp = new THREE.Vector3();
    for (let i = 0; i <= 18; i++) { cv.getPointAt(i / 18, cp); const k = 1 - (i / 18) * 0.93; for (let j = 0; j <= 8; j++) { const n = i * 9 + j; p.setXYZ(n, cp.x + (p.getX(n) - cp.x) * k, cp.y + (p.getY(n) - cp.y) * k, cp.z + (p.getZ(n) - cp.z) * k); } }
    tg.computeVertexNormals(); const o = new THREE.Mesh(tg, mat); o.castShadow = true; o.frustumCulled = false; g.add(o);
  }
  hd.add(g);
}
