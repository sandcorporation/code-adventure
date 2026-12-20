import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { Catalog, type LevelJson, type StarKind } from "../src/app/levels.ts";
import { applyRun, emptyProgress, parseProgress, withHintOpened, type Progress } from "../src/app/progress.ts";
import {
  HINT_AFTER_FAILS,
  badges,
  canEnter,
  enterDeniedNote,
  isOpenFor,
  canSeeScene,
  sceneLockedNote,
  chapterComplete,
  hiddenLevelId,
  hintState,
  isHiddenOpen,
  isOpen,
  lockReason,
  nextHintStep,
  unlockNews,
  unlockState,
} from "../src/app/rules.ts";
import { hintCards, pointLine } from "../src/app/hints.ts";

// ── 서버(backend UnlockRulesTest)와 같은 표: levels/unlock-cases.json ──
interface UnlockCase {
  name: string;
  /** 없으면 학생. 강사·관리자는 잠금 예외 */
  role?: "STUDENT" | "INSTRUCTOR" | "ACADEMY_ADMIN";
  levels?: [number, number][];
  progress?: { levels: [number, number]; stars: StarKind[] }[];
  open: [number, number][];
  hidden: string[];
  badges: number[];
  locked: string[];
}
const table = JSON.parse(readFileSync(new URL("../../levels/unlock-cases.json", import.meta.url), "utf8")) as { probe: string[]; levels: [number, number][]; cases: UnlockCase[] };
const expand = (ranges: [number, number][]) => ranges.flatMap(([a, b]) => range(a, b));
const levelOf = (n: number): LevelJson => lv(n);


const id = (n: number) => `level-${String(n).padStart(3, "0")}`;
const lv = (n: number): LevelJson => ({ id: id(n), title: `t${n}`, startCode: "", visible: "run", api: [] });
const ch1 = Array.from({ length: 20 }, (_, i) => lv(i + 1));
const catalog = new Catalog([...ch1, lv(901), lv(902)]);
const three = { escape: "earned", treasure: "earned", code: "earned" } as const;
const fail = { escape: "missed", treasure: "missed", code: "missed" } as const;
const run = (p: Progress, n: number, stars: Record<string, "earned" | "missed">) => applyRun(p, { levelId: id(n), stars });
const all3 = (ns: number[], p = emptyProgress()) => ns.reduce((acc, n) => run(acc, n, three), p);
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

test("보스방 관문: 챕터 별 36(60%)에서 열린다", () => {
  let p = all3(range(1, 11)); // 33 별
  assert.equal(isOpen(catalog, p, 20), false);
  p = run(p, 12, { escape: "earned", treasure: "earned", code: "missed" }); // 35
  assert.equal(isOpen(catalog, p, 20), false);
  p = run(p, 12, { code: "earned" }); // 36
  assert.equal(isOpen(catalog, p, 20), true);
});

test("숨은 던전·배지: 챕터 20단계를 모두 3별로 끝내야 한다", () => {
  const almost = all3(range(1, 19));
  assert.equal(chapterComplete(catalog, almost, 1), false);
  assert.equal(isHiddenOpen(catalog, almost, "level-901"), false);
  assert.deepEqual(badges(catalog, almost), []);
  // 20번째를 탈출만 하고 별이 모자라면 아직이다
  const two = run(almost, 20, { escape: "earned", treasure: "earned", code: "missed" });
  assert.equal(chapterComplete(catalog, two, 1), false);
  const done = run(two, 20, three);
  assert.equal(chapterComplete(catalog, done, 1), true);
  assert.equal(isHiddenOpen(catalog, done, "level-901"), true);
  assert.equal(isHiddenOpen(catalog, done, "level-902"), false); // 챕터 2 는 아직
  assert.deepEqual(badges(catalog, done), [1]);
  assert.equal(hiddenLevelId(1), "level-901");
  assert.equal(hiddenLevelId(10), "level-910");
});

test("단계가 빠진 챕터는 완주가 아니다", () => {
  const c = new Catalog(ch1.slice(0, 19));
  assert.equal(chapterComplete(c, all3(range(1, 19)), 1), false);
});

test("숨은 던전 들어가기: 열쇠 없이 막고, 챕터 밖(시험용·번호 밖) 단계는 막지 않는다", () => {
  const done = all3(range(1, 20));
  assert.equal(canEnter(catalog, emptyProgress(), "level-901"), false);
  assert.equal(canEnter(catalog, done, "level-901"), true);
  assert.equal(canEnter(catalog, emptyProgress(), "e2e-run"), true);
  assert.equal(canEnter(catalog, emptyProgress(), "level-950"), true);
});

