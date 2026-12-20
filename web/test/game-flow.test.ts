import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Catalog, bossGateStars, chapterOf, indexInChapter, isBossNumber, levelLabel, levelNumber, type LevelJson } from "../src/app/levels.ts";
import { applyRun, emptyProgress, isCleared, parseProgress, starCount, starsOf, type Progress } from "../src/app/progress.ts";
import { chapterStars, isOpen, nextAfter, nextToPlay } from "../src/app/unlock.ts";
import { parseRoute, routeHref, sameRoute } from "../src/app/router.ts";
import { buildResult, codeGoal, goalLines, plainStar } from "../src/app/result.ts";
import { previewTrace } from "../src/app/preview.ts";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));

const lv = (n: number): LevelJson => ({ id: `level-${String(n).padStart(3, "0")}`, title: `t${n}`, startCode: "", visible: "run", api: [] });
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => lv(a + i));
const clear = (p: Progress, ...ns: number[]) => ns.reduce((acc, n) => applyRun(acc, { levelId: lv(n).id, stars: { escape: "earned" } }), p);

test("단계 번호·챕터·표기", () => {
  assert.equal(levelNumber("level-027"), 27);
  assert.equal(levelNumber("e2e-run"), null);
  assert.equal(chapterOf(1), 1);
  assert.equal(chapterOf(20), 1);
  assert.equal(chapterOf(21), 2);
  assert.equal(chapterOf(200), 10);
  assert.equal(chapterOf(901), null);
  assert.equal(indexInChapter(27), 7);
  assert.equal(levelLabel("level-027"), "2-7");
  assert.equal(isBossNumber(20), true);
  assert.equal(isBossNumber(19), false);
  assert.equal(bossGateStars(), 36);
});

test("Catalog: 챕터 20칸에 없는 단계는 null, 숨은 던전은 목록 밖", () => {
  const c = new Catalog([...range(1, 5), lv(901), lv(22)]);
  const ch1 = c.chapter(1);
  assert.equal(ch1.length, 20);
  assert.equal(ch1[0]?.id, "level-001");
  assert.equal(ch1[5], null);
  assert.equal(c.byNo(901), undefined);
  assert.equal(c.get("level-901")?.id, "level-901");
  assert.equal(c.prevNumber(22), 5);
  assert.equal(c.nextNumber(5), 22);
  assert.equal(c.nextNumber(22), null);
});

test("진도: 받은 별은 다시 놓쳐도 남고, 파싱은 틀린 글에 빈 진도", () => {
  let p = applyRun(emptyProgress(), { levelId: "level-001", stars: { escape: "earned", treasure: "missed", code: "earned" } });
  assert.deepEqual(starsOf(p, "level-001"), { escape: true, treasure: false, code: true });
  p = applyRun(p, { levelId: "level-001", stars: { escape: "missed", treasure: "earned", code: "missed" } });
  assert.deepEqual(starsOf(p, "level-001"), { escape: true, treasure: true, code: true });
  assert.equal(starCount(p, "level-001"), 3);
  assert.equal(p.levels["level-001"].tries, 2);
  assert.equal(isCleared(p, "level-001"), true);
  assert.equal(isCleared(p, "level-002"), false);
  assert.deepEqual(parseProgress("{깨짐"), emptyProgress());
  assert.deepEqual(parseProgress(null), emptyProgress());
  assert.deepEqual(parseProgress(JSON.stringify(p)), p);
});

test("applyRun 은 원본을 바꾸지 않는다", () => {
  const p = emptyProgress();
  applyRun(p, { levelId: "level-001", stars: { escape: "earned" } });
  assert.deepEqual(p, emptyProgress());
});

