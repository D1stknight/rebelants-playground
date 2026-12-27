// @ts-nocheck
// components/SiegeWar/castle.ts — the Citadel, shared by The Siege and The Raid: the stone castle of the first Siege
// (Siege/worldArt.ts, its real stone textures) a little bigger, with a skyline of towers behind it.
import * as THREE from "three";
import { buildCastle, mergeByMaterial, pbr } from "../Siege/worldArt";

export const K = 1.0924, DZ = 15.88;                                   // old wall-walk height 9.2 → 10.05, wall face → z 12.6
export const TOWERS = [-15.5, 15.5, -42, 42].map((x) => ({ x: x * K, z: -6 * K + DZ, r: 4.75 * K })), DOOR_Z = -2.8 * K + DZ, DECK_BACK = 24.7;
export async function castleTex(low, base = "/siege/tex/") {
  const tex = {}, tl = new THREE.TextureLoader(); const one = (n, k) => tl.loadAsync(`${base}${low ? "m/" : ""}${n}_${k}.jpg`).then((t) => { if (k === "a") t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = low ? 2 : 8; tex[n + "_" + k] = t; });
  await Promise.all(["ashlar", "ashlar2", "flag", "wood", "rock"].flatMap((n) => ["a", "n", "r"].map((k) => one(n, k)))); return tex;
}
export function buildCitadel(scene, tex, low) {
  const g = new THREE.Group(), gate = [], torches = []; g.scale.setScalar(K); g.position.z = DZ; scene.add(g);
  buildCastle({ S: g, tex, torch: (x, y, z) => torches.push([x * K, y * K, z * K + DZ]), terrainH: () => 0 }, 400, { low: true, gate });
  for (const m of gate) m.position.z -= 0.48; // out of the stone it was sunk in: the doors show in the arch
  // the city behind: more towers, a second keep, lit windows
  const roof = new THREE.MeshStandardMaterial({ color: 0x7a2a1c, roughness: 0.75 }), win = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.6) }), stone2 = pbr(tex, "ashlar2", { ns: 1.2 });
  const tower = (x, z, r, h, cone) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, h, 24), pbr(tex, "ashlar", { repeat: [r * 1.6, h / 4], ns: 1.2 })); m.position.set(x, h / 2, z); m.castShadow = !low; m.receiveShadow = true; g.add(m); const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.14, r * 1.02, 1.5, 24), stone2); c.position.set(x, h + 0.3, z); g.add(c); const n = Math.round(r * 3.2); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1, 0.6), stone2); b.position.set(x + Math.cos(a) * r * 1.08, h + 1.5, z + Math.sin(a) * r * 1.08); b.rotation.y = -a + Math.PI / 2; g.add(b); } const f = new THREE.Mesh(new THREE.ConeGeometry(r * 1.2, cone, 24), roof); f.position.set(x, h + 1.4 + cone / 2, z); f.castShadow = !low; g.add(f); for (let i = 0; i < 3; i++) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.3), win), a = -Math.PI / 2 + (i - 1) * 0.55; w.position.set(x + Math.cos(a) * r * 1.04, h * (0.6 + 0.12 * (i % 2)), z + Math.sin(a) * r * 1.04); w.lookAt(x + Math.cos(a) * r * 9, w.position.y, z + Math.sin(a) * r * 9); w.position.multiplyScalar(1); g.add(w); } };
  tower(16, 34, 4.2, 33, 10); tower(28, 27, 3.2, 24, 8); tower(-31, 29, 3.6, 28, 9); tower(-22, 44, 5, 42, 13); tower(8, 52, 6, 50, 16); tower(42, 40, 4.6, 34, 11); tower(-48, 38, 4.2, 30, 10); tower(56, 24, 3.4, 23, 8); tower(-60, 22, 3.4, 22, 8);
  tower(20, 44, 5.4, 40, 14); tower(-12, 30, 3, 26, 9);
  const keep = new Set(gate); const rest = new THREE.Group(); [...g.children].forEach((c) => { if (!keep.has(c) && c.isMesh && !c.isInstancedMesh && c.name !== "flag") rest.add(c); });
  const merged = mergeByMaterial(rest); g.add(merged); merged.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; } });
  let flag = g.getObjectByName("flag"); return { g, gate, torches, tick: (t) => { if (flag) flag.rotation.y = Math.sin(t * 1.7) * 0.25; } };
}
