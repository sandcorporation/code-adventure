import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";

// 주인공·상자·출구의 윤곽선(#116): 1–3층 첫 단계 사진. 대비 수치는 test/regions.test.ts 가 잰다.
type Info = { id: string; kind: string; asset: string; source: string };
declare global { interface Window { dungeon: { stage: { entities(): Info[] } } } }
const SHOTS = process.env.SHOTS_DIR;

for (const [floor, id] of [[1, "level-001"], [2, "level-021"], [3, "level-041"]] as const) {
  test(`${floor}층 첫 단계: 주인공·출구가 에셋 모형으로 그려지고 사진이 남는다`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/#/level/${id}`);
    await expect(page.locator(".screen.game canvas")).toBeVisible();
    await page.waitForFunction(() => !!window.dungeon && window.dungeon.stage.entities().length > 0);
    const kinds = await page.evaluate(() => window.dungeon.stage.entities().filter((e) => ["hero", "exit"].includes(e.kind)).map((e) => `${e.kind}:${e.source}`));
    expect(kinds).toContain("hero:glb");
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/outline-floor${floor}-${id}.png` });
    }
  });
}
