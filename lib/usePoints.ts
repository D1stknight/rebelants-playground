// lib/usePoints.ts
import { useCallback, useEffect, useRef, useState } from "react";

type BalanceRes = {
  playerId: string;
  balance: number;
  earnedToday?: number;
  capBank?: number;
  dailyCap?: number;
  remainingDaily?: number;
  totalEarnRoom?: number;
  signIn?: string;
};

type SpendRes = {
  ok: boolean;
  playerId: string;
  runId?: string;
  balance: number;
  earnedToday?: number;
  capBank?: number;
  dailyCap?: number;
  remainingDaily?: number;
  totalEarnRoom?: number;
  error?: string;
};

type EarnRes = {
  ok: boolean;
  playerId: string;
  balance: number;
  earnedToday?: number;
  capBank?: number;
  dailyCap?: number;
  remainingDaily?: number;
  totalEarnRoom?: number;
  added?: number;
  capped?: boolean;
  error?: string;
};

type DevGrantRes = {
  ok: boolean;
  dev: boolean;
  playerId: string;
  added: number;
  balance: number;
  capBank?: number;
  dailyCap?: number;
  remainingDaily?: number;
  totalEarnRoom?: number;
  error?: string;
};

function clampPid(v: string) {
  return (v || "guest").trim().slice(0, 64) || "guest";
}

