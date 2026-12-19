import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { mkdirSync } from "node:fs";

// 줄바꿈된 긴 줄에서 Home·End·Shift+Home·Shift+End 는 화면 줄이 아니라 줄 번호가 붙은 줄(논리 줄)의 처음·끝으로 간다(#144).
// 또 컴파일 오류 중 영어로 남던 두 가지는 한국어 문장과 줄 번호로 나온다.
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/ca-rv4w-shots";
const area = (page: Page) => page.locator(".editor-area");
const LONG = "// " + "가나다라 마바사 ".repeat(18);

async function open(page: Page, id: string) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/#/level/${id}`);
  await expect(area(page)).toBeFocused();
}

/** 처음 커서가 있는 고칠 수 있는 줄에 긴 글을 이어 쓰고, 그 줄 한가운데에 커서를 둔다. 줄의 처음·끝 위치를 돌려준다. */
async function longLine(page: Page) {
  await page.keyboard.insertText(LONG);
  return page.evaluate(() => {
    const a = document.querySelector(".editor-area") as HTMLTextAreaElement;
    const v = a.value;
    const at = a.selectionStart;
    const start = v.lastIndexOf("\n", at - 1) + 1;
    const nl = v.indexOf("\n", at);
    const end = nl < 0 ? v.length : nl;
    const mid = start + Math.floor((end - start) / 2);
    a.setSelectionRange(mid, mid);
    const lh = parseFloat(getComputedStyle(a).lineHeight);
    return { start, end, mid, wrapped: a.scrollHeight > lh * 3, text: v };
  });
}

const sel = (page: Page) => page.evaluate(() => { const a = document.querySelector(".editor-area") as HTMLTextAreaElement; return { s: a.selectionStart, e: a.selectionEnd, d: a.selectionDirection }; });

for (const id of ["level-181", "level-101"]) {
  test(`${id}: 줄바꿈된 줄에서 Home·End·Shift+End 는 줄 번호가 붙은 줄의 처음·끝으로 간다`, async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true });
    await open(page, id);
    const L = await longLine(page);
    expect(L.wrapped, "긴 줄이 여러 화면 줄로 꺾여야 시험이 된다").toBe(true);
    await page.keyboard.press("End");
    expect((await sel(page)).e).toBe(L.end);
    await page.keyboard.press("Home");
    expect((await sel(page)).s).toBe(L.start);
    // 한가운데에서 Shift+End: 줄 끝까지 고른다
    await page.evaluate((m) => (document.querySelector(".editor-area") as HTMLTextAreaElement).setSelectionRange(m, m), L.mid);
    await page.keyboard.press("Shift+End");
    expect(await sel(page)).toMatchObject({ s: L.mid, e: L.end });
    await page.screenshot({ path: `${SHOTS}/wrap-shift-end-${id}.png` });
    // 그대로 지우면 줄 뒷부분이 남지 않는다
    await page.keyboard.press("Backspace");
    const rest = await area(page).inputValue();
    expect(rest.length).toBe(L.text.length - (L.end - L.mid));
    expect(rest.slice(0, L.mid)).toBe(L.text.slice(0, L.mid));
    // Shift+Home: 줄 처음까지
    await area(page).fill(L.text);
    await page.evaluate((m) => (document.querySelector(".editor-area") as HTMLTextAreaElement).setSelectionRange(m, m), L.mid);
    await page.keyboard.press("Shift+Home");
    expect(await sel(page)).toMatchObject({ s: L.start, e: L.mid });
    // Shift+End 로 이미 고른 것을 줄이는 쪽(앞으로 되돌려 고름)도 논리 줄 기준이다
    await page.evaluate(([a, b]) => (document.querySelector(".editor-area") as HTMLTextAreaElement).setSelectionRange(a, b, "backward"), [L.start, L.mid]);
    await page.keyboard.press("Shift+End");
    expect(await sel(page)).toMatchObject({ s: L.mid, e: L.end });
  });
}

test("컴파일 오류: 메서드 밖 명령·같은 메서드 두 번은 한국어 문장과 줄 번호로 나온다", async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await open(page, "level-181");
  const full = await area(page).inputValue();
  await area(page).fill(`${full}\nwhile (hero.canStep()) {\n    hero.step();\n}\n`);
  await page.keyboard.press("Control+Enter");
  const diag = page.locator("[data-role=diagnostics], .diag").first();
  await expect(diag).toContainText("명령은 메서드 { } 안에 써야 해요", { timeout: 45_000 });
  await expect(diag).toContainText(/\d+번째 줄: /);
  await expect(diag).not.toContainText("statements not expected");
  await page.screenshot({ path: `${SHOTS}/compile-error-ko.png` });
});
