// 정규화: 한 칸 크기 · 바닥 중심 · +X 방향 · 동작 이름 idle·walk·attack·hit · 공통 스타일(색·재질).
import { bounds } from './gltf-util.mjs';
import { CHARACTER_KINDS } from './catalog.mjs';

const ROT_Y_90 = [0, Math.SQRT1_2, 0, Math.SQRT1_2]; // +Z 를 +X 로 돌린다

export function normalize(doc, entry, catalog, facing) {
  if (entry.kind === 'gear') return normalizeGear(doc, entry, catalog);
  const root = doc.getRoot();
  const keep = CHARACTER_KINDS.has(entry.kind) ? new Set(catalog.actions) : new Set();
  for (const a of root.listAnimations()) if (!keep.has(a.getName())) a.dispose();

  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const holder = doc.createNode('asset-root');
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    holder.addChild(child);
  }
  scene.addChild(holder);

  if (facing === '+Z') holder.setRotation(ROT_Y_90);
  else if (facing !== '+X') throw new Error(`${entry.id}: 모르는 방향 ${facing}`);

  const b0 = bounds(doc);
  const size = [0, 1, 2].map((i) => b0.max[i] - b0.min[i]);
  const extent = entry.size.fit === 'height' ? size[1] : Math.max(size[0], size[2]);
  if (!(extent > 0)) throw new Error(`${entry.id}: 크기가 0 이다`);
  const s = (entry.size.value * catalog.cell) / extent;
  holder.setScale([s, s, s]);
  const b1 = bounds(doc);
  holder.setTranslation([-(b1.min[0] + b1.max[0]) / 2, -b1.min[1], -(b1.min[2] + b1.max[2]) / 2]);

  restyle(doc, entry, catalog);
  root.setExtras({ asset: { id: entry.id, kind: entry.kind, facing: '+X', cell: catalog.cell, generator: entry.generator.type, styled: true } });
  return doc;
}

/** 장비: 크기·방향을 건드리지 않는다(주인공 모형 안에서 주인공과 같은 변환을 받는다). 색·재질만 공통 스타일을 입힌다. */
function normalizeGear(doc, entry, catalog) {
  const root = doc.getRoot();
  for (const a of root.listAnimations()) a.dispose();
  restyle(doc, entry, catalog);
  root.setExtras({ asset: { id: entry.id, kind: entry.kind, facing: 'native', cell: catalog.cell, generator: entry.generator.type, styled: true } });
  return doc;
}

function restyle(doc, entry, catalog) {
  const tint = catalog.style.tint[entry.kind];
  for (const m of doc.getRoot().listMaterials()) {
    const c = m.getBaseColorFactor();
    m.setBaseColorFactor([c[0] * tint[0], c[1] * tint[1], c[2] * tint[2], c[3]]);
    m.setMetallicFactor(catalog.style.metallic);
    m.setRoughnessFactor(Math.max(m.getRoughnessFactor(), catalog.style.minRoughness));
  }
}
