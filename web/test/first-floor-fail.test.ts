import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { EASY_MAX_CHARS, easyNotes, failNotes } from "../src/app/fail-note.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";

// 1층 못 푼 코드를 실제 엔진으로 돌려 받은 Trace(web/fixtures/first-floor/*.json, 만드는 길은 scripts/record-fail.ts 머리)를 모두 훑는다(#194 1).
// 5학년이 읽는 안내라 두 줄 이하·한 줄 40자 이하·쉬운 말이어야 하고, 낱말만 바꿔 끼우다 생기는 조사 오류가 없어야 한다.
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: { reason: string; turns: number; message: string | null };
  turns: { n: number; line: number; action: string; hero: { x: number; y: number }; changes: { type?: string }[] }[];
}
const dir = new URL("../fixtures/first-floor/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();

function notesOf(f: Fixture): string[] {
  const shown = { start: f.shownStart, end: f.source.lastIndexOf("}") };
  const level = JSON.parse(readFileSync(new URL(`../../levels/${f.level}.json`, import.meta.url), "utf8"));
  return easyNotes(failNotes({ ...f.end, turnList: f.turns }, (l) => toEditorLine(l, f.source, shown), level, f.source), f.level);
}

/** 어려운 말(5학년이 못 읽는 낱말) */
const HARD = /호출|방향|칸 수|되풀이|한도|걸음 \d|반복문|헛걸음|맴돌|인수|매개|파라미터|예외|Exception/;
/** 받침에 안 맞는 조사: 몇 칸가·걸은 칸는·줄가·턴는 같은 글 */
const BAD_JOSA = /(칸|턴|번|줄|벽|길|값|문)(는|가|를)(?![가-힣])|(몇 칸|보는 쪽|걸은 칸)(가|는|를)|칸 ?수/;

test("기록이 1층 실패 길을 넓게 덮는다(벽·문·함정·몬스터·코드 없음·끝없는 반복·안 돈 조건)", () => {
  assert.ok(files.length >= 18, `${files.length}개`);
  const reasons = new Set(files.map((f) => (JSON.parse(readFileSync(new URL(f, dir), "utf8")) as Fixture).end.reason));
  for (const r of ["failed", "timeout", "exception"]) assert.ok(reasons.has(r), `${r} 기록이 없다`);
});

for (const file of files) {
  test(`1층 실패 안내: ${file} 는 두 줄 이하, 줄마다 ${EASY_MAX_CHARS}자 이하, 쉬운 말`, () => {
    const f = JSON.parse(readFileSync(new URL(file, dir), "utf8")) as Fixture;
    const notes = notesOf(f);
    assert.ok(notes.length >= 1 && notes.length <= 2, `${notes.length}줄: ${notes.join(" / ")}`);
    for (const n of notes) {
      assert.ok(n.length <= EASY_MAX_CHARS + 2, `${n.length}자: ${n}`);
      assert.doesNotMatch(n, HARD, n);
      assert.doesNotMatch(n, BAD_JOSA, `조사 오류: ${n}`);
    }
  });
}

test("옛 안내의 깨진 말(몇 칸가·걸은 칸는)이 어느 기록에도 남지 않는다", () => {
  for (const file of files) {
    const text = notesOf(JSON.parse(readFileSync(new URL(file, dir), "utf8")) as Fixture).join("\n");
    assert.doesNotMatch(text, /몇 칸(가|는|를|에 세어)|걸은 칸는|보는 쪽 앞/, file);
  }
});

// #197 2: 1-5 에서 첫 줄 hero.step(5); 는 맞게 걸었다. 그 뒤 줄이 벽에 막혔을 때 안내가 맞게 걸은 1번째 줄을 고치라고 하면 안 된다.
test("1-5: 맞게 걸은 줄 뒤에서 막혀도 그 줄의 칸 수가 넘쳤다고 하지 않고, 실제 틀린 줄(몸을 돌린 줄)을 가리킨다", () => {
  const wrongTurn = notesOf(JSON.parse(readFileSync(new URL("l05-wrong-turn.json", dir), "utf8")) as Fixture);
  assert.doesNotMatch(wrongTurn.join(" / "), /1번째 줄에서 너무 많이|넘쳤|너무 많이/, wrongTurn.join(" / "));
  // #210 1: 보물 복도 끝은 모범 답이 가는 길이다 — 거기서 틀린 쪽으로 돌아섰으면 「출구와 안 이어져요」가 아니라 돌아선 쪽을 말한다
  assert.doesNotMatch(wrongTurn.join(" / "), /출구와 안 이어져요|이어지지 않아요/, wrongTurn.join(" / "));
  assert.match(wrongTurn.join(" / "), /2번째 줄에서 돌아선 쪽이 길과 맞는지 보세요/, wrongTurn.join(" / "));
  const noTurn = notesOf(JSON.parse(readFileSync(new URL("l05-no-turn.json", dir), "utf8")) as Fixture);
  assert.doesNotMatch(noTurn.join(" / "), /너무 많이|넘쳤/, noTurn.join(" / "));
  assert.match(noTurn.join(" / "), /돌아서는 줄이 있는지 보세요/, noTurn.join(" / "));
});

// #199 2: 앞줄이 모자라 뒷줄이 벽에 닿는 연쇄(1-4 의 3/1/4 · 3/2/5)는 맨 앞에서 길을 벗어난 줄을 짚는다
for (const file of ["l04-chain-314.json", "l04-chain-325.json"]) {
  test(`1-4 연쇄 ${file}: 1번째 줄(3칸만 걸어 모자람)을 짚고, 마지막 줄 5번째 줄을 고치라고 하지 않는다`, () => {
    const notes = notesOf(JSON.parse(readFileSync(new URL(file, dir), "utf8")) as Fixture);
    const text = notes.join(" / ");
    assert.match(text, /1번째 줄에서 1칸 더 걸을 수 있었어요/, text);
    assert.doesNotMatch(text, /5번째 줄은 1칸을 걷고 벽에 닿았어요/, text);
    assert.match(text, /처음 막힌 곳은 3번째 줄/, text);
  });
}

// #208 5: 막힌 칸이 출구 길 위에 있으면 돌아선 쪽이 틀린 것이다 — 옛 문장 그대로
test("출구 길 위에서 틀린 쪽으로 돌아선 기록(1-1)은 「돌아선 쪽이 길과 맞는지」를 그대로 말한다", () => {
  const notes = notesOf(JSON.parse(readFileSync(new URL("l01-wrong-turn.json", dir), "utf8")) as Fixture).join(" / ");
  assert.match(notes, /2번째 줄에서 돌아선 쪽이 길과 맞는지 보세요/, notes);
  assert.doesNotMatch(notes, /이어지지 않아요|안 이어져요/, notes);
});

// #208 5 · #210 1: 열쇠·보물이 없는 막다른 갈래(1-9 의 짧은 곁길)에서 막히면 돌아선 쪽이 아니라 갈래로 들어선 줄을 말한다
test("갈래 문장(1-9 막다른 곁길)은 5학년 말로 두 줄 안에 든다: 갈래로 들어선 줄과 해야 할 일", () => {
  const f = JSON.parse(readFileSync(new URL("l09-spur.json", dir), "utf8")) as Fixture;
  const notes = notesOf(f);
  assert.equal(notes.length, 2, notes.join(" / "));
  assert.doesNotMatch(notes.join(" / "), /돌아선 쪽이 길과 맞는지/, notes.join(" / "));
  assert.equal(notes[1], "3번째 줄에서 간 쪽 길은 출구와 안 이어져요 · 갈림길로 돌아가 보세요");
});
