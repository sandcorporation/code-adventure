import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";

// 14회차 화면 고칠 것(#190): 전체 선택·…
const area = (page: Page) => page.locator(".editor-area");

test("3: 잠긴 줄이 있는 단계에서 Ctrl+A → Delete 는 고칠 수 있는 줄 전체를 지우고, Ctrl+A 를 한 번 더 누르면 글 전체가 골라진다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-101");
  await expect(area(page)).toBeFocused();
  const before = await area(page).inputValue();
  await page.keyboard.press("Control+A");
  const first = await page.evaluate(() => { const a = document.querySelector(".editor-area") as HTMLTextAreaElement; return [a.selectionStart, a.selectionEnd]; });
  expect(first[1] - first[0], "잠긴 줄 말고 고칠 줄만 골라진다").toBeLessThan(before.length);
  await page.keyboard.press("Delete");
  const after = await area(page).inputValue();
  expect(after.length).toBe(before.length - (first[1] - first[0]));
  await expect(page.locator("[data-role=editor-notice]")).toBeHidden();
  // 한 번 더: 글 전체
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+A");
  const all = await page.evaluate(() => { const a = document.querySelector(".editor-area") as HTMLTextAreaElement; return [a.selectionStart, a.selectionEnd, a.value.length]; });
  expect(all).toEqual([0, after.length, after.length]);
});

test("3: 1-1 에서 Ctrl+A → Delete 는 코드 전체를 지운다(맨 끝 줄바꿈 하나만이 아니라)", async ({ page }) => {
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  await expect(area(page)).toHaveValue("");
});

test("4: 소리 단추 이름은 「소리」로 고정이고 상태는 aria-pressed 와 눈에 보이는 켬/끔이다", async ({ page }) => {
  await page.goto("/");
  const b = page.locator("[data-role=sound-toggle]");
  await expect(b).toHaveAccessibleName("소리");
  await expect(b).toHaveAttribute("aria-pressed", "true");
  await expect(b.locator(".toggle-state")).toHaveText("켬");
  await b.click();
  await expect(b).toHaveAccessibleName("소리");
  await expect(b).toHaveAttribute("aria-pressed", "false");
  await expect(b.locator(".toggle-state")).toHaveText("끔");
  await expect(b.locator(".toggle-state")).toBeVisible();
});
