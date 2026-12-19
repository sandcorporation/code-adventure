// 사진 두 장을 칸마다 견줘 얼마나 다른지 센다(최적화 전·후 겉모습 확인용).
//   node scripts/render-bench/image-diff.mjs 전.png 후.png [차이.png] [--threshold 40]
// 픽셀마다 R+G+B 차이가 threshold 를 넘으면 「다른」 픽셀이다. 한 줄 JSON: 다른 픽셀 수·비율, 평균·최대 차이. 차이.png 는 다른 곳을 붉게 칠한 그림.
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { threshold: { type: "string", default: "40" } } });
const [beforePath, afterPath, outPath] = positionals;
if (!beforePath || !afterPath) {
  console.error("사용: image-diff.mjs 전.png 후.png [차이.png] [--threshold 40]");
  process.exit(2);
}
const b64 = (p) => readFileSync(p).toString("base64");
const browser = await chromium.launch();
const page = await browser.newPage();
const res = await page.evaluate(
  async ({ a, b, threshold }) => {
    const load = (data) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = `data:image/png;base64,${data}`; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const w = Math.min(ia.width, ib.width), h = Math.min(ia.height, ib.height);
    const px = (img) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.drawImage(img, 0, 0); return x.getImageData(0, 0, w, h); };
    const A = px(ia), B = px(ib);
    const out = new ImageData(w, h);
    let diff = 0, sum = 0, max = 0;
    for (let i = 0; i < w * h; i++) {
      const d = Math.abs(A.data[i * 4] - B.data[i * 4]) + Math.abs(A.data[i * 4 + 1] - B.data[i * 4 + 1]) + Math.abs(A.data[i * 4 + 2] - B.data[i * 4 + 2]);
      sum += d; if (d > max) max = d;
      const hot = d > threshold; if (hot) diff++;
      out.data.set(hot ? [255, 0, 0, 255] : [A.data[i * 4] * 0.3 + 178, A.data[i * 4 + 1] * 0.3 + 178, A.data[i * 4 + 2] * 0.3 + 178, 255], i * 4);
    }
    const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").putImageData(out, 0, 0);
    return { size: `${w}x${h}`, diffPixels: diff, diffPct: +((100 * diff) / (w * h)).toFixed(3), mean: +(sum / (w * h)).toFixed(3), max, png: c.toDataURL("image/png").split(",")[1] };
  },
  { a: b64(beforePath), b: b64(afterPath), threshold: +values.threshold },
);
if (outPath) writeFileSync(outPath, Buffer.from(res.png, "base64"));
delete res.png;
console.log(JSON.stringify(res));
await browser.close();
