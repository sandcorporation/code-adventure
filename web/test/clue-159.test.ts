import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { failNotes, restClause } from "../src/app/fail-note.ts";
import { buildResult } from "../src/app/result.ts";
import { hintLockedText, hintState } from "../src/app/rules.ts";
import { missedWorldClues } from "../src/app/world-notes.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";

// 1-20 보스방 학생 막힘과 실패 실마리(#159). 틀린 코드를 실제 엔진(JVM)으로 돌려 받은 Trace(web/fixtures/boss-fail/*.json)로 본다.
// 기록 만드는 법: `cd web && node --experimental-strip-types scripts/record-fail.ts <단계> <이름> <코드 파일> [출력 폴더]`
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: { reason: string; turns: number; message: string | null };
  turns: { n: number; line: number; action: string; hero: { x: number; y: number }; changes: { type?: string }[] }[];
  stars?: Record<string, string>;
  missed?: Record<string, string>;
  missedWorlds?: string[];
  worldRuns?: { name: string; end: Fixture["end"]; turns: Fixture["turns"] }[];
}
const here = (p: string) => new URL(p, import.meta.url);
const load = (name: string): Fixture => JSON.parse(readFileSync(here(`../fixtures/boss-fail/${name}.json`), "utf8")) as Fixture;
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(here(`../../levels/${id}.json`), "utf8")) as LevelJson;

/** `hide`: 편집기에 안 보이는 것으로 칠 소스 줄들(전체 소스 기준) */
function notesOf(name: string, hide: number[] = []): string[] {
  const f = load(name);
  const shown = { start: f.shownStart, end: f.source.lastIndexOf("}") };
  const toLine = (l: number) => (hide.includes(l) ? 0 : toEditorLine(l, f.source, shown));
  return failNotes({ ...f.end, turnList: f.turns }, toLine, levelOf(f.level), f.source);
}
const said = (name: string, hide: number[] = []) => notesOf(name, hide).join(" / ");

// ── 벽 막힘 횟수가 무엇을 센 값인지 ──────────────────────────────────────────

test("벽 막힘: 한 줄에서만 막혔으면 모두 그 줄이고, 그 줄의 걸음 가운데 몇 번이 막혔는지 말한다", () => {
  const notes = notesOf("corner-short-loop");
  assert.equal(notes[0], "벽에 10번 막혔어요 · 마지막으로 막힌 곳은 5번째 줄", "첫 문장은 그대로");
  assert.ok(notes.includes("벽에 막힌 10번은 모두 5번째 줄이에요 · 그 줄의 걸음 10번이 모두 벽에 막혀 걷지 못했어요"), notes.join(" / "));
});

test("벽 막힘: 줄이 여럿이면 이번 실행 전체를 센 값이라 하고 줄마다 몇 번인지 보여 준다", () => {
  const notes = notesOf("corner-short-steps");
  assert.ok(notes.includes("벽에 막힌 3번은 이번 실행 전체를 센 값이에요 · 5번째 줄 1번 · 6번째 줄 1번 · 7번째 줄 1번"), notes.join(" / "));
});

test("벽 막힘: 걷다가 벽에 닿았으면(칸 수가 지나침) 방향이 아니라 칸 수를 보라고 말한다", () => {
  // 1-20 첫 줄 hero.step(5): 4칸을 걷고 1번 막힌다. 방향은 맞다.
  const notes = notesOf("wall-over1");
  assert.ok(notes.includes("벽에 막힌 1번은 모두 1번째 줄이에요 · 그 줄의 걸음 5번 가운데 1번은 벽에 막혀 걷지 못했어요"), notes.join(" / "));
  assert.ok(notes.some((n) => /^1번째 줄은 4칸을 걷고 벽에 닿았어요 · 걸으려던 칸 수/.test(n)), notes.join(" / "));
  assert.ok(!notes.some((n) => /길이 이어진 쪽을 보고 있는지/.test(n)), `방향이 맞는데 방향을 보라고 하지 않는다: ${notes.join(" / ")}`);
});

// ── 코드가 끝났을 때(여기까지 얼마나 왔나) ───────────────────────────────────

