import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { WALL_OPACITY } from "../src/assets.ts";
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

const num = (n: number) => `level-${String(n).padStart(3, "0")}`;

test("4–10층은 20단계·숨은 던전도 챕터의 같은 장소다", () => {
  for (let c = 4; c <= 10; c++) {
    const first = regionOf(num((c - 1) * 20 + 1)).id;
    for (let i = 1; i <= 20; i++) assert.equal(regionOf(num((c - 1) * 20 + i)).id, first);
    assert.equal(regionOf(`level-${900 + c}`).id, first);
  }
});

test("1–3층: 보스방(20번째)과 숨은 던전은 같은 장소 안의 다른 모습이고, 나머지 단계는 챕터의 장소 그대로다", () => {
  for (let c = 1; c <= 3; c++) {
    const first = regionOf(num((c - 1) * 20 + 1));
    for (let i = 1; i <= 19; i++) assert.equal(regionOf(num((c - 1) * 20 + i)).id, first.id);
    const boss = regionOf(num(c * 20));
    const hidden = regionOf(`level-${900 + c}`);
    assert.equal(new Set([first.id, boss.id, hidden.id]).size, 3, `${c}층: 장소 셋이 달라야 한다`);
    for (const r of [boss, hidden]) {
      assert.equal(r.models.wall, first.models.wall, `${r.id}: 벽 모형은 장소의 것`);
      assert.deepEqual(r.decor, first.decor, `${r.id}: 장식 막힘 칸 소품은 장소의 것`);
    }
  }
});

/** 두 장소가 어느 갈래에서 눈에 띄게 다른가: 바닥 무늬(모형)·소품 세트·조명 색·배경색·안개. */
function differences(a: (typeof regions)[string], b: (typeof regions)[string]): string[] {
  const out: string[] = [];
  if (a.models.floor !== b.models.floor) out.push("바닥 무늬");
  if (!a.props.some((p) => b.props.includes(p)) || !b.props.some((p) => a.props.includes(p)) || new Set([...a.props, ...b.props]).size - Math.min(new Set(a.props).size, new Set(b.props).size) >= 2) out.push("소품");
  if (a.light.sun.color !== b.light.sun.color && a.light.ambient.color !== b.light.ambient.color) out.push("조명");
  if (a.palette["scene-bg"] !== b.palette["scene-bg"]) out.push("배경색");
  if (JSON.stringify(a.fog) !== JSON.stringify(b.fog)) out.push("안개");
  return out;
}

test("1–3층 보스방·숨은 던전은 같은 층 첫 단계와, 그리고 서로 한눈에 구별된다(바닥 무늬·소품·조명·배경·안개 중 넷 이상 다르다)", () => {
  for (let c = 1; c <= 3; c++) {
    const first = regionOf(num((c - 1) * 20 + 1));
    const boss = regionOf(num(c * 20));
    const hidden = regionOf(`level-${900 + c}`);
    for (const [name, a, b] of [["보스방", boss, first], ["숨은 던전", hidden, first], ["보스방↔숨은 던전", boss, hidden]] as const) {
      const d = differences(a, b);
      assert.ok(d.length >= 4, `${c}층 ${name}: 다른 갈래 ${d.join("·") || "없음"}`);
    }
  }
});

test("챕터 밖 이름(시험용 단계)은 기본 장소다", () => {
  assert.equal(regionOf("e2e-run").id, "dungeon");
  assert.equal(regionOf("level-250").id, "dungeon");
});

const manifest = JSON.parse(readFileSync(new URL("web/public/assets/manifest.json", ROOT), "utf8")) as { assets: Record<string, { kind: string }> };

test("장소가 부르는 모형(바닥·벽·소품)은 모두 assets.yaml 과 manifest 에 있다", () => {
  for (const r of Object.values(regions)) {
    for (const [slot, id] of [...Object.entries(r.models), ...r.props.map((p) => ["props", p] as const), ...r.decor.map((p) => ["decor", p] as const)]) {
      assert.ok(yamlIds.has(id), `${r.id}.${slot}: assets.yaml 에 ${id} 가 없다`);
      assert.ok(manifest.assets[id], `${r.id}.${slot}: manifest.json 에 ${id} 가 없다`);
    }
    assert.equal(manifest.assets[r.models.floor].kind, "tile", `${r.id} 바닥은 tile 이어야 한다`);
    assert.equal(manifest.assets[r.models.wall].kind, "tile", `${r.id} 벽은 tile 이어야 한다`);
    for (const p of r.props) assert.notEqual(manifest.assets[p].kind, "character", `${r.id} 소품 ${p}`);
  }
});

test("1–3층 장소는 서로 다른 바닥·벽 모형과 소품 세트를 쓴다", () => {
  const first = chapterRegions.slice(0, 3).map((id) => regions[id]);
  assert.equal(new Set(first.map((r) => r.id)).size, 3);
  for (const key of ["floor", "wall"] as const) assert.equal(new Set(first.map((r) => r.models[key])).size, 3, `${key} 모형이 겹친다`);
  for (const r of first) {
    assert.ok(r.props.length >= 3, `${r.id}: 소품 종류 ${r.props.length}`);
    assert.ok(r.palette.floor && r.palette.wall && r.palette["scene-bg"], `${r.id}: 바닥·벽·배경 색을 덮어쓰지 않았다`);
  }
  const other = (a: (typeof first)[number], b: (typeof first)[number]) => a.props.some((p) => !b.props.includes(p));
  assert.ok(other(first[0], first[1]) && other(first[1], first[2]) && other(first[2], first[0]), "소품 세트가 같은 장소가 있다");
});

