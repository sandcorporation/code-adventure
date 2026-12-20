import { type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";
import { EVIDENCE_SHOTS, SHOTS } from "./support/shots";

// 효과와 소리(#83): 첫 키 전에는 소리 장치를 만들지 않고, 끄면 저장돼 다시 열어도 꺼져 있고,
// 결과 카드의 별은 하나씩 채워지고, 벽에 부딪힌 판은 실패 반응(비틀거림·소리)과 함께 끝난다.
const area = (page: Page) => page.locator(".editor-area");
const card = (page: Page) => page.locator("[data-screen=result]");
const toggle = (page: Page) => page.locator("[data-role=sound-toggle]");

/** 소리 장치 호출을 센다: 만들어진 AudioContext 수와, 소리 하나가 시작된 수. */
async function spyAudio(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __audio: { contexts: number; starts: number }; AudioContext: typeof AudioContext };
    w.__audio = { contexts: 0, starts: 0 };
    const Real = w.AudioContext;
    w.AudioContext = class extends Real {
      constructor(...a: ConstructorParameters<typeof Real>) {
        super(...a);
        w.__audio.contexts++;
      }
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a: Parameters<typeof start>) {
      w.__audio.starts++;
      return start.apply(this, a);
    };
  });
}
const audio = (page: Page) => page.evaluate(() => (window as unknown as { __audio: { contexts: number; starts: number } }).__audio);

async function open(page: Page, fast = true) {
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeVisible();
  if (fast) await fastReplay(page);
}

/** 1단계 시작 코드의 `hero.step(1);` 를 `hero.step(n);` 으로 고쳐 돌린다. */
async function run(page: Page, steps: number) {
  await area(page).focus();
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("End");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Backspace");
  await page.keyboard.type(`${steps});`);
  await page.keyboard.press("Control+Enter");
}

test("첫 키를 누르기 전에는 소리 장치를 만들지 않는다", async ({ page }) => {
  await spyAudio(page);
  await open(page);
  expect((await audio(page)).contexts).toBe(0);
  await page.keyboard.press("Shift");
  await expect.poll(async () => (await audio(page)).contexts).toBe(1);
});

test("걷고 줍고 별을 채울 때 소리가 나고, 끄면 한 소리도 나지 않는다", async ({ page }) => {
  await spyAudio(page);
  await open(page);
  await page.keyboard.press("Shift");
  await run(page, 3);
  await expect(card(page)).toBeVisible({ timeout: 45_000 });
  // 걸음·줍기·별·층 깨기 소리가 이어서 시작됐다
  await expect.poll(async () => (await audio(page)).starts).toBeGreaterThanOrEqual(4);
  await page.screenshot({ path: `${SHOTS}/sound-on-result.png` });

  await page.keyboard.press("Escape");
  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  const before = (await audio(page)).starts;
  await run(page, 3);
  await expect(card(page)).toBeVisible({ timeout: 45_000 });
  // 별이 다 채워진 뒤 마지막 소리(층 깨기)까지 한 걸음(REVEAL_STEP_MS=420) 더 기다려도 소리가 없다
  await expect(page.locator(".this-run [data-star][data-fill=filled]")).toHaveCount(3);
  await page.evaluate(() => new Promise((r) => setTimeout(r, 600)));
  expect((await audio(page)).starts).toBe(before);
});

test("소리를 끈 설정은 저장되어 다시 열어도 꺼져 있다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.goto("/");
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  await page.screenshot({ path: `${SHOTS}/sound-setting-off.png`, clip: { x: 0, y: 0, width: 1280, height: 80 } });
  await page.reload();
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "false");
  await toggle(page).click();
  await page.reload();
  await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
});

test("결과 카드의 별은 하나씩 채워진다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await open(page);
  await page.evaluate(() => {
    const seen: number[] = [];
    (window as unknown as { __fills: number[] }).__fills = seen;
    // #203 2: 받은 별 줄의 ✓ 는 별이 채워지는 만큼만 켜진다(별 ★☆☆ 아래 ✓ 세 줄이 되지 않게)
    const marks: string[] = [];
    (window as unknown as { __marks: string[] }).__marks = marks;
    new MutationObserver(() => {
      const n = document.querySelectorAll(".bigstars .on[data-fill=filled]").length;
      const ticks = Array.from(document.querySelectorAll(".row.ok .mark")).filter((m) => m.textContent === "✓").length;
      if (ticks !== n) marks.push(`별 ${n} · ✓ ${ticks}`);
      if (seen[seen.length - 1] !== n) seen.push(n);
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-fill"] });
  });
  await run(page, 3);
  await expect(card(page)).toBeVisible({ timeout: 45_000 });
  await expect(card(page).locator(".bigstars")).toHaveAttribute("data-stars", "3");
  await expect(card(page).locator(".bigstars .on[data-fill=pending]")).toHaveCount(2, { timeout: 2000 }).catch(() => {});
  await page.screenshot({ path: `${SHOTS}/result-stars-mid.png` });
  await expect(card(page).locator(".bigstars .on[data-fill=filled]")).toHaveCount(3, { timeout: 5000 });
  const seen = await page.evaluate(() => (window as unknown as { __fills: number[] }).__fills);
  expect(seen.filter((n) => n > 0)).toEqual([1, 2, 3]);
  expect(await page.evaluate(() => (window as unknown as { __marks: string[] }).__marks), "✓ 줄은 채워진 별 수와 같다").toEqual([]);
  await expect(card(page).locator(".row.ok .mark")).toHaveText(["✓", "✓", "✓"]);
  await page.screenshot({ path: `${SHOTS}/result-stars-done.png` });
});

test("벽에 부딪힌 판은 실패 소리와 함께 끝난다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await spyAudio(page);
  await open(page, false);
  await page.keyboard.press("Shift");
  // 코드를 통째로 바꾼다: 앞으로만 걷다 벽에 막혀 출구에 못 닿는다.
  await area(page).focus();
  await area(page).fill("hero.step(9);");
  await expect(area(page)).toHaveValue("hero.step(9);");
  await page.keyboard.press("Control+Enter");
  // 막힌 턴마다 비틀거린다: 재생 도중 장면을 몇 장 남긴다
  if (EVIDENCE_SHOTS) {
    for (let i = 0; i < 4; i++) {
      await page.waitForTimeout(450);
      await page.screenshot({ path: `${SHOTS}/stumble-${i}.png` });
    }
  }
  await expect(card(page)).toBeVisible({ timeout: 45_000 });
  await expect(card(page).locator(".bigstars .on[data-fill=filled]")).toHaveCount(0);
  await expect.poll(async () => (await audio(page)).starts).toBeGreaterThanOrEqual(4);
  await page.screenshot({ path: `${SHOTS}/fail-bump.png` });
});
