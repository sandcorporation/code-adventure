import { test as base, expect, type BrowserContext } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { NodeTeaVmRunner } from "../../src/runner/node/node-teavm.ts";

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

/** 컴파일러는 한 번에 한 작업만 견딘다: 요청을 한 줄로 세운다. */
function build(source: string, levelJson: string, levelId: string): Promise<Entry> {
  const key = `${levelId}\u0000${source}\u0000${levelJson}`;
  let hit = results.get(key);
  if (!hit) {
    hit = (chain = chain.then(async () => {
      const r = await runner.compile(source, { id: levelId, json: levelJson });
      const wasm = r.compiled ? (r.compiled as unknown as { wasm: Uint8Array }).wasm : null;
      return { diagnostics: r.diagnostics, wasm: wasm ? Buffer.from(wasm).toString("base64") : null };
    })) as Promise<Entry>;
    results.set(key, hit);
  }
  return hit;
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

export const test = base.extend<{ compileCache: boolean }>({
  compileCache: [true, { option: true }],
  context: async ({ context, compileCache }, use) => {
    if (compileCache) await installCompileCache(context);
    await use(context);
  },
});

export { expect };
