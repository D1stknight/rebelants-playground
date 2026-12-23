// @ts-nocheck
// components/SiegeWar/stage.ts — the picking screen: everything around the hero standing on the wall. war.ts owns the 3D.
import { FACT, KITS, CHAMPS, STATS } from "./kits";
import { MYTH, COST, COL } from "./mythic";

export const BLADES = {
  eclipse_edge: { n: "Eclipse Edge", d: "The blue bar fills a quarter faster", up: { storm: 1.25 } },
  celestial_fang: { n: "Celestial Fang", d: "Sword and bow hit a quarter harder", up: { blade: 1.25 } },
  whisper_of_dawn: { n: "Whisper of Dawn", d: "Kills on the ground heal you more", up: { leech: 1 } },
  stormbringer_blade: { n: "Stormbringer", d: "Launches land a sixth wider", up: { siege: 1.16 } },
  soulrender: { n: "Soulrender", d: "You reload a fifth faster", up: { reload: 0.8 } },
};
export const SKIES = {
  sunset: { n: "Sunset", lo: [0.1, 0.075, 0.13], hi: [0.022, 0.034, 0.085], hz: [1.5, 0.46, 0.09], moon: [1.9, 2.05, 2.3], sun: 0xffc48a, sunK: 2.7, war: 0xff8a44, warK: 1.7, sky: 0x8a86a8, gnd: 0x4a2a1c, hemK: 1.5, fog: 0x33180f, env: 0.95 },
  night: { n: "Moonlight", lo: [0.03, 0.05, 0.11], hi: [0.01, 0.018, 0.055], hz: [0.16, 0.3, 0.66], moon: [2.3, 2.6, 3.1], sun: 0xa9c4ff, sunK: 2.7, war: 0x6d8cff, warK: 1.0, sky: 0x6076ac, gnd: 0x221c24, hemK: 1.35, fog: 0x0e1626, env: 0.75 },
  storm: { n: "Storm", lo: [0.075, 0.09, 0.11], hi: [0.02, 0.026, 0.038], hz: [0.3, 0.4, 0.46], moon: [0.5, 0.6, 0.7], sun: 0xbfd2e6, sunK: 2.0, war: 0x86a4c4, warK: 1.0, sky: 0x8794a6, gnd: 0x262320, hemK: 1.45, fog: 0x1c242c, env: 0.8 },
  blood: { n: "Blood moon", lo: [0.13, 0.022, 0.045], hi: [0.045, 0.008, 0.03], hz: [1.25, 0.12, 0.06], moon: [3.2, 0.7, 0.4], sun: 0xff8a70, sunK: 2.4, war: 0xff3a24, warK: 1.6, sky: 0x9a5a68, gnd: 0x320e0e, hemK: 1.4, fog: 0x2a0b0c, env: 0.85 },
};
const $ = (id) => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const DOT = { sunset: "linear-gradient(#5b4a78,#ff9a3c)", night: "linear-gradient(#0c1734,#6f94e8)", storm: "linear-gradient(#2a3440,#9fb4c4)", blood: "linear-gradient(#2a0812,#e23a28)" };

export function stageUI(o) {
  $("fac").innerHTML = "";
  for (const f of FACT) {
    const b = el("button"), im = new Image(); b.dataset.f = f; im.alt = ""; im.src = o.faces + f + ".png"; b.append(im, el("span", "", KITS[f].n)); b.disabled = !CHAMPS[f]; if (b.disabled) b.title = "Not forged yet";
    b.onclick = () => !o.busy() && o.pick(f); $("fac").append(b);
  }
  { const b = el("button", "own"); b.append(el("b", "", "+"), el("span", "", "Your Rebel")); b.onclick = () => { $("gate").hidden = !$("gate").hidden; if (!$("gate").hidden) $("tok").focus(); }; $("fac").append(b); }
  $("gate").onsubmit = async (e) => { e.preventDefault(); const t = $("tok").value.replace(/\D/g, ""); if (t && (await o.bring(t))) $("gate").hidden = true; };
  for (const [id, b] of Object.entries(BLADES)) { const x = el("button"); x.dataset.b = id; x.append(el("b", "", b.n), el("span", "", b.d)); x.onclick = async () => { await o.blade(id); face(o.hero()); }; $("blades").append(x); }
  for (const [id, s] of Object.entries(SKIES)) { const x = el("button"); x.dataset.s = id; const d = el("i"); d.style.background = DOT[id]; x.append(d, s.n); x.onclick = () => { o.sky(id); face(o.hero()); }; $("skies").append(x); }
  $("mv").onclick = () => o.move();
  document.querySelectorAll("#tabs button").forEach((b) => (b.onclick = () => { $("menu").dataset.tab = b.dataset.t; document.querySelectorAll("#tabs button").forEach((q) => q.setAttribute("aria-pressed", q === b)); }));
  function face(h) {
    const k = KITS[h.f], m = MYTH[h.f]; $("title").style.setProperty("--fc", COL[h.f]);
    $("pick").textContent = k.n; $("own").textContent = h.guest ? "Rebel #" + h.token : ""; $("wn").textContent = k.w; $("kit").textContent = k.d;
    $("bars").innerHTML = ["Power", "Range", "Area", "Speed"].map((n, i) => `<div>${n}<i><b style="width:${STATS[h.f][i] * 10}%"></b></i></div>`).join("");
    $("pow").innerHTML = ""; m.forEach(([n, d], i) => { const b = el("button"); b.append(el("em", "", i + 1)); const t = el("span"); t.append(el("b", "", n), el("small", "", d)); const c = el("s"); for (let q = 0; q < 4; q++) c.append(el("i", q <= i ? "on" : "")); c.title = COST[i] + "% of the blue bar"; b.append(t, c); b.onclick = () => o.demo(i); $("pow").append(b); });
    m.forEach(([n], i) => { $("w" + i).textContent = i + 1 + "  " + n; $("t" + i).textContent = n; });
    const bl = o.look.blade || (h.guest ? "" : CHAMPS[h.f]?.s);
    document.querySelectorAll("#fac button[data-f]").forEach((b) => b.setAttribute("aria-pressed", !h.guest && b.dataset.f === h.f)); document.querySelectorAll("#blades button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.b === bl)); document.querySelectorAll("#skies button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.s === o.look.sky));
  }
  return { face };
}
