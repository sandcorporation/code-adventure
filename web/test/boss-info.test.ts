import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { apiItems } from "../src/app/api-list.ts";
import { hintCards } from "../src/app/hints.ts";
import type { LevelJson } from "../src/app/levels.ts";

// 리뷰 18바퀴(#200 1·2): 5-20·10-20 은 모범 답이 쓰는 명령·값을 화면(명령 목록·힌트·카드)에서 배울 길이 없어 힌트만 따라 푼 리뷰어가 막혔다.
// 모범 답의 `hero.` 명령은 모두 명령 목록에 있고, 목록에 안 뜨는 형(Map·String)의 메서드는 힌트 뼈대나 시작 코드가 보여 준다.
const file = (n: number, suffix: string) => readFileSync(new URL(`../../levels/level-${n}${suffix}`, import.meta.url), "utf8");
const levelOf = (n: number) => JSON.parse(file(n, ".json")) as LevelJson & { gates?: { name: string }[]; doors?: unknown[]; startCode: string };

for (const n of [100, 200]) {
  test(`${n === 100 ? "5-20" : "10-20"}: 모범 답이 부르는 hero 명령은 모두 명령 목록에 있다`, () => {
    const level = levelOf(n);
    const list = new Set(apiItems(level.api, level.newApi ?? []).map((i) => i.id));
    const called = new Set([...file(n, ".solution.java").matchAll(/\bhero\.(\w+)\(/g)].map((m) => `hero.${m[1]}`));
    assert.ok(called.size >= 5);
    const missing = [...called].filter((id) => !list.has(id));
    assert.deepEqual(missing, [], `명령 목록에 없는 명령: ${missing.join(", ")}`);
  });
}

test("5-20: 힌트 2단이 문 앞 칸을 가리키는 길(걷는 칸 번호·때)과 쉬는 식을 보이고, 문이 되풀이로 열리고 닫힌다고 말한다", () => {
  const level = levelOf(100);
  const card = hintCards(level, 3, null).find((c) => c.step === "skeleton")!;
  assert.match(card.code ?? "", /hero\.getX\(\) == ▮/, "문 앞 칸을 getX 로 가리키는 자리");
  assert.match(card.code ?? "", /wait = true;/);
  assert.match(card.code ?? "", /hero\.rest\(▮\)/);
  assert.match(level.hints?.read ?? "", /몇 턴 열렸다 몇 턴 닫히기를 되풀이/);
  // 모범 답이 그 칸을 가리키는 식(getX 와 getTurn)은 둘 다 명령 목록에 있다
  const list = apiItems(level.api, level.newApi ?? []).map((i) => i.text);
  for (const t of ["hero.getX()", "hero.getTurn()", "hero.isTrapAhead()", "hero.isEnemyAhead()", "hero.getShout()", "hero.rest(int n)"]) assert.ok(list.includes(t), t);
});

test("10-20: 힌트가 문 이름·주문서 읽기(keySet·get·equals)·열 때를 보이고 모범 답의 Map·String 메서드를 가린 채 두지 않는다", () => {
  const level = levelOf(200);
  const read = level.hints?.read ?? "";
  for (const g of level.gates ?? []) assert.ok(read.includes(g.name), `read 에 ${g.name} 이 없다`);
  const code = hintCards(level, 3, null).find((c) => c.step === "skeleton")?.code ?? "";
  const screen = `${code}\n${level.startCode}`;
  const solution = file(200, ".solution.java");
  for (const m of ["keySet", "get", "equals"]) {
    assert.match(solution, new RegExp(String.raw`\.${m}\(`), `모범 답이 ${m} 을 안 쓴다 — 이 시험을 고쳐야 한다`);
    assert.match(code, new RegExp(String.raw`\.${m}\(`), `힌트 뼈대에 ${m} 이 없다`);
  }
  for (const m of ["getSpellBook", "cast"]) assert.match(screen, new RegExp(String.raw`hero\.${m}\(`), `힌트·시작 코드에 hero.${m} 이 없다`);
  // 「지금 몇 번째 문인지」 기억할 자리·늘리는 줄·문 이름은 학생이 채운다 — 뼈대가 모범 답의 Opener 를 그대로 주지 않는다(#202 1)
  assert.doesNotMatch(code, /next/);
  assert.doesNotMatch(code, /\+\+/);
  assert.doesNotMatch(code, /gates/);
  assert.doesNotMatch(code, /int\s+\w+\s*=\s*0/);
  assert.doesNotMatch(code, /String\[\]/);
  for (const g of level.gates ?? []) assert.ok(!code.includes(g.name), `뼈대에 문 이름 ${g.name} 이 있다`);
  assert.ok((code.match(/▮/g) ?? []).length >= 4, "기억할 자리·열 때·문 이름·늘리기가 빈칸이다");
});
