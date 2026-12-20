import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { apiItems } from "../src/app/api-list.ts";
import { cellColumnNotes } from "../src/app/fail-note.ts";
import { hintCards } from "../src/app/hints.ts";
import type { LevelJson } from "../src/app/levels.ts";

// #200 1·2: 5-20·10-20 은 모범 답이 쓰는 명령·값을 화면(명령 목록·힌트·카드)에서 배울 길이 없어 힌트만 따라 푼 리뷰어가 막혔다.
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
  // #204 3: 시작 코드 주석·힌트·엔진이 문을 같은 이름("첫째 문")으로 부른다 — 「첫째, 둘째, 셋째」 줄임말은 학생이 한 번 틀린다. 뼈대 맨 위 빈칸은 다른 뼈대처럼 세미콜론 없이 줄마다
  for (const g of level.gates ?? []) assert.ok(level.startCode.includes(`"${g.name}"`), `시작 코드에 "${g.name}" 이 없다`);
  assert.doesNotMatch(level.startCode, /첫째,|둘째,/);
  assert.match(code, /^▮\n▮\n\npublic void act/, "뼈대 맨 위는 세미콜론 없는 빈칸 줄");
});

// #202 2: 5-20 뼈대의 `getX() < ▮`·`getX() == ▮` 를 채울 가로 번호는 결과 카드가 말한다(지도에는 칸 번호가 없다). 뼈대에는 모범 답의 상수를 박지 않는다.
test("5-20: 뼈대에 모범 답의 상수(문 앞 칸·출구 칸·주기·쉬는 턴)가 없다", () => {
  const code = hintCards(levelOf(100), 3, null).find((c) => c.step === "skeleton")?.code ?? "";
  const solution = file(100, ".solution.java");
  for (const m of solution.matchAll(/getX\(\)\s*(?:<|==)\s*(\d+)|%\s*(\d+)|rest\((\d+)\)/g)) {
    const v = m[1] ?? m[2] ?? m[3];
    assert.doesNotMatch(code, new RegExp(String.raw`(?:getX\(\)\s*(?:<|==)|%|rest\()\s*${v}\b`), `뼈대에 모범 답의 상수 ${v} 가 있다`);
  }
  assert.doesNotMatch(code, /\b(10|16|11)\b/);
  assert.doesNotMatch(code, /% *\d/);
});

test("5-20: 못 푼 판의 결과 카드가 문·출구 칸의 가로 번호를 말하고, 푼 판·getX 가 없는 단계에는 말하지 않는다", () => {
  const level = levelOf(100) as LevelJson & { map: string[]; doors: { x: number }[] };
  const solution = file(100, ".solution.java");
  const door = /getX\(\) == (\d+)/.exec(solution)![1];
  const exit = /getX\(\) < (\d+)/.exec(solution)![1];
  for (const reason of ["failed", "timeout"]) {
    const said = cellColumnNotes(level, reason).join("\n");
    assert.match(said, new RegExp(`문은 ${level.doors[0].x}번 칸`));
    assert.match(said, new RegExp(`출구는 ${exit}번 칸`));
    assert.equal(Number(door) + 1, level.doors[0].x, "모범 답의 문 앞 칸은 문 바로 앞이다 — 학생이 번호에서 한 칸 앞을 셈한다");
  }
  assert.deepEqual(cellColumnNotes(level, "escaped"), []);
  assert.deepEqual(cellColumnNotes(level, "exception"), []);
  assert.deepEqual(cellColumnNotes({ ...level, api: ["hero.step()"] }, "failed"), []);
});

// #204 1: 가로 번호 줄은 5-20 에만 붙고, 변형 판마다 문·출구 칸이 다른 단계에서는 기본 판 값을 박게 이끌지 않도록 말하지 않는다.
test("가로 번호 줄: getX 를 쓰는 다른 단계(81–200)에는 없고, 변형 판의 문·출구 칸이 다르면 말하지 않는다", () => {
  const withRule = JSON.parse(file(100, ".json")) as LevelJson;
  assert.equal(withRule.columnNote, true, "5-20 만 단계 JSON 에서 켠다");
  const turned: string[] = [];
  for (let n = 1; n <= 200; n++) {
    const id = String(n).padStart(3, "0");
    const level = JSON.parse(readFileSync(new URL(`../../levels/level-${id}.json`, import.meta.url), "utf8")) as LevelJson;
    if (level.columnNote) turned.push(id);
    else assert.deepEqual(cellColumnNotes(level, "failed"), [], `${id} 카드에 가로 번호 줄이 없다`);
  }
  assert.deepEqual(turned, ["100"]);
  // 변형 판의 출구 칸이 다르면(089·101 꼴) 켜 놓아도 말하지 않는다
  const base = JSON.parse(file(100, ".json")) as LevelJson & { map: string[] };
  const moved = { ...base, variants: [{ name: "다른 판", map: base.map.map((r) => (r.includes("E") ? `${r.slice(0, 15)}E.#` : r)) }] };
  assert.notEqual(moved.variants[0].map[2].indexOf("E"), base.map[2].indexOf("E"), "시험 자료의 출구가 옮겨졌다");
  assert.deepEqual(cellColumnNotes(moved as never, "failed"), []);
  const movedDoor = { ...base, doors: [{ x: 11, y: 2, open: 2, closed: 3 }], variants: [{ name: "문 옮김", map: base.map, doors: [{ x: 9, y: 2, open: 2, closed: 3 }] }] };
  assert.deepEqual(cellColumnNotes(movedDoor as never, "failed"), []);
});
