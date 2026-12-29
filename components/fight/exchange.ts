// components/fight/exchange.ts — one round, told so that everybody can follow it: one fighter strikes, the blow lands, the
// health drops at that moment and the other one feels it; then the answer comes. (Both used to swing on top of each other,
// so blows went through the air and the numbers came before the hit.) Shared by Faction Wars against the computer and PvP.
export type ExSide = "player" | "enemy";
type Move = "attack" | "magic" | "trick" | "defend";
export interface Exchange {
  me: Move; foe: Move;
  /** what my blow takes from him, what his takes from me */
  dealt: number; taken: number;
  /** the blow that ends the fight comes last */
  iFall: boolean; heFalls: boolean;
  /** a blow has landed: show the new health of the one who was hit */
  landed: (hit: ExSide) => void;
  alive?: () => boolean;
}
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** play a move and wait until it has landed (or had the time to) */
async function strike(side: ExSide, move: Move) {
  const f = typeof window === "undefined" ? undefined : (window as any).__fwStrike as ((s: ExSide, m: string) => Promise<void>) | undefined;
  if (f) return f(side, move);
  (window as any)[side === "player" ? "__fw3dPlayPlayer" : "__fw3dPlayEnemy"]?.(move); await wait(520);
}
export async function playExchange(x: Exchange) {
  const ok = () => x.alive?.() !== false, other = (s: ExSide): ExSide => (s === "player" ? "enemy" : "player");
  const move = { player: x.me, enemy: x.foe }, dmg = { player: x.dealt, enemy: x.taken };   // what each one's blow does
  const guard = (s: ExSide) => void strike(s, "defend");
  if (x.me === "defend" && x.foe === "defend") {   // two raised guards: a short trade behind them
    guard("player"); guard("enemy"); await wait(620); if (!ok()) return;
    const last: ExSide = x.heFalls ? "player" : "enemy", first = other(last);
    x.landed(other(first)); await wait(260); if (ok()) x.landed(other(last)); await wait(260); return;
  }
  if (x.me === "defend" || x.foe === "defend") {
    const d: ExSide = x.me === "defend" ? "player" : "enemy", a = other(d), fallsA = d === "player" ? x.heFalls : x.iFall, fallsD = d === "player" ? x.iFall : x.heFalls;
    const blow = async () => { guard(d); await wait(150); if (ok()) await strike(a, move[a]); if (ok()) x.landed(d); };
    // out of the guard he answers, if the round says it hurt
    const answer = async () => { if (dmg[d] > 0) await strike(d, "attack"); if (ok()) x.landed(a); };
    if (fallsD && !fallsA) { await answer(); if (!ok()) return; await wait(380); await blow(); } else { await blow(); if (!ok()) return; await wait(dmg[d] > 0 ? 330 : 0); await answer(); }
    await wait(300); return;
  }
  // both strike: the lighter blow first, the one that decides last
  const last: ExSide = x.heFalls ? "player" : x.iFall ? "enemy" : x.dealt >= x.taken ? "player" : "enemy", first = other(last);
  await strike(first, move[first]); if (!ok()) return; x.landed(last);
  await wait(300); if (!ok()) return;
  await strike(last, move[last]); if (!ok()) return; x.landed(first); await wait(320);
}
