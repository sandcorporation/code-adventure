import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";

// 작은 고침 모음(#183): 1 명령 줄 바꿈 · 3 잠긴 단계 까닭 · 4 준비 중 F10 · 5 빈 별 글자 · 6 aria-modal
const area = (page: Page) => page.locator(".editor-area");
const KEY = "dungeon.progress";

test("1: 쓸 수 있는 명령은 서명 하나가 한 줄 안에 있고 가운데에서 줄이 바뀌지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 700 });
  // 명령이 가장 많이 열리는 단계(10-17). 앞 단계를 푼 진도는 시험 도우미가 채운다
  await page.goto("/#/level/level-197");
  await expect(area(page)).toBeFocused();
  const broken = await page.evaluate(() => {
    const out: string[] = [];
    for (const c of Array.from(document.querySelectorAll<HTMLElement>(".apis code"))) {
      if (c.getClientRects().length > 1) out.push(c.textContent ?? "");
    }
    return out;
  });
  expect(broken).toEqual([]);
});

test.describe("잠금을 그대로 둔다", () => {
  test.use({ openLevels: false });
  test("3: 잠긴 단계 주소를 열면 지도로 돌아가고 까닭 한 줄을 보인다", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/#/level/level-007");
    await expect(page.locator(".screen.map")).toBeVisible();
    await expect(page.locator("[data-role=map-note]")).toContainText("1-7 은 아직 잠겨 있어요");
  });
});

test("4: 컴파일하는 동안 F10 을 또 누르면 준비 중이라고 알린다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await page.evaluate(() => {
    const w = window as unknown as { __ccBuild?: (...a: unknown[]) => Promise<unknown> };
    const orig = w.__ccBuild!;
    w.__ccBuild = (...a) => new Promise((r) => setTimeout(() => r(orig(...a)), 2500));
  });
  await page.keyboard.press("F10");
  await expect(page.locator(".status")).toContainText("한 턴씩", { timeout: 1000 });
  await page.keyboard.press("F10");
  await expect(page.locator("[data-role=level-notice]")).toContainText("준비 중", { timeout: 1000 });
});

test("5·6: 결과 창·힌트 창은 aria-modal 이고 별 0개는 ☆☆☆ 로 읽힌다", async ({ page }) => {
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, { "level-001": { stars: {}, tries: 3, fails: 3, hints: 0 } }] as const);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await area(page).fill("hero.step();");
  await page.keyboard.press("Control+Enter");
  const result = page.locator("[data-screen=result]");
  await expect(result).toBeVisible({ timeout: 0 });
  await expect(result).toHaveAttribute("aria-modal", "true");
  await expect(result.locator(".this-run .bigstars")).toHaveText("☆☆☆");
  await page.keyboard.press("r");
  await expect(area(page)).toBeFocused();
  await page.keyboard.press("Alt+h");
  const hint = page.locator("[data-screen=hint]");
  await expect(hint).toBeVisible();
  await expect(hint).toHaveAttribute("aria-modal", "true");
});
