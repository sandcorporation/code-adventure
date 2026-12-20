import assert from "node:assert/strict";
import { test } from "node:test";
import { easyNotes, failNotes, isFirstFloor } from "../src/app/fail-note.ts";
import { buildResult, endSentence } from "../src/app/result.ts";
import type { LevelJson } from "../src/app/levels.ts";

const turn = (line: number, ...types: string[]) => ({ line, changes: types.map((type) => ({ type })) });
const failed = (turns: ReturnType<typeof turn>[], message = "출구에 닿기 전에 코드가 끝났다") => ({ reason: "failed", turns: turns.length, message, turnList: turns });
const same = (n: number) => n; // 편집기 줄 = 전체 줄

test("벽에 막힌 걸음이 있으면 몇 번이고 마지막이 어느 줄인지 알린다", () => {
  const notes = failNotes(failed([turn(3, "move"), turn(4, "blocked"), turn(4, "blocked"), turn(6, "move")]), same);
  assert.deepEqual(notes, [
    "벽에 2번 막혔어요 · 마지막으로 막힌 곳은 4번째 줄",
    "그 줄의 걸음 2번이 모두 벽에 막혀 걷지 못했어요",
    "막히기 전에 마지막으로 걸어간 곳은 3번째 줄 · 거기서 몇 칸을 걸었는지, 길이 이어진 쪽을 보고 있는지 보세요",
    // 끝 걸음이 막히지 않고 끝났으니(앞서 막힌 일이 있어도) 출구까지 더 가야 한다
    "마지막으로 실행한 줄은 6번째 줄이에요 · 출구까지 더 가야 해요",
  ]);
});

test("막힘 없이 끝나면 마지막 실행 줄만 말한다", () => {
  assert.deepEqual(failNotes(failed([turn(3, "move"), turn(5, "turn")]), same), ["마지막으로 실행한 줄은 5번째 줄이에요 · 출구까지 더 가야 해요"]);
});

test("한 번도 움직이지 않았으면 그렇게 말한다", () => {
  assert.deepEqual(failNotes(failed([]), same), ["모험가가 한 번도 움직이지 않았어요 · hero.step() 같은 명령이 실행됐는지 보세요"]);
});

test("편집기에 안 보이는 줄은 줄 번호를 빼고 말한다", () => {
  const notes = failNotes(failed([turn(2, "blocked")]), () => -1);
  assert.deepEqual(notes, ["벽에 1번 막혔어요"]);
});

test("실행 시간 초과는 끝나지 않는 반복을 의심하게 한다", () => {
  for (const message of ["너무 오래 걸렸다 (실행 시간 2000ms 초과)", "실행이 5000ms 안에 끝나지 않았다"]) {
    const notes = failNotes({ reason: "timeout", turns: 0, message, turnList: [] }, same);
    assert.match(notes[0], /끝나지 않는 반복/);
    assert.match(notes[0], /while \(true\)/);
  }
});

test("턴 한도 초과는 같은 걸음을 되풀이하는지 보게 한다", () => {
  const notes = failNotes({ reason: "timeout", turns: 72, message: "너무 오래 걸렸다 (턴 한도 72 초과)", turnList: [turn(3, "move"), turn(3, "move")] }, same);
  assert.match(notes[0], /턴 한도\(72\)/);
  assert.match(notes[0], /되풀이/);
});

test("탈출하면 알림이 없고, 결과 화면은 알림을 문구 아래에 붙인다", () => {
  assert.deepEqual(failNotes({ reason: "escaped", turns: 3, message: null, turnList: [turn(1, "move")] }, same), []);
  const level = { id: "level-001", title: "t", startCode: "", visible: "run", api: [] } as LevelJson;
  const r = buildResult(level, { stars: { escape: "missed", treasure: "missed", code: "missed" }, end: { reason: "failed", turns: 1, message: "출구에 닿기 전에 코드가 끝났다" } }, ["벽에 1번 막혔어요"]);
  assert.deepEqual(r.rows.map((x) => [x.kind, x.text]).slice(0, 2), [["note", "출구에 닿기 전에 코드가 끝났다"], ["note", "벽에 1번 막혔어요"]]);
});

// 1-9(긴 복도) 모범은 step(10)·왼쪽·step(4)·오른쪽·step(4). 세 번째 줄을 step(3) 으로 쓰면 다섯 번째 줄에서 벽에 막힌다.
const walk = (line: number, n: number) => Array.from({ length: n }, () => turn(line, "move"));
const bump = (line: number, n: number) => Array.from({ length: n }, () => turn(line, "blocked"));

