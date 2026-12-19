import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { fastReplay } from "./support/fast-replay";

// 보스방 실패(#138): 문·함정·몬스터로 끝난 판은 그 일이 난 줄과 몇 턴 일찍/늦게였는지 실마리를 주고,
// 결과 카드는 모험가가 서 있는 칸을 덮지 않는다. 실제 틀린 코드를 돌린다(1-20 · 5-20).
const KEY = "dungeon.progress";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/rv3w-shots";
const star3 = { escape: true, treasure: true, code: true };
const area = (page: Page) => page.locator(".editor-area");

/** 그 층의 1~19단계를 모두 3별로 해 보스방을 연다. */
async function openBoss(page: Page, chapter: number): Promise<string> {
  const levels: Record<string, unknown> = {};
  for (let i = 1; i < 20; i++) levels[`level-${String((chapter - 1) * 20 + i).padStart(3, "0")}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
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
  await expect(card).toContainText(/\d+턴 (일찍|늦게)/);
  await expectSpotUncovered(page);
});

const spiral = "    int n = 1;\n    for (int i = 0; i < 4; i++) {\n        hero.step(n);\n        hero.turn(Direction.RIGHT);\n        n++;\n    }\n";

// 5-20 나선 뒤 rest(k) 로 때를 어긋나게 걷는다: k=3 문 · 4 함정 · 5 몬스터
for (const [rest, note, shot] of [[3, /문이 닫히는 순간/, "5-20-door"], [4, /함정이 켜지는 순간/, "5-20-trap"], [5, /몬스터와 마주친/, "5-20-monster"]] as const) {
  test(`5-20: rest(${rest}) 뒤 부딪히면 그 줄과 몇 턴 일찍/늦게였는지를 알려 주고 카드가 그 칸을 덮지 않는다`, async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true });
    await openBoss(page, 5);
    await runCode(page, `${spiral}    hero.rest(${rest});\n    hero.step(10);`);
    const card = page.locator("[data-screen=result]");
    await page.screenshot({ path: `${SHOTS}/${shot}-fail.png` });
    await expect(card).toContainText(note);
    await expect(card).toContainText(/\d+번째 줄/);
    await expect(card).toContainText(/\d+턴 (일찍|늦게)/);
    await expectSpotUncovered(page);
  });
}
