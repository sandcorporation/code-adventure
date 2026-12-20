import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";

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
