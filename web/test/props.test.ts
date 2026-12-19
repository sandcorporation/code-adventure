import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { DECOR_CELL, mayStand, PROP_TRIANGLE_BUDGET, placeDecor, placeProps, reach, type PropSpec } from "../src/props.ts";
import { WALL_HEIGHT } from "../src/assets.ts";
import { regionOf, regions } from "../src/regions.ts";

const ROOT = new URL("../../", import.meta.url);
const SRC = new URL("../src/", import.meta.url);

test("web/src 에는 에셋 팩 파일 경로 문자열이 없다(모형은 assets.yaml 의 ID 로만 부른다)", () => {
  const bad = /kaykit|kenney|quaternius|vendor\/|Assets\/(gltf|fbx|obj|textures)|\.(gltf|fbx|obj)\b/i;
  const hits: string[] = [];
  for (const f of readdirSync(SRC)) {
    if (!/\.(ts|css|html)$/.test(f)) continue;
    readFileSync(new URL(f, SRC), "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (bad.test(line)) hits.push(`${f}:${i + 1}: ${line.trim()}`);
      });
  }
  assert.deepEqual(hits, []);
});

const SPECS: PropSpec[] = [
  { id: "low", height: 0.3, triangles: 200 },
  { id: "mid", height: 0.9, triangles: 300 },
  { id: "tall", height: 1.8, triangles: 400 },
];

const levels = readdirSync(new URL("levels/", ROOT))
  .filter((f) => /^level-\d+\.json$/.test(f))
  .map((f) => ({ id: f.replace(".json", ""), map: (JSON.parse(readFileSync(new URL(`levels/${f}`, ROOT), "utf8")) as { map?: string[] }).map }))
  .filter((l): l is { id: string; map: string[] } => Array.isArray(l.map));

test("소품은 어느 단계에서도 걸을 수 있는 칸에 놓이지 않는다", () => {
  assert.ok(levels.length > 0);
  for (const { id, map } of levels) {
    for (const p of placeProps(map, id, SPECS)) {
      assert.equal(map[p.y]?.[p.x], "#", `${id}: 소품 ${p.id} 가 (${p.x}, ${p.y}) '${map[p.y]?.[p.x]}' 칸에 놓였다`);
    }
  }
});

test("키 큰 소품이 가릴 북쪽 칸은 모두 벽이다", () => {
  for (const { id, map } of levels) {
    for (const p of placeProps(map, id, SPECS)) {
      const spec = SPECS.find((s) => s.id === p.id)!;
      assert.ok(mayStand(map, p.x, p.y, spec.height), `${id}: ${p.id} (${p.x}, ${p.y})`);
      for (let k = 1; k <= reach(spec.height); k++) assert.ok(["#", DECOR_CELL].includes(map[p.y - k]?.[p.x] ?? "#"), `${id}: ${p.id} 가 (${p.x}, ${p.y - k}) 길 칸을 가린다`);
    }
  }
});

test("소품 삼각형은 단계마다 예산 안이고, 같은 단계는 늘 같은 배치다", () => {
  for (const { id, map } of levels) {
    const a = placeProps(map, id, SPECS);
    const tri = a.reduce((n, p) => n + SPECS.find((s) => s.id === p.id)!.triangles, 0);
    assert.ok(tri <= PROP_TRIANGLE_BUDGET, `${id}: 소품 삼각형 ${tri}`);
    assert.deepEqual(placeProps(map, id, SPECS), a, `${id}: 배치가 매번 다르다`);
  }
});

test("소품 목록이 비면 아무것도 놓지 않는다", () => {
  assert.deepEqual(placeProps(["#####", "#...#", "#####"], "x", []), []);
});

const manifest = JSON.parse(readFileSync(new URL("web/public/assets/manifest.json", ROOT), "utf8")) as { assets: Record<string, { size: number[]; triangles: number }> };

