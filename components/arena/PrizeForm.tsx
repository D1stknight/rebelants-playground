// components/arena/PrizeForm.tsx — a prize that waits: the wallet for an NFT, the address for merch. The address goes straight to the
// server (api/prizes/shipping) and is never kept on this device; only the winner's own sign-in may set it.
import React, { useState } from "react";
import { loadProfile, saveProfile } from "../../lib/profile";

export type Waiting = { wonId: string; claimId: string | null; type: "nft" | "merch"; label: string; prize: any };
const post = async (url: string, body: any) => { const x = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), j = await x.json().catch(() => null); if (!x.ok || !j?.ok) throw new Error(j?.error || "That did not work. Try again."); return j; };

export default function PrizeForm({ pid, w, done }: { pid: string; w: Waiting; done: () => void }) {
  const [wallet, setWallet] = useState(() => { try { return loadProfile()?.walletAddress || ""; } catch { return ""; } }), [ship, setShip] = useState<Record<string, string>>({ country: "US" }), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const id = `${w.wonId}-c`, field = (k: string, p: string, o: any = {}) => <input key={k} value={ship[k] || ""} placeholder={p} aria-label={p} onChange={(e) => setShip({ ...ship, [k]: e.target.value })} {...o} />;
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy) return; const to = wallet.trim(); if (w.type === "nft" && !/^0x[0-9a-fA-F]{40}$/.test(to)) return setMsg("That is not a wallet address: 0x and 40 letters or numbers."); setBusy(true); setMsg("");
    try {
      if (w.type === "nft") { saveProfile({ walletAddress: to }); await post("/api/prizes/claim", { claimId: id, playerId: pid, prize: w.prize, wallet: to, shipping: null }); }
      else { const claimId = w.claimId || id; if (!w.claimId) await post("/api/prizes/claim", { claimId, playerId: pid, prize: w.prize, wallet: null, shipping: null }); await post("/api/prizes/shipping", { claimId, playerId: pid, shipping: ship }); }
      done();
    } catch (x: any) { setMsg(x.message); } setBusy(false);
  };
  return <form className="plb-pf" onSubmit={send}>
    {w.type === "nft" ? <input value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="0x… your wallet" aria-label="Your wallet" autoComplete="off" /> : <>
      {field("name", "Full name", { required: true, autoComplete: "name" })}{field("email", "Email", { required: true, type: "email", autoComplete: "email" })}{field("phone", "Phone", { type: "tel", autoComplete: "tel" })}{field("address1", "Address", { required: true, autoComplete: "address-line1" })}{field("address2", "Address, second line", { autoComplete: "address-line2" })}
      <div>{field("city", "City", { required: true, autoComplete: "address-level2" })}{field("state", "State", { autoComplete: "address-level1" })}</div><div>{field("zip", "ZIP", { required: true, autoComplete: "postal-code" })}{field("country", "Country", { required: true, autoComplete: "country" })}</div></>}
    <button type="submit" className="plb-go" disabled={busy}>{busy ? "Saving" : w.type === "nft" ? "Send it to this wallet" : "Save the address"}</button>{msg && <p className="bad" role="alert">{msg}</p>}
  </form>;
}
