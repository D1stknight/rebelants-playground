// components/fight/lights.ts — light for the powers and finishers, without adding lights to the scene.
// three.js rebuilds every lit surface when the number of lights changes: a dragon's glow used to freeze the fight for a
// second or more. So a scene keeps a few lights for good (LightPool), and an effect only holds a Glow: the brightest ones
// borrow the real lights, frame by frame.
import * as THREE from "three";

const all = new Set<Glow>();
/** stands in for a PointLight: same colour, intensity, distance, decay */
export class Glow extends THREE.Object3D {
  color: THREE.Color; idle = 0;
  constructor(color: THREE.ColorRepresentation, public intensity = 1, public distance = 0, public decay = 2) { super(); this.color = new THREE.Color(color); all.add(this); }
  dispose() { all.delete(this); }
}
export class LightPool {
  lights: THREE.PointLight[] = []; private held: (Glow | null)[] = [];
  constructor(private scene: THREE.Object3D, n = 3) { for (let i = 0; i < n; i++) { const l = new THREE.PointLight("#fff", 0, 10, 1.5); l.position.set(0, -50, 0); scene.add(l); this.lights.push(l); this.held.push(null); } }
  update() {
    const on: Glow[] = [];
    for (const g of all) {
      let o: THREE.Object3D | null = g, seen = true, top: THREE.Object3D = g; while (o) { if (!o.visible) seen = false; top = o; o = o.parent; }
      if (top !== this.scene) { if (top.type !== "Scene" && ++g.idle > 600) all.delete(g); continue; } // never put in, or taken out with its effect
      g.idle = 0; if (seen && g.intensity > 0.01) on.push(g);
    }
    on.sort((a, b) => b.intensity - a.intensity); on.length = Math.min(on.length, this.lights.length);
    for (let i = 0; i < this.held.length; i++) if (this.held[i] && !on.includes(this.held[i]!)) this.held[i] = null;
    for (const g of on) if (!this.held.includes(g)) this.held[this.held.indexOf(null)] = g;
    this.lights.forEach((l, i) => { const g = this.held[i]; if (!g) { l.intensity = 0; return; } l.color.copy(g.color); l.intensity = g.intensity; l.distance = g.distance; l.decay = g.decay; l.position.setFromMatrixPosition(g.matrixWorld); });
  }
  dispose() { for (const l of this.lights) { this.scene.remove(l); l.dispose(); } }
}
/** three throws a shader away with the last material that used it, and builds it again for the next blow: keep them */
export function keepShaders(gl: THREE.WebGLRenderer) { for (const p of (gl.info.programs || []) as any[]) if (!p.kept) { p.kept = true; p.usedTimes++; } }