test("열림: 앞 단계를 풀어야 열리고, 보스방은 챕터 별 36 에서 열린다", () => {
  const c = new Catalog(range(1, 20));
  let p = emptyProgress();
  assert.equal(isOpen(c, p, 1), true);
  assert.equal(isOpen(c, p, 2), false);
  p = clear(p, 1);
  assert.equal(isOpen(c, p, 2), true);
  assert.equal(isOpen(c, p, 3), false);
  // 1–19 번을 풀어도 별이 모자라면 보스방은 잠겨 있다(19 단계 × 1 별 = 19)
  p = clear(p, ...Array.from({ length: 18 }, (_, i) => i + 2));
  assert.equal(chapterStars(c, p, 1), 19);
  assert.equal(isOpen(c, p, 20), false);
  for (let n = 1; n <= 9; n++) p = applyRun(p, { levelId: lv(n).id, stars: { escape: "earned", treasure: "earned", code: "earned" } });
  for (let n = 10; n <= 12; n++) p = applyRun(p, { levelId: lv(n).id, stars: { escape: "earned", treasure: "earned" } });
  assert.equal(chapterStars(c, p, 1), 9 * 3 + 3 * 2 + 7);
  assert.equal(isOpen(c, p, 20), true);
});

test("열림: 챕터가 바뀌어도 비어 있는 번호는 건너뛴다", () => {
  const c = new Catalog([lv(1), lv(2), lv(21)]);
  assert.equal(isOpen(c, clear(emptyProgress(), 1), 21), false);
  assert.equal(isOpen(c, clear(emptyProgress(), 1, 2), 21), true);
});

test("이어서 풀 단계와 다음 단계", () => {
  const c = new Catalog(range(1, 4));
  assert.equal(nextToPlay(c, emptyProgress())?.id, "level-001");
  const p = clear(emptyProgress(), 1, 2);
  assert.equal(nextToPlay(c, p)?.id, "level-003");
  assert.equal(nextAfter(c, p, "level-002", 2)?.id, "level-003");
  assert.equal(nextAfter(c, p, "level-003", 3), null);
  assert.equal(nextAfter(c, p, "level-004", 4), null);
  assert.equal(nextToPlay(c, clear(emptyProgress(), 1, 2, 3, 4))?.id, "level-004");
  assert.equal(nextToPlay(new Catalog([]), emptyProgress()), undefined);
});

test("주소 읽고 쓰기", () => {
  assert.deepEqual(parseRoute(""), { name: "start" });
  assert.deepEqual(parseRoute("#/"), { name: "start" });
  assert.deepEqual(parseRoute("#/map"), { name: "map" });
  assert.deepEqual(parseRoute("#/map/3"), { name: "map", chapter: 3 });
  assert.deepEqual(parseRoute("#/map/x"), { name: "map" });
  assert.deepEqual(parseRoute("#/level/level-007"), { name: "level", id: "level-007" });
  assert.deepEqual(parseRoute("", "?level=e2e-run"), { name: "level", id: "e2e-run" });
  assert.deepEqual(parseRoute("#/없는곳"), { name: "start" });
  for (const r of [{ name: "start" }, { name: "map" }, { name: "map", chapter: 2 }, { name: "level", id: "level-007" }] as const) {
    assert.ok(sameRoute(parseRoute(routeHref(r)), r));
  }
});

test("별 조건 글", () => {
  assert.equal(codeGoal({ maxLines: 4 }), "4줄 이하");
  assert.equal(codeGoal({ uses: ["for"] }), "for 쓰기");
  assert.equal(codeGoal({ maxLines: 3, uses: ["for", "if"] }), "3줄 이하 또는 for·if 쓰기");
  assert.equal(codeGoal(null), null);
  const goals = goalLines({ ...lv(1), map: ["#####", "#S.T#", "####E"], stars: { escape: true, treasure: null, code: { maxLines: 4 } } });
  assert.deepEqual(goals.map((g) => g.star), ["escape", "treasure", "code"]);
  assert.equal(plainStar("보물 ⭐ 하나 더"), "보물 ★ 하나 더");
});

test("결과: 탈출하고 코드 별을 놓치면 빈 칸 하나와 이유", () => {
  const level = { ...lv(1), stars: { escape: true, treasure: null, code: { maxLines: 4 } } } as LevelJson;
  const r = buildResult(level, {
    stars: { escape: "earned", treasure: "earned", code: "missed" },
    missed: { code: "출구에 닿은 뒤 4줄 이하로 줄이면 ⭐ 하나 더" },
    end: { reason: "escaped", turns: 6, message: null },
  });
  assert.equal(r.earned, 2);
  assert.deepEqual(r.stars, { escape: true, treasure: true, code: false });
  assert.equal(r.escaped, true);
  assert.deepEqual(r.rows.map((x) => [x.kind, x.star]), [["ok", "escape"], ["ok", "treasure"], ["miss", "code"]]);
  assert.equal(r.rows[0].text, "출구 도착 · 6턴");
  assert.equal(r.rows[2].text, "출구에 닿은 뒤 4줄 이하로 줄이면 ★ 하나 더");
});

