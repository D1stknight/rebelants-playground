// components/AntTunnel/sound.ts — what you hear in the tunnels: the hunt's blows and magic, and the tunnel's own crumbs, crystals, rock and creatures.
import { BANK, HuntSound } from "../BountyHunters/sound";
const F = "/audio/fight/", A = "/audio/";
Object.assign(BANK, {
  "t:crumb": { f: [[A + "collect-crumb", 0.3]], gap: 0.03 }, "t:sugar": { f: [[A + "collect-crumb", 0.55]] }, "t:crystal": { f: [[A + "collect-crystal", 0.7]] }, "t:thing": { f: [[F + "gold_1", 0.5], [A + "collect-crystal", 0.35]] }, "t:heart": { f: [[A + "fw-heal", 0.6]] }, "t:freeze": { f: [[F + "seal_1", 0.7], [F + "shatter_1", 0.25]] }, "t:rush": { f: [[F + "zap_1", 0.5]] },
  "t:crack": { f: [[F + "rocks_1", 0.6]] }, "t:wall": { f: [[A + "wall-break", 0.6], [F + "rocks_1", 0.8]] }, "t:clang": { f: [[F + "block_1", 0.4]], gap: 0.2 }, "t:hurt": { f: [[A + "spider-hit", 0.6], [F + "punch_heavy_1", 0.5]] }, "t:squash": { f: [[F + "slash_hit_1", 0.6], [F + "punch_med_1", 0.6]] }, "t:hit": { f: [[F + "slash_hit_2", 0.6]] }, "t:floor": { f: [[A + "tunnel-win", 0.6]] }, "t:over": { f: [[A + "tunnel-lose", 0.6]] }, "t:win": { f: [[A + "tunnel-win", 0.8]] }, "t:tick": { f: [[F + "block_2", 0.18]] },
});
export class TunnelSound extends HuntSound {
  constructor() { super(); try { this.muted = localStorage.getItem("ra:at:muted") === "1"; } catch { /* */ } }
  mute(m: boolean) { super.mute(m); try { localStorage.setItem("ra:at:muted", m ? "1" : "0"); } catch { /* */ } }
  /** many quick feet: a dry rustle, louder the closer the creature is */
  rustT = 0; rustle(dt: number, near: number) { this.rustT -= dt; if (near > 5 || this.rustT > 0 || !this.c || this.dead) return; this.rustT = 0.055 + Math.random() * 0.05; const c = this.c, n = Math.floor(c.sampleRate * 0.022), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.22)); const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = "bandpass"; f.frequency.value = 1700 + Math.random() * 1600; f.Q.value = 1.6; g.gain.value = 0.16 * Math.pow(1 - near / 5, 1.4); s.connect(f); f.connect(g); g.connect(this.out); s.start(); }
}
