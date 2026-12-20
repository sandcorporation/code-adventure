import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readdirSync } from "node:fs";
import { easyNotes, failNotes } from "../src/app/fail-note.ts";
import { hintCards, pointLine } from "../src/app/hints.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import type { LevelJson } from "../src/app/levels.ts";

// 힌트 「막힌 곳」은 마지막 충돌(벽 막힘 또는 몬스터·함정·문)의 줄을 짚는다(#138). 몬스터·함정·문으로 끝난 판에서 앞선 벽 막힘 줄을 짚던 회귀.
const src = ["public void run() {", "    hero.step(3);", "    hero.step(2);", "    hero.step(9);", "    hero.rest();", "}"].join("\n");
const turn = (line: number, ...types: string[]) => ({ line, changes: types.map((type) => ({ type })) });

test("벽에 막힌 뒤 문에 끼어 끝났으면 문에 끼인 줄을 짚는다", () => {
  const p = pointLine([turn(2, "move"), turn(3, "blocked"), turn(4, "move", "collision")], src, 0);
  assert.equal(p?.line, 4);
  assert.equal(p?.text, "hero.step(9);");
});

test("충돌 없이 벽에만 막혔으면 마지막으로 막힌 줄을 짚는다", () => {
  const p = pointLine([turn(2, "move"), turn(3, "blocked"), turn(4, "move")], src, 0);
  assert.equal(p?.line, 3);
});

test("막힌 일이 없으면 마지막 줄을 짚는다", () => {
  assert.equal(pointLine([turn(2, "move"), turn(4, "move")], src, 0)?.line, 4);
});

test("1-20 보스방 뼈대 힌트는 구간 제목으로 나뉘어 보이고 빈칸 줄 수는 그대로다", () => {
  const level = JSON.parse(readFileSync(new URL("../../levels/level-020.json", import.meta.url), "utf8")) as LevelJson;
  const card = hintCards(level, 3, null).find((c) => c.step === "skeleton");
  const code = card?.code ?? "";
  const headings = code.split("\n").filter((l) => /^\/\/ 구간 \d/.test(l));
  assert.ok(headings.length >= 4, `구간 제목 ${headings.length}개`);
  assert.equal(code.split("\n").filter((l) => l.includes("▮")).length, 19);
  assert.ok(!/Direction\.|\d+\)/.test(code.replace(/▮/g, "")), "답(숫자·방향)은 주지 않는다");
});

// #201 1: 1-3·1-5 힌트 1단(「막힌 곳 보기」)이 벽에 닿은 줄이 아니라 실패 안내가 고치라고 한 줄을 가리킨다.
// 실제 엔진 기록(web/fixtures/first-floor/)을 같은 길(failNotes 가 읽는 기록·단계 JSON)로 읽는다.
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  turns: { line: number; hero?: { x: number; y: number; dir?: string }; changes: { type?: string }[] }[];
}
function pointOf(file: string) {
  const f = JSON.parse(readFileSync(new URL(`../fixtures/first-floor/${file}`, import.meta.url), "utf8")) as Fixture;
  const level = JSON.parse(readFileSync(new URL(`../../levels/${f.level}.json`, import.meta.url), "utf8")) as LevelJson;
  return pointLine(f.turns, f.source, f.shownStart, f.source.lastIndexOf("}"), level);
}

test("몸을 돌린 방향이 틀려 벽에 닿았으면 힌트는 돌린 줄을 짚는다(1-1 · 보물 복도 끝에서 돌아선 1-5). 열쇠·보물 없는 막다른 갈래에서 막혔으면(1-9) 갈래로 들어선 줄을 짚는다", () => {
  assert.equal(pointOf("l05-wrong-turn.json")?.line, 2);
  assert.equal(pointOf("l01-wrong-turn.json")?.line, 2);
  assert.equal(pointOf("l09-spur.json")?.line, 3);
});

test("앞줄 걸음이 모자라 뒷줄이 벽에 닿으면 힌트는 모자란 앞줄을 짚는다(1-4 연쇄 · 1층 몇 칸 모자람)", () => {
  assert.equal(pointOf("l04-chain-314.json")?.line, 1);
  assert.equal(pointOf("l04-chain-325.json")?.line, 1);
  assert.equal(pointOf("l01-early-turn.json")?.line, 1);
});

