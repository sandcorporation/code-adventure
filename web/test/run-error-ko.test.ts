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

// 리뷰 8바퀴(#165): 서버 실행기에 닿지 못한 일은 코드 탓이 아니다.
test("연결이 끊기면(Failed to fetch 등) 코드를 고치라 하지 않고 연결 문장으로 말한다", () => {
  for (const raw of ["TypeError: Failed to fetch", "TypeError: NetworkError when attempting to fetch resource.", "TypeError: Load failed", "TypeError: fetch failed"]) {
    const s = runErrorSentence(raw);
    assert.equal(s, "연결이 끊겼어요 · 코드 탓이 아니에요 · 연결을 확인하고 다시 실행해 보세요", raw);
    assert.doesNotMatch(s, /코드를 고치고|코드를 실행하다/);
  }
});

test("서버 오류(5xx)도 코드 탓이 아닌 문장이다 · 상태 코드가 없어도 「요청 실패(5xx)」 글로 안다", () => {
  const want = "서버가 실행을 끝내지 못했어요 · 코드 탓이 아니에요 · 잠시 뒤 다시 실행해 보세요";
  assert.equal(runErrorSentence("요청 실패(502)"), want);
  assert.equal(runErrorSentence("Internal Server Error", 500), want);
  // 서버가 한국어 이유를 보낸 4xx 는 그 이유 그대로 남긴다
  assert.match(runErrorSentence("이미 실행 중이다", 429), /이미 실행 중이다/);
});

test("화면 코드는 실행기 오류를 이 문장으로 말한다", () => {
  const src = readFileSync(new URL("../src/app/level-screen.ts", import.meta.url), "utf8");
  assert.match(src, /runErrorSentence\(raw, /, "상태 코드도 넘긴다");
  assert.doesNotMatch(src, /실행하지 못했어요: \$\{err instanceof Error \? err\.message/);
});