test("실제 장소 소품(manifest 의 높이·삼각형)으로도 모든 단계에서 걸을 수 있는 칸에 소품이 없고 길을 덮지 않는다", () => {
  let total = 0;
  for (const { id, map } of levels) {
    const region = regionOf(id);
    const specs: PropSpec[] = region.props.map((p) => ({ id: p, height: manifest.assets[p].size[1], triangles: manifest.assets[p].triangles }));
    const placed = placeProps(map, id, specs);
    total += placed.length;
    for (const p of placed) {
      const h = specs.find((s) => s.id === p.id)!.height;
      assert.equal(map[p.y][p.x], "#");
      for (let k = 1; k <= reach(h); k++) assert.ok(["#", DECOR_CELL].includes(map[p.y - k]?.[p.x] ?? "#"), `${id}: ${p.id} (${p.x}, ${p.y}) 가 (${p.x}, ${p.y - k}) 길 칸을 덮는다`);
    }
    if (region.props.length > 0) assert.ok(placed.length >= 3, `${id}: 소품 ${placed.length}개`);
  }
  assert.ok(total > 0);
});

// ── 장식 막힘 칸(`P`) ──────────────────────────────────────────

test("장식 막힘 칸마다 장소의 장식 소품이 정확히 하나 서고, 다른 칸에는 서지 않는다", () => {
  let cells = 0;
  for (const { id, map } of levels) {
    const region = regionOf(id);
    const placed = placeDecor(map, id, region.decor);
    const want = map.flatMap((row, y) => [...row].flatMap((ch, x) => (ch === DECOR_CELL ? [`${x},${y}`] : [])));
    cells += want.length;
    assert.deepEqual(placed.map((p) => `${p.x},${p.y}`), want, `${id}: 장식 칸과 소품 칸이 다르다`);
    for (const p of placed) assert.ok(region.decor.includes(p.id), `${id}: ${p.id} 는 ${region.id} 의 장식이 아니다`);
    assert.deepEqual(placeDecor(map, id, region.decor), placed, `${id}: 장식 배치가 매번 다르다`);
  }
  assert.ok(cells > 0, "장식 막힘 칸을 쓴 단계가 없다");
});

test("걸을 수 있는 칸(`.`·S·E·T)에는 어느 장소의 장식도 놓이지 않는다", () => {
  const map = ["#######", "#S.P.E#", "#..P..#", "#######"];
  for (const r of Object.values(regions)) {
    for (const p of placeDecor(map, "level-001", r.decor)) assert.equal(map[p.y][p.x], DECOR_CELL, `${r.id}: (${p.x}, ${p.y})`);
  }
  assert.deepEqual(placeDecor(["#####", "#S.E#", "#####"], "x", ["decor-desk"]), []);
  assert.deepEqual(placeDecor(map, "x", []), []);
});

test("모든 장소의 장식 모형 높이는 벽 높이(#63)를 넘지 않아 주인공·상자·출구를 가리지 않는다", () => {
  for (const r of Object.values(regions)) {
    assert.ok(r.decor.length >= 3, `${r.id}: 장식 종류 ${r.decor.length}`);
    for (const id of r.decor) {
      const h = manifest.assets[id].size[1];
      assert.ok(h <= WALL_HEIGHT + 1e-6, `${r.id}: ${id} 높이 ${h} > 벽 ${WALL_HEIGHT}`);
    }
  }
});

test("장식 막힘 칸은 소품이 덮을 칸을 가리지 않게 벽 소품도 막힌 칸으로 본다(길로 세지 않는다)", () => {
  // 벽 소품은 북쪽 칸이 모두 막혀야 선다. 북쪽이 `P` 인 벽 칸은 길을 가리지 않으니 설 수 있다.
  const map = ["#P#", "###", "#.#"];
  assert.ok(mayStand(map, 1, 1, 0.3));
  assert.ok(!mayStand(["#.#", "###", "###"], 1, 1, 0.3));
});
