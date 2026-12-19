import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { readFileSync } from "node:fs";

// F10 한 턴 실행 · F9 되감기: 턴 번호·강조 줄·3D 상태가 모두 Trace 의 같은 턴을 가리킨다.
type Dungeon = { player: { state(): { turn: number; playing: boolean; hero: unknown } } };
declare global { interface Window { dungeon: Dungeon } }

const trace = JSON.parse(readFileSync(new URL("../fixtures/level-001.trace.json", import.meta.url), "utf8")) as {
  turns: { line: number; hero: unknown }[];
};

const settled = (page: Page) => page.waitForFunction(() => !window.dungeon.player.state().playing);
const key = async (page: Page, k: string) => {
  await page.keyboard.press(k);
  await settled(page);
};

test("F10 세 번 → 3턴째, F9 한 번 → 2턴째: 턴 표시·강조 줄·모험가 자세가 같은 턴", async ({ page }) => {
  await page.goto("/?replay=level-001");
  await page.waitForFunction(() => !!window.dungeon);
  await page.locator(".screen.game[data-finished=true]").waitFor();
  const mark = () => page.locator(".editor-mark");
  const hero = () => page.evaluate(() => window.dungeon.player.state().hero);

  for (let i = 0; i < 3; i++) await key(page, "F10");
  await expect(page.locator(".screen.game")).toHaveAttribute("data-turn", "3");
  await expect(page.locator(".turnchip")).toContainText("턴 3 /");
  await expect(mark()).toBeVisible();
  expect(await hero()).toEqual(trace.turns[2].hero);

  await key(page, "F9");
  await expect(page.locator(".screen.game")).toHaveAttribute("data-turn", "2");
  await expect(page.locator(".turnchip")).toContainText("턴 2 /");
  expect(await hero()).toEqual(trace.turns[1].hero);
});
