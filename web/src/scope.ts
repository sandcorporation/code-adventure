// 학생 글에서 커서 자리에 보이는 선언 이름을 찾는다. 파서 없이 토큰만 훑는다(순수 함수, DOM 없음).
// 중괄호 깊이로 클래스·메서드·블록 범위를 잡고, 지역 변수는 선언한 줄 뒤부터 그 범위가 닫힐 때까지만 보인다.

export type DeclKind = "variable" | "param" | "field" | "method" | "class";

export interface Decl {
  name: string;
  kind: DeclKind;
  /** 변수·매개변수·필드의 형(`int[]`, `List<Enemy>`). 메서드는 돌려주는 형 */
  type: string;
  /** 메서드의 매개변수 글(`int n, int m`). 메서드만 */
  params?: string;
  /** 이름이 끝나는 글 위치 */
  end: number;
}

export interface Frame {
  kind: "file" | "class" | "method" | "block";
  /** class 일 때 이름 */
  name?: string;
  /** `{` 위치(file 은 -1) */
  start: number;
  /** 짝이 되는 `}` 위치, 안 닫혔으면 글 끝 */
  end: number;
  parent: Frame | null;
  children: Frame[];
  decls: Decl[];
}

interface Tok {
  text: string;
  start: number;
  end: number;
  word: boolean;
}

const MODIFIERS = new Set([
  "public", "private", "protected", "static", "final", "abstract", "synchronized", "native",
  "transient", "volatile", "strictfp", "default", "sealed", "non-sealed",
]);
// 이름 앞에 와도 형이 아닌 낱말
const NOT_TYPE = new Set([
  ...MODIFIERS, "return", "new", "else", "case", "throw", "throws", "instanceof", "import", "package",
  "extends", "implements", "assert", "do", "break", "continue", "goto", "yield", "this", "super", "null",
  "true", "false", "if", "for", "while", "switch", "try", "catch", "finally",
]);
const CLASS_WORDS = new Set(["class", "interface", "enum", "record"]);
const AFTER_DECL = new Set(["=", ";", ",", ":", ")"]);

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
    } else if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (c === "/" && src[i + 1] === "*") {
      const e = src.indexOf("*/", i + 2);
      i = e < 0 ? src.length : e + 2;
    } else if (c === '"' || c === "'") {
      const s = i;
      for (i++; i < src.length && src[i] !== c && src[i] !== "\n"; i++) if (src[i] === "\\") i++;
      i = Math.min(i + 1, src.length);
      out.push({ text: c, start: s, end: i, word: false });
    } else if (/[A-Za-z_$]/.test(c)) {
      const s = i;
      while (i < src.length && /[\w$]/.test(src[i])) i++;
      out.push({ text: src.slice(s, i), start: s, end: i, word: true });
    } else if (/[0-9]/.test(c)) {
      const s = i;
      while (i < src.length && /[\w.]/.test(src[i])) i++;
      out.push({ text: "0", start: s, end: i, word: false });
    } else if (c === "-" && src[i + 1] === ">") {
      out.push({ text: "->", start: i, end: i + 2, word: false });
      i += 2;
    } else {
      out.push({ text: c, start: i, end: i + 1, word: false });
      i++;
    }
  }
  return out;
}

/** 이름 앞의 형(`int`, `Foo`, `List<Enemy>`, `int[]`)을 거슬러 읽는다. 형이 아니면 null. */
function typeBefore(toks: Tok[], nameIdx: number, src: string): { type: string; from: number } | null {
  let i = nameIdx - 1;
  if (i < 0) return null;
  let t = toks[i];
  // 배열 `[]`
  while (t && t.text === "]" && toks[i - 1]?.text === "[") {
    i -= 2;
    t = toks[i];
  }
  if (t && t.text === ">") {
    // 제네릭: 짝이 되는 `<` 까지 이름·`,`·`.`·`?`·`<`·`>`·`[`·`]` 만 있어야 한다(`a > b` 비교와 구별)
    let depth = 0;
    let j = i;
    for (; j >= 0; j--) {
      const x = toks[j];
      if (x.text === ">") depth++;
      else if (x.text === "<") {
        depth--;
        if (depth === 0) break;
      } else if (!(x.word || x.text === "," || x.text === "." || x.text === "?" || x.text === "[" || x.text === "]")) return null;
    }
    if (j < 1 || depth !== 0) return null;
    t = toks[j - 1];
    if (!t.word || NOT_TYPE.has(t.text) || !/^[A-Z]/.test(t.text)) return null;
    i = j - 1;
  } else if (!t || !t.word || NOT_TYPE.has(t.text)) {
    return null;
  }
  // 점으로 이어진 이름(`java.util.List`)
  while (toks[i - 1]?.text === "." && toks[i - 2]?.word) i -= 2;
  if (toks[i - 1]?.text === "." || toks[i - 1]?.text === "@") return null;
  const from = toks[i].start;
  return { type: src.slice(from, toks[nameIdx - 1].end).replace(/\s+/g, ""), from };
}

