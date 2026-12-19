// 편집기 접힘 사진: 29×17 판을 재생 중(접힘)·한 턴 멈춤(펴짐)으로 찍는다. 개발 서버 + 소프트웨어 GL.
//   node scripts/render-bench/fold-shots.mjs <사진 폴더>
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { makeBoard } from "./gen-board.mjs";

const out = process.argv[2];
if (!out) throw new Error("사용법: fold-shots.mjs <사진 폴더>");
mkdirSync(out, { recursive: true });
const root = fileURLToPath(new URL("../../", import.meta.url));
const server = await createServer({ root, logLevel: "error", server: { port: 5298, strictPort: false, watch: null } });
await server.listen();
const origin = server.resolvedUrls.local[0].replace(/\/$/, "");
const browser = await chromium.launch({ args: ["--disable-dev-shm-usage", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  await page.route(/(compile|run)-worker\.ts|\/teavm\//, (r) => r.abort());
  const { level, trace } = makeBoard(29, 17, 112);
  const esm = (json) => ({ contentType: "text/javascript", body: `export default ${JSON.stringify(json)};` });
  await page.route(/fixtures\/world\.level\.json/, (r) => r.fulfill(esm(level)));
  await page.route(/fixtures\/world\.trace\.json/, (r) => r.fulfill(esm(trace)));
  await page.goto(`${origin}/?replay=world`);
  await page.waitForFunction(() => window.dungeon?.stage && window.dungeon.player);
  const settled = () => page.waitForFunction(() => { const c = window.dungeon.stage.cameraInfo(); return c.dist === c.target.dist && c.mix === c.target.mix; });
  // 연속 재생 중(접힘)
  await page.evaluate(() => { const p = window.dungeon.player; p.setSpeed(4); p.goTo(40); p.play(); });
  await page.waitForFunction(() => document.querySelector(".screen.game").dataset.folded === "true");
  await settled();
  await page.screenshot({ path: `${out}/1-playing-folded.png` });
  // 한 턴(F10): 펴지고 지금 줄 강조
  await page.keyboard.press("F10");
  await page.waitForFunction(() => !window.dungeon.player.state().playing && document.querySelector(".screen.game").dataset.folded === "false");
  await settled();
  await page.screenshot({ path: `${out}/2-step-unfolded.png` });
} finally {
  await browser.close();
  await server.close();
}