test("장소는 테마 위에 자기 3D 색만 덮어쓴다", () => {
  const forest = theme.themes.forest;
  assert.deepEqual(regionPalette({ ...regions["dungeon"], palette: {} }, forest), forest);
  assert.equal(regionPalette(regions["dungeon"], forest).hero, forest.hero);
  const ruined = regionPalette(regions["ruined-entrance"], forest);
  assert.equal(ruined.floor, regions["ruined-entrance"].palette.floor);
  assert.equal(ruined.hero, forest.hero);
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

const distance = farthest();
const rows: string[] = [];

for (const region of Object.values(regions)) {
  for (const [key, t] of Object.entries(theme.themes)) {
    test(`대비: ${region.id} · ${key} — 주인공·상자·출구가 바닥에서, 길이 벽에서 뚜렷하다`, () => {
      const m = measure(region, regionPalette(region, t), loadModelColors(region), WALL_OPACITY, distance);
      rows.push(`${region.id}\t${key}\t주인공/바닥 ${m.heroFloor.toFixed(2)}\t출구/바닥 ${m.exitFloor.toFixed(2)}\t상자/바닥 ${m.chestFloor.toFixed(2)}\t윤곽선/바닥 ${m.outlineFloor.toFixed(2)}\t상자 ΔE ${m.chestDeltaE.toFixed(1)}\t길 바닥/벽 ${m.floorOverWall.toFixed(2)}\t길(선 포함)/벽 ${m.pathOverWall.toFixed(2)}`);
      assert.deepEqual(violations(m), []);
    });
  }
}

test("대비 검사가 실제로 나쁜 팔레트를 잡는다", () => {
  const region = regions["ruined-entrance"];
  const tex = loadModelColors(region);
  const t = theme.themes.forest;
  // 길이 벽보다 어두움
  const inverted = { ...t, floor: t.wall, floor2: t.wall, wall: t.floor };
  const dark = measure(region, inverted, tex, WALL_OPACITY, distance, true, false);
  assert.ok(violations(dark).some((v) => v.startsWith("길/벽")), "길이 벽보다 어두운 팔레트를 놓쳤다");
  // 길 가장자리 선이 있어도 바닥이 벽보다 어두운 팔레트는 걸린다
  assert.ok(violations(measure(region, inverted, tex, WALL_OPACITY, distance)).some((v) => v.startsWith("길 바닥/벽")), "선이 거꾸로 된 팔레트를 덮었다");
  // 주인공이 바닥색
  const same = measure(region, { ...t, hero: t.floor, floor2: t.floor }, tex, WALL_OPACITY, distance, false);
  assert.ok(violations(same).some((v) => v.startsWith("주인공/바닥")), "주인공이 바닥에 묻힌 팔레트를 놓쳤다");
  // 짙은 안개가 모든 것을 같은 색으로 지움
  const fogged = { ...region, fog: { color: "#808080", near: 1, far: 2 } };
  assert.ok(violations(measure(fogged, t, tex, WALL_OPACITY, distance)).length > 0, "짙은 안개를 놓쳤다");
});

test.after(() => {
  console.log(`장소별 대비 (한도: 주인공·상자·출구/바닥 ≥ ${LIMITS.objectRatio}(윤곽선 포함), 상자 ΔE ≥ ${LIMITS.chestDeltaE}, 길/벽 ≥ ${LIMITS.pathOverWall}; 가장 먼 거리 ${distance.toFixed(1)})\n${rows.join("\n")}`);
});

test("4–10층 장소 일곱 곳은 서로 다른 바닥·벽 모형, 소품 5종 이상, 장식 3종 이상, 다른 배경·빛을 쓴다", () => {
  const places = chapterRegions.slice(3, 10).map((id) => regions[id]);
  assert.equal(new Set(places.map((r) => r.id)).size, 7);
  for (const key of ["floor", "wall"] as const) assert.equal(new Set(places.map((r) => r.models[key])).size, 7, `${key} 모형이 겹친다`);
  assert.equal(new Set(places.map((r) => r.palette["scene-bg"])).size, 7, "배경색이 겹친다");
  assert.equal(new Set(places.map((r) => r.light.sun.color + r.light.sun.position.join())).size, 7, "빛이 겹친다");
  for (const r of places) {
    assert.ok(r.props.length >= 5, `${r.id}: 소품 종류 ${r.props.length}`);
    assert.ok(r.decor.length >= 3, `${r.id}: 장식 종류 ${r.decor.length}`);
    assert.ok(r.palette.floor && r.palette.wall && r.palette["scene-bg"], `${r.id}: 바닥·벽·배경 색을 덮어쓰지 않았다`);
  }
});