/** 파일 전체 글에서 범위 나무를 만든다. 맨 위 틀은 kind `file`. */
export function scan(src: string): Frame {
  const toks = tokenize(src);
  const root: Frame = { kind: "file", start: -1, end: src.length, parent: null, children: [], decls: [] };
  let cur = root;
  let parenDepth = 0;
  let sawClass: string | null = null; // class 키워드 뒤 이름
  let pendingHeader: Decl[] = []; // for·catch·메서드 괄호 안 선언 → 다음 `{` 범위
  let methodDecl: Decl | null = null;
  let methodHeader = false; // 이번 머리글이 메서드(클래스 안 `형 이름(...)`)인가
  let headerDepth = -1; // 머리글 괄호의 깊이(-1 이면 없음)
  let declListDepth = -1; // `int a, b` 이어지는 선언자의 괄호 깊이
  let declListType = "";
  let lastCloseParen = -2;
  let annotation = false;

  const add = (d: Decl, into: Frame) => into.decls.push(d);

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (annotation) {
      annotation = false;
      if (t.word) continue;
    }
    if (t.text === "@") {
      annotation = true;
      continue;
    }
    if (t.text === "(") {
      parenDepth++;
      const prev = toks[i - 1];
      if (parenDepth === 1 && prev?.word && (prev.text === "for" || prev.text === "catch")) {
        headerDepth = 0;
        pendingHeader = [];
        methodDecl = null;
      } else if (parenDepth === 1 && (cur.kind === "class" || cur.kind === "file") && prev?.word && !NOT_TYPE.has(prev.text)) {
        // 메서드 머리글: `형 이름(`
        const ty = typeBefore(toks, i - 1, src);
        if (ty) {
          const m: Decl = { name: prev.text, kind: "method", type: ty.type, params: "", end: prev.end };
          methodDecl = m;
          methodHeader = true;
          add(m, cur);
          headerDepth = 0;
          pendingHeader = [];
        }
      }
      continue;
    }
    if (t.text === ")") {
      if (parenDepth > 0) parenDepth--;
      if (parenDepth === 0 && headerDepth === 0) {
        headerDepth = -1;
        lastCloseParen = i;
        if (methodDecl) {
          const open = toks.findIndex((x, k) => k < i && x.text === "(" && x.start > methodDecl!.end - 1);
          if (open >= 0) methodDecl.params = src.slice(toks[open].end, t.start).trim();
          methodDecl = null;
        }
      }
      continue;
    }
    if (t.text === "{") {
      let frame: Frame;
      const base = { start: t.start, end: src.length, parent: cur, children: [], decls: [] as Decl[] };
      if (sawClass) frame = { kind: "class", name: sawClass, ...base };
      else if (methodHeader) frame = { kind: "method", ...base };
      else frame = { kind: "block", ...base };
      cur.children.push(frame);
      // `) {` 또는 `) throws X {` — 머리글 괄호 안 선언은 이 범위 것
      const between = lastCloseParen >= 0 ? toks.slice(lastCloseParen + 1, i) : null;
      if (between && between.every((x) => x.word || x.text === ",")) for (const d of pendingHeader) add(d, frame);
      pendingHeader = [];
      cur = frame;
      methodHeader = false;
      sawClass = null;
      declListDepth = -1;
      lastCloseParen = -2;
      continue;
    }
    if (t.text === "}") {
      if (cur.parent) {
        cur.end = t.start;
        cur = cur.parent;
      }
      methodHeader = false;
      sawClass = null;
      declListDepth = -1;
      pendingHeader = [];
      continue;
    }
    if (t.text === ";") {
      if (parenDepth === 0) {
        methodHeader = false;
        sawClass = null;
        pendingHeader = [];
        methodDecl = null;
        declListDepth = -1;
        lastCloseParen = -2;
      }
      continue;
    }
    if (!t.word) continue;

    // class Foo / interface Foo / enum Foo / record Foo
    if (CLASS_WORDS.has(t.text) && toks[i - 1]?.text !== "." && toks[i + 1]?.word) {
      sawClass = toks[i + 1].text;
      add({ name: sawClass, kind: "class", type: sawClass, end: toks[i + 1].end }, cur);
      i++;
      continue;
    }

    // 선언: `형 이름` 뒤에 = ; , : ) 중 하나. `int a, b` 의 b 도 잡는다.
    const next = toks[i + 1];
    if (NOT_TYPE.has(t.text) || !next || !AFTER_DECL.has(next.text)) continue;
    if (next.text === ")" && parenDepth === 0) continue;
    let type: string | null = null;
    const ty = typeBefore(toks, i, src);
    if (ty) type = ty.type;
    else if (declListDepth === parenDepth && toks[i - 1]?.text === ",") type = declListType;
    if (type === null) continue;
    // `a, b` 에서 b 가 두 번째 선언자이려면 `,` 앞이 선언 줄이어야 한다(위 declListDepth)
    const inHeader = headerDepth === 0 && parenDepth >= 1;
    const kind: DeclKind = inHeader ? "param" : cur.kind === "class" || cur.kind === "file" ? "field" : "variable";
    const d: Decl = { name: t.text, kind, type, end: t.end };
    if (inHeader) pendingHeader.push(d);
    else add(d, cur);
    if (next.text === "=" || next.text === ",") {
      declListDepth = parenDepth;
      declListType = type;
    } else {
      declListDepth = -1;
    }
  }
  return root;
}

/** 커서(글 위치 `at`)를 품은 가장 안쪽 범위 */
export function innermost(root: Frame, at: number): Frame {
  let f = root;
  for (;;) {
    const next = f.children.find((c) => c.start < at && at <= c.end);
    if (!next) return f;
    f = next;
  }
}
