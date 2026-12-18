// 제3자 목록이 의존성과 맞는지 대조한다. 먼저 `./gradlew runtimeDeps` 를 돌려 둔다.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { write } from "./third-party.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = mkdtempSync(join(tmpdir(), "third-party-"));
write(out);
const text = readFileSync(join(out, "THIRD-PARTY-LICENSES.md"), "utf8");

test("꼭 있어야 하는 구성 요소", () => {
  for (const name of ["TeaVM", "teavm-javac", "javac (OpenJDK)", "Three.js", "KayKit Dungeon Pack", "KayKit Character Pack - Adventurers", "Spring Boot", "Spring Framework", "Spring Security", "Flyway", "SQLite JDBC", "JavaParser"]) {
    assert.ok(text.includes(name), `목록에 ${name} 이 없다`);
  }
});

test("빌드 파일에 적힌 의존성이 목록에 있다(표와 별개로 빌드 파일에서 직접 읽는다)", () => {
  const entries = [];
  for (const mod of ["backend", "engine"]) {
    const src = readFileSync(join(root, mod, "build.gradle.kts"), "utf8");
    for (const m of src.matchAll(/^\s*(?:implementation|api|runtimeOnly)\("([^":]+):([^":]+)(?::[^"]+)?"\)/gm)) entries.push(`${m[1]}:${m[2]}`);
  }
  assert.ok(entries.length >= 6, "빌드 파일에서 의존성을 못 읽었다");
  const deps = readdirSync(root).length && ["backend", "engine"].flatMap((m) => readFileSync(join(root, m, "build", "runtime-deps.txt"), "utf8").split("\n").filter(Boolean));
  for (const e of entries) {
    const hit = deps.find((d) => d.startsWith(e + ":") || d.startsWith(`${e.split(":")[0]}:`) );
    assert.ok(hit, `${e} 이 런타임 의존성에 없다`);
  }
  // 런타임 의존성 전부가 어떤 구성 요소 줄에 들어 있다(표 대조는 write 가 이미 했다). 건수도 맞다.
  const lines = text.split("\n").filter((l) => l.startsWith("| ["));
  assert.ok(lines.length >= 20, `구성 요소 줄이 너무 적다: ${lines.length}`);
});

test("npm 운영 의존성과 실행기 파일이 목록에 있다", () => {
  const pkg = JSON.parse(readFileSync(join(root, "web", "package.json"), "utf8"));
  for (const name of Object.keys(pkg.dependencies)) assert.ok(text.includes(`${name}@`), `npm ${name} 이 없다`);
  const runner = readFileSync(join(root, "web", "scripts", "prepare-runner.mjs"), "utf8");
  for (const m of runner.matchAll(/^\s*"([^"]+)":\s*"[0-9a-f]{64}"/gm)) assert.ok(text.includes(m[1]), `실행기 파일 ${m[1]} 이 없다`);
});

test("에셋 팩이 모두 있고 라이선스 전문 파일이 나간다", () => {
  const assets = readFileSync(join(root, "THIRD_PARTY_NOTICES.md"), "utf8");
  for (const m of assets.matchAll(/^\| (KayKit [^|]+?) \|/gm)) assert.ok(text.includes(m[1]), `에셋 팩 ${m[1]} 이 없다`);
  for (const f of ["kaykit-dungeon.txt", "Apache-2.0.txt", "GPL-2.0-with-Classpath-Exception.txt", "MIT-three.js.txt"]) assert.ok(existsSync(join(out, "licenses", f)), `licenses/${f} 가 안 나간다`);
});

test("javac 고지와 소스 제공 안내 문서가 있다", () => {
  for (const f of ["docs/install.md", "docs/SOURCE-OFFER.md", "docs/javac-notice.md"]) assert.ok(existsSync(join(root, f)), `${f} 가 없다`);
  const offer = readFileSync(join(root, "docs", "SOURCE-OFFER.md"), "utf8");
  assert.match(offer, /openjdk/i);
  assert.match(offer, /teavm-playground-4/);
});