test("잠긴 일반 단계는 주소로도 막는다: 지도의 「잠김」과 같은 판정이다 (#161)", () => {
  const all = new Catalog(range(1, 200).map(lv));
  for (const n of [3, 81, 181]) {
    assert.equal(canEnter(all, emptyProgress(), id(n)), false, `${id(n)} 는 처음엔 잠겨 있다`);
    assert.equal(canEnter(all, emptyProgress(), id(n)), isOpen(all, emptyProgress(), n));
    // 바로 앞 단계를 풀면 열린다(5-1·10-1 은 앞 층 보스방을 풀어야 한다)
    const prev = all3([n - 1]);
    assert.equal(canEnter(all, prev, id(n)), true, `${id(n)} 는 앞 단계를 풀면 열린다`);
  }
  assert.equal(canEnter(all, emptyProgress(), "level-001"), true);
  // 앞 단계를 풀지 않고 별만 어디선가 받았다고 열리지 않는다
  assert.equal(canEnter(all, run(emptyProgress(), 5, { escape: "missed", treasure: "earned", code: "earned" }), "level-006"), false);
});

test("보스방 들어가기: 챕터 별 관문 전에는 주소로도 막는다", () => {
  assert.equal(canEnter(catalog, emptyProgress(), "level-020"), false);
  assert.equal(canEnter(catalog, all3(range(1, 12)), "level-020"), true);
});

test("열림 상태 한 번에 + 열림 소식", () => {
  const before = all3(range(1, 19));
  const after = all3([20], before);
  const s = unlockState(catalog, after);
  assert.equal(s.open.length, 20);
  assert.deepEqual(s.hidden, ["level-901"]);
  assert.deepEqual(s.badges, [1]);
  assert.deepEqual(unlockNews(catalog, before, after), { boss: [], badges: [1] });
  const b0 = all3(range(1, 11));
  const b1 = run(b0, 12, three);
  assert.deepEqual(unlockNews(catalog, b0, b1), { boss: [20], badges: [] });
  assert.deepEqual(unlockNews(catalog, after, after), { boss: [], badges: [] });
});

test("힌트: 같은 단계에서 3번 실패해야 열리고 한 단계씩 연다", () => {
  let p = emptyProgress();
  for (let i = 0; i < HINT_AFTER_FAILS - 1; i++) p = run(p, 5, fail);
  assert.deepEqual(hintState(p, id(5)), { fails: 2, available: false, opened: 0, next: null });
  assert.equal(nextHintStep(p, id(5)), null);
  p = run(p, 5, fail);
  assert.deepEqual(hintState(p, id(5)), { fails: 3, available: true, opened: 0, next: "line" });
  assert.equal(hintState(p, id(6)).available, false); // 다른 단계는 따로 센다
  p = withHintOpened(p, id(5), nextHintStep(p, id(5))!);
  assert.equal(hintState(p, id(5)).next, "skeleton");
  p = withHintOpened(p, id(5), nextHintStep(p, id(5))!);
  assert.equal(hintState(p, id(5)).next, "teacher");
  p = withHintOpened(p, id(5), nextHintStep(p, id(5))!);
  assert.deepEqual(hintState(p, id(5)), { fails: 3, available: true, opened: 3, next: null });
  assert.equal(nextHintStep(p, id(5)), null);
});

test("힌트를 써도 별은 깎이지 않고, 푼 실행은 실패로 세지 않는다", () => {
  let p = all3([5]);
  p = withHintOpened(p, id(5), 1);
  assert.deepEqual(p.levels[id(5)].stars, { escape: true, treasure: true, code: true });
  assert.equal(p.levels[id(5)].fails, 0);
  p = run(p, 5, fail);
  assert.equal(p.levels[id(5)].fails, 1);
  assert.deepEqual(p.levels[id(5)].stars, { escape: true, treasure: true, code: true });
  assert.equal(p.levels[id(5)].hints, 1);
});

test("옛 진도 글에는 실패·힌트 칸이 0 으로 채워진다", () => {
  const p = parseProgress(JSON.stringify({ levels: { "level-001": { stars: { escape: true }, tries: 4 } } }));
  assert.equal(p.levels["level-001"].fails, 0);
  assert.equal(p.levels["level-001"].hints, 0);
  assert.deepEqual(parseProgress(JSON.stringify(p)), p);
});

