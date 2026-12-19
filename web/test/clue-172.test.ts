import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { endingCycle, failNotes } from "../src/app/fail-note.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";
import type { Trace } from "../src/runner/types.ts";

// 리뷰 10바퀴(#172): 되풀이 세기 회귀(바깥 11턴 되풀이가 끝의 짧은 되풀이에 가려짐) · 칸 수 문장 · 1-1 첫 실패 문장 길이.
// 기록(web/fixtures/clue-172/*.json)은 실제 엔진(JVM)이 낸 것: `cd web && node --experimental-strip-types scripts/record-fail.ts <단계> <이름> <코드 파일> fixtures/clue-172`
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: Trace["end"];
  turns: Trace["turns"];
}
const here = (p: string) => new URL(p, import.meta.url);
const load = (dir: string, name: string): Fixture => JSON.parse(readFileSync(here(`../fixtures/${dir}/${name}.json`), "utf8")) as Fixture;
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(here(`../../levels/${id}.json`), "utf8")) as LevelJson;
const shownOf = (f: Fixture) => ({ start: f.shownStart, end: f.source.lastIndexOf("}") });
function notesOf(dir: string, name: string): string[] {
  const f = load(dir, name);
  return failNotes({ ...f.end, turnList: f.turns }, (l) => toEditorLine(l, f.source, shownOf(f)), levelOf(f.level), f.source);
}

// ── 바깥 되풀이와 끝의 짧은 되풀이 ──────────────────────────────────────────────

// 8칸 고리를 한 칸씩 걷고(8턴) 끝에서 3턴을 같은 자리에 머문다 = 한 바퀴 11턴. 5바퀴 돈 기록.
const RING: [number, number][] = [[1, 1], [2, 1], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [1, 2]];
type T = Trace["turns"][number];
function ringTurns(tail: "rest" | "blocked", laps = 5): T[] {
  const out: T[] = [];
  let n = 0;
  for (let lap = 0; lap < laps; lap++) {
    RING.forEach(([x, y], i) => out.push({ n: ++n, line: 3 + (i % 2), action: "step", hero: { x, y, dir: "E" }, changes: [{ type: "move" }] } as unknown as T));
    const [x, y] = RING[RING.length - 1];
    for (let k = 0; k < 3; k++) {
      out.push({ n: ++n, line: 6, action: tail === "rest" ? "rest" : "step", hero: { x, y, dir: "N" }, changes: tail === "rest" ? [] : [{ type: "blocked" }] } as unknown as T);
    }
  }
  return out;
}
const timeout = (turns: T[]) => ({ reason: "timeout", turns: turns.length, message: `너무 오래 걸렸다 (턴 한도 ${turns.length} 초과)`, turnList: turns });

for (const tail of ["rest", "blocked"] as const) {
  test(`끝이 ${tail === "rest" ? "쉬기(3턴)" : "막힘(3턴)"}이어도 11턴 한 바퀴가 5번 되풀이된 것으로 센다`, () => {
    const turns = ringTurns(tail);
    assert.equal(turns.length, 55);
    const cycle = endingCycle(turns);
    assert.ok(cycle);
    assert.equal(cycle.period, 11, "끝의 같은 턴 셋(1턴 되풀이)이 바깥 한 바퀴를 가리면 안 된다");
    assert.equal(cycle.times, 5);
    const notes = failNotes(timeout(turns), (l) => l);
    assert.ok(
      notes.some((n) => /^끝에서 같은 걸음 11턴이 5번 되풀이됐어요 · 되풀이하는 줄은 3·4·6번째 줄이에요/.test(n)),
      notes.join(" / "),
    );
    assert.ok(!notes.some((n) => /같은 걸음 1턴이/.test(n)), notes.join(" / "));
  });
}

test("한 바퀴 중간에서 끊긴 기록(끝 위상이 바퀴 중간)도 바깥 되풀이를 센다", () => {
  const turns = ringTurns("rest").slice(0, 55 - 4); // 5번째 바퀴의 끝 4턴(걷기 1 + 쉬기 3)이 없는 기록
  const cycle = endingCycle(turns);
  assert.ok(cycle);
  assert.equal(cycle.period, 11);
  assert.equal(cycle.times, 4);
});

