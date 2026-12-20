import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { failNotes } from "../src/app/fail-note.ts";
import { hintCards, pointLine } from "../src/app/hints.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";

// 리뷰 5바퀴(#151): 틀린 코드를 실제 엔진(JVM)으로 돌려 받은 Trace 로 실마리를 본다.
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

// ── #151 · 실패 실마리 회귀와 빈 실마리 ──────────────────────────────────────

test("열쇠를 순서대로 줍지 못한 실패도 줄 번호를 받는다(메시지 글이 아니라 기록으로 갈린다)", () => {
  const index = notesOf("clue", "keys-index");
  assert.ok(index.some((n) => /^마지막으로 실행한 줄은 \d+번째 줄이에요/.test(n)), `줄이 빠졌다: [${index.join(" / ")}]`);
  assert.ok(!index.some((n) => /출구까지 더 가야/.test(n)), "열쇠 실패에 「출구까지 더 가야」는 틀린 말이다");
  assert.ok(index.some((n) => /열쇠/.test(n)), index.join(" / "));
  const wall = notesOf("clue", "keys-nohome");
  assert.match(wall[0], /^벽에 \d+번 막혔어요 · 마지막으로 막힌 곳은 \d+번째 줄/, wall.join(" / "));
  assert.ok(!wall.some((n) => /^그 전에/.test(n)), "끝낸 원인이 없는데 「그 전에」라 하지 않는다");
});

test("끝낸 원인은 마지막 턴의 충돌 기록으로 가른다(끝난 글이 달라도 같다)", () => {
  const f = load("boss-fail", "rest1");
  const turnList = f.turns;
  const shown = { start: f.shownStart, end: f.source.lastIndexOf("}") };
  const to = (l: number) => toEditorLine(l, f.source, shown);
  const a = failNotes({ ...f.end, turnList }, to, levelOf(f.level), f.source);
  const b = failNotes({ ...f.end, message: "다른 글", turnList }, to, levelOf(f.level), f.source);
  assert.deepEqual(b, a);
  assert.match(a[0], /^6번째 줄 · 문이 닫히는 순간/);
});

test("힌트 1단계: 실행해 봤는데 막힌 줄이 없으면 움직이지 않았다고 말한다(3번 실행한 뒤에도 같은 글이 아니다)", () => {
  const f = load("clue", "draft-182");
  const level = levelOf(f.level);
  const notes = notesOf("clue", "draft-182");
  const pointed = pointLine(f.turns, f.source, f.shownStart, f.source.lastIndexOf("}"));
  assert.equal(pointed, null);
  const body = hintCards(level, 1, pointed, null, { notes })[0].body ?? "";
  assert.match(body, /한 번도 움직이지 않았어요/);
  assert.doesNotMatch(body, /실행해 본 뒤에 다시 열면/);
  // 실행한 적이 없으면 옛 글 그대로
  assert.match(hintCards(level, 1, null, null)[0].body ?? "", /실행해 본 뒤에 다시 열면/);
});

test("4-1 초안: 반복이 한 번도 돌지 않았으면 그 반복 줄을 짚는다", () => {
  const notes = notesOf("clue", "draft-061");
  assert.ok(notes.some((n) => /^1번째 줄 while 안쪽이 한 번도 실행되지 않았어요 · 조건이 처음부터 거짓은 아닌지 보세요$/.test(n)), notes.join(" / "));
  noAnswer(notes.join(" "));
});

test("5-1 초안: 걷는 칸 수가 0이라 한 걸음도 안 간 줄들을 짚는다", () => {
  const notes = notesOf("clue", "draft-081");
  assert.ok(notes.some((n) => /^2·4·6번째 줄의 걷기는 한 칸도 걷지 못했어요 · 칸 수 값을 확인해 보세요$/.test(n)), notes.join(" / "));
});

test("10-2 초안: 움직이는 명령이 한 줄도 없으면 그렇게 말한다", () => {
  const notes = notesOf("clue", "draft-182");
  assert.ok(notes.some((n) => /hero\.step 같은 명령이 한 줄도 없어요/.test(n)), notes.join(" / "));
});

test("6-20: 모범 답안과 반복문 한 덩이 답은 한도(75)의 2/3 도 안 쓴다 — 모범 답은 한도 안에서 여유가 있다", () => {
  const limit = levelOf("level-120").turnLimit as number;
  assert.equal(limit, 75);
  for (const name of ["solution", "loop-escapes"]) {
    const f = load("clue", name);
    assert.equal(f.end.reason, "escaped");
    assert.ok(f.end.turns <= Math.floor((limit * 2) / 3), `${name} ${f.end.turns}턴`);
  }
});

test("6-20: 턴 한도에 걸리면 쉬느라 쓴 턴이 대부분이라고 말한다", () => {
  const notes = notesOf("clue", "turn-limit-rest");
  assert.match(notes[0], /^턴 한도\(75\) 안에 출구에 못 닿았어요/);
  assert.ok(notes.some((n) => /^턴을 쓴 곳 · 쉬기 56턴 · 걷기 16턴 · 돌기 3턴$/.test(n)), notes.join(" / "));
  assert.ok(notes.some((n) => /^가장 턴을 많이 쓴 곳은 \d+번째 줄\(56턴\)/.test(n)), notes.join(" / "));
  assert.ok(notes.some((n) => /쉬는 턴이 대부분/.test(n)), notes.join(" / "));
  noAnswer(notes.join(" "));
});
