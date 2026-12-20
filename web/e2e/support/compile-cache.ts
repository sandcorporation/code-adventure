import { test as base, expect, type BrowserContext } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeTeaVmRunner } from "../../src/runner/node/node-teavm.ts";
import { skipEvidenceShots } from "./shots";

/**
 * 화면 시험의 컴파일을 Node 쪽 한 컴파일러가 대신한다.
 * 시험마다 새 페이지라 브라우저 컴파일 Worker 는 매번 차갑게 시작하고(CI 에서 첫 컴파일 4~6초, 같은 Worker 의 다음 컴파일은 1.7초),
 * 화면이 뜰 때 하는 데우기(빈 코드 한 번 컴파일)도 그만큼 먹는다. 같은 컴파일러(compiler.wasm)를 Node 에서 한 번 데워 두고 쓰면
 * 첫 컴파일 이후는 0.5초 안팎이고, 같은 (학생 소스, 단계 원문)은 결과를 그대로 다시 쓴다.
 * 페이지의 Worker 를 감싸 컴파일 Worker 로 가는 `warm`·`build` 메시지만 가로채 같은 모양의 답을 돌려준다 — 앱 코드는 그대로다.
 * 브라우저 안 컴파일 Worker 자체는 runner.spec·데우기가 겹치는 순서 시험(`test.use({ compileCache: false })`)과
 * 설치본 시험(`web/install/`)이 본다.
 */
type Entry = { diagnostics: unknown[]; wasm: string | null };

const runner = new NodeTeaVmRunner(fileURLToPath(new URL("../../public/teavm", import.meta.url)));
const results = new Map<string, Promise<Entry>>();
let chain: Promise<unknown> = Promise.resolve();

/**
 * 워커 둘은 서로의 메모리를 못 보니 같은 (소스, 단계)를 각자 컴파일한다(CI 에서 건당 3~4초).
 * 결과를 디스크에도 두어 다른 워커가 가져다 쓴다. 폴더 이름에 이 시험 실행을 연 프로세스(워커의 부모)의 번호를 넣어,
 * 다음 실행이 지난 실행의 결과(컴파일러가 바뀐 뒤의 옛 결과)를 만나지 않는다.
 */
