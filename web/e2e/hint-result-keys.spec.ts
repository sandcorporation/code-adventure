import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";
import { fastReplay } from "./support/fast-replay";

// 힌트 창·결과 창의 키보드와 힌트를 여는 규칙(#143): 못 여는 까닭이 보이고, 하단 글이 꺾이지 않고,
// 힌트 창은 Tab 을 가두며 Esc 한 번에 닫혀 편집기로 돌아가고, 결과 창이 열리면 초점은 늘 창 안이다.
const KEY = "dungeon.progress";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/ca-rv4w-shots";
const area = (page: Page) => page.locator(".editor-area");
const WRONG = "hero.step();";

async function open(page: Page, id: string, fails = 0, width = 1366) {
  if (fails > 0) {
    await page.addInitScript(([k, level, n]) => localStorage.setItem(k as string, JSON.stringify({ levels: { [level as string]: { stars: {}, tries: n, fails: n, hints: 0 } } })), [KEY, id, fails] as const);
  }
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/#/level/${id}`);
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
}

async function runWrong(page: Page) {
  await area(page).fill(WRONG);
  await page.keyboard.press("Control+Enter");
  await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 0 });
}

const inside = (page: Page, sel: string) => page.evaluate((s) => !!document.activeElement?.closest(s), sel);

test("힌트가 아직 안 열린 실패는 결과 창과 Alt+H 가 까닭(몇 번 더)을 말한다", async ({ page }) => {
  await open(page, "level-001");
  await runWrong(page);
  await expect(page.locator("[data-screen=result]")).toContainText("힌트는 2번 더 틀리면 열려요");
  await page.keyboard.press("r");
  await expect(area(page)).toBeFocused();
  await page.keyboard.press("Alt+h");
  await expect(page.locator(".status")).toContainText("힌트는 2번 더 틀리면 열려요");
  await expect(page.locator("[data-screen=hint]")).toHaveCount(0);
});

for (const width of [1366, 1440]) {
  test(`하단 버튼 글이 ${width} 폭에서 꺾이지 않는다(힌트 버튼이 있어도)`, async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true });
    await open(page, "level-001", 3, width);
    await expect(page.locator("[data-role=open-hint]")).toBeVisible();
    const lines = await page.evaluate(() => {
      const bar = document.querySelector(".runbar") as HTMLElement;
      const out: { text: string; lines: number }[] = [];
      for (const item of Array.from(bar.children) as HTMLElement[]) {
        const text = item.textContent?.trim() ?? "";
        if (!text || item.hidden) continue;
        const tops: number[] = [];
        const walk = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          if (!n.textContent?.trim()) continue;
          const r = document.createRange();
          r.selectNodeContents(n);
          for (const q of Array.from(r.getClientRects())) if (!tops.some((t) => Math.abs(t - q.top) < 5)) tops.push(q.top);
        }
        out.push({ text, lines: tops.length });
      }
      return { out, over: bar.scrollWidth - bar.clientWidth };
    });
    await page.screenshot({ path: `${SHOTS}/runbar-${width}.png` });
    expect(lines.out.filter((i) => i.lines > 1), `꺾인 글: ${JSON.stringify(lines.out)}`).toEqual([]);
    expect(lines.over, "하단 줄이 옆으로 넘친다").toBeLessThanOrEqual(0);
    // 코드 칸에서 나가는 안내도 마찬가지
    await page.keyboard.press("Escape");
    await expect(page.locator(".esc-hint")).toContainText("Esc 단계 지도");
  });
}

test("힌트 창: Tab 은 창 안을 돌고 Esc 한 번에 닫혀 편집기로 돌아간다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await open(page, "level-001", 3);
  await page.keyboard.press("Alt+h");
  const hint = page.locator("[data-screen=hint]");
  await expect(hint).toBeVisible();
  expect(await inside(page, "[data-screen=hint]")).toBe(true);
  await page.screenshot({ path: `${SHOTS}/hint-window-1366.png` });
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    expect(await inside(page, "[data-screen=hint]"), `Tab ${i + 1}번째에 초점이 창 밖으로 나갔다`).toBe(true);
  }
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(await inside(page, "[data-screen=hint]"), `Shift+Tab ${i + 1}번째에 초점이 창 밖으로 나갔다`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(hint).toHaveCount(0);
  await expect(area(page)).toBeFocused();
});

