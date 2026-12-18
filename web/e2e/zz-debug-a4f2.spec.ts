import { expect, test } from "@playwright/test";

// [DEBUG-a4f2] 임시 진단(#62): CI 에서만 DEBUG_A4F2=1 일 때 돈다. game.spec.ts:52 와 같은 몸통을 반복하며 탭이 죽는 때를 적는다.
test.skip(!process.env.DEBUG_A4F2, "진단 전용");

test.describe.configure({ timeout: 60_000 });
const N =Number(process.env.DEBUG_A4F2_N ?? 25);
for (let i = 0; i < N; i++) {
  test(`error-path-${i}`, async ({ page }) => {
    const t0 = Date.now();
    const at = () => `${Date.now() - t0}ms`;
    page.on("crash", () => console.log(`[DEBUG-a4f2] run ${i} PAGE CRASH at ${at()}`));
    page.on("console", (m) => {
      if (/실패|rror|crash/i.test(m.text())) console.log(`[DEBUG-a4f2] run ${i} console at ${at()}: ${m.text().slice(0, 300)}`);
    });
    page.on("pageerror", (e) => console.log(`[DEBUG-a4f2] run ${i} pageerror at ${at()}: ${String(e).slice(0, 300)}`));
    await page.goto("/#/level/level-001");
    await expect(page.locator(".editor-area")).toBeFocused();
    console.log(`[DEBUG-a4f2] run ${i} focused at ${at()}`);
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("End");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Control+Enter");
    const sent = Date.now();
    let ok = true;
    await expect(page.locator(".diag")).toBeVisible({ timeout: 45_000 }).catch(() => { ok = false; });
    console.log(`[DEBUG-a4f2] run ${i} diag=${ok} ${Date.now() - sent}ms after Ctrl+Enter`);
    await page.waitForTimeout(3000);
  });
}
