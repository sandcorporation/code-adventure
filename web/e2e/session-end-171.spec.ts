import { type Browser, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test, installCompileCache } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";
import { SHOTS } from "./support/shots";

// 비밀번호를 다시 정하면 그 계정의 다른 세션이 끊긴다(#171). 끊긴 관리자 화면은 로그인 화면으로 돌아가 이유를 알려 주고,
// 비밀번호를 다시 정한 쪽 화면은 이어진다. 강사 화면·학생 화면도 같은 까닭을 알리고 로그인으로 돌아가는 길을 보인다(#175). 낭독기가 읽는 모습은 접근성 스냅샷으로 본다(SHOTS_DIR 에 남긴다).

test.use({ openLevels: false });

async function api(page: Page, method: string, path: string, body?: unknown): Promise<{ id?: number }> {
  return page.evaluate(
    async ([m, p, b]) => {
      const xsrf = () => decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]*)/)?.[1] ?? "");
      if (!xsrf()) await fetch("/api/me");
      const res = await fetch(p as string, { method: m as string, headers: { "Content-Type": "application/json", "X-XSRF-TOKEN": xsrf() }, body: b === undefined ? undefined : JSON.stringify(b) });
      if (!res.ok) throw new Error(`${p} ${res.status}`);
      return res.status === 204 ? {} : res.json();
    },
    [method, path, body] as const,
  );
}

async function login(page: Page, username: string, password: string) {
  await page.goto("/admin");
  await page.getByLabel("아이디").fill(username);
  await page.getByLabel("비밀번호").fill(password);
  await page.keyboard.press("Enter");
}

test("다른 곳에서 내 비밀번호를 다시 정하면 이 관리자 화면은 로그인으로 돌아가고, 다시 정한 쪽은 이어진다", async ({ page, browser }) => {
  await login(page, "owner", "owner-pass-1");
  await expect(page.getByTestId("me")).toContainText("원장");

  const other = await browser.newContext({ baseURL: "http://localhost:5199" });
  const op = await other.newPage();
  await login(op, "owner", "owner-pass-1");
  await expect(op.getByTestId("me")).toContainText("원장");
  const id = (await api(op, "GET", "/api/me")).id as number;

  try {
    await api(op, "PUT", `/api/accounts/${id}/password`, { password: "owner-pass-2" });
    // 다시 정한 쪽은 그대로 쓴다
    await expect(async () => expect((await api(op, "GET", "/api/me")).id).toBe(id)).toPass();

    // 다른 화면: 다음 동작에서 로그인 화면으로 돌아가 이유를 말한다
    await page.getByLabel("반 이름").fill("끊김");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toContainText("로그인이 끝났다");
    await expect(page.getByTestId("me")).toHaveCount(0);
    mkdirSync(SHOTS, { recursive: true });
    writeFileSync(`${SHOTS}/session-ended.aria.txt`, await page.locator("main").ariaSnapshot());
    await page.screenshot({ path: `${SHOTS}/session-ended.png` });

    // 옛 비밀번호는 안 되고 새 비밀번호로는 들어간다
    await page.getByLabel("아이디").fill("owner");
    await page.getByLabel("비밀번호").fill("owner-pass-1");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toContainText("맞지 않는다");
    await page.getByLabel("비밀번호").fill("owner-pass-2");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("me")).toContainText("원장");
  } finally {
    await api(op, "PUT", `/api/accounts/${id}/password`, { password: "owner-pass-1" });
    await other.close();
  }
});

/** 원장이 그 계정의 비밀번호를 다시 정한다(그 계정의 세션이 끊긴다). */
async function resetPassword(browser: Browser, baseURL: string | undefined, username: string, password: string) {
  const ctx = await browser.newContext({ baseURL });
  const page = await ctx.newPage();
  await page.goto("/");
  await api(page, "POST", "/api/auth/login", { username: "owner", password: "owner-pass-1" });
  const list = (await api(page, "GET", "/api/accounts")) as unknown as { id: number; username: string }[];
  const id = list.find((a) => a.username === username)?.id;
  if (id === undefined) throw new Error(`${username} 계정이 없다`);
  await api(page, "PUT", `/api/accounts/${id}/password`, { password });
  await ctx.close();
}

async function makeAccounts(browser: Browser, baseURL: string | undefined, classroom: string, accounts: { username: string; displayName: string; role: string }[]) {
  const ctx = await browser.newContext({ baseURL });
  const page = await ctx.newPage();
  await page.goto("/");
  await api(page, "POST", "/api/auth/login", { username: "owner", password: "owner-pass-1" });
  const room = (await api(page, "POST", "/api/classrooms", { name: classroom })) as { id?: number };
  for (const a of accounts) await api(page, "POST", "/api/accounts", { ...a, password: "password1", classroomIds: [room.id] });
  await ctx.close();
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/");
  await page.locator("[data-role=login]").click();
  await page.getByLabel("아이디").fill(username);
  await page.getByLabel("비밀번호").fill(password);
  await page.keyboard.press("Enter");
}