test("같은 한 턴만 되풀이하는 기록은 여전히 1턴 되풀이로 센다", () => {
  const turns: T[] = Array.from({ length: 10 }, (_, i) => ({ n: i + 1, line: 2, action: "step", hero: { x: 2, y: 1, dir: "E" }, changes: [{ type: "blocked" }] }) as unknown as T);
  const cycle = endingCycle(turns);
  assert.ok(cycle);
  assert.equal(cycle.period, 1);
  assert.equal(cycle.times, 10);
});

// ── 칸 수 문장: 벽까지 몇 칸인지 정확히 ─────────────────────────────────────────

test("1-20 칸 수 모자람: 길이 벽까지 몇 칸 더 이어져 있는지라고 말한다(모자란 칸 수라고 단정하지 않는다)", () => {
  const notes = notesOf("clue-165", "s1-20-steps-short");
  const cause = notes.find((n) => /^막히기 전에 마지막으로 걸어간 곳은 1번째 줄/.test(n));
  assert.ok(cause, notes.join(" / "));
  assert.match(cause, /길은 그 줄이 걷던 방향으로 벽까지 1칸 더 이어져 있어요 · 그 줄에서 걷는 칸 수가 모자랐어요/);
});

// ── 1-1 첫 실패 문장: 같은 사실을 두 번 말하지 않고 3줄 안 ────────────────────────

test("1-1 처음 코드를 그대로 돌린 실패: 3줄 안이고 같은 사실을 되풀이하지 않는다", () => {
  const notes = notesOf("clue-172", "s1-1-starter");
  assert.ok(notes.length <= 3, `${notes.length}줄: ${notes.join(" / ")}`);
  assert.equal(notes[0], "벽에 2번 막혔어요 · 마지막으로 막힌 곳은 3번째 줄");
  assert.ok(notes.includes("그 줄의 걸음 2번이 모두 벽에 막혀 걷지 못했어요"), notes.join(" / "));
  assert.ok(notes.some((n) => /^막히기 전에 마지막으로 걸어간 곳은 1번째 줄 · 길은 그 줄이 걷던 방향으로 벽까지 2칸 더 이어져 있어요/.test(n)), notes.join(" / "));
  assert.ok(!notes.some((n) => /^마지막으로 실행한 줄/.test(n)), "막힌 줄은 이미 말했다");
  assert.ok(!notes.some((n) => /모두 3번째 줄이에요/.test(n)), "막힌 곳이 3번째 줄이라는 말을 두 번 하지 않는다");
});

test("끝이 막힘이 아니거나 막힌 줄과 끝 줄이 다르면 마지막 실행 줄을 그대로 말한다", () => {
  const turn = (line: number, ...types: string[]) => ({ line, changes: types.map((type) => ({ type })) });
  const notes = failNotes({ reason: "failed", turns: 4, message: "출구에 닿기 전에 코드가 끝났다", turnList: [turn(3, "move"), turn(4, "blocked"), turn(4, "blocked"), turn(6, "move")] }, (l) => l);
  assert.equal(notes[notes.length - 1], "마지막으로 실행한 줄은 6번째 줄이에요 · 출구까지 더 가야 해요");
});

// ── 벽만 되풀이하다 끝난 기록(1-20 while (true) hero.step()): 되풀이 문장이 이미 말한 줄·막힘을 다시 말하지 않는다 ──

test("벽을 보고 되풀이하다 턴 한도: 되풀이 문장이 말한 줄·막힘을 뒤 문장이 되풀이하지 않는다", () => {
  const notes = notesOf("clue-169", "s1-20-wall-while-true");
  assert.ok(notes.length <= 4, `${notes.length}줄: ${notes.join(" / ")}`);
  assert.ok(notes.some((n) => /^끝에서 같은 걸음 1턴이 \d+번 되풀이됐어요 · 되풀이하는 줄은 2번째 줄이에요/.test(n)), notes.join(" / "));
  assert.ok(!notes.some((n) => /^가장 턴을 많이 쓴 곳은 2번째 줄/.test(n)), notes.join(" / "));
  assert.ok(!notes.some((n) => /^막혀서 쓴 턴이 대부분이에요/.test(n)), notes.join(" / "));
});
