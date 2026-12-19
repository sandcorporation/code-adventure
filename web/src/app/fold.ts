// 편집기를 접을 때: 연속 재생 중일 때만. 한 턴·되감기·일시정지·재생 끝·오류·결과·힌트에서는 펴서 지금 실행 줄을 보인다.

export type Phase = "idle" | "busy" | "playing" | "stepping" | "result" | "hint";

/**
 * `playing` 은 재생기가 지금 시간을 흘리는 중인지. 한 턴 실행도 그동안은 playing 이지만 단계가 stepping 이라 접지 않는다.
 * `replay` 는 실행기 없이 Trace 를 바로 재생하는 시험용 화면(단계가 idle 인 채 연속 재생한다).
 */
export function editorFolded(phase: Phase, playing: boolean, replay: boolean): boolean {
  return playing && (phase === "playing" || (replay && phase === "idle"));
}
