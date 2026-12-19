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
