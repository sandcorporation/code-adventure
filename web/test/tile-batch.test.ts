import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createModel } from "../src/assets.ts";
import { FLOOR_TRIANGLES, WALL_TRIANGLES } from "../src/render-budget.ts";
import { batchTiles } from "../src/tile-batch.ts";
import { loadTestAssets } from "./asset-loader.ts";

test.before(loadTestAssets);

/** cols×rows 판의 모든 칸. */
const board = (cols: number, rows: number) => Array.from({ length: cols * rows }, (_, i) => ({ x: i % cols, y: Math.floor(i / cols) }));
const triangles = (b: ReturnType<typeof batchTiles>) => b.meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0);

test("칸이 몇이든 메시는 모형의 메시 수만큼이다", () => {
  const cells = board(29, 17);
  const floor = batchTiles(createModel("floor"), cells);
  const wall = batchTiles(createModel("wall"), cells);
  assert.equal(floor.meshes.length, 1);
  assert.equal(wall.meshes.length, 1);
});

test("큰 판(29×17)의 바닥·벽은 삼각형 상한 안에 든다", () => {
  const half = board(29, 17).filter((c) => (c.x + c.y) % 2 === 0); // 색 하나의 바닥 메시가 맡는 칸
  const walls = board(29, 17).filter((c) => c.x === 0 || c.y === 0 || c.x === 28 || c.y === 16 || (c.x % 2 === 0 && c.y % 2 === 0));
  const floor = batchTiles(createModel("floor"), half, { cull: { down: true, side: true }, triangleBudget: FLOOR_TRIANGLES });
  const wall = batchTiles(createModel("wall"), walls, { cull: { down: true }, triangleBudget: WALL_TRIANGLES });
  assert.ok(triangles(floor) <= FLOOR_TRIANGLES, `바닥 ${triangles(floor)}`);
  assert.ok(triangles(wall) <= WALL_TRIANGLES, `벽 ${triangles(wall)}`);
});

test("작은 판은 모양을 깎지 않고, 안 보이는 면(아래·옆)만 뺀다", () => {
  const cells = board(9, 7);
  const full = batchTiles(createModel("wall"), cells);
  const culled = batchTiles(createModel("wall"), cells, { cull: { down: true }, triangleBudget: WALL_TRIANGLES });
  assert.equal(full.trianglesPerCell[0], 494);
  assert.equal(culled.trianglesPerCell[0], 494 - 116);
  const noSide = batchTiles(createModel("floor"), cells, { cull: { down: true, side: true }, triangleBudget: FLOOR_TRIANGLES });
  assert.equal(noSide.trianglesPerCell[0], 156);
});

test("합쳐도 판의 바깥 모서리는 칸 가장자리에 그대로 놓인다(깎아도 이웃 칸과 틈이 없다)", () => {
  for (const budget of [undefined, 3000]) {
    const cells = board(29, 17);
    const batch = batchTiles(createModel("wall"), cells, { cull: { down: true }, triangleBudget: budget });
    const box = new THREE.Box3().setFromBufferAttribute(batch.meshes[0].geometry.attributes.position as THREE.BufferAttribute);
    assert.ok(Math.abs(box.min.x + 0.5) < 1e-6 && Math.abs(box.max.x - 28.5) < 1e-6, `x ${box.min.x}..${box.max.x} (예산 ${budget})`);
    assert.ok(Math.abs(box.min.z + 0.5) < 1e-6 && Math.abs(box.max.z - 16.5) < 1e-6, `z ${box.min.z}..${box.max.z} (예산 ${budget})`);
    assert.ok(Math.abs(box.max.y - 0.5) < 1e-6 && box.min.y >= -1e-6, `y ${box.min.y}..${box.max.y}`);
  }
});

test("삼각형 번호로 그 삼각형이 속한 칸을 찾는다", () => {
  const cells = [{ x: 3, y: 5 }, { x: 4, y: 5 }, { x: 9, y: 2 }];
  const batch = batchTiles(createModel("wall"), cells, { cull: { down: true } });
  const per = batch.trianglesPerCell[0];
  assert.deepEqual(batch.cellOfFace(batch.meshes[0], 0), { x: 3, y: 5 });
  assert.deepEqual(batch.cellOfFace(batch.meshes[0], per), { x: 4, y: 5 });
  assert.deepEqual(batch.cellOfFace(batch.meshes[0], 3 * per - 1), { x: 9, y: 2 });
});

test("합친 모형도 테마 색을 칠하면 같은 재질에 먹는다", () => {
  const template = createModel("wall");
  const batch = batchTiles(template, board(3, 3));
  template.paint({ wall: "#112233", floor: "#000000", floor2: "#000000", acc: "#000000", hero: "#000000" });
  const mat = batch.meshes[0].material as THREE.MeshStandardMaterial;
  assert.equal(mat.color.getHexString(), "112233");
  assert.equal(batch.model.color(), "112233");
});

test("이웃 칸이 마주 닿은 옆면은 뺀다(안쪽 칸이 가장 적다) — 판 가장자리 쪽은 그대로 남는다", () => {
  const cells = board(3, 3);
  const plain = batchTiles(createModel("wall"), cells, { cull: { down: true } });
  const shared = batchTiles(createModel("wall"), cells, { cull: { down: true }, hideShared: true });
  assert.ok(shared.triangleCount < plain.triangleCount, `${shared.triangleCount} < ${plain.triangleCount}`);
  assert.equal(plain.triangleCount, 9 * plain.trianglesPerCell[0]);
  // 가운데 칸(4번째 삼각형 묶음)의 면은 가장자리 칸보다 적다
  const center = cells.findIndex((c) => c.x === 1 && c.y === 1);
  const corner = cells.findIndex((c) => c.x === 0 && c.y === 0);
  const count = (idx: number) => {
    const m = shared.meshes[0];
    let n = 0;
    for (let f = 0; f < shared.triangleCount; f++) if (shared.cellOfFace(m, f) === cells[idx]) n++;
    return n;
  };
  assert.ok(count(center) < count(corner), `가운데 ${count(center)} < 모서리 ${count(corner)}`);
  assert.deepEqual(shared.cellOfFace(shared.meshes[0], 0), cells[0]);
  assert.deepEqual(shared.cellOfFace(shared.meshes[0], shared.triangleCount - 1), cells[8]);
});
