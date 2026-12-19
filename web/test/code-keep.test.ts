import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildSource, computeLayout, restoredSource } from "../src/layout.ts";

// 리뷰 6바퀴(#157): 깬 단계를 다시 열면 늘 마지막으로 실행한 내 코드가 나온다 — 줄만 바꾼 것도, 다 지우고 새로 친 것도, 공백뿐인 제출만 뺀다.
const levelOf = (id: string): { startCode: string; visible: "run" | "method" | "class" | "file" } =>
  JSON.parse(readFileSync(new URL(`../../levels/${id}.json`, import.meta.url), "utf8"));

function setup(id: string) {
  const level = levelOf(id);
  const start = buildSource(level.startCode);
  const lay = computeLayout(start, level.visible);
  /** 편집기에서 보이는 글을 body 로 바꿔 실행했을 때 서버·저장소에 남는 파일 전체 글 */
  const ran = (body: string) => start.slice(0, lay.shown.start) + body + start.slice(lay.shown.end);
  return { level, start, ran };
}

test("1-2: 줄만 바꿔 실행한 코드가 다시 열면 그대로 나온다", () => {
  const { level, start, ran } = setup("level-002");
  const saved = ran("    hero.step(3);\n    hero.turn(Direction.LEFT);\n    hero.step(5);\n");
  assert.equal(restoredSource(start, level.visible, saved), saved);
});

test("1-2: 전부 지우고 새로 쳐서 마지막 줄 끝 줄바꿈 없이 실행한 코드도 그대로 나온다", () => {
  const { level, start, ran } = setup("level-002");
  const saved = ran("hero.step(2);");
  // 편집기에는 친 그대로(닫는 중괄호 줄은 아래 새 줄로) 보인다
  assert.equal(restoredSource(start, level.visible, saved), ran("hero.step(2);\n"));
});

// 공백뿐인 제출은 내 코드가 아니다: 되살리면 처음 연 화면의 설명이 지워진다(#151 1-20)
test("보이는 곳을 공백뿐으로 실행했으면 되살리지 않고 처음 코드를 보인다", () => {
  const { level, start, ran } = setup("level-002");
  for (const body of ["", "\n", "    \n"]) {
    assert.equal(restoredSource(start, level.visible, ran(body)), null, JSON.stringify(body));
  }
});

test("4-20 처럼 빈 시작 코드인 단계도 쓴 코드가 그대로 나온다", () => {
  const { level, start, ran } = setup("level-080");
  const saved = ran("    hero.step(4);\n");
  assert.equal(restoredSource(start, level.visible, saved), saved);
});

test("잠긴 앞뒤가 다르면(단계가 고쳐진 뒤) 열지 않는다", () => {
  const { level, start } = setup("level-002");
  assert.equal(restoredSource(start, level.visible, start.replace("public class Solution", "public class Other")), null);
});

// 리뷰 7바퀴(#160): method 단계(level-101 부터)에서도 끝 줄바꿈 없이 새로 친 코드가 다시 열 때 남는다.
test("method 단계(2-1 걷기 도우미): 끝 줄바꿈 없이 새로 친 코드도 그대로 남고 닫는 중괄호는 아래 새 줄로 보인다", () => {
  const { level, start, ran } = setup("level-101");
  const lay = computeLayout(start, level.visible);
  const shown = start.slice(lay.shown.start, lay.shown.end);
  const head = shown.slice(0, shown.indexOf("public void run() {\n") + "public void run() {\n".length);
  // run 머리까지는 잠겨 있고, 그 아래를 지우고 새로 쳐서 닫는 중괄호까지 쓴 뒤 줄바꿈 없이 실행
  const typed = head + "        walk(20);\n        hero.turn(Direction.RIGHT);\n    }";
  assert.equal(restoredSource(start, level.visible, ran(typed)), ran(typed + "\n"));
});

test("method 단계: 줄바꿈 없이 새로 쳤어도 바뀐 틀(클래스 머리)이면 되살리지 않는다", () => {
  const { level, start, ran } = setup("level-101");
  const lay = computeLayout(start, level.visible);
  const shown = start.slice(lay.shown.start, lay.shown.end);
  const run = shown.indexOf("public void run() {\n") + "public void run() {\n".length;
  const typed = shown.slice(0, run) + "        walk(1);\n    }";
  assert.equal(restoredSource(start, level.visible, ran(typed).replace("public class Solution", "public class Other")), null);
});
