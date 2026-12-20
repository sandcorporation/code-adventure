import * as THREE from "three";

/** 판을 내려다보는 방향(판 가운데에서 카메라로): 위 0.9 · 뒤 0.85. */
const VIEW = new THREE.Vector3(0, 0.9, 0.85).normalize();
/** 편집기를 접고 판을 화면 폭 전부로 볼 때의 더 가파른 방향: 위 1.0 · 뒤 0.45. */
const VIEW_TOP = new THREE.Vector3(0, 1.0, 0.45).normalize();
/** 판 위로 솟는 것(출구 계단·캐릭터·벽)의 높이, 칸 단위. 이 높이까지 화면에 담는다. */
const TOP = 1.1;
/** 화면 가장자리에서 남기는 여백(−1..1 정규화 좌표). 위·아래는 칩과 되감기 줄이 있어 더 둔다. */
const MARGIN_X = 0.96;
const MARGIN_Y = 0.88;
/** 아주 작은 판이 화면을 꽉 채우지 않도록 카메라가 판에서 떨어지는 가장 짧은 거리. */
const MIN_DISTANCE = 6;

/** 판(cols×rows 칸, 칸 (x, y) 가 장면의 (x, z))의 여덟 모서리. */
function boardCorners(cols: number, rows: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const x of [-0.5, cols - 0.5]) for (const z of [-0.5, rows - 0.5]) for (const y of [0, TOP]) out.push(new THREE.Vector3(x, y, z));
  return out;
}

/** 카메라를 지금 위치에서 판 모서리가 모두 화면 안에 드는지. `yScale`(0~1)은 아래를 비웠을 때 판이 쓸 수 있는 세로 몫이다(#215 1). */
export function boardFits(camera: THREE.PerspectiveCamera, cols: number, rows: number, yScale = 1): boolean {
  camera.updateMatrixWorld(true);
  return boardCorners(cols, rows).every((c) => {
    const p = c.clone().project(camera);
    // p.z > 1 은 카메라 뒤(또는 먼 평면 밖)다
    return Math.abs(p.x) <= MARGIN_X && Math.abs(p.y) <= MARGIN_Y * yScale && p.z < 1;
  });
}

/** 보는 방향: `mix` 0 은 기본(비스듬히), 1 은 위에서 보기. 사이는 섞는다. */
export function viewAt(mix: number): THREE.Vector3 {
  return VIEW.clone().lerp(VIEW_TOP, Math.max(0, Math.min(1, mix))).normalize();
}

/** 판 가운데에서 `dist` 만큼, `mix` 방향으로 물러나 판 가운데를 보게 카메라를 둔다. */
export function placeCamera(camera: THREE.PerspectiveCamera, cols: number, rows: number, dist: number, mix = 0): void {
  const center = new THREE.Vector3((cols - 1) / 2, 0, (rows - 1) / 2);
  camera.position.copy(center).addScaledVector(viewAt(mix), dist);
  camera.lookAt(center);
}

/**
 * `mix` 방향에서 판 전체(벽 높이 포함)가 화면 비율에 맞게 들어오는 가장 가까운 거리(가장 짧은 거리 규칙 포함).
 * `camera.aspect` 가 이미 화면 비율이어야 한다.
 */
export function fitDistance(camera: THREE.PerspectiveCamera, cols: number, rows: number, mix = 0, yScale = 1): number {
  let lo = 0.5;
  let hi = 150;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    placeCamera(camera, cols, rows, mid, mix);
    if (boardFits(camera, cols, rows, yScale)) hi = mid;
    else lo = mid;
  }
  return Math.max(MIN_DISTANCE, hi);
}

/**
 * 카메라를 판 가운데를 보는 같은 비스듬한 방향에 두고, 판 전체(벽 높이 포함)가 화면 비율에 맞게 들어오는
 * 가장 가까운 거리로 물린다. 가로로 넓은 판은 가로가, 세로로 긴 판은 세로가 거리를 정한다.
 * `camera.aspect` 가 이미 화면 비율이어야 한다(창 크기가 바뀔 때마다 다시 부른다).
 */
export function fitCamera(camera: THREE.PerspectiveCamera, cols: number, rows: number, mix = 0): void {
  placeCamera(camera, cols, rows, fitDistance(camera, cols, rows, mix), mix);
}
