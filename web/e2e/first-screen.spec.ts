import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";

// 첫 화면은 공용 모형만 기다린다. 장소 모형은 뒤에서 받고, 층 화면은 자기 장소의 것이 올 때까지 기다린다(#113).
const COMMON = new Set(["hero", "monster-skeleton", "monster-bat", "doorway", "spikes", "chest", "key", "exit-stairs"]);
const SLOW_MS = 4000;

/** 공용이 아닌 모형 파일 응답을 늦춘다. */
async function slowPlaceModels(page: Page): Promise<void> {
  await page.route("**/assets/models/*.glb", async (route) => {
    const name = /\/([^/]+)\.glb$/.exec(route.request().url())?.[1] ?? "";
    if (!COMMON.has(name)) await new Promise((r) => setTimeout(r, SLOW_MS));
    await route.continue();
  });
}

test("첫 화면은 장소 모형이 느려도 바로 뜬다", async ({ page }) => {
  await slowPlaceModels(page);
  const t0 = Date.now();
  await page.goto("/");
  await expect(page.locator(".screen").first()).toBeVisible({ timeout: SLOW_MS - 1000 });
  expect(Date.now() - t0).toBeLessThan(SLOW_MS - 500);
});

test("단계 화면은 자기 장소 모형이 오면 그때 뜨고 코드 도형으로 그리지 않는다", async ({ page }) => {
  const warns: string[] = [];
  page.on("console", (m) => { if (m.type() === "warning") warns.push(m.text()); });
  await slowPlaceModels(page);
  await page.goto("/#/level/level-001");
  await expect(page.locator(".screen.game")).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !!(window as unknown as { dungeon?: unknown }).dungeon);
  const sources = await page.evaluate(() => (window as unknown as { dungeon: { stage: { entities(): { source: string }[] } } }).dungeon.stage.entities().map((e) => e.source));
  expect(sources.every((s) => s === "glb")).toBe(true);
  expect(warns.filter((w) => w.includes("코드 도형"))).toEqual([]);
});
