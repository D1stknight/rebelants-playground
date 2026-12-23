// lib/server/lightRig.ts — a forged Rebel weighs about 12 MB; the games need a light copy a phone can load.
// kind "raid": the body only (the raid brings its own moves). kind "fight": the body and the moves The Siege plays.
const FIGHT = new Set(["idle", "run", "jump", "front_flip", "knockdown", "get_up", "sword_idle", "sword_walk", "sword_run", "sword_combo", "sword_combo2", "sword_power_slash", "sword_down_slash", "sword_spin_attack", "sword_jump_attack", "sword_kick", "sword_hit", "sword_block", "bow_idle", "bow_run", "bow_nock", "bow_aim", "bow_aim_idle", "bow_shoot", "game_throw", "game_cheer"]);

const pull = async (u: string) => { const r = await fetch(u, { signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error("rig " + r.status); return new Uint8Array(await r.arrayBuffer()); };

export async function lightRig(rigUrl: string, movesUrl: string | null, kind: "raid" | "fight"): Promise<Uint8Array> {
  const [{ WebIO }, { ALL_EXTENSIONS }, F, M, sharp] = await Promise.all([import("@gltf-transform/core"), import("@gltf-transform/extensions"), import("@gltf-transform/functions"), import("meshoptimizer"), import("sharp").then((m) => m.default)]);
  await Promise.all([M.MeshoptSimplifier.ready, M.MeshoptEncoder.ready, M.MeshoptDecoder.ready]);
  const io = new WebIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": M.MeshoptEncoder, "meshopt.decoder": M.MeshoptDecoder });
  const [rb, mb] = await Promise.all([pull(rigUrl), kind === "fight" && movesUrl ? pull(movesUrl) : null]);
  const doc = await io.readBinary(rb), root = doc.getRoot(), buf = root.listBuffers()[0], keep = kind === "fight" ? FIGHT : new Set<string>();
  const drop = (a: any) => { a.listChannels().forEach((c: any) => c.dispose()); a.listSamplers().forEach((s: any) => s.dispose()); a.dispose(); };
  for (const a of root.listAnimations()) if (!keep.has(a.getName())) drop(a);
  if (mb) {
    const by = new Map(root.listNodes().map((n) => [n.getName(), n] as const)), mv = await io.readBinary(mb);
    for (const a of mv.getRoot().listAnimations()) {
      if (!keep.has(a.getName())) continue; const na = doc.createAnimation(a.getName());
      for (const c of a.listChannels()) {
        const n = by.get(c.getTargetNode()?.getName() || ""), s = c.getSampler(), i = s?.getInput(), o = s?.getOutput(); if (!n || !s || !i || !o) continue;
        const mk = (x: any) => doc.createAccessor().setType(x.getType()).setArray(x.getArray().slice()).setNormalized(x.getNormalized()).setBuffer(buf);
        const ns = doc.createAnimationSampler().setInput(mk(i)).setOutput(mk(o)).setInterpolation(s.getInterpolation());
        na.addSampler(ns).addChannel(doc.createAnimationChannel().setTargetNode(n).setTargetPath(c.getTargetPath() as any).setSampler(ns));
      }
    }
  }
  for (const a of root.listAnimations()) for (const c of a.listChannels()) { const p = c.getTargetPath(), n = c.getTargetNode()?.getName() || ""; if (p === "scale" || (p === "translation" && !/Hips/.test(n))) c.dispose(); }
  const px = kind === "raid" ? 1024 : 1024;
  await doc.transform(F.weld(), F.simplify({ simplifier: M.MeshoptSimplifier, ratio: kind === "raid" ? 0.3 : 0.36, error: 0.002 }), F.resample({ tolerance: 5e-4 }), F.dedup(), F.prune(), F.textureCompress({ encoder: sharp, targetFormat: "webp", resize: [px, px], quality: 80 }), F.meshopt({ encoder: M.MeshoptEncoder, level: "high" }));
  return io.writeBinary(doc);
}
