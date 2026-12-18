// Node 에서 TeaVM 실행기를 직접 돌리는 길(Worker 없이): 실행기 계약 시험과 측정이 쓴다. 브라우저 구현은 teavm-runner.ts.
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import type { CompileResult, Compiled, Diagnostic, LevelSource, RunLimits, Runner, Trace } from "../types.ts";
import { Toolchain, runWasm, type TeaVmRuntime } from "../toolchain.ts";

class NodeCompiled implements Compiled {
  readonly runner = "teavm";
  readonly levelId: string;
  readonly wasm: Uint8Array;
  constructor(levelId: string, wasm: Uint8Array) {
    this.levelId = levelId;
    this.wasm = wasm;
  }
}

/** 같은 Toolchain·같은 wasm 을 Worker 없이 부르는 Runner. 시간 한도는 걸지 못한다(끊으려면 Worker 가 필요하다). */
export class NodeTeaVmRunner implements Runner {
  readonly name = "teavm-node";
  private readonly dir: string;
  private tool: Promise<{ tc: Toolchain; rt: TeaVmRuntime }> | null = null;

  constructor(assetDir: string) {
    this.dir = assetDir;
  }

  private start() {
    this.tool ??= (async () => {
      const rt = (await import(pathToFileURL(join(this.dir, "compiler.wasm-runtime.js")).href)) as TeaVmRuntime;
      const tc = await Toolchain.create(async (n) => new Uint8Array(await readFile(join(this.dir, n))), rt);
      return { tc, rt };
    })();
    return this.tool;
  }

  async warmUp(): Promise<void> {
    await (await this.start()).tc.warmUp();
  }

  async compile(source: string, level: LevelSource): Promise<CompileResult> {
    const { tc } = await this.start();
    const r = await tc.build(source, level.json);
    return r.wasm ? { diagnostics: r.diagnostics, compiled: new NodeCompiled(level.id, r.wasm) } : { diagnostics: r.diagnostics };
  }

  /** 컴파일 진단만(wasm 은 만들지 않는다). */
  async check(source: string, level: LevelSource): Promise<Diagnostic[]> {
    const { tc } = await this.start();
    return (await tc.build(source, level.json, true)).diagnostics;
  }

  async run(compiled: Compiled, _level: LevelSource, _limits: RunLimits): Promise<Trace> {
    if (!(compiled instanceof NodeCompiled)) throw new Error("다른 실행기가 만든 결과물이다");
    const { rt } = await this.start();
    return JSON.parse(await runWasm(rt, compiled.wasm)) as Trace;
  }

  dispose(): void {}
}
