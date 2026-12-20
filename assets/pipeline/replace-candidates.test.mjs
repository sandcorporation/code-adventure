// assets/replace-candidates.md 의 「지금 모형」 표가 assets.yaml(과 web/regions.json 이 부르는 ID)과 어긋나면 빨강.
// 표는 손으로 쓴 문서라 npm run build 가 다시 만들지 않는다 — 이 시험이 어긋남을 잡는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASSETS_DIR, loadCatalog } from './catalog.mjs';

const PACKS = { Dungeon: 'kaykit-dungeon', Forest: 'kaykit-forest', 'Halloween Bits': 'kaykit-halloween-bits', 'Furniture Bits': 'kaykit-furniture-bits', 'RPG Tools Bits': 'kaykit-rpg-tools-bits', 'Resource Bits': 'kaykit-resource-bits' };
const catalog = loadCatalog();
const byId = new Map(catalog.assets.map((a) => [a.id, a]));
const norm = (name) => name.replace(/_Color\d+$/, '');
const base = (file) => norm(file.replace(/^.*\//, '').replace(/\.gltf$/, ''));
const ticks = (s) => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]);

/** 「지금 모형」 칸을 [{model, pack}] 로 푼다: "`a` `b` (Dungeon), `c` (Forest)". 팩 이름이 없으면 pack 은 null. */
function parseModels(cell) {
  const out = [];
  for (const group of cell.split(/\),\s*/)) {
    const pack = Object.keys(PACKS).find((p) => group.includes(`(${p}`));
    for (const model of ticks(group)) out.push({ model: norm(model), pack: pack ? PACKS[pack] : null });
  }
  return out;
}

/** 표마다 「ID」 칸과 「지금 모형」 칸 위치를 머리줄에서 찾아 행을 [{ids, cell}] 로 돌려준다. */
function parseRows(md) {
  const rows = [];
  let cols = null;
  for (const line of md.split('\n')) {
    if (!line.startsWith('|')) {
      cols = null;
      continue;
    }
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cols === null) {
      cols = { id: cells.indexOf('ID'), now: cells.findIndex((c) => c.startsWith('지금 모형')) };
      if (cols.id < 0 || cols.now < 0) cols = false;
      continue;
    }
    if (cols === false || /^-+$/.test(cells[0])) continue;
    rows.push({ ids: ticks(cells[cols.id]), cell: cells[cols.now] });
  }
  return rows;
}

const md = readFileSync(join(ASSETS_DIR, 'replace-candidates.md'), 'utf8');
const rows = parseRows(md);

/** 표 행을 yaml 과 대조해 어긋남 한 줄씩을 돌려준다. 어긋남이 없으면 빈 목록. */
function findMismatches(tableRows) {
  const bad = [];
  for (const { ids, cell } of tableRows) {
    for (const id of ids) if (!byId.has(id)) bad.push(`${id}: assets.yaml 에 없다`);
    if (cell.includes('기존 고정 모형')) continue;
    const models = parseModels(cell);
    if (models.length !== ids.length) {
      bad.push(`${ids.join(' ')}: ID ${ids.length}개인데 모형 ${models.length}개(${cell})`);
      continue;
    }
    ids.forEach((id, i) => {
      const g = byId.get(id)?.generator;
      if (!g) return;
      if (g.type !== 'kaykit') return bad.push(`${id}: 표는 KayKit 모형인데 yaml 의 generator 는 ${g.type}`);
      if (base(g.file) !== models[i].model) bad.push(`${id}: 표 ${models[i].model} ≠ yaml ${base(g.file)}`);
      if (models[i].pack && models[i].pack !== g.pack) bad.push(`${id}: 표 팩 ${models[i].pack} ≠ yaml ${g.pack}`);
    });
  }
  return bad;
}

test('표의 ID 가 모두 assets.yaml 에 있고 지금 모형(파일·팩)이 yaml 과 같다', () => {
  assert.ok(rows.length >= 40, `표 행을 못 읽었다: ${rows.length}`);
  assert.deepEqual(findMismatches(rows), []);
});

test('web/regions.json 이 부르는 KayKit 모형 ID 는 모두 표에 있다', () => {
  const regions = readFileSync(join(ASSETS_DIR, '..', 'web', 'regions.json'), 'utf8');
  // `floor`·`wall` 은 시험용 단계가 쓰는 기본 모형(fallback)이라 이 표(장소 모형)에 없다.
  const inTable = new Set([...rows.flatMap((r) => r.ids), 'floor', 'wall']);
  const missing = catalog.assets.filter((a) => a.generator.type === 'kaykit' && regions.includes(`"${a.id}"`) && !inTable.has(a.id)).map((a) => a.id);
  assert.deepEqual(missing, []);
});

test('어긋난 표를 알아본다(음성 대조)', () => {
  // 지금 yaml 모형에 기대지 않는다: 지금 모형 이름에 꼬리를 붙여 반드시 다른 모형을 표에 적는다.
  const now = base(byId.get('ruined-floor').generator.file);
  const r = parseRows(`| 장소 | ID | 지금 모형(팩) |\n|---|---|---|\n| a | \`ruined-floor\` | \`${now}_other\` (Dungeon) |`);
  assert.deepEqual(findMismatches(r), [`ruined-floor: 표 ${now}_other ≠ yaml ${now}`]);
});
