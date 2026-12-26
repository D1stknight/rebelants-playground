// components/arena/WalletProof.tsx — "which Rebels are mine": connect a wallet and sign once (api/rebels/prove-wallet).
import React, { useState } from "react";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useAccount, useSignMessage } from "wagmi";

export default function WalletProof({ onDone, buttonStyle }: { onDone: () => void; buttonStyle?: React.CSSProperties }) {
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const { address, isConnected } = useAccount(); const { signMessageAsync } = useSignMessage();
  const prove = async () => {
    if (!address) return; setBusy(true); setMsg("");
    try {
      const w = address.toLowerCase(), a = await (await fetch(`/api/rebels/prove-wallet?wallet=${w}`, { cache: "no-store" })).json(); if (!a?.ok) return setMsg(a?.error || "Try again.");
      const signature = await signMessageAsync({ message: a.message });
      const b = await (await fetch("/api/rebels/prove-wallet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ wallet: w, signature }) })).json();
      if (!b?.ok) return setMsg(b?.error || "Try again."); onDone();
    } catch { setMsg("The wallet did not sign. Try again."); } finally { setBusy(false); }
  };
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      {!isConnected ? <ConnectButton.Custom>{({ openConnectModal }) => <button type="button" style={buttonStyle} onClick={() => openConnectModal?.()}>Connect wallet</button>}</ConnectButton.Custom> : <button type="button" style={buttonStyle} disabled={busy} onClick={prove}>{busy ? "Check your wallet" : "Sign to show my Rebels"}</button>}
      <span>The signature only proves the wallet is yours. Nothing is moved or approved.</span>
      {msg && <span role="status" style={{ color: "#fca5a5" }}>{msg}</span>}
    </div>
  );
}