test("세계 변형: 결과의 놓친 판 문구는 엔진의 판정 문구(출구까지)를 따른다", () => {
  const base = { ...lv(1), map: ["#####", "#S.T#", "####E"], stars: { escape: true, treasure: null, code: null } } as LevelJson;
  const r = buildResult(base, {
    stars: { escape: "earned", treasure: "missed", code: "pending" },
    missed: { treasure: "다른 판(곁길이 얕은 판)에서는 보물을 못 줍거나 출구에 못 닿았다 — 모든 판에서 보물을 줍고 출구에 닿으면 ⭐ 하나 더" },
    missedWorlds: ["곁길이 얕은 판"],
    end: { reason: "escaped", turns: 4, message: null },
  });
  assert.equal(r.rows.find((x) => x.kind === "miss")?.text, "모든 판에서 보물을 줍고 출구에 닿으면 ★ 하나 더 · 놓친 판");
});

test("보스방: 다른 판에서 출구에 못 닿으면 탈출 별 줄에 놓친 판 이름과 엔진 문구의 뒤쪽", () => {
  const boss = { ...lv(20), map: ["#####", "#S.T#", "####E"], boss: true, variants: [{ name: "긴 복도", map: ["######", "#S.T.E"] }, { name: "굽은 길", map: ["######", "#S.T.E"] }] } as unknown as LevelJson;
  const r = buildResult(
    boss,
    {
      stars: { escape: "missed", treasure: "missed", code: "earned" },
      missed: {
        escape: "다른 판(긴 복도·굽은 길)에서는 출구에 못 닿았다 — 모든 판에서 출구에 닿으면 ⭐ 하나 더",
        treasure: "다른 판(긴 복도·굽은 길)에서는 보물을 못 주웠다 — 모든 판에서 보물을 주우면 ⭐ 하나 더",
      },
      missedWorlds: ["긴 복도", "굽은 길"],
      missedEscapeWorlds: ["긴 복도", "굽은 길"],
      end: { reason: "escaped", turns: 4, message: null },
    },
    [],
    [{ name: "긴 복도", text: "3번째 줄 · 벽에 막혔어요" }, { name: "굽은 길", text: "4번째 줄 · 함정" }],
  );
  assert.equal(r.escaped, true);
  assert.deepEqual(r.stars, { escape: false, treasure: false, code: true });
  assert.deepEqual(r.rows.map((x) => [x.kind, x.star ?? null]), [["miss", "escape"], ["note", null], ["note", null], ["miss", "treasure"], ["ok", "code"]]);
  assert.equal(r.rows[0].text, "모든 판에서 출구에 닿으면 ★ 하나 더 · 다음 층 열쇠 · 놓친 판");
  assert.deepEqual(r.rows[0].worlds, ["긴 복도", "굽은 길"]);
  assert.equal(r.rows[1].text, "긴 복도 · 3번째 줄 · 벽에 막혔어요");
  assert.deepEqual(r.rows[3].worlds, ["긴 복도", "굽은 길"], "보물 줄도 판 이름은 싣되 실마리는 되풀이하지 않는다");
  // 탈출만 놓치고 보물은 받은 판: 보물 줄은 ok, 엔진 문구가 없으면 기본 문구
  const only = buildResult(boss, {
    stars: { escape: "missed", treasure: "earned", code: "pending" },
    missedEscapeWorlds: ["굽은 길"],
    end: { reason: "escaped", turns: 4, message: null },
  });
  assert.equal(only.rows[0].text, "모든 판에서 출구에 닿으면 ★ 하나 더 · 다음 층 열쇠 · 놓친 판");
  assert.deepEqual(only.rows[0].worlds, ["굽은 길"]);
  assert.deepEqual(only.rows[1], { kind: "ok", star: "treasure", text: "보물 얻기" });
});

