// 길 가장자리 선의 자리(#132): 벽과 맞닿은 길 칸의 변 안쪽에만 놓인다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ROAD_EDGE_WIDTH, roadEdges } from "../src/road-edge.ts";

test("벽 칸에 둘러싸이지 않은 길 칸은 선이 없다", () => {
  assert.deepEqual(roadEdges(["..", ".."]), []);
});

test("길 한 칸이 벽 넷에 둘러싸이면 변마다 하나, 모두 칸 안쪽에 있다", () => {
  const edges = roadEdges(["###", "#.#", "###"]);
  assert.equal(edges.length, 4);
  for (const e of edges) {
    assert.ok(e.x - e.w / 2 >= 1 - 0.5 - 1e-9 && e.x + e.w / 2 <= 1 + 0.5 + 1e-9, "x 가 칸 밖");
    assert.ok(e.z - e.d / 2 >= 1 - 0.5 - 1e-9 && e.z + e.d / 2 <= 1 + 0.5 + 1e-9, "z 가 칸 밖");
  }
  const north = edges.find((e) => e.z < 1 && e.w === 1);
  assert.ok(north && Math.abs(north.z - (0.5 + ROAD_EDGE_WIDTH / 2)) < 1e-9, "북쪽 선은 칸 윗변에 붙는다");
});

test("벽 칸 자신과 지도 밖·장식 칸과의 경계에는 선이 없다", () => {
  const edges = roadEdges(["#.P"]);
  // (1,0) 길 칸은 왼쪽만 벽과 맞닿는다
  assert.equal(edges.length, 1);
  assert.ok(edges[0].x < 1 && edges[0].d === 1);
});