test("한 줄이 걷다 벽에 닿았거나 돌아서는 줄이 없으면 막힌 줄 그대로 짚는다", () => {
  assert.equal(pointOf("l01-over-wall.json")?.line, 1);
  assert.equal(pointOf("l05-no-turn.json")?.line, 2);
});

// 보스방(1-20)은 카드가 막힌 줄을 앞세우고(「마지막으로 막힌 곳은 5번째 줄」) 힌트도 같은 줄을 짚는다. 1층 쉬운 안내처럼 앞줄(3번째 줄)로 옮기지 않는다.
test("1-20 보스방: 모퉁이 앞에서 멈춰 벽을 밀면 힌트는 처음 막힌 줄(5번째)을 짚는다", () => {
  const f = JSON.parse(readFileSync(new URL("../fixtures/boss-fail/corner-short-steps.json", import.meta.url), "utf8")) as Fixture;
  const level = JSON.parse(readFileSync(new URL(`../../levels/${f.level}.json`, import.meta.url), "utf8")) as LevelJson;
  assert.equal(pointLine(f.turns, f.source, f.shownStart, f.source.lastIndexOf("}"), level)?.line, 5);
});

// #202 3: 1층 쉬운 안내 단계마다 힌트 1단이 결과 카드가 말하는 줄 가운데 하나를 짚는다(1-3 은 카드가 「1·3번째 줄」인데 힌트가 2번째 줄이었다).
// 기록은 실제 엔진으로 받은 것: 단계마다 처음 코드를 그대로 돌린 start-NNN.json(1–19단계)과 앞선 틀린 코드 기록 전부.
function citedLines(notes: string[]): Set<number> {
  const out = new Set<number>();
  for (const note of notes) for (const m of note.matchAll(/(\d+(?:·\d+)*)번째 줄/g)) for (const n of m[1].split("·")) out.add(Number(n));
  return out;
}
const firstFloorFiles = readdirSync(new URL("../fixtures/first-floor/", import.meta.url)).filter((f) => f.endsWith(".json")).sort();
for (const file of firstFloorFiles) {
  test(`1층 쉬운 안내 ${file}: 힌트 1단이 카드가 말하는 줄을 짚는다`, () => {
    const f = JSON.parse(readFileSync(new URL(`../fixtures/first-floor/${file}`, import.meta.url), "utf8")) as Fixture & { source: string; end: { reason: string; turns: number; message: string | null } };
    const level = JSON.parse(readFileSync(new URL(`../../levels/${f.level}.json`, import.meta.url), "utf8")) as LevelJson;
    const shown = { start: f.shownStart, end: f.source.lastIndexOf("}") };
    const notes = easyNotes(failNotes({ ...f.end, turnList: f.turns as never }, (l) => toEditorLine(l, f.source, shown), level, f.source), f.level);
    const point = pointLine(f.turns, f.source, f.shownStart, shown.end, level);
    const cited = citedLines(notes);
    if (!point) return; // 한 번도 움직이지 않은 판은 짚을 줄이 없고 카드가 실마리를 대신 말한다
    if (cited.size === 0) return; // 카드가 줄을 말하지 않는 끝(예외 따위)은 짚는 줄을 따로 정하지 않는다
    assert.ok(cited.has(point.line), `${file}: 힌트 ${point.line}번째 줄, 카드 ${[...cited].join("·")}번째 줄 — ${notes.join(" / ")}`);
  });
}

test("1-3: 처음 코드(step(0); turn; step(0);)로 실패하면 힌트는 카드가 먼저 말하는 1번째 줄을 짚고, 돌리는 2번째 줄을 짚지 않는다", () => {
  const f = JSON.parse(readFileSync(new URL("../fixtures/first-floor/start-003.json", import.meta.url), "utf8")) as Fixture & { source: string };
  const level = JSON.parse(readFileSync(new URL("../../levels/level-003.json", import.meta.url), "utf8")) as LevelJson;
  assert.equal(pointLine(f.turns, f.source, f.shownStart, f.source.lastIndexOf("}"), level)?.line, 1);
});
