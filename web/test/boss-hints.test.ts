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

// #198 4: 2단 `read` 는 판 모양·판마다 다른 점만 말한다(docs/level-format.md 「힌트 단계」). 풀이 순서·메서드·변수 이름은 뼈대(3단)의 몫이다.
// 있는지만 보던 시험을 넓혀, 그 층의 시작 코드와 모범 답이 만든 메서드·변수·클래스 이름이 `read` 에 나오면 빨갛다.
const levelFile = (n: number, suffix: string) => readFileSync(new URL(`../../levels/level-${String(n).padStart(3, "0")}${suffix}`, import.meta.url), "utf8");
const API_NAMES = new Set(["hero", "run", "args", "act", "onBlocked", "onEnemySeen", "onTreasure", "Solution"]);
const TYPE = String.raw`(?:int|long|double|boolean|char|String|[A-Z]\w*(?:<[^<>]*(?:<[^<>]*>)?[^<>]*>)?)(?:\[\])?`;

/** 소스에서 학생이 지은 메서드·변수·클래스 이름(두 글자 이상). */
export function declaredNames(source: string): string[] {
  const names = new Set<string>();
  for (const m of source.matchAll(new RegExp(String.raw`\b(?:void|${TYPE})\s+(\w+)\s*\(`, "g"))) names.add(m[1]);
  for (const m of source.matchAll(new RegExp(String.raw`\b${TYPE}\s+(\w+)\s*(?:=|;|,|:|\))`, "g"))) names.add(m[1]);
  for (const m of source.matchAll(/\b(?:class|interface)\s+(\w+)/g)) names.add(m[1]);
  return [...names].filter((x) => x.length >= 2 && !API_NAMES.has(x) && !/^(?:if|else|for|while|return|new|class|void|int|boolean|String|true|false|null)$/.test(x));
}

const hasWord = (text: string, word: string) => new RegExp(String.raw`(?<![A-Za-z0-9_])${word}(?![A-Za-z0-9_])`).test(text);

test("declaredNames: 모범 답·시작 코드에서 메서드·변수·클래스 이름을 뽑는다", () => {
  const names = declaredNames(levelFile(120, ".solution.java"));
  for (const n of ["pause", "safeStep", "safeWalk", "bend"]) assert.ok(names.includes(n), `${n} 을 못 뽑았다: ${names.join(",")}`);
  const names160 = declaredNames(levelFile(160, ".solution.java"));
  for (const n of ["xs", "ys", "order", "goX", "goY", "walk", "face"]) assert.ok(names160.includes(n), `${n} 을 못 뽑았다: ${names160.join(",")}`);
  assert.ok(declaredNames(levelFile(200, ".solution.java")).includes("Opener"));
});

for (let n = 60; n <= 200; n += 20) {
  test(`${n / 20}-20 보스 힌트 2단 read 는 풀이 순서도 시작 코드·모범 답의 메서드·변수 이름도 말하지 않는다`, () => {
    const read = bossLevel(n).hints?.read ?? "";
    const names = [...new Set([...declaredNames(levelFile(n, ".solution.java")), ...declaredNames(String(bossLevel(n).startCode ?? ""))])];
    const leaked = names.filter((x) => hasWord(read, x));
    assert.deepEqual(leaked, [], `read 에 풀이 이름이 있다: ${leaked.join(", ")} — ${read}`);
    assert.ok(!/[→⇒]|->/.test(read), `read 에 풀이 순서 화살표가 있다: ${read}`);
    // 판 모양을 말하는 글에는 코드 낱말(return·foreach·변수 이름)이 없다
    assert.deepEqual(read.match(/[A-Za-z]{2,}/g) ?? [], [], `read 에 영문 낱말이 있다: ${read}`);
    // 옛 1단 풀이 글은 「~한다.」 로 풀이를 차례로 적었다. 판을 말하는 글은 「~요.」 로 끝난다
    assert.ok(!/다\.(?:\s|$)/.test(read), `read 가 풀이를 「~한다.」 로 적었다: ${read}`);
  });
}
