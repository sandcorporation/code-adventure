// 효과음: assets.yaml 의 `sounds` 목록 → web/public/assets/sounds/<id>.ogg. 원본 파일을 그대로 복사한다(다시 인코딩하지 않는다).
// 게임은 소리 ID 로만 부른다. 검사: 목록과 파일이 일대일, Ogg 파일, 크기·길이 한도, 팩 출처가 제3자 목록에 있음.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { VENDOR_DIR } from './catalog.mjs';
import { fetchKenneyPack } from './fetch-kenney.mjs';

/** Ogg Vorbis 파일의 길이(초). 앞 쪽의 표본 속도와 마지막 쪽의 granule 위치로 센다. 아니면 null. */
export function oggSeconds(buf) {
  if (buf.length < 64 || buf.toString('latin1', 0, 4) !== 'OggS') return null;
  const at = buf.indexOf('vorbis', 0, 'latin1');
  if (at < 0 || buf[at - 1] !== 1) return null;
  const rate = buf.readUInt32LE(at + 11); // 식별 머리: 'vorbis'(6) + 판(4) + 채널(1) + 표본 속도(4)
  const last = buf.lastIndexOf('OggS', buf.length - 1, 'latin1');
  if (last < 0 || !(rate > 0)) return null;
  const granule = Number(buf.readBigUInt64LE(last + 6));
  return granule / rate;
}

export function soundFile(packId, rel) {
  const root = join(VENDOR_DIR, 'kenney', packId);
  if (!existsSync(root)) throw new Error(`팩 ${packId} 이(가) 없다. 먼저 \`npm run fetch\` (또는 ${root}.zip 을 직접 두기)`);
  const candidates = [root, ...readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(root, d.name))];
  for (const dir of candidates) if (existsSync(join(dir, rel))) return join(dir, rel);
  throw new Error(`팩 ${packId} 에 ${rel} 이(가) 없다`);
}

/** 소리 한 개의 내용 검사. 문제 문자열 목록(빈 목록 = 통과). */
export function checkSoundBytes(id, buf, limits) {
  const p = [];
  const sec = oggSeconds(buf);
  if (sec === null) return [`${id}: Ogg Vorbis 파일이 아니다`];
  if (buf.length > limits.maxBytes) p.push(`${id}: 파일이 너무 크다: ${buf.length} > ${limits.maxBytes}`);
  if (!(sec > 0.02)) p.push(`${id}: 소리가 비어 있다`);
  if (sec > limits.maxSeconds) p.push(`${id}: 소리가 너무 길다: ${sec.toFixed(2)}초 > ${limits.maxSeconds}초`);
  return p;
}

/** 팩에서 소리를 복사하고 manifest 의 `sounds` 칸을 돌려준다. */
export async function buildSounds(catalog, { fetchPacks = true, log = console.log } = {}) {
  const sounds = catalog.sounds ?? [];
  if (fetchPacks) for (const pack of catalog.packs.filter((p) => sounds.some((s) => s.generator.pack === p.id))) await fetchKenneyPack(pack);
  const dir = join(catalog.outDir, 'sounds');
  rmSync(dir, { recursive: true, force: true });
  if (sounds.length === 0) return {};
  mkdirSync(dir, { recursive: true });
  const manifest = {};
  const problems = [];
  for (const s of sounds) {
    const src = soundFile(s.generator.pack, s.generator.file);
    const buf = readFileSync(src);
    const p = checkSoundBytes(s.id, buf, catalog.soundLimits);
    problems.push(...p);
    copyFileSync(src, join(dir, `${s.id}.ogg`));
    manifest[s.id] = { file: `sounds/${s.id}.ogg`, bytes: buf.length, seconds: +oggSeconds(buf).toFixed(3), generator: s.generator.type };
    log(`${p.length ? '✗' : '✓'} ${s.id} (${s.generator.type})`);
  }
  if (problems.length) throw new Error(`소리 검사 실패:\n- ${problems.join('\n- ')}`);
  return manifest;
}

/** 결과물 자리를 목록과 맞춰 본다. 파일 읽기만 한다(팩 불필요). */
export function checkSoundOutputs(catalog) {
  const p = [];
  const sounds = catalog.sounds ?? [];
  const dir = join(catalog.outDir, 'sounds');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.ogg')) : [];
  const ids = new Set(sounds.map((s) => s.id));
  for (const f of files) if (!ids.has(f.replace(/\.ogg$/, ''))) p.push(`${f}: 목록에 없는 소리가 있다`);
  const mf = join(catalog.outDir, 'manifest.json');
  const listed = existsSync(mf) ? (JSON.parse(readFileSync(mf, 'utf8')).sounds ?? {}) : {};
  for (const s of sounds) {
    const file = join(dir, `${s.id}.ogg`);
    if (!existsSync(file)) {
      p.push(`${s.id}: 소리 파일이 없다 (npm run build)`);
      continue;
    }
    p.push(...checkSoundBytes(s.id, readFileSync(file), catalog.soundLimits));
    if (!listed[s.id]) p.push(`${s.id}: manifest 에 없다`);
    else if (listed[s.id].bytes !== statSync(file).size) p.push(`${s.id}: manifest 크기가 파일과 다르다`);
  }
  for (const id of Object.keys(listed)) if (!ids.has(id)) p.push(`${id}: manifest 에 목록에 없는 소리가 있다`);
  return p;
}
