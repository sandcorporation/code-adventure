/**
 * 정적 판(바닥·벽)의 삼각형 상한, 합친 메시 하나(바닥은 색마다 하나) 기준.
 * 소프트웨어 GL 에서 29×17 판이 30fps 를 지키도록 재서 정했다(`scripts/render-bench`): 이보다 큰 판에서만 모양을 깎고,
 * 작은 판은 모형 그대로 그린다. 값을 올리기 전에 측정기로 29×17 fps 를 다시 잰다.
 */
export const FLOOR_TRIANGLES = 10_000;
export const WALL_TRIANGLES = 40_000;

/** 화면 픽셀 비 상한. 2배 화면(레티나)에서 4배 픽셀을 채우던 것을 2.25배로 줄인다 — 29×17·소프트웨어 GL 22→31fps. */
export const MAX_PIXEL_RATIO = 1.5;
