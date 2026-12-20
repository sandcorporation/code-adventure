import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { endingCycle, failNotes } from "../src/app/fail-note.ts";
import { missedWorldClues, worldLevel, worldNotes, worldRunOf } from "../src/app/world-notes.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";
import type { Trace } from "../src/runner/types.ts";

// 리뷰 9바퀴(#169): 학생이 낸 틀린 코드를 실제 엔진(JVM)으로 돌려 받은 Trace 로 실마리를 본다.
// 기록: web/fixtures/clue-169/*.json(이번 것) · web/fixtures/clue-165/*.json(1-20 칸 수 모자람).
// 기록 만드는 법: `cd web && node --experimental-strip-types scripts/record-fail.ts <단계> <이름> <코드 파일> fixtures/clue-169`
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: Trace["end"];
  turns: Trace["turns"];
  missedWorlds?: string[];
  missedEscapeWorlds?: string[];
  worldRuns?: NonNullable<Trace["worldRuns"]>;
}
const here = (p: string) => new URL(p, import.meta.url);
const load = (dir: string, name: string): Fixture => JSON.parse(readFileSync(here(`../fixtures/${dir}/${name}.json`), "utf8")) as Fixture;
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(here(`../../levels/${id}.json`), "utf8")) as LevelJson;
const shownOf = (f: Fixture) => ({ start: f.shownStart, end: f.source.lastIndexOf("}") });
const lineOf = (f: Fixture) => (l: number) => toEditorLine(l, f.source, shownOf(f));

