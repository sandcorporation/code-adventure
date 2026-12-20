// 화면마다 문서 제목이 다르다(#183 2): 탭·기록에서 어느 화면인지 읽힌다.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { levelHeading, levelLabel } from "../src/app/levels.ts";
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

test("숨은 던전 화면 글에 단계 id 를 내지 않는다(#205 2)", () => {
  assert.equal(levelLabel("level-910"), "숨은 던전");
  assert.equal(levelHeading("level-910", "숨은 던전: 해골의 갈림길"), "숨은 던전: 해골의 갈림길");
  assert.equal(levelHeading("level-902", "숨은 던전"), "숨은 던전");
  assert.equal(levelHeading("level-027", "긴 복도"), "2-7 긴 복도");
  assert.equal(documentTitle({ name: "level", id: "level-910" }, "예시", "숨은 던전: 해골의 갈림길"), "숨은 던전: 해골의 갈림길 · 예시");
  assert.ok(!/level-\d+/.test(documentTitle({ name: "level", id: "level-905" }, "예시", "숨은 던전: 세 겹의 복도")));
});

// 정규식 리터럴 안의 \\d 는 「역슬래시 + d」라 level-910 을 못 잡았다(#206 7). 잡는 글을 직접 확인한다
const LEAK = /level-\d+|시험용/;

test("누출 검사 정규식이 단계 id 와 「시험용」을 실제로 잡는다(#206 7)", () => {
  for (const t of ["level-910", "여기는 level-001 이다", "시험용 단계"]) assert.ok(LEAK.test(t), t);
  assert.ok(!LEAK.test("숨은 던전: 해골의 갈림길"));
});

test("단계 JSON 의 학생에게 보이는 글(제목·안내·힌트·시작 코드)에 단계 id·「시험용」이 없다(#205 2)", () => {
  const dir = fileURLToPath(new URL("../../levels/", import.meta.url));
  const seen: string[] = [];
  for (const f of readdirSync(dir).filter((n) => /^level-\d+\.json$/.test(n))) {
    const d = JSON.parse(readFileSync(dir + f, "utf8")) as Record<string, unknown>;
    const texts = [d.title, d.guide, d.startCode, JSON.stringify(d.hints ?? [])].filter((t): t is string => typeof t === "string");
    for (const t of texts) if (LEAK.test(t)) seen.push(`${f}: ${t.slice(0, 40)}`);
  }
  assert.deepEqual(seen, []);
});
