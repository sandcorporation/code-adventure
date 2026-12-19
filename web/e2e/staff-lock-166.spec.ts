import { type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "./support/compile-cache";

// 강사·관리자 계정은 잠금 예외(#166): 앞 단계를 풀지 않은 단계·보스방·숨은 던전을 주소로도 지도 칸으로도 연다. 학생은 그대로 막힌다.
// 낭독기가 읽는 지도 칸은 접근성 스냅샷으로 본다(SHOTS_DIR 에 남긴다).
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/ca-rv8d-shots";

test.use({ openLevels: false });

async function api(page: Page, method: string, path: string, body?: unknown): Promise<unknown> {
  return page.evaluate(
    async ([m, p, b]) => {
      const xsrf = () => decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]*)/)?.[1] ?? "");
      if (!xsrf()) await fetch("/api/me");
      const res = await fetch(p as string, { method: m as string, headers: { "Content-Type": "application/json", "X-XSRF-TOKEN": xsrf() }, body: b === undefined ? undefined : JSON.stringify(b) });
      if (!res.ok) throw new Error(`${p} ${res.status}`);
      return res.status === 204 ? null : res.json();
    },
    [method, path, body] as const,
  );
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/");
  await page.locator("[data-role=login]").click();
  await page.getByLabel("아이디").fill(username);
  await page.getByLabel("비밀번호").fill(password);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-role=account-name]")).toBeVisible();
}

test.beforeAll(async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL });
  const page = await ctx.newPage();
  await page.goto("/");
  await api(page, "POST", "/api/auth/login", { username: "owner", password: "owner-pass-1" });
  const room = (await api(page, "POST", "/api/classrooms", { name: "잠금반" })) as { id: number };
  const make = (username: string, displayName: string, role: string) => api(page, "POST", "/api/accounts", { username, password: "password1", displayName, role, classroomIds: [room.id] });
  await make("lock-teacher", "잠금강사", "INSTRUCTOR");
  await make("lock-student", "잠금학생", "STUDENT");
  await ctx.close();
});

for (const [who, username, password] of [["강사", "lock-teacher", "password1"], ["관리자", "owner", "owner-pass-1"]] as const) {
  test(`${who} 계정은 앞 단계를 풀기 전의 단계도 주소로 열고, 지도 칸에는 잠김이 없다`, async ({ page }) => {
    await signIn(page, username, password);
    await page.goto("/#/level/level-003");
    await expect(page.locator("[data-role=level-title]")).toContainText("1-3");
    await page.goto("/#/level/level-020");
    await expect(page.locator("[data-role=level-title]")).toContainText("1-20");

    await page.goto("/#/map");
    const cell = page.locator('[data-level="level-003"]');
    await expect(cell).toHaveAttribute("data-open", "true");
    await expect(cell).not.toHaveClass(/lock/);
    await expect(cell).not.toHaveAttribute("aria-label", /잠김/);
    await expect(page.locator('[data-level="level-020"]')).toHaveAttribute("data-open", "true");
    mkdirSync(SHOTS, { recursive: true });
    writeFileSync(`${SHOTS}/map-${username}.aria.txt`, await page.locator(".map").ariaSnapshot());
    // 칸을 눌러(Enter) 잠긴 단계로 들어간다
    await cell.click();
    await expect(page.locator("[data-role=level-title]")).toContainText("1-3");
  });
}

test("학생 계정은 같은 단계가 잠겨 있고 주소로도 지도로 돌아간다", async ({ page }) => {
  await signIn(page, "lock-student", "password1");
  await page.goto("/#/level/level-003");
  await expect(page).toHaveURL(/#\/map/);
  await expect(page.locator("[data-role=level-title]")).toHaveCount(0);
  const cell = page.locator('[data-level="level-003"]');
  await expect(cell).toHaveAttribute("data-open", "false");
  await expect(cell).toHaveAttribute("aria-label", /잠김/);
  mkdirSync(SHOTS, { recursive: true });
  writeFileSync(`${SHOTS}/map-lock-student.aria.txt`, await page.locator(".map").ariaSnapshot());
});
