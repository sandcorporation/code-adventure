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

// #201 5: 로그인 단추는 이름·비밀번호 칸 바로 뒤에 온다. 맨 위 「로그인」 단추는 로그인 화면에서 Tab 순서를 앞서 가로채지 않는다.
test("로그인 화면: Tab 은 아이디 → 비밀번호 → 로그인 단추 순서이고 맨 위에는 따로 로그인 단추가 없다", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-role=login]").click();
  const id = page.getByLabel("아이디");
  await expect(id).toBeFocused();
  await expect(page.locator("[data-role=login]")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("비밀번호")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("form button[type=submit]")).toBeFocused();
  // 돌아가면 맨 위 단추가 다시 생긴다
  await page.getByRole("button", { name: "돌아가기" }).click();
  await expect(page.locator("[data-role=login]")).toBeVisible();
});
