// Kenney 오디오 팩(CC0)을 kenney.nl 에서 받아 assets/vendor/kenney/<팩>/ 에 푼다. 로그인·결제 없이 받을 수 있는 무료 팩만 쓴다.
// 원본 팩은 저장소에 넣지 않는다(assets/vendor 는 .gitignore). 자동 받기가 막히면 같은 이름으로 zip 을 직접 받아 assets/vendor/kenney/<팩>.zip 에 두면 된다.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { VENDOR_DIR, loadCatalog } from './catalog.mjs';

const UA = 'Mozilla/5.0 (asset-pipeline)';

/** kenney.nl 받기 주소: 쪽 주소의 마지막 이름(`assets/<이름>`)을 16진으로 푼 것이 download-link 열쇠다. 같은 쪽을 Referer 로 보내야 한다. */
export async function resolveKenneyUrl(pageUrl) {
  const slug = new URL(pageUrl).pathname.replace(/^\/+/, '');
  const id = Buffer.from(slug).toString('hex');
  const res = await fetch(`https://kenney.nl/download-link/${id}`, { headers: { 'user-agent': UA, referer: pageUrl } });
  if (!res.ok) throw new Error(`${pageUrl}: download-link → ${res.status}`);
  const { url } = await res.json();
  if (!url) throw new Error(`${pageUrl}: 받기 주소를 못 받음`);
  return url;
}

export async function fetchKenneyPack(pack) {
  const dir = join(VENDOR_DIR, 'kenney', pack.id);
  if (existsSync(dir) && readdirSync(dir).length > 0) return dir;
  mkdirSync(dir, { recursive: true });
  const manual = join(VENDOR_DIR, 'kenney', `${pack.id}.zip`);
  const zip = manual;
  if (!existsSync(manual)) {
    const buf = Buffer.from(await (await fetch(await resolveKenneyUrl(pack.page), { headers: { 'user-agent': UA } })).arrayBuffer());
    writeFileSync(zip, buf);
  }
  execFileSync('unzip', ['-q', '-o', zip, '-d', dir], { stdio: 'inherit' });
  return dir;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const catalog = loadCatalog();
  for (const pack of catalog.packs.filter((p) => p.id.startsWith('kenney-'))) {
    try {
      console.log(`받는 중: ${pack.id} (${pack.page})`);
      console.log(`  → ${await fetchKenneyPack(pack)}`);
    } catch (e) {
      console.error(`받기 실패: ${pack.id}: ${e.message}\n  직접 받아 ${join(VENDOR_DIR, 'kenney', pack.id + '.zip')} 에 두세요.`);
      process.exitCode = 1;
    }
  }
}
