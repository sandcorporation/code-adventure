import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";

// #189: 6·7·9층 보스방 처음 코드에 메서드를 쓸 자리가 있다 — 키보드로 친 메서드가 잠긴 줄에 막히지 않고 들어간다.
const area = (page: Page) => page.locator(".editor-area");
const result = (page: Page) => page.locator("[data-screen=result]");

async function open(page: Page, id: string) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/#/level/${id}`);
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
}

async function caretAfter(page: Page, marker: string) {
  const v = await area(page).inputValue();
  const at = v.indexOf(marker);
  expect(at, `처음 코드에 「${marker}」 자리가 있다`).toBeGreaterThan(-1);
  const end = v.indexOf("\n", at);
  await page.evaluate((a) => (document.querySelector(".editor-area") as HTMLTextAreaElement).setSelectionRange(a, a), end);
}

test("6-20: 보스방에서 메서드를 키보드로 쓸 수 있다(잠긴 줄 때문에 버려지지 않는다)", async ({ page }) => {
  await open(page, "level-120");
  const start = await area(page).inputValue();
  expect(start).toMatch(/void walk\(\) \{[\s\S]*\}\s*@Override\s*public void run\(\)/);
  // 메서드 자리 안에 한 줄을 더하고, 그 뒤에 메서드를 하나 더 만든다
  await caretAfter(page, "// 메서드를 여기에 써요");
  await page.keyboard.type("\nhero.step(10);");
  await page.keyboard.press("Enter");
  expect(await area(page).inputValue()).toContain("hero.step(10);");
  const v = await area(page).inputValue();
  const closing = v.indexOf("}", v.indexOf("hero.step(10);")) + 1;
  await page.evaluate((a) => (document.querySelector(".editor-area") as HTMLTextAreaElement).setSelectionRange(a, a), closing);
  await page.keyboard.type("\n\nvoid back() {\nhero.turnLeft();\n}");
  const typed = await area(page).inputValue();
  expect(typed).toContain("void back()");
  expect(typed.indexOf("void back()")).toBeLessThan(typed.indexOf("public void run()"));
  await page.keyboard.press("Control+Enter");
  await expect(result(page)).toBeVisible({ timeout: 0 });
  await expect(result(page)).not.toContainText("잠긴 줄 때문에");
});

for (const [id, marker, add] of [
  ["level-140", "// 깊이를 돌려주는 메서드", "\nint extra = 1;"],
  ["level-160", "// 열쇠 자리로 가는 메서드", "\nhero.step(5);"],
  ["level-180", "// 막혔을 때 할 일", "\nhero.turnRight();"],
] as const) {
  test(`${id}: 보스방 처음 코드의 메서드 자리에 키보드로 쓴 글이 들어간다`, async ({ page }) => {
    await open(page, id);
    await caretAfter(page, marker);
    await page.keyboard.type(add);
    expect(await area(page).inputValue()).toContain(add.trim());
  });
}
