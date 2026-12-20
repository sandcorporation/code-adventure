// KayKit 팩에서 모형을 읽는다(CC0). 캐릭터는 rig 의 동작 4개를 이름 idle·walk·attack·hit 로 붙인다.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { VENDOR_DIR } from '../catalog.mjs';
import { copyClip } from '../gltf-util.mjs';

export function packFile(packId, rel) {
  const root = join(VENDOR_DIR, 'kaykit', packId);
  if (!existsSync(root)) throw new Error(`팩 ${packId} 이(가) 없다. 먼저 \`npm run fetch\` (또는 ${root}.zip 을 직접 두기)`);
  const candidates = [root, ...readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(root, d.name))];
  for (const dir of candidates) if (existsSync(join(dir, rel))) return join(dir, rel);
  throw new Error(`팩 ${packId} 에 ${rel} 이(가) 없다`);
}

export const kaykit = {
  facing: '+Z',
  async generate(entry, ctx) {
    const g = entry.generator;
    const doc = await ctx.io.read(packFile(g.pack, g.file));
    if (g.keep) keepOnly(doc, g.keep, entry.id);
    if (g.rig) {
      const rig = ctx.catalog.rigs[g.rig];
      for (const action of ctx.catalog.actions) {
        const c = rig.clips[action];
        const src = await ctx.readCached(packFile(rig.pack, `Animations/gltf/Rig_${g.rig[0].toUpperCase()}${g.rig.slice(1)}/${c.file}`));
        copyClip(src, c.clip, doc, action);
      }
    }
    return doc;
  },
};

/** 장비: 이름이 `keep` 에 든 부품(메시)만 남긴다. 뼈대는 그대로 두어 주인공 뼈대에 붙일 수 있다. 쓰이지 않게 된 자료는 지운다. */
export function keepOnly(doc, keep, id) {
  const root = doc.getRoot();
  const meshNodes = root.listNodes().filter((n) => n.getMesh());
  const names = new Set(meshNodes.map((n) => n.getMesh().getName()));
  for (const k of keep) if (!names.has(k)) throw new Error(`${id}: 원본에 부품 ${k} 이(가) 없다(있는 것: ${[...names].join(', ')})`);
  for (const n of meshNodes) {
    if (keep.includes(n.getMesh().getName())) continue;
    const mesh = n.getMesh();
    n.dispose();
    mesh.dispose();
  }
  // 어느 속성도 가리키지 않게 된 접근자·재질·질감·이미지를 지운다(질감이 재질보다 늦게 비므로 몇 번 돈다)
  for (let round = 0; round < 3; round++) {
    for (const list of [root.listSkins(), root.listAccessors(), root.listMaterials(), root.listTextures()]) {
      for (const p of list) if (p.listParents().every((x) => x.propertyType === 'Root')) p.dispose();
    }
  }
}
