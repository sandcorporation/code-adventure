// 실행기 재측정: 데운 뒤 학생의 첫 컴파일 시간과, 데우기가 화면 로딩에 더하는 시간.
// `exp/runner-probe` 의 probe/run.sh 방식 그대로: CDP 의 CPU 감속은 Web Worker 에 안 걸려서, 같은 Toolchain 을 주 스레드에서 돌려 감속을 건다.
// 사용: cd web && npm run prepare:runner && node scripts/measure-warm.mjs   (REPEAT=3 기본, 결과 표를 찍는다)
import { chromium } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, "..");
const REPEAT = Number(process.env.REPEAT ?? 3);
const MIME = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".bin": "application/octet-stream" };

const STUDENT = `import kr.sandcorp.dungeon.Adventure;

public class Student extends Adventure {
    @Override
    public void run() {
        hero.step();
        hero.step();
        hero.step();
        for (int i = 0; i < 4; i++) {
            hero.step();
            hero.turnLeft();
        }
        for (int i = 0; i < 3; i++) {
            hero.step();
        }
        hero.turnRight();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
        hero.step();
    }
}
`;
const LEVEL = readFileSync(join(web, "..", "levels", "level-001.json"), "utf8");

const PAGE = `<!doctype html><meta charset=utf-8><title>measure</title>
<script type="module">
import { Toolchain } from "/src/runner/toolchain.ts";
const base = "/teavm/";
window.run = async (warm, student, level) => {
  const t0 = performance.now();
  const assets = async (n) => new Uint8Array(await (await fetch(base + n)).arrayBuffer());
  const rt = await import(base + "compiler.wasm-runtime.js");
  const tc = await Toolchain.create(assets, rt);
  const create = performance.now() - t0;
  let warmMs = 0;
  if (warm) { const t = performance.now(); await tc.warmUp(); warmMs = performance.now() - t; }
  const t = performance.now();
  const r = await tc.build(student, level);
  return { create, warmMs, first: performance.now() - t, ok: !!r.wasm };
};
window.ready = true;
</script>`;

const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  let body, type;
  if (url === "/page.html") (body = PAGE), (type = ".html");
  else if (url.startsWith("/src/runner/") && url.endsWith(".ts")) {
    const f = join(web, url);
    if (!existsSync(f)) return res.writeHead(404).end();
    body = ts.transpileModule(readFileSync(f, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
    type = ".js";
  } else if (url.startsWith("/teavm/")) {
    const f = join(web, "public", url);
    if (!existsSync(f)) return res.writeHead(404).end();
    body = readFileSync(f);
    type = extname(f);
  } else return res.writeHead(404).end();
  res.writeHead(200, { "content-type": MIME[type] ?? "application/octet-stream", "content-encoding": "gzip", "cache-control": "no-store" });
  res.end(gzipSync(body));
}).listen(0);
await new Promise((r) => server.on("listening", r));
const base = `http://127.0.0.1:${server.address().port}`;

const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const fmt = (a) => `${med(a).toFixed(0)} (${Math.min(...a).toFixed(0)}–${Math.max(...a).toFixed(0)})`;

const rows = [];
for (const rate of [4, 1]) {
  for (const warm of [false, true]) {
    const samples = [];
    for (let i = 0; i < REPEAT; i++) {
      const browser = await chromium.launch();
      const ctx = await browser.newContext(); // 새 컨텍스트 = 빈 캐시
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate });
      await page.goto(base + "/page.html");
      await page.waitForFunction(() => window.ready === true, null, { timeout: 300_000 });
      const r = await page.evaluate(([w, s, l]) => window.run(w, s, l), [warm, STUDENT, LEVEL]);
      if (!r.ok) throw new Error("컴파일 실패");
      samples.push(r);
      await browser.close();
    }
    rows.push({ rate, warm, samples });
  }
}
server.close();

console.log("| CPU | 데우기 | 화면 준비(javac·TeaVM 올림) ms | 데우기가 더하는 시간 ms | 학생 첫 컴파일 ms |");
console.log("|---|---|---|---|---|");
for (const { rate, warm, samples } of rows) {
  console.log(
    `| ${rate === 4 ? "4배 감속" : "감속 없음"} | ${warm ? "데운 뒤" : "안 데움"} | ${fmt(samples.map((s) => s.create))} | ${warm ? fmt(samples.map((s) => s.warmMs)) : "—"} | ${fmt(samples.map((s) => s.first))} |`,
  );
}