const SHARED_DIR = join(tmpdir(), `dungeon-e2e-cc-${process.ppid}`);
const sharedFile = (key: string) => join(SHARED_DIR, createHash("sha256").update(key).digest("hex") + ".json");
function readShared(key: string): Entry | null {
  try {
    const f = sharedFile(key);
    return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as Entry) : null;
  } catch {
    return null;
  }
}
function writeShared(key: string, entry: Entry): void {
  try {
    mkdirSync(SHARED_DIR, { recursive: true });
    const f = sharedFile(key);
    const tmp = `${f}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(entry));
    renameSync(tmp, f);
  } catch {
    /* 못 쓰면 이 워커만 쓴다 */
  }
}

/** 컴파일러는 한 번에 한 작업만 견딘다: 요청을 한 줄로 세운다. */
function build(source: string, levelJson: string, levelId: string): Promise<Entry> {
  const key = `${levelId}\u0000${source}\u0000${levelJson}`;
  let hit = results.get(key);
  if (!hit) {
    hit = (chain = chain.then(async () => {
      const shared = readShared(key);
      if (shared) return shared;
      const t0 = Date.now();
      const r = await runner.compile(source, { id: levelId, json: levelJson });
      if (process.env.DEBUG_CC) console.log(`CC ${levelId} ${Date.now() - t0}ms ${source.length}ch`);
      const wasm = r.compiled ? (r.compiled as unknown as { wasm: Uint8Array }).wasm : null;
      const entry: Entry = { diagnostics: r.diagnostics, wasm: wasm ? Buffer.from(wasm).toString("base64") : null };
      writeShared(key, entry);
      return entry;
    })) as Promise<Entry>;
    results.set(key, hit);
  }
  return hit;
}

/**
 * 소프트웨어 GL 에서는 단계 화면을 열어 두기만 해도 장면을 매 프레임 다시 그려 CPU 를 통째로 먹는다(맥에서 1초에 5.5 CPU 초, 4코어 러너면 기계 전체).
 * 시험은 대부분 가만히 기다리며 상태를 읽을 뿐이라, 재생 중이 아닐 때의 프레임을 `IDLE_FRAME_MS` 마다 한 번으로 줄인다 — 같은 시간에 컴파일·다른 화면이 쓸 CPU 가 남는다.
 * 재생 중(`window.dungeon.player.state().playing`)에는 그대로 매 프레임이다. 프레임 간격을 재는 시험은 `test.use({ frameThrottle: false })`.
 */
const IDLE_FRAME_MS = 100;

export async function installFrameThrottle(context: BrowserContext): Promise<void> {
  await context.addInitScript((gap) => {
    const w = window as unknown as { requestAnimationFrame: typeof requestAnimationFrame; cancelAnimationFrame: typeof cancelAnimationFrame; dungeon?: { player?: { state(): { playing: boolean } } } };
    const real = w.requestAnimationFrame.bind(window);
    const pending = new Map<number, FrameRequestCallback>();
    let next = 1;
    let pumping = false;
    let slot = -1e9;
    const busy = () => {
      try {
        return !!w.dungeon?.player?.state().playing;
      } catch {
        return false;
      }
    };
    const pump = (t: number) => {
      if (t - slot < gap && !busy()) {
        real(pump);
        return;
      }
      slot = t;
      pumping = false;
      const run = [...pending.values()];
      pending.clear();
      for (const cb of run) cb(t);
    };
    w.requestAnimationFrame = (cb) => {
      const id = next++;
      pending.set(id, cb);
      if (!pumping) {
        pumping = true;
        real(pump);
      }
      return id;
    };
    w.cancelAnimationFrame = (id) => {
      pending.delete(id);
    };
  }, IDLE_FRAME_MS);
}

export async function installCompileCache(context: BrowserContext): Promise<void> {
  await context.exposeFunction("__ccBuild", (source: string, levelJson: string, levelId: string): Promise<Entry> => build(source, levelJson, levelId));
  await context.addInitScript(() => {
    const w = window as unknown as {
      Worker: typeof Worker;
      __ccBuild(source: string, levelJson: string, levelId: string): Promise<{ diagnostics: unknown[]; wasm: string | null }>;
    };
    const Orig = w.Worker;
    const fromB64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    w.Worker = class extends Orig {
      private reply(data: Record<string, unknown>): void {
        this.dispatchEvent(new MessageEvent("message", { data }));
      }

      postMessage(msg: unknown, transfer?: unknown): void {
        const m = msg as { type?: string; id?: number; source?: string; levelJson?: string } | null;
        if (m && m.type === "init") {
          queueMicrotask(() => this.reply({ id: m.id, ok: true }));
          return;
        }
        if (m && m.type === "warm") {
          queueMicrotask(() => this.reply({ id: m.id, ok: true }));
          return;
        }
        if (m && m.type === "build" && typeof m.id === "number") {
          const id = m.id;
          let levelId = "";
          try {
            levelId = (JSON.parse(m.levelJson ?? "{}") as { id?: string }).id ?? "";
          } catch {
            /* 단계 원문이 아니면 빈 값 */
          }
          w.__ccBuild(m.source ?? "", m.levelJson ?? "", levelId).then(
            (r) => this.reply({ id, ok: true, diagnostics: r.diagnostics, ...(r.wasm ? { wasm: fromB64(r.wasm) } : {}) }),
            (e) => this.reply({ id, ok: false, error: String(e) }),
          );
          return;
        }
        (super.postMessage as (a: unknown, b?: unknown) => void).call(this, msg, transfer);
      }
    } as unknown as typeof Worker;
  });
}

/**
 * 잠긴 단계는 주소로도 못 들어간다(#161). 시험이 `page.goto("/#/level/level-041")` 처럼 단계를 바로 열면, 그 단계가 열리도록
 * 앞 단계(1–200 중 그 앞의 것)를 3별로 푼 진도를 브라우저 저장소에 채워 둔다 — 이미 저장소에 있는 단계는 건드리지 않는다.
 * 그 단계와 뒤의 단계는 처음 그대로다. 숨은 던전(901–)·챕터 밖 번호는 채우지 않는다. 잠금 자체를 보는 시험은 `test.use({ openLevels: false })`.
 */
const PROGRESS_KEY = "dungeon.progress";
const LEVEL_URL = /#\/level\/level-(\d{3})(?:$|[/?])/;

/** 앞 단계(1 … upto-1)를 3별로 푼 진도를 저장소에 채운다(이미 있는 단계는 그대로). 새로 채운 것이 있으면 true. 브라우저 안에서 도는 함수다. */
const fillBefore = ([key, upto]: readonly [string, number]): boolean => {
  try {
    let added = false;
    const p = JSON.parse(localStorage.getItem(key) ?? "{}") as { levels?: Record<string, unknown> };
    p.levels ??= {};
    for (let i = 1; i < upto; i++) {
      const id = `level-${String(i).padStart(3, "0")}`;
      if (!p.levels[id]) {
        p.levels[id] = { stars: { escape: true, treasure: true, code: true }, tries: 1, fails: 0, hints: 0 };
        added = true;
      }
    }
    if (added) localStorage.setItem(key, JSON.stringify(p));
    return added;
  } catch {
    /* 저장소를 못 쓰면 채우지 않는다 */
    return false;
  }
};

export const test = base.extend<{ compileCache: boolean; openLevels: boolean; frameThrottle: boolean }>({
  compileCache: [true, { option: true }],
  frameThrottle: [true, { option: true }],
  openLevels: [true, { option: true }],
  page: async ({ page, openLevels }, use) => {
    skipEvidenceShots(page);
    if (openLevels) {
      const goto = page.goto.bind(page);
      page.goto = async (url, options) => {
        const n = Number(LEVEL_URL.exec(url)?.[1]);
        const fill = n > 1 && n <= 200;
        if (fill) await page.addInitScript(fillBefore, [PROGRESS_KEY, n] as const);
        const res = await goto(url, options);
        // 주소의 # 뒤만 바뀐 이동은 페이지를 새로 읽지 않아 위 채우기가 돌지 않는다: 채우고 다시 읽는다
        // (이동한 화면이 이미 잠긴 단계라 지도로 되돌려 보냈을 수 있어, 주소를 단계로 되돌린 뒤 읽는다).
        // 저장소에 앞 단계가 이미 다 있으면 단계는 열려 있으니 다시 읽지 않는다 — 앱 한 번 부팅이 CI 에서 3초 안팎이다.
        if (fill && res === null) {
          const hash = url.slice(url.indexOf("#"));
          if (await page.evaluate(fillBefore, [PROGRESS_KEY, n] as const)) {
            await page.evaluate((h) => history.replaceState(null, "", h), hash);
            await page.reload();
          }
        }
        return res;
      };
    }
    await use(page);
  },
  context: async ({ context, compileCache, frameThrottle }, use) => {
    if (frameThrottle) await installFrameThrottle(context);
    if (compileCache) await installCompileCache(context);
    await use(context);
  },
});

export { expect };
