import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { failNotes } from "../src/app/fail-note.ts";
import { toEditorLine } from "../src/diagnostics-ko.ts";
import { worldLevel } from "../src/app/world-notes.ts";
import type { LevelJson } from "../src/app/levels.ts";

// #210 1: 갈래 안내(「N번째 줄에서 간 쪽 길이 출구와 이어지지 않아요」)는 출구 길만이 아니라 열쇠·보물 칸으로 가는 길도 맞는 길로 본다.
// 기록은 실제 엔진(JVM)이 낸 것: web/fixtures/branch-210/ (scripts/record-fail.ts, 단계 141 열쇠 방 안에서 몸을 돌려 벽에 닿은 코드).
interface Fixture {
  level: string;
  shownStart: number;
  source: string;
  end: { reason: string; turns: number; message: string | null };
  turns: { line: number; hero?: { x: number; y: number; dir?: string }; changes: { type?: string }[] }[];
}
const here = (p: string) => new URL(p, import.meta.url);
const levelOf = (id: string): LevelJson => JSON.parse(readFileSync(here(`../../levels/${id}.json`), "utf8")) as LevelJson;
const load = (dir: string, name: string): Fixture => JSON.parse(readFileSync(here(`../fixtures/${dir}/${name}.json`), "utf8")) as Fixture;
const notesOf = (f: Fixture, world: LevelJson): string[] => {
  const shown = { start: f.shownStart, end: f.source.lastIndexOf("}") };
  return failNotes({ ...f.end, turnList: f.turns as never }, (l) => toEditorLine(l, f.source, shown), world, f.source);
};
const BRANCH = /이어지지 않아요|안 이어져요/;

test("열쇠 방 안(8층 141)에서 몸을 잘못 돌려 막혀도 출구와 이어지지 않는다고 하지 않고 돌린 줄을 말한다", () => {
  const f = load("branch-210", "k141-room-pocket");
  const text = notesOf(f, levelOf("level-141")).join(" / ");
  assert.doesNotMatch(text, BRANCH, text);
  assert.match(text, /몸을 돌린 줄\(35번째 줄\)의 방향을 보세요/, text);
});

test("열쇠 칸이 변형 판마다 적힌 단계도 같다: 변형 판의 열쇠 칸을 본다", () => {
  const f = load("branch-210", "k141-room-pocket");
  const level = levelOf("level-141");
  assert.ok((level.variants ?? []).length > 0);
  for (const v of level.variants ?? []) {
    const world = worldLevel(level, v.name as string) as LevelJson;
    assert.doesNotMatch(notesOf(f, world).join(" / "), BRANCH, v.name as string);
  }
});

test("열쇠 칸을 모르는 같은 지도는 그 방을 출구 밖 갈래로 읽는다 — 열쇠 칸이 길을 가른다", () => {
  const f = load("branch-210", "k141-room-pocket");
  const level = { ...levelOf("level-141"), keys: [] } as unknown as LevelJson;
  assert.match(notesOf(f, level).join(" / "), BRANCH);
});
