// 자동완성이 읽는 학생 API 표. 읽는 자리는 readApiTable() 한 곳이다.
// 임시: 엔진 Hero 클래스의 공개 메서드와 뼈대 항목을 손으로 옮겼다. 학생 API 표(#6)가 생기면 이 함수만 그 표를 읽게 바꾼다.

export interface ApiEntry {
  /** 단계 데이터 `api`·`newApi` 에 적는 이름. 멤버는 `hero.step`, 키워드는 `for` */
  id: string;
  /** `.` 앞 이름(멤버일 때). 키워드는 없음 */
  owner?: string;
  /** 목록에 보이는 글(이름과 매개변수: `step(int n)`) */
  label: string;
  detail: string;
  /** 고르면 들어가는 글. `▮` 는 커서 자리(하나) */
  snippet: string;
}

const TEMP_TABLE: ApiEntry[] = [
  // 인자를 받는 멤버는 괄호 안(▮)에 커서가 선다. 설명 줄에 매개변수 이름과 뜻을 둔다.
  { id: "hero.step", owner: "hero", label: "step(int n)", detail: "n칸 앞으로", snippet: "step(▮);" },
  { id: "hero.turn", owner: "hero", label: "turn(Direction d)", detail: "d 쪽으로 돈다 (Direction.LEFT·RIGHT)", snippet: "turn(▮);" },
  { id: "hero.turnLeft", owner: "hero", label: "turnLeft()", detail: "왼쪽으로 돈다", snippet: "turnLeft();▮" },
  { id: "hero.turnRight", owner: "hero", label: "turnRight()", detail: "오른쪽으로 돈다", snippet: "turnRight();▮" },
  { id: "hero.rest", owner: "hero", label: "rest()", detail: "제자리에서 한 턴 쉰다 (rest(1) 과 같다)", snippet: "rest();▮" },
  { id: "hero.rest", owner: "hero", label: "rest(int n)", detail: "제자리에서 n턴 쉰다 (n: 쉬는 턴 수)", snippet: "rest(▮);" },
  { id: "for", label: "for", detail: "정해진 횟수만큼 반복", snippet: "for (int i = 0; i < ▮; i++) { }" },
  { id: "while", label: "while", detail: "조건이 참인 동안 반복", snippet: "while (▮) { }" },
  { id: "if", label: "if", detail: "조건이 참이면 실행", snippet: "if (▮) { }" },
];

export function readApiTable(): ApiEntry[] {
  return TEMP_TABLE;
}
