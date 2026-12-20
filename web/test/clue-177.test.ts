import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { failNotes } from "../src/app/fail-note.ts";
import { buildResult } from "../src/app/result.ts";
import { missedWorldClues } from "../src/app/world-notes.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";
import type { Trace } from "../src/runner/types.ts";

// 리뷰 11바퀴(#177): 5-20 놓친 판 문장이 판마다 똑같이 세 번 나옴 · 10-1 한 줄에 쓴 while 이 한 번도 안 돌아도 말이 없음.
// 기록(web/fixtures/clue-177/*.json·clue-169/*.json)은 실제 엔진(JVM)이 낸 것: `cd web && node --experimental-strip-types scripts/record-fail.ts <단계> <이름> <코드 파일> fixtures/clue-177`
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: Trace["end"];
  turns: Trace["turns"];
  stars?: Trace["stars"];
  missed?: Trace["missed"];
  missedWorlds?: string[];
  missedEscapeWorlds?: string[];
  worldRuns?: Trace["worldRuns"];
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

// ── 5-20: 같은 설명의 놓친 판은 판 이름을 묶어 한 번만 ─────────────────────────────

test("5-20 놓친 판(s5-20-fixed-rest): 결과 카드에 같은 설명은 한 줄이고 판 이름은 한 번에 묶인다", () => {
  const f = load("clue-169", "s5-20-fixed-rest");
  const clues = missedWorldClues(f as never, levelOf(f.level), lineOf(f), f.source);
  assert.equal(clues.length, 3);
  const model = buildResult(levelOf(f.level), { stars: f.stars ?? {}, missed: f.missed, missedWorlds: f.missedWorlds, missedEscapeWorlds: f.missedEscapeWorlds, end: f.end } as never, [], clues);
  const notes = model.rows.filter((r) => r.kind === "note").map((r) => r.text);
  // 같은 설명(같은 까닭·같은 줄)이면 한 줄로 묶이고, 까닭이 다른 판은 따로 말한다(#197 3: 판 (4) 만 함정에 걸려 끝났다)
  assert.equal(notes.length, 2, notes.join(" / "));
  assert.ok(notes[0].startsWith("큰 나선 판 (2)·큰 나선 판 (3) · "), notes[0]);
  assert.ok(notes[1].startsWith("큰 나선 판 (4) · 함정에 걸려서 끝났어요 · "), notes[1]);
  assert.equal(notes[0].split(clues[0].text).length - 1, 1, "설명은 한 번만 나온다");
});

test("설명이 서로 다른 놓친 판은 묶지 않고 판마다 한 줄씩 그대로 보인다", () => {
  const f = load("clue-169", "s5-20-fixed-rest");
  const clues = [
    { name: "긴 길", text: "3번째 줄 · 가" },
    { name: "짧은 길", text: "4번째 줄 · 나" },
    { name: "긴 길 2", text: "3번째 줄 · 가" },
  ];
  const model = buildResult(levelOf(f.level), { stars: f.stars ?? {}, missed: f.missed, missedWorlds: f.missedWorlds, missedEscapeWorlds: f.missedEscapeWorlds, end: f.end } as never, [], clues);
  const notes = model.rows.filter((r) => r.kind === "note").map((r) => r.text);
  assert.deepEqual(notes, ["긴 길 1·2 · 3번째 줄 · 가", "짧은 길 · 4번째 줄 · 나"]);
});

// ── 10-1: 한 줄에 쓴 while 이 한 번도 안 돌았다 ────────────────────────────────

test("10-1 한 줄에 여러 문장(걷기 둘 + while): while 안쪽이 한 번도 실행되지 않았다고 말한다", () => {
  const notes = notesOf("clue-177", "s10-1-while-oneline-mixed");
  assert.ok(
    notes.some((n) => /^14번째 줄 while 안쪽이 한 번도 실행되지 않았어요 · 조건이 처음부터 거짓은 아닌지 보세요$/.test(n)),
    notes.join(" / "),
  );
});

test("10-1 한 줄 while 만 있는 줄: while 안쪽이 한 번도 실행되지 않았다고 말한다", () => {
  const notes = notesOf("clue-177", "s10-1-while-oneline");
  assert.ok(
    notes.some((n) => /^14번째 줄 while 안쪽이 한 번도 실행되지 않았어요 · 조건이 처음부터 거짓은 아닌지 보세요$/.test(n)),
    notes.join(" / "),
  );
});

test("한 줄 while 이 실제로 돈 기록에는 「한 번도 실행되지 않았어요」를 말하지 않는다", () => {
  // 줄 14 의 걸음이 바깥 걸음 수(둘)의 배수가 아니면(셋) 안쪽이 돌았을 수 있으니 말하지 않는다
  const f = load("clue-177", "s10-1-while-oneline-mixed");
  const turns = [...f.turns, { ...f.turns[0], n: 3 }];
  const notes = failNotes({ ...f.end, turnList: turns }, lineOf(f), levelOf(f.level), f.source);
  assert.ok(!notes.some((n) => /안쪽이 한 번도 실행되지 않았어요/.test(n)), notes.join(" / "));
});
