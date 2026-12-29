// A Rebel forged in Rebel Universe, ready to fight: body, moves, weapon and picture. Who may bring it is checked by the caller
// (pages/api/siege/rebel.ts and the PvP team pick). Reads Universe's public routes only.
import { chosenWeapon, movesOf, newestRig, universe } from "./rebelGate";

const FACTIONS = ["ronin", "samurai", "kenshi", "shogun", "ashigaru", "sohei", "wokou", "buke", "bushi", "warrior", "yamabushi"];
const WEAPON: Record<string, string> = { "Celestial-Fang": "celestial_fang", "Eclipse-Edge": "eclipse_edge", Soulrender: "soulrender", "Stormbringer-Blade": "stormbringer_blade", "Whisper-of-Dawn": "whisper_of_dawn" };
const LEFT = new Set(["soulrender", "stormbringer_blade", "whisper_of_dawn"]); // hilt over the left shoulder
export async function rebelFor(token: string) {
  const [build, nft, chosen] = await Promise.all([newestRig(token), universe(`/api/nft-token?tokenId=${token}`), chosenWeapon(token)]);
  if (!build) return { ok: false as const, status: 404, error: `Rebel #${token} is not forged yet. Forge it in Universe first.` };
  const moves = await movesOf(build.rig); if (!moves) return { ok: false as const, status: 409, error: `Rebel #${token} has no weapon moves yet` };
  const trait = (n: string) => String((nft?.traits || []).find((t: any) => t?.trait_type === n)?.value || "");
  const gang = trait("Gang Names").toLowerCase();
  // its weapon: the owner's choice, else its trait ("-2" = worn over the other shoulder). Arrows are no blade: Eclipse Edge then
  const worn = trait("Weapons"), own = WEAPON[worn.replace(/-2$/, "")], pick = chosen && Object.values(WEAPON).includes(chosen.id) ? chosen : null, weapon = pick?.id || own || "eclipse_edge", side = LEFT.has(weapon) ? "L" : "R";
  const hilt = pick ? pick.hilt : own && /-2$/.test(worn) ? (side === "L" ? "R" : "L") : side;
  return { ok: true as const, token, faction: FACTIONS.includes(gang) ? gang : "ronin", light: `/api/rebels/model?token=${token}&build=${encodeURIComponent(build.buildId)}&kind=fight`, rig: build.rig, moves, weapon, hilt, thumb: build.thumb };
}