test("힌트 카드: 열린 만큼만 내용이 보인다", () => {
  const level = { ...lv(1), hints: { line: "설명", skeleton: "hero.step(▮);" } } as LevelJson;
  const pointed = { line: 2, text: "hero.step(5);" };
  const c1 = hintCards(level, 1, pointed);
  assert.deepEqual(c1.map((c) => c.locked), [false, true, true]);
  assert.equal(c1[0].body, "2번째 줄 hero.step(5);\n설명");
  const c2 = hintCards(level, 2, null);
  assert.equal(c2[1].code, "hero.step(▮);");
  assert.equal(hintCards({ ...level, hints: undefined }, 2, null)[1].body, "이 단계는 뼈대가 없어요.");
  assert.equal(hintCards(level, 3, null)[2].locked, false);
});

test("줄 짚기: 학생 파일 전체 줄을 편집기에 보이는 줄로 바꾼다", () => {
  const src = "import x;\npublic class A {\n    public void run() {\n        hero.step(3);\n        hero.step(9);\n    }\n}";
  const shownStart = src.indexOf("        hero.step(3)");
  assert.deepEqual(pointLine([{ line: 4 }, { line: 5 }], src, shownStart), { line: 2, text: "hero.step(9);" });
  assert.deepEqual(pointLine([{ line: 4 }, { line: -1 }], src, shownStart), { line: 1, text: "hero.step(3);" });
  assert.equal(pointLine([], src, shownStart), null);
  assert.equal(pointLine([{ line: 2 }], src, shownStart), null); // 보이는 범위 밖
});

test("줄 짚기: 학생이 안 쓴 숨은 닫는 괄호는 글에 붙이지 않는다", () => {
  const src = "import x;\npublic class A {\n    public void run() {\n        hero.step(1); }\n}";
  const shownStart = src.indexOf("        hero.step(1)");
  const shownEnd = src.indexOf(" }\n}"); // 보이는 구간은 `hero.step(1);` 까지, `}` 는 숨은 틀
  assert.deepEqual(pointLine([{ line: 4 }], src, shownStart, shownEnd), { line: 1, text: "hero.step(1);" });
});

test("줄 짚기: 막힌 걸음이 있으면 마지막 막힌 줄을, 없으면 마지막 줄을 짚는다", () => {
  const src = "import x;\npublic class A {\n    public void run() {\n        hero.step(3);\n        hero.step(9);\n        hero.turn(Direction.LEFT);\n    }\n}";
  const shownStart = src.indexOf("        hero.step(3)");
  const turns = [{ line: 4, changes: [{ type: "move" }] }, { line: 5, changes: [{ type: "blocked" }] }, { line: 6, changes: [{ type: "turn" }] }];
  assert.deepEqual(pointLine(turns, src, shownStart), { line: 2, text: "hero.step(9);" });
  assert.deepEqual(pointLine([turns[0], turns[2]], src, shownStart), { line: 3, text: "hero.turn(Direction.LEFT);" });
});

test("챕터 1–3 단계에는 답안 뼈대가 있다", () => {
  const dir = new URL("../../levels/", import.meta.url);
  const files = readdirSync(dir).filter((f) => /^level-0(0[1-9]|[1-5]\d|60)\.json$/.test(f));
  assert.equal(files.length, 60);
  for (const f of files) {
    const sk = (JSON.parse(readFileSync(new URL(f, dir), "utf8")) as LevelJson).hints?.skeleton;
    assert.ok(sk && sk.includes("▮"), `${f} 에 뼈대 칸이 없다`);
  }
});

for (const c of table.cases) {
  test(`공유 열림 표: ${c.name}`, () => {
    const cat = new Catalog(expand(c.levels ?? table.levels).map(levelOf));
    let p = emptyProgress();
    for (const g of c.progress ?? []) {
      for (const n of expand([g.levels])) {
        p = applyRun(p, { levelId: id(n), stars: Object.fromEntries(g.stars.map((k) => [k, "earned"])) });
      }
    }
    const s = unlockState(cat, p);
    assert.deepEqual(s.open, expand(c.open));
    assert.deepEqual(s.hidden, c.hidden);
    assert.deepEqual(s.badges, c.badges);
    const ids = [...new Set([...expand(c.levels ?? table.levels).map(id), ...table.probe])].sort();
    assert.deepEqual(ids.filter((x) => !canEnter(cat, p, x, c.role)), [...c.locked].sort());
    // 지도 칸도 같다: 강사·관리자에겐 있는 단계가 모두 열려 있고, 학생은 isOpen 그대로
    for (const n of cat.numbers) assert.equal(isOpenFor(cat, p, n, c.role), c.role === undefined || c.role === "STUDENT" ? isOpen(cat, p, n) : true);
  });
}

