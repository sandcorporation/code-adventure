// 3D 장면 렌더 측정기. 개발 서버(`?replay=world`)에 측정용 판을 끼워 Playwright Chromium 으로 fps·삼각형·draw call 을 잰다.
//
//   node scripts/render-bench/render-bench.mjs [옵션]
//     --sizes 29x17            판 크기(쉼표로 여럿: 13x9,17x11,21x13,25x15,29x17). `level-001` 이면 실제 1-1 단계
//     --turns 112              재생할 턴 수(판 길이)
//     --gl sw|gpu              sw = 소프트웨어 GL(SwiftShader), gpu = 이 기계의 GPU      (기본 sw)
//     --throttle 1             CPU 늦추기 배율(느린 기계 흉내)
//     --idle 5                 재생 전 멈춘 화면을 재는 초
//     --play-seconds 0         재생 구간 길이(초). 0 이면 끝까지
//     --shot <파일>            시작 화면 사진 · --shot-play <파일> 재생 중간 사진
//     --prep "<js>"            재기 전에 화면에서 돌릴 코드(실험용). `window.dungeon.stage` 로 장면을 만진다
//     --region <단계 id>       측정용 판의 장소를 그 단계의 장소로 바꾼다(level-001 = 1층, level-021 = 2층, level-041 = 3층). 기본은 기본 장소(던전)
//     --decor <n>              측정용 판에 장식 막힘 칸 `P` 를 n 개 심는다(길은 그대로). 기본 0
//     --label <글>             결과 줄에 붙일 이름 · --out <파일.jsonl> 결과를 덧붙일 파일
//     --uncapped               화면 갱신 상한(60)을 풀고 잰다: 60/30/20 으로 뭉치지 않은 실제 처리량(여유)이 보인다
//     --root <web 폴더>        다른 판(예: 최적화 전 체크아웃)의 web/ 을 띄워 잰다 (기본: 이 저장소)
//     --width 1366 --height 768 --dpr 1   창 크기·픽셀 비
//
// 측정용 판은 levels/ 에 넣지 않는다: gen-board.mjs 가 만들고, 이 측정기가 개발 서버의 `fixtures/world.*.json` 응답만 바꿔 끼운다.
// 결과 한 줄(JSON): fps 중앙값·하위 5%(재생 중·멈춘 화면), render() 시간, 메시·draw call·삼각형.
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { makeBoard, withDecor } from "./gen-board.mjs";

const WEB0 = fileURLToPath(new URL("../../", import.meta.url));
const { values: opt } = parseArgs({
  options: {
    sizes: { type: "string", default: "29x17" },
    turns: { type: "string", default: "112" },
    gl: { type: "string", default: "sw" },
    throttle: { type: "string", default: "1" },
    idle: { type: "string", default: "5" },
    "play-seconds": { type: "string", default: "0" },
    shot: { type: "string" },
    "shot-play": { type: "string" },
    prep: { type: "string" },
    region: { type: "string" },
    decor: { type: "string", default: "0" },
    label: { type: "string", default: "" },
    out: { type: "string" },
    uncapped: { type: "boolean", default: false },
    root: { type: "string" },
    width: { type: "string", default: "1366" },
    height: { type: "string", default: "768" },
    dpr: { type: "string", default: "1" },
  },
});

const WEB = opt.root ?? WEB0;
const args = ["--disable-dev-shm-usage", "--ignore-gpu-blocklist"];
if (opt.gl === "gpu") args.push("--use-angle=metal", "--enable-gpu");
else args.push("--use-angle=swiftshader", "--enable-unsafe-swiftshader");
if (opt.uncapped) args.push("--disable-frame-rate-limit", "--disable-gpu-vsync");

const server = await createServer({ root: WEB, logLevel: "error", server: { port: 5299, strictPort: false, watch: null } });
await server.listen();
const origin = server.resolvedUrls.local[0].replace(/\/$/, "");
const browser = await chromium.launch({ args });

/** rAF 간격 → fps 중앙값·하위 5%·평균. 앞 3프레임은 버린다. */
function stats(iv) {
  const f = iv.slice(3).map((x) => 1000 / x).sort((a, b) => a - b);
  const sum = iv.slice(3).reduce((a, b) => a + b, 0);
  return { med: +f[f.length >> 1].toFixed(1), p5: +f[Math.floor(f.length * 0.05)].toFixed(1), avg: +(1000 / (sum / (iv.length - 3))).toFixed(1), n: f.length };
}

