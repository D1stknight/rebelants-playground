import dynamic from "next/dynamic";
import Head from "next/head";

const ShuffleGame = dynamic(() => import("../components/EggShuffle/ShuffleGame"), { ssr: false });

export default function ShufflePage() {
  return (
    <>
      <Head>
        <title>Queen&apos;s Egg Shuffle | Rebel Ants Playground</title>
        <meta name="description" content="The Queen marks one of five eggs, the beetles mix them up. Follow the right one and break it open." />
      </Head>
      <ShuffleGame />
    </>
  );
}
