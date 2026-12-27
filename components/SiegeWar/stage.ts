// @ts-nocheck
// components/SiegeWar/stage.ts — the picking screen: everything around the hero standing on the wall. war.ts owns the 3D.
import { FACT, KITS, CHAMPS, STATS } from "./kits";
import { MYTH, COST, COL } from "./mythic";

// every weapon of the game, for everyone. of = the champion who carries it in his picture; the last five are the Forge's.
// up: what it changes (see UP in war.ts): blade = hurt to captains and bosses, reach, wsp = swing speed, storm = blue bar, leech, siege, reload
export const BLADES = {
  night_blade: { n: "Night Blade", of: "ronin", d: "Hits captains and bosses 30% harder", up: { blade: 1.3 } },
  red_katana: { n: "Red Katana", of: "samurai", d: "10% faster and 15% harder", up: { wsp: 1.1, blade: 1.15 } },
  long_blade: { n: "Long Blade", of: "kenshi", d: "Reaches 20% further, 5% faster", up: { reach: 1.2, wsp: 1.05 } },
  crown_tachi: { n: "Crown Tachi", of: "shogun", d: "Blue bar fills 15% faster, launches land 10% wider", up: { storm: 1.15, siege: 1.1 } },
  field_spear: { n: "Field Spear", of: "ashigaru", d: "Reaches 40% further", up: { reach: 1.4 } },
  naginata: { n: "Temple Glaive", of: "sohei", d: "Reaches 30% further, kills heal you a little more", up: { reach: 1.3, leech: 0.4 } },
  sea_cutlass: { n: "Sea Cutlass", of: "wokou", d: "Swings 20% faster", up: { wsp: 1.2 } },
  field_cleaver: { n: "Field Cleaver", of: "buke", d: "Hits 15% harder, you reload 12% faster", up: { blade: 1.15, reload: 0.88 } },
  iron_club: { n: "Iron Club", of: "bushi", d: "Hits 45% harder, a bit slower", up: { blade: 1.45, wsp: 0.94 } },
  great_cleaver: { n: "Great Cleaver", of: "warrior", d: "Hits 70% harder, reaches further, slow", up: { blade: 1.7, reach: 1.2, wsp: 0.84 } },
  soul_staff: { n: "Soul Staff", of: "yamabushi", d: "Blue bar fills 20% faster, reaches 20% further", up: { storm: 1.2, reach: 1.2 } },
  eclipse_edge: { n: "Eclipse Edge", d: "Blue bar fills 25% faster", up: { storm: 1.25 } },
  celestial_fang: { n: "Celestial Fang", d: "Hits 25% harder", up: { blade: 1.25 } },
  whisper_of_dawn: { n: "Whisper of Dawn", d: "Kills on the ground heal you more", up: { leech: 1 } },
  stormbringer_blade: { n: "Stormbringer", d: "Launches land 16% wider", up: { siege: 1.16 } },
  soulrender: { n: "Soulrender", d: "You reload 20% faster", up: { reload: 0.8 } },
};
export const SKIES = {
  sunset: { n: "Sunset", lo: [0.1, 0.075, 0.13], hi: [0.022, 0.034, 0.085], hz: [1.5, 0.46, 0.09], moon: [1.9, 2.05, 2.3], sun: 0xffc48a, sunK: 2.7, war: 0xff8a44, warK: 1.7, sky: 0x8a86a8, gnd: 0x4a2a1c, hemK: 1.5, fog: 0x33180f, env: 0.95 },
  night: { n: "Moonlight", lo: [0.03, 0.05, 0.11], hi: [0.01, 0.018, 0.055], hz: [0.16, 0.3, 0.66], moon: [2.3, 2.6, 3.1], sun: 0xa9c4ff, sunK: 2.7, war: 0x6d8cff, warK: 1.0, sky: 0x6076ac, gnd: 0x221c24, hemK: 1.35, fog: 0x0e1626, env: 0.75 },
  storm: { n: "Storm", lo: [0.075, 0.09, 0.11], hi: [0.02, 0.026, 0.038], hz: [0.3, 0.4, 0.46], moon: [0.5, 0.6, 0.7], sun: 0xbfd2e6, sunK: 2.0, war: 0x86a4c4, warK: 1.0, sky: 0x8794a6, gnd: 0x262320, hemK: 1.45, fog: 0x1c242c, env: 0.8, fogD: 0.012, rain: 1, wind: 0.6, wet: 1, bolts: 1 },
  blood: { n: "Blood moon", lo: [0.13, 0.022, 0.045], hi: [0.045, 0.008, 0.03], hz: [1.25, 0.12, 0.06], moon: [3.2, 0.7, 0.4], sun: 0xff8a70, sunK: 2.4, war: 0xff3a24, warK: 1.6, sky: 0x9a5a68, gnd: 0x320e0e, hemK: 1.4, fog: 0x2a0b0c, env: 0.85 },
  mist: { n: "Morning mist", lo: [0.3, 0.29, 0.31], hi: [0.1, 0.13, 0.19], hz: [0.95, 0.66, 0.42], moon: [1.5, 1.3, 1.1], sun: 0xffe2bc, sunK: 1.7, war: 0xffc48a, warK: 0.8, sky: 0xaab0bc, gnd: 0x3a342e, hemK: 1.6, fog: 0x57534f, env: 0.9, fogD: 0.026, wet: 0.35 },
  rain: { n: "Rain", lo: [0.12, 0.13, 0.16], hi: [0.04, 0.05, 0.075], hz: [0.62, 0.38, 0.2], moon: [0.4, 0.45, 0.5], sun: 0xd6cdbf, sunK: 1.7, war: 0xe0905a, warK: 1.1, sky: 0x8b93a4, gnd: 0x2c2622, hemK: 1.5, fog: 0x272a30, env: 0.85, fogD: 0.0115, rain: 0.55, wind: 0.15, wet: 0.85 },
  snow: { n: "Snow", lo: [0.16, 0.18, 0.24], hi: [0.05, 0.065, 0.11], hz: [0.62, 0.42, 0.32], moon: [1.1, 1.2, 1.4], sun: 0xe6e4f0, sunK: 1.7, war: 0xffa870, warK: 1.0, sky: 0x8e9ab4, gnd: 0x4a4c58, hemK: 1.35, fog: 0x343a48, env: 0.75, fogD: 0.011, flakes: 0.6, wind: 0.12, cover: 0.95 },
  blizzard: { n: "Blizzard", lo: [0.2, 0.22, 0.27], hi: [0.1, 0.12, 0.16], hz: [0.3, 0.32, 0.38], moon: [0.4, 0.45, 0.5], sun: 0xccd6e6, sunK: 1.3, war: 0xa8b8d0, warK: 0.8, sky: 0x929eb2, gnd: 0x50525c, hemK: 1.45, fog: 0x4a5160, env: 0.75, fogD: 0.027, flakes: 1, wind: 1, cover: 1 },
};
const $ = (id) => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

