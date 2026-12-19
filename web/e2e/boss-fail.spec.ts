import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";
import { fastReplay } from "./support/fast-replay";

// 보스방 실패(#138): 문·함정·몬스터로 끝난 판은 그 일이 난 줄과 몇 턴 일찍/늦게였는지 실마리를 주고,
// 결과 카드는 모험가가 서 있는 칸을 덮지 않는다. 실제 틀린 코드를 돌린다(1-20 · 5-20).
const KEY = "dungeon.progress";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/rv3w-shots";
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

/** method 단계는 `@Override` 와 `run()` 머리 줄이 잠겨 있어 머리를 그대로 두고 고쳐야 한다. */
const withHeader = (code: string, indent = "    ") => code.replace("public void run() {", `${indent}@Override\n${indent}public void run() {`);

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

// 5-20 나선 뒤 rest(k) 로 때를 어긋나게 걷는다: k=3 문 · 4 함정 · 5 몬스터
for (const [rest, note, shot] of [[3, /문이 닫히는 순간/, "5-20-door"], [4, /함정이 켜지는 순간/, "5-20-trap"], [5, /몬스터와 마주친/, "5-20-monster"]] as const) {
  test(`5-20: rest(${rest}) 뒤 부딪히면 그 줄과 장치 주기·지금 쉬는 값을 알려 주고 카드가 그 칸을 덮지 않는다`, async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true });
    await openBoss(page, 5);
    await runCode(page, `${spiral}    hero.rest(${rest});\n    hero.step(10);`);
    const card = page.locator("[data-screen=result]");
    await page.screenshot({ path: `${SHOTS}/${shot}-fail.png` });
    await expect(card).toContainText(note);
    await expect(card).toContainText(/\d+번째 줄/);
    await expect(card).toContainText(/(문은 \d+턴 열리고 \d+턴 닫혀요|함정은 \d+턴 켜지고 \d+턴 꺼져요|몬스터는 \d+턴마다)/);
    await expect(card).toContainText(`쉬는 줄(${spiral.split("\n").length}번째 줄)은 지금 ${rest}턴이에요`);
    await expectSpotUncovered(page);
  });
}

// ── 1-20 초5 학생이 쓸 법한 틀린 코드(#142): 실마리가 실제로 멈춘 곳과 고친 효과를 바르게 짚는다 ─────────────
const toDoor = "    hero.step(4);\n    hero.turnRight();\n    hero.step(4);\n    hero.turnLeft();\n";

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

// rest 값마다 새 화면에서 돌려 문장을 모은다(같은 화면에 다시 들어가면 해시만 같아 다시 열리지 않는다)
const said = new Map<number, string>();
for (const rest of [1, 2, 5]) {
  test(`1-20: 앞 문에 막히고 rest(${rest}) 를 쓰면 그 값에 맞는 문장이 나온다`, async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true });
    await openBoss(page, 1);
    await runCode(page, `${toDoor}    hero.rest(${rest});\n    hero.step(10);`);
    said.set(rest, (await page.locator("[data-screen=result] .card").innerText()).replace(/\s+/g, " "));
    await page.screenshot({ path: `${SHOTS}/1-20-fail-rest${rest}.png` });
    await expect(page.locator("[data-screen=result]")).not.toContainText(/벽에 \d+번 막혔어요/);
    if (rest === 1) expect(said.get(1)).toMatch(/그 전에 닫힌 문에 1번 막히기도 했어요/);
    // 지금 쉬는 값과 문 주기로 말해 다음 시도를 고를 수 있다(값마다 문장이 다르다)
    expect(said.get(rest)).toMatch(new RegExp(`쉬는 줄\\(5번째 줄\\)은 지금 ${rest}턴이에요`));
    expect(said.get(rest)).toMatch(/문은 4턴 열리고 2턴 닫혀요/);
  });
}

test("1-20: 문 칸 위에서 쉬다 끼면 「일찍 닿으면」이 아니라 머문 시간을 말한다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBoss(page, 1);
  await runCode(page, `${toDoor}    hero.rest(2);\n    hero.step();\n    hero.rest(3);\n    hero.step(10);`);
  const card = page.locator("[data-screen=result]");
  await page.screenshot({ path: `${SHOTS}/1-20-fail-door-rest.png` });
  await expect(card).toContainText("문 칸 위에서 쉬다가 닿은 지 3턴째에 문이 닫혔어요 · 문은 4턴 열리고 2턴 닫혀요 · 2턴까지만 더 머물면 지나가요");
  await expect(card).not.toContainText("일찍 닿");
});

// ── 리뷰 5바퀴(#150·#151): 1-20 닫힌 문·처음 연 화면, 열쇠 단계·6-20 턴 한도 ─────────────

