import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildSource, computeLayout, joinSource } from "../src/layout.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";

// #210 4: 편집기 글이 줄바꿈 없이 끝나면(Ctrl+A 로 덮어쓰고 `hero.step(1); // 메모` 한 줄만 친 때) 숨은 틀의 `}` 가 그 줄 끝에 붙어
// 마지막 줄의 `//` 가 닫는 괄호를 주석으로 삼켰다(「편집기에 안 보이는 부분에 문제가 있어요 … } 가 모자라요」). 브라우저 실제 흐름은 e2e/last-line-comment-210.spec.ts.
const levelOf = (id: string): { startCode: string; visible: "run" | "method" | "class" | "file" } =>
  JSON.parse(readFileSync(new URL(`../../levels/${id}.json`, import.meta.url), "utf8"));

/** 편집기가 다루는 세 조각(앞 틀·보이는 글·뒤 틀) */
function parts(id: string) {
  const level = levelOf(id);
  const full = buildSource(level.startCode);
  const lay = computeLayout(full, level.visible);
  return { prefix: full.slice(0, lay.shown.start), suffix: full.slice(lay.shown.end), shownStart: lay.shown.start };
}

/** `//` 주석을 지운 코드에서 중괄호가 짝이 맞는가 */
function balanced(source: string): boolean {
  let depth = 0;
  for (const line of source.split("\n")) for (const ch of line.replace(/\/\/.*$/, "")) depth += ch === "{" ? 1 : ch === "}" ? -1 : 0;
  return depth === 0;
}

for (const [id, body] of [
  ["level-001", "hero.step(1); // 메모"],
  ["level-001", "hero.step(3); hero.turn(Direction.RIGHT); // hero.step(2);"],
  ["level-001", "    hero.step(3);\n    hero.turn(Direction.RIGHT);\n    hero.step(2); // 끝"],
  ["level-141", "public void run() {\n    hero.step(1);\n} // 메모"],
] as const) {
  test(`${id}: 줄바꿈 없이 끝난 글 ${JSON.stringify(body)} 도 숨은 틀을 주석으로 먹지 않는다`, () => {
    const { prefix, suffix } = parts(id);
    // 옛 붙이기(prefix + body + suffix)는 마지막 줄의 // 가 뒤 틀의 `}` 를 삼킨다
    assert.ok(!balanced(prefix + body + suffix), "옛 붙이기는 닫는 괄호가 모자라다");
    assert.ok(balanced(joinSource(prefix, body, suffix)));
  });
}

test("이미 줄바꿈으로 끝난 글·비어 있는 글은 그대로 붙인다(빈 줄이 늘지 않는다)", () => {
  const { prefix, suffix } = parts("level-001");
  assert.equal(joinSource(prefix, "hero.step(1);\n", suffix), prefix + "hero.step(1);\n" + suffix);
  assert.equal(joinSource(prefix, "", suffix), prefix + suffix);
  assert.equal(joinSource("a\n", "b", ""), "a\nb");
  assert.equal(joinSource("a\n", "b", "\nc"), "a\nb\nc");
});

test("끼운 줄바꿈은 보이는 글 뒤라 편집기 줄 번호가 그대로다", () => {
  const { prefix, suffix, shownStart } = parts("level-001");
  const body = "hero.step(1); // 메모";
  const joined = joinSource(prefix, body, suffix);
  const shown = { start: shownStart, end: shownStart + body.length };
  const fullLine = joined.slice(0, shownStart).split("\n").length; // 첫 보이는 줄의 전체 소스 줄 번호
  assert.equal(toEditorLine(fullLine, joined, shown), 1);
});
