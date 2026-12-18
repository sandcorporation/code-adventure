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

// 요청은 한 번에 하나씩, 도착한 차례로 처리한다. 컴파일러(TeaVM wasm)는 한 번에 한 작업만 견딘다:
// 데우기(warm)가 wasm 을 만드는 도중(await 사이)에 학생 빌드가 들어와 소스를 지우고 다시 컴파일하면
// 컴파일러 안에서 null 포인터 접근이 나고, CI 의 Chromium 은 그 자리에서 SIGSEGV 로 탭이 죽는다(#62).
let queue: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent<CompileRequest>) => {
  queue = queue.then(() => handle(e.data));
};

async function handle(req: CompileRequest): Promise<void> {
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
}
