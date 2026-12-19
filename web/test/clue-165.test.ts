import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { failNotes } from "../src/app/fail-note.ts";
import { missedWorldClues, worldLevel, worldNotes, worldRunOf } from "../src/app/world-notes.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";
import type { Trace } from "../src/runner/types.ts";

// 리뷰 8바퀴(#165): 학생이 낸 틀린 코드를 실제 엔진(JVM)으로 돌려 받은 Trace(web/fixtures/clue-165/*.json)로 실마리를 본다.
// 기록 만드는 법: `cd web && node --experimental-strip-types scripts/record-fail.ts <단계> <이름> <코드 파일> fixtures/clue-165`
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: Trace["end"];
  turns: Trace["turns"];
  missedWorlds?: string[];
  worldRuns?: NonNullable<Trace["worldRuns"]>;
}
const here = (p: string) => new URL(p, import.meta.url);
const load = (name: string): Fixture => JSON.parse(readFileSync(here(`../fixtures/clue-165/${name}.json`), "utf8")) as Fixture;
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(here(`../../levels/${id}.json`), "utf8")) as LevelJson;
const shownOf = (f: Fixture) => ({ start: f.shownStart, end: f.source.lastIndexOf("}") });

function notesOf(name: string): string[] {
  const f = load(name);
  return failNotes({ ...f.end, turnList: f.turns }, (l) => toEditorLine(l, f.source, shownOf(f)), levelOf(f.level), f.source);
}
const noAnswer = (text: string) => assert.doesNotMatch(text, /hero\.(step|rest|turn)\w*\(\d|rest\(\d|turnLeft\(\)|turnRight\(\)|Direction\.|정답/, `정답 명령을 주지 않는다: ${text}`);

// ── 4-8 놓친 판: 첫 복도 줄이 처음 갈라진 곳이다 ──────────────────────────────

test("4-8 놓친 판: 첫 문장이 이 판에서 처음 달라진 줄(첫 복도의 3번째 줄)을 짚는다", () => {
  const f = load("s4-8-missed-world");
  assert.deepEqual(f.missedWorlds, ["첫 복도가 긴 판"]);
  const clues = missedWorldClues(f as never, levelOf(f.level), (l) => toEditorLine(l, f.source, shownOf(f)), f.source);
  assert.equal(clues.length, 1);
  assert.match(clues[0].text, /^3번째 줄/, clues[0].text);
  assert.doesNotMatch(clues[0].text, /^10번째 줄/, "둘째 반복의 if 가 아니라 처음 어긋난 줄이다");
  noAnswer(clues[0].text);
});

test("4-8 놓친 판: 판 재생 카드의 문장들도 처음 달라진 줄로 시작하고, 기본 판에서는 다른 줄을 걸었다고 말한다", () => {
  const f = load("s4-8-missed-world");
  const run = worldRunOf(f as never, "첫 복도가 긴 판");
  assert.ok(run);
  const notes = worldNotes(run, (l) => toEditorLine(l, f.source, shownOf(f)), worldLevel(levelOf(f.level), "첫 복도가 긴 판") as LevelJson, f.source, f.turns);
  assert.match(notes[0], /^3번째 줄에서 이 판의 걸음이 처음 기본 판과 달라졌어요 · 기본 판에서는 같은 순서에 5번째 줄을 실행했어요/, notes.join(" / "));
  noAnswer(notes.join(" "));
});

// ── 1-20 벽 막힘: 칸 수가 모자란지 · 방향이 틀렸는지 ─────────────────────────────

test("1-20 칸 수 모자람: 3칸만 걷고 돌았으면 길이 그 방향으로 더 이어져 있다고 말한다(방향이 아니라 칸 수)", () => {
  const notes = notesOf("s1-20-steps-short");
  const cause = notes.find((n) => /^막히기 전에 마지막으로 걸어간 곳은 1번째 줄/.test(n));
  assert.ok(cause, notes.join(" / "));
  assert.match(cause, /길은 그 줄이 걷던 방향으로 벽까지 1칸 더 이어져 있어요 · 그 줄에서 걷는 칸 수가 모자랐어요/);
  assert.doesNotMatch(cause, /길이 이어진 쪽을 보고 있는지|방향을 보세요/, "방향 탓이라 말하지 않는다");
  noAnswer(notes.join(" "));
});

test("1-20 방향 틀림: 칸 수는 맞게 걷고 반대로 돌았으면 걸은 칸 수는 맞고 돌린 줄을 보라고 말한다", () => {
  const notes = notesOf("s1-20-wrong-way");
  const cause = notes.find((n) => /^막히기 전에 마지막으로 걸어간 곳은 1번째 줄/.test(n));
  assert.ok(cause, notes.join(" / "));
  assert.match(cause, /거기까지 걸은 칸 수는 맞아요 · 이 칸에서 길은 보던 쪽이 아니라 다른 쪽으로 이어져요 · 몸을 돌린 줄\(2번째 줄\)의 방향을 보세요/);
  assert.doesNotMatch(cause, /칸 수가 모자랐어요/);
  noAnswer(notes.join(" "));
});

test("1-20 두 기록의 문장은 서로 다르다(칸 수 모자람 ≠ 방향 틀림)", () => {
  assert.notDeepEqual(notesOf("s1-20-steps-short"), notesOf("s1-20-wrong-way"));
});

// ── 1-20 닫힌 문 헛걸음: 칸 수와의 관계 ────────────────────────────────────────

test("1-20 닫힌 문 헛걸음: 헛걸음도 칸 수에 세어지고 실제로 걸은 칸이 몇 칸인지, 칸 수를 늘릴지 쉴지는 학생이 정한다고 말한다", () => {
  const notes = notesOf("s1-20-door-wasted");
  assert.ok(notes.includes("5번째 줄의 걸음 5번 가운데 2번은 닫힌 문 앞이라 걷지 못했어요"), "첫 문장은 그대로: " + notes.join(" / "));
  assert.ok(
    notes.includes("헛걸음도 칸 수에 세어져요 · 5번째 줄이 실제로 걸은 칸은 3칸이에요(걸음 5번 − 헛걸음 2번) · 칸 수를 늘려 메울지, 문이 열릴 때까지 쉴지 정해 보세요"),
    notes.join(" / "),
  );
  assert.ok(!notes.some((n) => /몇 칸을 걸었는지/.test(n)));
  noAnswer(notes.join(" "));
});

// ── 9-20 같은 걸음 되풀이: 어디서 되풀이하는지 ───────────────────────────────────

test("9-20 되풀이: 턴 한도로 끝나면 되풀이하는 걸음의 길이·횟수·줄과 막혀서 돌리는 줄을 짚는다", () => {
  const notes = notesOf("s9-20-repeat");
  assert.equal(notes[0], "턴 한도(130) 안에 출구에 못 닿았어요");
  assert.ok(
    notes.includes("끝에서 같은 걸음 28턴이 3번 되풀이됐어요 · 되풀이하는 줄은 4·9·14번째 줄이에요 · 되풀이마다 같은 2곳에서 막혀요 · 막혔을 때 몸을 돌리는 줄(4번째 줄)을 보세요"),
    notes.join(" / "),
  );
  assert.ok(!notes.some((n) => /같은 걸음을 되풀이하고 있지 않은지/.test(n)), "물음으로 던지지 않고 확인한 사실로 말한다");
  noAnswer(notes.join(" "));
});

test("되풀이 없이 턴 한도가 넘은 기록은 예전 문장을 그대로 쓴다", () => {
  const turn = (n: number, line: number, x: number) => ({ n, line, action: "step", hero: { x, y: 1, dir: "E" }, changes: [{ type: "move" }] });
  const notes = failNotes({ reason: "timeout", turns: 3, message: "턴 한도 3 초과", turnList: [turn(1, 3, 2), turn(2, 4, 3), turn(3, 5, 4)] }, (l) => l);
  assert.equal(notes[0], "턴 한도(3) 안에 출구에 못 닿았어요 · 같은 걸음을 되풀이하고 있지 않은지 보세요");
});
