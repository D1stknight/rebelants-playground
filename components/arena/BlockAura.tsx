// components/arena/BlockAura.tsx — Block you can see: a fire of energy round the one who has it. It bursts out when the guard is
// charged, burns for as long as there is Block, gets smaller with every blow it stops, and goes out with the last point. While he powers up it is a solid flame, white at the
// heart, with stones lifting off the ground and dust blown outwards.
import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GLSL_NOISE } from "../fight/mythic";

/** how strong it burns for so much Block */
export const auraOf = (block: number) => (block > 0 ? Math.min(1, 0.26 + block / 27) : 0);

const WHITE = new THREE.Color("#ffffff");
const VERT = "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }";
const FIRE = `uniform vec3 c; uniform float t,k,b,f,p; varying vec2 u; ${GLSL_NOISE}
void main(){ float x=(u.x-.5)*2., y=u.y, n=fb3(vec3(x*2.6,y*3.2-t*2.3,t*.35)), n2=fb3(vec3(x*8.,y*2.6-t*4.2,7.+t*.5));
 float tall=mix(.56,.9,k)+b*.1, w=mix(.36,.47,k)*smoothstep(-.10,.10,y)*(1.-smoothstep(tall*.42,tall,y+(n-.5)*.42)*.98)+b*.07;
 float e=abs(x)-w*(.86+(n-.5)*.75), rim=smoothstep(.20+.12*b,0.,e)*smoothstep(-.34,-.01,e), inner=smoothstep(.02,-.3,e)*.10;
 float a=(rim*(.35+1.15*n2)+inner*(.4+n2))*smoothstep(0.,.05,y)*smoothstep(1.,.86,y)*smoothstep(1.,.86,abs(x))*mix(.30+.34*k,1.,b)*smoothstep(0.,.12,k)*f*(1.-smoothstep(tall*.72,tall*1.06,y+(n-.5)*.35));
 vec3 o=c*a*(1.15+b*.9)+vec3(1.)*pow(clamp(a,0.,1.),3.2)*(.12+b*1.1);
 if(p>.001){ float s1=abs(fract(x*2.1+n*.55+t*.13)-.5)*2., s2=abs(fract(x*4.7-t*.31+n2*.4)-.5)*2.; float top=(.66+.27*s1*s1+.10*s2)*(1.-.42*x*x)*(.94+.06*sin(t*31.)), wide=(.50+.13*sin(y*17.-t*15.+n*5.)*y+.10*s2*y)*smoothstep(-.22,.24,y)*(1.-.55*smoothstep(.45,1.,y));
  float q=min(top-y,(wide-abs(x))*.9), body=smoothstep(0.,.035,q), hot=smoothstep(.05,.30,q), edge=body*(1.-smoothstep(.03,.12,q)); float lick=.72+.5*n2;
  o=mix(o,(f>.9?c*(body*.55+edge*.8)*lick+mix(c,vec3(1.),.6)*hot*(.56+.25*n):c*edge*lick*.5)*smoothstep(0.,.05,y)+c*smoothstep(-.16,.0,q)*.22*f*smoothstep(1.,.9,y)*smoothstep(1.,.85,abs(x)),p); }
 gl_FragColor=vec4(o,1.); }`;
const RING = `uniform vec3 c; uniform float t,k,b; varying vec2 u; ${GLSL_NOISE}
void main(){ vec2 p=(u-.5)*2.; float r=length(p), a=atan(p.y,p.x), n=fb3(vec3(cos(a)*2.4,sin(a)*2.4,t*1.4)); float R=.56+(n-.5)*.09, g=smoothstep(.10,0.,abs(r-R))*.8+smoothstep(.75,.1,r)*.16*(.6+n);
 float s=1.-b, wave=b>0.?smoothstep(.07,0.,abs(r-s*.98))*b*1.5:0.; gl_FragColor=vec4(c*(g*(.25+.5*k)+wave)*smoothstep(1.,.92,r),1.); }`;

