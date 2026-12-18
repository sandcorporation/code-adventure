// 컴파일 Worker: javac + TeaVM 을 올려 두고(데워 두고) 학생 소스를 wasm 으로 만든다. 한 번 띄워 계속 쓴다.
import { Toolchain, type AssetLoader, type TeaVmRuntime } from "./toolchain.ts";

export type CompileRequest =
  | { id: number; type: "init"; base: string }
  | { id: number; type: "warm" }
  | { id: number; type: "build"; source: string; levelJson: string };

const ctx = self as unknown as { postMessage(m: unknown, transfer?: Transferable[]): void };

let toolchain: Promise<Toolchain> | null = null;

async function init(base: string): Promise<Toolchain> {
  const assets: AssetLoader = async (name) => new Uint8Array(await (await fetch(base + name)).arrayBuffer());
  const runtime = (await import(/* @vite-ignore */ new URL(base + "compiler.wasm-runtime.js", self.location.href).href)) as TeaVmRuntime;
  return Toolchain.create(assets, runtime);
}

self.onmessage = async (e: MessageEvent<CompileRequest>) => {
  const req = e.data;
  try {
    if (req.type === "init") {
      toolchain = init(req.base);
      await toolchain;
      ctx.postMessage({ id: req.id, ok: true });
    } else if (req.type === "warm") {
      await (await toolchain!).warmUp();
      ctx.postMessage({ id: req.id, ok: true });
    } else {
      const r = await (await toolchain!).build(req.source, req.levelJson);
      const transfer = r.wasm ? [r.wasm.buffer as ArrayBuffer] : [];
      ctx.postMessage({ id: req.id, ok: true, diagnostics: r.diagnostics, wasm: r.wasm }, transfer);
    }
  } catch (err) {
    ctx.postMessage({ id: req.id, ok: false, error: String(err) });
  }
};
