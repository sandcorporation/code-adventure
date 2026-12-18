// 브라우저 실행기: 컴파일은 계속 떠 있는 Worker(javac+TeaVM), 실행은 한 번 쓰고 버리는 Worker. 시간 한도를 넘으면 실행 Worker 를 끊는다.
import type { CompileResult, Compiled, Diagnostic, LevelSource, RunLimits, Runner, Trace } from "./types.ts";
import { timeoutTrace } from "./types.ts";

class TeaVmCompiled implements Compiled {
  readonly runner = "teavm";
  readonly levelId: string;
  readonly wasm: Uint8Array;
  constructor(levelId: string, wasm: Uint8Array) {
    this.levelId = levelId;
    this.wasm = wasm;
  }
}

type Reply = { id: number; ok: boolean; error?: string; diagnostics?: Diagnostic[]; wasm?: Uint8Array };

export interface TeaVmRunnerOptions {
  /** 자산(`compiler.wasm` 등)이 있는 주소. 기본 `<BASE_URL>teavm/` */
  base?: string;
}

export class TeaVmRunner implements Runner {
  readonly name = "teavm";
  private readonly base: string;
  private worker: Worker | null = null;
  private seq = 0;
  private waiting = new Map<number, (r: Reply) => void>();
  private ready: Promise<void> | null = null;

  constructor(options: TeaVmRunnerOptions = {}) {
    this.base = new URL(options.base ?? `${import.meta.env.BASE_URL}teavm/`, self.location.href).href;
  }

  private call(msg: Record<string, unknown>): Promise<Reply> {
    const w = this.ensureWorker();
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, (r) => (r.ok ? resolve(r) : reject(new Error(r.error))));
      w.postMessage({ ...msg, id });
    });
  }

  private ensureWorker(): Worker {
    if (!this.worker) {
      const w = new Worker(new URL("./compile-worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e: MessageEvent<Reply>) => {
        this.waiting.get(e.data.id)?.(e.data);
        this.waiting.delete(e.data.id);
      };
      this.worker = w;
    }
    return this.worker;
  }

  private start(): Promise<void> {
    this.ready ??= this.call({ type: "init", base: this.base }).then(() => undefined);
    return this.ready;
  }

  async warmUp(): Promise<void> {
    await this.start();
    await this.call({ type: "warm" });
  }

  async compile(source: string, level: LevelSource): Promise<CompileResult> {
    await this.start();
    const r = await this.call({ type: "build", source, levelJson: level.json });
    const diagnostics = r.diagnostics ?? [];
    return r.wasm ? { diagnostics, compiled: new TeaVmCompiled(level.id, r.wasm) } : { diagnostics };
  }

  run(compiled: Compiled, level: LevelSource, limits: RunLimits): Promise<Trace> {
    if (!(compiled instanceof TeaVmCompiled)) throw new Error("다른 실행기가 만든 결과물이다");
    if (compiled.levelId !== level.id) throw new Error(`${compiled.levelId} 용으로 컴파일한 결과물을 ${level.id} 에 쓸 수 없다`);
    const worker = new Worker(new URL("./run-worker.ts", import.meta.url), { type: "module" });
    return new Promise<Trace>((resolve, reject) => {
      const timer = setTimeout(() => {
        worker.terminate();
        resolve(timeoutTrace(level.id, limits.wallMs));
      }, limits.wallMs);
      worker.onmessage = (e: MessageEvent<{ ok: boolean; json?: string; error?: string }>) => {
        clearTimeout(timer);
        worker.terminate();
        if (e.data.ok) resolve(JSON.parse(e.data.json!) as Trace);
        else reject(new Error(e.data.error));
      };
      worker.onerror = (e) => {
        clearTimeout(timer);
        worker.terminate();
        reject(new Error(e.message));
      };
      // wasm 은 복사해서 보낸다(같은 컴파일 결과를 여러 번 실행할 수 있어야 한다).
      worker.postMessage({ base: this.base, wasm: compiled.wasm });
    });
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
  }
}
