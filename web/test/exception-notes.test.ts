import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { failNotes } from "../src/app/fail-note.ts";
import { buildResult } from "../src/app/result.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";

// #157: 10-20 에서 맵에 "go" 를 안 넣은 코드처럼 런타임 예외로 끝난 실제 엔진(JVM) 기록으로 본다.
// 기록 만드는 법: `cd web && node --experimental-strip-types scripts/record-fail.ts level-200 <이름> <코드 파일> fixtures/exception`
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: { reason: string; turns: number; message: string | null };
  turns: { n: number; line: number; action: string; hero: { x: number; y: number }; changes: { type?: string }[] }[];
  stars: Record<"escape" | "treasure" | "code", "earned" | "missed" | "pending">;
  missed?: Record<string, string>;
}
const here = (p: string) => new URL(p, import.meta.url);
const load = (name: string): Fixture => JSON.parse(readFileSync(here(`../fixtures/exception/${name}.json`), "utf8")) as Fixture;
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(here(`../../levels/${id}.json`), "utf8")) as LevelJson;

function notesOf(f: Fixture): string[] {
  const shown = { start: f.shownStart, end: f.source.length };
  return failNotes({ ...f.end, turnList: f.turns }, (l) => toEditorLine(l, f.source, shown), levelOf(f.level), f.source);
}
/** 코드에서 그 글이 있는 첫 줄의 번호 */
const lineOf = (f: Fixture, text: string): number => f.source.split("\n").findIndex((l) => l.includes(text)) + 1;
const hangul = /[가-힣]/;

test("10-20: 맵에 go 를 안 넣어 NullPointerException 이면 한국어 문장과, 꺼낸 값을 쓰는 줄 번호를 말한다", () => {
  for (const name of ["npe-first", "npe-after-turn"]) {
    const f = load(name);
    assert.equal(f.end.reason, "exception");
    const text = notesOf(f).join(" / ");
    assert.match(text, hangul, name);
    assert.doesNotMatch(text, /Cannot invoke|because the return value/, `영어 원문을 그대로 내지 않는다: ${text}`);
    assert.match(text, /비어 있|null/, text);
    assert.ok(text.includes(`${lineOf(f, "actions.get(word).act(hero)")}번째 줄`), `예외가 난 줄을 짚는다: ${text}`);
  }
});

test("예외 앞에 실행한 줄이 있으면 그 줄도 말하고, 없으면 첫 명령 전이라고 말한다", () => {
  const first = notesOf(load("npe-first")).join(" / ");
  assert.match(first, /명령을 부르기 전|움직이기 전/, first);
  const f = load("npe-after-turn");
  const after = notesOf(f).join(" / ");
  assert.ok(after.includes(`${f.turns[f.turns.length - 1].line}번째 줄`), after);
});

test("결과 카드는 영어 예외 이름만 던지지 않고 한국어 문장으로 말한다", () => {
  const f = load("npe-first");
  const r = buildResult(levelOf(f.level), { end: f.end, stars: f.stars, missed: f.missed }, notesOf(f));
  const notes = r.rows.filter((x) => x.kind === "note").map((x) => x.text);
  assert.ok(notes.length >= 1);
  assert.match(notes[0], hangul, notes[0]);
  assert.ok(!notes.some((n) => /^[A-Za-z]+(Exception|Error)\b/.test(n)), `영어 예외 이름으로 시작하는 줄이 없다: ${notes.join(" / ")}`);
});

test("배열 범위·0 나누기도 한국어로 말한다", () => {
  const a = notesOf(load("aioobe")).join(" / ");
  assert.match(a, /배열|칸/, a);
  assert.doesNotMatch(a, /out of bounds/, a);
  const d = notesOf(load("div0")).join(" / ");
  assert.match(d, /0 으로 나|0으로 나/, d);
  assert.doesNotMatch(d, /by zero/, d);
});

test("엔진이 한국어로 쓴 예외 이유는 그대로 살린다", () => {
  const f = load("npe-first");
  const out = failNotes({ reason: "exception", turns: 0, message: "IllegalArgumentException: 이 판에는 문이 없다", turnList: [] }, (l) => l, levelOf(f.level), f.source).join(" / ");
  assert.match(out, /이 판에는 문이 없다/);
});

test("TeaVM 브라우저 실행기는 클래스 이름만 준다(자세한 글 없음): 그것만으로도 한국어로 말한다", () => {
  const f = load("npe-first");
  const out = failNotes({ reason: "exception", turns: 0, message: "NullPointerException", turnList: [] }, (l) => l, levelOf(f.level), f.source).join(" / ");
  assert.match(out, /비어 있|null/, out);
  assert.ok(out.includes(`${lineOf(f, "actions.get(word).act(hero)")}번째 줄`), out);
});

// #202 4: 10-20 배열 범위 예외 카드도 다른 예외 카드처럼 줄을 짚는다. 한글 이름의 배열(문들[순서])이나 호출 결과의 칸(gates.clone()[next])은 옛 짐작식이 놓쳤다.
// 기록은 실제 엔진으로 받았다(모범 답의 문 이름 배열을 둘로 줄여 셋째 문에서 예외가 나게 했다).
for (const [name, text] of [["aioobe-korean-name", "문들[순서]"], ["aioobe-call-index", "gates.clone()[next]"]] as const) {
  test(`10-20 ${name}: 배열 범위 예외 카드가 칸을 읽는 줄(${text})을 짚는다`, () => {
    const f = load(name);
    assert.match(f.end.message ?? "", /^ArrayIndexOutOfBoundsException/);
    const said = notesOf(f).join(" / ");
    assert.ok(said.includes(`예외가 난 곳은 ${lineOf(f, text)}번째 줄`), said);
  });
}

test("한글 이름의 변수가 null 이어도 NullPointerException 카드가 그 값을 쓰는 줄을 짚는다", () => {
  const source = "public class Solution extends Adventure {\n    public void run() {\n        String 이름 = null;\n        hero.step();\n        int n = 이름.length();\n    }\n}\n";
  const said = failNotes({ reason: "exception", turns: 1, message: 'NullPointerException: Cannot invoke "String.length()" because "이름" is null', turnList: [{ line: 4, changes: [] }] }, (l) => l - 2, undefined, source).join(" / ");
  assert.ok(said.includes("3번째 줄"), said);
});
