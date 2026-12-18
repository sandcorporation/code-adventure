import { readApiTable, type ApiEntry } from "./api-table";

export interface Candidate {
  entry: ApiEntry;
  isNew: boolean;
}

export interface Completion {
  /** 대체할 글 시작(커서 앞 접두어 시작) */
  from: number;
  candidates: Candidate[];
}

/** 이름만(매개변수 뺀 앞부분) */
function nameOf(e: ApiEntry): string {
  const i = e.label.indexOf("(");
  return i < 0 ? e.label : e.label.slice(0, i);
}

const MEMBER = /([A-Za-z_]\w*)\.(\w*)$/;
const WORD = /(?:^|[^.\w])([A-Za-z_]\w*)$/;

/**
 * 커서 앞 글을 보고 자동완성 후보를 낸다.
 * `hero.` 뒤면 그 이름의 멤버, 그 밖에는 낱말 접두어(1글자 이상)에 맞는 열린 키워드.
 * `open` 은 단계에서 열린 항목 id, `fresh` 는 그중 새로 열린 것(✨).
 */
export function complete(before: string, open: string[], fresh: string[]): Completion | null {
  // 단계에서 열린 항목 + 형이 열려 있으면 따라 열리는 항목(Direction.LEFT 같은 상수)
  const table = readApiTable().filter((e) => open.includes(e.id) || (e.free === true && e.owner !== undefined && open.includes(e.owner)));
  const m = MEMBER.exec(before);
  let from: number;
  let list: ApiEntry[];
  if (m) {
    const prefix = m[2];
    from = before.length - prefix.length;
    list = table.filter((e) => e.owner === m[1] && nameOf(e).startsWith(prefix));
  } else {
    const w = WORD.exec(before);
    if (!w) return null;
    const prefix = w[1];
    from = before.length - prefix.length;
    list = table.filter((e) => !e.owner && nameOf(e).startsWith(prefix) && nameOf(e) !== prefix);
  }
  if (list.length === 0) return null;
  // 새로 열린 항목을 위로
  const candidates = list
    .map((entry) => ({ entry, isNew: fresh.includes(entry.id) }))
    .sort((a, b) => Number(b.isNew) - Number(a.isNew));
  return { from, candidates };
}

/** 뼈대 글에서 ▮ 를 빼고 커서 위치를 돌려준다. */
export function expandSnippet(snippet: string): { text: string; caret: number } {
  const i = snippet.indexOf("▮");
  if (i < 0) return { text: snippet, caret: snippet.length };
  return { text: snippet.slice(0, i) + snippet.slice(i + 1), caret: i };
}
