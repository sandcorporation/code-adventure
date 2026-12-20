// 전체 선택(Ctrl/⌘+A)은 고칠 수 있는 줄을 고른다(#190): 잠긴 줄까지 고르면 지우기가 통째로 막힌다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSource, computeLayout, selectAllTarget, selectCells, type Range } from "../src/layout.ts";

const one = [{ start: 20, end: 60 }];

test("고칠 줄이 한 구간이면 그 구간을 고르고, 한 번 더 누르면 글 전체", () => {
  assert.deepEqual(selectAllTarget(one, 30, 30, 80), { start: 20, end: 60 });
  assert.deepEqual(selectAllTarget(one, 20, 60, 80), { start: 0, end: 80 });
});

test("글 전체가 고칠 수 있으면 처음 누른 것이 곧 글 전체", () => {
  assert.deepEqual(selectAllTarget([{ start: 0, end: 80 }], 80, 80, 80), { start: 0, end: 80 });
});

test("구간이 여럿이면 커서가 든 구간, 잠긴 줄 위면 뒤쪽 첫 구간, 끝이면 마지막 구간", () => {
  const two = [{ start: 10, end: 30 }, { start: 50, end: 70 }];
  assert.deepEqual(selectAllTarget(two, 55, 55, 90), { start: 50, end: 70 });
  assert.deepEqual(selectAllTarget(two, 35, 35, 90), { start: 50, end: 70 });
  assert.deepEqual(selectAllTarget(two, 80, 80, 90), { start: 50, end: 70 });
  assert.deepEqual(selectAllTarget(two, 0, 0, 90), { start: 10, end: 30 });
});

test("고칠 줄이 하나도 없으면 글 전체", () => {
  assert.deepEqual(selectAllTarget([], 0, 0, 40), { start: 0, end: 40 });
  assert.deepEqual(selectAllTarget([{ start: 5, end: 5 }], 0, 0, 40), { start: 0, end: 40 });
});

// #209 2: Ctrl+A+Delete 로 비운 칸에 커서가 있는 채 Ctrl+A 를 다시 누르면 빈 칸을 건너뛰어 run() 본문을 골랐다(지우면 그 본문이 날아가고 커서도 run() 안으로).
test("커서가 빈 칸 안에 있으면 Ctrl+A 는 그 칸을 떠나지 않는다(다음 칸을 고르지 않는다)", () => {
  const cells = [{ start: 10, end: 10 }, { start: 50, end: 70 }];
  assert.deepEqual(selectAllTarget(cells, 10, 10, 90), { start: 10, end: 10 });
  // 그렇게 머문 채 바로 한 번 더 누르면 글 전체
  assert.deepEqual(selectAllTarget(cells, 10, 10, 90, true), { start: 0, end: 90 });
  // 글 맨 끝의 빈 쓸 자리는 칸으로 치지 않는다: 끝에서 누르면 예전처럼 마지막 칸
  assert.deepEqual(selectAllTarget([{ start: 50, end: 70 }, { start: 90, end: 90 }], 90, 90, 90), { start: 50, end: 70 });
});

// 클래스가 보이는 단계(이벤트 메서드를 더하는 9층~)에서 Ctrl+A 뒤 지우기가 run() 의 닫는 `}` 줄까지 지우던 것(#194 5)
const shownLayout = (start: string, visible: "class" | "method") => {
  const lay = computeLayout(buildSource(start), visible);
  const text = lay.full.slice(lay.shown.start, lay.shown.end);
  const editable: Range[] = lay.editable.map((r) => ({ start: r.start - lay.shown.start, end: r.end - lay.shown.start }));
  return { text, editable };
};
const pick = (text: string, editable: Range[], caret: number): string => {
  const t = selectAllTarget(selectCells(text, editable), caret, caret, text.length);
  return text.slice(t.start, t.end);
};

test("run() 아래에 메서드가 있는 단계: Ctrl+A 는 run() 안쪽 줄만 고르고 닫는 중괄호 줄은 남긴다", () => {
  const start = "public void run() {\n    hero.step(2);\n}\n\npublic void onBlocked() {\n    hero.turnRight();\n}";
  for (const visible of ["class", "method"] as const) {
    const { text, editable } = shownLayout(start, visible);
    const inRun = text.indexOf("hero.step") + 3;
    assert.equal(pick(text, editable, inRun), "        hero.step(2);\n", visible);
    // 지금 고른 것을 지워도 run() 의 `}` 줄과 메서드 줄은 그대로다
    const t = selectAllTarget(selectCells(text, editable), text.indexOf("hero.step"), text.indexOf("hero.step"), text.length);
    const left = text.slice(0, t.start) + text.slice(t.end);
    assert.match(left, /run\(\) \{\n\s*\}\n/, left);
    assert.ok(left.includes("onBlocked"), left);
    // 메서드 칸에서는 그 아래 줄들(run() 의 `}` 줄은 빼고)
    const inMethod = text.indexOf("hero.turnRight") + 2;
    const got = pick(text, editable, inMethod);
    assert.ok(got.includes("onBlocked") && got.includes("hero.turnRight") && !got.includes("hero.step"), got);
  }
});

test("run() 만 보이는 단계는 달라지지 않는다", () => {
  const lay = computeLayout(buildSource("public void run() {\n    hero.step(2);\n}"), "run");
  const text = lay.full.slice(lay.shown.start, lay.shown.end);
  const editable = lay.editable.map((r) => ({ start: r.start - lay.shown.start, end: r.end - lay.shown.start }));
  assert.deepEqual(selectCells(text, editable), editable);
});

test("Ctrl+A 를 두 번 누르면 글 전체(잠긴 줄 포함), 칸을 이미 골랐을 때만", () => {
  const { text, editable } = shownLayout("public void run() {\n    hero.step(2);\n}", "class");
  const cells = selectCells(text, editable);
  const first = selectAllTarget(cells, 40, 40, text.length);
  const second = selectAllTarget(cells, first.start, first.end, text.length);
  assert.deepEqual(second, { start: 0, end: text.length });
});
