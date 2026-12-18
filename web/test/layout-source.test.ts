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
