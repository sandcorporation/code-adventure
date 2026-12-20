// 재생기 단위 시험: 사건(걷기·줍기·부딪힘·문·출구)이 지나갈 때 효과·소리가 불리고, 건너뛰기·되감기는 조용하다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { FX, fxTimeline, FxDirector, stumble, stumblesAt, treasureCellOf, type BurstKind, type FxSink } from "../src/effects.ts";
import { Particles } from "../src/particles.ts";
import { Player } from "../src/player.ts";
import type { Trace, TraceChange } from "../src/trace.ts";
import type { SoundId } from "../src/sound.ts";

const hero = (x: number, y: number) => ({ x, y, dir: "E" as const });
const turn = (n: number, x: number, y: number, changes: TraceChange[], action = "step") => ({ n, line: n, action, hero: hero(x, y), changes });
const move = (fx: number, fy: number, tx: number, ty: number): TraceChange => ({ type: "move", from: { x: fx, y: fy }, to: { x: tx, y: ty } });

/** (1,1) 에서 걷기 둘 → 보물 칸 (3,1) → 벽에 막힘 → 한 칸 더 → 출구 도착. */
const trace = {
  schema: 1,
  level: "level-test",
  turns: [
    turn(1, 2, 1, [move(1, 1, 2, 1)]),
    turn(2, 3, 1, [move(2, 1, 3, 1)]),
    turn(3, 3, 1, [{ type: "blocked", from: { x: 3, y: 1 }, to: { x: 4, y: 1 } }], "step"),
    turn(4, 3, 1, [{ type: "key", id: "1", to: { x: 3, y: 1 }, state: "taken" }], "rest"),
    turn(5, 3, 1, [{ type: "gate", id: "g", to: { x: 5, y: 1 }, state: "open" }], "rest"),
    turn(6, 4, 1, [move(3, 1, 4, 1)]),
  ],
  end: { reason: "escaped", turns: 6, message: null },
  stars: { escape: "earned", treasure: "earned", code: "earned" },
} as unknown as Trace;

function sink() {
  const sounds: SoundId[] = [];
  const bursts: { kind: BurstKind; x: number; y: number }[] = [];
  const s: FxSink = { sound: (id) => void sounds.push(id), burst: (kind, x, y) => void bursts.push({ kind, x, y }) };
  return { s, sounds, bursts };
}

test("사건 목록: 걷기·줍기(보물·열쇠)·막힘·문·출구가 때 순으로", () => {
  const events = fxTimeline(trace, { x: 3, y: 1 });
  assert.deepEqual(
    events.map((e) => [e.turn, e.kind]),
    [[1, "step"], [2, "step"], [2, "pickup"], [3, "bump"], [4, "pickup"], [5, "door"], [6, "step"], [6, "clear"]],
  );
  // 막힘은 서 있는 칸과 막은 칸의 가운데, 출구는 마지막 칸에서
  assert.deepEqual(events.find((e) => e.kind === "bump"), { turn: 3, at: 0.4, kind: "bump", x: 3.5, y: 1 });
  assert.deepEqual(events.at(-1), { turn: 6, at: 1, kind: "clear", x: 4, y: 1 });
});

test("보물은 처음 닿는 턴에 한 번만, 보물 칸이 없으면 줍기도 없다", () => {
  const twice = { ...trace, turns: [...trace.turns.slice(0, 2), turn(3, 4, 1, [move(3, 1, 4, 1)]), turn(4, 3, 1, [move(4, 1, 3, 1)])], end: { reason: "failed", turns: 4, message: null } } as unknown as Trace;
  assert.equal(fxTimeline(twice, { x: 3, y: 1 }).filter((e) => e.kind === "pickup").length, 1);
  assert.equal(fxTimeline(trace, null).filter((e) => e.kind === "pickup").length, 1); // 열쇠만
  assert.equal(fxTimeline({ ...trace, end: { reason: "failed", turns: 6, message: "x" } } as Trace, null).some((e) => e.kind === "clear"), false);
});

test("몬스터·함정에 부딪히면 쿵, 틀린 답은 비틀거린다", () => {
  const crash = { ...trace, turns: [turn(1, 2, 1, [move(1, 1, 2, 1), { type: "collision", id: "m1", to: { x: 2, y: 1 } }])], end: { reason: "failed", turns: 1, message: "x" } } as unknown as Trace;
  assert.deepEqual(fxTimeline(crash, null).map((e) => e.kind), ["step", "crash"]);
  const wrong = { ...trace, turns: [turn(1, 1, 1, [{ type: "answer", state: "wrong", value: 3 }], "answer")], end: { reason: "failed", turns: 1, message: null } } as unknown as Trace;
  assert.deepEqual(fxTimeline(wrong, null).map((e) => e.kind), ["wrong"]);
  assert.equal(stumblesAt(wrong, 0), true);
  assert.equal(stumblesAt(crash, 0), true);
  assert.equal(stumblesAt(trace, 0), false);
  assert.equal(stumblesAt(trace, 2), true);
  assert.equal(stumblesAt(trace, 99), false);
});

