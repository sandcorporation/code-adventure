import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { fastReplay } from "./support/fast-replay";

// #189: 6·7·9층 보스방 처음 코드에 메서드를 쓸 자리가 있다 — 키보드로 친 메서드가 잠긴 줄에 막히지 않고 들어간다.
const area = (page: Page) => page.locator(".editor-area");
const result = (page: Page) => page.locator("[data-screen=result]");

async function open(page: Page, id: string) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/#/level/${id}`);
  await expect(area(page)).toBeFocused();
  await fastReplay(page);
}

async function caretAfter(page: Page, marker: string) {
  const v = await area(page).inputValue();
  const at = v.indexOf(marker);
  expect(at, `처음 코드에 「${marker}」 자리가 있다`).toBeGreaterThan(-1);
  const end = v.indexOf("\n", at);
  await page.evaluate((a) => (document.querySelector(".editor-area") as HTMLTextAreaElement).setSelectionRange(a, a), end);
}

test("6-20: 보스방에서 메서드를 키보드로 쓸 수 있다(잠긴 줄 때문에 버려지지 않는다)", async ({ page }) => {
  await open(page, "level-120");
  const start = await area(page).inputValue();
  expect(start).toMatch(/void walk\(\) \{[\s\S]*\}\s*@Override\s*public void run\(\)/);
  // 메서드 자리 안에 한 줄을 더하고, 그 뒤에 메서드를 하나 더 만든다
  await caretAfter(page, "// 메서드를 여기에 써요");
  await page.keyboard.type("\nhero.step(10);");
  await page.keyboard.press("Enter");
  expect(await area(page).inputValue()).toContain("hero.step(10);");
  const v = await area(page).inputValue();
  const closing = v.indexOf("}", v.indexOf("hero.step(10);")) + 1;
  await page.evaluate((a) => (document.querySelector(".editor-area") as HTMLTextAreaElement).setSelectionRange(a, a), closing);
  await page.keyboard.type("\n\nvoid back() {\nhero.turnLeft();\n}");
  const typed = await area(page).inputValue();
  expect(typed).toContain("void back()");
  expect(typed.indexOf("void back()")).toBeLessThan(typed.indexOf("public void run()"));
  await page.keyboard.press("Control+Enter");
  await expect(result(page)).toBeVisible({ timeout: 0 });
  await expect(result(page)).not.toContainText("잠긴 줄 때문에");
});

for (const [id, marker, add] of [
  ["level-140", "// 깊이를 돌려주는 메서드", "\nint extra = 1;"],
  ["level-160", "// 열쇠 자리로 가는 메서드", "\nhero.step(5);"],
  ["level-180", "// 막혔을 때 할 일", "\nhero.turnRight();"],
] as const) {
  test(`${id}: 보스방 처음 코드의 메서드 자리에 키보드로 쓴 글이 들어간다`, async ({ page }) => {
    await open(page, id);
    await caretAfter(page, marker);
    await page.keyboard.type(add);
    expect(await area(page).inputValue()).toContain(add.trim());
  });
}

// #197 1: 틀(잠긴 줄)이 있는 보스방에서 Ctrl+A 뒤 코드를 새로 쳐도 잠긴 줄이 제 줄에 한 번만 남고 공백이 빠지지 않으며, 오류 줄 번호는 보이는 줄 번호다.
const lines = async (page: Page) => (await area(page).inputValue()).split("\n");

