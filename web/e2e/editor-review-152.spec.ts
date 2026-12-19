import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";
import { mkdirSync } from "node:fs";

// 리뷰 5바퀴(#152): 겹친 컴파일 오류가 잘리지 않고 한국어로 나온다 · 잠긴 줄이 걸린 전체 선택 지우기·입력은 알림을 내고
// 글자가 잠긴 줄 앞에 붙지 않는다 · ↑↓ 는 줄 번호가 붙은 줄(논리 줄) 단위 · 처음 F10 한 번에 한 턴이 간다.
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/ca-152-shots";
const area = (page: Page) => page.locator(".editor-area");
const KEY = "dungeon.progress";
const star3 = { escape: true, treasure: true, code: true };
const LONG = "// " + "가나다라 마바사 ".repeat(18);

async function open(page: Page, id: string) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/#/level/${id}`);
  await expect(area(page)).toBeFocused();
}

const sel = (page: Page) => page.evaluate(() => { const a = document.querySelector(".editor-area") as HTMLTextAreaElement; return { s: a.selectionStart, e: a.selectionEnd, d: a.selectionDirection, v: a.value }; });
const setSel = (page: Page, s: number, e = s) => page.evaluate(([a, b]) => (document.querySelector(".editor-area") as HTMLTextAreaElement).setSelectionRange(a, b), [s, e]);

test("10-20: abstract 메서드를 안 채운 클래스가 여럿이어도 한국어 문장과 줄 번호로 모두 읽힌다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  // 10-20 은 보스방: 10층 1~19단계를 3별로 해 두면 열린다
  const levels: Record<string, unknown> = {};
  for (let i = 181; i < 200; i++) levels[`level-${i}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, levels] as const);
  await open(page, "level-200");
  // 바깥 클래스 셋 + Walker 안에 든 클래스 둘(javac 는 「Walker.Delta is not abstract …」로 적는다)
  const at = (await area(page).inputValue()).indexOf("class Walker {\n") + "class Walker {\n".length;
  await setSel(page, at);
  await page.keyboard.insertText(["Delta", "Epsilon"].map((n) => `    class ${n} implements Strategy {\n    }\n`).join(""));
  await setSel(page, (await area(page).inputValue()).length);
  await page.keyboard.insertText("\n" + ["Alpha", "Beta", "Gamma"].map((n) => `class ${n} implements Strategy {\n}\n`).join("\n"));
  await page.keyboard.press("Control+Enter");
  const diag = page.locator(".diag");
  await expect(diag).toBeVisible({ timeout: 45_000 });
  const items = diag.locator("li");
  await expect(items).toHaveCount(6); // Careful(처음 코드) + 새로 만든 다섯
  for (const n of ["Alpha", "Beta", "Gamma", "Delta", "Epsilon"]) {
    await expect(diag).toContainText(new RegExp(`\\d+번째 줄: ${n} 에 Strategy 이 약속한 act 메서드가 없어요`));
  }
  await expect(diag).not.toContainText("알 수 없는 오류");
  await expect(diag).not.toContainText("is not abstract");
  // 잘리지 않는다: 목록이 안에서 스크롤되지 않고, 마지막 줄이 화면 안에 통째로 들어온다
  const m = await diag.evaluate((el) => {
    const last = el.lastElementChild!.getBoundingClientRect();
    return { clipped: el.scrollHeight > el.clientHeight + 1, lastBottom: last.bottom, boxBottom: el.getBoundingClientRect().bottom, vh: window.innerHeight };
  });
  expect(m.clipped, "오류 목록이 안에서 스크롤돼 맨 아래 줄이 잘린다").toBe(false);
  expect(m.lastBottom).toBeLessThanOrEqual(m.boxBottom + 1);
  expect(m.boxBottom).toBeLessThanOrEqual(m.vh);
  await page.screenshot({ path: `${SHOTS}/diag-many-ko.png` });
});

test("6-1: 잠긴 줄이 걸린 전체 선택 → Delete·입력은 알림을 내고, 글자가 잠긴 줄 앞에 붙지 않는다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await open(page, "level-101");
  const before = await area(page).inputValue();
  const note = page.locator("[data-role=editor-notice]");
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Delete");
  await expect(note).toBeVisible();
  await expect(note).toContainText("잠긴 줄");
  expect(await area(page).inputValue()).toBe(before);
  // 고른 곳이 그대로 남아 있어야 이어 친 글자가 엉뚱한 곳(글 맨 앞)에 붙지 않는다
  expect(await sel(page)).toMatchObject({ s: 0, e: before.length });
  await page.keyboard.type("walk(20);");
  expect(await area(page).inputValue()).toBe(before);
  await expect(note).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/locked-select-all.png` });
  // 전체 선택 뒤 글자 하나(대체)·Backspace 도 같다
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Backspace");
  expect(await area(page).inputValue()).toBe(before);
  // 고칠 수 있는 한 줄 안에서는 여전히 지워진다
  const first = before.indexOf("\n");
  await setSel(page, 0, first);
  await page.keyboard.press("Delete");
  expect(await area(page).inputValue()).toBe(before.slice(first));
});

