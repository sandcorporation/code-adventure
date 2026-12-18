// 실행 Worker: 한 번 실행하고 버린다. 시간 한도를 넘으면 주 스레드가 이 Worker 를 끊는다(terminate).
import { runWasm, type TeaVmRuntime } from "./toolchain.ts";

export interface RunRequest {
  base: string;
  wasm: Uint8Array;
}

const ctx = self as unknown as { postMessage(m: unknown): void };

self.onmessage = async (e: MessageEvent<RunRequest>) => {
  try {
    const runtime = (await import(/* @vite-ignore */ new URL(e.data.base + "compiler.wasm-runtime.js", self.location.href).href)) as TeaVmRuntime;
    ctx.postMessage({ ok: true, json: await runWasm(runtime, e.data.wasm) });
  } catch (err) {
    ctx.postMessage({ ok: false, error: String(err) });
  }
};
