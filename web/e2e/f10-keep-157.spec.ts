import { type Browser, type Page } from "@playwright/test";
import { expect, test, installCompileCache } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";

// 리뷰 6바퀴(#157): 첫 F10 이 눌렸다는 표시 · 저장 중 누른 F10 · 깬 단계 코드 보존(+처음 코드로).
// 전부 지우고 새로 친 코드의 보존은 code-keep.test.ts, 런타임 예외(NullPointerException) 한국어 문장은 exception-notes.test.ts 가 본다.
const area = (page: Page) => page.locator(".editor-area");

async function open(page: Page, id: string) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/#/level/${id}`);
  await expect(area(page)).toBeFocused();
}

const stillOnTurn = (page: Page) => page.waitForFunction(() => !(window as unknown as { dungeon: { player: { state(): { playing: boolean } } } }).dungeon.player.state().playing);

test("첫 F10: 컴파일이 오래 걸려도 눌렀다는 표시가 바로 보이고, 끝나면 한 턴씩 보기로 선다", async ({ page }) => {
  await open(page, "level-001");
  await fastReplay(page);
  await page.evaluate(() => {
    const w = window as unknown as { __ccBuild?: (...a: unknown[]) => Promise<unknown> };
    const orig = w.__ccBuild!;
    w.__ccBuild = (...a) => new Promise((r) => setTimeout(() => r(orig(...a)), 2500));
  });
  await page.keyboard.press("F10");
  // 컴파일 응답은 아직 2초 넘게 남았다: 그 사이에 한 턴씩 보려고 누른 것이 화면에 보인다
  await expect(page.locator(".status")).toContainText("한 턴씩", { timeout: 1000 });
  await expect(page.locator(".status")).toBeVisible();
  await expect(page.getByRole("button", { name: /^실행/ })).toBeDisabled();
  await expect(page.locator(".screen.game")).not.toHaveAttribute("data-turn", "1");
  await expect(page.locator(".screen.game")).toHaveAttribute("data-turn", "1", { timeout: 45_000 });
});

async function createStudent(browser: Browser, baseURL: string | undefined, username: string, password: string, displayName: string) {
  const ctx = await browser.newContext({ baseURL });
  const page = await ctx.newPage();
  await page.goto("/");
  await page.evaluate(
    async ([u, p, n]) => {
      const xsrf = () => decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]*)/)?.[1] ?? "");
      const post = async (path: string, body: unknown) => {
        if (!xsrf()) await fetch("/api/me");
        const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", "X-XSRF-TOKEN": xsrf() }, body: JSON.stringify(body) });
        if (!res.ok) throw new Error(`${path} ${res.status}`);
      };
      await post("/api/auth/login", { username: "owner", password: "owner-pass-1" });
      await post("/api/accounts", { username: u, password: p, displayName: n, role: "STUDENT" });
    },
    [username, password, displayName],
  );
  await ctx.close();
}

test("저장하는 동안 누른 F10 도 연속 재생이 아니라 한 턴씩 보기로 간다(진도 저장 응답을 붙잡는다)", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  await createStudent(browser, baseURL, "han-teon", "password1", "한턴");
  const ctx = await browser.newContext({ baseURL });
  await installCompileCache(ctx);
  const page = await ctx.newPage();
  await page.goto("/");
  await page.locator("[data-role=login]").click();
  await page.getByLabel("아이디").fill("han-teon");
  await page.getByLabel("비밀번호").fill("password1");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-role=account-name]")).toBeVisible();
  await page.goto("/#/level/level-001");
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
  // 저장 요청이 나가면 응답을 붙잡는다
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  let held!: () => void;
  const reached = new Promise<void>((r) => (held = r));
  await page.route("**/submissions", async (route) => {
    held();
    await gate;
    await route.continue();
  });
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("End");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Backspace");
  await page.keyboard.insertText("3);");
  await page.keyboard.press("Control+Enter");
  await reached; // 컴파일·실행은 끝났고 저장 응답을 기다리는 중이다
  await page.keyboard.press("F10");
  release();
  await expect(page.locator(".screen.game")).toHaveAttribute("data-turn", "1", { timeout: 30_000 });
  await stillOnTurn(page);
  await expect(page.locator(".screen.game")).toHaveAttribute("data-turn", "1");
  await ctx.close();
});

const fileOf = (page: Page) => area(page).inputValue();
async function ranCode(page: Page, text: string) {
  await area(page).focus();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  if (text) await page.keyboard.insertText(text);
  await page.keyboard.press("Control+Enter");
  await expect(page.locator("[data-screen=result]")).toBeVisible({ timeout: 60_000 });
}

test("줄만 바꿔 실행한 코드는 다시 열면 그대로고, 공백뿐인 제출은 처음 코드로 열리며 「처음 코드로」가 초안으로 돌린다", async ({ page }) => {
  await open(page, "level-002");
  await fastReplay(page);
  const draft = await fileOf(page);
  await ranCode(page, "hero.step(3);\n");
  await page.goto("/#/map");
  await page.goto("/#/level/level-002");
  await expect(area(page)).toHaveValue("hero.step(3);\n");
  await fastReplay(page);
  // 공백뿐인 제출은 내 코드가 아니다: 되살리면 처음 연 화면의 설명이 지워진다(#151) — 다시 열면 처음 코드
  await ranCode(page, "");
  await page.goto("/#/map");
  await page.goto("/#/level/level-002");
  await expect(area(page)).toHaveValue(draft);
  await expect(page.locator("[data-role=reset-code]")).toBeVisible();
});
