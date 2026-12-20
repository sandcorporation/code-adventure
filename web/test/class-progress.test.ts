import { test } from "node:test";
import assert from "node:assert/strict";
import type { ClassStudent } from "../src/admin/api.ts";
import { CLASS_HEADS, callLevelLabel, chapterPercent, currentLabel, gaugeLabel, hintLabel, statusOf, summarize, waitLabel } from "../src/app/class-progress.ts";
import { Catalog } from "../src/app/levels.ts";
import { parseRoute, routeHref } from "../src/app/router.ts";

const stars = { escape: false, treasure: false, code: false };
const student = (over: Partial<ClassStudent> = {}): ClassStudent => ({
  id: 1,
  displayName: "김하늘",
  username: "ha-neul",
  stars: 0,
  fullStarLevels: 0,
  touchedLevels: 0,
  hints: 0,
  chapterStars: 0,
  chapterStarsMax: 0,
  stuck: false,
  ...over,
});
const at = (levelId: string, fails = 0, hints: string[] = []) => ({ levelId, fails, attempts: fails, hints, stars, updatedAt: "2026-12-18T00:00:00Z" });

test("반 요약: 호출 수·가운데 진도·막힌 학생·★3 비율", () => {
  const students = [
    student({ id: 1, current: at("level-027", 4), stuck: true, touchedLevels: 7, fullStarLevels: 2, call: { id: 1, levelId: "level-027", fails: 4, calledAt: "", waitingSeconds: 60 } }),
    student({ id: 2, current: at("level-025", 5), stuck: true, touchedLevels: 5, fullStarLevels: 1 }),
    student({ id: 3, current: at("level-032"), touchedLevels: 12, fullStarLevels: 5 }),
    student({ id: 4 }),
  ];
  assert.deepEqual(summarize(students), { calls: 1, middle: "2-7", stuck: 2, fullStarPercent: 33 });
});

test("아무도 시작하지 않은 반은 가운데 진도·비율이 없다", () => {
  assert.deepEqual(summarize([student(), student({ id: 2 })]), { calls: 0, middle: null, stuck: 0, fullStarPercent: null });
  assert.deepEqual(summarize([]), { calls: 0, middle: null, stuck: 0, fullStarPercent: null });
});

test("기다린 시간: 1분 안은 방금, 그다음 분·시간", () => {
  assert.equal(waitLabel(0), "방금");
  assert.equal(waitLabel(59), "방금");
  assert.equal(waitLabel(60), "1분");
  assert.equal(waitLabel(179), "2분");
  assert.equal(waitLabel(3600), "1시간");
});

test("상태 칸: 호출 > 막힘 > 시작 전 > 풀이 중", () => {
  const call = { id: 1, levelId: "level-001", fails: 3, calledAt: "", waitingSeconds: 130 };
  assert.deepEqual(statusOf(student({ call, stuck: true, current: at("level-001", 3) })), { kind: "call", text: "호출 2분" });
  assert.deepEqual(statusOf(student({ stuck: true, current: at("level-001", 3) })), { kind: "stuck", text: "막힘" });
  assert.deepEqual(statusOf(student()), { kind: "idle", text: "시작 전" });
  assert.deepEqual(statusOf(student({ current: at("level-001") })), { kind: "working", text: "풀이 중" });
});

