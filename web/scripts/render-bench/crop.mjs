// 사진의 한 부분을 잘라 키운다(겉모습 견주기용): node scripts/render-bench/crop.mjs 입력.png 출력.png x y 너비 높이 [배율]
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
const [input, output, x, y, w, h, scale = "3"] = process.argv.slice(2);
if (!h) { console.error("사용: crop.mjs 입력.png 출력.png x y 너비 높이 [배율]"); process.exit(2); }
const browser = await chromium.launch();
const page = await browser.newPage();
const data = await page.evaluate(async ({ b64, x, y, w, h, s }) => {
  const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = `data:image/png;base64,${b64}`; });
  const c = document.createElement("canvas"); c.width = w * s; c.height = h * s;
  const g = c.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(img, x, y, w, h, 0, 0, w * s, h * s);
  return c.toDataURL("image/png").split(",")[1];
}, { b64: readFileSync(input).toString("base64"), x: +x, y: +y, w: +w, h: +h, s: +scale });
writeFileSync(output, Buffer.from(data, "base64"));
await browser.close();