test("↑↓ 는 줄바꿈된 줄에서도 줄 번호가 붙은 줄(논리 줄) 단위로 움직인다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await open(page, "level-101");
  // 첫 줄에 긴 글을 이어 써서 여러 화면 줄로 꺾이게 한다
  await page.keyboard.insertText(LONG);
  const L = await page.evaluate(() => {
    const a = document.querySelector(".editor-area") as HTMLTextAreaElement;
    const v = a.value;
    const end = v.indexOf("\n");
    const mid = Math.floor(end / 2);
    a.setSelectionRange(mid, mid);
    const lh = parseFloat(getComputedStyle(a).lineHeight);
    return { end, mid, wrapped: a.scrollHeight > lh * 3, next: v.indexOf("\n", end + 1), text: v };
  });
  expect(L.wrapped, "긴 줄이 여러 화면 줄로 꺾여야 시험이 된다").toBe(true);
  // ↓: 같은 줄의 다음 화면 줄이 아니라 다음 논리 줄(둘째 줄)로 간다. 칸이 모자라면 줄 끝
  await page.keyboard.press("ArrowDown");
  const down = await sel(page);
  const second = L.end + 1;
  expect(down.s).toBe(Math.min(second + L.mid, L.next));
  expect(down.s).toBeGreaterThan(L.end);
  // ↑: 다시 첫 줄로, 처음 있던 칸으로 돌아온다(↓ 로 줄어든 칸이 아니라)
  await page.keyboard.press("ArrowUp");
  expect((await sel(page)).s).toBe(L.mid);
  // Shift+↓ 는 논리 줄 단위로 고르는 곳을 넓힌다
  await page.keyboard.press("Shift+ArrowDown");
  const shifted = await sel(page);
  expect(shifted.s).toBe(L.mid);
  expect(shifted.e).toBe(Math.min(second + L.mid, L.next));
  await page.screenshot({ path: `${SHOTS}/wrap-arrow-down.png` });
  // 첫 줄에서 ↑ 는 글 맨 앞, 마지막 줄에서 ↓ 는 글 맨 끝
  await setSel(page, L.mid);
  await page.keyboard.press("ArrowUp");
  expect((await sel(page)).s).toBe(0);
  await setSel(page, L.text.length - 1);
  await page.keyboard.press("ArrowDown");
  expect((await sel(page)).s).toBe(L.text.length);
});

test("1-1: 처음 열자마자 F10 한 번이면 한 턴이 간다(컴파일 중이어도 끝난 뒤 이어 간다)", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await open(page, "level-001");
  await page.keyboard.press("F10");
  await expect(page.locator(".screen.game")).toHaveAttribute("data-turn", "1", { timeout: 45_000 });
  await expect(page.locator(".turnchip")).toContainText("턴 1 /");
  await page.screenshot({ path: `${SHOTS}/first-f10.png` });
});

test("컴파일 중에 누른 F10 은 사라지지 않고, 끝난 뒤 한 턴씩 보기로 이어 간다", async ({ page }) => {
  await open(page, "level-001");
  await fastReplay(page);
  // 컴파일이 끝나기 전에 F10 이 눌린 것을 만든다: 컴파일 응답을 잠깐 붙잡는다
  await page.evaluate(() => {
    const w = window as unknown as { __ccBuild?: (...a: unknown[]) => Promise<unknown> };
    const orig = w.__ccBuild!;
    w.__ccBuild = (...a) => new Promise((r) => setTimeout(() => r(orig(...a)), 600));
  });
  await page.keyboard.press("Control+Enter");
  await expect(page.locator(".status")).toContainText("컴파일 중");
  await page.keyboard.press("F10");
  // 연속 재생이 아니라 한 턴씩 보기로 선다: 한 턴에서 멈춰 있다
  await expect(page.locator(".screen.game")).toHaveAttribute("data-turn", "1", { timeout: 45_000 });
  await page.waitForFunction(() => !(window as unknown as { dungeon: { player: { state(): { playing: boolean } } } }).dungeon.player.state().playing);
  await expect(page.locator(".screen.game")).toHaveAttribute("data-turn", "1");
});

test.describe("진짜 컴파일 Worker(차갑게 시작)", () => {
  test.use({ compileCache: false });
  test("1-1: 처음 열자마자 F10 을 누르면 컴파일이 끝난 뒤 한 턴이 간다", async ({ page }) => {
    test.setTimeout(90_000);
    await open(page, "level-001");
    await page.keyboard.press("F10");
    await page.keyboard.press("F10"); // 컴파일이 도는 동안 초조하게 한 번 더 눌러도 한 턴이다
    await expect(page.locator(".screen.game")).toHaveAttribute("data-turn", "1", { timeout: 60_000 });
    await page.waitForFunction(() => !(window as unknown as { dungeon: { player: { state(): { playing: boolean } } } }).dungeon.player.state().playing);
    await expect(page.locator(".screen.game")).toHaveAttribute("data-turn", "1");
  });
});