test("상태 칸: 마지막 실행이 탈출이면 깼어요, 실패였으면 풀이 중으로 갈린다", () => {
  const cleared = { ...at("level-001"), lastEnd: "escaped", stars: { escape: true, treasure: true, code: true } };
  assert.deepEqual(statusOf(student({ current: cleared })), { kind: "done", text: "깼어요" });
  assert.deepEqual(statusOf(student({ current: { ...at("level-001", 1), lastEnd: "failed" } })), { kind: "working", text: "풀이 중" });
  // 깬 단계를 다시 풀다가 실패한 학생은 풀이 중이다
  assert.deepEqual(statusOf(student({ current: { ...cleared, lastEnd: "failed" } })), { kind: "working", text: "풀이 중" });
  // 힌트만 열고 돌려 보지 않은 단계(lastEnd 없음)도 풀이 중
  assert.deepEqual(statusOf(student({ current: at("level-001", 0, ["line"]) })), { kind: "working", text: "풀이 중" });
  // 보스방: 기본 판은 탈출했지만 다른 판을 놓쳐 출구 별이 없으면 다음 층이 잠겨 있으니 깼다고 하지 않는다
  assert.deepEqual(statusOf(student({ current: { ...cleared, levelId: "level-100", stars: { escape: false, treasure: false, code: true } } })), { kind: "working", text: "풀이 중" });
});

test("챕터 별 칸 이름: 안 시작한 학생은 시작 전, 챕터 밖 단계는 챕터 밖으로 읽힌다", () => {
  assert.equal(gaugeLabel(student()).text, "시작 전");
  assert.equal(gaugeLabel(student()).aria, "시작 전");
  const inChapter = student({ current: at("level-027"), chapter: 2, chapterStars: 5, chapterStarsMax: 60, stars: 9 });
  assert.equal(gaugeLabel(inChapter).text, "2챕터 별 5개, 최대 60개");
  assert.equal(gaugeLabel(inChapter).aria, "2챕터 별 5개, 최대 60개 · 전체 별 9개");
  const hidden = student({ current: at("level-901"), stars: 4 });
  assert.equal(gaugeLabel(hidden).text, "챕터 밖 단계");
  assert.equal(gaugeLabel(hidden).aria, "챕터 밖 단계 · 전체 별 4개");
});

test("행 글: 지금 문제 이름표·힌트 단계 수·챕터 별 막대", () => {
  const catalog = new Catalog([{ id: "level-027", title: "긴 복도", startCode: "", visible: "run", api: [] }]);
  assert.equal(currentLabel(student({ current: at("level-027") }), catalog), "2-7 긴 복도");
  assert.equal(currentLabel(student({ current: at("level-028") }), catalog), "2-8");
  assert.equal(currentLabel(student(), catalog), "—");
  assert.equal(hintLabel(student({ current: at("level-027", 4, ["line", "skeleton"]) })), "2단계");
  assert.equal(hintLabel(student({ current: at("level-027") })), "—");
  assert.equal(chapterPercent(student({ chapterStars: 31, chapterStarsMax: 60 })), 52);
  assert.equal(chapterPercent(student()), 0);
});

test("강사 화면 주소", () => {
  assert.deepEqual(parseRoute("#/class"), { name: "class" });
  assert.deepEqual(parseRoute("#/class/3"), { name: "class", id: 3 });
  assert.deepEqual(parseRoute("#/class/x"), { name: "class" });
  assert.equal(routeHref({ name: "class" }), "#/class");
  assert.equal(routeHref({ name: "class", id: 3 }), "#/class/3");
});

test("호출 칸: 부른 단계가 보이고, 지금 단계와 다르면 구별된다 (#173)", () => {
  const call = { id: 1, levelId: "level-001", fails: 3, calledAt: "", waitingSeconds: 130 };
  const same = student({ call, current: at("level-001", 3) });
  assert.deepEqual(callLevelLabel(same), { text: "1-1 에서 부름", moved: false });
  const moved = student({ call, current: at("level-003") });
  assert.deepEqual(callLevelLabel(moved), { text: "1-1 에서 부름 · 지금 1-3", moved: true });
  assert.equal(callLevelLabel(student({ current: at("level-001") })), null);
});

test("실패·힌트 열 머리글이 지금 단계 값임을 말한다 (#173)", () => {
  assert.deepEqual(CLASS_HEADS, ["학생", "지금 문제", "챕터 별", "지금 단계 실패", "지금 단계 힌트", "상태"]);
});
