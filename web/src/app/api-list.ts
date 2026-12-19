// 「쓸 수 있는 명령」 목록. 이름마다 모양(매개변수)을 모두 보여서 힌트 뼈대(`hero.rest(▮)`)와 같은 모양으로 읽히게 한다(#126).
import { readApiTable } from "../api-table.ts";

export interface ApiItem {
  /** 단계 데이터 `api` 의 이름(`hero.step`) */
  id: string;
  /** 화면 글: 소유자.이름(매개변수) — `hero.step(int n)` */
  text: string;
  /** 이 단계에서 새로 열린 것 */
  fresh: boolean;
}

export function apiItems(open: readonly string[], newApi: readonly string[]): ApiItem[] {
  const openSet = new Set(open);
  const fresh = new Set(newApi);
  const out: ApiItem[] = [];
  for (const e of readApiTable()) {
    if (!openSet.has(e.id) || e.free) continue;
    const text = e.owner ? `${e.owner}.${e.label}` : e.label;
    if (out.some((o) => o.text === text)) continue;
    out.push({ id: e.id, text, fresh: fresh.has(e.id) });
  }
  return out;
}
