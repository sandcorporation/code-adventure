import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";
import { fastReplay } from "./support/fast-replay";
import { SHOTS } from "./support/shots";

// 보스방 실패(#138): 문·함정·몬스터로 끝난 판은 그 일이 난 줄과 몇 턴 일찍/늦게였는지 실마리를 주고,
// 결과 카드는 모험가가 서 있는 칸을 덮지 않는다. 실제 틀린 코드를 돌린다(1-20 · 5-20).
// 문장 갈래(rest 값별·문 위에서 쉬기·닫힌 문 걷기·방향 못 돌림·턴 한도·6-20·8-1 열쇠 순서)는 실제 엔진 기록으로 단위 시험이 본다:
// boss-fail-notes.test.ts · door-notes.test.ts · clue-notes.test.ts · fail-note.test.ts. 여기엔 화면을 지나는 흐름만 둔다.
const KEY = "dungeon.progress";
const star3 = { escape: true, treasure: true, code: true };
const area = (page: Page) => page.locator(".editor-area");

/** 그 층의 1~19단계를 모두 3별로 해 보스방을 연다. */
async function openBoss(page: Page, chapter: number, bossFails = 0, lastCode?: string): Promise<string> {
  const levels: Record<string, unknown> = {};
  for (let i = 1; i < 20; i++) levels[`level-${String((chapter - 1) * 20 + i).padStart(3, "0")}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
  if (bossFails > 0 || lastCode !== undefined) levels[`level-${String(chapter * 20).padStart(3, "0")}`] = { stars: {}, tries: bossFails, fails: bossFails, hints: 0, ...(lastCode === undefined ? {} : { lastCode }) };
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, levels] as const);
  const id = `level-${String(chapter * 20).padStart(3, "0")}`;
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/#/level/${id}`);
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  return id;
}

async function runCode(page: Page, body: string) {
  await area(page).fill(body);
  await page.keyboard.press("Control+Enter");
  // 재생은 fastReplay 로 빠르다. 결과 화면이 나오는 것을 사건으로 기다리고, 끊는 것은 칸 한도(15초) 하나다.
  await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 0 });
}

/** 결과 카드 상자와 모험가가 선 칸의 화면 위치가 겹치지 않는다. */
async function expectSpotUncovered(page: Page) {
  const gap = await page.evaluate(() => {
    const last = (window as unknown as { __lastTrace?: unknown }).__lastTrace;
    void last;
    const view = document.querySelector("[data-screen=result]")!.parentElement!.getBoundingClientRect();
    const card = document.querySelector("[data-screen=result] .card")!.getBoundingClientRect();
    const hero = (window as unknown as { dungeon: { stage: { cellScreen(c: { x: number; y: number }): { x: number; y: number } }; player: { poseAt(n: number): { x: number; y: number }; total: number } } }).dungeon;
    const cell = hero.player.poseAt(hero.player.total);
    const p = hero.stage.cellScreen(cell);
    const x = view.left + p.x * view.width;
    const y = view.top + p.y * view.height;
    return { dx: Math.max(card.left - x, x - card.right), dy: Math.max(card.top - y, y - card.bottom) };
  });
  expect(Math.max(gap.dx, gap.dy), `카드가 모험가 칸을 덮는다: ${JSON.stringify(gap)}`).toBeGreaterThan(0);
}

test("1-20: 문에 끼면 그 줄과 몇 턴 일찍/늦게였는지를 알려 주고 카드가 그 칸을 덮지 않는다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBoss(page, 1);
  await runCode(page, "    hero.step(4);\n    hero.turnRight();\n    hero.step(4);\n    hero.turnLeft();\n    hero.step(10);");
  const card = page.locator("[data-screen=result]");
  await page.screenshot({ path: `${SHOTS}/1-20-fail.png` });
  await expect(card).toContainText(/\d+번째 줄/);
  await expect(card).toContainText(/문은 \d+턴 열리고 \d+턴 닫혀요/);
  await expect(card).toContainText("지금은 쉬는 턴이 없어요");
  await expectSpotUncovered(page);
});

const spiral = "    int n = 1;\n    for (int i = 0; i < 4; i++) {\n        hero.step(n);\n        hero.turn(Direction.RIGHT);\n        n++;\n    }\n";

