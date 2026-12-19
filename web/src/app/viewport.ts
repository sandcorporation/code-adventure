// 이 앱은 키보드로 PC 에서 푼다. 폭이 모자라거나 터치만 되는 기기에서는 게임 대신 안내 한 화면을 보인다.

/** 이 폭(CSS px) 미만이면 안내 화면. */
export const MIN_DESKTOP_WIDTH = 900;

/** 터치 전용 기기: 주 입력이 손가락이고 올려 볼(hover) 수 없다. */
export const TOUCH_ONLY_QUERY = "(pointer: coarse) and (hover: none)";

/** 폭이 넓고 터치 전용이 아니어야 게임 화면을 쓴다. */
export function needsDesktop(width: number, touchOnly: boolean): boolean {
  return width < MIN_DESKTOP_WIDTH || touchOnly;
}

/** 지금 브라우저가 PC 안내를 보여야 하는가. */
export function currentNeedsDesktop(): boolean {
  return needsDesktop(window.innerWidth, window.matchMedia(TOUCH_ONLY_QUERY).matches);
}
