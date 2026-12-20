import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";

// #210 7: 예외 줄(#208)은 JVM 기록(fixtures/exception)으로만 시험했다. 설치본 기본 실행기(브라우저, DUNGEON_RUNNER=teavm)에서도
// 5-20 에서 없는 문 번호를 부르는 `hero.isDoorOpen(2)` 가 난 줄을 카드가 짚는다.
const KEY = "dungeon.progress";
const star3 = { escape: true, treasure: true, code: true };
const area = (page: Page) => page.locator(".editor-area");

test("5-20(브라우저 실행기): 없는 문 번호 isDoorOpen(2) 를 부른 줄을 카드가 짚는다", async ({ page }) => {
  const levels: Record<string, unknown> = {};
  for (let i = 81; i < 100; i++) levels[`level-${String(i).padStart(3, "0")}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, levels] as const);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-100");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  const lines = ["    hero.step();", "    hero.step();", "    hero.turnRight();", "    if (hero.isDoorOpen(2)) {", "        hero.step();", "    }"];
  await area(page).fill(lines.join("\n"));
  await page.keyboard.press("Control+Enter");
  const card = page.locator("[data-screen=result]");
  await expect(card).toBeVisible({ timeout: 45_000 });
  const bad = lines.findIndex((l) => l.includes("isDoorOpen(2)")) + 1;
  await expect(card).toContainText(`예외가 난 곳은 ${bad}번째 줄`);
  await expect(card).not.toContainText("마지막으로 실행한 줄");
});
