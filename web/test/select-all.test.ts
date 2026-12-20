// 전체 선택(Ctrl/⌘+A)은 고칠 수 있는 줄을 고른다(#190): 잠긴 줄까지 고르면 지우기가 통째로 막힌다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { selectAllTarget } from "../src/layout.ts";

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
