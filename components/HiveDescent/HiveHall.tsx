// components/HiveDescent/HiveHall.tsx
// Where a finishing move happens in Hive Descent: the same tunnel, opened up into a high chamber, because dragons, suns and spirit
// giants need the room. Same rock, ground, crystals and colours as the floor you are on. The tunnel goes on at the back.
import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { Motes } from "./DescentStage";
import type { Biome } from "./biomes";

const TEX = ["/descent/tex/cave_diff.jpg", "/descent/tex/cave_nrm.jpg", "/descent/tex/cave_rough.jpg"];
const rnd = (i: number, k: number) => Math.abs((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1);
const CZ = -4, R = 12.5;                      // the chamber: a rough dome round (0, 0, CZ)
type Mood = { dark: number; flash: number; wind: number; color: string };

export default function HiveHall({ biome, mood }: { biome: Biome; mood: Mood }) {
  const { gl, scene } = useThree(), [map, nrm, rough] = useTexture(TEX) as THREE.Texture[];
  const lights = useRef<THREE.Group>(null), flash = useRef<THREE.PointLight>(null);
  const S = useMemo(() => {
    const tex = (t: THREE.Texture, x: number, y: number, srgb = false) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(x, y); c.anisotropy = 8; if (srgb) c.colorSpace = THREE.SRGBColorSpace; c.needsUpdate = true; return c; };
    const glow = new THREE.Color(biome.particleColor), tint = new THREE.Color("#ffffff").lerp(glow, 0.18), kill: { dispose: () => void }[] = []; const keep = <T extends { dispose: () => void }>(x: T) => { kill.push(x); return x; };
    const rock = (x: number, y: number, c: THREE.ColorRepresentation, side: THREE.Side = THREE.FrontSide) => keep(new THREE.MeshStandardMaterial({ map: keep(tex(map, x, y, true)), normalMap: keep(tex(nrm, x, y)), roughnessMap: keep(tex(rough, x, y)), normalScale: new THREE.Vector2(1.6, 1.6), color: c, roughness: 1, metalness: 0, side, envMapIntensity: 0.25 }));
    const g = new THREE.Group();
    // the dome, lumpy, with the tunnel's mouth left open at the back
    const lump = (a: number, h: number) => Math.sin(a * 3 + h * 2.1) * 0.75 + Math.sin(a * 7 - h * 3.7) * 0.4 + Math.sin(a * 13 + h * 9.1) * 0.2;
    const dome = keep(new THREE.SphereGeometry(R, 96, 44, 0, Math.PI * 2, 0, Math.PI * 0.56)), p = dome.attributes.position, keepTri: number[] = [], ix = dome.index!;
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), a = Math.atan2(v.z, v.x), k = (R + lump(a, v.y / 3)) / R; p.setXYZ(i, v.x * k, v.y * k * 0.96, v.z * k); }
    for (let i = 0; i < ix.count; i += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const n = ix.getX(i + k); x += p.getX(n) / 3; y += p.getY(n) / 3; z += p.getZ(n) / 3; } if (!(z < 0 && Math.hypot(x, (y - 2.6) * 0.85) < 3.3)) keepTri.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); }
    dome.setIndex(keepTri); dome.computeVertexNormals(); const dm = new THREE.Mesh(dome, rock(12, 5, tint, THREE.DoubleSide)); dm.position.z = CZ; g.add(dm);
    const tun = keep(new THREE.CylinderGeometry(4.3, 3.9, 30, 48, 24, true)), q = tun.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z), k = (r + lump(a, y / 4) * 0.4) / r; q.setX(i, x * k); q.setZ(i, z * k); } tun.computeVertexNormals();
    const tm = new THREE.Mesh(tun, rock(5, 6, tint, THREE.BackSide)); tm.rotation.x = Math.PI / 2; tm.position.set(0, 2.6, CZ - R - 13.5); g.add(tm);
    const end = new THREE.Mesh(keep(new THREE.CircleGeometry(5, 24)), keep(new THREE.MeshBasicMaterial({ color: "#000" }))); end.position.set(0, 2.6, CZ - R - 28); g.add(end);
    const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(44, 64)), rock(11, 16, "#a58c7c")); floor.rotation.x = -Math.PI / 2; floor.position.z = -12; floor.receiveShadow = true; g.add(floor);
    const ring = new THREE.Mesh(keep(new THREE.RingGeometry(2.72, 2.8, 72)), keep(new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.35 }))); ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.025, 0); g.add(ring);
    // boulders and hanging rock, in one draw each
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    const many = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, put: (i: number) => [number, number, number, number, number, number, number, number, number]) => { const m = new THREE.InstancedMesh(keep(geo), mat, n); for (let i = 0; i < n; i++) { const [x, y, z, rx, ry, rz, sx, sy, sz] = put(i); m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))); } m.frustumCulled = false; g.add(m); return m; };
    const stone = rock(1.2, 1.2, tint.clone().multiplyScalar(0.8)); stone.flatShading = true;
    const wall = (i: number, r: number, n: number) => { const a = ((i + rnd(i, 1) * 0.7) / n) * Math.PI * 2; return [Math.cos(a) * r, CZ + Math.sin(a) * r, a] as const; }, mouth = (x: number, z: number) => z < CZ - 5 && Math.abs(x) < 3.6;
    many(new THREE.DodecahedronGeometry(1, 1), stone, 54, (i) => { const [x, z] = wall(i, 9.6 + rnd(i, 2) * 2, 54), s = mouth(x, z) ? 0.001 : 0.4 + rnd(i, 3) * 1.1; return [x, s * 0.2, z, rnd(i, 4) * 3, rnd(i, 5) * 3, 0, s, s * (0.7 + rnd(i, 6) * 0.7), s]; });
    many(new THREE.ConeGeometry(1, 1, 7, 3), stone, 46, (i) => { const r = 3 + rnd(i, 7) * 7.5, a = rnd(i, 8) * 6.283, h = 1.2 + rnd(i, 9) * 3, w = 0.16 + rnd(i, 1) * 0.34; return [Math.cos(a) * r, Math.sqrt(Math.max(1, R * R - r * r)) * 0.96 - h / 2 + 0.9, CZ + Math.sin(a) * r, Math.PI, 0, (rnd(i, 3) - 0.5) * 0.2, w, h, w]; });
    // the same crystals as along the tunnel, grown to the size of the place
    const cryst = (hot: number) => keep(new THREE.MeshStandardMaterial({ color: biome.particleColor, emissive: glow, emissiveIntensity: hot, roughness: 0.18, metalness: 0.35, flatShading: true }));
    const spike = (o: number) => (i: number): [number, number, number, number, number, number, number, number, number] => { const c = Math.floor(i / 5), [cx, cz, a] = wall(c * 1.0 + o, 7.9 + rnd(c + o, 2) * 2.4, 13), big = i % 5 === 0 ? 1 : 0.35 + rnd(i, 3) * 0.45, x = cx + (rnd(i, 4) - 0.5) * 1.5, z = cz + (rnd(i, 5) - 0.5) * 1.5, h = mouth(x, z) || z > 3.4 ? 0.001 : (0.9 + rnd(c, 6) * 1.5) * big, w = h * 0.2; return [x, h * 0.55, z, -Math.sin(a) * 0.45 + (rnd(i, 7) - 0.5) * 0.7, rnd(i, 8) * 3, Math.cos(a) * 0.45 + (rnd(i, 9) - 0.5) * 0.7, w, h, w]; };
    many(new THREE.OctahedronGeometry(1, 0), cryst(0.3), 65, spike(0)); many(new THREE.OctahedronGeometry(1, 0), cryst(1.1), 40, spike(0.5));
    // light falling in through a crack in the roof
    const shaft = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.7, 3.4, 13, 32, 1, true)), keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: glow }, k: { value: 1 } }, vertexShader: "varying vec2 u;varying float f;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);vec3 n=normalize(normalMatrix*normal);f=abs(dot(n,normalize(p.xyz)));gl_Position=projectionMatrix*p;}", fragmentShader: "varying vec2 u;varying float f;uniform vec3 c;uniform float k;void main(){float a=pow(f,2.2)*smoothstep(0.,.35,u.y)*(.55+.45*u.y);gl_FragColor=vec4(c*a*.2*k,1.);}" })));
    shaft.position.set(-1.2, 6.2, -6); shaft.rotation.z = -0.12; g.add(shaft);
    // what armour and blades reflect
    const es = new THREE.Scene(), em = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(biome.keyLightColor) }, b: { value: new THREE.Color(biome.skyBottom) }, c: { value: glow } }, vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec3 d;uniform vec3 a,b,c;void main(){vec3 v=normalize(d);vec3 o=b*.6+a*.22*smoothstep(-.2,1.,v.y)+a*1.6*pow(max(0.,dot(v,normalize(vec3(.3,.8,.5)))),14.)+c*1.3*(pow(max(0.,dot(v,normalize(vec3(-1.,.1,-.4)))),24.)+pow(max(0.,dot(v,normalize(vec3(1.,.1,-.4)))),24.));gl_FragColor=vec4(min(o,vec3(1.3)),1.);}" }), eg = new THREE.SphereGeometry(10, 24, 16);
    es.add(new THREE.Mesh(eg, em)); const pm = new THREE.PMREMGenerator(gl), rt = keep(pm.fromScene(es, 0.02)); pm.dispose(); em.dispose(); eg.dispose();
    return { g, env: rt.texture, shaft: shaft.material as THREE.ShaderMaterial, dispose: () => kill.forEach((k) => k.dispose()) };
  }, [map, nrm, rough, biome, gl]);
  useEffect(() => { const was = scene.environment; scene.environment = S.env; return () => { scene.environment = was; S.dispose(); }; }, [scene, S]);
  useFrame(() => {
    // the powers make the cave go dark, and light it up in their own colour
    const d = 1 - mood.dark * 0.45; lights.current?.children.forEach((l) => { (l as THREE.PointLight).intensity = l.userData.i * d; }); S.shaft.uniforms.k.value = d;
    if (flash.current) { flash.current.color.set(mood.color || biome.particleColor); flash.current.intensity = mood.flash * 130; }
  });
  const spots: [number, number, number, string, number][] = [[-7, 2.2, -6, biome.particleColor, 60], [7, 2.2, -5, biome.particleColor, 60], [0, 8.5, -7, biome.keyLightColor, 110], [0, 3, -15, biome.particleColor, 50], [0, 5, 4.5, biome.keyLightColor, 34]];
  return (
    <group><primitive object={S.g} />
      <group ref={lights}>{spots.map(([x, y, z, c, i], k) => <pointLight key={k} position={[x, y, z]} color={c} intensity={i} distance={19} decay={1.7} userData={{ i }} />)}</group>
      <pointLight ref={flash} position={[0, 6, -3]} intensity={0} distance={26} decay={1.5} />
      <Motes color={biome.particleColor} count={90} />
    </group>
  );
}
