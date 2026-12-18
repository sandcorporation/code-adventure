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
