import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { fitDistance, viewAt } from "../src/camera-fit.ts";
import { glideStep, sameState, type CamState } from "../src/camera-glide.ts";
import { editorFolded, type Phase } from "../src/app/fold.ts";

test("연속 재생 중에만 편집기가 접힌다", () => {
  assert.equal(editorFolded("playing", true, false), true);
  assert.equal(editorFolded("idle", true, true), true); // 시험용 replay 의 연속 재생
});

test("일시정지·재생 끝·한 턴·되감기·오류·결과·힌트에서는 편집기가 펴진다", () => {
  assert.equal(editorFolded("playing", false, false), false); // 일시정지 · 재생 끝
  for (const phase of ["idle", "busy", "stepping", "result", "hint"] as Phase[]) {
    assert.equal(editorFolded(phase, true, false), false, `${phase}: 한 턴이 움직이는 동안에도`);
    assert.equal(editorFolded(phase, false, false), false, phase);
  }
  assert.equal(editorFolded("stepping", true, true), false); // replay 에서 F10
  assert.equal(editorFolded("idle", false, true), false);
});

test("카메라 이동은 한 프레임에 끝나지 않는다(느린 프레임 0.1초 포함)", () => {
  const a: CamState = { dist: 30, mix: 0 };
  const b: CamState = { dist: 22, mix: 1 };
  for (const dt of [1 / 120, 1 / 60, 1 / 20, 0.1]) {
    const first = glideStep(a, b, dt);
    assert.ok(!sameState(first, b), `dt ${dt}`);
    assert.ok(first.dist < a.dist && first.mix > a.mix);
    // 여러 프레임 뒤에는 목표에 닿고, 지나치지 않는다
    let cur = first;
    let frames = 1;
    while (!sameState(cur, b) && frames < 600) {
      const next = glideStep(cur, b, dt);
      assert.ok(next.dist >= b.dist - 1e-9 && next.mix <= 1 + 1e-9);
      cur = next;
      frames++;
    }
    assert.ok(frames >= 3 && frames < 600, `dt ${dt}: ${frames} 프레임`);
    assert.deepEqual(cur, b);
  }
});

test("한 프레임 이동량은 전체의 절반을 넘지 않고, 다음 프레임은 더 짧게 움직인다", () => {
  const a: CamState = { dist: 30, mix: 0 };
  const b: CamState = { dist: 20, mix: 1 };
  const s1 = glideStep(a, b, 0.1);
  const s2 = glideStep(s1, b, 0.1);
  assert.ok(a.dist - s1.dist <= (a.dist - b.dist) * 0.55);
  assert.ok(s1.dist - s2.dist < a.dist - s1.dist);
});

test("위에서 보기는 더 가파르고, 넓은 화면에서 판이 더 가까이 들어온다", () => {
  const side = viewAt(0);
  const top = viewAt(1);
  assert.ok(top.y > side.y && top.z < side.z);
  const cam = (aspect: number) => new THREE.PerspectiveCamera(36, aspect, 0.1, 200);
  // 편집기 520px 이 있을 때(≈846×716)와 접었을 때(1366×716)
  const open = fitDistance(cam(846 / 716), 29, 17, 0);
  const folded = fitDistance(cam(1366 / 716), 29, 17, 1);
  assert.ok(folded < open, `${folded} < ${open}`);
});

test("접은 채 소프트웨어 GL 일 때만 채울 픽셀 수를 줄인다", async () => {
  const { pixelRatioFor, FOLDED_SOFTWARE_PIXELS, MAX_PIXEL_RATIO } = await import("../src/render-budget.ts");
  const w = 1366;
  const h = 716;
  assert.equal(pixelRatioFor(1, w, h, false, true), 1);
  assert.equal(pixelRatioFor(1, w, h, true, false), 1);
  assert.equal(pixelRatioFor(3, w, h, true, false), MAX_PIXEL_RATIO);
  const r = pixelRatioFor(1, w, h, true, true);
  assert.ok(r < 1);
  assert.ok(Math.abs(w * h * r * r - FOLDED_SOFTWARE_PIXELS) < 1);
  // 작은 화면은 이미 예산 안이라 깎지 않는다
  assert.equal(pixelRatioFor(1, 400, 300, true, true), 1);
});

test("소프트웨어 렌더러 이름을 알아본다", async () => {
  const { isSoftwareRenderer } = await import("../src/render-budget.ts");
  assert.equal(isSoftwareRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)"), true);
  assert.equal(isSoftwareRenderer("llvmpipe (LLVM 15.0.7, 256 bits)"), true);
  assert.equal(isSoftwareRenderer("ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)"), false);
  assert.equal(isSoftwareRenderer(""), false);
});

test("소프트웨어 렌더러 이름: Windows 기본 렌더 드라이버(WARP)·가상머신 GPU 도 알아본다", async () => {
  const { isSoftwareRenderer } = await import("../src/render-budget.ts");
  for (const name of [
    "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11-10.0.19041.1)",
    "Microsoft Basic Render Driver",
    "Direct3D11 WARP",
    "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)",
    "ANGLE (VMware, VMware SVGA 3D (0x00000405) Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "SVGA3D; build: RELEASE; LLVM;",
    "VirtualBox Graphics Adapter",
    "ANGLE (Parallels, Parallels Display Adapter (WDDM) Direct3D11, D3D11)",
    "virgl (Mesa)",
    "Mesa OffScreen",
    "Apple Software Renderer",
  ]) assert.equal(isSoftwareRenderer(name), true, name);
  for (const name of [
    "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)",
    "Mesa Intel(R) Xe Graphics (TGL GT2)",
  ]) assert.equal(isSoftwareRenderer(name), false, name);
});
