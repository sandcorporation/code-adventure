import { expect, test } from "./support/compile-cache";

type Dungeon = {
  player: { state(): { finished: boolean; playing: boolean }; pause(): void; goTo(n: number): void; play(): void; setSpeed(v: number): void };
  stage: { drawCount(): number; burst(kind: string, x: number, y: number): void; particleCount(): number };
};
declare global { interface Window { dungeon: Dungeon } }

const draws = (page: import("@playwright/test").Page) => page.evaluate(() => window.dungeon.stage.drawCount());

test.describe("유휴 그리기(#192)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?replay=level-001");
    await page.waitForFunction(() => !!window.dungeon);
    await page.evaluate(() => { window.dungeon.player.pause(); window.dungeon.player.goTo(0); });
    // 바뀐 뒤 자리 잡는 시간(1.2초)이 지나 그리기가 멎을 때까지
    await expect.poll(async () => {
      const a = await draws(page);
      await page.waitForTimeout(400);
      return (await draws(page)) - a;
    }, { timeout: 15000 }).toBe(0);
  });

  test("아무것도 바뀌지 않는 몇 초 동안 그리기 횟수가 늘지 않는다", async ({ page }) => {
    const before = await draws(page);
    await page.waitForTimeout(3000);
    expect(await draws(page)).toBe(before);
  });

  test("재생하면 그리고, 끝나 가라앉으면 다시 멎는다", async ({ page }) => {
    const before = await draws(page);
    await page.evaluate(() => { window.dungeon.player.setSpeed(8); window.dungeon.player.goTo(0); window.dungeon.player.play(); });
    await page.waitForFunction(() => { const s = window.dungeon.player.state(); return s.finished && !s.playing; });
    expect(await draws(page)).toBeGreaterThan(before + 5);
    await expect.poll(async () => {
      const a = await draws(page);
      await page.waitForTimeout(400);
      return (await draws(page)) - a;
    }, { timeout: 15000 }).toBe(0);
  });

  test("창 크기를 바꾸면 다시 그린다", async ({ page }) => {
    const before = await draws(page);
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: size.width - 120, height: size.height - 60 });
    await expect.poll(() => draws(page)).toBeGreaterThan(before);
  });

  test("효과(터진 점)가 도는 동안 그린다", async ({ page }) => {
    const before = await draws(page);
    await page.evaluate(() => window.dungeon.stage.burst("sparkle", 1, 1));
    await expect.poll(() => draws(page)).toBeGreaterThan(before + 1);
  });
});
