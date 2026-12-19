/**
 * 정적 판(바닥·벽)의 삼각형 상한, 합친 메시 하나(바닥은 색마다 하나) 기준.
 * 소프트웨어 GL 에서 29×17 판이 30fps 를 지키도록 재서 정했다(`scripts/render-bench`): 이보다 큰 판에서만 모양을 깎고,
 * 작은 판은 모형 그대로 그린다. 값을 올리기 전에 측정기로 29×17 fps 를 다시 잰다.
 */
export const FLOOR_TRIANGLES = 10_000;
export const WALL_TRIANGLES = 40_000;

/** 화면 픽셀 비 상한. 2배 화면(레티나)에서 4배 픽셀을 채우던 것을 2.25배로 줄인다 — 29×17·소프트웨어 GL 22→31fps. */
export const MAX_PIXEL_RATIO = 1.5;

/**
 * 편집기를 접어 판이 화면 폭을 다 쓸 때 소프트웨어 GL 이 채울 픽셀 수 상한. 접은 판은 화면의 더 넓은 몫을 덮어(위에서 보기)
 * 같은 픽셀이면 접기 전보다 느려서, 29×17·소프트웨어 GL 에서 접기 전과 같은 속도(평균 20fps대)가 되게 재서 정했다.
 * GPU 로 그리는 기계에는 걸지 않는다. 값을 바꾸기 전에 측정기로 29×17 재생 fps 를 다시 잰다.
 */
export const FOLDED_SOFTWARE_PIXELS = 300_000;

/** 캔버스의 픽셀 비: 화면 비 `dpr` 을 `MAX_PIXEL_RATIO` 로 자르고, 접은 채 소프트웨어 GL 이면 채울 픽셀 수 상한에 맞춰 더 낮춘다. */
export function pixelRatioFor(dpr: number, width: number, height: number, folded: boolean, software: boolean): number {
  const ratio = Math.min(dpr, MAX_PIXEL_RATIO);
  if (!folded || !software) return ratio;
  return Math.min(ratio, Math.sqrt(FOLDED_SOFTWARE_PIXELS / Math.max(1, width * height)));
}
