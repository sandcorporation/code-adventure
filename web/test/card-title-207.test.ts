// 결과 카드 제목(#207 1): 숨은 던전 제목은 이미 「숨은 던전: …」 꼴이라 이름표를 또 붙이지 않는다.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { levelCardTitle } from "../src/app/levels.ts";

test("본편 카드 제목은 「이름표 · 제목」", () => {
  assert.equal(levelCardTitle("level-027", "긴 복도"), "2-7 · 긴 복도");
  assert.equal(levelCardTitle("level-001", "첫 걸음"), "1-1 · 첫 걸음");
});

test("숨은 던전 카드 제목은 이름표가 겹치지 않는다(모든 숨은 단계)", () => {
  const dir = new URL("../../levels/", import.meta.url);
  const hidden = readdirSync(fileURLToPath(dir)).filter((f) => /^level-9\d\d\.json$/.test(f));
  assert.ok(hidden.length >= 10, `숨은 단계 ${hidden.length}개`);
  for (const f of hidden) {
    const lv = JSON.parse(readFileSync(new URL(f, dir), "utf8")) as { id: string; title: string };
    const t = levelCardTitle(lv.id, lv.title);
    assert.equal(t, lv.title, f);
    assert.ok(!t.includes("숨은 던전 · 숨은 던전"), t);
  }
  assert.equal(levelCardTitle("level-910", "숨은 던전: 해골의 갈림길"), "숨은 던전: 해골의 갈림길");
  assert.equal(levelCardTitle("level-902", "숨은 던전"), "숨은 던전");
  // 판 보기 카드(제목 자리에 판 이름)도 같은 규칙
  assert.equal(levelCardTitle("level-910", "큰 나선 판"), "숨은 던전 · 큰 나선 판");
});

test("단계 화면은 카드 제목을 levelCardTitle 로만 만든다(이름표 + 제목을 손으로 이어 붙이지 않는다)", () => {
  const src = readFileSync(new URL("../src/app/level-screen.ts", import.meta.url), "utf8");
  assert.ok(!/title:\s*`\$\{levelLabel\(/.test(src), "ResultView 제목을 levelLabel 로 이어 붙인 곳이 있다");
  assert.equal([...src.matchAll(/new ResultView\(\{ title: levelCardTitle\(/g)].length, 2);
});
