import { expect, type Page } from "@playwright/test";

/**
 * 재생을 벽시계에서 뗀다: 이 쪽에서 새로 만들어지는 모든 Player 가 초당 40 턴으로 돈다.
 * 보스방은 수십 턴이라 실제 속도(초당 4)로는 느린 러너에서 칸 한도(15초)를 넘긴다.
 * 결과 화면은 재생이 끝나야 나오므로 그것을 사건으로 기다리되, 재생 시간만 줄인다.
 * 실행마다 새 Player 가 만들어지니 `page.goto` 뒤, 실행 키를 누르기 전에 부른다.
 */
export async function fastReplay(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => !!(window as unknown as { dungeon?: unknown }).dungeon)).toBe(true);
  await page.evaluate(() => {
    const P = (window as unknown as { dungeon: { player: { constructor: unknown } } }).dungeon.player.constructor as { prototype: { setSpeed(n: number): void } };
    const orig = P.prototype.setSpeed;
    P.prototype.setSpeed = function (this: unknown) { return orig.call(this, 400); };
  });
}
