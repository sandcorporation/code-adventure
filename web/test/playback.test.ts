import assert from "node:assert/strict";
import { test } from "node:test";
import { Player } from "../src/player.ts";
import { statusText, transition, type PlayEffect, type PlayEvent, type PlayState } from "../src/app/playback.ts";
import type { Trace } from "../src/trace.ts";

const pose = { x: 0, y: 0, dir: "E" as const };
const trace = (turns: number) =>
  ({ turns: Array.from({ length: turns }, (_, i) => ({ n: i + 1, line: 1, action: "step", hero: { x: i + 1, y: 0, dir: "E" }, changes: [] })), end: { reason: "escaped" } }) as unknown as Trace;

const S = (over: Partial<PlayState>): PlayState => ({ phase: "playing", flying: true, position: 0, total: 5, ...over });
const ev = (s: PlayState, e: PlayEvent) => transition(s, e);

// 전이표: (단계 · 가는 중 · 위치) × 입력 → 다음 단계 · 동작
test("전이표", () => {
  const rows: [string, PlayState, PlayEvent, string, PlayEffect[]][] = [
    ["재생 중 Space → 멈춤", S({}), { type: "toggle" }, "stepping", [{ do: "pause" }]],
    ["멈춤 Space → 이어 재생", S({ phase: "stepping", flying: false, position: 2 }), { type: "toggle" }, "playing", [{ do: "play" }]],
    ["한 턴 가는 도중 Space → 이어 재생", S({ phase: "stepping", flying: true, position: 2.5 }), { type: "toggle" }, "playing", [{ do: "play" }]],
    ["재생 중 F10 → 다음 턴만(내림 없음)", S({ position: 3.4 }), { type: "forward" }, "stepping", [{ do: "stepOnce" }]],
    ["멈춤 F10 → 다음 턴", S({ phase: "stepping", flying: false, position: 3 }), { type: "forward" }, "stepping", [{ do: "stepOnce" }]],
    ["한 턴 가는 도중 F10 → 닿은 셈 치고 한 턴 더", S({ phase: "stepping", flying: true, position: 3.4 }), { type: "forward" }, "stepping", [{ do: "goTo", turn: 4 }, { do: "stepOnce" }]],
    ["마지막 턴을 가는 도중 F10 → 끝에 닿아 결과", S({ phase: "stepping", flying: true, position: 4.4 }), { type: "forward" }, "stepping", [{ do: "goTo", turn: 5 }, { do: "result" }]],
    ["끝에서 F10 → 결과", S({ phase: "stepping", flying: false, position: 5 }), { type: "forward" }, "stepping", [{ do: "result" }]],
    ["재생 중 F9 → 되감기", S({ position: 3.4 }), { type: "back" }, "stepping", [{ do: "stepBack" }]],
    ["멈춤 F9 → 되감기", S({ phase: "stepping", flying: false, position: 3 }), { type: "back" }, "stepping", [{ do: "stepBack" }]],
    ["재생 중 Enter → 건너뛰기", S({ position: 1 }), { type: "skip" }, "playing", [{ do: "pause" }, { do: "goTo", turn: 5 }]],
    ["멈춤 Enter → 아무 일 없음", S({ phase: "stepping", flying: false }), { type: "skip" }, "stepping", []],
    ["재생 중 Esc → 그만", S({}), { type: "cancel" }, "playing", [{ do: "cancel" }]],
    ["멈춤 Esc → 그만", S({ phase: "stepping", flying: false }), { type: "cancel" }, "stepping", [{ do: "cancel" }]],
    ["재생 중 되감기 줄 → 멈추고 그 턴, 한 턴씩 쪽", S({ position: 3.4 }), { type: "seek", turn: 1 }, "stepping", [{ do: "pause" }, { do: "goTo", turn: 1 }]],
    ["멈춤 되감기 줄 → 그 턴", S({ phase: "stepping", flying: false, position: 3 }), { type: "seek", turn: 5 }, "stepping", [{ do: "pause" }, { do: "goTo", turn: 5 }]],
  ];
  for (const [name, state, event, phase, effects] of rows) {
    const t = ev(state, event);
    assert.equal(t.phase, phase, `${name}: 단계`);
    assert.deepEqual(t.effects, effects, `${name}: 동작`);
  }
});

/** 동작을 실제 Player 에 적용한다(화면이 하는 일과 같다). */
function apply(p: Player, effects: PlayEffect[]): void {
  for (const e of effects) {
    if (e.do === "pause") p.pause();
    else if (e.do === "play") p.play();
    else if (e.do === "goTo") p.goTo(e.turn);
    else if (e.do === "stepOnce") p.stepOnce();
    else if (e.do === "stepBack") p.stepBack();
  }
}
const stateOf = (p: Player, phase: PlayState["phase"]): PlayState => {
  const s = p.state();
  return { phase, flying: s.playing, position: s.position, total: s.total };
};

test("재생 중 F10 은 위치가 뒤로 가지 않고 지금 가는 턴 다음에 멈춘다", () => {
  for (const at of [0, 0.4, 2.0, 2.9, 4.5]) {
    const p = new Player(trace(5), pose);
    p.setSpeed(4);
    p.play();
    p.goTo(Math.floor(at));
    p.play();
    p.tick((at - Math.floor(at)) / 4);
    const start = p.state().position;
    const seen: number[] = [];
    p.subscribe((s) => seen.push(s.position));
    apply(p, transition(stateOf(p, "playing"), { type: "forward" }).effects);
    for (let i = 0; i < 100 && p.state().playing; i++) p.tick(0.016);
    assert.ok(Math.min(...seen, start) >= start - 1e-9, `${at}: 뒤로 물러남 ${seen}`);
    assert.equal(p.state().playing, false);
    assert.equal(p.state().position, Math.floor(start) + 1, `${at}: 다음 정수 턴`);
  }
});

test("상태 글: 재생 중은 멈추는 법, 멈춘 채는 이어 보는 법", () => {
  assert.match(statusText("playing", true), /재생 중.*Space/);
  for (const [phase, flying] of [["playing", false], ["stepping", false], ["stepping", true]] as const) {
    const t = statusText(phase, flying);
    assert.match(t, /멈춤/);
    assert.doesNotMatch(t, /재생 중/);
    assert.match(t, /Space/);
    assert.match(t, /F10/);
    assert.match(t, /F9/);
  }
});

// #128: 끝에 닿은 뒤 Space 는 0턴부터 다시 재생한다 — 상태 글이 그렇게 말한다(「이어 보기」가 아니다)
test("끝에 닿아 멈춘 상태 글은 처음부터 다시 본다고 말한다", () => {
  assert.match(statusText("stepping", false, true), /Space 처음부터 다시/);
  assert.doesNotMatch(statusText("stepping", false, true), /이어 보기/);
  assert.match(statusText("stepping", false, false), /Space 이어 보기/);
});

test("끝에서 Space(toggle)는 재생을 켠다 — Player.play 는 0턴부터", () => {
  const p = new Player(trace(3), pose);
  p.goTo(3);
  p.pause();
  const t = transition({ phase: "stepping", flying: false, position: 3, total: 3 }, { type: "toggle" });
  assert.deepEqual(t.effects, [{ do: "play" }]);
  p.play();
  assert.equal(p.state().position, 0);
});
