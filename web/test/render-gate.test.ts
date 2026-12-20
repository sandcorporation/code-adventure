import assert from "node:assert/strict";
import { test } from "node:test";
import { RenderGate, SETTLE_MS } from "../src/render-gate.ts";

/** 60Hz 프레임을 `seconds` 초 흘리며 그린 횟수를 센다. */
function drawsOver(gate: RenderGate, from: number, seconds: number, sig: () => string, busy: () => boolean = () => false): number {
  let n = 0;
  for (let t = from; t < from + seconds * 1000; t += 1000 / 60) if (gate.need(t, sig(), busy())) n++;
  return n;
}

test("유휴: 처음 그린 뒤 가라앉으면 몇 초가 지나도 그리기 0", () => {
  const gate = new RenderGate();
  assert.ok(gate.need(0, "0:0", false), "처음 프레임은 그린다");
  const settle = drawsOver(gate, 16, SETTLE_MS / 1000 + 0.1, () => "0:0");
  assert.ok(settle > 0, "자리 잡을 때까지는 그린다");
  assert.equal(drawsOver(gate, 5000, 10, () => "0:0"), 0);
});

test("재생 위치가 바뀌는 동안은 매 프레임 그린다", () => {
  const gate = new RenderGate();
  gate.need(0, "0", false);
  let n = 0;
  for (let i = 1; i <= 60; i++) if (gate.need(10 + i * 16, String(i * 0.01), false)) n++;
  assert.equal(n, 60);
});

test("재생이 멈추면 자리 잡은 뒤 그리기가 끊긴다", () => {
  const gate = new RenderGate();
  gate.need(0, "1:0.5", false);
  assert.equal(drawsOver(gate, 5000, 3, () => "1:0.5"), 0);
  assert.ok(gate.need(9000, "2:0", false), "위치가 바뀌면 다시 그린다");
  assert.equal(drawsOver(gate, 20000, 3, () => "2:0"), 0);
});

test("invalidate(창 크기·테마·재생기 교체)는 서명이 같아도 다시 그린다", () => {
  const gate = new RenderGate();
  gate.need(0, "0:0", false);
  assert.equal(drawsOver(gate, 5000, 2, () => "0:0"), 0);
  gate.invalidate();
  assert.ok(gate.need(8000, "0:0", false));
  assert.ok(gate.need(8000 + SETTLE_MS - 1, "0:0", false), "바뀐 뒤 자리 잡는 동안");
  assert.equal(gate.need(8000 + SETTLE_MS + 1, "0:0", false), false);
});

test("효과(터진 점·카메라 옮기기)가 도는 동안은 서명이 그대로여도 그린다", () => {
  const gate = new RenderGate();
  gate.need(0, "0:0", false);
  let live = true;
  let n = 0;
  for (let t = 5000; t < 7000; t += 1000 / 60) {
    if (gate.need(t, "0:0", live)) n++;
    if (t > 6000) live = false;
  }
  assert.ok(n >= 60, `효과 동안 ${n}번`);
  assert.equal(drawsOver(gate, 20000, 3, () => "0:0"), 0, "효과가 끝나면 다시 0");
});
