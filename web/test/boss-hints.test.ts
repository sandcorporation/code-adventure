import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { hintCards } from "../src/app/hints.ts";
import type { LevelJson } from "../src/app/levels.ts";

// 3–10층 보스방 힌트는 「개념 이름 → 판 읽는 법 → 뼈대」 순으로 한 걸음씩 내려간다(#197 3·4).
// 1단은 개념 이름만이다 — 9-20 의 「오른쪽으로 돌고, 거기도 막혀 있으면 …」는 답에 너무 가까웠다.
const NAMES: Record<string, string> = { if: "if", while: "while", variable: "변수", method: "메서드", return: "반환값", array: "배열·리스트", event: "이벤트 메서드", class: "클래스" };
const bossLevel = (n: number) => JSON.parse(readFileSync(new URL(`../../levels/level-${String(n).padStart(3, "0")}.json`, import.meta.url), "utf8")) as LevelJson & { bossConcept: string };

for (let n = 60; n <= 200; n += 20) {
  const level = bossLevel(n);
  const floor = n / 20;
  test(`${floor}-20 보스 힌트: 1단은 개념 이름만, 2단은 판 읽는 법 뒤에 뼈대`, () => {
    assert.equal(level.hints?.line, `이 방의 개념: ${NAMES[level.bossConcept]}`);
    assert.ok(level.hints?.read, "판 읽는 법이 있다");
    assert.ok(level.hints?.skeleton?.includes("▮"), "뼈대에 빈칸이 있다");
    const cards = hintCards(level, 3, null);
    assert.equal(cards[0].body, level.hints?.line);
    assert.equal(cards[1].body, level.hints?.read);
    assert.equal(cards[1].code, level.hints?.skeleton);
    assert.match(cards[1].title, /판 읽는 법/);
    // 1단을 열었을 때는 판 읽는 법·뼈대가 아직 잠겨 있다
    const first = hintCards(level, 1, null);
    assert.deepEqual(first.map((c) => c.locked), [false, true, true]);
  });
}
