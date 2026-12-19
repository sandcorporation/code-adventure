import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";

// 단계 화면 안내(#126): 처음 방향 · 새 칸 안내 · 힌트 이름 · 명령 목록과 별 목표의 구조 · 결과 카드의 이번/최고.
const KEY = "dungeon.progress";
const area = (page: Page) => page.locator(".editor-area");
declare global { interface Window { dungeon: { player: { goTo(n: number): void; pause(): void }; stage: { startMarker(): { x: number; z: number; yaw: number; visible: boolean } | null } } } }

test("처음 방향 화살표가 출발 칸 앞에 있고 첫 걸음을 떼면 사라진다", async ({ page }) => {
  await page.goto("/?replay=level-001");
  await page.waitForFunction(() => !!window.dungeon?.stage.startMarker());
  await page.evaluate(() => { window.dungeon.player.pause(); window.dungeon.player.goTo(0); });
  await expect.poll(() => page.evaluate(() => window.dungeon.stage.startMarker()?.visible)).toBe(true);
  await page.evaluate(() => window.dungeon.player.goTo(1));
  await expect.poll(() => page.evaluate(() => window.dungeon.stage.startMarker()?.visible)).toBe(false);
  await page.evaluate(() => window.dungeon.player.goTo(0));
  await expect.poll(() => page.evaluate(() => window.dungeon.stage.startMarker()?.visible)).toBe(true);
});

test("깜박이는 문이 처음 나오는 1-12 에 한 줄 안내가 있다", async ({ page }) => {
  await page.goto("/#/level/level-012");
  await expect(page.locator("[data-role=level-guide]")).toContainText("깜박이는 문");
});

test("쓸 수 있는 명령은 목록이고, 별 목표는 이름 붙은 목록이다", async ({ page }) => {
  await page.goto("/#/level/level-016");
  const list = page.getByRole("list", { name: "쓸 수 있는 명령" });
  await expect(list).toBeVisible();
  expect(await list.getByRole("listitem").count()).toBeGreaterThan(2);
  await expect(list.locator("code", { hasText: "hero.rest()" })).toHaveCount(1);
  await expect(list.locator("code", { hasText: "hero.rest(int n)" })).toHaveCount(1);
  const goals = page.getByRole("list", { name: "별 목표" });
  await expect(goals.getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("group", { name: "턴" })).toHaveCount(1);
});

test("힌트 이름은 학생 말로 풀어 쓰여 있고 뼈대는 명령 목록과 같은 모양이다", async ({ page }) => {
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, { "level-016": { stars: { escape: false, treasure: false, code: false }, tries: 3, fails: 3, hints: 0 } }] as const);
  await page.goto("/#/level/level-016");
  await expect(area(page)).toBeFocused();
  await page.keyboard.press("Alt+h");
  const hint = page.locator("[data-screen=hint]");
  await expect(hint).toContainText("▮ 는 채울 빈칸");
  await expect(hint).toContainText("선생님 화면에 손든 표시");
  await page.keyboard.press("h");
  const skeleton = page.locator('[data-hint="skeleton"]');
  await expect(skeleton).toContainText("hero.rest(▮)");
});

test("결과 카드는 이번 결과와 최고 기록을 갈라 보인다", async ({ page }) => {
  const best = { stars: { escape: true, treasure: true, code: true }, tries: 1, fails: 0, hints: 0 };
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, { "level-001": best }] as const);
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  // 시작 코드(걸음 하나)를 그대로 실행하면 출구에 닿지 못해 이번 결과는 별 0개다.
  await page.keyboard.press("Control+Enter");
  const card = page.locator("[data-screen=result]");
  await expect(card).toBeVisible({ timeout: 45_000 });
  await expect(card.locator("[data-role=this-run] .bigstars")).toHaveAttribute("data-stars", "0");
  await expect(card.locator("[data-role=this-run]")).toContainText("이번");
  await expect(card.locator("[data-role=best-run]")).toContainText("최고 기록");
  await expect(card.locator("[data-role=best-run] .beststars")).toHaveAttribute("data-stars", "3");
  // 같은 실행의 이번 결과 문구(시작 코드 그대로 = 벽에 막힘): 학생 말로 횟수와 줄이 나오고, 별 0개는 3개와 다르게 읽힌다(#161)
  await expect(card).toContainText(/벽에 \d+번 막혔어요 · 마지막으로 막힌 곳은 \d+번째 줄/);
  await expect(card.locator("[data-role=this-run]").getByRole("img", { name: "이번 결과 별 0개" })).toHaveCount(1);
  await expect(card.locator("[data-role=this-run]").getByRole("img", { name: /별 3개/ })).toHaveCount(0);
});
