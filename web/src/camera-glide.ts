// 편집기를 여닫아 판 영역 크기가 바뀔 때 카메라를 여러 프레임에 걸쳐 옮기는 순수 계산.
// 카메라 자세는 둘뿐이다: 판 가운데에서 물러난 거리(dist, 확대)와 보는 방향(mix, 0 비스듬 · 1 위에서).

export interface CamState {
  dist: number;
  mix: number;
}

/** 초당 접근 속도(지수): 0.1초 한 프레임이어도 절반만 옮기고, 소프트웨어 GL 의 느린 프레임에서도 한 프레임에 끝나지 않는다. */
export const GLIDE_RATE = 7;
const DIST_EPS = 0.01;
const MIX_EPS = 0.002;

export function sameState(a: CamState, b: CamState): boolean {
  return Math.abs(a.dist - b.dist) < DIST_EPS && Math.abs(a.mix - b.mix) < MIX_EPS;
}

/** 현재 자세에서 목표 자세로 `dt` 초만큼 한 걸음. 충분히 가까워지면 목표에 붙는다. */
export function glideStep(cur: CamState, target: CamState, dt: number, rate = GLIDE_RATE): CamState {
  const k = 1 - Math.exp(-Math.max(0, dt) * rate);
  const next = { dist: cur.dist + (target.dist - cur.dist) * k, mix: cur.mix + (target.mix - cur.mix) * k };
  return sameState(next, target) ? { ...target } : next;
}

/** 움직임 줄이기 설정이면 바로 옮긴다. */
export function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}
