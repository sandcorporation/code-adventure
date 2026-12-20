import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";

async function login(page: Page, username: string, password: string) {
  await page.goto("/admin");
  await page.getByLabel("아이디").fill(username);
  await page.getByLabel("비밀번호").fill(password);
  await page.keyboard.press("Enter");
}

test("반 하나·학생 셋을 만들고 학생으로 로그인한다, 끈 계정은 로그인하지 못한다", async ({ page, browser }) => {
  await login(page, "owner", "owner-pass-1");
  await expect(page.getByTestId("me")).toContainText("원장");

  // 반 만들기: 키보드만
  await page.getByLabel("반 이름").fill("1반");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("notice")).toContainText("1반");
  await expect(page.getByRole("list", { name: "반 목록" })).toContainText("1반");

  // 학생 셋: 표 붙여넣기
  await page.getByRole("tab", { name: "학생" }).click();
  await page.getByLabel("붙여넣은 학생을 넣을 반").selectOption({ label: "1반" });
  await page.getByLabel(/^이름 · 아이디/).fill("김하늘\tha-neul\tpassword1\n이바다\tba-da\tpassword2\n박나무\tna-mu\tpassword3\n");
  await page.getByRole("button", { name: "한 번에 만들기" }).click();
  await expect(page.getByTestId("notice")).toContainText("3명 만들었다");
  const table = page.getByRole("table", { name: "학생 목록" });
  await expect(table.getByRole("row", { name: /ha-neul|ba-da|na-mu/ })).toHaveCount(3);
  await expect(table.getByRole("row", { name: /ha-neul/ })).toContainText("1반");

  // 학생으로 로그인(다른 브라우저 맥락)
  const student = await browser.newContext({ baseURL: "http://localhost:5199" });
  const sp = await student.newPage();
  await login(sp, "ha-neul", "password1");
  await expect(sp.getByTestId("me")).toContainText("김하늘 · 학생");
  await expect(sp.getByRole("tab")).toHaveCount(0);

  // 비활성화: 로그인하지 못하고, 기록(행)은 남는다
  await table.getByRole("row", { name: /ba-da/ }).getByRole("button", { name: "끄기" }).click();
  await expect(table.getByRole("row", { name: /ba-da/ })).toContainText("꺼짐");
  const other = await browser.newContext({ baseURL: "http://localhost:5199" });
  const op = await other.newPage();
  await login(op, "ba-da", "password2");
  await expect(op.getByRole("alert")).toContainText("맞지 않는다");
  await expect(op.getByTestId("me")).toHaveCount(0);
  await page.reload();
  await page.getByRole("tab", { name: "학생" }).click();
  await expect(page.getByRole("table", { name: "학생 목록" }).getByRole("row", { name: /ba-da/ })).toContainText("꺼짐");
});

test("붙여넣은 표에 잘못된 줄이 있으면 아무도 만들지 않는다", async ({ page }) => {
  await login(page, "owner", "owner-pass-1");
  await page.getByRole("tab", { name: "학생" }).click();
  await page.getByLabel(/^이름 · 아이디/).fill("가나다\tga-na-da\tpassword1\n라마바\tonly-two");
  await page.getByRole("button", { name: "한 번에 만들기" }).click();
  await expect(page.getByRole("list", { name: "만들기 결과" })).toContainText("2줄");
  await expect(page.getByRole("table", { name: "학생 목록" }).getByRole("row", { name: /ga-na-da/ })).toHaveCount(0);
});

