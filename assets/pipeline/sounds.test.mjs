// 효과음 파이프라인 시험. 팩 없이 돈다(이미 만든 결과물 + 목록 검증).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadCatalog, parseCatalog, ASSETS_DIR } from './catalog.mjs';
import { checkSoundBytes, checkSoundOutputs, oggSeconds } from './sounds.mjs';
import { checkNotices } from './check.mjs';

const catalog = loadCatalog();
const text = readFileSync(join(ASSETS_DIR, 'assets.yaml'), 'utf8');
const out = (id) => readFileSync(join(catalog.outDir, 'sounds', `${id}.ogg`));

test('게임 코드가 부르는 소리 ID 는 모두 목록에 있다', () => {
  const src = readFileSync(join(ASSETS_DIR, '..', 'web', 'src', 'sound.ts'), 'utf8');
  const called = [...new Set(src.match(/"sfx-[a-z0-9-]+"/g) ?? [])].map((s) => s.slice(1, -1));
  assert.ok(called.length >= 9);
  const listed = new Set(catalog.sounds.map((s) => s.id));
  for (const id of called) assert.ok(listed.has(id), `${id} 이(가) assets.yaml 에 없다`);
  for (const id of listed) assert.ok(called.includes(id), `${id} 을(를) 게임이 부르지 않는다`);
});

test('만든 결과물이 목록·manifest 와 맞다', () => {
  assert.deepEqual(checkSoundOutputs(catalog), []);
});

test('소리 팩마다 출처·라이선스 파일이 제3자 목록과 licenses/ 에 있다', () => {
  assert.deepEqual(checkNotices(catalog), []);
  const used = new Set(catalog.sounds.map((s) => s.generator.pack));
  assert.ok(used.size >= 3);
  for (const id of used) {
    const pack = catalog.packs.find((p) => p.id === id);
    assert.equal(pack.license, 'CC0 1.0');
    assert.ok(existsSync(join(catalog.baseDir, pack.licenseFile)), `${id} 라이선스 파일이 없다`);
  }
});

test('소리는 길이·크기 한도 안의 Ogg Vorbis 다', () => {
  for (const s of catalog.sounds) {
    const buf = out(s.id);
    assert.deepEqual(checkSoundBytes(s.id, buf, catalog.soundLimits), []);
    assert.ok(oggSeconds(buf) > 0.02);
  }
});

test('Ogg 가 아니거나 한도를 넘으면 검사가 막는다', () => {
  const buf = out('sfx-step');
  assert.match(checkSoundBytes('x', Buffer.from('RIFF'.padEnd(200, 'a')), catalog.soundLimits).join(), /Ogg/);
  assert.match(checkSoundBytes('x', buf, { maxBytes: 10, maxSeconds: 5 }).join(), /너무 크다/);
  assert.match(checkSoundBytes('x', buf, { maxBytes: 1e6, maxSeconds: 0.01 }).join(), /너무 길다/);
});

test('목록 검증: 모르는 팩·중복 ID·한도 없음은 막힌다', () => {
  assert.throws(() => parseCatalog(text.replace('pack: kenney-rpg-audio, file: Audio/footstep00.ogg', 'pack: nope, file: a.ogg')), /모르는 pack/);
  assert.throws(() => parseCatalog(text.replace('id: sfx-bump', 'id: sfx-step')), /ID 중복/);
  assert.throws(() => parseCatalog(text.replace(/soundLimits:.*\n/, '')), /soundLimits/);
  assert.throws(() => parseCatalog(text.replace('id: sfx-bump', 'id: Sfx_Bump')), /ID 꼴/);
});