// 5-20 나선 뒤 rest(3) 로 문 때를 어긋나게 걷는다. 함정(rest 4)·몬스터(rest 5)·문 값(rest 1·2·5)별 문장은 단위 시험(boss-fail-notes.test.ts, 실제 엔진 기록)이 본다.
// 여기서는 결과 카드가 모험가 칸을 덮지 않는 화면 배치만 5층 지도에서 한 번 본다.
test("5-20: rest(3) 뒤 부딪히면 그 줄과 장치 주기·지금 쉬는 값을 알려 주고 카드가 그 칸을 덮지 않는다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBoss(page, 5);
  await runCode(page, `${spiral}    hero.rest(3);\n    hero.step(10);`);
  const card = page.locator("[data-screen=result]");
  await page.screenshot({ path: `${SHOTS}/5-20-door-fail.png` });
  await expect(card).toContainText(/문이 닫히는 순간/);
  await expect(card).toContainText(/\d+번째 줄/);
  await expect(card).toContainText(/문은 \d+턴 열리고 \d+턴 닫혀요/);
  await expect(card).toContainText(`쉬는 줄(${spiral.split("\n").length}번째 줄)은 지금 3턴이에요`);
  await expectSpotUncovered(page);
});

// 리뷰 17바퀴(#199 5·6): 10-20 에서 보스의 주문만 외치면 「맞지 않는 주문」과 주문 이름을 아는 길을, 6-20 에서 턴 한도로 지면 막다른 길 횟수·자리를 카드가 말한다.
const SPELL_CODE = "public class Solution extends Adventure {\n    @Override\n    public void run() {\n        Map<String, Strategy> actions = new HashMap<>();\n        actions.put(\"go\", new Careful());\n        actions.put(\"open\", new Opener());\n        actions.put(\"left\", new Turn(Direction.LEFT));\n        actions.put(\"right\", new Turn(Direction.RIGHT));\n        String[] script = {\"go\", \"open\", \"go\", \"right\", \"go\", \"open\", \"go\", \"right\", \"go\", \"open\", \"go\"};\n        for (String word : script) {\n            actions.get(word).act(hero);\n        }\n    }\n}\n\nclass Walker {\n    void pause(Hero hero) {\n        hero.rest(2);\n    }\n}\n\nclass Careful extends Walker implements Strategy {\n    public void act(Hero hero) {\n        int blocked = 0;\n        while (blocked < 2) {\n            if (hero.isTrapAhead() || hero.isEnemyAhead()) {\n                pause(hero);\n            } else if (hero.isBlocked()) {\n                pause(hero);\n                blocked++;\n            } else {\n                hero.step();\n                blocked = 0;\n            }\n        }\n    }\n}\n\nclass Opener implements Strategy {\n    String[] gates = {\"첫째 문\", \"둘째 문\", \"셋째 문\"};\n    int next = 0;\n\n    public void act(Hero hero) {\n        if (hero.isBlocked()) {\n            hero.cast(hero.getSpell());\n        }\n        next++;\n    }\n}\n\nclass Turn implements Strategy {\n    Direction side;\n\n    Turn(Direction side) {\n        this.side = side;\n    }\n\n    public void act(Hero hero) {\n        hero.turn(side);\n    }\n}\n";
// 6-20 은 `@Override`·`public void run() {` 두 줄이 잠겨 있어, 한 번에 고치는 구간은 하나여야 한다: walk 메서드를 먼저, 그 다음 run 안쪽을 채운다
const DEAD_END_WALK = ["void walk() {", "    while (hero.isTrapAhead() || hero.isEnemyAhead()) hero.rest(1);", "    if (hero.canStep()) hero.step(); else hero.turnRight();", "}"];
const DEAD_END_RUN = ["        for (int i = 0; i < 200; i++) walk();", "    }", ""];

