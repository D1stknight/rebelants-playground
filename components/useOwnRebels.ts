// Rebels the player forged in Universe (one per faction), for Faction Wars and its PvP. Kept by number; the gate is asked
// again each visit, so on the live site a Rebel that left the wallet cannot be brought.
import { useCallback, useEffect, useRef, useState } from "react";
import { FACTIONS, type FactionId } from "../lib/factionWarsSoloRules";
import { preloadOwn } from "./FactionWarsArena";
import type { OwnRebels } from "./FactionWarsDraft";

export function useOwnRebels() {
  const [own, setOwn] = useState<OwnRebels>({}), ownRef = useRef(own); ownRef.current = own;
  const [arrived, setArrived] = useState<{ f: FactionId; n: number } | null>(null);
  const keepOwn = useCallback((o: OwnRebels) => { ownRef.current = o; setOwn(o); try { localStorage.setItem("ra:fw:own", JSON.stringify(Object.values(o).map(x => x!.token))); } catch { /* */ } }, []);
  const bringOwn = useCallback(async (token: string): Promise<string> => {
    const j = await fetch(`/api/siege/rebel?token=${token}`, { cache: "no-store" }).then(r => r.json()).catch(() => null);
    if (!j?.ok || !FACTIONS[j.faction as FactionId] || !j.light) return j?.error || "That Rebel could not be loaded. Try again.";
    const o = { token: String(token), faction: j.faction as FactionId, body: String(j.light), sword: String(j.weapon || "eclipse_edge"), thumb: j.thumb || null };
    keepOwn({ ...ownRef.current, [o.faction]: o }); try { preloadOwn(o); } catch { /* */ } return "";
  }, [keepOwn]);
  useEffect(() => { let l: string[] = []; try { l = JSON.parse(localStorage.getItem("ra:fw:own") || "[]"); } catch { /* */ } void (async () => { for (const t of (Array.isArray(l) ? l : []).slice(0, 11)) if (/^[0-9]{1,5}$/.test(String(t))) await bringOwn(String(t)); })(); }, [bringOwn]);
  /** brought by hand: he also takes the spot being filled */
  const chooseOwn = useCallback(async (token: string) => { const e = await bringOwn(token); if (!e) { const f = Object.values(ownRef.current).find(o => o!.token === String(token))?.faction; if (f) setArrived(a => ({ f, n: (a?.n || 0) + 1 })); } return e; }, [bringOwn]);
  return { own, keepOwn, arrived, chooseOwn };
}
