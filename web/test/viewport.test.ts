import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_DESKTOP_WIDTH, needsDesktop } from "../src/app/viewport.ts";

test("폭 900 미만이거나 터치 전용이면 PC 안내", () => {
  assert.equal(needsDesktop(MIN_DESKTOP_WIDTH - 1, false), true);
  assert.equal(needsDesktop(390, false), true);
  assert.equal(needsDesktop(MIN_DESKTOP_WIDTH, false), false);
  assert.equal(needsDesktop(1280, false), false);
  // 넓은 터치 전용 기기(태블릿)도 안내
  assert.equal(needsDesktop(1280, true), true);
});
