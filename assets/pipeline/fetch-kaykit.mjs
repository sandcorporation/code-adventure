// KayKit 팩(CC0)을 itch.io 에서 받아 assets/vendor/kaykit/<팩>/ 에 푼다. 로그인·결제 없이 받을 수 있는 무료 팩만 쓴다.
// 원본 팩은 저장소에 넣지 않는다(assets/vendor 는 .gitignore). 받는 대본(이 파일)과 정규화 결과만 저장소에 둔다.
// 자동 받기가 막히면(itch.io 화면이 바뀜 등) 같은 이름으로 zip 을 직접 받아 assets/vendor/kaykit/<팩>.zip 에 두면 된다.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VENDOR_DIR, loadCatalog } from './catalog.mjs';

const UA = 'asset-pipeline/1';

function cookieJar() {
  const jar = new Map();
  return {
    absorb(res) {
      for (const c of res.headers.getSetCookie?.() ?? []) {
        const [kv] = c.split(';');
        const i = kv.indexOf('=');
        jar.set(kv.slice(0, i), kv.slice(i + 1));
      }
    },
    header() {
      return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    },
  };
}

async function step(jar, url, init = {}) {
  const res = await fetch(url, { ...init, redirect: 'follow', headers: { 'user-agent': UA, cookie: jar.header(), ...(init.headers ?? {}) } });
  jar.absorb(res);
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${url} → ${res.status}`);
  return res;
}

const csrf = (html) => html.match(/name="csrf_token" value="([^"]+)"/)?.[1] ?? null;

/** itch.io 무료 다운로드 흐름: 게임 쪽 → download_url → 업로드 선택 → 서명된 주소. */
export async function resolveDownloadUrl(pageUrl) {
  const jar = cookieJar();
  const page = await (await step(jar, pageUrl)).text();
  const t1 = csrf(page);
  if (!t1) throw new Error(`${pageUrl}: csrf 토큰을 못 찾음`);
  const form = (t) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ csrf_token: t }) });
  const { url: dlPage } = await (await step(jar, `${pageUrl}/download_url`, form(t1))).json();
  const html = await (await step(jar, dlPage)).text();
  const t2 = csrf(html);
  const uploads = [...html.matchAll(/data-upload_id="(\d+)"/g)].map((m) => m[1]);
  if (!t2 || uploads.length === 0) throw new Error(`${pageUrl}: 받기 화면에서 업로드를 못 찾음(유료/로그인 필요?)`);
  const token = dlPage.split('/download/')[1];
  const out = [];
  for (const id of new Set(uploads)) {
    const r = await (await step(jar, `${pageUrl}/file/${id}?source=view_game&as_props=1&after_download_lightbox=true&download_token=${token}`, form(t2))).json();
    out.push(r.url);
  }
  return out;
}

export async function fetchPack(pack) {
  const dir = join(VENDOR_DIR, 'kaykit', pack.id);
  if (existsSync(dir) && readdirSync(dir).length > 0) return dir;
  mkdirSync(dir, { recursive: true });
  const manual = join(VENDOR_DIR, 'kaykit', `${pack.id}.zip`);
  let zips = [];
  if (existsSync(manual)) zips = [manual];
  else {
    const urls = await resolveDownloadUrl(pack.page);
    for (const [i, u] of urls.entries()) {
      const buf = Buffer.from(await (await fetch(u, { headers: { 'user-agent': UA } })).arrayBuffer());
      const f = join(VENDOR_DIR, 'kaykit', `${pack.id}.${i}.zip`);
      writeFileSync(f, buf);
      zips.push(f);
    }
  }
  for (const z of zips) execFileSync('unzip', ['-q', '-o', z, '-d', dir], { stdio: 'inherit' });
  return dir;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const catalog = loadCatalog();
  for (const pack of catalog.packs.filter((p) => p.id.startsWith('kaykit-'))) {
    try {
      console.log(`받는 중: ${pack.id} (${pack.page})`);
      console.log(`  → ${await fetchPack(pack)}`);
    } catch (e) {
      console.error(`받기 실패: ${pack.id}: ${e.message}\n  직접 받아 ${join(VENDOR_DIR, 'kaykit', pack.id + '.zip')} 에 두세요.`);
      process.exitCode = 1;
    }
  }
}
