import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";

// 키 동작(#128): 끝에서 Space 는 상태 글이 말하는 대로, 선생님 부르기 확인은 H 로 건너뛰지 않고, 홈의 첫 초점은 「로그인」.
const KEY = "dungeon.progress";
const area = (page: Page) => page.locator(".editor-area");
declare global { interface Window { __calls: number } }

test("F10 으로 끝에 닿으면 상태 글이 「처음부터 다시 보기」라 하고 Space 가 그대로 한다", async ({ page }) => {
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  const root = page.locator(".screen.game");
  const turns = async () => Number(await root.getAttribute("data-total"));
  await page.keyboard.press("F10");
  await expect(root).toHaveAttribute("data-total", /[1-9]/, { timeout: 45_000 });
  const total = await turns();
  // 한 턴씩 끝까지: 턴이 data-turn 에 닿길 기다린 뒤 다음 F10
  for (let n = 1; n < total; n++) {
    await expect(root).toHaveAttribute("data-turn", String(n));
    await expect(root).toHaveAttribute("data-playing", "false");
    await page.keyboard.press("F10");
  }
  await expect(root).toHaveAttribute("data-turn", String(total));
  await expect(root).toHaveAttribute("data-playing", "false");
  const status = page.locator(".status");
  await expect(status).toContainText("Space 처음부터 다시 보기");
  await expect(status).not.toContainText("이어 보기");
  await page.keyboard.press(" ");
  // 글대로 0턴부터 다시 재생한다
  await expect(root).toHaveAttribute("data-playing", "true");
  await expect.poll(async () => Number(await root.getAttribute("data-turn"))).toBeLessThan(total);
});

test("선생님 부르기 확인이 떠 있을 때 H 는 확인을 건너뛰지 않는다", async ({ page }) => {
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, { "level-001": { stars: { escape: false, treasure: false, code: false }, tries: 3, fails: 3, hints: 0 } }] as const);
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await page.evaluate(() => { window.__calls = 0; document.addEventListener("dungeon:teacher-call", () => { window.__calls++; }); });
  await page.keyboard.press("Alt+h");
  const hint = page.locator("[data-screen=hint]");
  await expect(hint).toBeVisible();
  await page.keyboard.press("h"); // 2 · 답안 모양
  await expect(hint.locator('[data-hint="skeleton"]')).not.toHaveClass(/lock/);
  await page.keyboard.press("h"); // 3 · 선생님 부르기 → 확인
  const confirm = page.getByLabel("선생님을 부를까요");
  await expect(confirm).toBeVisible();
  await page.keyboard.press("h");
  await page.keyboard.press("Alt+h");
  await expect(confirm).toBeVisible();
  expect(await page.evaluate(() => window.__calls)).toBe(0);
  // Enter 로 확인해야 부른다
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => window.__calls)).toBe(1);
});

test("홈의 첫 초점은 로그인이고 Enter 는 로그인 화면을 연다", async ({ page }) => {
  await page.goto("/");
  const login = page.locator("[data-role=login]");
  await expect(login).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("아이디")).toBeVisible();
  await expect(area(page)).toHaveCount(0);
});
