import { expect, test } from "./support/compile-cache";
import { readFileSync } from "node:fs";

const theme = JSON.parse(readFileSync(new URL("../../theme.json", import.meta.url), "utf8"));

type Dungeon = {
  player: {
    state(): { turn: number; total: number; finished: boolean; playing: boolean; speed: number; hero: unknown; endReason: string };
    goTo(n: number): void;
    pause(): void;
    play(): void;
    stepOnce(): void;
    setSpeed(v: number): void;
  };
  stage: { wallInfo(): { opacity: number; transparent: boolean; depthWrite: boolean; castShadow: boolean }[] };
};
declare global { interface Window { dungeon: Dungeon } }

test.beforeEach(async ({ page }) => {
  await page.goto("/?replay=level-001");
  await page.waitForFunction(() => !!window.dungeon);
  await page.evaluate(() => window.dungeon.player.setSpeed(40));
});

test("level-001 Trace 를 끝까지 재생하고 마지막 턴 상태가 된다", async ({ page }) => {
  await page.locator(".screen.game[data-finished=true]").waitFor();
  const s = await page.evaluate(() => window.dungeon.player.state());
  expect(s.turn).toBe(6);
  expect(s.total).toBe(6);
  expect(s.hero).toEqual({ x: 4, y: 3, dir: "S" });
  expect(s.endReason).toBe("escaped");
});

test("일시 정지·특정 턴으로 가기·속도·한 턴 실행", async ({ page }) => {
  await page.evaluate(() => {
    window.dungeon.player.pause();
    window.dungeon.player.goTo(4);
  });
  let s = await page.evaluate(() => window.dungeon.player.state());
  expect(s.turn).toBe(4);
  expect(s.playing).toBe(false);
  expect(s.hero).toEqual({ x: 4, y: 1, dir: "S" });

  await page.evaluate(() => window.dungeon.player.goTo(0));
  s = await page.evaluate(() => window.dungeon.player.state());
  expect(s.hero).toEqual({ x: 1, y: 1, dir: "E" });

  await page.evaluate(() => window.dungeon.player.stepOnce());
  await page.waitForFunction(() => !window.dungeon.player.state().playing);
  s = await page.evaluate(() => window.dungeon.player.state());
  expect(s.turn).toBe(1);

  await page.evaluate(() => window.dungeon.player.setSpeed(3));
  expect((await page.evaluate(() => window.dungeon.player.state())).speed).toBe(3);
});

test("벽은 모두 반투명이고 그림자를 드리우지 않는다", async ({ page }) => {
  const walls = await page.evaluate(() => window.dungeon.stage.wallInfo());
  expect(walls.length).toBeGreaterThan(0);
  for (const w of walls) {
    expect(w).toEqual({ opacity: 0.5, transparent: true, depthWrite: false, castShadow: false });
  }
});

test("theme.json 토큰이 CSS 변수로 들어가고 테마를 바꾸면 따라 바뀐다", async ({ page }) => {
  const bg = () => page.evaluate(() => document.documentElement.style.getPropertyValue("--bg"));
  expect(await bg()).toBe(theme.themes[theme.default].bg);
  await page.selectOption("#themeSel", "night");
  expect(await bg()).toBe(theme.themes.night.bg);
});
