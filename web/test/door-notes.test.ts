import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { failNotes } from "../src/app/fail-note.ts";
import { pointLine } from "../src/app/hints.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";

// 리뷰 5바퀴(#150): 틀린 코드를 실제 엔진(JVM)으로 돌려 받은 Trace 로 실마리를 본다.
// 기록 만드는 법: `cd web && node --experimental-strip-types scripts/record-fail.ts <단계> <이름> <코드 파일> [출력 폴더]`
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: { reason: string; turns: number; message: string | null };
  turns: { n: number; line: number; action: string; hero: { x: number; y: number }; changes: { type?: string }[] }[];
}
const here = (p: string) => new URL(p, import.meta.url);
const load = (dir: string, name: string): Fixture => JSON.parse(readFileSync(here(`../fixtures/${dir}/${name}.json`), "utf8")) as Fixture;
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(here(`../../levels/${id}.json`), "utf8")) as LevelJson;

function notesOf(dir: string, name: string): string[] {
  const f = load(dir, name);
  const shown = { start: f.shownStart, end: f.source.lastIndexOf("}") };
  return failNotes({ ...f.end, turnList: f.turns }, (l) => toEditorLine(l, f.source, shown), levelOf(f.level), f.source);
}
const said = (dir: string, name: string) => notesOf(dir, name).join(" / ");
const noAnswer = (text: string) => assert.doesNotMatch(text, /hero\.(step|rest|turn)\w*\(\d|rest\(\d|turnLeft\(\)|turnRight\(\)|Direction\./, `정답 명령을 주지 않는다: ${text}`);

// ── #150 · 1-20 ──────────────────────────────────────────────────────────────

test("1-20: 닫힌 문으로 걸어 들어가다 막히면 문이라 말하고, 그 걸음을 낸 줄과 버려진 걸음 수를 말한다", () => {
  const notes = notesOf("boss-fail", "door-step3");
  assert.equal(notes[0], "닫힌 문에 2번 막혔어요 · 마지막으로 막힌 곳은 5번째 줄");
  assert.ok(!notes.some((n) => /벽/.test(n)), `벽이라 부르지 않는다: ${notes.join(" / ")}`);
  assert.ok(notes.includes("5번째 줄의 걸음 3번 가운데 2번은 닫힌 문 앞이라 걷지 못했어요"), notes.join(" / "));
  assert.ok(!notes.some((n) => /몇 칸을 걸었는지/.test(n)), "문 앞에서 막힌 일에 걸음 수 안내를 붙이지 않는다");
  assert.equal(pointLine(load("boss-fail", "door-step3").turns, load("boss-fail", "door-step3").source, load("boss-fail", "door-step3").shownStart, load("boss-fail", "door-step3").source.lastIndexOf("}"))?.line, 5);
  noAnswer(notes.join(" "));
});

test("1-20: 문과 벽에 다 막혔으면 둘을 따로 세고 각자 막힌 줄을 짚는다", () => {
  const notes = notesOf("boss-fail", "door-wall-mix");
  assert.equal(notes[0], "벽에 6번 막혔어요 · 마지막으로 막힌 곳은 7번째 줄");
  assert.ok(notes.includes("닫힌 문에 1번 막혔어요 · 막힌 곳은 5번째 줄"), notes.join(" / "));
});

test("1-20: 모퉁이에서 방향을 못 돌고 벽을 계속 밀면 그 방향 앞이 벽이라고 말한다", () => {
  const notes = notesOf("boss-fail", "no-turn");
  assert.equal(notes[0], "벽에 12번 막혔어요 · 마지막으로 막힌 곳은 4번째 줄");
  assert.ok(notes.some((n) => /길이 이어진 쪽을 보고 있는지/.test(n)), notes.join(" / "));
  noAnswer(notes.join(" "));
});

test("1-20: 턴 한도에 걸리면 턴을 무엇에 썼는지와 가장 많이 쓴 줄을 말한다", () => {
  const notes = notesOf("boss-fail", "wait-limit");
  assert.match(notes[0], /^턴 한도\(48\) 안에 출구에 못 닿았어요/);
  assert.ok(notes.some((n) => /^턴을 쓴 곳 · 쉬기 \d+턴/.test(n)), notes.join(" / "));
  assert.ok(notes.some((n) => /^가장 턴을 많이 쓴 곳은 5번째 줄\(20턴\)/.test(n)), notes.join(" / "));
});

// ── #150 · 1-20 처음 연 화면 ─────────────────────────────────────────────────

test("1-20: 시작 코드에 할 일이 설명으로 있고 명령(정답)은 없으며, 빈 제출은 마지막으로 실행한 코드라 그대로 되살린다", async () => {
  const { buildSource, computeLayout, restoredSource } = await import("../src/layout.ts");
  const level = levelOf("level-020");
  const start = buildSource(level.startCode);
  const shown = (full: string) => { const l = computeLayout(full, level.visible); return full.slice(l.shown.start, l.shown.end); };
  assert.match(shown(start), /\/\/ .*보스방/, "처음 연 화면에 무엇을 하는 곳인지 보인다");
  assert.doesNotMatch(level.startCode, /hero\.\w+\(/, "시작 코드가 정답 명령을 주지 않는다");
  // 빈 몸통으로 실행한 제출도 마지막으로 실행한 내 코드다(#157): 그대로 되살린다. 처음 초안은 편집기의 「처음 코드로」
  const emptied = buildSource("public void run() {\n    \n}");
  assert.equal(restoredSource(start, level.visible, emptied), emptied);
  // 학생이 쓴 코드는 그대로 되살린다
  const written = buildSource("public void run() {\n    hero.step(4);\n}");
  assert.equal(restoredSource(start, level.visible, written), written);
  // 처음부터 빈 시작 코드인 단계는 그대로(빈 제출 = 시작 코드)
  const blank = buildSource("public void run() {\n    \n}");
  assert.equal(restoredSource(blank, "run", buildSource("public void run() {\n\n}")), buildSource("public void run() {\n\n}"));
});
