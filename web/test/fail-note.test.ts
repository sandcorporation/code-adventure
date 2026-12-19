import assert from "node:assert/strict";
import { test } from "node:test";
import { failNotes } from "../src/app/fail-note.ts";
import { buildResult } from "../src/app/result.ts";
import type { LevelJson } from "../src/app/levels.ts";

const turn = (line: number, ...types: string[]) => ({ line, changes: types.map((type) => ({ type })) });
const failed = (turns: ReturnType<typeof turn>[], message = "출구에 닿기 전에 코드가 끝났다") => ({ reason: "failed", turns: turns.length, message, turnList: turns });
const same = (n: number) => n; // 편집기 줄 = 전체 줄

test("벽에 막힌 걸음이 있으면 몇 번이고 마지막이 어느 줄인지 알린다", () => {
  const notes = failNotes(failed([turn(3, "move"), turn(4, "blocked"), turn(4, "blocked"), turn(6, "move")]), same);
  assert.deepEqual(notes, ["벽에 2번 막혔어요 · 마지막으로 막힌 곳은 4번째 줄", "마지막으로 실행한 줄은 6번째 줄이에요"]);
});

test("막힘 없이 끝나면 마지막 실행 줄만 말한다", () => {
  assert.deepEqual(failNotes(failed([turn(3, "move"), turn(5, "turn")]), same), ["마지막으로 실행한 줄은 5번째 줄이에요 · 출구까지 더 가야 해요"]);
});

test("한 번도 움직이지 않았으면 그렇게 말한다", () => {
  assert.deepEqual(failNotes(failed([]), same), ["모험가가 한 번도 움직이지 않았어요 · hero.step() 같은 명령이 실행됐는지 보세요"]);
});

test("편집기에 안 보이는 줄은 줄 번호를 빼고 말한다", () => {
  const notes = failNotes(failed([turn(2, "blocked")]), () => -1);
  assert.deepEqual(notes, ["벽에 1번 막혔어요"]);
});

test("실행 시간 초과는 끝나지 않는 반복을 의심하게 한다", () => {
  for (const message of ["너무 오래 걸렸다 (실행 시간 2000ms 초과)", "실행이 5000ms 안에 끝나지 않았다"]) {
    const notes = failNotes({ reason: "timeout", turns: 0, message, turnList: [] }, same);
    assert.match(notes[0], /끝나지 않는 반복/);
    assert.match(notes[0], /while \(true\)/);
  }
});

test("턴 한도 초과는 같은 걸음을 되풀이하는지 보게 한다", () => {
  const notes = failNotes({ reason: "timeout", turns: 72, message: "너무 오래 걸렸다 (턴 한도 72 초과)", turnList: [turn(3, "blocked"), turn(3, "blocked")] }, same);
  assert.match(notes[0], /턴 한도\(72\)/);
  assert.match(notes[0], /되풀이/);
});

test("탈출하면 알림이 없고, 결과 화면은 알림을 문구 아래에 붙인다", () => {
  assert.deepEqual(failNotes({ reason: "escaped", turns: 3, message: null, turnList: [turn(1, "move")] }, same), []);
  const level = { id: "level-001", title: "t", startCode: "", visible: "run", api: [] } as LevelJson;
  const r = buildResult(level, { stars: { escape: "missed", treasure: "missed", code: "missed" }, end: { reason: "failed", turns: 1, message: "출구에 닿기 전에 코드가 끝났다" } }, ["벽에 1번 막혔어요"]);
  assert.deepEqual(r.rows.map((x) => [x.kind, x.text]).slice(0, 2), [["note", "출구에 닿기 전에 코드가 끝났다"], ["note", "벽에 1번 막혔어요"]]);
});
