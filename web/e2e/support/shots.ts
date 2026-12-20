import { join } from "node:path";
import type { Page } from "@playwright/test";

/** e2e 사진을 남기는 폴더: 환경 변수 `SHOTS_DIR` 하나, 기본은 `web/test-results/shots`. */
export const SHOTS = process.env.SHOTS_DIR ?? join("test-results", "shots");

/**
 * CI 에서 `SHOTS_DIR` 없이 도는 e2e 는 사진을 아무 데도 올리지 않는다(올리는 곳은 install 잡의 `install-shots` 뿐이다).
 * 그래서 이때 `page.screenshot({ path })` 는 찍지 않고 넘어간다 — 사진은 판정이 아니라 사람이 보는 증빙이고, 소프트웨어 GL 에서 한 장이 0.3초 넘게 든다.
 * Page 의 프로토타입을 한 번 바꿔 `browser.newContext()` 로 직접 연 페이지의 사진도 함께 건너뛴다.
 */
const SKIP_SHOTS = !!process.env.CI && !process.env.SHOTS_DIR;

/** 증빙 사진을 찍는 판인가. 사진 사이의 기다림(재생 중 장면 몇 장)은 이때만 둔다. */
export const EVIDENCE_SHOTS = !SKIP_SHOTS;

export function skipEvidenceShots(page: Page): void {
  if (!SKIP_SHOTS) return;
  const proto = Object.getPrototypeOf(page) as { screenshot: Page["screenshot"]; __shotsSkipped?: boolean };
  if (proto.__shotsSkipped) return;
  proto.__shotsSkipped = true;
  const real = proto.screenshot;
  proto.screenshot = function (this: Page, options) {
    return options?.path ? Promise.resolve(Buffer.alloc(0)) : real.call(this, options);
  };
}