async function measure(size) {
  const ctx = await browser.newContext({ viewport: { width: +opt.width, height: +opt.height }, deviceScaleFactor: +opt.dpr });
  const page = await ctx.newPage();
  await page.route(/(compile|run)-worker\.ts|\/teavm\//, (r) => r.abort());
  let turns = 0;
  let url = `${origin}/?replay=level-001`;
  if (size !== "level-001") {
    const [cols, rows] = size.split("x").map(Number);
    const { level, trace } = makeBoard(cols, rows, +opt.turns);
    if (+opt.decor > 0) level.map = withDecor(level.map, +opt.decor);
    if (opt.region) { level.id = opt.region; trace.level = opt.region; }
    turns = trace.turns.length;
    const esm = (json) => ({ contentType: "text/javascript", body: `export default ${JSON.stringify(json)};` });
    await page.route(/fixtures\/world\.level\.json/, (r) => r.fulfill(esm(level)));
    await page.route(/fixtures\/world\.trace\.json/, (r) => r.fulfill(esm(trace)));
    url = `${origin}/?replay=world`;
  }
  const cdp = await ctx.newCDPSession(page);
  if (+opt.throttle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: +opt.throttle });
  await page.goto(url);
  await page.waitForFunction(() => window.dungeon?.stage && window.dungeon.player, null, { timeout: 60000 });
  const glName = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const e = gl?.getExtension("WEBGL_debug_renderer_info");
    return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : "?";
  });
  await page.evaluate(() => {
    const d = window.dungeon;
    d.player.pause();
    d.player.goTo(0);
    const st = d.stage;
    window.__rt = [];
    const orig = st.render.bind(st);
    st.render = () => { const t = performance.now(); orig(); window.__rt.push(performance.now() - t); };
    window.__sample = (ms, untilFinished) => new Promise((res) => {
      const iv = [];
      let last = performance.now();
      const t0 = last;
      const f = (now) => {
        iv.push(now - last);
        last = now;
        const s = d.player.state();
        const done = untilFinished ? s.finished && !s.playing : now - t0 >= ms;
        if (done || (untilFinished && ms > 0 && now - t0 >= ms)) res({ iv, wall: now - t0 });
        else requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
    window.__renderStats = () => {
      const a = window.__rt.slice().sort((x, y) => x - y);
      return { med: +a[a.length >> 1].toFixed(2), p95: +a[Math.floor(a.length * 0.95)].toFixed(2) };
    };
  });
  if (opt.prep) await page.evaluate(opt.prep);
  await page.waitForFunction(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
  if (opt.shot) { mkdirSync(dirname(opt.shot), { recursive: true }); await page.screenshot({ path: opt.shot }); }

  const idle = await page.evaluate((ms) => { window.__rt.length = 0; return window.__sample(ms, false); }, +opt.idle * 1000);
  const idleRender = await page.evaluate(() => window.__renderStats());

  // 재생: 처음부터 끝까지(또는 --play-seconds 만큼). 중간에 사진 한 장.
  await page.evaluate(() => { window.__rt.length = 0; const p = window.dungeon.player; p.goTo(0); p.play(); });
  if (opt["shot-play"]) {
    const mid = Math.floor((turns || 6) / 2);
    await page.waitForFunction((n) => window.dungeon.player.frame().a >= n, mid);
    mkdirSync(dirname(opt["shot-play"]), { recursive: true });
    await page.screenshot({ path: opt["shot-play"] });
  }
  const play = await page.evaluate((s) => window.__sample(s * 1000, true), +opt["play-seconds"]);
  const playRender = await page.evaluate(() => window.__renderStats());
  const total = await page.evaluate(() => window.dungeon.player.total);

  const info = await page.evaluate(() => {
    const st = window.dungeon.stage;
    let meshes = 0, visible = 0;
    st.scene.traverse((o) => { if (o.isMesh) { meshes++; if (o.visible) visible++; } });
    st.renderer.info.autoReset = true;
    st.renderer.render(st.scene, st.camera);
    const r = st.renderer.info;
    return { meshes, visible, calls: r.render.calls, tris: r.render.triangles, geoms: r.memory.geometries, textures: r.memory.textures, programs: r.programs?.length ?? 0 };
  });
  const res = {
    label: opt.label, size, turns: total, gl: opt.gl, glName, throttle: +opt.throttle, viewport: `${opt.width}x${opt.height}@${opt.dpr}`, uncapped: opt.uncapped,
    idle: stats(idle.iv), play: stats(play.iv), idleRenderMs: idleRender, playRenderMs: playRender, playSeconds: +(play.wall / 1000).toFixed(1), ...info,
  };
  await ctx.close();
  return res;
}

for (const size of opt.sizes.split(",")) {
  const res = await measure(size.trim());
  console.log(JSON.stringify(res));
  if (opt.out) { mkdirSync(dirname(opt.out), { recursive: true }); appendFileSync(opt.out, JSON.stringify(res) + "\n"); }
}
await browser.close();
await server.close();
