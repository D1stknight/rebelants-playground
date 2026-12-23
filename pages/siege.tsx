// pages/siege.tsx — The Siege: hold the Ant Citadel against 12 waves of the spider horde.
import React from "react";
import type { NextPage } from "next";
import Head from "next/head";
import Link from "next/link";
import dynamic from "next/dynamic";

const SiegeView = dynamic(() => import("../components/Siege/SiegeView"), { ssr: false, loading: () => <div style={{ aspectRatio: "16 / 9", borderRadius: 14, background: "#140f0a", border: "1px solid rgba(240,166,58,0.18)", display: "flex", alignItems: "center", justifyContent: "center", color: "#a29a88", fontFamily: "'Cinzel', Georgia, serif", letterSpacing: "0.3em", fontSize: 12 }}>RAISING THE WALLS…</div> });

const SiegePage: NextPage = () => (
  <>
    <Head>
      <title>The Siege — Rebel Ants Playground</title>
      <meta name="description" content="Hold the gate of the Ant Citadel against the spider horde. Trebuchets and battlements, 11 defenders, siege towers, beetle rams and the Brood Mother." />
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no" />
    </Head>
    <style dangerouslySetInnerHTML={{ __html: "@import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;700;900&display=swap');" }} />
    <div style={{ minHeight: "100vh", background: "radial-gradient(ellipse at 50% 0%, #2a1c10 0%, #0e0905 65%)", color: "#e9e2d2", padding: "10px 10px 24px" }}>
      <div style={{ maxWidth: 1180, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, fontFamily: "'Cinzel', Georgia, serif" }}>
          <Link href="/" style={{ color: "#a29a88", textDecoration: "none", fontSize: 12, letterSpacing: "0.25em" }}>← REBEL ANTS</Link>
          <div style={{ fontSize: 11, letterSpacing: "0.3em", color: "#f0a63a", border: "1px solid rgba(240,166,58,0.35)", borderRadius: 999, padding: "4px 12px" }}>12 WAVES · THE BROOD MOTHER</div>
        </div>
        <a href="/siege/war" style={{ display: "block", marginBottom: 10, padding: "12px 16px", borderRadius: 12, background: "#e8a04a", color: "#1a0f04", fontWeight: 800, textDecoration: "none" }}>The new Siege is here: launch from the wall, then jump down and fight. Play it</a>
        <SiegeView />
      </div>
    </div>
  </>
);
export default SiegePage;
