// 코드 칸의 줄이 고칠 수 있는 줄인지 잠긴 줄인지(순수 함수). 화면 낭독기가 줄마다 이름을 읽을 수 없어서
// 칸 이름·알림 글이 이것으로 「어느 줄이 고칠 수 있는 줄인가」를 말한다(#125).
import type { Range } from "./layout.ts";

export type LineKind = "edit" | "lock";

/** 줄마다 고칠 수 있는지. `text` 는 편집기에 보이는 글, `editable` 은 그 글 기준 구간. */
export function lineKinds(text: string, editable: Range[]): LineKind[] {
  const out: LineKind[] = [];
  let ls = 0;
  for (const line of text.split("\n")) {
    const le = ls + line.length; // 줄 끝(줄바꿈 자리)
    // 너비 0 구간은 줄을 열지 않는다. 글 끝 줄바꿈 뒤의 빈 줄은 앞 구간이 그 줄바꿈까지 덮으면 고칠 수 있다.
    const trailingBlank = ls === text.length && line === "";
    out.push(editable.some((r) => r.end > r.start && r.start <= le && (r.end > ls || (trailingBlank && r.end === ls))) ? "edit" : "lock");
    ls = le + 1;
  }
  return out;
}

/** `3–4줄`, `1–2줄, 5줄`: 이어진 줄 번호를 묶는다. */
function spans(nums: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < nums.length; ) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    parts.push(j > i ? `${nums[i]}–${nums[j]}줄` : `${nums[i]}줄`);
    i = j + 1;
  }
  return parts.join(", ");
}

/** 「고칠 수 있는 줄: 3–4줄 · 잠긴 줄: 1–2줄, 5줄」 */
export function describeLines(kinds: LineKind[]): string {
  const pick = (k: LineKind) => kinds.flatMap((x, i) => (x === k ? [i + 1] : []));
  const edit = pick("edit");
  const lock = pick("lock");
  return [edit.length ? `고칠 수 있는 줄: ${spans(edit)}` : "", lock.length ? `잠긴 줄: ${spans(lock)}` : ""].filter(Boolean).join(" · ");
}

/**
 * 잠긴 줄 때문에 친 글이 버려졌을 때 실행 결과에 붙는 말(#160). 지나가는 알림은 실행 결과와 이어지지 않아서 결과 창이 다시 말한다.
 * `untouched`: 실행 전까지 들어간 입력이 하나도 없다(코드가 처음 그대로).
 */
export function droppedNote(count: number, kinds: LineKind[], untouched: boolean): string {
  if (count <= 0) return "";
  return `잠긴 줄 때문에 친 글이 들어가지 못했어요${untouched ? " · 그래서 코드가 그대로 실행됐어요" : ""} · ${describeLines(kinds)}`;
}
