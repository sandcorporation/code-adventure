import { expect, test } from "@playwright/test";

// 로그인이 묶였을 때(429) 기다릴 시간과 풀어 달라는 길을 말한다. 서버가 Retry-After 를 주면 그 초를, 없으면 최대 60초를 말한다.
async function submit(page: import("@playwright/test").Page, headers: Record<string, string>) {
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({
      status: 429,
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ message: "로그인이 잠시 막혔다. 잠시 뒤에 다시 하거나 관리자에게 알려라" }),
    }),
  );
  await page.goto("/#/login");
  await page.getByLabel("아이디").fill("teacher");
  await page.getByLabel("비밀번호").fill("wrong-pass-123");
  await page.keyboard.press("Enter");
  return page.locator("[data-role=login-error]");
}

test("묶인 로그인: 서버가 준 남은 초와 「이 계정 제한 풀기」 길을 말한다", async ({ page }) => {
  const err = await submit(page, { "Retry-After": "7" });
  await expect(err).toContainText("7초");
  await expect(err).toContainText("이 계정 제한 풀기");
});

test("묶인 로그인: 남은 초가 없으면 최대 60초라고 말한다", async ({ page }) => {
  const err = await submit(page, {});
  await expect(err).toContainText("60초");
  await expect(err).toContainText("이 계정 제한 풀기");
});
