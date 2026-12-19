import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { mayStand, PROP_TRIANGLE_BUDGET, placeProps, reach, type PropSpec } from "../src/props.ts";
import { regionOf } from "../src/regions.ts";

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
      for (let k = 1; k <= reach(spec.height); k++) assert.ok((map[p.y - k]?.[p.x] ?? "#") === "#", `${id}: ${p.id} 가 (${p.x}, ${p.y - k}) 길 칸을 가린다`);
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
      for (let k = 0; k <= reach(h); k++) assert.equal(map[p.y - k]?.[p.x] ?? "#", "#", `${id}: ${p.id} (${p.x}, ${p.y}) 가 (${p.x}, ${p.y - k}) 길 칸을 덮는다`);
    }
    if (region.props.length > 0) assert.ok(placed.length >= 3, `${id}: 소품 ${placed.length}개`);
  }
  assert.ok(total > 0);
});
