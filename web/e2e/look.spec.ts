import { readFileSync } from "node:fs";
import { type Page } from "@playwright/test";
import { expect, test } from "./support/compile-cache";
import { EVIDENCE_SHOTS, SHOTS } from "./support/shots";

// 모험가 꾸미기: 모은 별이 문턱을 넘은 값만 고를 수 있고, 키보드만으로 고른다. 이름·문턱은 story.json 에서 읽는다.
const story = JSON.parse(readFileSync(new URL("../../story.json", import.meta.url), "utf8")) as {
  cosmetics: { slots: { id: string; name: string; options: { id: string; name: string; stars: number }[] }[] };
};
const option = (slot: string, id: string) => story.cosmetics.slots.find((s) => s.id === slot)!.options.find((o) => o.id === id)!;
const opt = (page: Page, slot: string, id: string) => page.locator(`[data-slot=${slot}] [data-option=${id}]`);

/** 이 브라우저의 진도에 별 n 개(단계마다 셋씩)를 채워 둔다. */
async function giveStars(page: Page, n: number) {
  await page.addInitScript(
    ([count]) => {
      const levels: Record<string, unknown> = {};
      for (let i = 0; i < count; i++) {
        const id = `level-${String(Math.floor(i / 3) + 1).padStart(3, "0")}`;
        const cur = (levels[id] ??= { stars: { escape: false, treasure: false, code: false }, tries: 1, fails: 0, hints: 0 }) as { stars: Record<string, boolean> };
        cur.stars[["escape", "treasure", "code"][i % 3]] = true;
      }
      if (!localStorage.getItem("dungeon.progress")) localStorage.setItem("dungeon.progress", JSON.stringify({ levels }));
    },
    [n] as const,
  );
}

test("별 60개: 키보드만으로 투구·망토·색을 고르고, 문턱 미만은 고를 수 없으며, 새로 열어도 남는다", async ({ page }) => {
  await giveStars(page, option("cape", "mage").stars);
  await page.goto("/");
  await expect(page.locator(".startbox")).toBeVisible();
  await page.keyboard.press("c");
  await expect(page.locator(".screen.look")).toBeVisible();
  await expect(page.locator("[data-role=look-stars]")).toContainText(String(option("cape", "mage").stars));
  // 별 30: 곰 모자는 열렸고, 별 100 인 마법사 모자는 잠겼다
  await expect(opt(page, "helmet", "bear")).toHaveAttribute("data-open", "true");
  await expect(opt(page, "helmet", "wizard")).toHaveAttribute("aria-disabled", "true");

  // 투구 칸에서 →: 곰 모자, Enter 로 정한다
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(opt(page, "helmet", "bear")).toHaveAttribute("aria-checked", "true");
  // → 마법사 모자(잠김): Enter 는 정하지 못하고 까닭을 말한다
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(opt(page, "helmet", "wizard")).toHaveAttribute("aria-checked", "false");
  await expect(opt(page, "helmet", "bear")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("[data-role=look-note]")).toContainText(String(option("helmet", "wizard").stars));
  // ↓ 망토 칸 → 마법사 망토(별 60), ↓ 색 칸 → 불꽃(별 60)
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(opt(page, "cape", "mage")).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(opt(page, "color", "ember")).toHaveAttribute("aria-checked", "true");
  if (EVIDENCE_SHOTS) await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/look.png` });

  // Esc 로 처음 화면, 다시 열어도(새로 읽어도) 고른 것이 남는다
  await page.keyboard.press("Escape");
  await expect(page.locator(".startbox")).toBeVisible();
  await page.reload();
  await expect(page.locator(".startbox")).toBeVisible();
  await page.keyboard.press("c");
  await expect(opt(page, "helmet", "bear")).toHaveAttribute("aria-checked", "true");
  await expect(opt(page, "cape", "mage")).toHaveAttribute("aria-checked", "true");
  await expect(opt(page, "color", "ember")).toHaveAttribute("aria-checked", "true");

  // 고른 모양으로 단계를 풀러 가도 화면이 멀쩡하다(주인공 모형에 입힌다)
  await page.goto("/#/level/level-001");
  await expect(page.locator(".editor-area")).toBeFocused();
  if (EVIDENCE_SHOTS) await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/look-in-level.png` });
});

test("별이 없으면 처음 값만 열려 있다", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".startbox")).toBeVisible();
  await page.keyboard.press("c");
  await expect(page.locator("[data-role=look-stars]")).toContainText("0");
  for (const slot of story.cosmetics.slots) {
    for (const o of slot.options) await expect(opt(page, slot.id, o.id)).toHaveAttribute("data-open", String(o.stars === 0));
  }
});
