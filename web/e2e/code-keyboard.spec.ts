import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";

// 코드 칸의 키보드 길(#125): Esc 한 번은 칸에서 나오기, 두 번째는 단계 떠나기. 잠긴 줄 알림·칸 이름. 힌트 단축키 표기는 Alt+H 하나.
const KEY = "dungeon.progress";
const area = (page: Page) => page.locator(".editor-area");

async function open(page: Page, level: string) {
  await page.goto(`/?level=${level}`);
  await expect(area(page)).toBeFocused();
}

test("Esc 한 번은 코드 칸에서 나오고, 칸 밖 버튼에 Tab 으로 닿고, 한 번 더가 단계 지도다", async ({ page }) => {
  await open(page, "e2e-run");
  await expect(page.locator(".esc-hint")).toContainText("Esc 코드 칸에서 나가기");
  await page.keyboard.press("Escape");
  await expect(area(page)).not.toBeFocused();
  await expect(page.locator("[data-role=level-title]")).toBeVisible(); // 단계를 떠나지 않았다
  await expect(page.locator("[data-role=to-map]")).toBeFocused();
  await expect(page.locator(".esc-hint")).toContainText("Esc 단계 지도");
  // 칸 밖 버튼: 단계 지도 → 실행
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: /^실행/ })).toBeFocused();
  // 되돌아가 글을 이어 쓸 수도 있다(Shift+Tab 으로 칸까지)
  // (사이에 「쓸 수 있는 명령」 목록이 한 걸음 있다 — #203 3)
  for (let i = 0; i < 4 && !(await area(page).evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Shift+Tab");
  await expect(area(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-role=to-map]")).toBeFocused();
  // 한 번 더: 단계 지도
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/#\/map/);
});

test("칸 밖 버튼을 Enter 로 눌러 단계 지도로 간다", async ({ page }) => {
  await open(page, "e2e-run");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/map/);
});

test("자동완성 목록이 떠 있으면 Esc 는 목록만 닫고 칸에 남는다", async ({ page }) => {
  await open(page, "e2e-run");
  await page.keyboard.press("End");
  await page.keyboard.type("hero.");
  await expect(page.locator(".editor-popup li").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".editor-popup")).toBeHidden();
  await expect(area(page)).toBeFocused();
});

test("잠긴 줄에 쓰면 알림이 뜨고, 칸 이름이 잠긴 줄·고칠 줄을 말한다", async ({ page }) => {
  await open(page, "e2e-class");
  const label = await area(page).getAttribute("aria-label");
  expect(label).toMatch(/잠긴 줄: 1–\d+줄/);
  expect(label).toMatch(/고칠 수 있는 줄: \d/);
  await expect(page.locator("[data-role=editor-notice]")).toBeHidden();
  await area(page).evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, 0));
  await page.keyboard.type("x");
  const note = page.locator("[data-role=editor-notice]");
  await expect(note).toBeVisible();
  await expect(note).toContainText("잠긴 줄은 고칠 수 없어요");
  await expect(note).toHaveAttribute("role", "status");
  // 커서가 잠긴 줄 → 고칠 줄로 건너가면 낭독기가 읽는 줄이 바뀐다
  const state = page.locator("[data-role=line-state]");
  await page.keyboard.press("ArrowUp");
  await expect(state).toContainText("잠긴 줄");
  await area(page).evaluate((el: HTMLTextAreaElement) => { const n = el.value.indexOf("\n", el.value.indexOf("run")) + 1; el.setSelectionRange(n, n); });
  await page.keyboard.press("ArrowDown");
  await expect(state).toContainText("고칠 수 있는 줄");
});

test("힌트 단축키는 Alt+H 한 가지로 적혀 있다(띠·버튼·힌트 창)", async ({ page }) => {
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, { "level-001": { stars: { escape: false, treasure: false, code: false }, tries: 3, fails: 3, hints: 0 } }] as const);
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  const open = page.locator("[data-role=open-hint]");
  await expect(open).toBeVisible();
  await expect(open.locator("kbd")).toHaveText("Alt+H");
  // 코드 칸에서 Esc → 칸 밖 첫 버튼은 힌트
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await page.keyboard.press("Enter");
  const hint = page.locator("[data-screen=hint]");
  await expect(hint).toBeVisible();
  await expect(hint.locator("kbd", { hasText: /^H$/ })).toHaveCount(0);
  await expect(hint.locator('[data-hint="skeleton"] kbd')).toHaveText("Alt+H");
  // 창 안에서는 Alt+H 도 H 도 다음 힌트를 연다
  await page.keyboard.press("Alt+h");
  await expect(hint.locator('[data-hint="skeleton"]')).not.toHaveClass(/lock/);
});
