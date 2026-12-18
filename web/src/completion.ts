import { readApiTable, type ApiEntry } from "./api-table.ts";
import { innermost, scan, type Decl, type DeclKind, type Frame } from "./scope.ts";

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

export interface CompleteOptions {
  /** 보이는 글 앞에 숨은 파일 글(import·클래스 머리) */
  head?: string;
  /** 커서 뒤 글(보이는 나머지 + 숨은 뒷부분) */
  tail?: string;
  /** Ctrl+Space: 접두어 없이도(빈 줄에서도) 지금 쓸 수 있는 이름 전체를 낸다 */
  force?: boolean;
}

const KIND_KO: Record<DeclKind, string> = { variable: "변수", param: "매개변수", field: "필드", method: "메서드", class: "클래스" };

function declEntry(d: Decl): ApiEntry {
  const call = d.kind === "method";
  const noParams = call && !d.params;
  return {
    id: `decl:${d.name}`,
    label: call ? `${d.name}(${d.params ?? ""})` : d.name,
    detail: `${KIND_KO[d.kind]} · ${d.type}`,
    snippet: call ? (noParams ? `${d.name}()▮` : `${d.name}(▮)`) : d.name,
  };
}

/** 커서 자리에 보이는 선언(안쪽 범위 것이 앞). 지역은 커서 앞 선언만, 클래스 멤버는 어디에 있든. */
function visibleDecls(root: Frame, at: number): Decl[] {
  const out: Decl[] = [];
  for (let f: Frame | null = innermost(root, at); f; f = f.parent) {
    const all = f.kind === "class" || f.kind === "file";
    for (const d of f.decls) if (all || d.end < at) out.push(d);
  }
  return out;
}

function classNamed(root: Frame, name: string): Frame | null {
  const stack = [root];
  while (stack.length) {
    const f = stack.pop() as Frame;
    if (f.kind === "class" && f.name === name) return f;
    stack.push(...f.children);
  }
  return null;
}

function enclosingClass(root: Frame, at: number): Frame | null {
  for (let f: Frame | null = innermost(root, at); f; f = f.parent) if (f.kind === "class") return f;
  return null;
}

function classMembers(c: Frame): ApiEntry[] {
  return c.decls.filter((d) => d.kind === "field" || d.kind === "method").map(declEntry);
}

/** 단계가 주는 객체: 열린 항목의 owner 중 이름만의 항목이 없는 것(`hero`) */
function ownerObjects(table: ApiEntry[], fresh: string[]): Candidate[] {
  const named = new Set(table.filter((e) => !e.owner).map(nameOf));
  const owners = new Map<string, boolean>();
  for (const e of table) {
    if (!e.owner || named.has(e.owner)) continue;
    owners.set(e.owner, (owners.get(e.owner) ?? false) || fresh.includes(e.id));
  }
  return [...owners].map(([name, isNew]) => ({
    entry: { id: name, label: name, detail: "단계가 주는 객체", snippet: name },
    isNew,
  }));
}

/**
 * 커서 앞 글을 보고 자동완성 후보를 낸다.
 * `hero.` 뒤면 그 이름의 멤버(학생이 만든 클래스·배열 변수 포함), 그 밖에는 낱말 접두어(1글자 이상, Ctrl+Space 는 0글자)에 맞는
 * 열린 키워드·단계 객체·커서 자리에 보이는 선언 이름.
 * `open` 은 단계에서 열린 항목 id, `fresh` 는 그중 새로 열린 것(✨).
 */
export function complete(before: string, open: string[], fresh: string[], opts: CompleteOptions = {}): Completion | null {
  // 단계에서 열린 항목 + 형이 열려 있으면 따라 열리는 항목(Direction.LEFT 같은 상수)
  const table = readApiTable().filter((e) => open.includes(e.id) || (e.free === true && e.owner !== undefined && open.includes(e.owner)));
  const head = opts.head ?? "";
  const at = head.length + before.length;
  const root = scan(head + before + (opts.tail ?? ""));
  const m = MEMBER.exec(before);
  let from: number;
  let found: Candidate[];
  if (m) {
    const prefix = m[2];
    from = before.length - prefix.length;
    found = memberList(m[1], table, root, at)
      .filter((e) => nameOf(e).startsWith(prefix))
      .map((entry) => ({ entry, isNew: fresh.includes(entry.id) }));
  } else {
    const w = WORD.exec(before);
    if (!w && !opts.force) return null;
    const prefix = w ? w[1] : "";
    from = before.length - prefix.length;
    const keep = (name: string) => name.startsWith(prefix) && name !== prefix;
    const api = table.filter((e) => !e.owner && keep(nameOf(e))).map((entry) => ({ entry, isNew: fresh.includes(entry.id) }));
    const objects = ownerObjects(table, fresh).filter((c) => keep(c.entry.label));
    const seen = new Set([...api, ...objects].map((c) => nameOf(c.entry)));
    const declared: Candidate[] = [];
    for (const d of visibleDecls(root, at)) {
      if (!keep(d.name) || seen.has(d.name)) continue;
      seen.add(d.name);
      declared.push({ entry: declEntry(d), isNew: false });
    }
    found = [...objects, ...declared, ...api];
  }
  if (found.length === 0) return null;
  // 새로 열린 항목을 위로
  const candidates = found.sort((a, b) => Number(b.isNew) - Number(a.isNew));
  return { from, candidates };
}

/** `name.` 뒤에 낼 멤버: 단계 객체·형 → 배열 → this → 선언한 변수의 형 */
function memberList(name: string, table: ApiEntry[], root: Frame, at: number): ApiEntry[] {
  const api = table.filter((e) => e.owner === name);
  if (api.length > 0) return api;
  if (name === "this") {
    const c = enclosingClass(root, at);
    return c ? classMembers(c) : [];
  }
  const d = visibleDecls(root, at).find((x) => x.name === name && x.kind !== "method" && x.kind !== "class");
  if (!d) return [];
  const type = d.type.replace(/<.*>/, "");
  if (type.endsWith("[]")) return [{ id: "array.length", label: "length", detail: "배열 길이 · int", snippet: "length" }];
  const c = classNamed(root, type);
  if (c) return classMembers(c);
  return table.filter((e) => e.owner === type);
}

/** 뼈대 글에서 ▮ 를 빼고 커서 위치를 돌려준다. */
export function expandSnippet(snippet: string): { text: string; caret: number } {
  const i = snippet.indexOf("▮");
  if (i < 0) return { text: snippet, caret: snippet.length };
  return { text: snippet.slice(0, i) + snippet.slice(i + 1), caret: i };
}
