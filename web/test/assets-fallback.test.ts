// 에셋 목록(manifest.json)을 못 받아도 기다리는 화면에 갇히지 않는다: 받을 수 없다고 매듭짓고 코드 도형으로 이어 간다(#127).
import assert from "node:assert/strict";
import { test } from "node:test";
import { assetsReady, createModel, loadAssets } from "../src/assets.ts";

test("목록 요청이 실패하면 loadAssets 가 끝나고 assetsReady 가 참이 된다", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("network down");
  }) as typeof fetch;
  try {
    const base = "/none-a/";
    assert.equal(assetsReady(["floor", "wall"], base), false, "받기 전에는 준비되지 않았다");
    await loadAssets(base, ["floor", "wall"]);
    assert.equal(assetsReady(["floor", "wall"], base), true);
    // 코드 도형으로 이어 간다
    assert.equal(createModel("hero").source, "shape");
  } finally {
    globalThis.fetch = real;
  }
});

test("목록이 404 여도 같다", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response("no", { status: 404 })) as typeof fetch;
  try {
    const base = "/none-b/";
    await loadAssets(base, ["floor"]);
    assert.equal(assetsReady(["floor"], base), true);
  } finally {
    globalThis.fetch = real;
  }
});
