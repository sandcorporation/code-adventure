// 화면마다 문서 제목이 다르다(#183 2): 탭·기록에서 어느 화면인지 읽힌다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { documentTitle } from "../src/app/titles.ts";

test("화면마다 제목이 다르고 모두 제품 이름을 담는다", () => {
  const brand = "예시";
  const titles = [
    documentTitle({ name: "start" }, brand),
    documentTitle({ name: "map" }, brand),
    documentTitle({ name: "level", id: "level-001" }, brand, "첫 걸음"),
    documentTitle({ name: "level", id: "level-002" }, brand, "둘째"),
    documentTitle({ name: "login" }, brand),
    documentTitle({ name: "class" }, brand),
    documentTitle({ name: "story", scene: "intro" }, brand),
  ];
  assert.equal(new Set(titles).size, titles.length);
  for (const t of titles) assert.ok(t.includes(brand), t);
  assert.equal(titles[2], "1-1 첫 걸음 · 예시");
  assert.equal(titles[1], "단계 지도 · 예시");
});