test("1-9: 막힌 줄은 막힌 명령의 줄이고, 그 앞에서 마지막으로 걸어간 줄도 알려 준다", () => {
  const run = [...walk(1, 10), turn(2, "turn"), ...walk(3, 3), turn(4, "turn"), ...bump(5, 4)];
  const notes = failNotes(failed(run), same);
  assert.equal(notes[0], "벽에 4번 막혔어요 · 마지막으로 막힌 곳은 5번째 줄");
  const before = notes.find((n) => /^막히기 전에/.test(n)) ?? "";
  assert.match(before, /3번째 줄/);
  assert.match(before, /걸어/);
  assert.ok(!notes.join("").includes("정답"));
});

test("막힌 줄에서 바로 걸어 온 막힘(같은 줄)에는 앞선 줄 안내를 붙이지 않는다", () => {
  const notes = failNotes(failed([...walk(3, 2), ...bump(3, 1)]), same);
  assert.equal(notes.filter((n) => /걸어/.test(n)).length, 0);
});

test("몬스터와 부딪히면 몬스터라고 말하고 기다리면 지나간다는 실마리만 준다", () => {
  const run = [...bump(5, 12), turn(8, "move", "collision")];
  const notes = failNotes(failed(run, "몬스터와 부딪혔다"), same);
  const monster = notes.find((n) => /몬스터/.test(n));
  assert.ok(monster, "몬스터 줄이 있다");
  assert.match(monster, /기다리/);
  assert.ok(!/벽/.test(monster), "몬스터를 벽이라 부르지 않는다");
  assert.ok(!/rest|step|turn/.test(monster), "명령을 알려 주지 않는다");
  assert.ok(notes.some((n) => /벽에 12번/.test(n)), "벽 막힘은 따로 센다");
});

test("몬스터가 아닌 끝(함정·문)에는 몬스터 줄을 붙이지 않는다", () => {
  const notes = failNotes(failed([turn(2, "move", "collision")], "켜진 함정을 밟았다"), same);
  assert.ok(!notes.some((n) => /몬스터/.test(n)));
});

// 보스방 실패(#138): 문·함정·몬스터로 끝난 판은 그 일이 난 줄과 몇 턴 일찍/늦게였는지 실마리를 준다(정답 명령은 주지 않는다).
const at = (x: number, y: number) => ({ x, y });
const step = (n: number, line: number, hero: { x: number; y: number }, ...extra: object[]) => ({ n, line, hero: { ...hero, dir: "E" }, changes: [{ type: "move", from: hero, to: hero }, ...extra] });
const rest = (n: number, line: number, hero: { x: number; y: number }) => ({ n, line, action: "rest", hero: { ...hero, dir: "E" }, changes: [] as object[] });
const crash = (id: string, to: { x: number; y: number }) => ({ type: "collision", id, to });

