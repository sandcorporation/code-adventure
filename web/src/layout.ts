// 단계 데이터의 「보이는 범위」(visible)대로 편집기가 보여 줄 글과 고칠 수 있는 구간을 정한다.
// 순수 함수만 둔다(DOM 없음). 숨은 머리(import·클래스 머리)의 정본은 엔진의 student-source.json 하나이고 엔진 StudentSource 도 같은 JSON 을 읽는다.
import source from "../../engine/src/main/resources/kr/sandcorp/dungeon/student-source.json" with { type: "json" };

export type Visible = "run" | "method" | "class" | "file";

export interface Range {
  start: number;
  end: number;
}

export interface Layout {
  /** 전체 파일 글 */
  full: string;
  /** 편집기에 보이는 글 조각(full 안의 구간) */
  shown: Range;
  /** 고칠 수 있는 구간(full 좌표, shown 안쪽) */
  editable: Range[];
}

/** 문자열·문자·주석을 건너뛰며 `open` 위치의 `{` 에 짝이 되는 `}` 위치를 찾는다. 없으면 -1. */
export function matchBrace(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (c === "/" && src[i + 1] === "*") {
      const e = src.indexOf("*/", i + 2);
      if (e < 0) return -1;
      i = e + 1;
    } else if (c === '"' || c === "'") {
      for (i++; i < src.length && src[i] !== c; i++) if (src[i] === "\\") i++;
    } else if (c === "{") {
      depth++;
    } else if (c === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

const CLASS_HEADER = /\bclass\s+\w+[^{]*\{/;
const RUN_HEADER = /(?:@Override\s*)?public\s+void\s+run\s*\(\s*\)\s*\{/;

function lineStart(src: string, i: number): number {
  return src.lastIndexOf("\n", i - 1) + 1;
}

/** a..b 가 걸친 줄 전체(끝 줄바꿈 포함)를 잠글 구간으로 만든다. */
function lockLines(src: string, a: number, b: number): Range {
  return { start: lineStart(src, a), end: Math.min(lineEnd(src, b) + 1, src.length) };
}

function lineEnd(src: string, i: number): number {
  const e = src.indexOf("\n", i);
  return e < 0 ? src.length : e;
}

/** 숨은 머리의 `import a.b.*;\n` 줄들. */
export function sourceHeader(): string {
  return source.imports.map((i) => `import ${i};\n`).join("");
}

/** `run()` 앞에만 `@Override` 를 붙인다(보조 메서드에 붙으면 컴파일이 안 된다). 이미 붙어 있으면 하나 더 붙이지 않는다. */
function withRunOverride(code: string): string {
  const m = /^public\s+void\s+run\s*\(/m.exec(code);
  if (!m || code.slice(0, m.index).trimEnd().endsWith("@Override")) return code;
  return code.slice(0, m.index) + "@Override\n" + code.slice(m.index);
}

/** 단계의 startCode 로 학생 파일 전체 글을 만든다. startCode 가 클래스·파일이면 그대로, 멤버뿐이면 틀을 씌운다. */
export function buildSource(startCode: string): string {
  if (CLASS_HEADER.test(startCode)) return startCode;
  const body = withRunOverride(startCode)
    .split("\n")
    .map((l) => (l ? "    " + l : l))
    .join("\n");
  return `${sourceHeader()}\npublic class ${source.className} extends ${source.superclass} {\n${body}\n}\n`;
}

/**
 * 편집기에 보이는 글(`shown`)을 숨은 앞뒤 틀과 붙여 학생 파일 전체 글을 만든다.
 * 보이는 글이 줄바꿈 없이 끝나면(run·method 단계에서 글을 통째로 덮어쓰거나 마지막 줄을 `// 메모` 로 끝낸 경우) 뒤 틀의 `}` 가 그 줄 끝에 붙어,
 * 마지막 줄의 `//` 가 닫는 괄호를 주석으로 삼킨다(#210 4). 뒤 틀이 줄바꿈으로 시작하지 않으면 줄바꿈을 하나 끼워 틀이 늘 제 줄에 서게 한다.
 * 끼운 줄바꿈은 보이는 글 끝 뒤에 있어 편집기 줄 번호·보이는 구간(`prefix.length` 부터 `shown.length` 만큼)은 그대로다.
 */
export function joinSource(prefix: string, shown: string, suffix: string): string {
  const seam = suffix !== "" && shown !== "" && !shown.endsWith("\n") && !suffix.startsWith("\n") ? "\n" : "";
  return prefix + shown + seam + suffix;
}

export function computeLayout(full: string, visible: Visible): Layout {
  const cls = CLASS_HEADER.exec(full);
  const run = RUN_HEADER.exec(full);
  const whole: Layout = { full, shown: { start: 0, end: full.length }, editable: [{ start: 0, end: full.length }] };
  if (!cls || !run) return whole;

  const clsOpen = cls.index + cls[0].length - 1;
  const clsClose = matchBrace(full, clsOpen);
  const runOpen = run.index + run[0].length - 1;
  const runClose = matchBrace(full, runOpen);
  if (clsClose < 0 || runClose < 0) return whole;

  if (visible === "run") {
    // `{` 줄바꿈 바로 뒤부터 `}` 줄 앞까지(중괄호 줄은 보이지 않는다)
    const nl = /^[ \t]*\n/.exec(full.slice(runOpen + 1));
    const start = nl ? runOpen + 1 + nl[0].length : runOpen + 1;
    const end = /^[ \t]*$/.test(full.slice(lineStart(full, runClose), runClose)) ? lineStart(full, runClose) : runClose;
    const r = { start, end: Math.max(start, end) };
    return { full, shown: r, editable: [r] };
  }

  // 클래스 머리·run 머리 같은 잠글 줄들을 빼고 남는 구간을 고칠 수 있다.
  const locks: Range[] = [];
  let shown: Range;
  if (visible === "method") {
    shown = { start: lineEnd(full, clsOpen) + 1, end: lineStart(full, clsClose) };
    locks.push(lockLines(full, run.index, runOpen));
  } else if (visible === "class") {
    shown = { start: lineStart(full, cls.index), end: lineEnd(full, clsClose) };
    locks.push(lockLines(full, cls.index, clsOpen));
    locks.push({ start: lineStart(full, clsClose), end: shown.end });
    locks.push(lockLines(full, run.index, runOpen));
  } else {
    shown = { start: 0, end: full.length };
    // 숨은 머리의 import 줄(과 Adventure 하나만 가져오는 줄)은 잠근다.
    const imports = [...source.imports, "kr.sandcorp.dungeon.Adventure"].map((i) => i.replace(/[.*]/g, "\\$&"));
    const imp = new RegExp(`^import\\s+(?:${imports.join("|")});[ \\t]*$`, "gm");
    for (const m of full.matchAll(imp)) locks.push(lockLines(full, m.index, m.index));
    locks.push(lockLines(full, cls.index, clsOpen));
    locks.push(lockLines(full, run.index, runOpen));
  }
  return { full, shown, editable: subtract(shown, locks) };
}

function subtract(range: Range, locks: Range[]): Range[] {
  const sorted = locks
    .filter((l) => l.end > range.start && l.start < range.end)
    .sort((a, b) => a.start - b.start);
  const out: Range[] = [];
  let cur = range.start;
  for (const l of sorted) {
    if (l.start > cur) out.push({ start: cur, end: l.start });
    cur = Math.max(cur, l.end);
  }
  if (cur <= range.end) out.push({ start: cur, end: range.end });
  return out;
}

/** 글 구간 [p, p+del) 을 바꾸는 일이 한 편집 구간 안에서만 일어나는가. */
export function canEdit(editable: Range[], p: number, del: number): boolean {
  return editable.some((r) => r.start <= p && p + del <= r.end);
}

/**
 * 전체 선택(Ctrl/⌘+A)이 고르는 곳(#190). 고칠 수 있는 줄이 있으면 그 줄들만 고른다(잠긴 줄까지 고르면 지우기·덮어쓰기가 통째로 막힌다).
 * 구간이 여럿이면 커서가 든(없으면 커서 뒤 첫, 그것도 없으면 마지막) 구간. 이미 그 구간이 골라져 있으면 한 번 더 눌러 글 전체.
 * 커서가 방금 비운 빈 칸 안이면 아무것도 고르지 않고 그 칸에 머문다(이어 한 번 더 누르면 글 전체).
 * 고칠 수 있는 줄이 없으면 글 전체.
 */
export function selectAllTarget(editable: Range[], start: number, end: number, length: number, again = false): Range {
  const all = { start: 0, end: length };
  // 커서가 비운 칸(길이 0) 안에 있으면 그 칸을 떠나지 않는다: 건너뛰면 다음 칸(run() 본문)이 골라져 지우면 그 본문이 날아가고 커서도 run() 안으로 간다(#209 2).
  // 글 맨 끝의 빈 쓸 자리는 칸으로 치지 않는다(끝에서 누르면 마지막 칸).
  // `again` 은 그렇게 머문 채 바로 한 번 더 누른 것: 그때는 글 전체.
  if (start === end && start < length && editable.some((r) => r.start === r.end && r.start === start)) return again ? all : { start, end };
  const open = editable.filter((r) => r.end > r.start);
  if (open.length === 0) return all;
  const pick = open.find((r) => r.start <= start && start <= r.end) ?? open.find((r) => r.start >= start) ?? open[open.length - 1];
  return pick.start === start && pick.end === end ? all : pick;
}

/**
 * Ctrl/⌘+A 가 고르는 「칸」들(#194 5): 고칠 수 있는 구간에서 run() 을 닫는 `}` 줄을 뺀 조각들.
 * 클래스·메서드가 보이는 단계(이벤트 메서드를 더하는 9층~)는 run() 의 닫는 `}` 가 고칠 수 있는 구간 안에 있어(그 아래에 메서드를 더하려고) 구간 전체를 골라 지우면 `}` 도 같이 지워졌다.
 * `text` 는 편집기에 보이는 글, `editable` 은 그 글 좌표의 구간. run() 이 안 보이면(run 만 보이는 단계) 구간 그대로.
 */
export function selectCells(text: string, editable: Range[]): Range[] {
  const run = RUN_HEADER.exec(text);
  if (!run) return editable;
  const runOpen = run.index + run[0].length - 1;
  const runClose = matchBrace(text, runOpen);
  if (runClose < 0) return editable;
  const out: Range[] = [];
  const brace = lockLines(text, runClose, runClose);
  for (const r of editable) out.push(...subtract(r, [brace]));
  return out;
}

const METHOD_LINE = /^[ \t]*((?:[\w<>\[\],.?]+[ \t]+)+)\w+[ \t]*\([^)\n]*\)[ \t]*\{[ \t]*$/;
const NOT_METHOD = new Set(["if", "else", "for", "while", "switch", "catch", "do", "try", "synchronized", "return", "new", "throw"]);

/** 메서드 밖 조각(클래스 몸·필드·끝 쓸 자리)에서 칸이 못 되는 줄: 빈 줄, 닫는 `}` 줄, 애너테이션 줄, 블록을 여는 줄(클래스·생성자 머리). */
function isFrameLine(line: string): boolean {
  const t = line.trim();
  return t === "" || /^[};\s]*$/.test(t) || /^@\w+(\(.*\))?$/.test(t) || t.endsWith("{");
}

/** [from, to) 안에서 주석·코드가 있는 줄들을, 머리·닫는 `}` 줄로 끊어 이어진 덩어리마다 한 칸(앞뒤 빈 줄은 뺀다)으로 돌려준다. */
function looseCells(text: string, from: number, to: number): Range[] {
  const out: Range[] = [];
  let cur: Range | null = null;
  for (let at = from; at < to; ) {
    const nl = text.indexOf("\n", at);
    const lineTo = nl < 0 || nl >= to ? to : nl;
    const next = lineTo + 1;
    const line = text.slice(at, lineTo);
    if (line.trim() === "") {
      // 덩어리 속 빈 줄은 덩어리에 딸린다(뒤에 줄이 이어질 때만 끝이 늘어난다)
    } else if (isFrameLine(line)) {
      if (cur) out.push(cur);
      cur = null;
    } else {
      cur = { start: cur ? cur.start : at, end: Math.min(next, to) };
    }
    at = next;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Alt+↑↓ 가 오가는 「고칠 칸」(#203 1): 고칠 수 있는 구간 안의 메서드 본문마다 한 칸, 메서드가 없는 구간(run() 본문 등)은 구간(run() 을 닫는 `}` 줄은 뺀) 하나가 한 칸.
 * 이벤트 메서드를 한 구간에 이어서 두는 9층~ 보스방은 onBlocked 칸·onEnemySeen 칸·run() 칸이 따로 잡힌다. 문서 순서. `text` 는 편집기에 보이는 글.
 * 메서드가 있는 구간에서도 메서드 밖 조각(클래스 몸·필드·끝 쓸 자리 — 머리·닫는 `}`·애너테이션·빈 줄 제외)에 주석·코드가 있으면 그것도 칸이다(#205 1).
 */
export function editCells(text: string, editable: Range[]): Range[] {
  const out: Range[] = [];
  for (const r of selectCells(text, editable)) {
    if (r.end <= r.start) continue;
    const found: Range[] = [];
    const covered: Range[] = [];
    for (let from = r.start; from < r.end; ) {
      const nl = text.indexOf("\n", from);
      const to = nl < 0 || nl > r.end ? r.end : nl;
      const line = text.slice(from, to);
      const m = METHOD_LINE.exec(line);
      let next = to + 1;
      if (m && !NOT_METHOD.has(m[1].trim().split(/\s+/)[0])) {
        const close = matchBrace(text, from + line.lastIndexOf("{"));
        if (close > 0 && close < r.end + 1) {
          const body = to + 1;
          const closeLine = lineStart(text, close);
          if (closeLine > body) found.push({ start: body, end: Math.min(closeLine, r.end) });
          next = lineEnd(text, close) + 1;
          covered.push({ start: from, end: Math.min(next, r.end) });
        }
      }
      from = next;
    }
    if (found.length === 0) {
      // run() 뒤 조각(`}` 로 시작: 클래스를 닫고 아래 클래스를 쓰는 자리)은 머리·닫는 줄을 빼고 주석·코드 덩어리마다 칸이다
      out.push(...(text.slice(r.start, r.end).trimStart().startsWith("}") ? looseCells(text, r.start, r.end) : [r]));
      continue;
    }
    out.push(...found);
    let at = r.start;
    for (const c of covered) {
      if (c.start > at) out.push(...looseCells(text, at, c.start));
      at = Math.max(at, c.end);
    }
    if (at < r.end) out.push(...looseCells(text, at, r.end));
  }
  return out.filter((c) => c.end > c.start).sort((a, b) => a.start - b.start);
}

/** 편집 [p, p+del) → ins 글자 뒤 구간 좌표를 다시 맞춘다. 편집이 들어간 구간은 늘거나 줄고 뒤 구간은 밀린다. */
export function shiftRanges(ranges: Range[], p: number, del: number, ins: number): Range[] {
  const delta = ins - del;
  return ranges.map((r) => {
    if (r.start <= p && p + del <= r.end) return { start: r.start, end: r.end + delta };
    if (r.start >= p + del) return { start: r.start + delta, end: r.end + delta };
    return r;
  });
}

/** 글 앞부분의 `import ...;` 줄을 뺀다(숨은 머리의 import 는 판마다 바뀐다). */
const withoutImports = (s: string): string => s.replace(/^import\s[^\n]*;[ \t]*\n/gm, "");

/**
 * 마지막으로 실행한 내 코드(restored)를 편집기 글로 쓸 수 있으면 돌려준다 — 공백뿐인 제출만 뺀다(그땐 처음 코드).
 * 잠긴 앞뒤(틀)가 지금 단계의 것과 다르면(단계가 고쳐진 뒤) 쓰지 않는다 — 학생이 고칠 수 있는 자리 밖이 달라진 코드를 열어 주면 안 된다.
 * 숨은 머리(import 줄)만 옛것이면(머리 규칙이 바뀐 뒤) 학생이 고친 가운데 구간을 지금 머리에 붙여 되살린다.
 */
export function restoredSource(start: string, visible: Visible, restored: string | undefined): string | null {
  if (!restored || restored === start) return null;
  try {
    const a = computeLayout(start, visible);
    const b = computeLayout(restored, visible);
    const head = start.slice(0, a.shown.start);
    const tail = start.slice(a.shown.end);
    const savedHead = restored.slice(0, b.shown.start);
    // 고칠 수 있는 줄이 공백뿐인 제출은 「내 코드」로 치지 않는다: 되살리면 처음 연 화면의 설명·초안이 지워져 할 일이 안 보인다(#151 1-20). 그 밖의 보존은 그대로.
    if (restored.slice(b.shown.start, b.shown.end).trim() === "" && start.slice(a.shown.start, a.shown.end).trim() !== "") return null;
    // 닫는 중괄호 줄의 들여쓰기가 본문 끝에 딸려 들어온 꼴(마지막 줄의 줄바꿈까지 지우고 새로 친 코드: `hero.step(2);    }`)도 같은 틀이다
    const joined = restored.slice(b.shown.end) !== tail;
    // run 단계는 닫는 중괄호 줄(`    }`)이 본문 끝에 붙은 꼴, method 단계는 클래스 닫는 중괄호 앞에 마지막 줄이 붙은 꼴(`    }}`)이 같은 일이다(#160)
    if (joined && !(restored.endsWith(tail) && (visible === "method" || (visible === "run" && restored.slice(b.shown.end) === tail.trimStart())))) return null;
    if (withoutImports(savedHead) !== withoutImports(head)) return null;
    // 붙은 꼴은 틀 앞에 줄바꿈 하나를 넣어 편집기가 본문 끝 공백 없이 보여 준다(공백만 달라진다)
    if (joined) return head + restored.slice(b.shown.start, restored.length - tail.length).replace(/[ \t]+$/, "") + "\n" + tail;
    return savedHead === head ? restored : head + restored.slice(b.shown.start, b.shown.end) + tail;
  } catch {
    return null;
  }
}
