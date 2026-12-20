import assert from "node:assert/strict";
import { test } from "node:test";
import { mapStateText } from "../src/app/map-state.ts";

const turn = (changes: object[] = []) => ({ n: 1, line: 1, action: "step", hero: { x: 0, y: 0, dir: "E" as const }, changes }) as never;

test("실행 전: 서 있는 칸·바라보는 쪽·턴 한도", () => {
  const t = mapStateText({ trace: { turns: [] }, turn: 0, total: 0, ran: false, hero: { x: 1, y: 2, dir: "E" }, turnLimit: 30 });
  assert.equal(t, "모험가 가로 1 · 세로 2 · 동쪽을 바라봄 · 턴 한도 30");
});

test("실행 뒤: 턴 n/전체와 열쇠(열쇠가 있는 판에만)", () => {
  const trace = { initial: { keys: [{ x: 1, y: 1, no: 1 }, { x: 2, y: 1, no: 2 }] }, turns: [turn([{ type: "key", id: "k1", to: { x: 1, y: 1 }, state: "taken" }]), turn()] };
  assert.equal(mapStateText({ trace, turn: 1, total: 2, ran: true, hero: { x: 1, y: 1, dir: "S" } }), "모험가 가로 1 · 세로 1 · 남쪽을 바라봄 · 턴 1/2 · 열쇠 1/2");
  assert.ok(!mapStateText({ trace: { turns: [] }, turn: 0, total: 0, ran: true, hero: { x: 0, y: 0, dir: "N" } }).includes("열쇠"));
});

test("사용법 설명 문구가 없다", () => {
  const t = mapStateText({ trace: { turns: [] }, turn: 3, total: 9, ran: true, hero: { x: 4, y: 5, dir: "W" } });
  assert.ok(!/눌러|누르|하세요|할 수/.test(t), t);
});
