import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";

// 실제 실행(컴파일 → playing)을 지나는 재생 전이: 재생 중 F10 은 뒤로 가지 않고 다음 턴으로, 멈춤·되감기 줄은 「멈춤」, 이어 보는 법이 보인다(#110).
type Dungeon = { player: { state(): { position: number; turn: number; playing: boolean; total: number } } };
declare global { interface Window { dungeon: Dungeon; __pos: number[] } }

const game = (page: Page) => page.locator(".screen.game");
const status = (page: Page) => page.locator(".filebar .status");

/** 1단계를 풀어 실행한다. 재생을 느리게(초당 0.3 턴) 만들어 중간에서 키를 누를 시간을 번다. */
async function startSlowRun(page: Page): Promise<void> {
  await page.goto("/#/level/level-001");
  await expect(page.locator(".editor-area")).toBeFocused();
  await page.evaluate(() => {
    // 실행마다 새 Player 가 만들어진다: 같은 클래스의 setSpeed 를 느린 값으로 바꿔 둔다
    const P = window.dungeon.player.constructor as { prototype: { setSpeed(n: number): void } };
    const orig = P.prototype.setSpeed;
    P.prototype.setSpeed = function (this: unknown) { return orig.call(this, 0.3); };
  });
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("End");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Backspace");
  await page.keyboard.type("3);");
  await page.keyboard.press("Control+Enter");
  await expect(game(page)).toHaveAttribute("data-playing", "true", { timeout: 45_000 });
  await expect(game(page)).toHaveAttribute("data-folded", "true");
}

const position = (page: Page) => page.evaluate(() => window.dungeon.player.state().position);

test("재생 중 F10 은 뒤로 갔다 오지 않고 지금 가는 턴에서 다음 턴으로 간다", async ({ page }) => {
  test.setTimeout(90_000);
  await startSlowRun(page);
  await page.waitForFunction(() => window.dungeon.player.state().position > 0.4);
  // 프레임마다 위치를 적는다
  await page.evaluate(() => {
    window.__pos = [];
    const f = () => {
      window.__pos.push(window.dungeon.player.state().position);
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const before = await position(page);
  await page.keyboard.press("F10");
  await page.waitForFunction(() => !window.dungeon.player.state().playing);
  const track = await page.evaluate(() => window.__pos);
  const min = Math.min(...track);
  expect(min, "한 턴 뒤로 물러나지 않는다").toBeGreaterThanOrEqual(before - 1e-6);
  const s = await page.evaluate(() => window.dungeon.player.state());
  expect(s.turn).toBe(1);
  await expect(game(page)).toHaveAttribute("data-folded", "false");
  await expect(status(page)).toContainText("멈춤");
});

test("Space 로 멈추면 「멈춤」과 이어 보는 법이 보이고, Space 로 이어 본다", async ({ page }) => {
  test.setTimeout(90_000);
  await startSlowRun(page);
  await expect(status(page)).toContainText("재생 중");
  await page.keyboard.press(" ");
  await expect(game(page)).toHaveAttribute("data-playing", "false");
  await expect(status(page)).toContainText("멈춤");
  await expect(status(page)).not.toContainText("재생 중");
  await expect(status(page)).toContainText("Space");
  await expect(game(page)).toHaveAttribute("data-folded", "false");
  const at = await position(page);
  await page.keyboard.press(" ");
  await expect(game(page)).toHaveAttribute("data-playing", "true");
  await expect(status(page)).toContainText("재생 중");
  await expect(game(page)).toHaveAttribute("data-folded", "true");
  await page.waitForFunction((p) => window.dungeon.player.state().position > p, at);
});

test("되감기 줄을 끌면 멈춤으로 바뀌고 F10 으로 한 턴씩 이어 본다", async ({ page }) => {
  test.setTimeout(90_000);
  await startSlowRun(page);
  await page.locator(".scrub input").fill("2");
  await expect(game(page)).toHaveAttribute("data-playing", "false");
  await expect(game(page)).toHaveAttribute("data-turn", "2");
  await expect(status(page)).toContainText("멈춤");
  await expect(status(page)).not.toContainText("재생 중");
  await page.keyboard.press("F10");
  await expect(game(page)).toHaveAttribute("data-turn", "3");
});
