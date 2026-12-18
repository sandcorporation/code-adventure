import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { assetIds, WALL_OPACITY } from "../src/assets.ts";
import { fitCamera } from "../src/camera-fit.ts";
import { chapterRegions, regionOf, regionPalette, regions } from "../src/regions.ts";
import { LIMITS, loadModelColors, measure, violations } from "./contrast.ts";

const ROOT = new URL("../../", import.meta.url);
const theme = JSON.parse(readFileSync(new URL("theme.json", ROOT), "utf8")) as { themes: Record<string, Record<string, string>> };
const assetsYaml = readFileSync(new URL("assets/assets.yaml", ROOT), "utf8");
const yamlIds = new Set([...assetsYaml.matchAll(/^\s*- id: (\S+)/gm)].map((m) => m[1]));
const levelFiles = readdirSync(new URL("levels/", ROOT)).filter((f) => /^level-\d+\.json$/.test(f));

test("챕터 1–10 마다 장소가 있다", () => {
  assert.equal(chapterRegions.length, 10);
  for (let c = 1; c <= 10; c++) {
    const n = (c - 1) * 20 + 1;
    const r = regionOf(`level-${String(n).padStart(3, "0")}`);
    assert.ok(r, `챕터 ${c}`);
    assert.equal(r.id, chapterRegions[c - 1]);
    assert.ok(regions[r.id], `장소 표에 없는 장소 ${r.id}`);
  }
  assert.equal(regionOf("level-001").id, "ruined-entrance");
  assert.equal(regionOf("level-021").id, "echo-cave");
});

test("한 챕터의 20단계와 그 챕터의 숨은 던전은 같은 장소다", () => {
  for (let c = 1; c <= 10; c++) {
    const first = regionOf(`level-${String((c - 1) * 20 + 1).padStart(3, "0")}`).id;
    for (let i = 1; i <= 20; i++) assert.equal(regionOf(`level-${String((c - 1) * 20 + i).padStart(3, "0")}`).id, first);
    assert.equal(regionOf(`level-${900 + c}`).id, first);
  }
});

test("챕터 밖 이름(시험용 단계)은 기본 장소다", () => {
  assert.equal(regionOf("e2e-run").id, "ruined-entrance");
  assert.equal(regionOf("level-250").id, "ruined-entrance");
});

test("장소의 모형 id 는 assets.yaml 에 있고 코드가 아는 모형이다", () => {
  for (const r of Object.values(regions)) {
    for (const [slot, id] of Object.entries(r.models)) {
      assert.ok(yamlIds.has(id), `${r.id}.${slot}: assets.yaml 에 ${id} 가 없다`);
      assert.ok((assetIds as string[]).includes(id), `${r.id}.${slot}: ${id} 는 AssetId 가 아니다`);
    }
  }
});

test("장소는 테마 위에 자기 3D 색만 덮어쓴다", () => {
  const forest = theme.themes.forest;
  assert.deepEqual(regionPalette(regions["ruined-entrance"], forest), forest);
  const dark = { ...regions["echo-cave"], palette: { floor: "#102030" } };
  assert.equal(regionPalette(dark, forest).floor, "#102030");
  assert.equal(regionPalette(dark, forest).hero, forest.hero);
});

// ── 대비 ──────────────────────────────────────────────────────

/** 화면에서 가장 먼 물건까지의 거리: 가장 큰 판을 가로·세로 비율 몇 가지로 맞춘 카메라에서 판의 먼 모서리까지. */
function farthest(): number {
  let cols = 0;
  let rows = 0;
  for (const f of levelFiles) {
    const map = (JSON.parse(readFileSync(new URL(`levels/${f}`, ROOT), "utf8")) as { map?: string[] }).map;
    if (map && map[0].length * map.length > cols * rows) [cols, rows] = [map[0].length, map.length];
  }
  let worst = 0;
  for (const aspect of [0.7, 1, 1.6, 2.4]) {
    const cam = new THREE.PerspectiveCamera(36, aspect, 0.1, 200);
    fitCamera(cam, cols, rows);
    for (const x of [-0.5, cols - 0.5]) for (const z of [-0.5, rows - 0.5]) worst = Math.max(worst, cam.position.distanceTo(new THREE.Vector3(x, 0, z)));
  }
  return worst;
}

const tex = loadModelColors();
const distance = farthest();
const rows: string[] = [];

for (const region of Object.values(regions)) {
  for (const [key, t] of Object.entries(theme.themes)) {
    test(`대비: ${region.id} · ${key} — 주인공·상자·출구가 바닥에서, 길이 벽에서 뚜렷하다`, () => {
      const m = measure(region, regionPalette(region, t), tex, WALL_OPACITY, distance);
      rows.push(`${region.id}\t${key}\t주인공/바닥 ${m.heroFloor.toFixed(2)}\t출구/바닥 ${m.exitFloor.toFixed(2)}\t상자 ΔE ${m.chestDeltaE.toFixed(1)}\t길/벽 ${m.pathOverWall.toFixed(2)}`);
      assert.deepEqual(violations(m), []);
    });
  }
}

test("대비 검사가 실제로 나쁜 팔레트를 잡는다", () => {
  const region = regions["ruined-entrance"];
  const t = theme.themes.forest;
  // 길이 벽보다 어두움
  const dark = measure(region, { ...t, floor: t.wall, floor2: t.wall, wall: t.floor }, tex, WALL_OPACITY, distance);
  assert.ok(violations(dark).some((v) => v.startsWith("길/벽")), "길이 벽보다 어두운 팔레트를 놓쳤다");
  // 주인공이 바닥색
  const same = measure(region, { ...t, hero: t.floor, floor2: t.floor }, tex, WALL_OPACITY, distance);
  assert.ok(violations(same).some((v) => v.startsWith("주인공/바닥")), "주인공이 바닥에 묻힌 팔레트를 놓쳤다");
  // 짙은 안개가 모든 것을 같은 색으로 지움
  const fogged = { ...region, fog: { color: "#808080", near: 1, far: 2 } };
  assert.ok(violations(measure(fogged, t, tex, WALL_OPACITY, distance)).length > 0, "짙은 안개를 놓쳤다");
});

test.after(() => {
  console.log(`장소별 대비 (한도: 주인공·출구/바닥 ≥ ${LIMITS.objectRatio}, 상자 ΔE ≥ ${LIMITS.chestDeltaE}, 길/벽 ≥ ${LIMITS.pathOverWall}; 가장 먼 거리 ${distance.toFixed(1)})\n${rows.join("\n")}`);
});
