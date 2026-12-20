import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";

test.use({ frameThrottle: false });

// 연속 재생 중 편집기 접고 위에서 보기 · 한 턴·되감기·멈춤에서 펴고 지금 줄 강조 · 카메라는 여러 프레임에 걸쳐 옮긴다.
type Cam = { dist: number; mix: number; target: { dist: number; mix: number }; overview: boolean; position: number[] };
type Dungeon = {
  player: { state(): { turn: number; playing: boolean; finished: boolean }; setSpeed(n: number): void; goTo(n: number): void; play(): void; pause(): void };
  stage: { cameraInfo(): Cam };
};
declare global { interface Window { dungeon: Dungeon; __cam: number[][] } }

const game = (page: Page) => page.locator(".screen.game");
const camSettled = (page: Page) =>
  page.waitForFunction(() => {
    const c = window.dungeon.stage.cameraInfo();
    return c.dist === c.target.dist && c.mix === c.target.mix;
  });

async function open(page: Page): Promise<void> {
  await page.goto("/?replay=level-001");
  await page.waitForFunction(() => !!window.dungeon?.stage);
  await game(page).and(page.locator("[data-finished=true]")).waitFor();
  await camSettled(page);
}

/** 느리게 처음부터 연속 재생을 시작한다(관찰할 시간을 번다). */
async function startSlowPlayback(page: Page): Promise<void> {
  await page.evaluate(() => {
    const p = window.dungeon.player;
    p.setSpeed(0.4);
    p.goTo(0);
    p.play();
  });
}

test("연속 재생 중 편집기가 접히고 판이 화면 폭을 다 쓴다", async ({ page }) => {
  await open(page);
  await expect(game(page)).toHaveAttribute("data-folded", /false|^$/);
  await expect(page.locator(".editor")).toBeVisible();
  const before = (await page.locator(".view").boundingBox())!;
  const vw = page.viewportSize()!.width;
  expect(before.width).toBeLessThan(vw - 400);

  await startSlowPlayback(page);
  await expect(game(page)).toHaveAttribute("data-folded", "true");
  await expect(page.locator(".editor")).toBeHidden();
  await expect.poll(async () => (await page.locator(".view").boundingBox())!.width).toBeGreaterThanOrEqual(vw - 1);
  expect((await page.evaluate(() => window.dungeon.stage.cameraInfo().target.mix))).toBe(1);

  // 재생이 끝나면 다시 펴진다
  await page.evaluate(() => window.dungeon.player.setSpeed(40));
  await expect(game(page)).toHaveAttribute("data-folded", "false");
  await expect(page.locator(".editor")).toBeVisible();
});

test("한 턴(F10)·되감기(F9)에서 편집기가 펴지고 지금 실행 줄이 강조된다", async ({ page }) => {
  await open(page);
  await startSlowPlayback(page);
  await expect(game(page)).toHaveAttribute("data-folded", "true");
  await expect(page.locator(".editor-mark")).toBeHidden();

  await page.keyboard.press("F10");
  await page.waitForFunction(() => !window.dungeon.player.state().playing);
  await expect(game(page)).toHaveAttribute("data-folded", "false");
  await expect(page.locator(".editor")).toBeVisible();
  await expect(page.locator(".editor-mark")).toBeVisible();
  const turn = Number(await game(page).getAttribute("data-turn"));
  expect(turn).toBeGreaterThanOrEqual(1);
  expect(Number(await page.locator(".editor-mark").getAttribute("data-line"))).toBeGreaterThanOrEqual(1);

  await page.keyboard.press("F9");
  await page.waitForFunction(() => !window.dungeon.player.state().playing);
  await expect(game(page)).toHaveAttribute("data-folded", "false");
  await expect(page.locator(".editor")).toBeVisible();
  // 카메라도 비스듬한 처음 방향으로 돌아간다
  await camSettled(page);
  expect(await page.evaluate(() => window.dungeon.stage.cameraInfo().mix)).toBe(0);
});

test("재생 중 멈추면(일시정지) 편집기가 펴진다", async ({ page }) => {
  await open(page);
  await startSlowPlayback(page);
  await expect(game(page)).toHaveAttribute("data-folded", "true");
  await page.evaluate(() => window.dungeon.player.pause());
  await expect(game(page)).toHaveAttribute("data-folded", "false");
  await expect(page.locator(".editor")).toBeVisible();
});

test("편집기를 여닫을 때 카메라가 여러 프레임에 걸쳐 옮겨진다(한 프레임에 뛰지 않는다)", async ({ page }) => {
  await open(page);
  // 프레임마다 카메라 위치를 적는다
  await page.evaluate(() => {
    window.__cam = [];
    const f = () => {
      window.__cam.push(window.dungeon.stage.cameraInfo().position);
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  await startSlowPlayback(page);
  await expect(game(page)).toHaveAttribute("data-folded", "true");
  await camSettled(page);
  await page.waitForTimeout(100);

  const track = await page.evaluate(() => window.__cam);
  const steps = track.slice(1).map((p, i) => Math.hypot(p[0] - track[i][0], p[1] - track[i][1], p[2] - track[i][2]));
  const moved = steps.filter((d) => d > 1e-6);
  const total = Math.hypot(...[0, 1, 2].map((k) => track[track.length - 1][k] - track[0][k]));
  expect(total).toBeGreaterThan(1); // 실제로 옮겨 갔다
  expect(moved.length).toBeGreaterThanOrEqual(4); // 여러 프레임에 나뉨
  expect(Math.max(...moved)).toBeLessThan(total * 0.6); // 한 프레임에 대부분이 뛰지 않음
});

test("움직임 줄이기 설정이면 카메라가 바로 옮겨진다(중간 자세 없이 처음 자세에서 끝 자세로)", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  // 시작 자세를 지금 한 번 적고, 이후 프레임마다 카메라 거리·보는 방향을 적는다(시작 자세가 어느 프레임에 찍히느냐에 기대지 않는다)
  await page.evaluate(() => {
    window.__cam = [];
    const f = () => {
      const c = window.dungeon.stage.cameraInfo();
      window.__cam.push([c.dist, c.mix]);
      requestAnimationFrame(f);
    };
    f();
  });
  await startSlowPlayback(page);
  await expect(game(page)).toHaveAttribute("data-folded", "true");
  // 끝 자세(위에서 보기)에 닿은 프레임까지를 사건으로 기다린다
  await page.waitForFunction(() => {
    const c = window.dungeon.stage.cameraInfo();
    return c.mix === 1 && c.dist === c.target.dist;
  });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // 끝 자세 뒤 프레임까지 적힌다
  const track = await page.evaluate(() => window.__cam);
  const poses = new Set(track.map(([d, m]) => `${d.toFixed(4)}/${m.toFixed(4)}`));
  expect(poses.size, `처음 자세와 끝 자세뿐이어야 한다: ${[...poses].join(" ")}`).toBe(2);
  const last = track[track.length - 1];
  expect(last[1]).toBe(1);
});
