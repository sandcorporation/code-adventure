// glTF 문서 도우미: 크기·폴리곤 수·동작 복사.
import { getBounds } from '@gltf-transform/core';

export function bounds(doc) {
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  return getBounds(scene);
}

export function triangleCount(doc) {
  let n = 0;
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue;
      const idx = prim.getIndices();
      n += (idx ? idx.getCount() : (prim.getAttribute('POSITION')?.getCount() ?? 0)) / 3;
    }
  return n;
}

export function animationNames(doc) {
  return doc.getRoot().listAnimations().map((a) => a.getName());
}

/** src 의 동작 clip 을 dst 문서로 name 이라는 이름으로 복사한다. 채널 대상은 노드 이름으로 맞춘다. */
export function copyClip(srcDoc, clip, dstDoc, name) {
  const src = srcDoc.getRoot().listAnimations().find((a) => a.getName() === clip);
  if (!src) throw new Error(`동작 ${clip} 이(가) 원본에 없다`);
  const nodes = new Map(dstDoc.getRoot().listNodes().map((n) => [n.getName(), n]));
  const buffer = dstDoc.getRoot().listBuffers()[0] ?? dstDoc.createBuffer();
  const anim = dstDoc.createAnimation(name);
  const copyAcc = (acc) => dstDoc.createAccessor().setType(acc.getType()).setArray(acc.getArray().slice()).setBuffer(buffer);
  const samplers = new Map();
  let copied = 0;
  for (const ch of src.listChannels()) {
    const target = nodes.get(ch.getTargetNode()?.getName());
    if (!target) continue; // 뼈대에 없는 노드(장비 등)는 건너뛴다
    const s = ch.getSampler();
    if (!samplers.has(s)) {
      const ns = dstDoc.createAnimationSampler().setInput(copyAcc(s.getInput())).setOutput(copyAcc(s.getOutput())).setInterpolation(s.getInterpolation());
      anim.addSampler(ns);
      samplers.set(s, ns);
    }
    anim.addChannel(dstDoc.createAnimationChannel().setTargetNode(target).setTargetPath(ch.getTargetPath()).setSampler(samplers.get(s)));
    copied++;
  }
  if (copied === 0) throw new Error(`동작 ${clip}: 뼈대 이름이 맞는 채널이 없다`);
  return anim;
}
