import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { failNotes } from "../src/app/fail-note.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";

// #208 1: 예외 카드가 마지막으로 실행한 줄(4번째)을 짚고 실제로 예외가 난 줄(11번째 hero.isDoorOpen(2))을 말하지 않았다.
// 엔진이 예외가 난 줄(end.line)을 적고, 카드는 그 줄을 짚는다. 기록은 실제 엔진(JVM)이 낸 것(scripts/record-fail.ts).
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: { reason: string; turns: number; message: string | null; line?: number };
  turns: { n: number; line: number; action: string; hero: { x: number; y: number }; changes: { type?: string }[] }[];
}
const here = (p: string) => new URL(p, import.meta.url);
const load = (name: string): Fixture => JSON.parse(readFileSync(here(`../fixtures/exception/${name}.json`), "utf8")) as Fixture;
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(here(`../../levels/${id}.json`), "utf8")) as LevelJson;
const notesOf = (f: Fixture, end = f.end): string[] => {
  const shown = { start: f.shownStart, end: f.source.length };
  return failNotes({ ...end, turnList: f.turns }, (l) => toEditorLine(l, f.source, shown), levelOf(f.level), f.source);
};
/** 코드에서 그 글이 있는 첫 줄의 편집기 번호 */
function lineOf(f: Fixture, text: string): number {
  const shown = f.source.slice(0, f.shownStart).split("\n").length - 1;
  return f.source.split("\n").findIndex((l) => l.includes(text)) + 1 - shown;
}

test("문 번호를 틀리게 부른 줄을 짚고, 마지막으로 실행한 줄을 예외 줄로 말하지 않는다", () => {
  const f = load("door-number-2");
  assert.ok(f.end.line, "엔진이 예외 줄을 적는다");
  const text = notesOf(f).join(" / ");
  const bad = lineOf(f, "hero.isDoorOpen(2)");
  const last = lineOf(f, "hero.turnRight();");
  assert.ok(text.includes(`예외가 난 곳은 ${bad}번째 줄`), text);
  assert.ok(!text.includes("예외는 그 뒤에서 났어요"), text);
  assert.ok(!text.includes(`마지막으로 실행한 줄은 ${last}번째 줄`), text);
});

for (const [name, text] of [
  ["npe-local-line", "name.length()"],
  ["div-step-line", "10 / zero"],
  ["aioobe-step-line", "cells[3]"],
] as const) {
  test(`${name}: 엔진이 적은 예외 줄(${text})을 짚는다`, () => {
    const f = load(name);
    const out = notesOf(f).join(" / ");
    assert.ok(out.includes(`예외가 난 곳은 ${lineOf(f, text)}번째 줄이에요`), out);
    assert.ok(!out.includes("근처예요"), out);
  });
}

test("예외 줄을 모르면(브라우저 실행기) 지금처럼 글에서 짐작한다", () => {
  const f = load("door-number-2");
  const { line: _line, ...noLine } = f.end;
  const out = notesOf(f, noLine).join(" / ");
  assert.match(out, /마지막으로 실행한 줄은/);
});

test("예외 줄이 고칠 수 있는 줄 밖이면 줄 번호를 내지 않는다", () => {
  const f = load("door-number-2");
  const out = failNotes({ ...f.end, turnList: f.turns }, () => 0, levelOf(f.level), f.source).join(" / ");
  assert.doesNotMatch(out, /\d+번째 줄/, out);
});