// 일찍/늦게 값은 기록을 다시 돌려 맞을 때만 말한다(지도가 없거나 기록이 규칙과 안 맞으면 줄과 까닭만). 실제 Trace 로 값까지 보는 시험은 boss-fail-notes.test.ts.
test("문에 끼면 그 줄을 말한다(지도 없이 다시 돌릴 수 없으면 때는 말하지 않는다)", () => {
  const world = { doors: [{ x: 6, y: 5, open: 4, closed: 2 }] };
  const run = [rest(8, 3, at(5, 5)), rest(9, 3, at(5, 5)), step(10, 7, at(6, 5), crash("d1", at(6, 5)))];
  const notes = failNotes(failed(run, "닫히는 문에 끼었다"), same, world);
  const note = notes.find((n) => /문/.test(n));
  assert.ok(note, `문 줄: ${notes.join(" / ")}`);
  assert.match(note, /^7번째 줄 · 문이 닫히는 순간 문 칸에 서 있었어요/);
  assert.ok(!/일찍|늦게/.test(note), "다시 돌릴 수 없으면 값을 지어내지 않는다");
  assert.ok(!/rest|step\(|turn\(/.test(notes.join("")), "명령을 알려 주지 않는다");
});

test("켜진 함정을 밟으면 그 줄을 말한다", () => {
  const world = { traps: [{ x: 4, y: 2, on: 1, off: 2 }] };
  const run = [rest(1, 3, at(3, 2)), rest(2, 4, at(3, 2)), step(3, 5, at(4, 2), crash("t1", at(4, 2)))];
  const note = failNotes(failed(run, "켜진 함정을 밟았다"), same, world).find((n) => /함정/.test(n));
  assert.match(note ?? "", /^5번째 줄 · 함정이 켜지는 순간 함정 칸에 서 있었어요/);
});

test("몬스터와 부딪히면 그 줄을 말한다", () => {
  const world = { monsters: [{ path: [[2, 1], [3, 1], [4, 1], [5, 1]] as [number, number][] }] };
  const run = [rest(3, 2, at(2, 1)), rest(4, 2, at(2, 1)), step(5, 3, at(3, 1), crash("m1", at(3, 1)))];
  const note = failNotes(failed(run, "몬스터와 부딪혔다"), same, world).find((n) => /3번째 줄/.test(n));
  assert.match(note ?? "", /^3번째 줄 · 몬스터와 마주친 줄이에요/);
});

test("세계 정보가 없어도 충돌 줄은 말한다", () => {
  const run = [step(4, 2, at(2, 1)), step(5, 6, at(3, 1), crash("d1", at(3, 1)))];
  const notes = failNotes(failed(run, "닫히는 문에 끼었다"), same);
  assert.ok(notes.some((n) => /6번째 줄/.test(n)), notes.join(" / "));
});

test("1층(보스방 빼고) 실마리는 두 줄까지, 호출·방향·칸 수 같은 말 없이", () => {
  const wall = [
    "벽에 2번 막혔어요 · 마지막으로 막힌 곳은 1번째 줄",
    "그 줄의 걸음 5번 가운데 2번은 벽에 막혀 걷지 못했어요",
    "1번째 줄은 3칸을 걷고 벽에 닿았어요 · 걸으려던 칸 수가 알맞은지 보세요",
  ];
  assert.deepEqual(easyNotes(wall, "level-001"), [wall[0], "1번째 줄은 3칸을 걷고 벽에 닿았어요 · 몇 칸 걸을지 다시 세어 보세요"]);
  assert.deepEqual(easyNotes(["코드에 hero.step 같은 명령이 한 줄도 없어요 · 모험가를 움직이는 명령을 부르는 줄이 있는지 보세요", "모험가가 한 번도 움직이지 않았어요 · hero.step() 같은 명령이 실행됐는지 보세요"], "level-002"), ["걷게 하는 줄이 한 줄도 없어요 · 모험가를 걷게 해 보세요"]);
  const all = easyNotes(["그 방향 앞은 벽이에요 · 길이 이어진 쪽을 보고 있는지 보세요"], "level-005").join("");
  assert.doesNotMatch(all, /호출|방향|칸 수/);
  // 보스방과 2층 이상은 그대로
  assert.deepEqual(easyNotes(wall, "level-020"), wall);
  assert.deepEqual(easyNotes(wall, "level-021"), wall);
  assert.equal(isFirstFloor("level-019"), true);
  assert.equal(isFirstFloor("level-020"), false);
});

// #204 5: 카드 줄 사이를 낭독기가 쉬지 않고 이어 읽어 「3번째 줄 1번째 줄에서 …」 한 문장처럼 들렸다. 줄마다 마침표로 맺는다.
test("카드 줄은 마침표로 맺고, 이미 맺은 줄은 그대로 둔다", () => {
  const lines = ["벽에 1번 막혔어요 · 마지막으로 막힌 곳은 3번째 줄", "1번째 줄에서 2칸 더 걸을 수 있었어요 · 몇 칸 걸을지 다시 세어 보세요"];
  assert.equal(endSentence(lines[0]), "벽에 1번 막혔어요 · 마지막으로 막힌 곳은 3번째 줄.");
  // 낭독기가 보는 글(줄을 이어 붙인 것)에서 「3번째 줄」 과 「1번째 줄」 사이가 끊긴다
  assert.match(lines.map(endSentence).join(" "), /3번째 줄\. 1번째 줄에서 2칸/);
  assert.equal(endSentence("몇 칸 걸을지 다시 세어 보세요."), "몇 칸 걸을지 다시 세어 보세요.");
  assert.equal(endSentence("왜 안 될까요?"), "왜 안 될까요?");
  assert.equal(endSentence(""), "");
});
