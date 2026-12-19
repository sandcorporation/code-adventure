// 처음 방향 표시: 모험가가 처음 서는 칸 바로 앞 바닥에 놓는 화살표의 자리(#126). 그림은 stage.ts, 자리 계산은 여기(순수 함수).
import { ANGLE } from "./player.ts";
import { DECOR_CELL } from "./props.ts";
import type { Dir } from "./trace.ts";

export interface ArrowSpot {
  /** 화살표 밑동 중심(세계 x·z) */
  x: number;
  z: number;
  /** ANGLE 기준 도(度) */
  angle: number;
  /** 밑동에서 끝까지(칸 단위). 앞이 벽이면 칸 안에서 끝나게 짧다 */
  length: number;
}

const STEP: Record<Dir, [number, number]> = { E: [1, 0], S: [0, 1], W: [-1, 0], N: [0, -1] };

/** 걸을 수 있는 칸인가: 벽(`#`)과 장식 막힘은 아니다. 지도 밖도 아니다. */
function walkable(map: readonly string[], x: number, y: number): boolean {
  const ch = map[y]?.[x];
  return ch !== undefined && ch !== "#" && ch !== DECOR_CELL;
}

export function arrowSpot(map: readonly string[], start: { x: number; y: number; dir: Dir }): ArrowSpot {
  const [dx, dy] = STEP[start.dir];
  const open = walkable(map, start.x + dx, start.y + dy);
  const from = 0.3;
  const length = open ? 0.55 : 0.2;
  return { x: start.x + dx * from, z: start.y + dy * from, angle: ANGLE[start.dir], length };
}
