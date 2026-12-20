// 실행 한 번: 컴파일 → (오류면 쉬운 한국어 진단) → 실행 → Trace. 화면은 이 결과만 본다.
import { explainDiagnostics, type FriendlyDiagnostic } from "../diagnostics-ko.ts";
import type { Range } from "../layout.ts";
import { isFirstFloor } from "./fail-note.ts";
import { buildSource } from "../layout.ts";
import type { Runner, Trace } from "../runner/types.ts";
import type { LevelJson } from "./levels.ts";

export type PlayOutcome =
  | { kind: "compile-error"; diagnostics: FriendlyDiagnostic[] }
  | { kind: "trace"; trace: Trace };

/** 실행 시간 한도(밀리초): 단계 데이터의 `timeLimitMs`, 없으면 엔진 기본 2000. */
export function wallMsOf(level: LevelJson): number {
  return level.timeLimitMs ?? 2000;
}

/**
 * `source` 는 학생 파일 전체 글, `shown` 은 편집기가 보이는 구간(진단의 줄 번호를 편집기 기준으로 바꾸는 데 쓴다).
 * 컴파일 단계의 경고만 있으면 그대로 실행한다. 오류가 있으면 실행하지 않는다.
 */
export async function playOnce(runner: Runner, level: LevelJson, source: string, shown: Range, onPhase?: (p: "compile" | "run") => void, locked?: (editorLine: number) => boolean): Promise<PlayOutcome> {
  const src = { id: level.id, json: JSON.stringify(level) };
  onPhase?.("compile");
  const built = await runner.compile(source, src);
  if (!built.compiled) {
    const errors = built.diagnostics.filter((d) => d.severity === "error");
    return { kind: "compile-error", diagnostics: explainDiagnostics(errors.length ? errors : built.diagnostics, source, shown, locked, { easy: isFirstFloor(level.id), original: buildSource(level.startCode) }) };
  }
  onPhase?.("run");
  const trace = await runner.run(built.compiled, src, { wallMs: wallMsOf(level) });
  return { kind: "trace", trace };
}
