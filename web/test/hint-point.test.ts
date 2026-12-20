import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { hintCards, pointLine } from "../src/app/hints.ts";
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

test("1-5 몸을 돌린 방향이 틀려 벽에 닿았으면 힌트는 돌린 줄(2번째 줄)을 짚는다", () => {
  assert.equal(pointOf("l05-wrong-turn.json")?.line, 2);
  assert.equal(pointOf("l01-wrong-turn.json")?.line, 2);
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
