// Alt+↑↓ 가 오가는 고칠 칸(#203 1): 메서드 본문마다 한 칸, 문서 순서.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildSource, computeLayout, editCells, type Range, type Visible } from "../src/layout.ts";

const level = (n: number) => JSON.parse(readFileSync(new URL(`../../levels/level-${String(n).padStart(3, "0")}.json`, import.meta.url), "utf8")) as { startCode: string; visible: Visible };

function cellsOf(n: number): string[] {
  const { startCode, visible } = level(n);
  const lay = computeLayout(buildSource(startCode), visible);
  const text = lay.full.slice(lay.shown.start, lay.shown.end);
  const editable: Range[] = lay.editable.map((r) => ({ start: r.start - lay.shown.start, end: r.end - lay.shown.start }));
  return editCells(text, editable).map((c) => text.slice(c.start, c.end));
}

test("9-20: 이벤트 메서드 둘과 run() 본문이 따로, 문서 순서로 세 칸이다", () => {
  const cells = cellsOf(180);
  assert.equal(cells.length, 3);
  assert.match(cells[0], /막혔을 때 할 일/);
  assert.match(cells[1], /몬스터가 보일 때 할 일/);
  assert.match(cells[2], /hero\.step\(400\)/);
  for (const c of cells) assert.ok(!/^\s*\}/m.test(c.split("\n")[0]) && !/@Override|public void/.test(c), c);
});

test("6-20: walk() 본문 · run() 본문 두 칸", () => {
  const cells = cellsOf(120);
  assert.equal(cells.length, 2);
  assert.match(cells[0], /메서드를 여기에 써요/);
  assert.match(cells[1], /6층 보스방/);
});

test("run 만 보이는 단계는 한 칸이다", () => {
  assert.equal(cellsOf(1).length, 1);
});

test("if·else 줄은 메서드로 세지 않는다", () => {
  const text = "void a() {\n    if (x) {\n        y();\n    } else if (z) {\n        w();\n    }\n}\n";
  const cells = editCells(text, [{ start: 0, end: text.length }]).map((c) => text.slice(c.start, c.end));
  assert.equal(cells.length, 1);
  assert.match(cells[0], /else if/);
});
