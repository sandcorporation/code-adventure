import assert from "node:assert/strict";
import { test } from "node:test";
import { createModel } from "../src/assets.ts";
import { regions } from "../src/regions.ts";
import { FLOOR_TRIANGLES, WALL_TRIANGLES } from "../src/render-budget.ts";
import { batchTiles } from "../src/tile-batch.ts";
import { loadTestAssets } from "./asset-loader.ts";

test.before(loadTestAssets);

const board = (cols: number, rows: number) => Array.from({ length: cols * rows }, (_, i) => ({ x: i % cols, y: Math.floor(i / cols) }));
const triangles = (b: ReturnType<typeof batchTiles>) => b.meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0);

// 가장 큰 판(29×17)에서 장소마다 바닥(색 셋)·벽을 합친 삼각형이 stage.ts 가 쓰는 예산 안에 든다.
for (const region of Object.values(regions)) {
  test(`${region.id}: 29×17 판의 바닥·벽은 삼각형 예산 안에 든다`, () => {
    const cells = board(29, 17);
    const walls = cells.filter((c) => c.x === 0 || c.y === 0 || c.x === 28 || c.y === 16 || (c.x % 2 === 0 && c.y % 2 === 0));
    const open = cells.filter((c) => !walls.includes(c));
    const floorBudget = Math.floor((2 * FLOOR_TRIANGLES) / 3);
    const floorIds = [region.models.floor, region.models.floor, region.models.base ?? region.models.floor];
    const parts = [open.filter((c) => (c.x + c.y) % 2 === 0), open.filter((c) => (c.x + c.y) % 2 === 1), walls];
    parts.forEach((part, i) => {
      const b = batchTiles(createModel(floorIds[i], "floor"), part, { cull: { down: true, side: true }, triangleBudget: floorBudget });
      assert.ok(triangles(b) <= floorBudget, `${region.id} 바닥 ${i} ${triangles(b)} > ${floorBudget}`);
    });
    const wall = batchTiles(createModel(region.models.wall, "wall"), walls, { cull: { down: true }, triangleBudget: WALL_TRIANGLES, hideShared: true });
    assert.ok(triangles(wall) <= WALL_TRIANGLES, `${region.id} 벽 ${triangles(wall)} > ${WALL_TRIANGLES}`);
  });
}
