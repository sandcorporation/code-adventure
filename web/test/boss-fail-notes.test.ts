import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { deadEndNote, failNotes, readsTime } from "../src/app/fail-note.ts";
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

function notesOf(name: string, withSource = false): string[] {
  const f = load(name);
  const full = f.source;
  const shown = { start: f.shownStart, end: full.lastIndexOf("}") };
  return failNotes({ ...f.end, turnList: f.turns }, (l) => toEditorLine(l, full, shown), levelOf(f.level), withSource ? full : undefined);
}
function pointOf(name: string) {
  const f = load(name);
  return pointLine(f.turns, f.source, f.shownStart, f.source.lastIndexOf("}"));
}

test("1-20: 모퉁이 한 칸 앞에서 멈춰 벽을 세 번 밀면 막힌 곳은 처음 막힌 5번째 줄이다(뒤의 7번째 줄이 아니다)", () => {
  const notes = notesOf("corner-short-steps");
  assert.equal(notes[0], "벽에 3번 막혔어요 · 마지막으로 막힌 곳은 5번째 줄");
  assert.ok(notes.some((n) => /막히기 전에 마지막으로 걸어간 곳은 3번째 줄/.test(n)), notes.join(" / "));
  assert.equal(pointOf("corner-short-steps")?.line, 5, "힌트도 같은 줄을 짚는다");
});

test("1-20: step(10) 하나로 열 번 막혀도 그 줄(5번째)을 짚고 모퉁이 앞 줄도 알려 준다", () => {
  const notes = notesOf("corner-short-loop");
  assert.equal(notes[0], "벽에 10번 막혔어요 · 마지막으로 막힌 곳은 5번째 줄");
  assert.ok(notes.some((n) => /^막히기 전에 .*3번째 줄/.test(n)), notes.join(" / "));
  assert.equal(pointOf("corner-short-loop")?.line, 5);
});

test("1-20: rest 값이 다르면 문장이 다르고, 문장의 기준은 지금 코드의 쉬는 값과 문 주기다(rest(1)·rest(2)·rest(5))", () => {
  const all = ["rest1", "rest2", "rest5"].map((n) => notesOf(n)[0]);
  assert.equal(new Set(all).size, 3, all.join("\n"));
  // 문장은 「일찍/늦게 닿으면」의 기준이 아니라 코드의 쉬는 값(지금 N턴)과 문이 열리고 닫히는 주기로 말한다
  ["1", "2", "5"].forEach((n, i) => {
    assert.match(all[i], new RegExp(`^6번째 줄 · .* · 문은 4턴 열리고 2턴 닫혀요 · 쉬는 줄\\(5번째 줄\\)은 지금 ${n}턴이에요 · `), all[i]);
    assert.doesNotMatch(all[i], /일찍 닿|늦게 닿/, all[i]);
  });
});

test("1-20: 문에 끼어 끝났으면 끝낸 원인(문)이 앞서고 벽 막힘은 지나간 일로 뒤에 붙는다", () => {
  const notes = notesOf("rest1");
  assert.match(notes[0], /^6번째 줄 · 문이 닫히는 순간/);
  assert.ok(!notes.some((n) => /^벽에/.test(n)), `문에 막힌 걸 벽이라 부르지 않는다: ${notes.join(" / ")}`);
  assert.ok(notes.includes("그 전에 닫힌 문에 1번 막히기도 했어요"), notes.join(" / "));
  assert.match(notes[1], /^이 판에는 문·함정·몬스터가 모두 4개라 하나를 맞춰도 다음 것에 걸릴 수 있어요$/, "한 문을 맞추면 다음 문이 걸리는 판이라고 말한다");
});

test("1-20: 바꿀 값은 기록을 다시 돌려 그 쉬기 줄 하나만 고쳤을 때 실제로 지나가는 값만 말한다", () => {
  // rest(2) 는 줄이면 앞 문에 막혀서 줄이는 쪽은 말하지 않고, rest(5) 는 줄이는 쪽도 말한다
  assert.doesNotMatch(notesOf("rest2")[0], /줄이/);
  assert.match(notesOf("rest5")[0], /턴으로 줄이/);
});

test("1-20: 문 칸 위에서 쉬다 끼면 「일찍 닿으면」이 아니라 머문 시간을 말한다", () => {
  const [note] = notesOf("door-rest");
  assert.match(note, /^7번째 줄 · 문 칸 위에서 쉬다가 닿은 지 3턴째에 문이 닫혔어요 · 문은 4턴 열리고 2턴 닫혀요 · 2턴까지만 더 머물면 지나가요$/);
  assert.doesNotMatch(note, /일찍 닿/);
});

