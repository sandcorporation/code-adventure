import { type Browser, type Page } from "@playwright/test";
import { expect, test, installCompileCache } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";

// 리뷰 6바퀴(#157): 첫 F10 이 눌렸다는 표시 · 저장 중 누른 F10 · 깬 단계 코드 보존(+처음 코드로) · 런타임 예외 한국어.
const area = (page: Page) => page.locator(".editor-area");
const KEY = "dungeon.progress";
const star3 = { escape: true, treasure: true, code: true };

async function open(page: Page, id: string) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/#/level/${id}`);
  await expect(area(page)).toBeFocused();
}

const setSel = (page: Page, s: number, e = s) => page.evaluate(([a, b]) => (document.querySelector(".editor-area") as HTMLTextAreaElement).setSelectionRange(a, b), [s, e]);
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

test("깬 단계를 다시 열면 전부 지우고 새로 쳐 실행한 코드가 그대로 나온다", async ({ page }) => {
  await open(page, "level-002");
  await fastReplay(page);
  await ranCode(page, "hero.step(2);");
  await page.goto("/#/map");
  await page.goto("/#/level/level-002");
  await expect(area(page)).toHaveValue("hero.step(2);\n");
});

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

test("10-20: 맵에 go 를 안 넣어 NullPointerException 이면 영어 이름 대신 한국어 문장과 줄 번호가 나온다", async ({ page }) => {
  const levels: Record<string, unknown> = {};
  for (let i = 181; i < 200; i++) levels[`level-${i}`] = { stars: star3, tries: 1, fails: 0, hints: 0 };
  await page.addInitScript(([k, v]) => localStorage.setItem(k as string, JSON.stringify({ levels: v })), [KEY, levels] as const);
  await open(page, "level-200");
  await fastReplay(page);
  const text = await fileOf(page);
  await setSel(page, text.indexOf("class Careful extends Walker implements Strategy {\n") + "class Careful extends Walker implements Strategy {\n".length);
  await page.keyboard.insertText("    public void act(Hero hero) {\n        hero.step();\n    }\n");
  await page.keyboard.press("Control+Enter");
  const card = page.locator("[data-screen=result]");
  await expect(card).toBeVisible({ timeout: 60_000 });
  const notes = (await card.locator(".row.note").allInnerTexts()).join(" / ") || (await card.innerText());
  expect(notes).toMatch(/비어 있는 값\(null\)/);
  expect(notes).toMatch(/\d+번째 줄/);
  expect(notes).not.toMatch(/^NullPointerException/m);
});
