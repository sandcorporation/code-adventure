// assets.yaml 읽기·검증.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export const ASSETS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const VENDOR_DIR = join(ASSETS_DIR, 'vendor');
export const KINDS = ['tile', 'prop', 'character', 'monster', 'gear'];
export const CHARACTER_KINDS = new Set(['character', 'monster']);

export function parseCatalog(text, baseDir = ASSETS_DIR) {
  const c = YAML.parse(text);
  const fail = (m) => {
    throw new Error(`assets.yaml: ${m}`);
  };
  if (c?.schema !== 1) fail('schema 는 1 이어야 한다');
  const packIds = new Set((c.packs ?? []).map((p) => p.id));
  for (const p of c.packs ?? []) for (const k of ['id', 'name', 'edition', 'author', 'page', 'license', 'licenseUrl', 'licenseFile']) if (!p[k]) fail(`pack ${p.id ?? '?'}: ${k} 칸이 없다`);
  const seen = new Set();
  for (const a of c.assets ?? []) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.id ?? '')) fail(`ID 꼴이 틀림: ${a.id}`);
    if (seen.has(a.id)) fail(`ID 중복: ${a.id}`);
    seen.add(a.id);
    if (!KINDS.includes(a.kind)) fail(`${a.id}: kind 는 ${KINDS.join('·')} 중 하나`);
    if (!a.description) fail(`${a.id}: description 이 없다`);
    if (!a.generator?.type) fail(`${a.id}: generator.type 이 없다`);
    // 장비(gear)는 주인공 뼈대에 붙는 부품이라 크기를 정하지 않는다: 원본 크기 그대로, 주인공과 같은 뼈대(rig)를 쓴다.
    if (a.kind === 'gear') {
      if (!(a.generator.keep?.length > 0)) fail(`${a.id}: 장비는 generator.keep(남길 부품 이름들)이 필요하다`);
    } else if (!['height', 'footprint'].includes(a.size?.fit) || !(a.size?.value > 0)) fail(`${a.id}: size {fit: height|footprint, value} 가 필요하다`);
    const isChar = CHARACTER_KINDS.has(a.kind);
    if (isChar && JSON.stringify([...(a.actions ?? [])].sort()) !== JSON.stringify([...c.actions].sort())) fail(`${a.id}: actions 는 ${c.actions.join(',')} 전부여야 한다`);
    if (!isChar && (a.actions ?? []).length) fail(`${a.id}: 캐릭터가 아니면 actions 를 두지 않는다`);
    if (a.generator.type === 'kaykit' && !packIds.has(a.generator.pack)) fail(`${a.id}: 모르는 pack ${a.generator.pack}`);
  }
  const soundIds = new Set();
  for (const a of c.sounds ?? []) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.id ?? '')) fail(`소리 ID 꼴이 틀림: ${a.id}`);
    if (seen.has(a.id) || soundIds.has(a.id)) fail(`ID 중복: ${a.id}`);
    soundIds.add(a.id);
    if (!a.description) fail(`${a.id}: description 이 없다`);
    if (a.generator?.type !== 'kenney') fail(`${a.id}: 소리 generator.type 은 kenney 다`);
    if (!packIds.has(a.generator.pack)) fail(`${a.id}: 모르는 pack ${a.generator.pack}`);
    if (!a.generator.file) fail(`${a.id}: generator.file 이 없다`);
  }
  if ((c.sounds ?? []).length && !(c.soundLimits?.maxBytes > 0 && c.soundLimits?.maxSeconds > 0)) fail('soundLimits {maxBytes, maxSeconds} 가 필요하다');
  c.baseDir = baseDir;
  c.outDir = resolve(baseDir, c.output);
  return c;
}

export function loadCatalog(path = join(ASSETS_DIR, 'assets.yaml')) {
  return parseCatalog(readFileSync(path, 'utf8'), dirname(path));
}

/** 에셋·소리가 쓰는 제3자 팩 ID 들(목록 순서 그대로, 겹침 없이). */
export function usedPackIds(catalog) {
  return new Set([...catalog.assets.flatMap((a) => packsOf(catalog, a)), ...(catalog.sounds ?? []).map((s) => s.generator.pack)]);
}

/** 에셋이 쓰는 제3자 팩 ID 들(동작 출처 포함). */
export function packsOf(catalog, asset) {
  const out = new Set();
  if (asset.generator.type === 'kaykit') {
    out.add(asset.generator.pack);
    if (asset.generator.rig) out.add(catalog.rigs[asset.generator.rig].pack);
  }
  return [...out];
}
