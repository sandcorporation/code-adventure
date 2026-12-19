import { type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { expect, test } from "./support/compile-cache";
import { SHOTS } from "./support/shots";

// 강사 표는 학원 PC 의 1280~1366 폭에서도 이름·단계 이름·머리글을 낱글자로 꺾지 않고, 호출 칸의 「끝내기」가 칸 안 한 줄에 있다(#176).
// 반 20명의 진도는 서버가 주는 모양 그대로 만들어 끼운다: 깊은 단계(긴 단계 이름)에 서 있는 학생·부른 뒤 앞으로 나아간 학생(긴 호출 글)이 섞인다.
const NAMES = ["김하늘", "이도윤", "박서연", "최지후", "정예린", "강민준", "조수아", "윤시우", "장하은", "임주원", "한지안", "오서준", "서유나", "신도현", "권하린", "황이준", "안소율", "송다온", "류지호", "홍채원"];
// 단계 번호: 긴 이름(「걸음 수를 기억하는 객체」「보스방: 되돌아오는 미로」「되짚어 나오는 길, 다시」)과 짧은 이름이 섞인다
const AT = [183, 180, 179, 145, 3, 1, 2, 183, 180, 179, 145, 3, 1, 2, 183, 180, 179, 145, 3, 1];
const id = (n: number) => `level-${String(n).padStart(3, "0")}`;

function classProgress(classId: number) {
  const students = NAMES.map((displayName, i) => {
    const n = AT[i];
    const called = i % 5 === 0;
    return {
      id: 100 + i,
      displayName,
      username: `wide-s${i}`,
      stars: 6 + i,
      fullStarLevels: 2,
      touchedLevels: 4,
      hints: called ? 3 : 0,
      current: { levelId: id(n), fails: called ? 3 : 1, attempts: 4, hints: called ? ["line", "skeleton", "teacher"] : [], stars: { escape: false, treasure: false, code: false }, updatedAt: "2026-12-19T00:00:00Z" },
      chapter: Math.floor((n - 1) / 20) + 1,
      chapterStars: 5 + (i % 7),
      chapterStarsMax: 60,
      stuck: i % 7 === 3,
      // 부른 단계는 지금 서 있는 단계보다 앞이다: 호출 글이 「… 에서 부름 · 지금 …」으로 길다
      call: called ? { id: 500 + i, levelId: id(Math.max(1, n - 2)), fails: 3, calledAt: "2026-12-19T00:00:00Z", waitingSeconds: 725 } : undefined,
    };
  });
  return { classroom: { id: classId, academyId: 1, name: "스무명반" }, students };
}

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

/** 한 칸 안의 글이 몇 줄에 걸쳐 놓였는가(글 조각 상자들의 가운데 높이가 서로 다른 수). 알약·단추처럼 높이가 달라도 한 줄이면 가운데가 같다. */
const LINES = (cell: Element): number => {
  const range = document.createRange();
  range.selectNodeContents(cell);
  const mids = new Set<number>();
  for (const r of Array.from(range.getClientRects())) if (r.width > 0) mids.add(Math.round((r.top + r.height / 2) / 10));
  return mids.size;
};

test("강사 표는 1280×800·1366×768 에서 이름·단계 이름·머리글을 한 줄로 두고 「끝내기」가 칸 안에 있다", async ({ browser, baseURL }) => {
  test.setTimeout(60_000);
  mkdirSync(SHOTS, { recursive: true });
  const setup = await browser.newContext({ baseURL });
  const sp = await setup.newPage();
  await sp.goto("/");
  await api(sp, "POST", "/api/auth/login", { username: "owner", password: "owner-pass-1" });
  const room = (await api(sp, "POST", "/api/classrooms", { name: "스무명반" })) as { id: number };
  await api(sp, "POST", "/api/accounts", { username: "wide-teacher", password: "password1", displayName: "넓은강사", role: "INSTRUCTOR", classroomIds: [room.id] });
  await setup.close();

  const ctx = await browser.newContext({ baseURL });
  const t = await ctx.newPage();
  await t.route(/\/api\/classrooms\/\d+\/progress/, (r) => r.fulfill({ json: classProgress(room.id) }));
  await t.goto("/");
  await t.locator("[data-role=login]").click();
  await t.getByLabel("아이디").fill("wide-teacher");
  await t.getByLabel("비밀번호").fill("password1");
  await t.keyboard.press("Enter");
  await expect(t).toHaveURL(/#\/class$/);
  await expect(t.locator("[data-student]")).toHaveCount(NAMES.length);
  await expect(t.locator("[data-role=end-call]")).toHaveCount(4);

  for (const [width, height] of [
    [1280, 800],
    [1366, 768],
  ] as const) {
    await t.setViewportSize({ width, height });
    await t.screenshot({ path: `${SHOTS}/class-${width}x${height}-20.png` });
    const bad = await t.evaluate((fn) => {
      const lines = new Function(`return (${fn})`)() as (c: Element) => number;
      const out: string[] = [];
      for (const th of Array.from(document.querySelectorAll("table th"))) if (lines(th) > 1) out.push(`머리글 「${th.textContent}」 ${lines(th)}줄`);
      for (const tr of Array.from(document.querySelectorAll<HTMLElement>("tr[data-student]"))) {
        const cells = Array.from(tr.cells);
        for (const [i, label] of [[0, "이름"], [1, "지금 문제"]] as const) if (lines(cells[i]) > 1) out.push(`${label} 「${cells[i].textContent}」 ${lines(cells[i])}줄`);
        const end = tr.querySelector<HTMLElement>("[data-role=end-call]");
        if (end) {
          const cell = cells[5].getBoundingClientRect();
          const b = end.getBoundingClientRect();
          if (b.right > cell.right + 0.5 || lines(cells[5]) > 1) out.push(`끝내기 「${cells[0].textContent}」 칸 밖이거나 둘째 줄`);
        }
      }
      return out;
    }, LINES.toString());
    expect(bad, `${width}×${height}: 낱글자로 꺾이거나 둘째 줄로 내려간 곳\n${bad.join("\n")}`).toEqual([]);

    // 표가 상자 밖으로 새거나 가로로 쓸리지 않는다
    const overflow = await t.evaluate(() => {
      const view = document.querySelector<HTMLElement>(".classview")!;
      return { sw: view.scrollWidth, cw: view.clientWidth };
    });
    expect(overflow.sw, `${width}×${height}: 가로로 쓸리지 않는다`).toBeLessThanOrEqual(overflow.cw + 1);
  }
  await ctx.close();
});
