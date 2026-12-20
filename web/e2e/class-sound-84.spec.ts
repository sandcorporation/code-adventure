import { type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { asOwner } from "./support/api";
import { expect, installFrameThrottle, test } from "./support/compile-cache";
import { SHOTS } from "./support/shots";

// 반 설정(#84): 강사가 반의 소리를 끄면 그 반 학생 화면에서 소리 단추가 사라지고(소리 꺼짐), 켜면 돌아온다. 설정은 서버에 저장된다.
async function setup(browser: Browser, baseURL: string | undefined) {
  await asOwner(browser, baseURL, async (api) => {
    const room = await api.call<{ id: number }>("POST", "/api/classrooms", { name: "소리반" });
    const make = (username: string, displayName: string, role: string) =>
      api.call("POST", "/api/accounts", { username, password: "password1", displayName, role, classroomIds: [room.id] });
    await make("snd-teacher", "소리강사", "INSTRUCTOR");
    await make("snd-student", "소리학생", "STUDENT");
  });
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
  await installFrameThrottle(studentCtx);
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
  await expect(klass).toHaveAccessibleName("반 소리");
  await expect(klass.locator(".toggle-state")).toHaveText("끔");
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
