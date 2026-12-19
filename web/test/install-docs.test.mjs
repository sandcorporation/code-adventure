// 설치 묶음 안내가 묶음 안 파일이나 공개 주소만 가리키는지, teacher.md 의 상태 목록이 화면과 같은지 본다.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { stageTexts } from "../../scripts/install/stage.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

test("묶음 안 안내에 저장소 안 경로(docs/ backend/ web/ 등)를 가리키는 말이 없다", () => {
  const out = mkdtempSync(join(tmpdir(), "bundle-docs-"));
  try {
    stageTexts(out, "v9.9.9", "ghcr.io/example/dungeon");
    const files = readdirSync(out).filter((f) => /\.(md|yaml|sh)$|^env\.example$/.test(f));
    assert.ok(files.includes("INSTALL.md") && files.includes("compose.yaml") && files.includes("env.example"));
    const bad = [];
    for (const f of files) {
      // 공개 주소 안의 경로는 뺀다
      const text = readFileSync(join(out, f), "utf8").replace(/https?:\/\/\S+/g, "");
      for (const m of text.matchAll(/(?<![\w./-])(docs|backend|web|engine|assets|scripts|deploy|levels)\/[\w./-]+/g)) {
        // 소스 묶음(source/)과 라이선스 폴더(licenses/)는 묶음 안에 있다. 저장소 폴더 이름만 막는다.
        bad.push(`${f}: ${m[0]}`);
      }
    }
    assert.deepEqual(bad, [], "묶음에 없는 저장소 경로를 가리킨다 — 공개 주소로 쓰거나 INSTALL.md 로 가리킨다");
    for (const f of files) {
      for (const m of readFileSync(join(out, f), "utf8").matchAll(/\b(INSTALL|SOURCE-OFFER|javac-notice|THIRD-PARTY-LICENSES)\.md|\bjavac-notice\.md/g)) {
        if (m[0] === "THIRD-PARTY-LICENSES.md") continue; // stage() 전체가 만든다
        assert.ok(readdirSync(out).includes(m[0]), `${f} 가 묶음에 없는 ${m[0]} 를 가리킨다`);
      }
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("install.md 「갱신」 절이 주소를 붙인 DUNGEON_PORT 를 DUNGEON_PORT·DUNGEON_BIND 로 나누라고 말하고 묶음 INSTALL.md 도 같다 (#180)", () => {
  const t = readFileSync(join(root, "docs/install.md"), "utf8");
  const sec = t.slice(t.indexOf("### 갱신"), t.indexOf("### 백업과 되살리기"));
  const line = sec.split("\n").find((l) => l.includes("DUNGEON_BIND")) ?? "";
  assert.match(line, /DUNGEON_PORT=<주소>:<포트>/, "옛 꼴(주소:포트)을 보인다");
  assert.match(line, /DUNGEON_PORT=<포트>/);
  assert.match(line, /DUNGEON_BIND=<주소>/);
  const out = mkdtempSync(join(tmpdir(), "bundle-docs-"));
  try {
    stageTexts(out, "v9.9.9", "ghcr.io/example/dungeon");
    assert.ok(readFileSync(join(out, "INSTALL.md"), "utf8").includes(line));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("install.md 의 down -v 설명이 DUNGEON_VOLUME 으로 이어받은 볼륨을 말한다", () => {
  const t = readFileSync(join(root, "docs/install.md"), "utf8");
  const line = t.split("\n").find((l) => l.includes("지우기(데이터까지)")) ?? "";
  assert.match(line, /DUNGEON_VOLUME/);
  assert.doesNotMatch(line, /폴더를 바꿔도 같은 데이터가 지워진다\.?$/);
});

test("teacher.md 의 상태 목록이 화면(statusOf)의 글과 같다", async () => {
  const src = readFileSync(join(root, "web/src/app/class-progress.ts"), "utf8");
  const body = src.slice(src.indexOf("export function statusOf"), src.indexOf("export function hintLabel"));
  const texts = new Set([...body.matchAll(/text: "([^"]+)"/g)].map((m) => m[1]));
  assert.ok(texts.has("깼어요"));
  const doc = readFileSync(join(root, "docs/teacher.md"), "utf8");
  const line = doc.split("\n").find((l) => l.includes("상태(")) ?? "";
  for (const t of texts) assert.ok(line.includes(t), `teacher.md 상태 목록에 「${t}」가 없다`);
});

test("설치 묶음 안내(INSTALL.md)에 강사 화면: 찾는 길·상태 뜻·단축키가 있고 상태 글이 화면과 같다 (#161)", () => {
  const src = readFileSync(join(root, "web/src/app/class-progress.ts"), "utf8");
  const body = src.slice(src.indexOf("export function statusOf"), src.indexOf("export function hintLabel"));
  const statuses = [...new Set([...body.matchAll(/text: "([^"]+)"/g)].map((m) => m[1]))];
  assert.ok(statuses.length >= 4, "statusOf 에서 상태 글을 못 읽었다");
  const doc = readFileSync(join(root, "docs/install.md"), "utf8");
  const start = doc.indexOf("## 강사 화면");
  assert.ok(start >= 0, "install.md 에 「강사 화면」 절이 없다");
  const next = doc.indexOf("\n## ", start + 3);
  const section = doc.slice(start, next < 0 ? undefined : next);
  assert.match(section, /반 진도/, "찾는 길(「반 진도」)이 없다");
  assert.match(section, /강사.*로그인|로그인.*강사/, "강사가 로그인하면 열린다는 말이 없다");
  for (const s of statuses) assert.ok(section.includes(s), `상태 「${s}」의 뜻이 없다`);
  for (const k of ["↑", "↓", "`C`"]) assert.ok(section.includes(k), `단축키 ${k} 가 없다`);
});
