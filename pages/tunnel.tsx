import dynamic from "next/dynamic";

const TunnelGame = dynamic(() => import("../components/AntTunnel/TunnelGame"), { ssr: false });

export default function TunnelPage() {
  return <TunnelGame />;
}
