import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";
import { SHOTS } from "./support/shots";

// 작은 고침 모음(#183): 1 명령 줄 바꿈 · 3 잠긴 단계 까닭 · 4 준비 중 F10 · 5 빈 별 글자 · 6 aria-modal
const area = (page: Page) => page.locator(".editor-area");
const KEY = "dungeon.progress";

test("1: 쓸 수 있는 명령은 서명 하나가 한 줄 안에 있고 가운데에서 줄이 바뀌지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 700 });
  // 명령이 가장 많이 열리는 단계(10-17). 앞 단계를 푼 진도는 시험 도우미가 채운다
  await page.goto("/#/level/level-197");
  await expect(area(page)).toBeFocused();
  const broken = await page.evaluate(() => {
    const out: string[] = [];
    for (const c of Array.from(document.querySelectorAll<HTMLElement>(".apis code"))) {
      if (c.getClientRects().length > 1) out.push(c.textContent ?? "");
    }
    return out;
  });
  expect(broken).toEqual([]);
});

test.describe("잠금을 그대로 둔다", () => {
  test.use({ openLevels: false });
  test("3: 잠긴 단계 주소를 열면 지도로 돌아가고 까닭 한 줄을 보인다", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/#/level/level-007");
    await expect(page.locator(".screen.map")).toBeVisible();
    await expect(page.locator("[data-role=map-note]")).toContainText("1-7 은 아직 잠겨 있어요");
  });
});

test("4: 컴파일하는 동안 F10 을 또 누르면 준비 중이라고 알린다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await page.evaluate(() => {
    const w = window as unknown as { __ccBuild?: (...a: unknown[]) => Promise<unknown> };
    const orig = w.__ccBuild!;
    w.__ccBuild = (...a) => new Promise((r) => setTimeout(() => r(orig(...a)), 2500));
  });
  await page.keyboard.press("F10");
  await expect(page.locator(".status")).toContainText("한 턴씩", { timeout: 1000 });
  await page.keyboard.press("F10");
  await expect(page.locator("[data-role=level-notice]")).toContainText("준비 중", { timeout: 1000 });
});

test("5·6: 결과 창·힌트 창은 aria-modal 이고 별 0개는 ☆☆☆ 로 읽힌다", async ({ page }) => {
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, { "level-001": { stars: {}, tries: 3, fails: 3, hints: 0 } }] as const);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  await area(page).fill("hero.step();");
  await page.keyboard.press("Control+Enter");
  const result = page.locator("[data-screen=result]");
  await expect(result).toBeVisible({ timeout: 0 });
  await expect(result).toHaveAttribute("aria-modal", "true");
  await expect(result.locator(".this-run .bigstars")).toHaveText("☆☆☆");
  await page.keyboard.press("r");
  await expect(area(page)).toBeFocused();
  await page.keyboard.press("Alt+h");
  const hint = page.locator("[data-screen=hint]");
  await expect(hint).toBeVisible();
  await expect(hint).toHaveAttribute("aria-modal", "true");
});

// #203 3: 명령 설명은 마우스 올림 툴팁만이 아니다 — 키보드(Tab 한 번 뒤 ←→)·터치(누르기)로 초점이 가면 설명 줄이 뜬다.
test("#203 3: 쓸 수 있는 명령은 키보드로 초점이 가고 설명이 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-081");
  await expect(area(page)).toBeFocused();
  const detail = page.locator("[data-role=api-detail]");
  await expect(detail).toBeHidden();
  // 코드 칸에서 Esc 로 나와(초점은 칸 밖 버튼) Shift+Tab 으로 명령 목록에 닿는다(목록은 걸음 하나)
  await page.keyboard.press("Escape");
  for (let i = 0; i < 10 && !(await page.evaluate(() => document.activeElement?.hasAttribute("data-api"))); i++) await page.keyboard.press("Shift+Tab");
  const first = await page.evaluate(() => document.activeElement?.getAttribute("data-api"));
  expect(first, "Tab 으로 명령에 초점이 닿는다").toBeTruthy();
  await expect(detail).toBeVisible();
  // 다른 명령으로 ←→ 로 옮긴다: 설명이 따라 바뀐다
  const door = page.locator("[data-api='hero.isDoorOpen']");
  for (let i = 0; i < 60 && !(await door.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("ArrowRight");
  await expect(door).toBeFocused();
  await expect(detail).toContainText("isDoorOpen");
  await expect(detail).toContainText(/문/);
  await expect(door).toHaveAttribute("aria-describedby", "apis-detail");
  await page.screenshot({ path: `${SHOTS}/203-api-detail.png` });
  // 목록을 떠나면 설명 줄도 사라진다
  await area(page).focus();
  await expect(detail).toBeHidden();
  // 누르기(터치)로도 같다
  await door.click();
  await expect(detail).toContainText("isDoorOpen");
});

// #203 4: 지도(캔버스)는 낭독기가 읽을 수 있다 — 서 있는 칸·바라보는 쪽·턴이 이름이고, 한 턴씩 가면 바뀐 상태를 말한다.
test("#203 4: 지도 캔버스의 이름이 모험가 상태이고 한 턴 뒤 바뀐 상태를 알린다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  const stage = page.locator("[data-role=stage]");
  await expect(stage).toHaveAttribute("role", "img");
  await expect(stage).toHaveAttribute("aria-label", /^모험가 가로 \d+ · 세로 \d+ · (동|서|남|북)쪽을 바라봄 · 턴 한도 \d+$/);
  const before = await stage.getAttribute("aria-label");
  await page.keyboard.press("F10");
  const said = page.locator("[data-role=map-state]");
  await expect(said).toHaveAttribute("aria-live", "polite");
  await expect(said).toHaveText(/턴 1\/\d+/, { timeout: 20_000 });
  expect(await stage.getAttribute("aria-label")).toBe(await said.textContent());
  expect(await stage.getAttribute("aria-label")).not.toBe(before);
  // 사용법 설명 문구는 없다: 값만
  expect(await said.textContent()).not.toMatch(/누르|하세요/);
});
