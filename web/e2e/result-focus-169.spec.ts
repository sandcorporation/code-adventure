import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { selectEverything } from "./support/select";
import { mkdirSync } from "node:fs";
import { fastReplay } from "./support/fast-replay";
import { SHOTS } from "./support/shots";

// 리뷰 9바퀴(#169): 잠긴 줄 때문에 버려진 입력의 알림이 함께 뜬 결과 창에서도 초점이 창 안 으뜸 단추로 간다.
const area = (page: Page) => page.locator(".editor-area");
const result = (page: Page) => page.locator("[data-screen=result]");

test("9-2: 전부 지우고 긴 클래스를 새로 쳐 버려진 입력 알림이 뜬 결과 창은 초점이 으뜸 단추에 있다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-162");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await selectEverything(page);
  const long = "// 길게 쓴 글\n".repeat(12);
  await page.keyboard.type(`public class Solution extends Adventure {\n${long}@Override\npublic void onBlocked() {\nhero.turnLeft();\n}\n@Override\npublic void run() {\nhero.step(90);\n}\n}`);
  await page.keyboard.press("Control+Enter");
  await expect(result(page)).toBeVisible({ timeout: 0 });
  await expect(result(page).locator(".note").filter({ hasText: "잠긴 줄 때문에" })).toHaveCount(1);
  await expect(result(page).locator("button.primary")).toBeFocused({ timeout: 0 });
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BUTTON");
  await page.screenshot({ path: `${SHOTS}/9-2-result-focus.png` });
  // 초점이 창 안이라 Enter 는 으뜸 단추(다시)를 눌러 편집기로 돌아간다
  await page.keyboard.press("Enter");
  await expect(area(page)).toBeFocused();
});
