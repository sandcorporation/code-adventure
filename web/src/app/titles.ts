// 브라우저 탭·기록에 보이는 문서 제목: 화면마다 다르게, 제품 이름은 뒤에 붙인다. 순수 함수.
import { levelLabel } from "./levels.ts";
import type { Route } from "./router.ts";

/** `단계 지도 · <이름>` 꼴. 단계 화면은 `1-1 첫 걸음 · <이름>`, 처음 화면은 이름만. */
export function documentTitle(route: Route, brand: string, levelTitle?: string): string {
  switch (route.name) {
    case "map":
      return `단계 지도 · ${brand}`;
    case "level":
      return `${[levelLabel(route.id), levelTitle].filter(Boolean).join(" ")} · ${brand}`;
    case "login":
      return `로그인 · ${brand}`;
    case "class":
      return `반 진도 · ${brand}`;
    case "story":
      return `이야기 · ${brand}`;
    default:
      return brand;
  }
}