export function usePoints(playerId: string) {
  // ✅ Always operate on the latest playerId (guest -> discord -> wallet)
  const playerIdRef = useRef<string>(clampPid(playerId));

  const [balance, setBalance] = useState(0);
  const [earnedToday, setEarnedToday] = useState(0);
  const [capBank, setCapBank] = useState(0);
  const [dailyCap, setDailyCap] = useState(0);
  const [remainingDaily, setRemainingDaily] = useState(0);
  const [totalEarnRoom, setTotalEarnRoom] = useState(0);
  // the sign-in this player still needs on this device (points/balance), or null
  const [needSignIn, setNeedSignIn] = useState<string | null>(null);
  // the run each game's entry fee opened (points/spend): its payout is paid against it (lib/server/gameRuns.ts)
  const runsRef = useRef<Record<string, string>>({});

  const refresh = useCallback(async () => {
    const pid = clampPid(playerIdRef.current);

    const r = await fetch(
      `/api/points/balance?playerId=${encodeURIComponent(pid)}`,
      { cache: "no-store" }
    );

    const j = (await r.json().catch(() => null)) as BalanceRes | null;

    // ✅ Ignore stale balance responses from an older identity.
    // This prevents guest/name/discord balances from overwriting each other after fast login/logout changes.
    if (pid !== clampPid(playerIdRef.current)) return;

    setBalance(Number(j?.balance || 0));
    setNeedSignIn(j?.signIn || null);
    setEarnedToday(Number(j?.earnedToday || 0));
    setCapBank(Number(j?.capBank || 0));
    setDailyCap(Number(j?.dailyCap || 0));
    setRemainingDaily(Number(j?.remainingDaily || 0));
    setTotalEarnRoom(Number(j?.totalEarnRoom || 0));
  }, []);

  // ✅ When playerId changes, clear old visible balance, update ref, and refresh immediately
  useEffect(() => {
    playerIdRef.current = clampPid(playerId);
    setBalance(0);
    setEarnedToday(0);
    setCapBank(0);
    setDailyCap(0);
    setRemainingDaily(0);
    setTotalEarnRoom(0);
    refresh().catch(() => {});
  }, [playerId, refresh]);

  // ✅ OAuth/profile changes can happen right after navigation returns.
  // Refresh once immediately and once shortly after so Discord-linked points appear without a manual page refresh.
  useEffect(() => {
    if (typeof window === "undefined") return;

    const delayedRefresh = () => {
      refresh().catch(() => {});
      window.setTimeout(() => refresh().catch(() => {}), 300);
    };

    window.addEventListener("ra:identity-changed", delayedRefresh);
    window.addEventListener("ra:points-changed", delayedRefresh); // the daily claim in the player bar
    window.addEventListener("pageshow", delayedRefresh);
    window.addEventListener("focus", delayedRefresh);

    return () => {
      window.removeEventListener("ra:identity-changed", delayedRefresh);
      window.removeEventListener("ra:points-changed", delayedRefresh);
      window.removeEventListener("pageshow", delayedRefresh);
      window.removeEventListener("focus", delayedRefresh);
    };
  }, [refresh]);

  const spend = useCallback(
    async (cost: number, reason?: string, level?: string) => {
      const pid = clampPid(playerIdRef.current);

      const r = await fetch("/api/points/spend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId: pid, amount: cost, reason, level }),
      });

      const j = (await r.json().catch(() => null)) as SpendRes | null;

      if (pid !== clampPid(playerIdRef.current)) return (j || { ok: false, playerId: pid, balance, earnedToday }) as SpendRes;

      if (r.ok && j && reason && j.runId) runsRef.current[reason] = j.runId;
      if (r.ok && j && typeof j.balance === "number") {
        setBalance(j.balance);
        setEarnedToday(Number(j.earnedToday ?? earnedToday));
        setCapBank(Number(j.capBank || 0));
        setDailyCap(Number(j.dailyCap || 0));
        setRemainingDaily(Number(j.remainingDaily || 0));
        setTotalEarnRoom(Number(j.totalEarnRoom || 0));
        return j;
      }

      console.warn("spend failed:", r.status, j);
      await refresh();
      return (j || { ok: false, playerId: pid, balance, earnedToday }) as SpendRes;
    },
    [refresh, earnedToday, balance]
  );

  // a game's payout: `game` is the reason its entry fee was paid with, so the run it opened goes along
  const earn = useCallback(
    async (amount: number, game?: string) => {
      const pid = clampPid(playerIdRef.current);

      const r = await fetch("/api/points/earn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId: pid, amount, game, runId: game ? runsRef.current[game] : undefined }),
      });

      const j = (await r.json().catch(() => null)) as EarnRes | null;

      if (pid !== clampPid(playerIdRef.current)) return (j || { ok: false, playerId: pid, balance, earnedToday }) as EarnRes;

      if (r.ok && j && typeof j.balance === "number") {
        setBalance(j.balance);
        setEarnedToday(Number(j.earnedToday ?? earnedToday));
        setCapBank(Number(j.capBank || 0));
        setDailyCap(Number(j.dailyCap || 0));
        setRemainingDaily(Number(j.remainingDaily || 0));
        setTotalEarnRoom(Number(j.totalEarnRoom || 0));
        return j;
      }

      console.warn("earn failed:", r.status, j);
      await refresh();
      return (j || { ok: false, playerId: pid, balance, earnedToday }) as EarnRes;
    },
    [refresh, earnedToday, balance]
  );

  const claimDaily = useCallback(async (amount: number) => {
    return await earn(amount);
  }, [earn]);

  const devGrant = useCallback(
    async (amount: number) => {
      const pid = clampPid(playerIdRef.current);

      const r = await fetch("/api/points/dev-grant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId: pid, amount }),
      });

      const j = (await r.json().catch(() => null)) as DevGrantRes | null;

      if (pid !== clampPid(playerIdRef.current)) return (j || { ok: false, dev: true, playerId: pid, added: 0, balance }) as DevGrantRes;

      if (r.ok && j && typeof j.balance === "number") {
        setBalance(j.balance);
        return j;
      }

      console.warn("devGrant failed:", r.status, j);
      await refresh();
      return (j || { ok: false, dev: true, playerId: pid, added: 0, balance }) as DevGrantRes;
    },
    [refresh, balance]
  );

  const set = useCallback(async (newBalance: number) => {
    setBalance(newBalance);
  }, []);

  // the run a game's entry fee opened (its prize roll or payout goes with it)
  const runOf = useCallback((game: string): string | undefined => runsRef.current[game], []);

  return {
    runOf,
    balance,
    earnedToday,
    capBank,
    dailyCap,
    remainingDaily,
    totalEarnRoom,
    needSignIn,
    spend,
    earn,
    claimDaily,
    devGrant,
    set,
    refresh,
  };
}
