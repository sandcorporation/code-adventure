import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";

// 멈춤과 코드 잃음(#127): 에셋 목록을 못 받아도 기다리는 화면에 갇히지 않고, 창이 좁아졌다 넓어져도 코드와 채점 결과가 남는다.
const area = (page: Page) => page.locator(".editor-area");
const card = (page: Page) => page.locator("[data-screen=result]");

test("에셋 목록(manifest.json)을 못 받아도 단계 화면이 뜨고 코드 도형으로 이어 간다", async ({ page }) => {
  await page.route("**/assets/manifest.json", (r) => r.abort());
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeVisible();
  await expect(page.locator("[data-role=loading]")).toHaveCount(0);
  await expect(page.locator("[data-role=stage]")).toBeVisible();
});

test("창을 900px 밑으로 줄였다 넓혀도 쓰던 코드가 남는다", async ({ page }) => {
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.type(" // 내 메모");
  const typed = await area(page).inputValue();
  expect(typed).toContain("// 내 메모");
  await page.setViewportSize({ width: 700, height: 800 });
  await expect(page.locator("[data-role=desktop-only]")).toBeVisible();
  await expect(area(page)).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(area(page)).toBeVisible();
  expect(await area(page).inputValue()).toBe(typed);
  await expect(area(page)).toBeFocused();
});

test("채점이 끝난 결과도 줄였다 넓히면 그대로 있다", async ({ page }) => {
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await page.keyboard.press("Control+Enter");
  await expect(card(page)).toBeVisible({ timeout: 45_000 });
  const stars = await card(page).locator("[data-role=this-run] .bigstars").getAttribute("data-stars");
  await page.setViewportSize({ width: 700, height: 800 });
  await expect(page.locator("[data-role=desktop-only]")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(card(page)).toBeVisible();
  await expect(card(page).locator("[data-role=this-run] .bigstars")).toHaveAttribute("data-stars", stars ?? "");
  // 돌아온 뒤에도 키가 듣는다: Esc 는 결과 창을 닫고 단계에 머문다(#161)
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await expect(area(page)).toBeFocused();
});

test("좁은 창에서 다른 곳으로 가면 접어 둔 단계 화면은 버려진다", async ({ page }) => {
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await page.setViewportSize({ width: 700, height: 800 });
  await expect(page.locator("[data-role=desktop-only]")).toBeVisible();
  await page.evaluate(() => { location.hash = "#/map"; });
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator("[data-level=level-001]")).toBeVisible();
  await expect(area(page)).toHaveCount(0);
});
