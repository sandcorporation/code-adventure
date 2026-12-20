// 검사: 크기·폴리곤 수·동작 빠짐·정규화 여부. 문제 문자열 목록을 돌려준다(빈 목록 = 통과).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { bounds, triangleCount, animationNames } from './gltf-util.mjs';
import { CHARACTER_KINDS, usedPackIds } from './catalog.mjs';
import { checkSoundOutputs } from './sounds.mjs';

const EPS = 0.01;

export function checkDocument(doc, entry, catalog) {
  const p = [];
  const fail = (m) => p.push(`${entry.id}: ${m}`);
  const meta = doc.getRoot().getExtras()?.asset;
  const gear = entry.kind === 'gear';
  if (meta?.id !== entry.id) fail('정규화 표식이 없거나 ID 가 다르다');
  else {
    if (meta.facing !== (gear ? 'native' : '+X')) fail(`방향이 ${gear ? '원본 그대로' : '+X'} 가 아니다(${meta.facing})`);
    if (meta.cell !== catalog.cell) fail(`칸 크기가 목록과 다르다(${meta.cell} ≠ ${catalog.cell})`);
    if (!meta.styled) fail('공통 스타일이 적용되지 않았다');
  }
  const scene = doc.getRoot().listScenes()[0];
  if (!scene || doc.getRoot().listMeshes().length === 0) return [...p, `${entry.id}: 모형이 비어 있다`];

  if (gear) return [...p, ...checkGear(doc, entry, catalog)];
  const b = bounds(doc);
  const size = [0, 1, 2].map((i) => b.max[i] - b.min[i]);
  const maxH = catalog.limits.maxHeight[entry.kind] * catalog.cell;
  const maxF = catalog.limits.maxFootprint * catalog.cell;
  if (size[1] > maxH + EPS) fail(`너무 높다: ${size[1].toFixed(2)} > ${maxH}`);
  if (Math.max(size[0], size[2]) > maxF + EPS) fail(`한 칸을 넘는다: ${Math.max(size[0], size[2]).toFixed(2)} > ${maxF}`);
  if (Math.abs(b.min[1]) > EPS) fail(`바닥이 0 이 아니다: ${b.min[1].toFixed(3)}`);
  if (Math.abs((b.min[0] + b.max[0]) / 2) > EPS || Math.abs((b.min[2] + b.max[2]) / 2) > EPS) fail('바닥 중심이 원점이 아니다');

  const tris = triangleCount(doc);
  const maxT = catalog.limits.maxTriangles[entry.kind];
  if (tris > maxT) fail(`폴리곤이 너무 많다: ${tris} > ${maxT}`);

  const anims = animationNames(doc);
  if (CHARACTER_KINDS.has(entry.kind)) {
    for (const a of catalog.actions) if (!anims.includes(a)) fail(`동작이 빠졌다: ${a}`);
    for (const a of anims) if (!catalog.actions.includes(a)) fail(`모르는 동작: ${a}`);
    for (const a of doc.getRoot().listAnimations()) {
      const ch = a.listChannels();
      const ends = a.listSamplers().map((s) => s.getInput().getMax([])[0] ?? 0);
      if (ch.length === 0 || Math.max(0, ...ends) <= 0) fail(`동작 ${a.getName()} 이(가) 비어 있다`);
    }
  } else if (anims.length) fail(`캐릭터가 아닌데 동작이 있다: ${anims.join(',')}`);
  return p;
}

/** 장비 검사: 부품이 있고 뼈대에 묶여 있으며 폴리곤 한도 안이다. 동작은 없다. */
function checkGear(doc, entry, catalog) {
  const p = [];
  const fail = (m) => p.push(`${entry.id}: ${m}`);
  const tris = triangleCount(doc);
  const maxT = catalog.limits.maxTriangles.gear;
  if (tris > maxT) fail(`폴리곤이 너무 많다: ${tris} > ${maxT}`);
  const skinned = doc.getRoot().listNodes().filter((n) => n.getMesh() && n.getSkin());
  if (skinned.length === 0) fail('뼈대에 묶인 부품이 없다(주인공 뼈대에 붙일 수 없다)');
  if (animationNames(doc).length) fail('장비에는 동작이 없어야 한다');
  return p;
}

/** 결과물 자리 전체를 목록과 맞춰 본다. 파일 읽기만 한다(팩 불필요). */
export async function checkOutputs(catalog) {
  const p = [];
  const dir = join(catalog.outDir, 'models');
  const io = new NodeIO();
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.glb')) : [];
  const ids = new Set(catalog.assets.map((a) => a.id));
  for (const f of files) if (!ids.has(f.replace(/\.glb$/, ''))) p.push(`${f}: 목록에 없는 모형이 있다`);
  for (const a of catalog.assets) {
    if (!files.includes(`${a.id}.glb`)) {
      p.push(`${a.id}: 모형 파일이 없다 (npm run build)`);
      continue;
    }
    p.push(...checkDocument(await io.read(join(dir, `${a.id}.glb`)), a, catalog));
  }
  const mf = join(catalog.outDir, 'manifest.json');
  if (!existsSync(mf)) p.push('manifest.json 이 없다');
  else {
    const m = JSON.parse(readFileSync(mf, 'utf8'));
    for (const a of catalog.assets) if (!m.assets?.[a.id]) p.push(`${a.id}: manifest 에 없다`);
  }
  p.push(...checkSoundOutputs(catalog));
  p.push(...checkNotices(catalog));
  return p;
}

export function noticesPath(catalog) {
  return join(catalog.baseDir, '..', 'THIRD_PARTY_NOTICES.md');
}

/** 에셋이 쓰는 팩마다 출처·라이선스가 제3자 목록에 있어야 한다. */
export function checkNotices(catalog) {
  const path = noticesPath(catalog);
  if (!existsSync(path)) return ['THIRD_PARTY_NOTICES.md 가 없다'];
  const text = readFileSync(path, 'utf8');
  const used = usedPackIds(catalog);
  const p = [];
  for (const pack of catalog.packs.filter((x) => used.has(x.id))) {
    for (const k of ['name', 'edition', 'author', 'page', 'license', 'licenseUrl']) if (!text.includes(pack[k])) p.push(`제3자 목록에 ${pack.id} 의 ${k} 가 없다`);
  }
  return p;
}
