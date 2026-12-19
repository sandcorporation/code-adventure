// 재생 전이: 연속 재생·멈춤·한 턴·되감기·건너뛰기·되감기 줄 끌기·그만을 한 곳에서 정한다(키·단추가 같은 표를 쓴다).
// 순수 함수만 둔다 — 화면은 돌려받은 동작(Effect)을 Player 에 그대로 적용하고 상태 글을 `statusText` 로 쓴다.
import type { Phase } from "./fold.ts";

/** 이 전이표가 다루는 단계는 연속 재생(playing: 재생기가 시간을 흘리는 중)과 멈춘 채·한 턴씩(stepping)뿐이다. */
export type PlayPhase = Extract<Phase, "playing" | "stepping">;

export interface PlayState {
  phase: PlayPhase;
  /** 재생기가 지금 시간을 흘리는 중인가(연속 재생이거나 한 턴을 가는 도중) */
  flying: boolean;
  /** 지금 위치(턴, 소수면 두 턴 사이) */
  position: number;
  total: number;
}

export type PlayEvent =
  | { type: "toggle" } // Space: 멈춤 ↔ 이어 재생
  | { type: "forward" } // F10: 다음 턴
  | { type: "back" } // F9: 앞 턴
  | { type: "skip" } // Enter: 재생을 건너뛰고 결과로
  | { type: "cancel" } // Esc: 그만하고 편집으로
  | { type: "seek"; turn: number }; // 되감기 줄을 끌어 그 턴으로

/** 화면이 Player 에 그대로 적용하는 동작. */
export type PlayEffect =
  | { do: "pause" }
  | { do: "play" }
  | { do: "goTo"; turn: number }
  | { do: "stepOnce" }
  | { do: "stepBack" }
  | { do: "result" }
  | { do: "cancel" };

export interface PlayTransition {
  phase: PlayPhase;
  effects: PlayEffect[];
}

/**
 * 한 번의 입력이 만드는 전이. 뒤로 물러나는 동작(`goTo` 로 내림)은 되감기·되감기 줄에만 있다 —
 * F10 은 지금 가는 턴에서 앞으로만 간다.
 */
export function transition(s: PlayState, e: PlayEvent): PlayTransition {
  switch (e.type) {
    case "toggle":
      // 멈춰 있으면 이어 재생, 가는 중이면 멈춘다. 멈춘 상태는 한 턴씩과 같은 쪽(펴진 편집기·지금 줄 강조)이다.
      return s.phase === "playing" && s.flying
        ? { phase: "stepping", effects: [{ do: "pause" }] }
        : { phase: "playing", effects: [{ do: "play" }] };
    case "forward":
      return { phase: "stepping", effects: forward(s) };
    case "back":
      return { phase: "stepping", effects: [{ do: "stepBack" }] };
    case "skip":
      return s.phase === "playing"
        ? { phase: "playing", effects: [{ do: "pause" }, { do: "goTo", turn: s.total }] }
        : { phase: s.phase, effects: [] };
    case "cancel":
      return { phase: s.phase, effects: [{ do: "cancel" }] };
    case "seek":
      return { phase: "stepping", effects: [{ do: "pause" }, { do: "goTo", turn: e.turn }] };
  }
}

function forward(s: PlayState): PlayEffect[] {
  if (s.phase === "stepping" && s.flying) {
    // 한 턴을 가는 도중에 또 눌렀다: 그 턴에 닿은 것으로 치고 한 턴 더
    const base = Math.ceil(s.position);
    return base >= s.total ? [{ do: "goTo", turn: base }, { do: "result" }] : [{ do: "goTo", turn: base }, { do: "stepOnce" }];
  }
  // 연속 재생 중이거나 멈춰 있다: 지금 위치에서 다음 정수 턴까지만 앞으로(뒤로 물러났다 가지 않는다)
  return s.position >= s.total ? [{ do: "result" }] : [{ do: "stepOnce" }];
}

/** 위치·재생 여부에 맞는 상태 글. 멈춘 채·한 턴씩에는 이어 보는 법을 함께 적는다. */
export function statusText(phase: PlayPhase, flying: boolean, atEnd = false): string {
  if (phase === "playing" && flying) return "재생 중 · Space 멈춤 · Enter 건너뛰기";
  // 끝에 닿았으면 Space 는 0턴부터 다시 보여 준다(Player.play)
  if (atEnd) return "멈춤 · Space 처음부터 다시 보기 · F10 결과 · F9 되감기";
  return "멈춤 · Space 이어 보기 · F10 한 턴 · F9 되감기";
}
