import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fastReplay } from "./support/fast-replay";

// 세계 변형(#71): 41단계는 판 둘(복도가 늘어난 판·첫 복도가 긴 판)이 더 있다. 화면은 기본 판을 보이고, 결과에 놓친 판이 보인다.
// SHOTS_DIR 를 주면 시작·결과 화면을 그 폴더에 사진으로 남긴다.
const SHOTS = process.env.SHOTS_DIR;
const area = (page: Page) => page.locator(".editor-area");
const resultCard = (page: Page) => page.locator("[data-screen=result]");

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

async function runCode(page: Page, code: string): Promise<void> {
  await area(page).fill(code);
  await page.keyboard.press("Control+Enter");
  await expect(resultCard(page)).toBeVisible({ timeout: 60_000 });
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/#/level/level-041");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
});

test("목표에 「모든 판」이 보이고 화면은 기본 판이다", async ({ page }) => {
  await expect(page.locator(".chip.goals")).toContainText("보물 얻기 · 모든 판");
  await shot(page, "1-start");
});

test("걸음 수를 세어 쓴 풀이는 기본 판에서 탈출해도 보물 별을 놓치고 놓친 판이 결과에 보인다", async ({ page }) => {
  test.setTimeout(90_000);
  await runCode(page, "hero.step(5);\nhero.turnRight();\nhero.step(5);");
  const miss = resultCard(page).locator('.row.miss[data-star="treasure"]');
  await expect(miss).toBeVisible();
  await expect(miss.locator(".world")).toHaveText(["복도가 늘어난 판", "첫 복도가 긴 판"]);
  await expect(resultCard(page).locator('.row.ok[data-star="escape"]')).toBeVisible();
  await expect(resultCard(page).locator(".bigstars")).toHaveAttribute("data-stars", "1");
  await shot(page, "2-result-missed-worlds");
});

test("모든 판에서 보물을 줍는 풀이는 3별", async ({ page }) => {
  test.setTimeout(90_000);
  await runCode(
    page,
    "for (int i = 0; i < 12; i++) {\n    if (hero.isBlocked()) {\n        hero.turnRight();\n    }\n    hero.step();\n}",
  );
  await expect(resultCard(page).locator(".bigstars")).toHaveAttribute("data-stars", "3");
  await expect(resultCard(page).locator(".world")).toHaveCount(0);
  await shot(page, "3-result-all-worlds");
});

const CODE = "hero.step(5);\nhero.turnRight();\nhero.step(5);";
const worldCard = (page: Page) => page.locator("[data-screen=world]");

test("놓친 판 이름을 누르면 그 판에서 돌려 본 재생이 나오고, Esc 로 결과로 돌아온다", async ({ page }) => {
  test.setTimeout(90_000);
  await runCode(page, CODE);
  const chip = resultCard(page).locator('.world[data-world="첫 복도가 긴 판"]');
  await expect(chip).toHaveJSProperty("tagName", "BUTTON");
  await chip.click();
  await expect(resultCard(page)).toHaveCount(0);
  await expect(worldCard(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".screen.game")).toHaveAttribute("data-world", "첫 복도가 긴 판");
  await expect(worldCard(page).locator(".row").first()).not.toBeEmpty();
  await expect(worldCard(page).locator(".bigstars")).toHaveCount(0);
  await shot(page, "4-world-view");
  await page.keyboard.press("Escape");
  await expect(resultCard(page)).toBeVisible();
  await expect(page.locator(".screen.game")).not.toHaveAttribute("data-world", /.+/);
  await expect(resultCard(page).locator(".bigstars")).toHaveAttribute("data-stars", "1");
});

test("놓친 판은 키보드만으로 고른다: Tab 으로 이름에 가서 Enter, 다른 놓친 판으로 옮겨 보고 Esc 로 돌아온다", async ({ page }) => {
  test.setTimeout(90_000);
  await runCode(page, CODE);
  const chips = resultCard(page).locator(".world");
  await page.keyboard.press("Tab");
  await expect(chips.first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(worldCard(page)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".screen.game")).toHaveAttribute("data-world", "복도가 늘어난 판");
  // 카드의 다른 놓친 판 이름도 키로 닿는다
  await page.keyboard.press("Tab");
  const other = worldCard(page).locator(".world").first();
  await expect(other).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".screen.game")).toHaveAttribute("data-world", "첫 복도가 긴 판");
  await expect(worldCard(page)).toBeVisible({ timeout: 15_000 });
  await page.keyboard.press("Escape");
  await expect(resultCard(page)).toBeVisible();
});
