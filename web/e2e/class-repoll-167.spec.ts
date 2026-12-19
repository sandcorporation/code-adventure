import { type Browser, type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";

// 강사 화면 폴링(#167): 바뀌지 않은 행은 그대로 두어, 고른 행의 초점·낭독이 3초마다 되풀이되지 않는다.
// 낭독기는 초점이 새로 들어오는 요소를 읽는다 — 그래서 「폴링 두 번 뒤 고른 행이 같은 요소이고 초점 사건이 더 없는가」를 본다.
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/ca-rv8a-shots";
const FAIL_CODE = "import kr.sandcorp.dungeon.Adventure;\n\npublic class Fail extends Adventure {\n    @Override\n    public void run() {\n        hero.step();\n    }\n}\n";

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
  const room = (await api(page, "POST", "/api/classrooms", { name: "폴링반" })) as { id: number };
  const make = (username: string, displayName: string, role: string) => api(page, "POST", "/api/accounts", { username, password: "password1", displayName, role, classroomIds: [room.id] });
  await make("poll-teacher", "폴링강사", "INSTRUCTOR");
  await make("poll-s1", "마바학생", "STUDENT");
  await make("poll-s2", "사아학생", "STUDENT");
  await ctx.close();
}

test("강사 화면: 바뀌지 않은 폴링은 고른 행을 그대로 두어 초점·낭독이 되풀이되지 않는다", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  mkdirSync(SHOTS, { recursive: true });
  await setup(browser, baseURL);

  const ctx = await browser.newContext({ baseURL });
  const t = await ctx.newPage();
  await t.clock.install();
  await t.goto("/");
  await t.locator("[data-role=login]").click();
  await t.getByLabel("아이디").fill("poll-teacher");
  await t.getByLabel("비밀번호").fill("password1");
  await t.keyboard.press("Enter");
  await expect(t).toHaveURL(/#\/class$/);
  const rows = t.locator("[data-student]");
  await expect(rows).toHaveCount(2);
  const table = t.getByRole("grid", { name: "반 학생 진도" });

  await t.keyboard.press("ArrowDown");
  await expect(table.getByRole("row", { selected: true })).toHaveCount(1);
  const picked = await t.locator("tr[aria-selected=true]").elementHandle();
  if (!picked) throw new Error("고른 행이 없다");

  // 이 뒤로 초점이 새로 들어오는 횟수와 행 목록이 바뀌는 횟수를 센다
  await t.evaluate(() => {
    const w = window as unknown as { __focusIn: number; __bodyMutations: number };
    w.__focusIn = 0;
    w.__bodyMutations = 0;
    document.addEventListener("focusin", () => void w.__focusIn++);
    const tbody = document.querySelector("[data-screen=class] tbody, .classview tbody");
    if (!tbody) throw new Error("tbody 가 없다");
    new MutationObserver((list) => void (w.__bodyMutations += list.length)).observe(tbody, { childList: true, subtree: true, attributes: true, characterData: true });
  });

  for (let i = 0; i < 2; i++) {
    await Promise.all([t.waitForResponse((r) => /\/api\/classrooms\/\d+\/progress/.test(r.url())), t.clock.fastForward(3000)]);
    // 응답이 와서 그려질 때까지 한 박자
    await t.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  }

  expect(await picked.evaluate((n) => n.isConnected), "고른 행이 새 요소로 바뀌었다").toBe(true);
  expect(await t.evaluate(() => document.activeElement === document.querySelector("tr[aria-selected=true]")), "초점이 고른 행에 있다").toBe(true);
  expect(await t.evaluate(() => (window as unknown as { __focusIn: number }).__focusIn), "폴링 때 초점 사건이 다시 났다").toBe(0);
  expect(await t.evaluate(() => (window as unknown as { __bodyMutations: number }).__bodyMutations), "바뀐 것이 없는데 행이 다시 그려졌다").toBe(0);
  await expect(table).toMatchAriaSnapshot(`
    - grid "반 학생 진도":
      - rowgroup:
        - row "학생 지금 문제 챕터 별 지금 단계 실패 지금 단계 힌트 상태"
      - rowgroup:
        - row /마바학생.*/ [selected]
        - row /사아학생.*/
  `);
  await t.screenshot({ path: `${SHOTS}/class-repoll.png` });

  // 바뀐 행만 고친다: 사아학생이 단계를 시작하면 그 행만 새로 그려지고 마바학생 행(고른 행)은 그대로다
  const other = await browser.newContext({ baseURL });
  const s = await other.newPage();
  await s.goto("/");
  await s.locator("[data-role=login]").click();
  await s.getByLabel("아이디").fill("poll-s2");
  await s.getByLabel("비밀번호").fill("password1");
  await s.keyboard.press("Enter");
  await expect(s.locator("[data-role=account-name]")).toBeVisible();
  await api(s, "POST", "/api/progress/levels/level-001/submissions", { code: FAIL_CODE });
  await Promise.all([t.waitForResponse((r) => /\/api\/classrooms\/\d+\/progress/.test(r.url())), t.clock.fastForward(3000)]);
  await expect(rows.last()).not.toContainText("시작 전");
  expect(await picked.evaluate((n) => n.isConnected), "다른 행이 바뀌었는데 고른 행까지 새 요소가 됐다").toBe(true);
  expect(await t.evaluate(() => (window as unknown as { __focusIn: number }).__focusIn), "다른 행이 바뀌었는데 고른 행에 초점이 다시 들어왔다").toBe(0);

  await ctx.close();
  await other.close();
});
