import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildResult } from "../src/app/result.ts";
import { missedWorldClues, missedWorldNames, worldLevel, worldNotes, worldRunOf } from "../src/app/world-notes.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";
import type { Trace } from "../src/runner/types.ts";

// 놓친 판 보기(#156): 틀린 코드를 실제 엔진(JVM)으로 돌려 받은 Trace(web/fixtures/world/*.json)의 놓친 판 기록으로 본다.
// 기록 만드는 법: `cd web && node --experimental-strip-types scripts/record-fail.ts <단계> <이름> <코드 파일> fixtures/world`
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: Trace["end"];
  turns: Trace["turns"];
  stars: Trace["stars"];
  missed?: Trace["missed"];
  missedWorlds?: string[];
  worldRuns?: NonNullable<Trace["worldRuns"]>;
}
const here = (p: string) => new URL(p, import.meta.url);
const load = (name: string): Fixture => JSON.parse(readFileSync(here(`../fixtures/world/${name}.json`), "utf8")) as Fixture;
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(here(`../../levels/${id}.json`), "utf8")) as LevelJson;

function notesOf(fixture: string, world: string): string[] {
  const f = load(fixture);
  const level = levelOf(f.level);
  const run = worldRunOf({ missedWorlds: f.missedWorlds, worldRuns: f.worldRuns } as Trace, world);
  assert.ok(run, `${fixture}: 「${world}」 기록이 없다`);
  const shown = { start: f.shownStart, end: f.source.lastIndexOf("}") };
  return worldNotes(run, (l) => toEditorLine(l, f.source, shown), worldLevel(level, world) as LevelJson, f.source);
}
const noAnswer = (text: string) => assert.doesNotMatch(text, /hero\.(step|rest|turn)\w*\(\d|rest\(\d|turnLeft\(\)|turnRight\(\)|Direction\.|정답/, `정답 명령을 주지 않는다: ${text}`);

test("놓친 판의 지도·장치는 단계 파일의 변형 칸을 기본 판 위에 덮어쓴 것이다(엔진과 같은 합치기)", () => {
  const level = levelOf("level-068");
  const v = worldLevel(level, "첫 복도가 긴 판") as LevelJson;
  assert.equal(v.id, "level-068");
  assert.deepEqual(v.map, level.variants?.[0].map);
  assert.deepEqual(v.traps, [{ x: 8, y: 1, on: 1, off: 3, phase: 0 }]);
  assert.equal(v.turnLimit, 30);
  assert.equal(v.heroDir, "E", "덮어쓰지 않은 칸은 기본 판 것");
  assert.equal(v.variants, undefined, "변형은 변형을 갖지 않는다");
  assert.equal(worldLevel(level, "없는 판"), null);
});

test("4-8: 길 따라 걷기만 하면 첫 복도가 긴 판의 함정에서 끝난다 — 그 판에서 틀린 줄(걷는 줄)과 함정 주기를 짚는다", () => {
  const f = load("walk");
  assert.deepEqual(f.missedWorlds, ["첫 복도가 긴 판"]);
  const notes = notesOf("walk", "첫 복도가 긴 판");
  assert.match(notes[0], /^2번째 줄 · 함정이 켜지는 순간 함정 칸에 서 있었어요 · 함정은 1턴 켜지고 3턴 꺼져요 · /, notes.join(" / "));
  // 기록의 다른 판(기본 판)에서는 끝까지 걸어 탈출했으니 실마리가 없다 — 같은 코드가 판마다 다르게 끝난다
  assert.equal(f.end.reason, "escaped");
  noAnswer(notes.join(" "));
});

test("4-8: 걷는 줄이 반복문 안이라 여러 번 도는 판은, 쉬기를 그 앞에 넣으면 걸음마다 쉰다고 짚는다(반복 안의 쉬기는 기본 판부터 틀어진다)", () => {
  const notes = notesOf("walk", "첫 복도가 긴 판");
  assert.ok(notes.some((n) => /이 줄은 반복해서 돌아요 · 쉬는 줄을 반복 안에 넣으면 걸음마다 쉬어요/.test(n)), notes.join(" / "));
  noAnswer(notes.join(" "));
});

test("4-8: 걸음 수를 세어 쓴 코드는 판마다 다른 곳에서 끝나고, 판마다 그 판의 기록으로 말한다", () => {
  const long = notesOf("counted", "첫 복도가 긴 판");
  const wide = notesOf("counted", "복도가 늘어난 판");
  assert.match(long[0], /^1번째 줄 · 함정이 켜지는 순간/, long.join(" / "));
  assert.match(wide[0], /^벽에 \d+번 막혔어요 · 마지막으로 막힌 곳은 3번째 줄/, wide.join(" / "));
  assert.ok(wide.some((n) => /막히기 전에 마지막으로 걸어간 곳은 1번째 줄/.test(n)), wide.join(" / "));
  assert.notDeepEqual(long, wide);
  noAnswer([...long, ...wide].join(" "));
});

test("4-1: 걸음 수 5칸으로 쓴 코드는 두 판 모두 벽에서 막히고, 막힌 줄과 그 앞 걷기 줄을 짚는다", () => {
  for (const world of ["복도가 늘어난 판", "첫 복도가 긴 판"]) {
    const notes = notesOf("steps5", world);
    assert.match(notes[0], /^벽에 5번 막혔어요 · 마지막으로 막힌 곳은 3번째 줄/, notes.join(" / "));
    assert.ok(notes.some((n) => /막히기 전에 마지막으로 걸어간 곳은 1번째 줄/.test(n)), notes.join(" / "));
  }
});

test("결과 줄의 놓친 판은 이름과 짝지어진 기록이 있는 판만 고를 수 있다", () => {
  const f = load("counted");
  const trace = { ...f, level: f.level } as unknown as Trace;
  const model = buildResult(levelOf(f.level), trace as never);
  const miss = model.rows.find((r) => r.kind === "miss" && r.worlds);
  assert.deepEqual(miss?.worlds, ["첫 복도가 긴 판", "복도가 늘어난 판"]);
  assert.equal(worldRunOf(trace, "첫 복도가 긴 판")?.name, "첫 복도가 긴 판");
  assert.equal(worldRunOf(trace, "없는 판"), null);
});

test("보스방: 출구에 못 닿은 판도 놓친 판 실마리를 내고, 두 목록에 다 있는 판은 한 번만", () => {
  assert.deepEqual(missedWorldNames({ missedEscapeWorlds: ["가", "나"], missedWorlds: ["나", "다"] }), ["가", "나", "다"]);
  assert.deepEqual(missedWorldNames({}), []);
  const f = load("walk");
  const level = levelOf(f.level);
  const shown = { start: f.shownStart, end: f.source.lastIndexOf("}") };
  const toLine = (l: number) => toEditorLine(l, f.source, shown);
  const treasureOnly = missedWorldClues({ missedWorlds: f.missedWorlds, worldRuns: f.worldRuns, turns: f.turns }, level, toLine, f.source);
  assert.equal(treasureOnly.length, 1);
  const escapeOnly = missedWorldClues({ missedEscapeWorlds: f.missedWorlds, worldRuns: f.worldRuns, turns: f.turns }, level, toLine, f.source);
  assert.deepEqual(escapeOnly, treasureOnly);
  const both = missedWorldClues({ missedWorlds: f.missedWorlds, missedEscapeWorlds: f.missedWorlds, worldRuns: f.worldRuns, turns: f.turns }, level, toLine, f.source);
  assert.deepEqual(both, treasureOnly);
});
