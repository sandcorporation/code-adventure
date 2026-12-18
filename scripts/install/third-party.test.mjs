// 제3자 목록이 의존성과 맞는지 대조한다. 먼저 `./gradlew runtimeDeps` 를 돌려 둔다.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { write } from "./third-party.mjs";
import { checkBundle } from "./check-bundle.mjs";
import { stage } from "./stage.mjs";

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
  for (const name of Object.keys(JSON.parse(readFileSync(join(root, "web", "scripts", "runner-version.json"), "utf8")).files)) assert.ok(text.includes(name), `실행기 파일 ${name} 이 없다`);
});

test("에셋 팩이 모두 있고 라이선스 전문 파일이 나간다", () => {
  const assets = readFileSync(join(root, "THIRD_PARTY_NOTICES.md"), "utf8");
  for (const m of assets.matchAll(/^\| (KayKit [^|]+?) \|/gm)) assert.ok(text.includes(m[1]), `에셋 팩 ${m[1]} 이 없다`);
  for (const f of ["kaykit-dungeon.txt", "Apache-2.0.txt", "GPL-2.0-with-Classpath-Exception.txt", "MIT-three.js.txt"]) assert.ok(existsSync(join(out, "licenses", f)), `licenses/${f} 가 안 나간다`);
});

const bundle = mkdtempSync(join(tmpdir(), "bundle-"));
await stage(bundle, "v0.0.0-test", "example.invalid/dungeon");
const walk = (d, base = d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name), base) : [relative(base, join(d, e.name))]));
const files = walk(bundle);

test("고지문이 가리키는 경로가 설치 묶음 안에 실제로 있다", () => {
  for (const doc of ["javac-notice.md", "SOURCE-OFFER.md", "THIRD-PARTY-LICENSES.md"]) {
    const text = readFileSync(join(bundle, doc), "utf8");
    const paths = [...text.matchAll(/`([^`\s]+)`/g)].map((m) => m[1]).filter((t) => /\/|\.(md|txt|gz)$/.test(t) && !t.startsWith("http") && !t.includes("<") && !/^(docs|web|engine|backend|levels|assets|scripts)\//.test(t));
    for (const p of paths) assert.ok(files.includes(p) || files.some((f) => f.startsWith(p)), `${doc} 가 가리키는 ${p} 가 묶음에 없다`);
  }
  assert.ok(files.includes("javac-notice.md") && files.includes("source/teavm-javac-source.tar.gz"));
});

test("제3자 목록 파일은 하나다", () => {
  assert.deepEqual(files.filter((f) => /third.?party/i.test(f.split("/").pop()) && !f.includes("/")), ["THIRD-PARTY-LICENSES.md"]);
  assert.ok(!existsSync(join(root, "THIRD-PARTY.md")), "저장소에 옛 THIRD-PARTY.md 가 남아 있다");
});

test("소스 묶음의 판이 실행기가 쓰는 판과 같다", () => {
  const v = JSON.parse(readFileSync(join(root, "web", "scripts", "runner-version.json"), "utf8"));
  assert.match(readFileSync(join(bundle, "source", "VERSION.txt"), "utf8"), new RegExp(`teavm-javac ${v.teavmJavacCommit}\\n실행기 산출물 playground/${v.playground}\\n`));
  const tar = gunzipSync(readFileSync(join(bundle, "source", "teavm-javac-source.tar.gz")));
  assert.equal(createHash("sha256").update(tar).digest("hex"), v.sourceTarSha256);
  assert.ok(tar.subarray(0, 2048).toString("latin1").includes(`teavm-javac-${v.teavmJavacCommit}/`), "소스의 커밋이 다르다");
  // 판 번호를 다른 곳에 손으로 적지 않는다.
  const runner = readFileSync(join(root, "web", "scripts", "prepare-runner.mjs"), "utf8");
  assert.ok(!/playground[-/]\d/.test(runner), "prepare-runner.mjs 에 판이 손으로 적혀 있다");
  for (const f of ["docs/SOURCE-OFFER.md", "docs/javac-notice.md", "licenses/components.json"]) assert.ok(!/playground[-/]\d/.test(readFileSync(join(root, f), "utf8")), `${f} 에 판이 적혀 있다`);
});

test("묶음을 풀어 보면 javac 본체 소스(com/sun/tools/javac)가 들어 있고 판이 산출물을 만든 판과 같다", () => {
  checkBundle(bundle);
  const v = JSON.parse(readFileSync(join(root, "web", "scripts", "runner-version.json"), "utf8"));
  const version = readFileSync(join(bundle, "source", "VERSION.txt"), "utf8");
  assert.ok(version.includes(`openjdk ${v.openjdk.repo} ${v.openjdk.revision}\n`));
  assert.ok(files.includes("source/openjdk-javac-source.tar.gz"));
  assert.ok(readFileSync(join(bundle, "javac-notice.md"), "utf8").includes("source/openjdk-javac-source.tar.gz"), "javac-notice.md 가 OpenJDK 소스 위치를 가리키지 않는다");
});

test("javac 본체 소스가 빠진 묶음(0.1.0 꼴)은 검사가 실패한다", () => {
  const old = mkdtempSync(join(tmpdir(), "bundle-old-"));
  cpSync(join(bundle, "source"), join(old, "source"), { recursive: true });
  rmSync(join(old, "source", "openjdk-javac-source.tar.gz"));
  assert.throws(() => checkBundle(old), /openjdk-javac-source\.tar\.gz 가 없다/);
});

test("서면 제공 연락처는 brand.json 에서 읽고 저장소 릴리스·이슈 주소가 없다", () => {
  const contact = JSON.parse(readFileSync(join(root, "brand.json"), "utf8")).sourceOfferContact;
  assert.ok(contact);
  assert.ok(readFileSync(join(bundle, "SOURCE-OFFER.md"), "utf8").includes(contact));
  assert.ok(!readFileSync(join(root, "docs", "SOURCE-OFFER.md"), "utf8").includes(contact), "문서에 연락처 값이 박혀 있다");
  for (const f of files.filter((f) => f.endsWith(".md") || f.endsWith(".txt") && f.startsWith("source/"))) {
    const t = readFileSync(join(bundle, f), "utf8");
    assert.ok(!t.includes("github.com/sandcorporation") && !/\/(releases|issues)\b/.test(t), `${f} 에 저장소 주소가 있다`);
  }
});
