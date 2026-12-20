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
    // #211 1: 연출은 꾸밈만이라 이번 칸의 별 글자와 받은 별 줄의 ✓ 는 채워지는 동안에도 늘 최종 값이다
    const marks: string[] = [];
    (window as unknown as { __marks: string[] }).__marks = marks;
    new MutationObserver(() => {
      const n = document.querySelectorAll(".bigstars .on[data-fill=filled]").length;
      const glyphs = Array.from(document.querySelectorAll(".this-run .bigstars .on")).map((m) => m.textContent).join("");
      const ticks = Array.from(document.querySelectorAll(".row.ok .mark")).map((m) => m.textContent).join("");
      if (glyphs !== "" && (glyphs !== "★★★" || ticks !== "✓✓✓")) marks.push(`별 ${glyphs} · 줄 ${ticks}`);
      if (seen[seen.length - 1] !== n) seen.push(n);
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-fill"] });
  });
  await run(page, 3);
  await expect(card(page)).toBeVisible({ timeout: 45_000 });
  await expect(card(page).locator(".bigstars")).toHaveAttribute("data-stars", "3");
  await page.screenshot({ path: `${SHOTS}/result-stars-mid.png` });
  await expect(card(page).locator(".bigstars .on[data-fill=filled]")).toHaveCount(3, { timeout: 5000 });
  const seen = await page.evaluate(() => (window as unknown as { __fills: number[] }).__fills);
  expect(seen.filter((n) => n > 0)).toEqual([1, 2, 3]);
  expect(await page.evaluate(() => (window as unknown as { __marks: string[] }).__marks), "채워지는 동안에도 별 글자·✓ 줄은 최종 값이다").toEqual([]);
  await expect(card(page).locator(".row.ok .mark")).toHaveText(["✓", "✓", "✓"]);
  await page.screenshot({ path: `${SHOTS}/result-stars-done.png` });
});

// #211 1: 리뷰어 셋이 「이번 ★★☆ · ○ 3줄 이하」인데 최고 기록은 ★★★ 인 카드를 읽었다. 서버 판정(새 JVM 마다 같은 값)이 아니라 연출 중간 상태였다:
// 별·✓ 가 타이머로 ☆→★ · ○→✓ 로 바뀌어서, 타이머가 늦게 도는 탭(뒤로 간 탭은 1초 단위로 늦춰진다)이나 카드가 뜬 직후에 읽으면 받은 별도 빈 별·○ 로 읽혔다.
// 타이머가 한 번도 안 돌아도 이번 칸·✓ 줄은 처음부터 최종 값이어야 한다(연출은 꾸밈만).
test("#211 1: 결과 카드 타이머가 돌지 않아도 이번 별과 ✓ 줄은 처음부터 최종 값이다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeVisible();
  const read = await page.evaluate(async () => {
    const { ResultView } = await import("/src/app/result-view.ts");
    const model = {
      stars: { escape: true, treasure: true, code: true },
      earned: 3,
      escaped: true,
      turns: 9,
      rows: [
        { kind: "ok", star: "escape", text: "출구 도착 · 9턴" },
        { kind: "ok", star: "treasure", text: "보물 얻기" },
        { kind: "ok", star: "code", text: "3줄 이하" },
      ],
    };
    // 타이머가 한 번도 안 도는 시계(뒤로 간 탭·느린 기계가 늦게 돌리는 것의 극단)
    const rv = new ResultView({ title: "1-3 · 빈칸 채우기", model: model as never, best: { escape: true, treasure: true, code: true }, actions: [{ keys: ["Escape"], kbd: "Esc", label: "닫기", run: () => {} }], schedule: () => 0, cancel: () => {} });
    (document.querySelector(".screen.game .view") as HTMLElement).append(rv.root);
    rv.start();
    const text = (sel: string) => Array.from(document.querySelectorAll(sel)).map((e) => e.textContent);
    return { now: text(".this-run .bigstars .on").join(""), best: text(".best-run .beststars .on").join(""), marks: text(".row.ok .mark") };
  });
  expect(read.now, "이번 칸 별").toBe("★★★");
  expect(read.best, "최고 기록 별").toBe("★★★");
  expect(read.marks, "받은 별 줄의 표시").toEqual(["✓", "✓", "✓"]);
  if (EVIDENCE_SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: `${SHOTS}/211-card-timers-frozen.png` });
  }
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
