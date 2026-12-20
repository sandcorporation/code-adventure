import { type Page } from "@playwright/test";

/** 코드 칸의 글 전체를 고른다: Ctrl+A 는 고칠 수 있는 줄을 먼저 고르고, 한 번 더 누르면 글 전체를 고른다(#190). */
export async function selectEverything(page: Page): Promise<void> {
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+A");
}