test("10-20: 문 앞에서 맞지 않는 주문을 외치면 카드가 그렇게 말하고 주문서·getSpell 길을 알려 준다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBoss(page, 10);
  const withImports = (await area(page).inputValue()).startsWith("import");
  await runCode(page, withImports ? "import kr.sandcorp.dungeon.*;\nimport java.util.*;\n\n" + SPELL_CODE : SPELL_CODE);
  const card = page.locator("[data-screen=result]");
  await page.screenshot({ path: `${SHOTS}/10-20-spell-fail.png` });
  await expect(card).toContainText("문 앞에서 맞지 않는 주문을 외웠어요");
  await expect(card).toContainText("hero.getSpellBook()");
  await expect(card).toContainText("hero.getSpell()");
});

test("6-20: 턴 한도(75)로 지면 막다른 길에 들어간 횟수와 자리(열·행)를 카드가 말한다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBoss(page, 6);
  const start = (await area(page).inputValue()).split("\n");
  const closeWalk = start.findIndex((l) => l.trim() === "}");
  await area(page).fill([...DEAD_END_WALK, ...start.slice(closeWalk + 1)].join("\n"));
  const mid = (await area(page).inputValue()).split("\n");
  const runAt = mid.findIndex((l) => l.includes("public void run()"));
  await runCode(page, [...mid.slice(0, runAt + 1), ...DEAD_END_RUN].join("\n"));
  const card = page.locator("[data-screen=result]");
  await page.screenshot({ path: `${SHOTS}/6-20-dead-end.png` });
  await expect(card).toContainText(/막다른 길에 \d+번 들어갔어요 · \d+열 \d+행/);
});

// ── 1-20 초5 학생이 쓸 법한 틀린 코드(#142): 실마리가 실제로 멈춘 곳과 고친 효과를 바르게 짚는다 ─────────────
test("1-20: 모퉁이 한 칸 앞에서 멈춰 벽을 밀면 처음 막힌 줄(5번째)을 짚고 힌트도 같은 줄을 보여 준다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBoss(page, 1, 3);
  await runCode(page, "    hero.step(4);\n    hero.turnRight();\n    hero.step(3);\n    hero.turnLeft();\n    hero.step();\n    hero.step();\n    hero.step();");
  const card = page.locator("[data-screen=result]");
  await expect(card).toContainText("벽에 3번 막혔어요 · 마지막으로 막힌 곳은 5번째 줄");
  await expect(card).not.toContainText("7번째 줄 ·");
  await expect(card).toContainText("막히기 전에 마지막으로 걸어간 곳은 3번째 줄");
  await page.screenshot({ path: `${SHOTS}/1-20-fail-corner.png` });
  await page.keyboard.press("Alt+h");
  await expect(page.locator("[data-screen=hint]")).toContainText("5번째 줄");
});

// ── 리뷰 5바퀴(#150·#151): 1-20 처음 연 화면, 빈 실행 뒤 힌트 ─────────────

test("1-20: 처음 열면 무엇을 하는 곳인지 설명이 보이고, 예전 빈 제출을 서버가 돌려줘도 지워지지 않는다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  const old = "import kr.sandcorp.dungeon.*;\nimport java.util.*;\n\npublic class Solution extends Adventure {\n    @Override\n    public void run() {\n        \n    }\n}\n";
  await openBoss(page, 1, 0, old);
  await expect(area(page)).toHaveValue(/보스방이에요/);
  await expect(area(page)).toHaveValue(/위에서부터 걸을 칸 수와 돌 방향/);
  await page.screenshot({ path: `${SHOTS}/1-20-first-open.png` });
});

test("10-2: 아무 명령도 안 불러 움직이지 않으면 힌트 1단계도 그렇게 말한다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, { "level-182": { stars: {}, tries: 3, fails: 3, hints: 0 } }] as const);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-182");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await page.keyboard.press("Control+Enter");
  await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 0 });
  await expect(page.locator("[data-screen=result]")).toContainText("모험가가 한 번도 움직이지 않았어요");
  await page.screenshot({ path: `${SHOTS}/10-2-empty-fail.png` });
  await page.keyboard.press("h");
  await expect(page.locator("[data-screen=hint]")).toContainText("한 번도 움직이지 않았어요");
  await expect(page.locator("[data-screen=hint]")).not.toContainText("실행해 본 뒤에 다시 열면");
  await page.screenshot({ path: `${SHOTS}/10-2-hint1.png` });
});