test("세계 변형: 목표 줄에 「모든 판」, 결과에 놓친 판 이름", () => {
  const base = { ...lv(1), map: ["#####", "#S.T#", "####E"], stars: { escape: true, treasure: null, code: null } } as LevelJson;
  assert.equal(goalLines(base).find((g) => g.star === "treasure")?.text, "보물 얻기");
  const withVariants = { ...base, variants: [{ name: "긴 복도", map: ["######", "#S.T.E"] }] } as LevelJson;
  assert.equal(goalLines(withVariants).find((g) => g.star === "treasure")?.text, "보물 얻기 · 모든 판");
  assert.equal(goalLines(withVariants).find((g) => g.star === "escape")?.text, "출구 도착");
  assert.equal(goalLines({ ...withVariants, boss: true }).find((g) => g.star === "escape")?.text, "출구 도착 · 모든 판 · 다음 층 열쇠");
  const r = buildResult(withVariants, {
    stars: { escape: "earned", treasure: "missed", code: "pending" },
    missed: { treasure: "다른 판(긴 복도)에서는 보물을 못 주웠다 — 모든 판에서 보물을 주우면 ⭐ 하나 더" },
    missedWorlds: ["긴 복도"],
    end: { reason: "escaped", turns: 4, message: null },
  });
  const miss = r.rows.find((x) => x.kind === "miss");
  assert.equal(miss?.star, "treasure");
  assert.deepEqual(miss?.worlds, ["긴 복도"]);
  assert.equal(r.earned, 1);
  // 놓친 판 이름이 없으면(변형이 없거나 기본 판에서 이미 놓침) 엔진 문구 그대로
  const plain = buildResult(base, {
    stars: { escape: "earned", treasure: "missed", code: "pending" },
    missed: { treasure: "보물을 밟고 출구에 닿으면 ⭐ 하나 더" },
    end: { reason: "escaped", turns: 4, message: null },
  });
  assert.equal(plain.rows.find((x) => x.kind === "miss")?.worlds, undefined);
  assert.equal(plain.rows.find((x) => x.kind === "miss")?.text, "보물을 밟고 출구에 닿으면 ★ 하나 더 · 보물은 지도 4열 2행에 있어요");
});

test("결과: 탈출 못 하면 별 0 과 끝난 이유", () => {
  const r = buildResult(lv(1), {
    stars: { escape: "missed", treasure: "missed", code: "missed" },
    missed: { escape: "출구에 닿으면 ⭐ 하나 더" },
    end: { reason: "failed", turns: 5, message: "출구에 닿기 전에 코드가 끝났다" },
  });
  assert.equal(r.earned, 0);
  assert.equal(r.escaped, false);
  assert.deepEqual(r.rows.map((x) => x.kind), ["note", "miss"]);
  assert.equal(r.rows[0].text, "출구에 닿기 전에 코드가 끝났다");
  assert.equal(r.rows[1].text, "출구에 닿으면 ★ 하나 더");
});

test("실행 전 장면은 엔진이 적는 initial 과 같다(순찰·문·함정)", () => {
  const level = fixture("world.level.json") as LevelJson;
  const trace = fixture("world.trace.json");
  const pre = previewTrace(level);
  assert.deepEqual(pre.initial, trace.initial);
  assert.equal(pre.turns.length, 0);
  assert.equal(pre.end.reason, "pending");
});

test("실행 전 장면은 엔진이 적는 initial 과 같다(열쇠·공방 문)", () => {
  const keys = JSON.parse(readFileSync(new URL("../../levels/level-142.json", import.meta.url), "utf8")) as LevelJson;
  assert.deepEqual(previewTrace(keys).initial, fixture("level-142.trace.json").initial);
  const gates = fixture("gates.level.json") as LevelJson;
  assert.deepEqual(previewTrace(gates).initial, fixture("gates.trace.json").initial);
  const ask = JSON.parse(readFileSync(new URL("../../levels/level-121.json", import.meta.url), "utf8")) as LevelJson;
  assert.deepEqual(previewTrace(ask).initial, fixture("level-121.trace.json").initial);
});
