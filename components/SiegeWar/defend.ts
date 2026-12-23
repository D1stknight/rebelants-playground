// @ts-nocheck
// components/SiegeWar/defend.ts — standing on the wall: what is solid up there (and at its foot), the garrison that
// holds it with you, the oil cauldrons, the map strip.
import * as THREE from "three";
import { TOWERS, DECK_BACK } from "./castle";

export const WALLZ = 13, DECK = 10.05, FRONT = 14.1, BACK = DECK_BACK - 0.7, WIDE = 38;
export const CAULDRONS = [1.9, -32, 32], LADDERS = [-10.9, 10.9, -28.5, 28.5], TREBZ = 21.6, TREBX = [-8.5, 8.5];
const onDeck = [...TOWERS.map((t) => ({ x: t.x, z: t.z, r: t.r + 0.55 })), ...TREBX.map((x) => ({ x, z: TREBZ, r: 1.9 })), ...CAULDRONS.map((x) => ({ x, z: FRONT + 0.15, r: 1.05 }))];
const onGround = [...TOWERS.map((t) => ({ x: t.x, z: t.z, r: t.r + 0.75 }))];
/** pushes p out of anything solid. r = extra body radius */
export function solid(p, deck, r = 0) {
  for (const c of deck ? onDeck : onGround) { let dx = p.x - c.x, dz = p.z - c.z; const l = Math.hypot(dx, dz), m = c.r + r; if (l < m) { if (l < 1e-3) { dx = 0; dz = deck ? 1 : -1; } const k = m / Math.max(l, 1e-3); p.x = c.x + dx * k; p.z = c.z + dz * k; } }
  if (deck) { p.x = Math.min(WIDE, Math.max(-WIDE, p.x)); p.z = Math.min(BACK, Math.max(FRONT, p.z)); } else { p.x = Math.min(40, Math.max(-40, p.x)); p.z = Math.min(10.4, Math.max(-44, p.z)); }
  return p;
}
/** is the stretch of wall at x free to jump from or climb (no round tower in the way)? */
export const openWall = (x) => !TOWERS.some((t) => Math.abs(x - t.x) < t.r + 0.8);
/** keeps the camera out of towers and behind the parapet: how far back (0..1) it may sit between look point and wish */
export function camRoom(L, P, deck) {
  const free = (x, y, z) => { for (const t of TOWERS) if (y < 22 && Math.hypot(x - t.x, z - t.z) < t.r + 0.6) return false; if (y < 19 && y > 5 && Math.abs(Math.abs(x) - 5.68) < 2 && Math.abs(z - 11.6) < 2 && Math.hypot(Math.abs(x) - 5.68, z - 11.6) < 2) return false; if (deck === 2) return true; if (deck) { if (z > BACK + 0.5 && y < DECK + 2) return false; } else if (z > 11) return false; return true; };
  for (let k = 0.12; k <= 1.001; k += 0.08) if (!free(L.x + (P.x - L.x) * k, L.y + (P.y - L.y) * k, L.z + (P.z - L.z) * k)) return Math.max(0.1, k - 0.12); return 1;
}
/** soldiers of the garrison: a post each along the parapet */
export function garrison(n) { const spots = []; for (let x = -36; x <= 36; x += 1.5) if (openWall(x) && !CAULDRONS.some((c) => Math.abs(c - x) < 1.8) && !LADDERS.some((c) => Math.abs(c - x) < 1.4)) spots.push(x); return Array.from({ length: n }, (_, i) => ({ x: spots[Math.floor(((i + 0.5) / n) * spots.length)], z: FRONT + 0.2, hp: 3, t: Math.random() * 5, st: "on", s: Math.random(), cd: 1 + Math.random() * 6, yaw: Math.PI, k: 1.02 })); }
export function buildCauldrons(scene) {
  const iron = new THREE.MeshStandardMaterial({ color: 0x2b2826, roughness: 0.5, metalness: 0.7 }), wood = new THREE.MeshStandardMaterial({ color: 0x4a3018, roughness: 0.85 });
  return CAULDRONS.map((x) => { const g = new THREE.Group(), add = (geo, m, px, py, pz, p = g) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = true; p.add(o); return o; };
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.14, 1.7, 0.14), wood, s * 0.95, 0.85, 0); add(new THREE.BoxGeometry(0.14, 0.14, 1.2), wood, s * 0.95, 0.07, 0); }
    const pot = new THREE.Group(); pot.position.y = 1.35; g.add(pot); const L = [[0.02, -0.62], [0.38, -0.56], [0.66, -0.3], [0.74, 0], [0.68, 0.24], [0.78, 0.3], [0.78, 0.36], [0.64, 0.34]].map((p) => new THREE.Vector2(p[0], p[1])); const body = add(new THREE.LatheGeometry(L, 24), iron, 0, 0, 0, pot); body.material.side = THREE.DoubleSide;
    const oil = add(new THREE.CircleGeometry(0.68, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.42, 0.05) }), 0, 0.22, 0, pot); add(new THREE.CylinderGeometry(0.05, 0.05, 2.1, 8).rotateZ(Math.PI / 2), iron, 0, 0.05, 0, pot);
    g.position.set(x, DECK, FRONT + 0.15); g.scale.setScalar(0.86); scene.add(g); return { x, g, pot, oil, cd: 0, tip: 0 }; });
}
/** the wall from end to end, as a strip on the HUD */
export function drawStrip(cv, d) {
  const w = (cv.width = cv.clientWidth * 2 || 640), h = (cv.height = 56), c = cv.getContext("2d"), X = (x) => ((x + 41) / 82) * w; c.clearRect(0, 0, w, h);
  c.fillStyle = "rgba(6,8,13,.62)"; c.fillRect(0, 0, w, h); c.fillStyle = "#8d8274"; c.fillRect(0, 34, w, 6); for (const t of TOWERS) c.fillRect(X(t.x) - 9, 22, 18, 18);
  for (const p of d.pots) { c.fillStyle = p.cd <= 0 ? "#ff9a3c" : "#5d4a3a"; c.beginPath(); c.arc(X(p.x), 48, 5, 0, 7); c.fill(); }
  for (const l of d.ladders) if (l.up > 0.05) { c.fillStyle = "#ff4a32"; c.fillRect(X(l.x) - 3, 34 - 26 * l.up, 6, 26 * l.up); }
  for (const e of d.eng) { c.fillStyle = "#ffb04a"; c.fillRect(X(e) - 8, 6, 16, 16); }
  for (const g of d.men) { c.fillStyle = "#7fb0ff"; c.fillRect(X(g) - 2, 28, 4, 6); }
  c.fillStyle = "#ff4a32"; for (const g of d.foes) { c.beginPath(); c.arc(X(g), 37, 5.5, 0, 7); c.fill(); }
  c.fillStyle = "#fff"; c.beginPath(); c.moveTo(X(d.x), 24); c.lineTo(X(d.x) - 9, 8); c.lineTo(X(d.x) + 9, 8); c.fill();
}
