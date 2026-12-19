import { type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "./support/compile-cache";

// 비밀번호를 다시 정하면 그 계정의 다른 세션이 끊긴다(#171). 끊긴 관리자 화면은 로그인 화면으로 돌아가 이유를 알려 주고,
// 비밀번호를 다시 정한 쪽 화면은 이어진다. 낭독기가 읽는 모습은 접근성 스냅샷으로 본다(SHOTS_DIR 에 남긴다).
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/ca-rv10d-shots";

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
