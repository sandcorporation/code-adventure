// 실행기 계약. 구현(TeaVM·JVM·서버)은 이 인터페이스만 지키면 갈아 끼울 수 있다.

/** 컴파일러가 알려 주는 진단 하나. line·column 은 1부터, 모르면 -1. */
export interface Diagnostic {
  severity: "error" | "warning";
  line: number;
  column: number;
  message: string;
}

/** 학생 소스에서 만든 실행 가능한 결과물. 구현마다 속이 다르다 — 호출한 쪽은 열어 보지 않고 run 에 그대로 넘긴다. */
export interface Compiled {
  readonly runner: string;
  readonly levelId: string;
}

export interface CompileResult {
  /** 오류가 하나라도 있으면 compiled 가 없다. 경고만 있으면 있다. */
  diagnostics: Diagnostic[];
  compiled?: Compiled;
}

export interface RunLimits {
  /** 벽시계 시간 한도(ms). 넘으면 실행을 끊고 「시간 초과」 Trace 를 돌려준다. */
  wallMs: number;
}

/** docs/trace-format.md. 모르는 칸은 무시한다. */
export interface Trace {
  schema: number;
  level: string;
  turns: Array<{
    n: number;
    line: number;
    action: string;
    hero: { x: number; y: number; dir: "N" | "E" | "S" | "W" };
    changes: Array<Record<string, unknown>>;
  }>;
  end: { reason: "escaped" | "failed" | "timeout" | "exception"; turns: number; message: string | null; line?: number };
  stars: Record<string, "earned" | "missed" | "pending">;
  /** 놓친 별마다 빠진 이유 한 줄 */
  missed?: Record<string, string>;
  /** 보물을 못 주운 세계 변형 판의 이름. 없으면 칸이 없다 */
  missedWorlds?: string[];
  /** 보스방에서 출구에 못 닿은 세계 변형 판의 이름(있으면 탈출 별을 놓쳤다). 없으면 칸이 없다 */
  missedEscapeWorlds?: string[];
  /** `missedWorlds`·`missedEscapeWorlds` 의 판마다 그 판에서 돌린 기록(판마다 한 번). 지도·장치는 단계 파일의 변형 칸이 정본이다 */
  worldRuns?: WorldRun[];
  /** 순서대로 줍지 못한 열쇠 번호. 없으면 칸이 없다 */
  missedKeys?: number[];
}

/** 놓친 변형 판 하나의 기록(별 없음). */
export interface WorldRun {
  name: string;
  initial?: Record<string, unknown>;
  turns: Trace["turns"];
  end: Trace["end"];
}

/** 단계 데이터(levels/level-NNN.json)를 읽은 것. 실행기는 `id` 와, 엔진에 그대로 넘길 원문만 쓴다. */
export interface LevelSource {
  id: string;
  /** level-NNN.json 원문 */
  json: string;
}

export interface Runner {
  readonly name: string;
  compile(source: string, level: LevelSource): Promise<CompileResult>;
  run(compiled: Compiled, level: LevelSource, limits: RunLimits): Promise<Trace>;
  /** 화면이 뜨는 동안 부른다. 첫 컴파일을 빠르게 하려고 빈 코드를 한 번 컴파일해 둔다. */
  warmUp?(): Promise<void>;
  dispose(): void;
}

/** 시간 초과로 끊었을 때 돌려주는 Trace. */
export function timeoutTrace(levelId: string, wallMs: number): Trace {
  return {
    schema: 1,
    level: levelId,
    turns: [],
    end: { reason: "timeout", turns: 0, message: `실행이 ${wallMs}ms 안에 끝나지 않았다` },
    stars: { escape: "missed", treasure: "pending", code: "pending" },
  };
}
