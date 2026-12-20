import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EASY_MAX_CHARS, easyNotes, failNotes } from "../src/app/fail-note.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";

// #210 2·3: `//` 뒤 코드 안내. 기록은 실제 엔진(JVM)이 낸 것(scripts/record-fail.ts): web/fixtures/comment-210/ · web/fixtures/first-floor/l01-comment-code.json
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: { reason: string; turns: number; message: string | null };
  turns: { n: number; line: number; action: string; hero: { x: number; y: number }; changes: { type?: string }[] }[];
}
const here = (p: string) => new URL(p, import.meta.url);
const load = (p: string): Fixture => JSON.parse(readFileSync(here(`../fixtures/${p}.json`), "utf8")) as Fixture;
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(here(`../../levels/${id}.json`), "utf8")) as LevelJson;
const notesOf = (f: Fixture, source = f.source): string[] => {
  const shown = { start: f.shownStart, end: f.source.lastIndexOf("}") };
  return failNotes({ ...f.end, turnList: f.turns }, (l) => toEditorLine(l, source, shown), levelOf(f.level), source);
};

test("2: 틀의 「코드 + // 설명」 줄의 앞 코드를 고치면 틀의 설명 글을 주석이 된 명령으로 짚지 않는다(5-1 int n = 1; // …hero.getShout())", () => {
  const f = load("comment-210/l081-frame-comment");
  assert.ok(f.source.includes("int n = 1;   // 5층 보스가 외친 수를 담아요: hero.getShout()"), "기록은 틀의 설명 글을 그대로 둔 채 앞 코드만 고친 것이다");
  const out = notesOf(f);
  assert.ok(!out.some((n) => /주석이 되어/.test(n)), out.join(" / "));
});

test("2: 설명 글을 학생이 바꿔 명령을 이어 쳤으면 그때는 짚는다", () => {
  const f = load("comment-210/l081-frame-comment");
  const typed = f.source.replace("// 5층 보스가 외친 수를 담아요: hero.getShout()", "// 담아요 hero.step(3);");
  const out = notesOf(f, typed);
  assert.ok(out.some((n) => /^1번째 줄의 hero\.step\(3\); 는 \/\/ 뒤라 주석이 되어/.test(n)), out.join(" / "));
});

test("3: 1층 「// 뒤 코드」 문장은 1층 한 줄 한도 안에 들고, 어느 줄인지·어떻게 하는지를 말한다", () => {
  const f = load("first-floor/l01-comment-code");
  const raw = notesOf(f);
  assert.match(raw[0], /주석이 되어 실행되지 않았어요/);
  assert.ok(raw[0].length > EASY_MAX_CHARS + 2, "1층이 아닌 층의 긴 문장은 그대로다");
  const easy = easyNotes(raw, f.level);
  assert.equal(easy[0], "1번째 줄은 // 뒤라 실행이 안 돼요 · // 앞이나 다음 줄에 쓰세요");
  for (const n of easy) assert.ok(n.length <= EASY_MAX_CHARS + 2, `${n.length}자: ${n}`);
  // 두 자리 줄 번호도 한도 안이다
  assert.ok(easyNotes(["12번째 줄의 hero.step(20); 는 // 뒤라 주석이 되어 실행되지 않았어요 · 코드는 // 앞이나 다음 줄에 쓰세요"], "level-001")[0].length <= EASY_MAX_CHARS + 2);
});
