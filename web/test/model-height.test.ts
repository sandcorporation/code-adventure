import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createModel, LOW_ASSETS, WALL_HEIGHT } from "../src/assets.ts";
import { loadTestAssets } from "./asset-loader.ts";
import { regions } from "../src/regions.ts";


test.before(loadTestAssets);

for (const id of LOW_ASSETS) {
  test(`${id} 모형 높이는 벽(WALL_HEIGHT)을 넘지 않는다`, () => {
    const m = createModel(id);
    assert.equal(m.source, "glb");
    m.object.updateMatrixWorld(true);
    const h = new THREE.Box3().setFromObject(m.object).getSize(new THREE.Vector3()).y;
    assert.ok(h <= WALL_HEIGHT + 1e-6, `${id} 높이 ${h.toFixed(3)} > ${WALL_HEIGHT}`);
  });
}

// 장식 막힘 칸(`P`)의 소품: 칸 위에 높이가 서므로 벽(반 높이)보다 낮아야 뒤의 주인공·상자·출구를 가리지 않는다.
for (const id of new Set(Object.values(regions).flatMap((r) => r.decor))) {
  test(`장식 소품 ${id} 높이는 벽(WALL_HEIGHT)을 넘지 않는다`, () => {
    const m = createModel(id, "prop");
    assert.equal(m.source, "glb");
    m.object.updateMatrixWorld(true);
    const h = new THREE.Box3().setFromObject(m.object).getSize(new THREE.Vector3()).y;
    assert.ok(h <= WALL_HEIGHT + 1e-6, `${id} 높이 ${h.toFixed(3)} > ${WALL_HEIGHT}`);
  });
}
