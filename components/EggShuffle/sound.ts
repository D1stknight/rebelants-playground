// components/EggShuffle/sound.ts — the throne room by ear: lightning, small quick feet, shells, coins, and the Queen's own voice.
import { BANK, HuntSound } from "../BountyHunters/sound";
const A = "/audio/", F = "/audio/fight/", S = "/siege-war/snd/";
Object.assign(BANK, {
  "e:charge": { f: [[A + "shuffle-charge", 0.45]] }, "e:bolt": { f: [[A + "shuffle-bolt", 0.7], [A + "shuffle-bolt2", 0.7]], any: true }, "e:crack1": { f: [[A + "shuffle-crack1", 0.8]] }, "e:crack2": { f: [[A + "shuffle-crack2", 0.85]] }, "e:crack3": { f: [[A + "shuffle-crack3", 0.9]] }, "e:hatch": { f: [[A + "shuffle-hatch", 0.8], [F + "shatter_1", 0.35]] }, "e:empty": { f: [[F + "shatter_1", 0.5]] },
  "e:coin": { f: [[F + "gold_1", 0.12]], gap: 0.09 }, "e:swing": { f: [[F + "swing_heavy_1", 0.7], [F + "swing_heavy_2", 0.7]], any: true }, "e:hit": { f: [[F + "block_1", 0.45]] }, "e:land": { f: [[F + "swing_punch_2", 0.3]] }, "e:down": { f: [[F + "body_fall_1", 0.4]] }, "e:none": { f: [[A + "prize-none", 0.7]] }, "e:common": { f: [[A + "prize-common", 0.7]] }, "e:rare": { f: [[A + "prize-rare", 0.8]] }, "e:ultra": { f: [[A + "prize-ultra", 0.9]] }, "e:pick": { f: [[F + "seal_1", 0.4]] }, "e:drum": { f: [[S + "taiko", 0.7]] },
});
export class EggSound extends HuntSound {
  lines: Record<string, { file: string; env: number[] }> = {}; voice: AudioBufferSourceNode | null = null; feetT = 0;
  constructor() { super(); try { this.muted = localStorage.getItem("ra:shuffle:muted") === "1"; } catch { /* */ } }
  begin() { if (this.c) return; this.start("shuffle-music", "throne"); void fetch("/queen/voice/lines.json").then((r) => r.json()).then((j) => { this.lines = j.lines || {}; for (const k in this.lines) this.get("/queen/voice/" + this.lines[k].file.replace(/\.mp3$/, "")); }).catch(() => {}); }
  mute(m: boolean) { super.mute(m); try { localStorage.setItem("ra:shuffle:muted", m ? "1" : "0"); } catch { /* */ } }
  /** she says a line; gives back how loud it is over time, for her lips */
  speak(text: string): number[] | null { const l = this.lines[text], b = l && this.bufs["/queen/voice/" + l.file.replace(/\.mp3$/, "")]; if (!l) return null; if (this.c && b && !this.dead) { try { this.voice?.stop(); } catch { /* */ } const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; g.gain.value = 1.15; s.connect(g); g.connect(this.out); s.start(); this.voice = s; } return l.env; }
  /** the feet of the running beetles */
  feet(dt: number, on: boolean, fast: number) { if (!on || !this.c || this.dead) return; this.feetT -= dt; if (this.feetT > 0) return; this.feetT = (0.05 + Math.random() * 0.03) / fast; const c = this.c, n = Math.floor(c.sampleRate * 0.02), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.2)); const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = "bandpass"; f.frequency.value = 1500 + Math.random() * 1700; f.Q.value = 1.5; g.gain.value = 0.16; s.connect(f); f.connect(g); g.connect(this.out); s.start(); }
}