export function stageUI(o) {
  $("fac").innerHTML = "";
  for (const f of FACT) {
    const b = el("button"), im = new Image(); b.dataset.f = f; im.alt = ""; im.src = o.faces + f + ".png"; b.append(im, el("span", "", KITS[f].n)); b.disabled = !CHAMPS[f]; if (b.disabled) b.title = "Not forged yet";
    b.onclick = () => !o.busy() && o.pick(f); $("fac").append(b);
  }
  { const b = el("button", "own"); b.append(el("b", "", "+"), el("span", "", "Your Rebel")); b.onclick = () => { if (window.__warRebels) return window.__warRebels(); $("gate").hidden = !$("gate").hidden; if (!$("gate").hidden) $("tok").focus(); }; $("fac").append(b); }
  $("gate").onsubmit = async (e) => { e.preventDefault(); const t = $("tok").value.replace(/\D/g, ""); if (t) { const er = await o.bring(t); $("gate").hidden = !er; if (er) { $("say").hidden = false; $("say").textContent = er; } } };
  for (const [id, b] of Object.entries(BLADES)) { const x = el("button"); x.dataset.b = id; const im = new Image(); im.src = (window.__warBase || "") + "m/arm_" + id + ".webp"; im.alt = ""; x.append(im, el("b", "", b.n)); x.onclick = async () => { await o.blade(id); face(o.hero()); }; x.onmouseenter = () => tell(id); x.onmouseleave = () => tell(cur); $("blades").append(x); }
  let cur = ""; function tell(id) { const b = BLADES[id]; if (!b) return; $("bld").textContent = ""; $("bld").append(el("b", "", b.n + ". "), b.d + ". " + (b.of ? "The " + KITS[b.of].n + "'s own." : "From the Forge.")); }
  $("mv").onclick = () => o.move();
  document.querySelectorAll("#tabs button").forEach((b) => (b.onclick = () => { $("menu").dataset.tab = b.dataset.t; document.querySelectorAll("#tabs button").forEach((q) => q.setAttribute("aria-pressed", q === b)); }));
  function face(h) {
    const k = KITS[h.f], m = MYTH[h.f]; $("title").style.setProperty("--fc", COL[h.f]);
    $("pick").textContent = k.n; $("own").textContent = h.guest ? "Rebel #" + h.token : ""; $("wn").textContent = k.w; $("kit").textContent = k.d; if (h.f === "ronin") $("kit").append(el("strong", "", " The strongest of all. But no master, so nobody heals you: only the enemies you cut down give you health back."));
    $("bars").innerHTML = ["Power", "Range", "Area", "Speed"].map((n, i) => `<div>${n}<i><b style="width:${STATS[h.f][i] * 10}%"></b></i></div>`).join("");
    $("pow").innerHTML = ""; m.forEach(([n, d], i) => { const b = el("button"); b.append(el("em", "", i + 1)); const t = el("span"); t.append(el("b", "", n), el("small", "", d)); const c = el("s"); for (let q = 0; q < 4; q++) c.append(el("i", q <= i ? "on" : "")); c.title = COST[i] + "% of the blue bar"; b.append(t, c); b.onclick = () => o.demo(i); $("pow").append(b); });
    m.forEach(([n], i) => { $("w" + i).textContent = i + 1 + "  " + n; $("t" + i).textContent = n; });
    const bl = o.look.blade || (h.guest ? h.s : CHAMPS[h.f]?.s);
    document.querySelectorAll("#fac button[data-f]").forEach((b) => b.setAttribute("aria-pressed", !h.guest && b.dataset.f === h.f)); document.querySelectorAll("#blades button").forEach((b) => { b.setAttribute("aria-pressed", b.dataset.b === bl); b.classList.toggle("mine", BLADES[b.dataset.b].of === h.f); b.style.order = b.dataset.b === (h.guest ? h.s : CHAMPS[h.f]?.s) ? -1 : 0; }); cur = bl; tell(bl);
  }
  return { face };
}
