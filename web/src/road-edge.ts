// 길 가장자리 선: 길 칸이 벽 칸과 맞닿은 변 안쪽에 두는 밝은 선의 자리(#132). 그림은 stage.ts, 자리 계산은 여기(순수 함수).
// 기본 장소(4–10층)는 밤 테마에서 바닥·벽이 둘 다 어두워 색만으로는 길/벽이 2:1 에 못 미친다 — 바닥·벽 팔레트는 그대로 두고 길 쪽에 밝은 선을 둔다.

/** 선 두께(칸 단위). 윤곽선(src/outline.ts)보다 살짝 굵다 — 칸이 화면에서 40~80px 이라 3~5px. */
export const ROAD_EDGE_WIDTH = 0.07;

/** 바닥 평면 위의 직사각형: 가운데 (x, z) 와 가로(x 방향)·세로(z 방향) 크기, 세계 좌표(칸 가운데가 정수). */
export interface EdgeRect {
  x: number;
  z: number;
  w: number;
  d: number;
}

const SIDES: readonly [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/** 벽 칸(`#`)과 맞닿은 길 칸의 변마다 칸 안쪽에 붙은 가는 직사각형. 지도 가장자리·장식 칸·바닥 칸끼리는 선이 없다. */
export function roadEdges(map: readonly string[], width = ROAD_EDGE_WIDTH): EdgeRect[] {
  const out: EdgeRect[] = [];
  map.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === "#") return;
      for (const [dx, dy] of SIDES) {
        if (map[y + dy]?.[x + dx] !== "#") continue;
        const horizontal = dy !== 0;
        out.push({
          x: x + (horizontal ? 0 : dx * (0.5 - width / 2)),
          z: y + (horizontal ? dy * (0.5 - width / 2) : 0),
          w: horizontal ? 1 : width,
          d: horizontal ? width : 1,
        });
      }
    });
  });
  return out;
}
