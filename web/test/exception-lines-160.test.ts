import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { failNotes } from "../src/app/fail-note.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";

// 리뷰 7바퀴(#160): 예외 줄 짐작이 `.get(…).` 꼴만 잡았다 — 넣지 않은 필드·null 로 둔 값·나눗셈·배열 칸·숫자로 못 바꾸는 글을 짚고,
// 못 짚을 땐 마지막으로 실행한 줄(없으면 첫 명령 줄)을 말한다. 기록은 실제 엔진(JVM)이 낸 것(scripts/record-fail.ts).
// 브라우저(TeaVM) 실행기는 예외 이름만 주므로 시험은 두 꼴(JVM 자세한 글 · 이름만)을 모두 본다.
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: { reason: string; turns: number; message: string | null };
  turns: { n: number; line: number; action: string; hero: { x: number; y: number }; changes: { type?: string }[] }[];
}
const here = (p: string) => new URL(p, import.meta.url);
const load = (name: string): Fixture => JSON.parse(readFileSync(here(`../fixtures/exception/${name}.json`), "utf8")) as Fixture;
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(here(`../../levels/${id}.json`), "utf8")) as LevelJson;

/** `detail`: JVM 이 적은 자세한 글을 그대로 두는가(false 면 TeaVM 처럼 예외 이름만) */
function notesOf(f: Fixture, detail: boolean): string {
  const shown = { start: f.shownStart, end: f.source.length };
  const message = detail ? f.end.message : (f.end.message ?? "").split(":")[0];
  return failNotes({ ...f.end, message, turnList: f.turns }, (l) => toEditorLine(l, f.source, shown), levelOf(f.level), f.source).join(" / ");
}
/** 코드에서 그 글이 있는 첫 줄의 편집기 번호 */
function lineOf(f: Fixture, text: string): number {
  const shown = f.source.slice(0, f.shownStart).split("\n").length - 1;
  return f.source.split("\n").findIndex((l) => l.includes(text)) + 1 - shown;
}
const hangul = /[가-힣]/;

for (const detail of [true, false]) {
  const how = detail ? "JVM 글" : "이름만";

  test(`넣지 않은 필드가 null 이면(${how}) 그 필드를 꺼내 쓰는 줄을 짚는다`, () => {
    const f = load("npe-field");
    const text = notesOf(f, detail);
    assert.ok(text.includes(`${lineOf(f, "holder.go.act(hero)")}번째 줄`), text);
    assert.match(text, hangul);
  });

  test(`null 로 둔 값을 쓰는 줄을 짚고(${how}), 그 앞에 실행한 줄도 말한다`, () => {
    const f = load("npe-local");
    const text = notesOf(f, detail);
    assert.ok(text.includes(`예외가 난 곳은 ${lineOf(f, "name.length()")}번째 줄`), text);
    assert.ok(text.includes(`마지막으로 실행한 줄은 ${lineOf(f, "hero.step();")}번째 줄`), text);
  });

  test(`나눗셈 0(${how}): 나누는 줄을 짚는다`, () => {
    const f = load("div-step");
    const text = notesOf(f, detail);
    assert.ok(text.includes(`예외가 난 곳은 ${lineOf(f, "10 / zero")}번째 줄`), text);
  });

  test(`배열 칸 밖(${how}): 칸을 쓰는 줄을 짚는다`, () => {
    const f = load("aioobe-step");
    const text = notesOf(f, detail);
    assert.ok(text.includes(`예외가 난 곳은 ${lineOf(f, "cells[3]")}번째 줄`), text);
    assert.ok(!text.includes(`${lineOf(f, "new int[2]")}번째 줄 근처`), `선언 줄을 짚지 않는다: ${text}`);
  });

  test(`글을 숫자로 못 바꾸면(${how}) parseInt 줄을 짚는다`, () => {
    const f = load("nfe-step");
    const text = notesOf(f, detail);
    assert.ok(text.includes(`예외가 난 곳은 ${lineOf(f, "Integer.parseInt")}번째 줄`), text);
    assert.match(text, /숫자/);
  });
}

test("짚을 줄 모양이 없는 예외(클래스 변환)는 마지막으로 실행한 줄을 말한다", () => {
  const f = load("cce-step");
  const text = notesOf(f, false);
  assert.ok(text.includes(`마지막으로 실행한 줄은 ${lineOf(f, "hero.step();")}번째 줄`), text);
  assert.doesNotMatch(text, /ClassCast.*cannot be cast/);
});

test("첫 명령 전에 난 예외는 그 코드의 첫 명령 줄 앞이라고 줄 번호로 말한다", () => {
  const f = load("npe-first-run");
  const text = notesOf(f, false);
  assert.ok(text.includes(`${lineOf(f, "hero.step(size)")}번째 줄`), text);
  assert.match(text, /명령.*(전|앞)/);
});

test("고칠 수 있는 줄 밖의 줄은 말하지 않는다(편집기 줄이 없으면 줄 번호를 내지 않는다)", () => {
  const f = load("npe-first-run");
  const out = failNotes({ ...f.end, turnList: [] }, () => 0, levelOf(f.level), f.source).join(" / ");
  assert.doesNotMatch(out, /\d+번째 줄/, out);
});
