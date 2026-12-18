// 실행기 자산을 web/public/teavm/ 에 만든다: TeaVM 컴파일러(javac 포함)를 받아 검증하고, 엔진 소스 묶음을 만든다.
// 받은 파일은 SHA-256 을 고정해 확인한다. 이미 있고 해시가 같으면 다시 받지 않는다.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const out = join(here, "..", "public", "teavm");
const BASE = "https://teavm.org/playground/4/";

// teavm-javac 공개 산출물(playground/4, 2026-12-18 받음). 판을 올리면 해시를 같이 바꾼다.
const FILES = {
  "compiler.wasm": "f266a67498ca3ac190be2c447e509ca132494feac5061c4c7e8ddc8fc12c6cbd",
  "compiler.wasm-runtime.js": "82975b5e1ee8b97e563974b7906578892a12b1d6c9d7666b93e808884c7ecf91",
  "compile-classlib-teavm.bin": "b97852e0294463ad1ab4854391b92d74bed421e8af34e024c9ee803d385a73c9",
  "runtime-classlib-teavm.bin": "9527cbab986c4f87cd64eb9eeaa73b44aa035484548103a4df18cea172e8138b",
};

const sha = (buf) => createHash("sha256").update(buf).digest("hex");
mkdirSync(out, { recursive: true });

for (const [name, want] of Object.entries(FILES)) {
  const path = join(out, name);
  if (existsSync(path) && sha(readFileSync(path)) === want) continue;
  const res = await fetch(BASE + name);
  if (!res.ok) throw new Error(`${name} 내려받기 실패: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha(buf) !== want) throw new Error(`${name} 해시가 다르다: ${sha(buf)}`);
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
