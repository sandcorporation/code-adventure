// 에셋 파이프라인 시험. 팩 없이 돈다(코드 도형 + 이미 만든 결과물).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadCatalog, parseCatalog, packsOf } from './catalog.mjs';
import { GENERATORS } from './generators/index.mjs';
import { normalize } from './normalize.mjs';
import { checkDocument, checkOutputs, checkNotices } from './check.mjs';
import { buildAll } from './build.mjs';

const catalog = loadCatalog();
const entry = (id) => structuredClone(catalog.assets.find((a) => a.id === id));
const shapeDoc = (e, preset) => GENERATORS.shape.generate({ ...e, generator: { type: 'shape', preset } });

test('목록이 검증을 통과하고 ID 가 겹치지 않는다', () => {
  assert.ok(catalog.assets.length >= 10);
  assert.throws(() => parseCatalog('schema: 1\nactions: [idle]\nassets:\n  - {id: Bad_Id}\n'), /ID 꼴/);
});

test('캐릭터 동작이 빠지면 검사가 실패한다', async () => {
  const e = entry('monster-bat');
  const doc = normalize(await shapeDoc(e, 'bat'), e, catalog, '+X');
  assert.deepEqual(checkDocument(doc, e, catalog), []);
  doc.getRoot().listAnimations().find((a) => a.getName() === 'hit').dispose();
  assert.match(checkDocument(doc, e, catalog).join(), /동작이 빠졌다: hit/);
});

test('한 칸보다 큰 모형이 들어오면 검사가 실패한다', async () => {
  const e = entry('wall');
  e.size = { fit: 'footprint', value: 1.6 };
  const doc = normalize(await shapeDoc(e, 'block'), e, catalog, '+X');
  assert.match(checkDocument(doc, e, catalog).join(), /한 칸을 넘는다/);
  const tall = entry('pillar');
  tall.size = { fit: 'height', value: 3 };
  assert.match(checkDocument(normalize(await shapeDoc(tall, 'block'), tall, catalog, '+X'), tall, catalog).join(), /너무 높다/);
});

test('폴리곤이 한도를 넘으면 검사가 실패한다', async () => {
  const e = entry('chest');
  const tight = { ...catalog, limits: { ...catalog.limits, maxTriangles: { ...catalog.limits.maxTriangles, prop: 5 } } };
  const doc = normalize(await shapeDoc(e, 'block'), e, catalog, '+X');
  assert.match(checkDocument(doc, e, tight).join(), /폴리곤이 너무 많다/);
});

test('정규화하지 않은 모형은 검사가 거른다', async () => {
  const e = entry('monster-bat');
  assert.match(checkDocument(await shapeDoc(e, 'bat'), e, catalog).join(), /정규화 표식/);
});

test('생성기 칸만 바꾸면 같은 ID 가 코드 도형으로 다시 만들어진다', async () => {
  const swapped = entry('monster-skeleton');
  swapped.generator = { type: 'shape', preset: 'humanoid' };
  const small = { ...catalog, assets: [swapped] };
  const manifest = await buildAll({ catalog: small, fetchPacks: false, write: false, log: () => {} });
  assert.deepEqual(Object.keys(manifest), ['monster-skeleton']);
  assert.equal(manifest['monster-skeleton'].generator, 'shape');
  assert.deepEqual(manifest['monster-skeleton'].actions, ['idle', 'walk', 'attack', 'hit']);
});

test('모르는 생성기와 검사 실패는 빌드를 실패시킨다', async () => {
  const bad = entry('floor');
  bad.generator = { type: 'nowhere' };
  await assert.rejects(buildAll({ catalog: { ...catalog, assets: [bad] }, fetchPacks: false, write: false, log: () => {} }), /모르는 생성기/);
  const big = entry('floor');
  big.generator = { type: 'shape', preset: 'block' };
  big.size = { fit: 'footprint', value: 2 };
  await assert.rejects(buildAll({ catalog: { ...catalog, assets: [big] }, fetchPacks: false, write: false, log: () => {} }), /한 칸을 넘는다/);
});

test('이미 만든 결과물이 목록과 맞는다', async () => {
  assert.deepEqual(await checkOutputs(catalog), []);
});

test('KayKit 팩마다 출처·라이선스가 제3자 목록에 있다', () => {
  const kay = catalog.packs.filter((p) => p.id.startsWith('kaykit-'));
  assert.equal(kay.length, 4);
  const used = new Set(catalog.assets.flatMap((a) => packsOf(catalog, a)));
  for (const p of kay) assert.ok(used.has(p.id), `${p.id} 를 쓰는 에셋이 없다`);
  assert.deepEqual(checkNotices(catalog), []);
  const empty = { ...catalog, baseDir: join(mkdtempSync(join(tmpdir(), 'notices-')), 'assets') };
  assert.match(checkNotices(empty).join(), /THIRD_PARTY_NOTICES/);
});
