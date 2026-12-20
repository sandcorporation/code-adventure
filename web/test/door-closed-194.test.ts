import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { failNotes } from "../src/app/fail-note.ts";
import { missedWorldClues, missedWorldNames, worldLevel, worldNotes, worldRunOf } from "../src/app/world-notes.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import { turnNote } from "../src/app/turn-note.ts";
import type { Trace } from "../src/trace.ts";

// 5-20 처럼 문이 때맞춰 열리고 닫히는 판에서 문 때문에 실패하면 그 까닭을 안내가 말해야 한다(#194 2).
// 기록은 실제 엔진으로 받았다(web/fixtures/door-fail/*.json, 만드는 길은 scripts/record-fail.ts 머리).
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: { reason: string; turns: number; message: string | null };
  turns: any[];
  missedWorlds?: string[];
  missedEscapeWorlds?: string[];
  worldRuns?: any[];
}
const dir = new URL("../fixtures/door-fail/", import.meta.url);
const load = (f: string) => JSON.parse(readFileSync(new URL(f, dir), "utf8")) as Fixture;
const levelOf = (f: Fixture) => JSON.parse(readFileSync(new URL(`../../levels/${f.level}.json`, import.meta.url), "utf8"));
const toLineOf = (f: Fixture) => (l: number) => toEditorLine(l, f.source, { start: f.shownStart, end: f.source.lastIndexOf("}") });
const DOOR = /(문이 닫히는 순간|문 칸 위에서|닫힌 문)/;

test("문을 기다리지 않아 놓친 판: 카드 한 줄 설명이 문이 닫혀 있었다고 말한다", () => {
  const f = load("b5-no-door-wait.json");
  const clues = missedWorldClues(f as any, levelOf(f), toLineOf(f), f.source);
  assert.ok(clues.length >= 1, "놓친 판 설명이 없다");
  for (const c of clues) assert.match(c.text, DOOR, `${c.name}: ${c.text}`);
});

test("놓친 판 안내 묶음의 맨 앞이 문 까닭이다(처음 갈라진 줄 문장이 앞서지 않는다)", () => {
  const f = load("b5-no-door-wait.json");
  const level = levelOf(f);
  for (const name of missedWorldNames(f as any)) {
    const run = worldRunOf(f as any, name);
    const w = worldLevel(level, name);
    if (!run || !w) continue;
    const notes = worldNotes(run, toLineOf(f), w, f.source, f.turns);
    assert.match(notes[0], DOOR, notes.join(" / "));
  }
});

test("문 앞에서 같은 일만 되풀이하다 턴이 다 된 실패: 문이 닫혀서 막힌다고 말한다", () => {
  const f = load("b5-door-wrong-turn.json");
  const notes = failNotes({ ...f.end, turnList: f.turns }, toLineOf(f), levelOf(f), f.source);
  assert.match(notes.join("\n"), /닫힌 문 앞에서 막혀요/);
  assert.match(notes.join("\n"), /문은 \d+턴 열리고 \d+턴 닫혀요/);
});

test("재생 중 문에 막히거나 끼인 턴에 그 말을 한 줄로 알린다", () => {
  const f = load("b5-no-door-wait.json");
  const t = { initial: { doors: [{ id: "d1", x: 5, y: 5, state: "closed" }] }, turns: [{ changes: [{ type: "blocked", from: { x: 4, y: 5 }, to: { x: 5, y: 5 } }] }, { changes: [{ type: "collision", id: "d1", to: { x: 5, y: 5 } }] }, { changes: [{ type: "blocked", from: { x: 1, y: 1 }, to: { x: 2, y: 1 } }] }] } as unknown as Trace;
  assert.equal(turnNote(t, 1)?.kind, "door-closed");
  assert.equal(turnNote(t, 2)?.kind, "door-closed");
  assert.equal(turnNote(t, 3), null, f.level);
  // 열린 틈(막힘이 아닌 이동)에는 알림이 없다
  const ok = { initial: { doors: [{ id: "d1", x: 5, y: 5, state: "open" }] }, turns: [{ changes: [{ type: "move", from: { x: 4, y: 5 }, to: { x: 5, y: 5 } }] }] } as unknown as Trace;
  assert.equal(turnNote(ok, 1), null);
});

test("기록이 문 실패 길을 덮는다", () => {
  assert.ok(readdirSync(dir).filter((x) => x.endsWith(".json")).length >= 2);
});