const DUST = `uniform vec3 c; uniform float t,p; varying vec2 u; ${GLSL_NOISE}
void main(){ float x=(u.x-.5)*2., y=u.y, n=fb3(vec3(x*3.2-sign(x)*t*1.5,y*3.6-t*.5,t*.4)), n2=fb3(vec3(x*8.-sign(x)*t*2.,y*8.,3.+t*.6));
 float h=(.14+.5*smoothstep(.1,.5,abs(x))*(1.-smoothstep(.45,1.,abs(x))))*(.3+1.4*n), a=smoothstep(h*1.15,h*.1,y)*smoothstep(1.,.45,abs(x))*smoothstep(0.,.14,y)*(.3+.9*n2)*p*.8;
 gl_FragColor=vec4(mix(vec3(.30,.24,.20),vec3(.78,.68,.58),n2)*.55+c*.22,a); }`;
/** the power-up, from its first second to its last: how much of it there is */
const LAST = 1.25, much = (s: number) => (s < 0 || s > LAST ? 0 : Math.min(1, s / 0.1) * Math.min(1, (LAST - s) / 0.4));

export default function BlockAura({ level, burst, color, follow, at, scale = 1 }: { /** 0 … 1 */ level: number; /** goes up by one every time it is charged */ burst: number; color: string; /** burns round this, wherever it goes */ follow?: React.RefObject<THREE.Group>; at?: [number, number, number]; scale?: number }) {
  const g = useRef<THREE.Group>(null), st = useRef({ k: 0, b: 0, up: 9, seen: burst, t: Math.random() * 9, sp: 0 });
  const m = useMemo(() => {
    const o = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: VERT }, c = { value: new THREE.Color() }, t = { value: 0 }, k = { value: 0 }, b = { value: 0 }, p = { value: 0 };
    const geo = new THREE.PlaneGeometry(2.1, 2.75); geo.translate(0, 1.33, 0); const flat = new THREE.PlaneGeometry(2.6, 2.6); flat.rotateX(-Math.PI / 2);
    const low = new THREE.PlaneGeometry(3.4, 1.15); low.translate(0, 0.56, 0);
    return { c, t, k, b, p, low, dust: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: DUST, uniforms: { c, t, p } }), rock: new THREE.DodecahedronGeometry(0.05, 0), stone: new THREE.MeshStandardMaterial({ color: "#5b4a40", roughness: 0.95, flatShading: true }), geo, flat, back: new THREE.ShaderMaterial({ ...o, fragmentShader: FIRE, uniforms: { c, t, k, b, p, f: { value: 1 } } }), front: new THREE.ShaderMaterial({ ...o, fragmentShader: FIRE, uniforms: { c, t, k, b, p, f: { value: 0.34 } } }), ring: new THREE.ShaderMaterial({ ...o, fragmentShader: RING, uniforms: { c, t, k, b } }), streak: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), bit: new THREE.BoxGeometry(0.012, 0.2, 0.012) };
  }, []);
  React.useEffect(() => () => { m.geo.dispose(); m.flat.dispose(); m.back.dispose(); m.front.dispose(); m.ring.dispose(); m.streak.dispose(); m.bit.dispose(); m.low.dispose(); m.dust.dispose(); m.rock.dispose(); m.stone.dispose(); }, [m]);
  const bits = useRef<THREE.InstancedMesh>(null), rocks = useRef<THREE.InstancedMesh>(null), E = useMemo(() => new THREE.Euler(), []), M = useMemo(() => new THREE.Matrix4(), []), P = useMemo(() => new THREE.Vector3(), []), S = useMemo(() => new THREE.Vector3(), []), Q = useMemo(() => new THREE.Quaternion(), []);
  useFrame(({ camera }, raw) => {
    const G = g.current, s = st.current; if (!G) return; const dt = Math.min(raw, 0.05);
    if (burst !== s.seen) { s.seen = burst; s.b = 1; s.up = 0; } s.up += dt; const up = much(s.up); s.b = Math.max(0, s.b - dt / 0.62); s.k += (Math.max(level, s.b > 0.25 ? s.b * 0.8 : 0) - s.k) * Math.min(1, dt * (level > s.k ? 9 : 4.5)); if (level === 0 && s.k < 0.01) s.k = 0;
    G.visible = s.k > 0.01 || s.b > 0 || up > 0; if (!G.visible) return; s.t += dt * (1 + s.b * 0.8);
    if (follow?.current) G.position.copy(follow.current.position); else if (at) G.position.set(at[0], at[1], at[2]); G.position.y = 0.02;
    m.c.value.set(color); m.t.value = s.t; m.k.value = s.k; m.b.value = s.b; m.p.value = up; m.streak.color.set(color).lerp(WHITE, 0.35).multiplyScalar(1.5); m.streak.opacity = Math.min(1, s.k * 1.2);
    const ry = Math.atan2(camera.position.x - G.position.x, camera.position.z - G.position.z), big = 1 + s.b * 0.16; const [back, front, , , dust, stones] = G.children;
    back.rotation.y = front.rotation.y = ry; back.position.set(-Math.sin(ry) * 0.45, 0, -Math.cos(ry) * 0.45); front.position.set(Math.sin(ry) * 0.5, 0, Math.cos(ry) * 0.5); back.scale.set(big, big, 1); front.scale.set(big, big, 1);
    dust.visible = stones.visible = up > 0; if (up > 0) { dust.rotation.y = ry; dust.position.set(Math.sin(ry) * 0.62, 0, Math.cos(ry) * 0.62); m.stone.emissive.set(color).multiplyScalar(0.25);
      const R = rocks.current; if (R) { for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.62 + ((i * 7) % 10) * 0.055, q = s.up - (i % 4) * 0.07, h = q < 0 ? 0 : Math.min(1, q / 0.95), y = (1 - (1 - h) * (1 - h)) * (0.7 + ((i * 3) % 7) * 0.2) - Math.max(0, s.up - 0.98) ** 2 * 9; P.set(Math.cos(a) * r, Math.max(-0.1, y), Math.sin(a) * r); Q.setFromEuler(E.set(s.up * (1.4 + (i % 3)), i + s.up * 2.1, i)); const z = q < 0 ? 0 : 0.42 + ((i * 5) % 8) * 0.1; S.set(z, z * 0.7, z * 1.25); M.compose(P, Q, S); R.setMatrixAt(i, M); } R.instanceMatrix.needsUpdate = true; Q.identity(); } }
    const I = bits.current; if (I) { for (let i = 0; i < 20; i++) { const u = (s.t * (0.55 + (i % 5) * 0.12) + i * 0.137) % 1, a = i * 2.4 + Math.floor(s.t * (0.55 + (i % 5) * 0.12) + i * 0.137) * 1.7, r = 0.42 + ((i * 7) % 10) * 0.034; P.set(Math.cos(a) * r, u * (1.9 + s.b * 0.8), Math.sin(a) * r); const z = Math.sin(u * Math.PI) * (0.3 + s.k * 0.55 + s.b); S.set(z, z, z); M.compose(P, Q, S); I.setMatrixAt(i, M); } I.instanceMatrix.needsUpdate = true; }
  });
  return (
    <group ref={g} scale={scale} visible={false}>
      <mesh geometry={m.geo} material={m.back} renderOrder={3} frustumCulled={false} /><mesh geometry={m.geo} material={m.front} renderOrder={6} frustumCulled={false} />
      <mesh geometry={m.flat} material={m.ring} renderOrder={2} frustumCulled={false} /><instancedMesh ref={bits} args={[m.bit, m.streak, 20]} renderOrder={6} frustumCulled={false} />
      <mesh geometry={m.low} material={m.dust} renderOrder={7} visible={false} frustumCulled={false} /><instancedMesh ref={rocks} args={[m.rock, m.stone, 12]} visible={false} frustumCulled={false} />
    </group>
  );
}
