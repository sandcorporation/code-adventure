import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { World } from "../src/world.ts";
import { turnNote, keysTaken } from "../src/app/turn-note.ts";
import type { Trace } from "../src/trace.ts";

const trace = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/${name}.trace.json`, import.meta.url), "utf8")) as Trace;

test("열쇠: 줍는 턴부터 taken, 그 전엔 present", () => {
  const t = trace("level-142");
  const w = new World(t);
  assert.equal(w.keyCells.size, 4);
  assert.equal(w.snap(4).keys.get("3"), "present");
  assert.equal(w.snap(5).keys.get("3"), "taken");
  assert.equal(w.snap(54).keys.get("0"), "taken");
  assert.equal(w.snap(0).keys.get("0"), "present");
});

test("열쇠 판의 출구는 잠그지 않는다", () => {
  const w = new World(trace("level-141"));
  assert.equal(w.snap(0).exit, "open");
});

test("물음이 있는 판: 맞는 답 턴까지 출구가 잠겨 있다", () => {
  const t = trace("level-121");
  const w = new World(t, { exitLocked: true });
  assert.equal(w.snap(0).exit, "locked");
  assert.equal(w.snap(21).exit, "locked");
  assert.equal(w.snap(22).exit, "open");
  assert.equal(w.snap(23).exit, "open");
});

test("공방 문: 열리는 턴부터 open", () => {
  const w = new World(trace("gates"));
  assert.equal(w.gateCells.get("가운뎃문")?.x, 3);
  assert.equal(w.snap(2).gates.get("가운뎃문"), "closed");
  assert.equal(w.snap(3).gates.get("가운뎃문"), "open");
});

test("턴 알림: 답하기·열쇠·공방 문 턴만 글이 있다", () => {
  const ask = trace("level-121");
  assert.equal(turnNote(ask, 1), null);
  assert.match(turnNote(ask, 22)!.text, /8 .*맞/);
  assert.equal(turnNote(ask, 22)!.kind, "answer-right");
  const keys = trace("level-141");
  assert.equal(turnNote(keys, 11)!.kind, "key");
  assert.match(turnNote(keys, 11)!.text, /1\/3/);
  assert.match(turnNote(keys, 43)!.text, /3\/3/);
  assert.equal(keysTaken(keys, 30), 2);
  assert.equal(turnNote(keys, 12), null);
  assert.equal(turnNote(trace("gates"), 3)!.kind, "gate");
});
