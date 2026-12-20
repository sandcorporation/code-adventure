import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";
import { selectEverything } from "./support/select";

// #210 4: 1-1 에서 코드 칸을 통째로 덮어쓰고 마지막 줄을 `// 메모` 로 끝내면 숨은 틀의 `}` 가 그 주석 안으로 들어가
// 「편집기에 안 보이는 부분(맨 위나 맨 아래)에 문제가 있어요 … } 가 모자라요」가 나왔다. 이제 틀이 늘 제 줄에 서서 컴파일되고 실행된다.
const area = (page: Page) => page.locator(".editor-area");

async function open(page: Page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
}

for (const code of ["hero.step(1); // 메모", "hero.step(3); hero.turn(Direction.RIGHT); // hero.step(2);"]) {
  test(`1-1: 마지막 줄 끝 주석 「${code}」 도 컴파일 오류 없이 실행된다`, async ({ page }) => {
    test.setTimeout(60_000);
    await open(page);
    await selectEverything(page);
    await page.keyboard.type(code);
    expect(await area(page).inputValue()).toBe(code);
    await page.keyboard.press("Control+Enter");
    await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 45_000 });
    await expect(page.locator(".diag")).toBeHidden();
    await expect(page.locator("[data-screen=result]")).not.toContainText("안 보이는 부분");
    await expect(page.locator("[data-screen=result]")).not.toContainText("모자라요");
  });
}
