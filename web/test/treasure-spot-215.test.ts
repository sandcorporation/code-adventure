// 보물 별을 놓치고 깼을 때 결과 카드가 보물의 자리를 짚는다(#215 2). 답·길은 말하지 않는다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildResult, treasureSpots, type TraceSummary } from "../src/app/result.ts";
import type { LevelJson } from "../src/app/levels.ts";

const level = { id: "level-007", map: ["###########", "#####T#####", "#####.#####", "#####.#####", "#S.......E#", "###########"], stars: { escape: true, treasure: null, code: null } } as unknown as LevelJson;
const trace = (stars: Record<string, "earned" | "missed" | "pending">, extra: Partial<TraceSummary> = {}): TraceSummary => ({
  stars,
  missed: { treasure: "보물을 밟고 출구에 닿으면 ⭐ 하나 더" },
  end: { reason: "escaped", turns: 8, message: null },
  ...extra,
});

test("보물을 못 얻고 깼으면 보물이 지도 몇 열 몇 행에 있는지 말한다", () => {
  const m = buildResult(level, trace({ escape: "earned", treasure: "missed", code: "pending" }));
  const row = m.rows.find((r) => r.star === "treasure");
  assert.equal(row?.kind, "miss");
  assert.equal(row?.text, "보물을 밟고 출구에 닿으면 ★ 하나 더 · 보물은 지도 6열 2행에 있어요");
});

test("보물을 얻었으면 자리를 말하지 않는다", () => {
  const m = buildResult(level, trace({ escape: "earned", treasure: "earned", code: "pending" }));
  assert.ok(m.rows.every((r) => !r.text.includes("지도")));
});

test("출구를 못 닿으면 보물 줄이 없으니 자리도 말하지 않는다", () => {
  const m = buildResult(level, trace({ escape: "missed", treasure: "missed", code: "pending" }, { end: { reason: "timeout", turns: 8, message: null } }));
  assert.ok(m.rows.every((r) => !r.text.includes("보물은 지도")));
});

test("보물 칸이 여럿이면 모두 쓰고, 없으면 빈 목록", () => {
  assert.deepEqual(treasureSpots(["#T#", "#.T"]), ["2열 1행", "3열 2행"]);
  assert.deepEqual(treasureSpots(["#S#"]), []);
  assert.deepEqual(treasureSpots(undefined), []);
});
