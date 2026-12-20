import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { easyNotes, failNotes } from "../src/app/fail-note.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";

// #208 2: 6-20 에서 「// 메서드를 여기에 써요 …」 주석 줄 끝에 이어 친 코드가 주석이 되어 실행되지 않았는데,
// 카드는 「출구에 닿기 전에 코드가 끝났다 · 마지막으로 실행한 줄」뿐이었다. 기록은 실제 엔진(JVM)이 낸 것(scripts/record-fail.ts).
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: { reason: string; turns: number; message: string | null };
  turns: { n: number; line: number; action: string; hero: { x: number; y: number }; changes: { type?: string }[] }[];
}
const here = (p: string) => new URL(p, import.meta.url);
const f = JSON.parse(readFileSync(here("../fixtures/exception/comment-code.json"), "utf8")) as Fixture;
const level = JSON.parse(readFileSync(here(`../../levels/${f.level}.json`), "utf8")) as LevelJson;
const shown = { start: f.shownStart, end: f.source.length };
const notes = (source = f.source, world: unknown = level) =>
  failNotes({ ...f.end, turnList: f.turns }, (l) => toEditorLine(l, source, shown), world as LevelJson, source);
/** 코드에서 그 글이 있는 첫 줄의 편집기 번호 */
const lineOf = (text: string) => f.source.split("\n").findIndex((l) => l.includes(text)) + 1 - (f.source.slice(0, f.shownStart).split("\n").length - 1);

test("// 뒤에 이어 친 명령은 주석이 되어 실행되지 않았다고 그 줄을 짚는다", () => {
  const out = notes();
  const at = lineOf("hero.step(3);");
  assert.ok(out[0].startsWith(`${at}번째 줄의 hero.step(3); 는 // 뒤라 주석이 되어 실행되지 않았어요`), out.join(" / "));
  assert.ok(out.some((n) => n.startsWith("마지막으로 실행한 줄은")), out.join(" / "));
});

test("틀에 원래 있던 주석 줄은 명령 모양이 있어도 짚지 않는다", () => {
  const start = "void walk() {\n    // hero.step(3); 처럼 써요\n}\n";
  const source = f.source.replace(/    \/\/ 메서드를 여기에 써요[^\n]*\n/, "    // hero.step(3); 처럼 써요\n");
  const out = notes(source, { ...level, startCode: start });
  assert.ok(!out.some((n) => /주석이 되어/.test(n)), out.join(" / "));
  // 같은 줄이 틀에 없으면(학생이 쓴 줄) 짚는다
  assert.ok(notes(source, { ...level, startCode: "" }).some((n) => /주석이 되어/.test(n)));
});

test("문자열 안의 // 와 명령 모양이 없는 주석은 짚지 않는다", () => {
  const text = f.source.replace(/    \/\/ 메서드를 여기에 써요[^\n]*\n/, '    String url = "http://x"; // 걷기\n');
  assert.ok(!notes(text, { ...level, startCode: "" }).some((n) => /주석이 되어/.test(n)));
});

test("1층 쉬운 말에서도 이 까닭이 맨 앞에 남는다", () => {
  const easy = easyNotes(notes(), "level-005");
  assert.match(easy[0], /\/\/ 뒤라 실행이 안 돼요/); // 1층 한 줄 한도 안의 짧은 꼴(#210 3)
});
