import { readFileSync } from "node:fs";
import { expect, test } from "./support/compile-cache";
import { EVIDENCE_SHOTS, SHOTS } from "./support/shots";

// 도감: 키보드만으로 열고 카드를 넘긴다. 못 만난 카드는 가려지고, 만난 카드는 이름·한 줄이 보인다. 글은 story.json 에서 읽는다.
// 로그인·컴파일 없이 이 브라우저의 진도(별)로 연다. 서버가 카드를 열고 저장하는 것은 백엔드 시험(DexApiTest)이 본다.
const story = JSON.parse(readFileSync(new URL("../../story.json", import.meta.url), "utf8")) as {
  floors: { boss: string }[];
  dex: { cards: { id: string; type: string; floor?: number; name?: string; line: string; opens: { level: string; star: string } }[] };
};
const cards = story.dex.cards;
const card = (id: string) => cards.find((c) => c.id === id)!;
const tile = (page: import("@playwright/test").Page, id: string) => page.locator(`[data-card=${id}].dexcard`);

test("도감: D 로 열고 ←→↑↓ 로 넘기며, 못 만난 카드는 가려지고 만난 카드는 글이 보인다", async ({ page }) => {
  // 1-1 단계의 보물 별, 1층 보스방의 탈출 별만 받은 진도
  await page.addInitScript(
    ([treasure, boss]) => {
      const star = (k: string) => ({ stars: { escape: k === "escape", treasure: k === "treasure", code: false }, tries: 1, fails: 0, hints: 0 });
      if (!localStorage.getItem("dungeon.progress")) localStorage.setItem("dungeon.progress", JSON.stringify({ levels: { [treasure]: star("treasure"), [boss]: star("escape") } }));
    },
    [card("treasure-1").opens.level, card("boss-1").opens.level] as const,
  );
  await page.goto("/");
  await expect(page.locator(".startbox")).toBeVisible();
  await page.keyboard.press("d");
  await expect(page.locator(".screen.dex[data-ready=true]")).toBeVisible();
  await expect(page.locator("[data-role=dex-count]")).toHaveText(`2 / ${cards.length}`);

  // 처음 카드(몬스터 첫 장)는 못 만났다: 이름은 ???, 어디서 열리는지만 말한다
  const detail = page.locator("[data-role=dex-detail]");
  await expect(tile(page, cards[0].id)).toHaveAttribute("aria-current", "true");
  await expect(detail).toHaveAttribute("data-open", "false");
  await expect(detail).toContainText("???");
  await expect(detail).not.toContainText(card(cards[0].id).line);
  if (EVIDENCE_SHOTS) await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/dex-empty-card.png` });

  // → → : 박쥐(가려짐), 1층 보스(열림)
  await page.keyboard.press("ArrowRight");
  await expect(detail).toHaveAttribute("data-card", "bat");
  await expect(detail).toHaveAttribute("data-open", "false");
  await page.keyboard.press("ArrowRight");
  await expect(detail).toHaveAttribute("data-card", "boss-1");
  await expect(detail).toHaveAttribute("data-open", "true");
  await expect(detail).toContainText(story.floors[0].boss);
  await expect(detail).toContainText(card("boss-1").line);
  if (EVIDENCE_SHOTS) await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/dex-open-card.png` });
  // 못 만난 2층 보스는 이름이 화면에 없다
  await page.keyboard.press("ArrowRight");
  await expect(detail).toHaveAttribute("data-open", "false");
  await expect(page.locator(".dexgroups")).not.toContainText(story.floors[1].boss);

  // ↓ 보물 묶음으로, Home 처음, End 끝
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowDown");
  await expect(detail).toHaveAttribute("data-card", "treasure-1");
  await expect(detail).toHaveAttribute("data-open", "true");
  await expect(detail).toContainText(card("treasure-1").line);
  await page.keyboard.press("End");
  await expect(detail).toHaveAttribute("data-card", `treasure-${story.floors.length}`);
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("[data-group=monster] [aria-current=true]")).toHaveCount(1);

  // Esc 로 처음 화면
  await page.keyboard.press("Escape");
  await expect(page.locator(".startbox")).toBeVisible();
});
