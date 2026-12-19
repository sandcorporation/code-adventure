import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";
import { fastReplay } from "./support/fast-replay";

// 1366×768 에서 코드 쪽(#139): 쓸 수 있는 명령 목록 전체·긴 주석·잠긴 줄 알림·결과 창의 초점.
const KEY = "dungeon.progress";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/rv3w-shots";
const star3 = { escape: true, treasure: true, code: true };
const area = (page: Page) => page.locator(".editor-area");

/** 단계 번호(level-NNN) 앞의 단계를 모두 3별로 해 그 단계를 연다. */
async function open(page: Page, n: number) {
  const levels: Record<string, unknown> = {};
  for (let i = 1; i < n; i++) levels[`level-${String(i).padStart(3, "0")}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, levels] as const);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/#/level/level-${String(n).padStart(3, "0")}`);
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
}

test("쓸 수 있는 명령 목록은 다 보이거나, 펼치는 단추로 끝까지 읽힌다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await open(page, 145);
  const box = page.locator(".apis");
  const last = box.locator("code").last();
  const inside = async () => {
    const b = await box.boundingBox();
    const c = await last.boundingBox();
    return !!b && !!c && c.y >= b.y - 0.5 && c.y + c.height <= b.y + b.height + 0.5;
  };
  if (!(await inside())) {
    const toggle = page.locator("[data-role=apis-toggle]");
    await expect(toggle, "잘린 목록에는 펼치는 단추가 있다").toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  }
  expect(await inside(), "목록 끝 명령이 상자 안에 보인다").toBe(true);
  // 펼쳐도 코드 칸이 줄 여러 개는 남는다
  const editor = await page.locator(".editor").boundingBox();
  expect(editor!.height).toBeGreaterThan(24 * 6);
  await page.screenshot({ path: `${SHOTS}/1366-apis.png` });
});

test("긴 주석 줄은 줄바꿈되어 가로로 쓸리지 않고, 줄 번호·강조가 줄 단위로 맞는다", async ({ page }) => {
  await open(page, 200);
  const dims = await area(page).evaluate((el: HTMLTextAreaElement) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
  expect(dims.sw, "가로로 쓸리지 않는다").toBeLessThanOrEqual(dims.cw + 1);
  // 줄 번호는 글 줄 수만큼이고, 번호마다 그 줄의 높이를 가진다(줄바꿈된 줄은 번호 칸도 높다)
  const rows = await page.evaluate(() => {
    const back = [...document.querySelectorAll<HTMLElement>(".editor-back > .ln")];
    const num = [...document.querySelectorAll<HTMLElement>(".editor-gutter > .ln")];
    return { n: back.length, g: num.length, same: back.every((b, i) => Math.abs(b.offsetTop - (num[i]?.offsetTop ?? -99)) < 1 && Math.abs(b.offsetHeight - (num[i]?.offsetHeight ?? -99)) < 1), tall: back.some((b) => b.offsetHeight > 24) };
  });
  expect(rows.g).toBe(rows.n);
  expect(rows.same).toBe(true);
  expect(rows.tall, "긴 줄은 둘 넘는 줄로 접힌다").toBe(true);
  await page.screenshot({ path: `${SHOTS}/1366-long-comment.png` });
});

// 6-1 · 6-2 · 9-3
for (const [n, name] of [[101, "6-1"], [102, "6-2"], [163, "9-3"]] as const) {
  test(`${name}: 잠긴 줄을 지우려 하면 알림이 코드 칸 안에 보인다(Ctrl+A → Backspace)`, async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true });
    await open(page, n);
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    const note = page.locator("[data-role=editor-notice]");
    await expect(note).toBeVisible();
    await expect(note).toContainText("잠긴 줄은 고칠 수 없어요");
    const box = (await note.boundingBox())!;
    const ed = (await page.locator(".editor").boundingBox())!;
    expect(box.y, "알림이 화면 안").toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, "알림이 화면 안").toBeLessThanOrEqual(768);
    expect(box.y).toBeGreaterThanOrEqual(ed.y - 1);
    expect(box.y + box.height).toBeLessThanOrEqual(ed.y + ed.height + 1);
    // 글자가 알림 상자 안에 다 든다(잘리지 않는다)
    const clipped = await note.evaluate((el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1);
    expect(clipped).toBe(false);
    await page.screenshot({ path: `${SHOTS}/1366-locked-${name}.png` });
  });
}

test("결과 창: Tab 이 창 밖으로 새지 않고, 다시 하기로 닫으면 코드 칸으로 초점이 돌아온다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await open(page, 1);
  await area(page).fill("    hero.step(1);");
  await page.keyboard.press("Control+Enter");
  const dlg = page.locator("[data-screen=result]");
  await expect(dlg).toBeVisible({ timeout: 0 });
  const inside = () => page.evaluate(() => document.querySelector("[data-screen=result]")!.contains(document.activeElement));
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    expect(await inside(), `Tab ${i + 1}번째`).toBe(true);
  }
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(await inside(), `Shift+Tab ${i + 1}번째`).toBe(true);
  }
  await page.screenshot({ path: `${SHOTS}/1366-result-focus.png` });
  // 마우스로 코드 칸을 눌러도 초점은 창에 남는다
  await page.locator(".editor").click({ position: { x: 100, y: 40 } });
  expect(await inside()).toBe(true);
  await page.keyboard.press("r");
  await expect(dlg).toHaveCount(0);
  await expect(area(page)).toBeFocused();
});
