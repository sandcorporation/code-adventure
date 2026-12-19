import assert from "node:assert/strict";
import { test } from "node:test";
import { Player } from "../src/player.ts";
import type { Trace } from "../src/trace.ts";

const pose = { x: 0, y: 0, dir: "E" as const };
const trace = (turns: number) =>
  ({ turns: Array.from({ length: turns }, (_, i) => ({ n: i + 1, line: 1, action: "step", hero: { x: i + 1, y: 0, dir: "E" }, changes: [] })), end: { reason: "escaped" } }) as unknown as Trace;

// 화면의 첫 프레임은 rAF 시각이 장면을 만든 시각보다 앞설 수 있어 dt 가 음수로 온다. 시작 화면의 턴 표시가 「턴 -1」이 되던 일.
test("시간이 거꾸로 와도 위치·턴이 0 아래로 내려가지 않는다(턴 0 짜리 Trace 포함)", () => {
  for (const turns of [0, 5]) {
    const p = new Player(trace(turns), pose);
    p.play();
    p.tick(-0.02);
    const s = p.state();
    assert.ok(s.position >= 0, `${turns}턴: position ${s.position}`);
    assert.equal(s.turn, 0);
    assert.equal(s.hero.x, 0);
  }
});

test("턴 0 짜리 Trace 는 다음 프레임에 재생이 끝나고 턴 0 / 0 이다", () => {
  const p = new Player(trace(0), pose);
  p.play();
  p.tick(-0.02);
  p.tick(0.016);
  const s = p.state();
  assert.equal(s.turn, 0);
  assert.equal(s.total, 0);
  assert.equal(s.playing, false);
});

// 다른 탭에 갔다 돌아오면 rAF 간격이 수십 초일 수 있다: 한 번에 끝으로 튀지 않는다.
test("한 번의 tick 은 dt 상한까지만 흐른다", () => {
  const p = new Player(trace(100), pose);
  p.setSpeed(4);
  p.play();
  p.tick(60);
  assert.ok(p.state().position <= 0.25 * 4 + 1e-9, `position ${p.state().position}`);
  assert.equal(p.state().playing, true);
  assert.equal(p.state().finished, false);
});
