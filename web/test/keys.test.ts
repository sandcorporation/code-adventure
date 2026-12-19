// 힌트 단축키는 한 가지 표기(Alt+H)다. 힌트 창·결과 카드 안에서는 H 만 눌러도 같다(코드 칸에서는 H 가 글자라서 Alt+H 만) — #125.
import assert from "node:assert/strict";
import { test } from "node:test";
import { HINT_KEY_LABEL, isHintNextKey, isHintOpenKey } from "../src/app/keys.ts";

const k = (o: Partial<KeyboardEvent>) => ({ key: "", code: "", altKey: false, ctrlKey: false, metaKey: false, ...o }) as KeyboardEvent;

test("표기는 Alt+H 하나", () => {
  assert.equal(HINT_KEY_LABEL, "Alt+H");
});

test("열기: Alt+H 만(맥 Option+H 는 글자가 달라 code 로 본다)", () => {
  assert.equal(isHintOpenKey(k({ key: "h", code: "KeyH", altKey: true })), true);
  assert.equal(isHintOpenKey(k({ key: "˙", code: "KeyH", altKey: true })), true);
  assert.equal(isHintOpenKey(k({ key: "h", code: "KeyH" })), false);
  assert.equal(isHintOpenKey(k({ key: "h", code: "KeyH", altKey: true, ctrlKey: true })), false);
});

test("다음 힌트: 창 안에서는 H 도 Alt+H 도", () => {
  assert.equal(isHintNextKey(k({ key: "h", code: "KeyH" })), true);
  assert.equal(isHintNextKey(k({ key: "H", code: "KeyH" })), true);
  assert.equal(isHintNextKey(k({ key: "˙", code: "KeyH", altKey: true })), true);
  assert.equal(isHintNextKey(k({ key: "j", code: "KeyJ" })), false);
  assert.equal(isHintNextKey(k({ key: "h", code: "KeyH", ctrlKey: true })), false);
});
