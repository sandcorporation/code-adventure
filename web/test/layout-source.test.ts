import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSource, computeLayout, sourceHeader } from "../src/layout.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const sourceJson = JSON.parse(readFileSync(join(root, "engine/src/main/resources/kr/sandcorp/dungeon/student-source.json"), "utf8")) as { imports: string[] };
const cases = JSON.parse(readFileSync(join(root, "engine/src/test/resources/kr/sandcorp/dungeon/wrap-cases.json"), "utf8")) as Array<{ name: string; startCode: string; expected: string }>;

// 엔진 StudentSourceTest 가 같은 파일로 같은 단언을 한다 — 두 구현이 같은 글을 만든다.
for (const c of cases) {
  test(`숨은 머리: ${c.name}`, () => {
    assert.equal(buildSource(c.startCode), c.expected.replace("${header}", sourceHeader()));
  });
}

test("숨은 머리는 정본 JSON 의 import 이고 java.util 이 들어 있다", () => {
  assert.equal(sourceHeader(), sourceJson.imports.map((i) => `import ${i};\n`).join(""));
  assert.ok(sourceJson.imports.includes("kr.sandcorp.dungeon.*") && sourceJson.imports.includes("java.util.*"));
  assert.match(buildSource("public void run() {\n    List<Enemy> es = hero.scanList();\n}"), /^import java\.util\.\*;$/m);
});

test("@Override 는 run() 앞에 하나만, 보조 메서드 앞에는 붙지 않는다", () => {
  for (const code of ["@Override\npublic void run() {\n}", "public void run() {\n}", "void walk() {\n}\n\npublic void run() {\n}"]) {
    const full = buildSource(code);
    assert.equal(full.match(/@Override/g)?.length, 1, full);
    assert.match(full, /@Override\n\s*public void run\(\)/);
  }
});

test("file 보이기에서 숨은 머리의 import 줄이 모두 잠긴다", () => {
  const full = buildSource("public void run() {\n}");
  const lay = computeLayout(full, "file");
  const importEnd = full.indexOf("\n\n") + 1;
  for (const r of lay.editable) assert.ok(r.start >= importEnd || r.end <= 0, `import 줄이 고칠 수 있는 구간에 걸린다: ${JSON.stringify(r)}`);
});

// 화면 시험(step.spec)이 재생하는 web/fixtures/level-001.trace.json 은 levels/level-001.solution.java 에서 만든다.
// 그 줄 번호가 편집기 글(숨은 머리 + startCode)에서도 같은 문장을 가리켜야 강조 줄이 뜬다. 숨은 머리 줄 수가 바뀌면 여기서 먼저 걸린다.
test("level-001 시험용 Trace 의 줄이 편집기 글의 명령 줄을 가리킨다", () => {
  const levelDir = join(root, "levels");
  const level = JSON.parse(readFileSync(join(levelDir, "level-001.json"), "utf8")) as { startCode: string; visible: "run" | "method" | "class" | "file" };
  const trace = JSON.parse(readFileSync(join(root, "web/fixtures/level-001.trace.json"), "utf8")) as { turns: { line: number }[] };
  const solution = readFileSync(join(levelDir, "level-001.solution.java"), "utf8").split("\n");
  const full = buildSource(level.startCode);
  const lines = full.split("\n");
  const { shown } = computeLayout(full, level.visible);
  const first = full.slice(0, shown.start).split("\n").length;
  const last = full.slice(0, shown.end - 1).split("\n").length;
  assert.ok(trace.turns.length > 0);
  for (const t of trace.turns) {
    assert.ok(t.line >= first && t.line <= last, `턴 ${t.line}줄이 편집기에 보이는 범위(${first}~${last}줄) 밖이다 — 숨은 머리 줄 수가 바뀌었으면 level-001.solution.java 의 머리를 맞추고 UPDATE_FIXTURES=1 로 Trace 를 다시 만든다`);
    assert.match(lines[t.line - 1], /hero\./, `편집기 글 ${t.line}줄이 명령 줄이 아니다: ${lines[t.line - 1]}`);
    assert.match(solution[t.line - 1], /hero\./, `모범 답안 ${t.line}줄이 명령 줄이 아니다`);
  }
  // 모범 답안의 클래스·run 머리가 편집기 글과 같은 줄에 있다
  assert.equal(solution.findIndex((l) => /public class/.test(l)), lines.findIndex((l) => /public class/.test(l)));
  assert.equal(solution.findIndex((l) => /public void run/.test(l)), lines.findIndex((l) => /public void run/.test(l)));
});
