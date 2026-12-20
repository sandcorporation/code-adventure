import { readFileSync } from "node:fs";
import { expect, test } from "./support/compile-cache";
import { SHOTS } from "./support/shots";

// 이야기 글은 루트 story.json 에만 있다. 화면이 그 파일의 글을 보이는지 파일에서 읽어 견준다.
const story = JSON.parse(readFileSync(new URL("../../story.json", import.meta.url), "utf8")) as {
  book: string;
  villain: { name: string };
  intro: { lines: string[] };
  floors: { place: string; after: string[] }[];
  ending: { lines: string[]; foreshadow: string };
};
const scene = (page: import("@playwright/test").Page) => page.locator("[data-screen=story]");
/** 글이 다 나타난 뒤(마지막 줄이 보일 때)에 찍는다. */
const settled = (page: import("@playwright/test").Page) => expect(scene(page).locator(".storylines p").last()).toHaveCSS("opacity", "1");

test("키보드만으로 처음 이야기를 넘겨 1-1 편집기까지 간다: 아무 키로 넘기고 그 글자는 편집기에 들어가지 않는다", async ({ page }) => {
  await page.goto("/");
  await page.locator(".startbox .primary").focus();
  await page.keyboard.press("Enter");
  await expect(scene(page)).toBeVisible();
  await expect(scene(page).locator("h1")).toHaveText(story.book);
  await expect(scene(page).locator(".storylines p")).toHaveCount(story.intro.lines.length);
  await expect(scene(page).locator(".storylines p").nth(1)).toContainText(story.villain.name);
  await settled(page);
  await page.screenshot({ path: `${SHOTS}/story-intro.png` });
  await page.keyboard.press("q");
  await expect(page.locator("[data-role=level-title]")).toContainText("1-1");
  const area = page.locator(".editor-area");
  await expect(area).toBeFocused();
  expect(await area.inputValue()).toContain("hero.step(1);");
  expect(await area.inputValue()).not.toContain("q");
});

test("층을 깬 장면: 다음 층 장소가 제목이고 아무 키로 다음 층 첫 단계 편집기에 간다", async ({ page }) => {
  await page.goto("/#/level/level-021");
  await expect(page.locator("[data-role=level-title]")).toContainText("2-1");
  await page.evaluate(() => (location.hash = "#/story/1"));
  await expect(scene(page)).toBeVisible();
  await expect(scene(page).locator("h1")).toHaveText(story.floors[1].place);
  await expect(scene(page).locator(".storylines p")).toHaveCount(story.floors[0].after.length);
  await settled(page);
  await page.screenshot({ path: `${SHOTS}/story-floor.png` });
  await page.keyboard.press("Space");
  await expect(page.locator("[data-role=level-title]")).toContainText("2-1");
  await expect(page.locator(".editor-area")).toBeFocused();
});

test("본편 끝 글: 이야기 파일의 끝 글과 복선 한 줄이 보이고 아무 키로 단계 지도에 간다", async ({ page }) => {
  await page.goto("/#/story/end");
  await expect(scene(page)).toBeVisible();
  await expect(scene(page).locator(".storylines p")).toHaveCount(story.ending.lines.length + 1);
  await expect(scene(page).locator("[data-role=foreshadow]")).toHaveText("뮤텍스가 책 뒷부분을 자물쇠로 잠가 두었다");
  await settled(page);
  await page.screenshot({ path: `${SHOTS}/story-end.png` });
  await page.keyboard.press("Enter");
  await expect(page.locator(".screen.map")).toBeVisible();
});
