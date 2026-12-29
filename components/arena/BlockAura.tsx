// components/arena/BlockAura.tsx — Block you can see: a fire of energy round the one who has it. It bursts out when the guard is
// charged, burns for as long as there is Block, gets smaller with every blow it stops, and goes out with the last point.
import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GLSL_NOISE } from "../fight/mythic";

/** how strong it burns for so much Block */
export const auraOf = (block: number) => (block > 0 ? Math.min(1, 0.26 + block / 27) : 0);

const WHITE = new THREE.Color("#ffffff");
const VERT = "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }";
const FIRE = `uniform vec3 c; uniform float t,k,b,f; varying vec2 u; ${GLSL_NOISE}
void main(){ float x=(u.x-.5)*2., y=u.y, n=fb3(vec3(x*2.6,y*3.2-t*2.3,t*.35)), n2=fb3(vec3(x*8.,y*2.6-t*4.2,7.+t*.5));
 float tall=mix(.56,.9,k)+b*.1, w=mix(.36,.47,k)*smoothstep(-.10,.10,y)*(1.-smoothstep(tall*.42,tall,y+(n-.5)*.42)*.98)+b*.07;
 float e=abs(x)-w*(.86+(n-.5)*.75), rim=smoothstep(.20+.12*b,0.,e)*smoothstep(-.34,-.01,e), inner=smoothstep(.02,-.3,e)*.10;
 float a=(rim*(.35+1.15*n2)+inner*(.4+n2))*smoothstep(0.,.05,y)*smoothstep(1.,.86,y)*smoothstep(1.,.86,abs(x))*mix(.30+.34*k,1.,b)*smoothstep(0.,.12,k)*f;
 gl_FragColor=vec4(c*a*(1.15+b*.9)+vec3(1.)*pow(clamp(a,0.,1.),3.2)*(.12+b*1.1),1.); }`;
const RING = `uniform vec3 c; uniform float t,k,b; varying vec2 u; ${GLSL_NOISE}
void main(){ vec2 p=(u-.5)*2.; float r=length(p), a=atan(p.y,p.x), n=fb3(vec3(cos(a)*2.4,sin(a)*2.4,t*1.4)); float R=.56+(n-.5)*.09, g=smoothstep(.10,0.,abs(r-R))*.8+smoothstep(.75,.1,r)*.16*(.6+n);
 float s=1.-b, wave=b>0.?smoothstep(.07,0.,abs(r-s*.98))*b*1.5:0.; gl_FragColor=vec4(c*(g*(.25+.5*k)+wave)*smoothstep(1.,.92,r),1.); }`;

export default function BlockAura({ level, burst, color, follow, at, scale = 1 }: { /** 0 … 1 */ level: number; /** goes up by one every time it is charged */ burst: number; color: string; /** burns round this, wherever it goes */ follow?: React.RefObject<THREE.Group>; at?: [number, number, number]; scale?: number }) {
  const g = useRef<THREE.Group>(null), st = useRef({ k: 0, b: 0, seen: burst, t: Math.random() * 9, sp: 0 });
  const m = useMemo(() => {
    const o = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: VERT }, c = { value: new THREE.Color() }, t = { value: 0 }, k = { value: 0 }, b = { value: 0 };
    const geo = new THREE.PlaneGeometry(2.1, 2.75); geo.translate(0, 1.33, 0); const flat = new THREE.PlaneGeometry(2.6, 2.6); flat.rotateX(-Math.PI / 2);
    return { c, t, k, b, geo, flat, back: new THREE.ShaderMaterial({ ...o, fragmentShader: FIRE, uniforms: { c, t, k, b, f: { value: 1 } } }), front: new THREE.ShaderMaterial({ ...o, fragmentShader: FIRE, uniforms: { c, t, k, b, f: { value: 0.34 } } }), ring: new THREE.ShaderMaterial({ ...o, fragmentShader: RING, uniforms: { c, t, k, b } }), streak: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), bit: new THREE.BoxGeometry(0.012, 0.2, 0.012) };
  }, []);
  React.useEffect(() => () => { m.geo.dispose(); m.flat.dispose(); m.back.dispose(); m.front.dispose(); m.ring.dispose(); m.streak.dispose(); m.bit.dispose(); }, [m]);
  const bits = useRef<THREE.InstancedMesh>(null), M = useMemo(() => new THREE.Matrix4(), []), P = useMemo(() => new THREE.Vector3(), []), S = useMemo(() => new THREE.Vector3(), []), Q = useMemo(() => new THREE.Quaternion(), []);
  useFrame(({ camera }, raw) => {
    const G = g.current, s = st.current; if (!G) return; const dt = Math.min(raw, 0.05);
    if (burst !== s.seen) { s.seen = burst; s.b = 1; } s.b = Math.max(0, s.b - dt / 0.62); s.k += (Math.max(level, s.b > 0.25 ? s.b * 0.8 : 0) - s.k) * Math.min(1, dt * (level > s.k ? 9 : 4.5)); if (level === 0 && s.k < 0.01) s.k = 0;
    G.visible = s.k > 0.01 || s.b > 0; if (!G.visible) return; s.t += dt * (1 + s.b * 0.8);
    if (follow?.current) G.position.copy(follow.current.position); else if (at) G.position.set(at[0], at[1], at[2]); G.position.y = 0.02;
    m.c.value.set(color); m.t.value = s.t; m.k.value = s.k; m.b.value = s.b; m.streak.color.set(color).lerp(WHITE, 0.35).multiplyScalar(1.5); m.streak.opacity = Math.min(1, s.k * 1.2);
    const ry = Math.atan2(camera.position.x - G.position.x, camera.position.z - G.position.z), big = 1 + s.b * 0.16; const [back, front] = G.children;
    back.rotation.y = front.rotation.y = ry; back.position.set(-Math.sin(ry) * 0.45, 0, -Math.cos(ry) * 0.45); front.position.set(Math.sin(ry) * 0.5, 0, Math.cos(ry) * 0.5); back.scale.set(big, big, 1); front.scale.set(big, big, 1);
    const I = bits.current; if (I) { for (let i = 0; i < 20; i++) { const u = (s.t * (0.55 + (i % 5) * 0.12) + i * 0.137) % 1, a = i * 2.4 + Math.floor(s.t * (0.55 + (i % 5) * 0.12) + i * 0.137) * 1.7, r = 0.42 + ((i * 7) % 10) * 0.034; P.set(Math.cos(a) * r, u * (1.9 + s.b * 0.8), Math.sin(a) * r); const z = Math.sin(u * Math.PI) * (0.3 + s.k * 0.55 + s.b); S.set(z, z, z); M.compose(P, Q, S); I.setMatrixAt(i, M); } I.instanceMatrix.needsUpdate = true; }
  });
  return (
    <group ref={g} scale={scale} visible={false}>
      <mesh geometry={m.geo} material={m.back} renderOrder={3} frustumCulled={false} /><mesh geometry={m.geo} material={m.front} renderOrder={6} frustumCulled={false} />
      <mesh geometry={m.flat} material={m.ring} renderOrder={2} frustumCulled={false} /><instancedMesh ref={bits} args={[m.bit, m.streak, 20]} renderOrder={6} frustumCulled={false} />
    </group>
  );
}