test("재생이 흘러 사건을 지나면 그 소리와 효과가 불린다(사건 → 효과 호출)", () => {
  const player = new Player(trace, hero(1, 1));
  const out = sink();
  new FxDirector(out.s).attach(player, { x: 3, y: 1 });
  player.setSpeed(1);
  player.play();
  // 0.1 초 단위로 끝까지 흘린다
  for (let i = 0; i < 80 && player.state().playing; i++) player.tick(0.1);
  assert.deepEqual(out.sounds, ["sfx-step", "sfx-step", "sfx-pickup", "sfx-bump", "sfx-pickup", "sfx-door", "sfx-step", "sfx-clear"]);
  assert.deepEqual(
    out.bursts.map((b) => b.kind),
    ["dust", "dust", "sparkle", "impact", "sparkle", "dust", "dust", "sparkle"],
  );
  // 모든 사건 종류가 소리 ID 와 효과를 가진다
  for (const fx of Object.values(FX)) assert.match(fx.sound, /^sfx-/);
});

test("한 번에 큰 걸음으로 지나친 사건도 빠짐없이, 같은 소리는 한 번만", () => {
  const player = new Player(trace, hero(1, 1));
  const out = sink();
  new FxDirector(out.s).attach(player, { x: 3, y: 1 });
  const d = new FxDirector(out.s);
  d.load(trace, { x: 3, y: 1 });
  d.advance(0, 3);
  // 1·2턴 걷기 두 번이 한 소리로 합쳐지고, 효과(먼지)는 둘 다
  assert.deepEqual(out.sounds, ["sfx-step", "sfx-pickup", "sfx-bump"]);
  assert.equal(out.bursts.filter((b) => b.kind === "dust").length, 2);
});

test("건너뛰기·되감기·끝에서 다시 시작은 조용하다", () => {
  const player = new Player(trace, hero(1, 1));
  const out = sink();
  new FxDirector(out.s).attach(player, { x: 3, y: 1 });
  player.goTo(6);
  player.goTo(2);
  player.stepBack();
  assert.deepEqual(out.sounds, []);
  // 같은 자리를 다시 지나면 다시 난다(되감아 다시 볼 때)
  player.setSpeed(1);
  player.stepOnce();
  player.tick(0.1);
  assert.deepEqual(out.sounds, ["sfx-step"]);
});

test("재생기를 새로 걸면 앞 재생기의 효과는 떨어진다", () => {
  const a = new Player(trace, hero(1, 1));
  const out = sink();
  const dir = new FxDirector(out.s);
  const off = dir.attach(a, null);
  off();
  a.setSpeed(1);
  a.play();
  a.tick(0.1);
  assert.deepEqual(out.sounds, []);
});

test("비틀거림: 처음·끝에는 제자리, 가운데서 쑥 나가고 흔들린다", () => {
  assert.deepEqual(stumble(0), { push: 0, tilt: 0 });
  const end = stumble(1);
  assert.ok(Math.abs(end.push) < 1e-9 && Math.abs(end.tilt) < 1e-9);
  assert.ok(stumble(0.4).push > 0.25);
  const tilts = Array.from({ length: 20 }, (_, i) => stumble((i + 1) / 21).tilt);
  assert.ok(Math.max(...tilts) > 0.1 && Math.min(...tilts) < -0.1, "좌우로 흔들린다");
  assert.deepEqual(stumble(-1), stumble(0));
});

test("보물 칸 찾기", () => {
  assert.deepEqual(treasureCellOf(["###", "#ST", "###"]), { x: 2, y: 1 });
  assert.equal(treasureCellOf(["###", "#S#"]), null);
  assert.equal(treasureCellOf(undefined), null);
});

test("효과 점: 터뜨리면 생기고 시간이 지나면 사라진다", () => {
  const p = new Particles(() => "#888888", () => 0.5);
  assert.equal(p.count(), 0);
  p.burst("sparkle", 3, 1);
  assert.equal(p.count(), 14);
  p.burst("dust", 3, 1);
  assert.equal(p.count(), 18);
  p.update(0.1);
  assert.ok(p.count() > 0 && p.points.visible);
  p.update(2);
  assert.equal(p.count(), 0);
  assert.equal(p.points.visible, false);
  p.dispose();
});