test("잠금 이유: 앞 단계를 풀어야 열리는 칸과 보스방 관문은 이유와 여는 조건을 말한다", () => {
  const p = emptyProgress();
  assert.equal(lockReason(catalog, p, 1), null);
  assert.equal(lockReason(catalog, p, 2), "앞 단계 1-1 을 풀면 열려요");
  assert.equal(lockReason(catalog, run(p, 1, three), 2), null);
  assert.equal(lockReason(catalog, p, 20), "이 층 별 36개를 모으면 열려요 (지금 0개)");
  assert.equal(lockReason(catalog, all3(range(1, 11)), 20), "이 층 별 36개를 모으면 열려요 (지금 33개)");
  assert.equal(lockReason(catalog, p, 50), "준비 중");
  assert.equal(lockReason(new Catalog([...ch1, lv(21)]), p, 21), "앞 층 보스방 1-20 의 출구 별(모든 판에서 출구 도착)을 받으면 열려요");
});

test("잠금 글의 조사는 이름표 끝 숫자 소리에 맞다(#194 9): 2·4·5·9 는 받침 없음, 1·3·6·7·8·0 은 받침", () => {
  const p = emptyProgress();
  const note = (n: number) => enterDeniedNote(catalog, p, `level-${String(n).padStart(3, "0")}`) ?? "";
  assert.equal(lockReason(catalog, p, 3), "앞 단계 1-2 를 풀면 열려요");
  assert.equal(lockReason(catalog, p, 5), "앞 단계 1-4 를 풀면 열려요");
  assert.equal(lockReason(catalog, p, 8), "앞 단계 1-7 을 풀면 열려요");
  assert.match(note(3), /^1-3 은 아직 잠겨/);
  assert.match(note(4), /^1-4 는 아직 잠겨/);
  assert.match(note(7), /^1-7 은 아직 잠겨/);
  assert.match(note(9), /^1-9 는 아직 잠겨/);
  assert.match(note(10), /^1-10 은 아직 잠겨/);
  assert.match(note(20), /^1-20 은 아직 잠겨/);
  // 어느 단계 글에도 받침 없는 숫자 뒤의 을·은, 받침 있는 숫자 뒤의 를·는이 없다
  for (let n = 2; n <= 19; n++) {
    const text = note(n);
    assert.doesNotMatch(text, /(?:[2459]) 을 |(?:[2459]) 은 |(?:[013678]) 를 |(?:[013678]) 는 /, text);
  }
});

test("잠긴 단계 주소로 들어오면 돌려보내며 까닭 한 줄을 말한다(#183 3)", () => {
  const p = emptyProgress();
  assert.equal(enterDeniedNote(catalog, p, "level-001"), null);
  assert.equal(enterDeniedNote(catalog, p, "level-002"), "1-2 는 아직 잠겨 있어요 — 앞 단계 1-1 을 풀면 열려요");
  assert.equal(enterDeniedNote(catalog, p, "level-020"), "1-20 은 아직 잠겨 있어요 — 이 층 별 36개를 모으면 열려요 (지금 0개)");
  assert.match(enterDeniedNote(catalog, p, "level-901") ?? "", /숨은 던전/);
  assert.equal(enterDeniedNote(catalog, run(p, 1, three), "level-002"), null);
});

test("이야기 장면: 처음 이야기는 누구나, 층 사이·본편 끝은 그 층 보스방 출구 별을 받은 뒤에만(#194 10)", () => {
  const p = emptyProgress();
  assert.equal(canSeeScene(p, "intro"), true);
  assert.equal(canSeeScene(p, 1), false);
  assert.equal(canSeeScene(p, "end"), false);
  const boss1 = run(p, 20, { escape: "earned", treasure: "missed", code: "missed" });
  assert.equal(canSeeScene(boss1, 1), true);
  assert.equal(canSeeScene(boss1, 2), false);
  assert.equal(canSeeScene(boss1, "end"), false);
  assert.equal(canSeeScene(run(p, 200, { escape: "earned", treasure: "missed", code: "missed" }), "end"), true);
  assert.equal(canSeeScene(p, "end", "INSTRUCTOR"), true);
  assert.equal(canSeeScene(p, 3, "STUDENT"), false);
});

test("못 보는 장면 주소로 들어온 학생에게 어느 층 보스를 깨야 하는지 한 줄 말한다(#199 7)", () => {
  assert.equal(sceneLockedNote("end"), "10층 보스를 깨면 볼 수 있어요");
  assert.equal(sceneLockedNote(2), "2층 보스를 깨면 볼 수 있어요");
});
