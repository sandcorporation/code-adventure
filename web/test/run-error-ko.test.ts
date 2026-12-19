import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runErrorSentence } from "../src/app/fail-note.ts";

// 리뷰 7바퀴(#160): 실행기가 끝내 못 돌았을 때(wasm 트랩·JS 오류) 한국어 틀에 영어 원문만 남지 않는다.
const hangul = /[가-힣]/;

test("0 으로 나눈 wasm 트랩은 한국어로 말한다", () => {
  const s = runErrorSentence("RuntimeError: divide by zero");
  assert.match(s, /0 으로 나/);
  assert.doesNotMatch(s, /RuntimeError|divide by zero/);
});

test("끝없는 메서드 부름·메모리·알 수 없는 오류도 한국어 문장이다", () => {
  assert.match(runErrorSentence("RangeError: Maximum call stack size exceeded"), /자기 자신|끝없이/);
  assert.match(runErrorSentence("RuntimeError: memory access out of bounds"), /칸|범위/);
  assert.match(runErrorSentence("RuntimeError: unreachable"), hangul);
  for (const raw of ["Error: (could not fetch message)", "TypeError: x is not a function", "", "실행이 끊겼어요"]) {
    const s = runErrorSentence(raw);
    assert.match(s, hangul, raw);
    assert.doesNotMatch(s, /TypeError|could not fetch/, raw);
  }
});

test("화면 코드는 실행기 오류를 이 문장으로 말한다", () => {
  const src = readFileSync(new URL("../src/app/level-screen.ts", import.meta.url), "utf8");
  assert.match(src, /runErrorSentence\(/);
  assert.doesNotMatch(src, /실행하지 못했어요: \$\{err instanceof Error \? err\.message/);
});
