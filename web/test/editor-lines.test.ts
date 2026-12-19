// 코드 칸의 줄이 고칠 수 있는 줄인지 잠긴 줄인지(낭독 이름·알림이 읽는다, #125).
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSource, computeLayout } from "../src/layout.ts";
import { describeLines, lineKinds } from "../src/editor-lines.ts";

function shownOf(visible: "run" | "class" | "file") {
  const full = buildSource("public void run() {\n    hero.step(1);\n}");
  const lay = computeLayout(full, visible);
  const text = full.slice(lay.shown.start, lay.shown.end);
  const editable = lay.editable.map((r) => ({ start: r.start - lay.shown.start, end: r.end - lay.shown.start }));
  return { text, editable };
}

test("class: 클래스 머리·run 머리·클래스 닫는 줄은 잠기고 run 안쪽(닫는 괄호 줄 포함)은 고친다", () => {
  const { text, editable } = shownOf("class");
  assert.deepEqual(lineKinds(text, editable), ["lock", "lock", "lock", "edit", "edit", "lock"]);
});

test("줄 설명: 고칠 줄과 잠긴 줄이 번호로 갈린다", () => {
  assert.equal(describeLines(["lock", "lock", "edit", "edit", "lock"]), "고칠 수 있는 줄: 3–4줄 · 잠긴 줄: 1–2줄, 5줄");
  assert.equal(describeLines(["edit"]), "고칠 수 있는 줄: 1줄");
  assert.equal(describeLines(["lock"]), "잠긴 줄: 1줄");
});

test("run: 보이는 글 전체가 고칠 수 있다", () => {
  const { text, editable } = shownOf("run");
  assert.ok(lineKinds(text, editable).every((k) => k === "edit"));
});
