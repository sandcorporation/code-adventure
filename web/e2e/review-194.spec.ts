import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync, readFileSync } from "node:fs";
import { fastReplay } from "./support/fast-replay";
import { EVIDENCE_SHOTS, SHOTS } from "./support/shots";

// 15회차 화면 고칠 것(#194).
const area = (page: Page) => page.locator(".editor-area");
const KEY = "dungeon.progress";
const star3 = { escape: true, treasure: true, code: true };

/** 10-20(보스방)을 열어 둔 진도: 10층 1~19단계 3별 + 10-20 은 `fails` 번 틀림. */
async function openBoss(page: Page, fails: number) {
  const levels: Record<string, unknown> = {};
  for (let i = 181; i < 200; i++) levels[`level-${i}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
  levels["level-200"] = { stars: {}, tries: fails, fails, hints: 0 };
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, levels] as const);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-200");
  await expect(area(page)).toBeFocused();
}

test("7: 10-20 에서 두 번 틀린 뒤 키보드만으로 Alt+H 를 누르면 힌트 창이 열린다", async ({ page }) => {
  await openBoss(page, 2);
  await page.keyboard.press("Alt+h");
  await expect(page.locator("[data-screen=hint]")).toBeVisible();
});

/** 컴파일은 되지만 못 푸는 코드: Careful 이 act 를 채우고, 주문 짝은 비어 있어 실행이 예외로 끝난다. */
async function fillWrong(page: Page) {
  const v = await area(page).inputValue();
  const at = v.indexOf("class Careful extends Walker implements Strategy {\n") + "class Careful extends Walker implements Strategy {\n".length;
  await page.evaluate((p) => (document.querySelector(".editor-area") as HTMLTextAreaElement).setSelectionRange(p, p), at);
  await page.keyboard.insertText("    public void act(Hero hero) {\n        hero.step();\n    }\n");
}


test("7: 컴파일 오류가 떠 있는 10-20 에서도 Alt+H 가 열린다", async ({ page }) => {
  test.setTimeout(90_000);
  await openBoss(page, 2);
  await page.keyboard.press("Control+Enter");
  await expect(page.locator(".diag")).toBeVisible({ timeout: 45_000 });
  await page.keyboard.press("Alt+h");
  await expect(page.locator("[data-screen=hint]")).toBeVisible();
});

test("7: 10-20 처음 코드(컴파일 오류)에서 Alt+H 를 누르면 왜 안 열리는지 말한다", async ({ page }) => {
  test.setTimeout(90_000);
  await openBoss(page, 0);
  await page.keyboard.press("Control+Enter");
  await expect(page.locator(".diag")).toBeVisible({ timeout: 45_000 });
  await page.keyboard.press("Alt+h");
  await expect(page.locator(".status")).toContainText("힌트는 2번 더 틀리면 열려요");
  await expect(page.locator(".status")).toContainText("컴파일 오류는 틀린 횟수에 안 세요");
  await expect(page.locator("[data-screen=hint]")).toHaveCount(0);
});

test("7: 10-20 결과 창에서 Alt+H 를 누르면 곧바로 힌트 창이 열린다", async ({ page }) => {
  test.setTimeout(90_000);
  await openBoss(page, 1);
  await fastReplay(page);
  await fillWrong(page);
  await page.keyboard.press("Control+Enter");
  await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 45_000 });
  await page.keyboard.press("Alt+h");
  await expect(page.locator("[data-screen=hint]")).toBeVisible();
});

const KEYS = "dungeon.progress";
async function openFloorBoss(page: Page, chapter: number) {
  const levels: Record<string, unknown> = {};
  for (let i = 1; i < 20; i++) levels[`level-${String((chapter - 1) * 20 + i).padStart(3, "0")}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEYS, levels] as const);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/#/level/level-${String(chapter * 20).padStart(3, "0")}`);
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
}

/** 판의 오른쪽 끝 칸(맨 윗줄·맨 아랫줄)이 화면 어디에 그려지는지(px)와 결과 카드의 왼쪽 끝. */
async function boardRightVsCard(page: Page, cols: number, rows: number) {
  return page.evaluate(([c, r]) => {
    const d = (window as unknown as { dungeon: { stage: { cellScreen(c: { x: number; y: number }): { x: number; y: number } } } }).dungeon;
    const view = document.querySelector("[data-screen=result]")!.parentElement!.getBoundingClientRect();
    const xs = [0, (r as number) - 1].map((y) => view.left + d.stage.cellScreen({ x: (c as number) - 1, y }).x * view.width);
    return { boardRight: Math.max(...xs), cardLeft: document.querySelector("[data-screen=result] .card")!.getBoundingClientRect().left };
  }, [cols, rows]);
}

for (const chapter of [4, 5]) {
  test(`3: ${chapter}-20 결과 카드가 판 오른쪽을 덮지 않는다(1366×768)`, async ({ page }) => {
    test.setTimeout(90_000);
    mkdirSync(SHOTS, { recursive: true });
    const lv = JSON.parse(readFileSync(new URL(`../../levels/level-${String(chapter * 20).padStart(3, "0")}.json`, import.meta.url), "utf8")) as { map: string[] };
    await openFloorBoss(page, chapter);
    const dist = () => page.evaluate(() => (window as unknown as { dungeon: { stage: { cameraInfo(): { dist: number } } } }).dungeon.stage.cameraInfo().dist);
    const full = await dist();
    await area(page).fill("    hero.step(2);");
    await page.keyboard.press("Control+Enter");
    await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 45_000 });
    // 카메라가 카드 자리를 비운 다음 프레임이 그려지길 사건으로 기다린다
    await expect.poll(async () => { const g = await boardRightVsCard(page, lv.map[0].length, lv.map.length); return g.cardLeft - g.boardRight; }).toBeGreaterThan(0);
    await page.waitForTimeout(EVIDENCE_SHOTS ? 300 : 0);
    await page.screenshot({ path: `${SHOTS}/3-${chapter}-20-card.png` });
    // 카드를 닫으면 판은 원래 폭으로 돌아온다
    expect(await dist()).toBeGreaterThan(full);
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-screen=result]")).toHaveCount(0);
    await expect.poll(dist).toBeCloseTo(full, 3);
  });
}
