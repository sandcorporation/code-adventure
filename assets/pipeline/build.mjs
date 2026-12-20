// 명령 하나로 모든 에셋을 다시 만들고 검사한다: 받기 → 생성 → 정규화 → 검사 → 결과물·manifest·제3자 목록 쓰기.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { loadCatalog, packsOf, usedPackIds } from './catalog.mjs';
import { GENERATORS } from './generators/index.mjs';
import { normalize } from './normalize.mjs';
import { checkDocument, checkOutputs, noticesPath } from './check.mjs';
import { bounds, triangleCount } from './gltf-util.mjs';
import { fetchPack } from './fetch-kaykit.mjs';
import { buildSounds } from './sounds.mjs';

export function renderNotices(catalog) {
  const used = usedPackIds(catalog);
  const rows = catalog.packs.filter((p) => used.has(p.id));
  return [
    '# 제3자 구성 요소',
    '',
    '모형은 아래 KayKit 팩을 바탕으로 정규화(크기·방향·동작 이름·색·재질 변경)해 만든다. 효과음은 아래 Kenney 팩의 파일을 그대로 쓴다(소리 ID 로 이름만 붙인다). 원본 팩 파일은 저장소에 없다.',
    '',
    '| 팩 | 받은 판 | 만든 이 | 받은 주소 | 라이선스 | 라이선스 파일 |',
    '|---|---|---|---|---|---|',
    ...rows.map((p) => `| ${p.name} | ${p.edition} | ${p.author} | ${p.page} | [${p.license}](${p.licenseUrl}) | [${p.licenseFile.replace('../', '')}](${p.licenseFile.replace('../', '')}) |`),
    '',
    '이 파일은 `assets/assets.yaml` 의 팩 목록에서 `npm run build`(assets/)가 만든다.',
    '',
  ].join('\n');
}

/** generators: 시험에서 생성기를 바꿔 끼울 수 있다. */
export async function buildAll({ catalog = loadCatalog(), generators = GENERATORS, fetchPacks = true, write = true, log = console.log } = {}) {
  const io = new NodeIO();
  const cache = new Map();
  const ctx = { catalog, io, readCached: async (f) => (cache.has(f) ? cache.get(f) : (cache.set(f, io.read(f)), cache.get(f))) };
  if (fetchPacks) {
    const need = new Set(catalog.assets.filter((a) => a.generator.type === 'kaykit').flatMap((a) => packsOf(catalog, a)));
    for (const pack of catalog.packs.filter((p) => need.has(p.id))) await fetchPack(pack);
  }
  const problems = [];
  const manifest = {};
  const docs = [];
  for (const entry of catalog.assets) {
    const gen = generators[entry.generator.type];
    if (!gen) {
      problems.push(`${entry.id}: 모르는 생성기 ${entry.generator.type}`);
      continue;
    }
    const doc = normalize(await gen.generate(entry, ctx), entry, catalog, gen.facing);
    const p = checkDocument(doc, entry, catalog);
    problems.push(...p);
    const b = bounds(doc);
    manifest[entry.id] = { file: `models/${entry.id}.glb`, kind: entry.kind, size: [0, 1, 2].map((i) => +(b.max[i] - b.min[i]).toFixed(3)), triangles: triangleCount(doc), actions: entry.actions ?? [], generator: entry.generator.type };
    docs.push([entry, doc]);
    log(`${p.length ? '✗' : '✓'} ${entry.id} (${entry.generator.type})`);
  }
  if (problems.length) throw new Error(`에셋 검사 실패:\n- ${problems.join('\n- ')}`);
  if (write) {
    rmSync(join(catalog.outDir, 'models'), { recursive: true, force: true });
    mkdirSync(join(catalog.outDir, 'models'), { recursive: true });
    for (const [entry, doc] of docs) await io.write(join(catalog.outDir, 'models', `${entry.id}.glb`), doc);
    const sounds = await buildSounds(catalog, { fetchPacks, log });
    writeFileSync(join(catalog.outDir, 'manifest.json'), JSON.stringify({ schema: 1, cell: catalog.cell, assets: manifest, sounds }, null, 2) + '\n');
    writeFileSync(noticesPath(catalog), renderNotices(catalog));
    const again = await checkOutputs(catalog);
    if (again.length) throw new Error(`결과물 검사 실패:\n- ${again.join('\n- ')}`);
  }
  return manifest;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const m = await buildAll();
    console.log(`에셋 ${Object.keys(m).length}개 완료`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
