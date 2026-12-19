import { test as base, expect, type BrowserContext } from "@playwright/test";

/**
 * 컴파일 결과 공용 캐시. 화면 시험은 시험마다 새 페이지라 같은 소스를 시험마다 처음부터 컴파일한다(CI 에서 한 번에 4~6초).
 * 같은 (학생 소스, 단계 원문)의 컴파일은 늘 같은 결과이니 한 시험이 만든 진단·wasm 을 이 워커 프로세스에 두고 다음 시험이 받아 쓴다.
 * 페이지의 Worker 를 감싸 컴파일 Worker 로 가는 `build` 메시지만 가로챈다 — 앱 코드는 그대로다.
 * 또 화면이 뜰 때 하는 데우기(`warm`, 빈 코드 한 번 컴파일)는 시험에서는 건너뛴다: 컴파일을 안 하는 시험도 그만큼 CPU 를 쓰고 있었다.
 * 컴파일러 자체를 보는 시험(runner.spec 등)은 `test.use({ compileCache: false })` 로 끈다.
 */
type Entry = { diagnostics: unknown[]; wasm: string | null };
const cache = new Map<string, Entry>();

export async function installCompileCache(context: BrowserContext): Promise<void> {
  await context.exposeFunction("__ccGet", (key: string): Entry | null => cache.get(key) ?? null);
  await context.exposeFunction("__ccPut", (key: string, entry: Entry): void => {
    cache.set(key, entry);
  });
  await context.addInitScript(() => {
    const w = window as unknown as {
      Worker: typeof Worker;
      __ccGet(key: string): Promise<{ diagnostics: unknown[]; wasm: string | null } | null>;
      __ccPut(key: string, entry: { diagnostics: unknown[]; wasm: string | null }): Promise<void>;
    };
    const Orig = w.Worker;
    const toB64 = (b: Uint8Array): string => {
      let s = "";
      for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
      return btoa(s);
    };
    const fromB64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    w.Worker = class extends Orig {
      private readonly ccKeys = new Map<number, string>();

      constructor(url: string | URL, opts?: WorkerOptions) {
        super(url, opts);
        this.addEventListener("message", (e: MessageEvent) => {
          const d = e.data as { id?: number; ok?: boolean; diagnostics?: unknown[]; wasm?: Uint8Array } | null;
          const key = d && typeof d.id === "number" ? this.ccKeys.get(d.id) : undefined;
          if (key === undefined || !d) return;
          this.ccKeys.delete(d.id!);
          if (d.ok) void w.__ccPut(key, { diagnostics: d.diagnostics ?? [], wasm: d.wasm ? toB64(d.wasm) : null });
        });
      }

      private reply(data: Record<string, unknown>): void {
        this.dispatchEvent(new MessageEvent("message", { data }));
      }

      postMessage(msg: unknown, transfer?: unknown): void {
        const m = msg as { type?: string; id?: number; source?: string; levelJson?: string } | null;
        if (m && m.type === "warm") {
          queueMicrotask(() => this.reply({ id: m.id, ok: true }));
          return;
        }
        if (m && m.type === "build" && typeof m.id === "number") {
          const key = `${m.source}\u0000${m.levelJson}`;
          void w.__ccGet(key).then((hit) => {
            if (hit) {
              this.reply({ id: m.id, ok: true, diagnostics: hit.diagnostics, ...(hit.wasm ? { wasm: fromB64(hit.wasm) } : {}) });
            } else {
              this.ccKeys.set(m.id!, key);
              (super.postMessage as (a: unknown, b?: unknown) => void).call(this, msg, transfer);
            }
          });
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