test("비밀번호가 다시 정해지면 강사 화면은 읽기를 멈추고 까닭을 알리고 다시 로그인하는 길을 보인다", async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  await makeAccounts(browser, baseURL, "끊김반", [
    { username: "end-teacher", displayName: "끊김강사", role: "INSTRUCTOR" },
    { username: "end-s1", displayName: "가나학생", role: "STUDENT" },
  ]);
  const ctx = await browser.newContext({ baseURL });
  const t = await ctx.newPage();
  await t.clock.install();
  let reads = 0;
  t.on("request", (r) => {
    if (/\/api\/classrooms\/\d+\/progress/.test(r.url())) reads++;
  });
  await signIn(t, "end-teacher", "password1");
  await expect(t).toHaveURL(/#\/class$/);
  await expect(t.locator("[data-student]")).toHaveCount(1);

  await resetPassword(browser, baseURL, "end-teacher", "password2");
  await Promise.all([t.waitForResponse((r) => /\/api\/classrooms\/\d+\/progress/.test(r.url()) && r.status() === 401), t.clock.fastForward(3000)]);
  const alert = t.getByRole("alert").filter({ hasText: "로그인이 끝났" });
  await expect(alert).toBeVisible();
  const again = alert.getByRole("button", { name: "다시 로그인" });
  await expect(again).toBeVisible();
  mkdirSync(SHOTS, { recursive: true });
  await t.screenshot({ path: `${SHOTS}/session-ended-class.png` });

  // 읽기를 멈췄다: 시계를 한참 당겨도 더 묻지 않는다
  const before = reads;
  await t.clock.fastForward(30_000);
  await t.evaluate(() => fetch("/api/me")); // 그 사이 나간 요청이 모두 세어지도록 한 번 오간다
  expect(reads, "세션이 끊긴 뒤에는 반 진도를 더 묻지 않는다").toBe(before);
  await expect(t.locator("[data-role=login]")).toBeVisible();

  // 새 비밀번호로 다시 로그인하면 강사 화면으로 돌아온다
  await again.click();
  await expect(t.getByRole("alert").filter({ hasText: "로그인이 끝났" })).toBeVisible();
  await t.getByLabel("아이디").fill("end-teacher");
  await t.getByLabel("비밀번호").fill("password2");
  await t.keyboard.press("Enter");
  await expect(t).toHaveURL(/#\/class$/);
  await expect(t.locator("[data-student]")).toHaveCount(1);
  await ctx.close();
});

test("비밀번호가 다시 정해지면 학생 화면은 저장되지 않았다고 알리고, 다시 로그인하면 방금 푼 풀이를 이어서 낸다", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  await makeAccounts(browser, baseURL, "끊김학생반", [{ username: "end-s2", displayName: "마바학생", role: "STUDENT" }]);
  const ctx = await browser.newContext({ baseURL });
  await installCompileCache(ctx);
  const s = await ctx.newPage();
  await signIn(s, "end-s2", "password1");
  await expect(s.locator("[data-role=account-name]")).toBeVisible();
  await s.goto("/#/level/level-001");
  await expect(s.locator(".editor-area")).toBeFocused();
  await fastReplay(s);

  // 1-1 을 3칸 걷게 고쳐 풀고(진도에 남을 풀이), 그 사이 원장이 비밀번호를 다시 정한다
  await s.keyboard.press("Control+Home");
  await s.keyboard.press("End");
  for (let i = 0; i < 3; i++) await s.keyboard.press("Backspace");
  await s.keyboard.type("3);");
  await resetPassword(browser, baseURL, "end-s2", "password2");
  await s.keyboard.press("Control+Enter");
  const alert = s.getByRole("alert").filter({ hasText: "로그인이 끝났" });
  await expect(alert).toBeVisible({ timeout: 60_000 });
  await expect(alert).toContainText("저장");
  await expect(s.locator("[data-role=login]")).toBeVisible();
  mkdirSync(SHOTS, { recursive: true });
  await s.screenshot({ path: `${SHOTS}/session-ended-student.png` });

  // 다시 로그인하면 이유를 다시 말하고, 로그인한 뒤 그 단계로 돌아와 방금 푼 풀이가 서버에 남는다
  await alert.getByRole("button", { name: "다시 로그인" }).click();
  await expect(s.getByRole("alert").filter({ hasText: "로그인이 끝났" })).toBeVisible();
  await s.getByLabel("아이디").fill("end-s2");
  await s.getByLabel("비밀번호").fill("password2");
  await s.keyboard.press("Enter");
  await expect(s).toHaveURL(/#\/level\/level-001$/);
  await expect(s.locator("[data-role=account-name]")).toContainText("마바학생");
  await expect(async () => {
    const mine = (await api(s, "GET", "/api/progress")) as unknown as { levelId: string; attempts: number }[];
    expect(mine.find((p) => p.levelId === "level-001")?.attempts ?? 0).toBeGreaterThan(0);
  }).toPass();
  await ctx.close();
});
