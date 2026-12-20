// 소리만 다시 만든다(모형은 건드리지 않는다): 팩 받기 → 복사·검사 → manifest 의 sounds 칸 · 제3자 목록 쓰기.
// 모형까지 전부 다시 만들려면 `npm run build`.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCatalog } from './catalog.mjs';
import { renderNotices } from './build.mjs';
import { noticesPath, checkOutputs } from './check.mjs';
import { buildSounds } from './sounds.mjs';

const catalog = loadCatalog();
try {
  const sounds = await buildSounds(catalog);
  const mf = join(catalog.outDir, 'manifest.json');
  const m = JSON.parse(readFileSync(mf, 'utf8'));
  writeFileSync(mf, JSON.stringify({ schema: m.schema, cell: m.cell, assets: m.assets, sounds }, null, 2) + '\n');
  writeFileSync(noticesPath(catalog), renderNotices(catalog));
  const again = await checkOutputs(catalog);
  if (again.length) throw new Error(`결과물 검사 실패:\n- ${again.join('\n- ')}`);
  console.log(`소리 ${Object.keys(sounds).length}개 완료`);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
