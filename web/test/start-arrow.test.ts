// 처음 방향 표시의 자리: 출발 칸 앞 바닥, 앞이 벽이면 칸 안에서 끝난다(#126).
import assert from "node:assert/strict";
import { test } from "node:test";
import { arrowSpot } from "../src/start-arrow.ts";

const MAP = ["#####", "#S..#", "#.#.#", "#####"];

test("동쪽을 보면 출발 칸 오른쪽에 놓이고 각도는 0", () => {
  const a = arrowSpot(MAP, { x: 1, y: 1, dir: "E" });
  assert.equal(a.angle, 0);
  assert.ok(a.x > 1 && a.x < 2 && a.z === 1);
  assert.ok(a.length > 0.4);
});

test("남쪽을 보면 아래쪽, 각도 90", () => {
  const a = arrowSpot(MAP, { x: 1, y: 1, dir: "S" });
  assert.equal(a.angle, 90);
  assert.ok(a.z > 1 && a.x === 1);
});

test("앞이 벽이면 화살표가 짧아 벽 안으로 들어가지 않는다", () => {
  const open = arrowSpot(MAP, { x: 1, y: 1, dir: "E" });
  const wall = arrowSpot(MAP, { x: 1, y: 1, dir: "N" });
  assert.ok(wall.length < open.length);
  assert.ok(0.3 + wall.length <= 0.5 + 1e-9, "칸 가장자리(0.5) 안에서 끝난다");
});
