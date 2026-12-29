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
  // most tracks (fingers above all) stand still for a whole clip: one key is enough, and nothing at all if it is the rest pose.
  // Clips share their time lines. Both make what follows several times faster.
  const lines = new Map<string, any>();
  for (const a of root.listAnimations()) for (const c of a.listChannels()) {
    const s = c.getSampler(), n = c.getTargetNode(), i = s?.getInput(), o = s?.getOutput(); if (!s || !n || !i || !o || s.getInterpolation() === "CUBICSPLINE") continue;
    const v = o.getArray()!, w = o.getElementSize(), t = i.getArray()!, d = o.getNormalized() ? 1 / 32767 : 1; let still = true; for (let k = w; k < v.length && still; k++) still = Math.abs(v[k] - v[k % w]) * d < 3e-4;
    if (still) {
      const rest = c.getTargetPath() === "rotation" ? n.getRotation() : c.getTargetPath() === "translation" ? n.getTranslation() : null; let same = !!rest; if (rest) for (let k = 0; k < w && same; k++) same = Math.abs(v[k] * d - rest[k]) < 3e-4;
      if (same) { c.dispose(); s.dispose(); continue; } o.setArray(v.slice(0, w)); let z = lines.get("0"); if (!z) lines.set("0", (z = doc.createAccessor().setType("SCALAR").setArray(new Float32Array([0])).setBuffer(buf))); s.setInput(z); continue;
    }
    const key = t.length + ":" + t[0] + ":" + t[t.length - 1] + ":" + t[t.length >> 1], had = lines.get(key); if (had) s.setInput(had); else lines.set(key, i);
  }
  const px = kind === "raid" ? 1024 : 1024;
  await doc.transform(F.weld(), F.simplify({ simplifier: M.MeshoptSimplifier, ratio: kind === "raid" ? 0.3 : 0.36, error: 0.002 }), F.prune(), F.textureCompress({ encoder: sharp, targetFormat: "webp", resize: [px, px], quality: 80 }), F.meshopt({ encoder: M.MeshoptEncoder, level: "high" }));
  return io.writeBinary(doc);
}
