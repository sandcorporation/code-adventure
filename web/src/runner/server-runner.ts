// 서버 실행기: 소스를 백엔드로 보내면 백엔드가 따로 띄운 JVM 에서 컴파일·실행해 진단 또는 Trace 를 돌려준다.
// 로그인한 계정만 부를 수 있다. 컴파일과 실행이 서버에서 한 번에 끝나므로 compile 이 결과(Trace)를 쥐고 run 은 그것을 돌려준다.
// 시간 한도는 서버가 단계 데이터의 timeLimitMs 로 건다(RunLimits.wallMs 는 쓰지 않는다).
import { forbiddenMessage } from "./forbidden.ts";
import { entranceRefusal } from "./student-code.ts";
import type { CompileResult, Compiled, Diagnostic, LevelSource, RunLimits, Runner, Trace } from "./types.ts";

/** 요청 한 번: 본문을 JSON 으로 보내고 JSON 을 받는다. 실패는 던진다(`Error.message` 가 서버가 준 문구). */
export type ServerCall = (path: string, body: unknown) => Promise<unknown>;

class ServerCompiled implements Compiled {
  readonly runner = "server";
  readonly levelId: string;
  readonly trace: Trace;
  constructor(levelId: string, trace: Trace) {
    this.levelId = levelId;
    this.trace = trace;
  }
}

type RunResponse =
  | { status: "judged"; trace: Trace }
  | { status: "compile-error"; diagnostics: Array<{ line: number; message: string }> }
  | { status: "forbidden"; classes: string[] };

export class ServerRunner implements Runner {
  readonly name = "server";
  private readonly call: ServerCall;

  constructor(call: ServerCall) {
    this.call = call;
  }

  async compile(source: string, level: LevelSource): Promise<CompileResult> {
    // 서버도 같은 규칙으로 422 를 내지만(StudentCode) 줄 번호와 함께 먼저 알려 준다
    const refused = entranceRefusal(source);
    if (refused) return { diagnostics: [{ severity: "error", line: refused.line, column: -1, message: refused.message }] };
    let res: RunResponse;
    try {
      res = (await this.call("/api/runner/run", { levelId: level.id, code: source })) as RunResponse;
    } catch (e) {
      // 로그인하지 않았다(서버가 본문 없이 401). 나머지(429 이미 실행 중·503 밀림 등)는 서버가 준 문구 그대로.
      if ((e as { status?: number }).status === 401) throw new Error("로그인해야 실행할 수 있어요");
      throw e;
    }
    switch (res.status) {
      case "judged":
        return { diagnostics: [], compiled: new ServerCompiled(level.id, res.trace) };
      case "compile-error":
        return { diagnostics: res.diagnostics.map((d): Diagnostic => ({ severity: "error", line: d.line > 0 ? d.line : -1, column: -1, message: d.message })) };
      case "forbidden":
        return { diagnostics: [{ severity: "error", line: -1, column: -1, message: forbiddenMessage(res.classes) }] };
      default:
        throw new Error("서버가 알 수 없는 답을 보냈다");
    }
  }

  async run(compiled: Compiled, _level: LevelSource, _limits: RunLimits): Promise<Trace> {
    if (!(compiled instanceof ServerCompiled)) throw new Error("다른 실행기가 만든 결과물이다");
    return compiled.trace;
  }

  dispose(): void {}
}