function notesOf(dir: string, name: string): string[] {
  const f = load(dir, name);
  return failNotes({ ...f.end, turnList: f.turns }, lineOf(f), levelOf(f.level), f.source);
}
const noAnswer = (text: string) => assert.doesNotMatch(text, /hero\.(step|rest|turn)\w*\(\d|rest\(\d|turnLeft\(\)|turnRight\(\)|Direction\.|정답/, `정답 명령을 주지 않는다: ${text}`);

// ── 1턴 되풀이를 바르게 센다 ───────────────────────────────────────────────────

test("벽을 보고 while (true) { hero.step(); }: 같은 걸음 1턴이 되풀이된 만큼(2턴짜리 반 토막이 아니라) 센다", () => {
  const f = load("clue-169", "s1-20-wall-while-true");
  assert.equal(f.end.reason, "timeout");
  const blocked = f.turns.filter((t) => t.changes.some((c) => c.type === "blocked")).length;
  const cycle = endingCycle(f.turns);
  assert.ok(cycle);
  assert.equal(cycle.period, 1);
  assert.equal(cycle.times, blocked, "벽에 막힌 걸음마다 한 번씩");
  const notes = notesOf("clue-169", "s1-20-wall-while-true");
  assert.ok(notes.includes(`끝에서 같은 걸음 1턴이 ${blocked}번 되풀이됐어요 · 되풀이하는 줄은 2번째 줄이에요 · 되풀이마다 같은 1곳에서 막혀요 · 막혔을 때 어떻게 움직이는지 보세요`), notes.join(" / "));
  assert.ok(!notes.some((n) => /같은 걸음 2턴/.test(n)), notes.join(" / "));
  noAnswer(notes.join(" "));
});

test("제자리에서 쉬기만 되풀이하는 끝은 맴돈다고 말하지 않는다(1턴 되풀이여도)", () => {
  const rest = (n: number) => ({ n, line: 2, action: "rest", hero: { x: 1, y: 1, dir: "E" }, changes: [] });
  const notes = failNotes({ reason: "timeout", turns: 6, message: "턴 한도 6 초과", turnList: [1, 2, 3, 4, 5, 6].map(rest) }, (l) => l);
  assert.ok(!notes.some((n) => /되풀이됐어요/.test(n)), notes.join(" / "));
});

// ── 1-20 칸 수 모자람: 몇 칸 모자란지 ──────────────────────────────────────────

test("1-20 칸 수 모자람: 길이 걷던 방향으로 몇 칸 더 이어져 있는지 숫자로 말한다", () => {
  const notes = notesOf("clue-165", "s1-20-steps-short");
  const cause = notes.find((n) => /^막히기 전에 마지막으로 걸어간 곳은 1번째 줄/.test(n));
  assert.ok(cause, notes.join(" / "));
  assert.match(cause, /길은 그 줄이 걷던 방향으로 벽까지 1칸 더 이어져 있어요 · 그 줄에서 걷는 칸 수가 모자랐어요/);
  noAnswer(notes.join(" "));
});

// ── 5-20: 고정 쉬기 값으로는 모든 판을 못 지난다 ────────────────────────────────

const FIXED = /쉬는 턴 수를 숫자로 정해 두면 모든 판을 지나갈 수 없어요/;

// 5-20 은 판마다 나선 크기(외침)·함정·문 시각이 달라 같은 판이어도 실마리가 둘로 갈린다: 쉬는 줄이 어긋난 판은 아래 문장, 나선에서 갈린 판은 「걸음이 처음 달라졌어요」.
const NAME_FIXED = "큰 나선 판 (3)";
test("5-20 놓친 판(s5-20-fixed-rest-loop): 쉬는 줄이 어긋난 판은 기본 판에서 맞은 고정 쉬기 값이 이 판에서는 안 맞는다고 말하고, 값을 바꾸라거나 조건만 보라고 하지 않는다", () => {
  const f = load("clue-169", "s5-20-fixed-rest-loop");
  assert.equal(f.end.reason, "escaped");
  assert.equal(f.missedWorlds?.length, 2);
  const clues = missedWorldClues(f as never, levelOf(f.level), lineOf(f), f.source);
  assert.equal(clues.length, 2);
  const c = clues.find((x) => x.name === NAME_FIXED);
  assert.ok(c, JSON.stringify(clues));
  assert.match(c.text, /기본 판에서는 이 값으로 지나갔어요/, c.text);
  assert.match(c.text, FIXED, c.text);
  assert.match(c.text, /함정·문·몬스터가 지금 어떤 상태인지 보고/, c.text);
  assert.doesNotMatch(c.text, /줄이거나|늘리면|조건과 그 줄이 하는 일/, `이 판 하나만 맞는 값을 주지 않는다: ${c.text}`);
  noAnswer(c.text);
  // 나선에서 갈린 판은 쉬기 값을 탓하지 않는다
  const other = clues.find((x) => x.name !== NAME_FIXED);
  assert.ok(other);
  assert.doesNotMatch(other.text, FIXED, other.text);
});

test("5-20 놓친 판(s5-20-fixed-rest-loop): 판 재생 카드의 첫 문장도 같다", () => {
  const f = load("clue-169", "s5-20-fixed-rest-loop");
  const run = worldRunOf(f as never, NAME_FIXED);
  assert.ok(run);
  const notes = worldNotes(run, lineOf(f), worldLevel(levelOf(f.level), NAME_FIXED) as LevelJson, f.source, f.turns);
  assert.match(notes[0], FIXED, notes.join(" / "));
});

test("기본 판이 아니라 이 판 하나를 고칠 때(놓친 판이 아닌 실패)도 때를 읽는 코드는 숫자를 말하지 않고 쉬는 곳을 옮기라고 한다(#199 4)", () => {
  const f = load("clue-169", "s5-20-fixed-rest-loop");
  const w = NAME_FIXED;
  const run = worldRunOf(f as never, w);
  assert.ok(run);
  const alone = failNotes({ ...run.end, turnList: run.turns }, lineOf(f), worldLevel(levelOf(f.level), w) as LevelJson, f.source);
  assert.match(alone.join(" / "), /쉬는 곳을 옮겨 보세요/, alone.join(" / "));
  assert.doesNotMatch(alone.join(" / "), /줄이거나|늘리면/);
  assert.doesNotMatch(alone.join(" / "), FIXED);
});