test("1-20: 문 칸 위에서 몸을 돌리다 끼면 그렇게 말한다", () => {
  assert.match(notesOf("door-turn")[0], /^9번째 줄 · 문 칸 위에서 몸을 돌리다가 닿은 지/);
});

test("5-20: 문·함정·몬스터 실마리는 그 줄과 지금 쉬는 값·주기를 말하고 정답 명령은 주지 않는다", () => {
  const door = notesOf("b5-rest3")[0];
  const trap = notesOf("b5-rest4")[0];
  const monster = notesOf("b5-rest5").find((n) => /마주친/.test(n)) ?? "";
  assert.match(door, /^8번째 줄 · 문이 닫히는 순간 문 칸에 서 있었어요 · 문은 2턴 열리고 3턴 닫혀요 · 쉬는 줄\(7번째 줄\)은 지금 3턴이에요 · /, door);
  assert.match(trap, /^8번째 줄 · 함정이 켜지는 순간 함정 칸에 서 있었어요 · 함정은 1턴 켜지고 2턴 꺼져요 · 쉬는 줄\(7번째 줄\)은 지금 4턴이에요 · /, trap);
  assert.match(monster, /^8번째 줄 · 몬스터와 마주친 줄이에요 · 몬스터는 4턴마다 같은 자리로 돌아와요 · 쉬는 줄\(7번째 줄\)은 지금 5턴이에요 · /, monster);
  for (const n of [door, trap, monster, ...notesOf("rest1"), ...notesOf("door-rest")]) assert.doesNotMatch(n, /rest\(|step\(|turn[A-Z(]|Direction|정답/, n);
});

test("5-20: 말한 값(줄이는 쪽·늘리는 쪽)으로 쉬기 줄 하나만 고쳐 실제 엔진에서 다시 돌리면 그 장애물은 지나고, 막히는 곳은 다음 장애물이다", () => {
  // fixtures/boss-fail/b5-fix-*.json: rest(3)→2·12(문), rest(4)→3·5(함정), rest(5)→3·6(몬스터)
  const hitOf = (name: string) => (load(name).turns.at(-1)?.changes.find((c) => c.type === "collision") as { id?: string } | undefined)?.id;
  const said = [["b5-rest3", "d1"], ["b5-rest4", "t1"], ["b5-rest5", "m1"]] as const;
  for (const [from, id] of said) assert.equal(hitOf(from), id, `${from}: 처음에 걸린 곳`);
  const door = notesOf("b5-rest3")[0];
  assert.match(door, /2턴으로 줄이거나 12턴으로 늘리면/);
  assert.match(notesOf("b5-rest4")[0], /3턴으로 줄이거나 5턴으로 늘리면/);
  assert.match(notesOf("b5-rest5").find((n) => /마주친/.test(n)) ?? "", /3턴으로 줄이거나 6턴으로 늘리면/);
  for (const [name, id] of [["b5-fix-door-below", "d1"], ["b5-fix-door-above", "d1"], ["b5-fix-trap-below", "t1"], ["b5-fix-trap-above", "t1"], ["b5-fix-monster-below", "m1"], ["b5-fix-monster-above", "m1"]] as const) {
    assert.notEqual(hitOf(name), id, `${name}: 말한 값으로 고쳐도 ${id} 에 또 걸렸다`);
  }
  // 하나를 맞추면 다음 것에 걸릴 수 있다고 미리 말한다(rest 값을 이리저리 되돌리게 되는 까닭)
  assert.ok(notesOf("b5-rest4").some((n) => /하나를 맞춰도 다음 것에 걸릴 수 있어요/.test(n)));
});

// #199 4: 5-20 에서 함정 앞 rest(1)→2·rest(2)→1·3·rest(4)→3·5 로 말했는데 어느 값도 그 함정을 못 지났다.
// 코드가 getTurn·isTrapAhead 처럼 때에 따라 달라지는 값을 읽으면 쉬는 값을 바꿨을 때 되풀이 횟수가 달라져 기록을 시간만 바꿔 돌린 말이 안 맞는다.
// 그런 코드는 숫자를 말하지 않고(틀린 값을 주느니 안 준다) 쉬는 곳을 옮겨 보라고만 한다. fixtures/boss-fail/b5-loop-sensor-rest*.json 은 실제 엔진 기록(코드: 같은 줄 하나가 함정 앞·문 앞에서 getTurn 으로 기다린다).
test("5-20: 때를 읽는 반복 코드는 쉬는 값을 숫자로 말하지 않고 쉬는 곳을 옮겨 보라고 한다", () => {
  for (const name of ["b5-loop-sensor-rest1", "b5-loop-sensor-rest2", "b5-loop-sensor-rest5"]) {
    const notes = notesOf(name, true);
    const all = notes.join(" / ");
    assert.match(all, /함정이 켜지는 순간 함정 칸에 서 있었어요/, all);
    assert.doesNotMatch(all, /\d+턴으로 (줄이|늘리)|쉬지 않으면|쉬지 않거나/, `${name}: 틀릴 수 있는 숫자를 말했다 — ${all}`);
    assert.match(all, /쉬는 곳을 옮겨 보세요/, all);
  }
});

test("5-20: 때를 읽지 않는 곧은 코드는 말한 값 그대로 말한다(위 시험의 숫자는 이 줄의 코드와 다른 코드의 것이다)", () => {
  assert.match(notesOf("b5-rest4", true)[0], /3턴으로 줄이거나 5턴으로 늘리면/);
});

// #199 5: 10-20 에서 보스가 외친 주문만 외치면 둘째·셋째 문이 안 열린다. 카드가 그것과 주문 이름을 아는 길을 말한다.
test("10-20: 문을 못 여는 주문을 외치면 「맞지 않는 주문」이라 말하고 주문서·getSpell 길을 알려 준다", () => {
  const notes = notesOf("b10-cast-boss-spell", true);
  const first = notes[0];
  assert.match(first, /문 앞에서 맞지 않는 주문을 외웠어요/, notes.join(" / "));
  assert.match(first, /마지막은 \d+번째 줄이에요/, first);
  assert.match(first, /hero\.getSpellBook\(\)/, first);
  assert.match(first, /hero\.getSpell\(\)/, first);
  // #204 2: 주문 이름과 문 이름을 헷갈리지 않게 getSpell 이 돌려주는 것을 한 줄에 말한다
  assert.match(first, /hero\.getSpell\(\) 은 보스가 외친 주문의 이름이고 문 이름이 아니에요/, first);
  // 주문 이름을 직접 알려 주지는 않는다
  assert.doesNotMatch(notes.join(" "), /얼음|안개|불꽃|번개/);
});

// #199 6: 6-20 에서 턴 한도(75)로 졌을 때 막다른 길에 몇 번 들어갔고 어느 칸인지(지도 열·행)를 말한다.
test("6-20: 턴 한도로 질 때 막다른 길에 들어간 횟수와 자리를 말한다", () => {
  const notes = notesOf("b6-dead-ends", true);
  const dead = notes.find((n) => n.startsWith("막다른 길에 "));
  assert.ok(dead, notes.join(" / "));
  // #210 6: 자리마다 그 갈래로 들어가게 한 줄(갈림길 칸을 떠난 걸음의 줄)도 말한다 — 이 코드는 걷는 줄 하나(6번째 줄)가 모든 갈래로 들어갔다
  assert.match(dead, /^막다른 길에 3번 들어갔어요 · 3열 6행\(6번째 줄\) · 9열 10행\(6번째 줄\) · 15열 14행\(6번째 줄\)$/, dead);
  assert.ok(notes.some((n) => /가장 턴을 많이 쓴 곳은/.test(n)), notes.join(" / "));
});

test("6-20: 막다른 길 문장이 그 갈래로 들어가게 한 줄 번호를 말하고, 답(몇 칸·어느 쪽)은 말하지 않는다", () => {
  const notes = notesOf("b6-straight-dead-end", true);
  const dead = notes.find((n) => n.startsWith("막다른 길에 "));
  // 갈림길(7열 6행)을 떠나 서쪽 곁길로 들어선 걸음은 9번째 줄 hero.step(5) 이다
  assert.equal(dead, "막다른 길에 1번 들어갔어요 · 3열 6행(9번째 줄)", notes.join(" / "));
  assert.doesNotMatch(dead as string, /hero\.|Direction|돌|꺾|칸을/, dead);
});

test("막다른 길 문장은 시작·출구·보물 칸과 들어가지 않은 판에는 나오지 않는다", () => {
  const level = levelOf("level-120");
  assert.equal(deadEndNote([], level), null);
  // 시작 칸(S, 1열 2행)은 이웃 길이 하나뿐이지만 막다른 길로 세지 않는다
  assert.equal(deadEndNote([{ n: 1, line: 1, action: "step", hero: { x: 1, y: 1 }, changes: [] }], level), null);
});

// #200 3: 엔진은 앞 칸이 닫힌 공방 문이 아니면 아무 변화 없이 한 턴만 쓴다. 그런 외침을 「맞지 않는 주문」으로 세면
// 문을 다 열고 다른 까닭으로 진 학생에게도 카드 첫 줄로 나온다.
test("10-20: 문 앞이 아닌 곳에서 외친 주문은 「맞지 않는 주문」으로 세지 않는다", () => {
  const f = load("b10-cast-boss-spell");
  const level = levelOf(f.level);
  const gates = (level as unknown as { gates: { name: string; x: number; y: number }[] }).gates;
  const run = (turns: Fixture["turns"]) => {
    const full = f.source;
    return failNotes({ ...f.end, turnList: turns }, (l) => toEditorLine(l, full, { start: f.shownStart, end: full.lastIndexOf("}") }), level, full);
  };
  const countOf = (notes: string[]) => notes.find((n) => n.startsWith("문 앞에서 맞지 않는 주문을 외웠어요"));
  // 기록: 첫째 문을 연 외침(n 12), 둘째 문 앞(17,5 아래를 봄)의 틀린 외침(n 35), 문이 아닌 곳을 본 외침(n 46)
  const first = f.turns.find((t) => t.n === 12)!.hero;
  const second = f.turns.find((t) => t.n === 35)!.hero as { x: number; y: number; dir?: string };
  assert.deepEqual([first.x + 1, first.y], [gates[0].x, gates[0].y]);
  assert.deepEqual([second.x, second.y + 1], [gates[1].x, gates[1].y]);
  const base = run(f.turns);
  assert.ok(countOf(base), base.join(" / "));
  assert.doesNotMatch(countOf(base)!, /안 열린 외침이/, "문 앞이 아닌 외침(n 46)은 세지 않아 한 번뿐이다");
  // 둘째 문 앞의 외침도 문이 없는 쪽을 보게 바꾸면 세는 외침이 하나도 없다
  const none = f.turns.map((t) => (t.n === 35 ? { ...t, hero: { ...t.hero, dir: "W" } } : t));
  assert.equal(countOf(run(none)), undefined, run(none).join(" / "));
  // 이미 연 첫째 문을 또 보고 외쳐도 세지 않는다
  const again = f.turns.map((t) => (t.n === 35 ? { ...t, hero: { x: first.x, y: first.y, dir: "E" } } : t));
  assert.equal(countOf(run(again)), undefined, run(again).join(" / "));
});

// #200 4: readsTime 주석은 막힘·몬스터 이벤트와 훑어보기를 읽는 코드도 때에 따라 달라진다고 하는데 정규식에 빠져 있었다.
test("때를 읽는 코드: 막힘 이벤트·훑어보기도 때를 읽는 것으로 본다", () => {
  for (const code of ["public void onBlocked() { hero.rest(2); }", "if (hero.scan().length > 0) { hero.rest(2); }", "if (!hero.scanList().isEmpty()) {}", "hero.scanMap();", "void onEnemySeen(Enemy e) {}", "if (hero.getTurn() % 5 == 0) {}"]) {
    assert.equal(readsTime(code), true, code);
  }
  assert.equal(readsTime("hero.step(3);\nhero.rest(2);"), false);
});

// #200 2: 10-20 에서 Opener 를 비워 두면 카드가 「출구에 닿기 전에 코드가 끝났다 · 마지막으로 실행한 줄」뿐이라 어떤 명령으로 문을 여는지 알 길이 없었다.
// fixtures/boss-fail/b10-no-cast.json 은 실제 엔진 기록(코드: Opener.act 가 비어 있다).
test("10-20: 닫힌 공방 문 앞까지 갔는데 주문을 한 번도 안 외쳤으면 hero.cast 와 주문서 길을 말한다", () => {
  const notes = notesOf("b10-no-cast", true);
  const first = notes[0];
  assert.match(first, /^닫힌 공방 문 앞까지 갔지만 그 문 앞에서 주문을 외친 적이 없어요/, notes.join(" / "));
  for (const word of ["hero.cast(주문)", "hero.getSpellBook()", "hero.getSpell()"]) assert.ok(first.includes(word), `${word}: ${first}`);
  // 주문 이름은 알려 주지 않는다
  assert.doesNotMatch(notes.join(" "), /얼음|안개|불꽃|번개/);
});
