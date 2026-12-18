// 실행기 산출물 준비(prepare-runner.mjs): 이미 있으면 받지 않고, 못 받으면 직접 빌드로 넘어간다. 네트워크는 쓰지 않는다(받는 주소는 닫힌 포트).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "prepare-runner.mjs");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const NAMES = ["a.wasm", "b.js"];

/** 가짜 판 파일: 내용 `want-<이름>` 의 해시를 files 로, 직접 빌드 기록(build.files)도 같은 값으로 쓴다. */
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "prepare-runner-"));
  const files = Object.fromEntries(NAMES.map((n) => [n, sha(`want-${n}`)]));
  const version = join(dir, "version.json");
  writeFileSync(version, JSON.stringify({ playground: "0", files, build: { files } }));
  const out = join(dir, "out");
  const buildScript = join(dir, "build.mjs");
  // 직접 빌드 흉내: 올바른 내용을 둘 폴더에 쓴다(실제는 teavm-javac 소스를 JDK 25 로 빌드).
  writeFileSync(buildScript, `import{mkdirSync,writeFileSync}from"node:fs";import{join}from"node:path";mkdirSync(process.env.PREPARE_RUNNER_OUT,{recursive:true});for(const n of ${JSON.stringify(NAMES)})writeFileSync(join(process.env.PREPARE_RUNNER_OUT,n),process.env.WRONG?"wrong":"want-"+n);`);
  return { dir, out, version, buildScript };
}

function run(f, args = [], env = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8",
    env: { ...process.env, PREPARE_RUNNER_OUT: f.out, PREPARE_RUNNER_VERSION: f.version, PREPARE_RUNNER_BUILD: f.buildScript, PREPARE_RUNNER_BASE: "http://127.0.0.1:1/", PREPARE_RUNNER_RETRY_MS: "1", ...env },
  });
}

test("산출물이 이미 있고 해시가 같으면 주소에 닿지 않고 끝난다(캐시·Docker 문맥)", () => {
  const f = fixture();
  mkdirSync(f.out, { recursive: true });
  for (const n of NAMES) writeFileSync(join(f.out, n), `want-${n}`);
  const r = run(f);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stderr, /내려받기 실패|직접 빌드/);
});

test("못 받고 --build-on-failure 가 없으면 실패하고 직접 빌드 방법을 알려 준다", () => {
  const f = fixture();
  const r = run(f);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /내려받기 실패/);
  assert.match(r.stderr, /build-runner\.mjs --install/);
});

test("못 받아도 --build-on-failure 면 직접 빌드로 같은 해시의 산출물이 나온다", () => {
  const f = fixture();
  const r = run(f, ["--build-on-failure"]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /직접 빌드한다/);
  for (const n of NAMES) assert.equal(readFileSync(join(f.out, n), "utf8"), `want-${n}`);
});

test("직접 빌드한 산출물의 해시가 기록과 다르면 실패한다", () => {
  const f = fixture();
  const r = run(f, ["--build-on-failure"], { WRONG: "1" });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /해시와 다르다/);
});
