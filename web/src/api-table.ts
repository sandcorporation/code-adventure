// 자동완성이 읽는 학생 API 표. 정본은 엔진의 student-api.json(docs/student-api.md) 하나이고, 읽는 자리는 readApiTable() 한 곳이다.
import table from "../../engine/src/main/resources/kr/sandcorp/dungeon/student-api.json" with { type: "json" };

export interface ApiEntry {
  /** 단계 데이터 `api`·`newApi` 에 적는 이름. 멤버는 `hero.step`, 키워드는 `for` */
  id: string;
  /** `.` 뒤 목록에 보일 줄이면 `.` 앞 이름(`hero`·`Direction`). 키워드·형·이벤트는 없음 */
  owner?: string;
  /** 목록에 보이는 글(이름과 매개변수: `step(int n)`) */
  label: string;
  detail: string;
  /** 고르면 들어가는 글. `▮` 는 커서 자리(하나) */
  snippet: string;
  /** `true` 면 owner 형이 열려 있을 때 api 에 따로 안 적어도 열린다 */
  free?: boolean;
}

interface RawEntry {
  id: string;
  kind: string;
  owner?: string;
  label: string;
  detail: string;
  snippet: string | null;
  free?: boolean;
}

/** `.` 으로 부르는 것(메서드·enum 상수)만 owner 를 갖는다. 이벤트·구현할 메서드는 낱말로 고른다. */
const MEMBER_KINDS = new Set(["method", "constant"]);

// snippet 이 없는 줄(변수·연산자 같은 문법)은 목록에 안 보인다.
const ENTRIES: ApiEntry[] = (table.entries as RawEntry[])
  .filter((e): e is RawEntry & { snippet: string } => e.snippet !== null)
  .map((e) => ({
    id: e.id,
    owner: MEMBER_KINDS.has(e.kind) ? e.owner : undefined,
    label: e.label,
    detail: e.detail,
    snippet: e.snippet,
    free: e.free,
  }));

export function readApiTable(): ApiEntry[] {
  return ENTRIES;
}

/**
 * 학생이 `.` 으로 부르는 메서드(`hero.step`)가 받는 값의 개수들(겹쳐 정의한 것마다 하나, 오름차순). 표에 없는 이름이면 null.
 * 컴파일 안내 문장이 「step 에는 값을 하나만 넣거나 비워 둬요」를 이 표에서 읽는다(손으로 따로 적지 않는다).
 */
export function argCountsOf(owner: string, method: string): number[] | null {
  const counts = new Set<number>();
  for (const e of table.entries as Array<{ id: string; kind: string; params?: unknown[] }>) {
    if (e.kind === "method" && e.id === `${owner}.${method}`) counts.add(e.params?.length ?? 0);
  }
  return counts.size ? [...counts].sort((a, b) => a - b) : null;
}

/**
 * 학생이 `Direction.LEFT` 꼴로 쓰는 값 목록(표의 constant 항목, 표 차례). owner 에 상수가 없으면 null.
 * 컴파일 안내 문장이 「Direction 에는 LEFT·RIGHT 만 있어요」를 이 표에서 읽는다(손으로 따로 적지 않는다).
 */
export function constantsOf(owner: string): string[] | null {
  const names = (table.entries as Array<{ id: string; kind: string; owner?: string; label: string }>).filter((e) => e.kind === "constant" && e.owner === owner).map((e) => e.label);
  return names.length ? names : null;
}