test("결과 창은 어떻게 열려도 초점이 창 안에 있고, 창 밖을 눌러도 되돌아온다", async ({ page }) => {
  await open(page, "level-001");
  await area(page).fill(WRONG);
  await page.getByRole("button", { name: /^실행/ }).click(); // 마우스로 실행
  await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 0 });
  await expect.poll(() => inside(page, "[data-screen=result]")).toBe(true);
  // 장면 쪽을 눌러 초점이 BODY 로 떨어져도 창 안으로 돌아온다
  await page.mouse.click(120, 400);
  await expect.poll(() => inside(page, "[data-screen=result]")).toBe(true);
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    expect(await inside(page, "[data-screen=result]"), `Tab ${i + 1}번째에 초점이 창 밖으로 나갔다`).toBe(true);
  }
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(await inside(page, "[data-screen=result]"), `Shift+Tab ${i + 1}번째에 초점이 창 밖으로 나갔다`).toBe(true);
  }
  await page.keyboard.press("r");
  await expect(area(page)).toBeFocused();
  // 키보드로 실행하고 재생 중 Enter 로 건너뛰어도 같다
  await area(page).fill(WRONG);
  await page.keyboard.press("Control+Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 0 });
  await expect.poll(() => inside(page, "[data-screen=result]")).toBe(true);
});

test("결과 창 Esc 는 힌트 창처럼 창만 닫고 단계에 머문다 — 코드도 그대로, 지도로 나가지 않는다 (#161)", async ({ page }) => {
  await open(page, "level-001");
  await runWrong(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-screen=result]")).toHaveCount(0);
  await expect(page).toHaveURL(/#\/level\/level-001/);
  await expect(page.locator("[data-role=level-title]")).toBeVisible();
  await expect(area(page)).toBeFocused();
  await expect(area(page)).toHaveValue(new RegExp(WRONG.replace(/[()]/g, "\\$&")));
  // 닫은 뒤에도 다시 실행할 수 있다
  await page.keyboard.press("Control+Enter");
  await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 0 });
  await expect(page).toHaveURL(/#\/level\/level-001/);
});

// #167
test("힌트 잠김에서 Alt+H: 잠긴 까닭이 알림 영역(role=status)으로 읽힌다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await open(page, "level-001");
  await page.keyboard.press("Alt+h");
  const live = page.getByRole("status").filter({ hasText: "힌트는 3번 더 틀리면 열려요" });
  await expect(live).toHaveCount(1);
  await expect(page.locator("[data-screen=hint]")).toHaveCount(0);
  await page.screenshot({ path: `${process.env.SHOTS_DIR ?? "/tmp/ca-rv8a-shots"}/hint-locked-alt-h.png` });
  // 같은 키를 또 누르면 같은 글이 다시 읽힌다(알림 영역의 내용이 새로 쓰인다)
  await live.evaluate((n) => {
    (window as unknown as { __liveWrites: number }).__liveWrites = 0;
    new MutationObserver(() => void (window as unknown as { __liveWrites: number }).__liveWrites++).observe(n, { childList: true, characterData: true, subtree: true });
  });
  await page.keyboard.press("Alt+h");
  await expect.poll(() => page.evaluate(() => (window as unknown as { __liveWrites: number }).__liveWrites)).toBeGreaterThan(0);
});

test("결과 창이 열리면 초점이 창 안 으뜸 동작 단추로 간다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await open(page, "level-001");
  await runWrong(page);
  const where = await page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    return { tag: a?.tagName ?? null, inDialog: !!a?.closest("[data-screen=result]"), primary: a?.classList.contains("primary") ?? false };
  });
  await page.screenshot({ path: `${process.env.SHOTS_DIR ?? "/tmp/ca-rv8a-shots"}/result-focus.png` });
  expect(where).toEqual({ tag: "BUTTON", inDialog: true, primary: true });
  // 초점이 있는 단추를 Enter 로 누르면 그 단추의 동작이 돈다(다시 → 코드 칸으로 돌아간다)
  await page.keyboard.press("Enter");
  await expect(area(page)).toBeFocused();
});

test("결과 창에서 Tab 으로 다른 단추에 가서 Enter 를 누르면 그 단추의 동작이 돈다", async ({ page }) => {
  await open(page, "level-001");
  await runWrong(page);
  await page.keyboard.press("Shift+Tab");
  const label = await page.evaluate(() => document.activeElement?.textContent ?? "");
  expect(label).toContain("닫기");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-screen=result]")).toHaveCount(0);
});