test("구간별로: 코드가 끝났는데 출구에 못 갔으면 지나온 문·함정과 더 가야 한다는 말이 나온다(막힘이 있어도)", () => {
  const ended = notesOf("code-ended");
  assert.ok(ended.includes("지나온 곳 · 문 0/2 · 함정 0/1"), ended.join(" / "));
  assert.ok(ended.some((n) => /출구까지 더 가야 해요/.test(n)), ended.join(" / "));
  // 둘째 문 앞에서 한 걸음 모자라게 끝난 판: 막힌 일이 있어도 「더 가야 해요」를 말한다
  const short = notesOf("end-short");
  assert.ok(short.some((n) => /^마지막으로 실행한 줄은 19번째 줄이에요 · 출구까지 더 가야 해요$/.test(n)), short.join(" / "));
  assert.ok(short.includes("지나온 곳 · 문 2/2 · 함정 1/1"), short.join(" / "));
});

test("구간별로: 둘째 장애물에서 끝났으면 앞 장애물은 지나왔다고 말한다", () => {
  const notes = notesOf("door2-late");
  assert.ok(notes.includes("지나온 곳 · 문 2/2 · 함정 0/1"), notes.join(" / "));
});

test("구간별로: 첫 장애물에서 끝났으면 아직 아무것도 못 지났다고 말한다", () => {
  assert.ok(notesOf("rest5").includes("지나온 곳 · 문 0/2 · 함정 0/1"), said("rest5"));
  assert.ok(notesOf("rest1").includes("지나온 곳 · 문 1/2 · 함정 0/1"), said("rest1"));
});

// ── 쉬는 줄이 반복 안에 있거나 안 보일 때 ────────────────────────────────────

test("반복 안에 쉬기를 넣었으면 「쉬는 턴이 없어요」라 하지 않고 그 줄의 값을 말한다", () => {
  const notes = notesOf("loop-rest2");
  const all = notes.join(" / ");
  assert.doesNotMatch(all, /지금은 쉬는 턴이 없어요/, all);
  assert.doesNotMatch(all, /반복 안에 넣으면/, all);
  assert.match(all, /쉬는 줄\(6번째 줄\)은 반복마다 2턴이에요/, all);
});

test("쉬는 줄이 편집기에 안 보여도 쉬는 턴이 있다고 말한다(없다고 하지 않는다)", () => {
  const f = load("rest2"); // 5번째 줄(전체 소스 줄 → 편집기 줄을 숨긴다)이 쉬는 줄
  const restLine = f.source.split("\n").findIndex((l) => /hero\.rest\(2\)/.test(l)) + 1;
  const all = said("rest2", [restLine]);
  assert.doesNotMatch(all, /지금은 쉬는 턴이 없어요/, all);
  assert.doesNotMatch(all, /반복 안에 넣으면/, all);
  assert.match(all, /이미 쉬는 턴이 있어요/, all);
});

test("쉬는 줄이 없을 때의 말은 그대로다(1-20 step(10) 하나)", () => {
  const all = said("door-wall-mix") + " / " + said("rest1");
  assert.match(said("door-step3"), /닫힌 문에 2번 막혔어요/);
  assert.doesNotMatch(all, /쉬지 않면/);
});

// ── 깨진 문장 ───────────────────────────────────────────────────────────────

test("「쉬지 않면」처럼 깨진 문장이 나오지 않는다: 줄이는 값 0 에 늘리는 값이 없으면 「쉬지 않으면」", () => {
  const site = { line: 17, count: 2, below: 0, above: null };
  assert.equal(restClause(site, "이 함정을 지나가요", "17번째 줄"), "쉬는 줄(17번째 줄)은 지금 2턴이에요 · 쉬지 않으면 이 함정을 지나가요");
  assert.equal(restClause({ ...site, above: 4 }, "이 함정을 지나가요", "17번째 줄"), "쉬는 줄(17번째 줄)은 지금 2턴이에요 · 쉬지 않거나 4턴으로 늘리면 이 함정을 지나가요");
  assert.equal(restClause({ ...site, below: 1, above: null }, "이 문을 지나가요", "17번째 줄"), "쉬는 줄(17번째 줄)은 지금 2턴이에요 · 1턴으로 줄이면 이 문을 지나가요");
});

