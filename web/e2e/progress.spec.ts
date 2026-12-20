import { type Browser, type Page } from "@playwright/test";
import { expect, test, installCompileCache } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";

// 로그인한 학생의 진도는 서버에 남아, 다른 브라우저 맥락(다른 기기)에서 로그인해도 같다.
const area = (page: Page) => page.locator(".editor-area");
const resultCard = (page: Page) => page.locator("[data-screen=result]");

/** 원장이 학생 계정을 만든다(API 를 같은 출처에서 부른다). */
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

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/");
  await page.locator("[data-role=login]").click();
  await page.getByLabel("아이디").fill(username);
  await page.getByLabel("비밀번호").fill(password);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-role=account-name]")).toBeVisible();
}

test("로그인해서 1단계를 풀면 다른 브라우저 맥락에서 로그인해도 같은 진도·마지막 코드가 보인다", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  await createStudent(browser, baseURL, "mi-rae", "password1", "최미래");

  // 첫 기기
  const first = await browser.newContext({ baseURL });
  await installCompileCache(first);
  const a = await first.newPage();
  await signIn(a, "mi-rae", "password1");
  await expect(a.locator("[data-role=account-name]")).toContainText("최미래");
  await expect(a.locator("[data-role=next-level]")).toContainText("1-1 첫 걸음");
  await a.keyboard.press("Enter");
  await expect(a.locator("[data-screen=story]")).toBeVisible();
  await a.keyboard.press("Space");
  await expect(area(a)).toBeFocused();
  await fastReplay(a);
  await a.keyboard.press("Control+Home");
  await a.keyboard.press("End");
  for (let i = 0; i < 3; i++) await a.keyboard.press("Backspace");
  await a.keyboard.type("3);");
  await a.keyboard.press("Control+Enter");
  await expect(resultCard(a)).toBeVisible({ timeout: 60_000 });
  await expect(resultCard(a).locator(".bigstars")).toHaveAttribute("data-stars", "3");
  await first.close();

  // 다른 기기: 이 브라우저에는 진도가 없지만 로그인하면 이어진다
  const second = await browser.newContext({ baseURL });
  const b = await second.newPage();
  await signIn(b, "mi-rae", "password1");
  await expect(b.locator("[data-role=next-level]")).toContainText("1-2");
  await b.goto("/#/map");
  await expect(b.locator('[data-level="level-001"] .stars')).toHaveAttribute("data-stars", "3");
  await b.goto("/#/level/level-001");
  await expect(area(b)).toHaveValue(/hero\.step\(3\);/);

  // 로그아웃하면 손님 진도(비어 있음)로 돌아간다
  await b.locator("[data-role=logout]").click();
  await expect(b.locator("[data-role=login]")).toBeVisible();
  await expect(b.locator("[data-role=next-level]")).toContainText("1-1");
  await second.close();
});

test("틀린 비밀번호는 오류를 보이고 로그인하지 않는다", async ({ page }) => {
  await page.goto("/#/login");
  await page.getByLabel("아이디").fill("owner");
  await page.getByLabel("비밀번호").fill("wrong-pass-123");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-role=login-error]")).not.toBeEmpty();
  await expect(page.locator("[data-role=account-name]")).toHaveCount(0);
});
