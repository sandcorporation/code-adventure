// 실행기 자산을 web/public/teavm/ 에 만든다: TeaVM 컴파일러(javac 포함)를 받아 검증하고, 엔진 소스 묶음을 만든다.
// 받은 파일은 SHA-256 을 고정해 확인한다. 이미 있고 해시가 같으면(캐시·Docker 빌드 문맥에 실려 온 것) 다시 받지 않는다.
// `--build-on-failure`: 내려받기가 끝내 안 되면(주소가 html 을 주는 등) build-runner.mjs --install 로 고정 커밋의 소스에서 직접 빌드한다(JDK 25).
// 시험용 바꿈쇠: PREPARE_RUNNER_BASE(받는 주소) · _OUT(둘 폴더) · _VERSION(runner-version.json) · _BUILD(직접 빌드 스크립트).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { sha } from "./runner-artifacts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const out = process.env.PREPARE_RUNNER_OUT ?? join(here, "..", "public", "teavm");
const buildOnFailure = process.argv.includes("--build-on-failure");
// 받는 곳은 teavm.org 공개 산출물 하나(이 저장소의 릴리스에 기대지 않는다). 파일마다 SHA-256 을 고정해 확인한다.
// 주소가 바뀌거나 내용이 달라지면 `node scripts/build-runner.mjs --install` 로 고정 커밋의 소스에서 직접 만든다(JDK 25).
// 판·해시는 runner-version.json 하나에서 읽는다(설치 묶음의 소스 묶음도 같은 판).
const { playground, files: FILES, build } = JSON.parse(readFileSync(process.env.PREPARE_RUNNER_VERSION ?? join(here, "runner-version.json"), "utf8"));
const BASES = [process.env.PREPARE_RUNNER_BASE ?? `https://teavm.org/playground/${playground}/`];

const ATTEMPTS = 4;
const RETRY_MS = Number(process.env.PREPARE_RUNNER_RETRY_MS ?? 3000);

mkdirSync(out, { recursive: true });

// 직접 빌드한 산출물(build.files)도 받아들인다: 같은 커밋의 소스에서 나온 것이다.
const have = (name) => existsSync(join(out, name)) && [FILES[name], build.files[name]].includes(sha(readFileSync(join(out, name))));
let built = false;
function buildFromSource() {
  if (built) return;
  built = true;
  console.warn("내려받지 못해 고정 커밋의 소스에서 직접 빌드한다(build-runner.mjs --install)");
  execFileSync(process.execPath, [process.env.PREPARE_RUNNER_BUILD ?? join(here, "build-runner.mjs"), "--install"], { stdio: "inherit" });
}

for (const [name, want] of Object.entries(FILES)) {
  const path = join(out, name);
  if (have(name)) continue;
  let buf = null;
  const errors = [];
  // 외부 서버의 일시 거절·제한에 견딘다: 상태·해시가 어긋나면 짧게 쉬고 몇 번 다시 받는다.
  for (let attempt = 1; attempt <= ATTEMPTS && !buf; attempt++) {
    for (const base of BASES) {
      const url = base + name;
      try {
        const res = await fetch(url);
        const type = res.headers.get("content-type") ?? "?";
        if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText} (${type})`);
        const got = Buffer.from(await res.arrayBuffer());
        if (sha(got) !== want) throw new Error(`해시가 다르다: ${sha(got)} (HTTP ${res.status}, ${type}, ${got.length}바이트)`);
        buf = got;
        break;
      } catch (e) {
        errors.push(`[${attempt}/${ATTEMPTS}] ${url}: ${e.message}`);
        console.warn(`내려받기 실패 ${errors[errors.length - 1]}`);
      }
    }
    if (!buf && attempt < ATTEMPTS) await new Promise((r) => setTimeout(r, RETRY_MS * attempt));
  }
  if (!buf && buildOnFailure) {
    buildFromSource();
    if (have(name)) continue;
    throw new Error(`${name}: 직접 빌드한 산출물이 runner-version.json 의 해시와 다르다`);
  }
  if (!buf) throw new Error(`${name} 내려받기 실패\n${errors.join("\n")}\n고정 커밋 소스에서 직접 만들려면: node scripts/build-runner.mjs --install`);
  writeFileSync(path, buf);
}

// 엔진 소스 묶음: engine/src/main/java 전부. 브라우저 대역(engine/src/browser/java)이 같은 경로를 덮어쓴다.
const sources = {};
function walk(base, dir = base) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(base, p);
    else if (name.endsWith(".java")) sources[relative(base, p)] = readFileSync(p, "utf8");
  }
}
walk(join(root, "engine", "src", "main", "java"));
const browser = join(root, "engine", "src", "browser", "java");
if (existsSync(browser)) walk(browser);
writeFileSync(join(out, "engine-sources.json"), JSON.stringify(sources));
console.log(`실행기 자산 준비: 엔진 소스 ${Object.keys(sources).length}개 → ${out}`);
