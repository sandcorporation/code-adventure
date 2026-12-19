import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";

// 마우스 없이 키 입력만으로 시험한다.
const area = (page: Page) => page.locator(".editor-area");
const items = (page: Page) => page.locator(".editor-popup li");

async function open(page: Page, level: string) {
  await page.goto(`/?level=${level}`);
  await expect(area(page)).toBeFocused();
}

test("hero. → 목록 → ↓ → Tab 으로 넣는다", async ({ page }) => {
  await open(page, "e2e-run");
  await page.keyboard.press("End");
  await page.keyboard.type("hero.");
  await expect(items(page)).toHaveCount(4);
  // 설명 줄에 매개변수와 뜻
  await expect(items(page).nth(2)).toContainText("step(int n)");
  await expect(items(page).nth(2)).toContainText("n칸 앞으로");
  // 새로 열린 항목(✨)이 위에
  await expect(items(page).first()).toContainText("✨ turnLeft()");
  await expect(items(page).first()).toHaveAttribute("data-new", "true");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(items(page).nth(2)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Tab");
  await expect(page.locator(".editor-popup")).toBeHidden();
  // turnLeft 가 ✨ 로 맨 위, 다음이 step() 이므로 ↓ 두 번이면 step(int n)
  await expect(area(page)).toHaveValue("        hero.step();\n");
  // 인자를 받는 멤버는 괄호 안에 커서가 선다
  await page.keyboard.type("3");
  await expect(area(page)).toHaveValue("        hero.step(3);\n");
});

test("접두어를 치면 목록이 좁혀지고, Esc 로 닫힌다", async ({ page }) => {
  await open(page, "e2e-run");
  await page.keyboard.press("End");
  await page.keyboard.type("hero.turnR");
  await expect(items(page)).toHaveCount(1);
  await expect(items(page).first()).toContainText("turnRight()");
  await page.keyboard.press("Escape");
  await expect(page.locator(".editor-popup")).toBeHidden();
});

test("뼈대를 넣으면 커서가 ▮ 자리에 선다", async ({ page }) => {
  await open(page, "e2e-run");
  await page.keyboard.press("End");
  await page.keyboard.type("fo");
  await expect(items(page).first()).toContainText("✨ for");
  await page.keyboard.press("Tab");
  await expect(area(page)).toHaveValue("        for (int i = 0; i < ; i++) { }\n");
  await page.keyboard.type("5");
  await expect(area(page)).toHaveValue("        for (int i = 0; i < 5; i++) { }\n");
});

test("보이는 범위 밖 입력은 무시된다 (class)", async ({ page }) => {
  await open(page, "e2e-class");
  const before = await area(page).inputValue();
  expect(before).toContain("public class Solution extends Adventure {");
  // 첫 줄(잠긴 클래스 머리)에서 쓰기·지우기
  await page.keyboard.press("Control+Home");
  await page.keyboard.type("x");
  await page.keyboard.press("Delete");
  await page.keyboard.press("End");
  await page.keyboard.type("y");
  await page.keyboard.press("Backspace");
  expect(await area(page).inputValue()).toBe(before);
  // run 머리 줄(잠김)도 같다
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("End");
  await page.keyboard.type("z");
  expect(await area(page).inputValue()).toBe(before);
  // 고칠 수 있는 줄(run 안쪽)은 된다
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("End");
  await page.keyboard.type("hero.step();");
  expect(await area(page).inputValue()).toContain("hero.step();");
});

test("file: import 줄은 잠기고 run 안쪽은 고쳐진다", async ({ page }) => {
  await open(page, "e2e-file");
  const before = await area(page).inputValue();
  // 숨은 머리의 import 줄은 몇 줄이든(kr.sandcorp.dungeon.*, java.util.* …) 모두 잠긴다
  const imports = before.split("\n").filter((l) => l.startsWith("import ")).length;
  expect(imports).toBeGreaterThanOrEqual(2);
  await page.keyboard.press("Control+Home");
  for (let i = 0; i < imports; i++) {
    await page.keyboard.press("End");
    await page.keyboard.type("q");
    expect(await area(page).inputValue()).toBe(before);
    await page.keyboard.press("ArrowDown");
  }
  // run 안쪽(끝에서 세 번째 줄 = 빈 본문 줄)은 된다. 머리가 몇 줄이든 같은 자리다.
  await page.keyboard.press("Control+End");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.type("// 메모\n");
  expect(await area(page).inputValue()).toContain("// 메모");
});

test("Ctrl+Enter 는 실행 사건을 낸다", async ({ page }) => {
  await open(page, "e2e-run");
  await page.keyboard.press("End");
  await page.keyboard.type("hero.step();");
  await page.keyboard.press("Control+Enter");
  const run = await page.evaluate(() => (window as unknown as { __lastRun: { source: string } }).__lastRun);
  expect(run.source).toContain("public class Solution extends Adventure");
  expect(run.source).toContain("hero.step();");
});
