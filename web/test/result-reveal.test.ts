// 결과 카드: 받은 별이 하나씩 채워지고 별마다 소리, 층을 깨면 끝에 층 깨는 소리, 실패는 실패 소리 하나.
import assert from "node:assert/strict";
import { test } from "node:test";
import { REVEAL_FIRST_MS, REVEAL_STEP_MS, revealPlan, type ResultModel } from "../src/app/result.ts";

const model = (over: Partial<ResultModel> & { stars?: Partial<ResultModel["stars"]> }): ResultModel => {
  const stars = { escape: false, treasure: false, code: false, ...over.stars };
  return { escaped: true, turns: 5, rows: [], earned: Object.values(stars).filter(Boolean).length, ...over, stars };
};

test("별 셋을 받으면 하나씩 시간 간격을 두고 채워진다", () => {
  const plan = revealPlan(model({ stars: { escape: true, treasure: true, code: true } }), false);
  assert.deepEqual(
    plan.map((s) => [s.fill, s.sound]),
    [["escape", "sfx-star"], ["treasure", "sfx-star"], ["code", "sfx-star"]],
  );
  assert.deepEqual(plan.map((s) => s.atMs), [REVEAL_FIRST_MS, REVEAL_FIRST_MS + REVEAL_STEP_MS, REVEAL_FIRST_MS + 2 * REVEAL_STEP_MS]);
});

test("받은 별만 채우고 놓친 별은 건너뛴다", () => {
  const plan = revealPlan(model({ stars: { escape: true, code: true } }), false);
  assert.deepEqual(plan.map((s) => s.fill), ["escape", "code"]);
});

test("층을 깼으면 별을 다 채운 뒤 층 깨는 소리", () => {
  const plan = revealPlan(model({ stars: { escape: true } }), true);
  assert.deepEqual(plan.map((s) => s.sound), ["sfx-star", "sfx-floor-clear"]);
  assert.equal(plan[1].fill, undefined);
  assert.equal(plan[1].atMs, REVEAL_FIRST_MS + REVEAL_STEP_MS);
});

test("탈출하지 못하면 별 없이 실패 소리 하나(층을 깼다는 값이 와도)", () => {
  assert.deepEqual(revealPlan(model({ escaped: false }), true), [{ atMs: 150, sound: "sfx-fail" }]);
});
