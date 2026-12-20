import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";

// 진행 규칙(#15): 힌트 단계, 숨은 던전 잠금. 진도는 브라우저 저장소에 미리 넣어 둔다.
const KEY = "dungeon.progress";
const star3 = { escape: true, treasure: true, code: true };

async function seed(page: Page, levels: Record<string, unknown>) {
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, levels] as const);
}

test("3번 실패하면 Alt+H 로 힌트가 열리고 H 로 한 단계씩 더 열린다", async ({ page }) => {
  await seed(page, { "level-001": { stars: { escape: false, treasure: false, code: false }, tries: 3, fails: 3, hints: 0 } });
  await page.goto("/#/level/level-001");
  await expect(page.locator(".editor-area")).toBeFocused();
  await page.keyboard.press("Alt+h");
  const hint = page.locator("[data-screen=hint]");
  await expect(hint).toBeVisible();
  await expect(hint.locator('[data-hint="line"]')).not.toHaveClass(/lock/);
  await expect(hint.locator('[data-hint="skeleton"]')).toHaveClass(/lock/);
  await page.keyboard.press("h");
  await expect(hint.locator('[data-hint="skeleton"]')).not.toHaveClass(/lock/);
  await expect(hint.locator('[data-hint="skeleton"] pre')).toContainText("hero.step(▮);");
  await page.keyboard.press("Escape");
  await expect(hint).toHaveCount(0);
  await expect(page.locator(".editor-area")).toBeFocused();
});

test("실패가 모자라면 힌트가 열리지 않는다", async ({ page }) => {
  await seed(page, { "level-001": { stars: { escape: false, treasure: false, code: false }, tries: 2, fails: 2, hints: 0 } });
  await page.goto("/#/level/level-001");
  await expect(page.locator(".editor-area")).toBeFocused();
  await page.keyboard.press("Alt+h");
  await expect(page.locator("[data-screen=hint]")).toHaveCount(0);
});

test("숨은 던전은 챕터를 모두 3별로 끝내기 전엔 주소로도 못 들어간다", async ({ page }) => {
  await page.goto("/#/level/level-901");
  await expect(page.locator("[data-role=level-title]")).toHaveCount(0);
  await expect(page).toHaveURL(/#\/map/);
});

test("챕터를 3별로 끝내면 숨은 던전에 들어갈 수 있다", async ({ page }) => {
  const levels: Record<string, unknown> = {};
  for (let n = 1; n <= 20; n++) levels[`level-${String(n).padStart(3, "0")}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
  await seed(page, levels);
  await page.goto("/#/level/level-901");
  await expect(page.locator("[data-role=level-title]")).toContainText("숨은 던전");
  // 학생 화면에 단계 id·「시험용」이 나오지 않는다(#205 2)
  await expect(page.locator(".task")).not.toContainText(/level-\d+|시험용/);
});

// 잠긴 일반 단계도 주소로는 못 들어간다(#161): 지도가 「잠김」으로 보이는 단계는 지도로 돌려보낸다. 단계를 바로 여는 다른 시험은 앞 단계를 채워 둔다(support/compile-cache)
test.describe("잠긴 단계 주소", () => {
  test.use({ openLevels: false });

  for (const id of ["level-003", "level-081", "level-181"]) {
    test(`${id} 는 앞 단계를 풀기 전엔 주소로도 못 들어가고 지도로 돌아간다`, async ({ page }) => {
      await page.goto(`/#/level/${id}`);
      await expect(page).toHaveURL(/#\/map/);
      await expect(page.locator("[data-role=level-title]")).toHaveCount(0);
      // 그 단계가 든 층의 지도로 가서 「잠김」 칸이 보인다
      await expect(page.locator(`[data-level="${id}"]`)).toHaveClass(/lock/);
    });
  }

  test("앞 단계를 탈출 별로 풀면 같은 주소로 들어간다", async ({ page }) => {
    await seed(page, { "level-002": { stars: { escape: true, treasure: false, code: false }, tries: 1, fails: 0, hints: 0 } });
    await page.goto("/#/level/level-003");
    await expect(page.locator("[data-role=level-title]")).toContainText("1-3");
  });
});
