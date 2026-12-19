import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { createModel } from "../src/assets.ts";
import { inkFor } from "../src/outline.ts";
import { loadTestAssets } from "./asset-loader.ts";

// 주인공·상자·출구는 바닥에서 3:1 로 떼어 놓는 윤곽선을 두른다(#116). 윤곽선 색은 칠할 때 테마의 outline 토큰이다.
const themes = (JSON.parse(readFileSync(new URL("../../theme.json", import.meta.url), "utf8")) as { themes: Record<string, Record<string, string>> }).themes;

test.before(loadTestAssets);

const hulls = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((x) => { if ((x as THREE.Mesh).isMesh && x.userData.outline) out.push(x as THREE.Mesh); });
  return out;
};
const bodies = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  o.traverse((x) => { if ((x as THREE.Mesh).isMesh && !x.userData.outline) out.push(x as THREE.Mesh); });
  return out;
};

for (const id of ["hero", "chest", "exit-stairs"]) {
  test(`${id}: 몸의 도형마다 윤곽선 도형이 하나씩 붙고, 칠하면 테마의 outline 색이 된다`, () => {
    const m = createModel(id);
    assert.equal(m.source, "glb");
    const b = bodies(m.object);
    const h = hulls(m.object);
    assert.ok(b.length > 0);
    assert.equal(h.length, b.length, "도형마다 윤곽선 하나");
    for (const [key, t] of Object.entries(themes)) {
      m.paint(t);
      assert.equal(m.outline(), t.outline.slice(1), `${key}: 윤곽선 색`);
      assert.equal(inkFor(t), t.outline);
    }
    // 같은 도형(껍질)은 모양이 같고 뒷면만 그린다
    assert.equal((h[0].material as THREE.MeshBasicMaterial).side, THREE.BackSide);
  });
}

test("바닥·벽·몬스터·문에는 윤곽선이 없다", () => {
  for (const [id, role] of [["floor", "floor"], ["wall", "wall"], ["monster-skeleton", undefined], ["doorway", undefined]] as const) {
    const m = createModel(id, role);
    assert.equal(hulls(m.object).length, 0, id);
    assert.equal(m.outline(), "");
  }
});
