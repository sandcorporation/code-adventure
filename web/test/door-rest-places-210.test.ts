import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { failNotes } from "../src/app/fail-note.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";

// #210 5: 1-20 문 실패 카드가 쉬는 자리(문 칸 위인지 앞인지)와 줄·턴 수를 말한다. 문 칸 앞에서 쉬는 턴을 1·2·4 로 바꿔도 같은 말이 나와 학생이 어느 쉬기를 고쳤는지 못 가렸다.
// 기록은 실제 엔진(JVM)이 낸 것: web/fixtures/boss-fail/door-rest*.json (앞 칸에서 rest(N) · step() · 문 칸에서 rest(3)).
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: { reason: string; turns: number; message: string | null };
  turns: { n: number; line: number; action: string; hero: { x: number; y: number }; changes: { type?: string }[] }[];
}
const here = (p: string) => new URL(p, import.meta.url);
const notesOf = (name: string): string[] => {
  const f = JSON.parse(readFileSync(here(`../fixtures/boss-fail/${name}.json`), "utf8")) as Fixture;
  const level = JSON.parse(readFileSync(here(`../../levels/${f.level}.json`), "utf8")) as LevelJson;
  const shown = { start: f.shownStart, end: f.source.lastIndexOf("}") };
  return failNotes({ ...f.end, turnList: f.turns }, (l) => toEditorLine(l, f.source, shown), level, f.source);
};
const placesOf = (name: string): string | undefined => notesOf(name).find((n) => n.startsWith("쉰 곳 · "));

test("문 칸 위에서 쉬다 닫힌 카드는 쉰 자리(문 칸 앞/위)와 줄·턴 수를 말한다", () => {
  assert.equal(placesOf("door-rest"), "쉰 곳 · 문 칸 앞 5번째 줄(2턴) · 문 칸 위 7번째 줄(3턴)");
});

test("문 칸 앞에서 쉬는 턴을 1·2·4 로 바꾸면 카드가 달라져 학생이 어느 쉬기를 바꿨는지 가른다", () => {
  const said = ["door-rest-front1", "door-rest", "door-rest-front4"].map((n) => notesOf(n).join(" / "));
  assert.equal(new Set(said).size, 3, said.join("\n"));
  assert.match(placesOf("door-rest-front4") as string, /문 칸 앞 5번째 줄\(4턴\)/);
  assert.match(placesOf("door-rest-front1") as string, /문 칸 앞 5번째 줄\(1턴\)/);
});

test("쉰 곳 문장은 어느 값이 맞는지(정답)를 말하지 않는다", () => {
  for (const n of ["door-rest", "door-rest-front1", "door-rest-front4"]) assert.doesNotMatch(placesOf(n) as string, /줄이|늘리|지나가요|hero\./);
});

test("쉬지 않은 기록(door-first)에는 쉰 곳 문장이 없다", () => {
  assert.equal(placesOf("door-first"), undefined);
});
