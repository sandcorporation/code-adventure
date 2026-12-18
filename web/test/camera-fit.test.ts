import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { boardFits, fitCamera } from "../src/camera-fit.ts";

const FOV = 36;
const camera = (aspect: number) => new THREE.PerspectiveCamera(FOV, aspect, 0.1, 200);

// 화면 비율: 단계 화면의 장면(≈1.28), 세로로 긴 휴대 화면, 아주 넓은 창
const ASPECTS = [0.6, 1, 1.28, 2];

test("판 모서리가 화면 비율에 상관없이 모두 화면 안에 든다", () => {
  for (const [cols, rows] of [[7, 5], [10, 5], [18, 12], [20, 11], [16, 8], [19, 7], [25, 9], [13, 7], [3, 15]]) {
    for (const aspect of ASPECTS) {
      const cam = camera(aspect);
      fitCamera(cam, cols, rows);
      assert.ok(boardFits(cam, cols, rows), `${cols}×${rows} aspect ${aspect}`);
    }
  }
});

test("모든 단계의 판이 잘리지 않는다", () => {
  const dir = new URL("../../levels/", import.meta.url);
  for (const f of readdirSync(dir).filter((n) => /^level-\d+\.json$/.test(n))) {
    const map = (JSON.parse(readFileSync(new URL(f, dir), "utf8")) as { map: string[] }).map;
    const cam = camera(1.28);
    fitCamera(cam, map[0].length, map.length);
    assert.ok(boardFits(cam, map[0].length, map.length), f);
  }
});

test("가로로 넓은 판은 가로가, 세로로 긴 판은 세로가 거리를 정한다", () => {
  const d = (cols: number, rows: number, aspect: number) => {
    const cam = camera(aspect);
    fitCamera(cam, cols, rows);
    return cam.position.distanceTo(new THREE.Vector3((cols - 1) / 2, 0, (rows - 1) / 2));
  };
  // 같은 판이라도 화면이 좁아지면 더 물러난다
  assert.ok(d(18, 6, 0.8) > d(18, 6, 1.6));
  // 판이 크면 더 물러난다
  assert.ok(d(20, 11, 1.28) > d(7, 5, 1.28));
});

test("아주 작은 판도 일정 거리 밑으로는 다가가지 않는다", () => {
  const cam = camera(1.28);
  fitCamera(cam, 3, 3);
  assert.ok(cam.position.distanceTo(new THREE.Vector3(1, 0, 1)) >= 6 - 1e-9);
});
