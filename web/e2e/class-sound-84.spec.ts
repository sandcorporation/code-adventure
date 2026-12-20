import { type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { expect, test } from "./support/compile-cache";
import { SHOTS } from "./support/shots";

// 반 설정(#84): 강사가 반의 소리를 끄면 그 반 학생 화면에서 소리 단추가 사라지고(소리 꺼짐), 켜면 돌아온다. 설정은 서버에 저장된다.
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

async function setup(browser: Browser, baseURL: string | undefined) {
  const ctx = await browser.newContext({ baseURL });
  const page = await ctx.newPage();
  await page.goto("/");
  await api(page, "POST", "/api/auth/login", { username: "owner", password: "owner-pass-1" });
  const room = (await api(page, "POST", "/api/classrooms", { name: "소리반" })) as { id: number };
  const make = (username: string, displayName: string, role: string) =>
    api(page, "POST", "/api/accounts", { username, password: "password1", displayName, role, classroomIds: [room.id] });
  await make("snd-teacher", "소리강사", "INSTRUCTOR");
  await make("snd-student", "소리학생", "STUDENT");
  await ctx.close();
}

async function signIn(page: Page, username: string) {
  await page.goto("/");
  await page.locator("[data-role=login]").click();
  await page.getByLabel("아이디").fill(username);
  await page.getByLabel("비밀번호").fill("password1");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-role=account-name]")).toBeVisible();
}

test("강사가 반의 소리를 끄면 그 반 학생의 소리 단추가 사라지고, 켜면 돌아온다", async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  mkdirSync(SHOTS, { recursive: true });
  await setup(browser, baseURL);

  const teacherCtx = await browser.newContext({ baseURL });
  const t = await teacherCtx.newPage();
  const studentCtx = await browser.newContext({ baseURL });
  const s = await studentCtx.newPage();

  await signIn(s, "snd-student");
  await expect(s.locator("[data-role=sound-toggle]")).toBeVisible();

  await signIn(t, "snd-teacher");
  await expect(t).toHaveURL(/#\/class$/);
  const klass = t.locator("[data-role=class-sound]");
  await expect(klass).toHaveAttribute("aria-pressed", "true");
  await t.screenshot({ path: `${SHOTS}/class-sound-on.png` });

  await klass.click();
  await expect(klass).toHaveAttribute("aria-pressed", "false");
  await expect(klass).toHaveText("반 소리 끔");
  await t.screenshot({ path: `${SHOTS}/class-sound-off.png` });
  // 저장돼 있다: 다시 열어도 꺼져 있다
  await t.reload();
  await expect(klass).toHaveAttribute("aria-pressed", "false");

  // 그 반 학생: 다시 열면 소리 단추가 없다
  await s.reload();
  await expect(s.locator("[data-role=account-name]")).toBeVisible();
  await expect(s.locator("[data-role=sound-toggle]")).toBeHidden();
  await s.screenshot({ path: `${SHOTS}/student-class-sound-off.png`, clip: { x: 0, y: 0, width: 1280, height: 80 } });

  await klass.click();
  await expect(klass).toHaveAttribute("aria-pressed", "true");
  await s.reload();
  await expect(s.locator("[data-role=sound-toggle]")).toBeVisible();

  await teacherCtx.close();
  await studentCtx.close();
});
