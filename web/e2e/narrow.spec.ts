import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";

// 폭 900 미만·터치 전용 기기에서는 게임 대신 「PC 에서 열어 주세요」 한 화면(#109). 위 막대는 390 폭에서도 깨지지 않는다.
const SHOTS = process.env.SHOTS_DIR;

test.describe("폰(390×844 터치)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("게임 화면 대신 PC 안내 한 화면을 보이고 위 막대가 깨지지 않는다", async ({ page }) => {
    await page.goto("/#/level/level-001");
    const notice = page.locator("[data-role=desktop-only]");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("PC");
    // 게임 화면·편집기·3D 판은 만들지 않는다
    await expect(page.locator(".screen.game")).toHaveCount(0);
    await expect(page.locator("canvas")).toHaveCount(0);

    // 위 막대: 가로 쓸림 없음, 글자가 한 글자씩 세로로 쌓이지 않음
    const scroll = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, top: document.querySelector<HTMLElement>(".top")!.scrollWidth, topW: document.querySelector<HTMLElement>(".top")!.clientWidth }));
    expect(scroll.doc).toBeLessThanOrEqual(390);
    expect(scroll.top).toBeLessThanOrEqual(scroll.topW);
    const brand = (await page.locator(".top .brand").boundingBox())!;
    expect(brand.height).toBeLessThan(40);
    expect(brand.width).toBeGreaterThan(40);
    const top = (await page.locator(".top").boundingBox())!;
    expect(top.height).toBeLessThanOrEqual(60);
    // 위 막대의 단추·고름 상자가 화면 안에 있다
    for (const sel of [".top select", ".top .btn"]) {
      for (const box of await page.locator(sel).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
        expect(box.right).toBeLessThanOrEqual(390.5);
      }
    }
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/narrow-390x844-notice.png` });
    }
  });

  test("다른 화면(첫 화면·단계 지도)도 같은 안내다", async ({ page }) => {
    for (const hash of ["/", "/#/map"]) {
      await page.goto(hash);
      await expect(page.locator("[data-role=desktop-only]")).toBeVisible();
      await expect(page.locator(".cell")).toHaveCount(0);
    }
  });
});

test("PC 폭에서는 안내가 없다", async ({ page }) => {
  await page.goto("/#/level/level-001");
  await expect(page.locator(".screen.game")).toBeVisible();
  await expect(page.locator("[data-role=desktop-only]")).toHaveCount(0);
});

test("창을 900 아래로 줄이면 안내로 바뀌고 다시 넓히면 돌아온다", async ({ page }) => {
  await page.goto("/#/level/level-001");
  await expect(page.locator(".screen.game")).toBeVisible();
  await page.setViewportSize({ width: 800, height: 700 });
  await expect(page.locator("[data-role=desktop-only]")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator(".screen.game")).toBeVisible();
  await expect(page.locator("[data-role=desktop-only]")).toHaveCount(0);
});
