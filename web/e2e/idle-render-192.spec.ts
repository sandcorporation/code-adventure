import { expect, test } from "./support/compile-cache";

type Dungeon = {
  player: { state(): { finished: boolean; playing: boolean }; pause(): void; goTo(n: number): void; play(): void; setSpeed(v: number): void };
  stage: { drawCount(): number; burst(kind: string, x: number, y: number): void; particleCount(): number };
};
declare global { interface Window { dungeon: Dungeon } }

type Page = import("@playwright/test").Page;
const draws = (page: Page) => page.evaluate(() => window.dungeon.stage.drawCount());

/**
 * `ms` 동안 화면 프레임(rAF)이 몇 번 돌았고 그중 장면을 몇 번 그렸는지.
 * 프레임이 안 도는(부팅 중 CPU 가 굶는) 동안의 「0번」은 유휴가 아니라서 프레임 수도 함께 본다.
 */
const watch = (page: Page, ms: number) =>
  page.evaluate(
    (span) =>
      new Promise<{ frames: number; drawn: number }>((done) => {
        const d0 = window.dungeon.stage.drawCount();
        const t0 = performance.now();
        let frames = 0;
        const f = (now: number) => {
          frames++;
          if (now - t0 >= span) done({ frames, drawn: window.dungeon.stage.drawCount() - d0 });
          else requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      }),
    ms,
  );

/** 바뀐 뒤 자리 잡는 시간(1.2초)을 넘기는 창 하나가 프레임은 돌면서 그리기는 0 이 될 때까지. */
async function settled(page: Page): Promise<void> {
  await expect.poll(async () => {
    const w = await watch(page, 1500);
    return w.frames >= 3 && w.drawn === 0;
  }, { timeout: 10000 }).toBe(true);
}

test.describe("유휴 그리기(#192)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?replay=level-001");
    await page.waitForFunction(() => !!window.dungeon);
    await page.evaluate(() => { window.dungeon.player.pause(); window.dungeon.player.goTo(0); });
    await settled(page);
  });

  test("아무것도 바뀌지 않는 몇 초 동안 그리기 횟수가 늘지 않는다", async ({ page }) => {
    const w = await watch(page, 3000);
    expect(w.frames, "프레임은 돌았다").toBeGreaterThanOrEqual(3);
    expect(w.drawn).toBe(0);
  });

  test("재생하면 그리고, 끝나 가라앉으면 다시 멎는다", async ({ page }) => {
    const before = await draws(page);
    await page.evaluate(() => { window.dungeon.player.setSpeed(8); window.dungeon.player.goTo(0); window.dungeon.player.play(); });
    await page.waitForFunction(() => { const s = window.dungeon.player.state(); return s.finished && !s.playing; });
    expect(await draws(page)).toBeGreaterThan(before + 5);
    await settled(page);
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
