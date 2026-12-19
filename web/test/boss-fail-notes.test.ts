import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { failNotes } from "../src/app/fail-note.ts";
import { pointLine } from "../src/app/hints.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";

// 1-20·5-20 보스방의 틀린 코드를 실제 엔진으로 돌려 받은 Trace(web/fixtures/boss-fail/*.json). 실마리가 실제로 멈춘 곳과 고친 효과를 바르게 짚는지 본다(#142).
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: { reason: string; turns: number; message: string | null };
  turns: { n: number; line: number; action: string; hero: { x: number; y: number }; changes: { type?: string }[] }[];
}
const load = (name: string): Fixture => JSON.parse(readFileSync(new URL(`../fixtures/boss-fail/${name}.json`, import.meta.url), "utf8")) as Fixture;
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(new URL(`../../levels/${id}.json`, import.meta.url), "utf8")) as LevelJson;

function notesOf(name: string): string[] {
  const f = load(name);
  const full = f.source;
  const shown = { start: f.shownStart, end: full.lastIndexOf("}") };
  return failNotes({ ...f.end, turnList: f.turns }, (l) => toEditorLine(l, full, shown), levelOf(f.level));
}
function pointOf(name: string) {
  const f = load(name);
  return pointLine(f.turns, f.source, f.shownStart, f.source.lastIndexOf("}"));
}

test("1-20: 모퉁이 한 칸 앞에서 멈춰 벽을 세 번 밀면 막힌 곳은 처음 막힌 5번째 줄이다(뒤의 7번째 줄이 아니다)", () => {
  const notes = notesOf("corner-short-steps");
  assert.equal(notes[0], "벽에 3번 막혔어요 · 마지막으로 막힌 곳은 5번째 줄");
  assert.match(notes[1], /막히기 전에 마지막으로 걸어간 곳은 3번째 줄/);
  assert.equal(pointOf("corner-short-steps")?.line, 5, "힌트도 같은 줄을 짚는다");
});

test("1-20: step(10) 하나로 열 번 막혀도 그 줄(5번째)을 짚고 모퉁이 앞 줄도 알려 준다", () => {
  const notes = notesOf("corner-short-loop");
  assert.equal(notes[0], "벽에 10번 막혔어요 · 마지막으로 막힌 곳은 5번째 줄");
  assert.match(notes[1], /3번째 줄/);
  assert.equal(pointOf("corner-short-loop")?.line, 5);
});

test("1-20: rest 값이 다르면 문장이 다르다(rest(1)·rest(2)·rest(5))", () => {
  const all = ["rest1", "rest2", "rest5"].map((n) => notesOf(n).join(" / "));
  assert.equal(new Set(all).size, 3, all.join("\n"));
});

test("1-20: 문에 끼어 끝났으면 끝낸 원인(문)이 앞서고 벽 막힘은 지나간 일로 뒤에 붙는다", () => {
  const notes = notesOf("rest1");
  assert.match(notes[0], /^6번째 줄 · 문이 닫히는 순간/);
  assert.ok(!notes.some((n) => /^벽에/.test(n)), `문에 막힌 걸 벽이라 부르지 않는다: ${notes.join(" / ")}`);
  assert.match(notes[1], /^그 전에 닫힌 문에 1번 막히기도 했어요$/);
});

test("1-20: 일찍·늦게는 기록을 다시 돌려 실제로 지나가는 값만 말한다(rest(2) 는 한 턴 일찍이면 앞 문에 막힌다)", () => {
  assert.doesNotMatch(notesOf("rest2")[0], /일찍/);
  assert.match(notesOf("rest5")[0], /1턴 일찍/);
});

test("1-20: 문 칸 위에서 쉬다 끼면 「일찍 닿으면」이 아니라 머문 시간을 말한다", () => {
  const [note] = notesOf("door-rest");
  assert.match(note, /^7번째 줄 · 문 칸 위에서 쉬다가 닿은 지 3턴째에 문이 닫혔어요 · 2턴까지만 더 머물면 지나가요$/);
  assert.doesNotMatch(note, /일찍 닿/);
});

test("1-20: 문 칸 위에서 몸을 돌리다 끼면 그렇게 말한다", () => {
  assert.match(notesOf("door-turn")[0], /^9번째 줄 · 문 칸 위에서 몸을 돌리다가 닿은 지/);
});

test("5-20: 문·함정·몬스터 실마리는 그 줄과 닿는 때를 말하고 정답 명령은 주지 않는다", () => {
  const door = notesOf("b5-rest3")[0];
  const trap = notesOf("b5-rest4")[0];
  const monster = notesOf("b5-rest5").find((n) => /마주친/.test(n)) ?? "";
  // 값은 실제 엔진에서 코드를 고쳐 돌려 확인한 것이다(쉬는 턴을 빼거나 더해 그 칸을 무사히 지났다)
  assert.equal(door, "8번째 줄 · 문이 닫히는 순간 문 칸에 서 있었어요 · 닿기 전에 3턴을 기다렸어요 · 그 칸에 1턴 일찍 닿거나 4턴 늦게 닿으면 지나가요");
  assert.equal(trap, "8번째 줄 · 함정이 켜지는 순간 함정 칸에 서 있었어요 · 닿기 전에 4턴을 기다렸어요 · 그 칸에 1턴 일찍 닿거나 1턴 늦게 닿으면 지나가요");
  assert.equal(monster, "8번째 줄 · 몬스터와 마주친 줄이에요 · 닿기 전에 5턴을 기다렸어요 · 그 칸에 2턴 일찍 닿거나 1턴 늦게 닿으면 비켜 가요");
  for (const n of [door, trap, monster, ...notesOf("rest1"), ...notesOf("door-rest")]) assert.doesNotMatch(n, /rest\(|step\(|turn[A-Z(]|Direction|정답/, n);
});