test("잠긴 계정이 목록에 잠김으로 보이고, 키보드로 풀면 로그인된다", async ({ page, browser }) => {
  await login(page, "owner", "owner-pass-1");
  await page.getByRole("tab", { name: "학생" }).click();
  await page.getByLabel(/^이름 · 아이디/).fill("최구름\tgu-reum\tpassword4");
  await page.getByRole("button", { name: "한 번에 만들기" }).click();
  await expect(page.getByTestId("notice")).toContainText("1명 만들었다");

  // 5번 틀리면 잠긴다
  const other = await browser.newContext({ baseURL: "http://localhost:5199" });
  const op = await other.newPage();
  for (let i = 0; i < 5; i++) {
    await login(op, "gu-reum", "wrong-pass-1");
    await expect(op.getByRole("alert")).toContainText("맞지 않는다");
  }
  await login(op, "gu-reum", "password4");
  await expect(op.getByRole("alert")).toContainText("막혔");

  await page.reload();
  await page.getByRole("tab", { name: "학생" }).click();
  const row = page.getByRole("table", { name: "학생 목록" }).getByRole("row", { name: /gu-reum/ });
  await expect(row).toContainText("잠김");
  await row.getByRole("button", { name: "이 계정 제한 풀기" }).focus();
  await page.keyboard.press("Enter");
  await expect(row).toContainText("사용 중");
  await login(op, "gu-reum", "password4");
  await expect(op.getByTestId("me")).toContainText("최구름");
});

test("붙여넣기에서 한 줄이 실패하면 실패한 줄만 칸에 남고 고른 반이 유지된다", async ({ page }) => {
  await login(page, "owner", "owner-pass-1");
  await page.getByLabel("반 이름").fill("2반");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("list", { name: "반 목록" })).toContainText("2반");
  await page.getByRole("tab", { name: "학생" }).click();
  await page.getByLabel("붙여넣은 학생을 넣을 반").selectOption({ label: "2반" });
  await page.getByLabel(/^이름 · 아이디/).fill("가을\tga-eul\tpassword1\n겨울\tgyeo-ul\tshort\n봄\tbom-bom\tpassword3");
  await page.getByRole("button", { name: "한 번에 만들기" }).click();
  await expect(page.getByTestId("notice")).toContainText("2명 만들었다");
  await expect(page.getByLabel(/^이름 · 아이디/)).toHaveValue("겨울\tgyeo-ul\tshort");
  await expect(page.getByLabel("붙여넣은 학생을 넣을 반")).toHaveValue(/\d+/);
  await expect(page.getByLabel("붙여넣은 학생을 넣을 반").locator("option:checked")).toHaveText("2반");
  await expect(page.getByRole("list", { name: "만들기 결과" })).toContainText("gyeo-ul");
});

test("비밀번호 다시 정하기는 가려진 입력칸의 대화창이고 키보드로 열고 닫히며 초점을 가둔다", async ({ page }) => {
  await login(page, "owner", "owner-pass-1");
  await page.getByRole("tab", { name: "학생" }).click();
  await page.getByLabel(/^이름 · 아이디/).fill("해솔\thae-sol\tpassword1");
  await page.getByRole("button", { name: "한 번에 만들기" }).click();
  await expect(page.getByTestId("notice")).toContainText("1명 만들었다");
  const opener = page.getByRole("button", { name: "비밀번호 다시 정하기 · 해솔" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const dlg = page.getByRole("dialog", { name: /비밀번호/ });
  await expect(dlg).toBeVisible();
  const input = dlg.locator("input[type=password]");
  await expect(input).toBeFocused();
  // Tab 을 돌려도 창 안에 머문다
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]"))).toBe(true);
  }
  // Esc 로 닫히고 초점은 연 단추로 돌아온다
  await page.keyboard.press("Escape");
  await expect(dlg).toHaveCount(0);
  await expect(opener).toBeFocused();
  // 다시 열어 정한다: 짧으면 브라우저 기본 영어 말풍선이 아니라 앱의 한국어 안내가 뜬다
  await page.keyboard.press("Enter");
  await dlg.locator("input[type=password]").fill("12345");
  await page.keyboard.press("Enter");
  await expect(dlg.getByRole("alert")).toHaveText("비밀번호는 8자 이상이어야 한다");
  expect(await dlg.locator("input[type=password]").evaluate((i: HTMLInputElement) => i.validationMessage), "브라우저 검사가 끼어들지 않는다").toBe("");
  await dlg.locator("input[type=password]").fill("new-pass-99");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("notice")).toContainText("비밀번호를 다시 정했다");
  await expect(dlg).toHaveCount(0);
});