test("실제 기록으로 나온 문장 어디에도 「쉬지 않면」이 없다", () => {
  for (const name of ["rest1", "rest2", "rest5", "door-rest", "door-turn", "door-step3", "door-wall-mix", "no-turn", "b5-rest3", "b5-rest4", "b5-rest5", "end-short", "door2-late", "loop-rest2"]) {
    assert.doesNotMatch(said(name), /쉬지 않면/, name);
  }
});

// ── 놓친 판 결과에 그 판의 틀린 줄 ───────────────────────────────────────────

test("4-8 놓친 판: 결과 카드에 판마다 그 판에서 틀린 줄과 문장이 나온다", () => {
  const f = load("b48-naive"); // 4-8 순진한 풀이(걷기만): 두 판 모두 놓친다
  assert.deepEqual(f.missedWorlds, ["첫 복도가 긴 판", "복도가 늘어난 판"]);
  const shown = { start: f.shownStart, end: f.source.lastIndexOf("}") };
  const clues = missedWorldClues(f as never, levelOf(f.level), (l) => toEditorLine(l, f.source, shown), f.source);
  assert.deepEqual(clues.map((c) => c.name), ["첫 복도가 긴 판", "복도가 늘어난 판"]);
  assert.match(clues[0].text, /^\d+번째 줄 · 함정이 켜지는 순간/, clues[0].text);
  assert.match(clues[1].text, /^벽에 \d+번 막혔어요 · 마지막으로 막힌 곳은 \d+번째 줄/, clues[1].text);
  // 결과 카드(문장 줄)에 판 이름과 함께 실린다
  const model = buildResult(levelOf(f.level), { stars: f.stars ?? {}, missed: f.missed, missedWorlds: f.missedWorlds, end: f.end } as never, [], clues);
  const rows = model.rows.map((r) => r.text);
  assert.ok(rows.some((t) => t.startsWith("첫 복도가 긴 판 · ") && /\d+번째 줄/.test(t)), rows.join(" / "));
  assert.ok(rows.some((t) => t.startsWith("복도가 늘어난 판 · ") && /\d+번째 줄/.test(t)), rows.join(" / "));
  // 한 판만 놓쳤을 때(걷다가 센 코드)도 그 판의 줄이 나온다
  const one = load("b48-worlds");
  assert.equal(missedWorldClues(one as never, levelOf(one.level), (l) => toEditorLine(l, one.source, { start: one.shownStart, end: one.source.lastIndexOf("}") }), one.source).length, one.missedWorlds?.length);
});

// ── 힌트 여는 때 ────────────────────────────────────────────────────────────

test("보스방은 한 번 덜 틀려도 힌트가 열린다(길이 길어 첫 시도로 맞기 어렵다)", () => {
  const at = (id: string, fails: number) => ({ levels: { [id]: { stars: {}, tries: fails, fails, hints: 0 } } }) as never;
  assert.equal(hintState(at("level-020", 1), "level-020").available, false);
  assert.equal(hintState(at("level-020", 2), "level-020").available, true);
  assert.equal(hintState(at("level-005", 2), "level-005").available, false, "보통 단계는 그대로 세 번");
  assert.equal(hintLockedText(1, 2), "힌트는 1번 더 틀리면 열려요");
});

// ── 처음 코드가 한 구간씩 나아가라고 말한다 ──────────────────────────────────

test("1-20 처음 코드: 한 구간씩 써서 돌려 보라고 말하고, 정답은 담지 않는다", () => {
  const start = levelOf("level-020").startCode;
  assert.match(start, /한 구간씩/);
  assert.doesNotMatch(start, /hero\.(step|turn|rest)\w*\(\s*\d/);
});

test("한 줄 hero.step(10) 은 반복문이 아니라서 「쉬는 줄을 반복 안에 넣으면」을 말하지 않는다", () => {
  const all = said("door-first");
  assert.match(all, /지금은 쉬는 턴이 없어요/, all);
  assert.doesNotMatch(all, /반복해서 돌아요|반복 안에 넣으면/, all);
});