test("#197 1: 6-20 Ctrl+A 뒤 쳐도 공백이 그대로이고 잠긴 줄이 쳐 넣은 글에 붙지 않으며, 오류 줄 번호는 보이는 줄이다", async ({ page }) => {
  await open(page, "level-120");
  const before = await lines(page);
  await area(page).focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("void walk() {\nhero.step(3);\nfoo();\n}\n\npublic void run() {\nwalk();\n}");
  const now = await lines(page);
  const text = now.join("\n");
  expect(text, "친 글의 공백이 빠지지 않는다").toContain("void walk() {");
  expect(text).toContain("public void run() {\nwalk();\n}\n    @Override\n    public void run() {\n");
  expect(now.filter((l) => l === "    @Override"), "잠긴 @Override 줄은 제 줄에 한 번").toHaveLength(1);
  expect(now.filter((l) => l === before.find((b) => /public void run\(\) \{/.test(b))), "잠긴 run() 줄은 제 줄에 한 번").toHaveLength(1);
  await page.keyboard.press("Control+Enter");
  const diag = page.locator("[data-screen=level] ul li, .diag li").filter({ hasText: "번째 줄" });
  await expect(diag.first()).toBeVisible({ timeout: 20_000 });
  const texts = await diag.allInnerTexts();
  for (const t of texts) {
    const n = Number(/^(\d+)번째 줄/.exec(t)?.[1]);
    expect(n, t).toBeGreaterThan(0);
    const shown = now[n - 1];
    if (/잠긴 줄/.test(t)) expect(shown, t).toBe("    public void run() {");
    else expect(shown, t).toContain("foo();");
  }
  expect(texts.some((t) => /잠긴 줄/.test(t)), texts.join(" / ")).toBe(true);
  expect(texts.some((t) => /foo/.test(t)), texts.join(" / ")).toBe(true);
});

test("#197 1: 9-20 Ctrl+A 뒤 이벤트 메서드를 쳐도 공백이 그대로이고 잠긴 줄이 그대로 제 줄에 남는다", async ({ page }) => {
  await open(page, "level-180");
  // 통째로 잠긴 줄(칸 안 .ln 의 자식이 모두 .lock)
  const locked = () => page.locator(".editor-back .ln").evaluateAll((rows) => rows.filter((r) => r.children.length > 0 && Array.from(r.children).every((c) => c.classList.contains("lock"))).map((r) => r.textContent));
  const before = await locked();
  expect(before.length, "9-20 에는 잠긴 줄이 있다").toBeGreaterThan(0);
  await area(page).focus();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("int x = 1;");
  expect(await area(page).inputValue()).toContain("int x = 1;");
  expect(await locked(), "잠긴 줄은 그대로 제 줄에 서 있다").toEqual(before);
});

// #201 3: 6-20 의 고칠 수 있는 칸은 둘(walk() 칸 · run() 칸). 마우스 없이 Alt+↑↓ 로 칸 사이를 옮겨 가며 둘 다에 쳐 넣는다.
test("#201 3: 6-20 Alt+↑↓ 로 칸 사이를 옮겨 walk() 칸과 run() 칸에 키보드만으로 쓴다", async ({ page }) => {
  await open(page, "level-120");
  await expect(page.locator(".keys")).toContainText("고칠 칸 옮기기");
  const at = () => page.evaluate(() => { const a = document.querySelector(".editor-area") as HTMLTextAreaElement; const v = a.value; return { line: v.slice(0, a.selectionStart).split("\n").length, text: v.split("\n")[v.slice(0, a.selectionStart).split("\n").length - 1] }; });
  // 처음 Alt+↓ 는 첫 칸(walk() 본문, 주석 줄 끝)이다 — run() 칸이 아니다(#203 1)
  await page.keyboard.press("Alt+ArrowDown");
  await expect(page.locator("[data-role=editor-notice]")).toContainText("1/2");
  expect((await at()).text).toContain("// 메서드를 여기에 써요");
  await page.keyboard.type("\nhero.step(2);");
  // 다음 칸 run(): 쓸 자리(주석 아래 빈 줄)에 선다
  await page.keyboard.press("Alt+ArrowDown");
  await expect(page.locator("[data-role=editor-notice]")).toContainText("2/2");
  expect((await at()).line).toBeGreaterThanOrEqual(8);
  await page.keyboard.type("walk();");
  const v = await area(page).inputValue();
  expect(v).toMatch(/\/\/ 메서드를 여기에 써요[^\n]*\n\s*hero\.step\(2\);\n\s*\}/);
  expect(v).toMatch(/public void run\(\) \{[\s\S]*\n\s*walk\(\);/);
  // 한 칸뿐인 단계는 옮길 곳이 없다고 말한다
  await open(page, "level-001");
  await page.keyboard.press("Alt+ArrowDown");
  await expect(page.locator("[data-role=editor-notice]")).toContainText("하나뿐");
});

// #203 1: 9-20 은 고칠 칸이 셋(onBlocked · onEnemySeen · run). Alt+↓ 가 문서 순서로 모두 돌고, 처음 Alt+↓ 는 첫 칸이다.
test("#203 1: 9-20 Alt+↑↓ 가 onBlocked 칸·onEnemySeen 칸·run() 칸을 문서 순서로 돈다", async ({ page }) => {
  await open(page, "level-180");
  const notice = page.locator("[data-role=editor-notice]");
  const lineText = () => page.evaluate(() => { const a = document.querySelector(".editor-area") as HTMLTextAreaElement; return a.value.slice(0, a.selectionStart).split("\n").pop() ?? ""; });
  await page.keyboard.press("Alt+ArrowDown");
  await expect(notice).toContainText("1/3");
  expect(await lineText()).toContain("막혔을 때 할 일");
  await page.keyboard.type("\nhero.turnRight();");
  await page.keyboard.press("Alt+ArrowDown");
  await expect(notice).toContainText("2/3");
  expect(await lineText()).toContain("몬스터가 보일 때 할 일");
  await page.keyboard.press("Alt+ArrowDown");
  await expect(notice).toContainText("3/3");
  await page.keyboard.press("Alt+ArrowDown");
  await expect(notice).toContainText("1/3");
  await page.keyboard.press("Alt+ArrowUp");
  await expect(notice).toContainText("3/3");
  await page.keyboard.press("Alt+ArrowUp");
  await expect(notice).toContainText("2/3");
  const v = await area(page).inputValue();
  expect(v).toMatch(/막혔을 때 할 일[^\n]*\n\s*hero\.turnRight\(\);\n\s*\}/);
});
