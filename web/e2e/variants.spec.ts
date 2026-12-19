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