test("1-20: 처음 열면 무엇을 하는 곳인지 설명이 보이고, 예전 빈 제출을 서버가 돌려줘도 지워지지 않는다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  const old = "import kr.sandcorp.dungeon.*;\nimport java.util.*;\n\npublic class Solution extends Adventure {\n    @Override\n    public void run() {\n        \n    }\n}\n";
  await openBoss(page, 1, 0, old);
  await expect(area(page)).toHaveValue(/보스방이에요/);
  await expect(area(page)).toHaveValue(/위에서부터 걸을 칸 수와 돌 방향/);
  await page.screenshot({ path: `${SHOTS}/1-20-first-open.png` });
});

test("1-20: 닫힌 문으로 걸어 들어가다 막히면 벽이 아니라 문이라 말하고 그 줄을 짚는다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBoss(page, 1, 3);
  await runCode(page, `${toDoor}    hero.step(3);`);
  const card = page.locator("[data-screen=result]");
  await expect(card).toContainText("닫힌 문에 2번 막혔어요 · 마지막으로 막힌 곳은 5번째 줄");
  await expect(card).toContainText("5번째 줄의 걸음 3번 가운데 2번은 닫힌 문 앞이라 걷지 못했어요");
  await expect(card).not.toContainText("벽에");
  await page.screenshot({ path: `${SHOTS}/1-20-fail-door-walk.png` });
  await page.keyboard.press("Alt+h");
  await expect(page.locator("[data-screen=hint]")).toContainText("5번째 줄");
});

test("1-20: 모퉁이에서 방향을 못 돌고 벽을 밀면 그 방향 앞이 벽이라고 말한다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBoss(page, 1);
  await runCode(page, "    hero.step(4);\n    hero.turnRight();\n    hero.step(4);\n    hero.step(3);\n    hero.step(3);");
  const card = page.locator("[data-screen=result]");
  await expect(card).toContainText(/벽에 \d+번 막혔어요 · 마지막으로 막힌 곳은 4번째 줄/);
  await expect(card).toContainText("길이 이어진 쪽을 보고 있는지");
  await page.screenshot({ path: `${SHOTS}/1-20-fail-no-turn.png` });
});

test("1-20: 쉬느라 턴 한도에 걸리면 턴을 어디에 썼는지 말한다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBoss(page, 1);
  await runCode(page, `${toDoor}    hero.rest(20);\n    hero.rest(20);\n    hero.rest(20);`);
  const card = page.locator("[data-screen=result]");
  await expect(card).toContainText(/턴을 쓴 곳 · 쉬기 \d+턴/);
  await expect(card).toContainText(/가장 턴을 많이 쓴 곳은 5번째 줄\(20턴\)/);
  await page.screenshot({ path: `${SHOTS}/1-20-fail-turn-limit.png` });
});

test("6-20: 턴 한도에 걸리면 쉬는 턴이 대부분이라고 말한다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await openBoss(page, 6);
  await runCode(page, withHeader("public void run() {\n    boolean right = true;\n    for (int i = 0; i < 100; i++) {\n        if (hero.isTrapAhead() || hero.isEnemyAhead()) {\n            hero.rest(3);\n        } else if (hero.canStep()) {\n            hero.step();\n        } else {\n            if (right) { hero.turnRight(); } else { hero.turnLeft(); }\n            right = !right;\n        }\n    }\n}"));
  const card = page.locator("[data-screen=result]");
  await expect(card).toContainText("턴 한도(120)");
  await expect(card).toContainText("쉬기 118턴");
  await expect(card).toContainText("쉬는 턴이 대부분이에요");
  await page.screenshot({ path: `${SHOTS}/6-20-fail-turn-limit.png` });
});


test("8-1 열쇠 단계: 순서대로 줍지 못한 실패도 막힌·마지막 줄을 알려 준다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-141");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  // 잠긴 머리 줄이 바뀐 구간 안에 끼면 편집기가 되돌리므로, 머리까지는 그대로 두고 그 뒤 몸통만 바꾼다.
  const cur = await area(page).inputValue();
  const head = cur.slice(0, cur.indexOf("public void run() {") + "public void run() {".length);
  await runCode(page, `${head}\n        int[] xs = {2, 6, 10};\n        int[] ys = {6, 3, 3};\n        for (int k = 0; k < xs.length; k++) {\n            goX(xs[k]);\n            goY(ys[k]);\n            goY(6);\n        }\n        goX(11);\n    }\n`);
  const card = page.locator("[data-screen=result]");
  await expect(card).toContainText("열쇠를 순서대로 다 줍지 못해");
  await expect(card).toContainText(/마지막으로 실행한 줄은 \d+번째 줄이에요/);
  await expect(card).not.toContainText("출구까지 더 가야");
  await page.screenshot({ path: `${SHOTS}/8-1-keys-fail.png` });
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
