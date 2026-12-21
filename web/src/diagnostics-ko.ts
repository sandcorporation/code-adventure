// 실행기의 컴파일 진단(javac·TeaVM 원문)을 학생이 읽을 쉬운 한국어로 바꾼다. 순수 함수만 둔다(DOM 없음).
// 줄 번호: 실행기 진단은 파일 전체 기준(첫 줄 = 1)이다. 학생 편집기는 보이는 범위(shown)만 보여 주므로
// 감춘 줄을 뺀 줄 번호로 바꾼다. 감춘 줄에서 난 오류는 줄 번호 없이 알린다.

import type { Diagnostic } from "./runner/types.ts";
import type { Range } from "./layout.ts";
import { hasBatchim } from "./app/josa.ts";
import { argCountsOf, constantsOf } from "./api-table.ts";
import { forbiddenClassesOf } from "./runner/forbidden.ts";

export interface FriendlyDiagnostic {
  severity: "error" | "warning";
  /** 편집기 기준 줄(1부터). 보이지 않는 줄이거나 모르면 -1 */
  line: number;
  /** 학생에게 보일 한 줄 문구(줄 번호 머리말 포함) */
  text: string;
  /** 원본 메시지(자세히 보기용) */
  raw: string;
}

/** 안내 문장을 고르는 데 쓰는 곁 사정. 없으면 원문만 보고 말한다. */
export interface MessageContext {
  /** 1층(쉬운 안내 단계): 형 이름 대신 「글자가 아니라 숫자를 넣어요」 꼴의 쉬운 말로 */
  easy?: boolean;
  /** 오류가 난 줄의 괄호 짝: `extra` = 닫는 ) 가 남는다, `missing` = 여는 ( 에 짝이 없다 */
  parens?: "extra" | "missing";
}

const T = "[A-Za-z_][\\w.<>\\[\\],? ]*";

/** [원본 패턴, 문구]. 문구의 $1 $2 는 패턴 묶음. 위에서부터 처음 맞는 것을 쓴다. */
const RULES: Array<[RegExp, string]> = [
  [/^'.' or '.' expected/i, ""], // pairExpected 가 말한다(어느 기호 둘이 필요한지 읽어야 한다)
  [/^'?;'? expected/i, "줄 끝에 ; 가 빠졌어요"],
  [/^'?\)'? expected/i, "닫는 ) 가 빠졌어요. ( 와 ) 의 짝을 맞춰 보세요"],
  [/^'?\('? expected/i, "여는 ( 가 빠졌어요"],
  [/^'?\]'? expected/i, "닫는 ] 가 빠졌어요"],
  [/^'?\['? expected/i, "여는 [ 가 빠졌어요"],
  [/^'?\{'? expected/i, "여는 { 가 빠졌어요"],
  [/^'?\}'? expected/i, "닫는 } 가 빠졌어요"],
  [/^reached end of file while parsing/i, "} 가 모자라요. 여는 { 마다 닫는 } 가 하나씩 있어야 해요"],
  [/^class, interface, (annotation type, )?enum, (or )?record(, method or field)? expected/i, "} 가 너무 많거나, 코드가 클래스 밖에 있어요"],
  [/^compact source file does not have main method/i, "} 가 너무 많거나, 코드가 클래스 밖에 있어요"],
  [/^statements not expected outside of methods and initializers/i, "명령은 메서드 { } 안에 써야 해요. run() 의 } 가 너무 일찍 닫히지 않았는지 확인해 보세요"],
  [/^(?:method|constructor) (\w+)\([^)]*\) is already defined in class/i, "$1 이름의 메서드를 이미 만들었어요. 같은 메서드가 둘이면 하나를 지워 주세요"],
  [/^<identifier> expected/i, "이름이 빠졌어요. 변수나 메서드 이름을 써 주세요"],
  [/^illegal start of expression/i, "여기에는 이 코드를 쓸 수 없어요. 앞줄의 ; 나 } 를 확인해 보세요"],
  [/^illegal start of type/i, "여기에는 이 코드를 쓸 수 없어요. 앞줄의 } 를 확인해 보세요"],
  [/^not a statement/i, "명령이 아니에요. 값만 쓰지 말고 hero.step() 처럼 명령을 써 보세요"],
  [/^illegal start of statement/i, "여기에는 이 코드를 쓸 수 없어요. 앞줄의 ; 나 } 를 확인해 보세요"],
  [/^illegal character/i, "키보드에 없는 글자가 섞였어요. 따옴표나 괄호를 영문 키보드로 다시 쳐 보세요"],
  [/^empty character literal/i, "작은따옴표 ' ' 안에 글자 하나를 써야 해요"],
  [/^integer number too large/i, "숫자가 너무 커요. 더 작은 수를 써 주세요"],
  [/^orphaned (case|default)/i, "case 는 switch { } 안에서만 쓸 수 있어요"],
  [/^'catch' without 'try'/i, "catch 앞에 짝이 되는 try 가 없어요"],
  [/^'try' without 'catch'/i, "try 뒤에는 catch 가 와야 해요"],
  [/^break outside switch or loop/i, "break 는 반복문이나 switch 안에서만 쓸 수 있어요"],
  [/^continue outside of loop/i, "continue 는 반복문 안에서만 쓸 수 있어요"],
  [/^variable declaration not allowed here/i, "여기에서는 변수를 새로 만들 수 없어요. { } 로 감싸 보세요"],
  [/^incompatible types: unexpected return value|^cannot return a value from method whose result type is void/i, "값을 돌려주지 않는 메서드(void)에서는 return 뒤에 값을 쓸 수 없어요"],
  [/^class expected/i, "형(int, String 등) 이름이 와야 할 자리예요"],
  [/^unclosed string literal/i, "글자를 감싸는 닫는 \" 가 빠졌어요"],
  [/^unclosed character literal/i, "글자 하나를 감싸는 닫는 ' 가 빠졌어요"],
  [/^unclosed comment/i, "주석이 끝나지 않았어요. */ 로 닫아 주세요"],
  [/^'else' without 'if'|^else without if/i, "else 앞에 짝이 되는 if 가 없어요"],
  [/^unreachable statement/i, "이 줄은 절대 실행되지 않아요. 앞의 return 이나 break 를 확인해 보세요"],
  [/^missing return statement/i, "return 이 빠졌어요. 값을 돌려주는 메서드는 return 으로 끝나야 해요"],
  [/^invalid method declaration; return type required/i, "메서드 앞에 돌려주는 형(void, int 등)이 빠졌어요"],
  [new RegExp(`^variable (\\w+) is already defined`, "i"), "$1 이름을 이미 썼어요. 다른 이름을 쓰거나 int 를 빼고 값만 넣어 보세요"],
  [new RegExp(`^variable (\\w+) might not have been initialized`, "i"), "$1 에 값을 넣기 전에 썼어요. 먼저 값을 정해 주세요"],
  [new RegExp(`^cannot assign a value to final variable (\\w+)`, "i"), "$1 은 final 이라 값을 바꿀 수 없어요"],
  [/^incompatible types: possible lossy conversion from (\w+) to (\w+)/i, "$1 값을 $2 에 넣으면 소수점이 잘려요. 형을 맞춰 주세요"],
  [new RegExp(`^incompatible types: (${T}) cannot be converted to (${T})$`, "i"), "$1 값을 $2 칸에 넣을 수 없어요. 형을 맞춰 주세요"],
  [/^incompatible types/i, "값의 형이 맞지 않아요"],
  [/^bad operand types for binary operator '([^']+)'/i, "'$1' 로 계산할 수 없는 값이에요. 양쪽 값의 형을 확인해 보세요"],
  [/^incomparable types/i, "서로 비교할 수 없는 값이에요"],
  [new RegExp(`^(\\w+) cannot be dereferenced`, "i"), "$1 값에는 . 으로 부를 명령이 없어요"],
  [new RegExp(`^array required, but (${T}) found`, "i"), "[ ] 는 배열에만 쓸 수 있어요. $1 값이에요"],
  [/^(?:[\w$]+\.)*([\w$]+) is not abstract and does not override abstract method (\w+)\([^)]*\) in (?:[\w$]+\.)*([\w$]+)/i, "$1 에 $3 이 약속한 $2 메서드가 없어요. 채워 넣어 주세요"],
  [/^non-static (method|variable) (\w+).* cannot be referenced from a static context/i, "$2 은 이 자리에서 바로 쓸 수 없어요"],
  [/^(\w+) has private access in (\w+)/i, "$1 은 private 이라 밖에서 쓸 수 없어요"],
  [/^unreported exception (\w+)/i, "$1 예외를 처리하지 않았어요. try-catch 로 감싸 보세요"],
  // 클래스 이름은 패키지가 붙어 올 수 있다(kr.sandcorp.dungeon.Hero). 개수가 틀린 경우는 argCountMismatch 가 먼저 말한다
  [/^method (\w+) in (?:class|interface|enum) [\w.$<>,]+ cannot be applied to given types/i, "$1 에 넣은 값의 개수나 형이 맞지 않아요"],
  [/^constructor (\w+) in (?:class|interface|enum) [\w.$<>,]+ cannot be applied to given types/i, "$1 을 만들 때 넣은 값의 개수나 형이 맞지 않아요"],
  [/^no suitable (method|constructor) found for (\w+)/i, "$2 에 넣은 값이 맞지 않아요. 값의 개수와 형을 확인해 보세요"],
  [/^class (\w+) is public, should be declared in a file/i, "클래스 이름 $1 은 바꿀 수 없어요"],
  [/^unexpected type/i, "여기에는 이 값을 쓸 수 없어요. 변수가 와야 해요"],
  [/^public class 선언이 없다/, "public class 선언이 없어요"],
];

/** `cannot find symbol` 은 뒷줄의 `symbol:` 에서 종류와 이름을 읽어 나눠 말한다. */
function cannotFindSymbol(raw: string, easy = false): string | null {
  if (!/^cannot find symbol/i.test(raw)) return null;
  const m = /symbol:\s+(method|variable|class)\s+([\w$]+)/.exec(raw);
  if (!m) return "없는 이름을 썼어요. 철자를 확인해 보세요";
  const [, kind, name] = m;
  // `Direction.UP` 처럼 값 목록이 정해진 형(Direction·Compass)에 없는 값을 쓰면 있는 값을 말한다(#208 3). 목록은 학생 API 표가 정본이다
  const owner = kind === "variable" ? /location:\s+class\s+([\w$]+)/.exec(raw)?.[1] : undefined;
  const values = owner ? constantsOf(owner) : null;
  if (owner && values) {
    const list = `${owner} 에는 ${values.join("·")} 만 있어요`;
    return easy ? list : `${name} 라는 변수가 없어요. 먼저 선언했는지, 철자가 맞는지 확인해 보세요 · ${list}`;
  }
  if (kind === "method") return `${name} 라는 명령이 없어요. 철자와 대소문자를 확인해 보세요`;
  if (kind === "variable") return `${name} 라는 변수가 없어요. 먼저 선언했는지, 철자가 맞는지 확인해 보세요`;
  return `${name} 라는 형(클래스)을 몰라요. 철자를 확인해 보세요`;
}

const SYMBOL_KO: Record<string, string> = {
  ")": "닫는 )", "(": "여는 (", ",": "쉼표(,)", ";": "세미콜론(;)", "{": "여는 {", "}": "닫는 }", "[": "여는 [", "]": "닫는 ]",
};
const SYMBOL_HINT: Record<string, string> = { ")": "괄호", "(": "괄호", "[": "괄호", "]": "괄호", "{": "괄호", "}": "괄호", ",": "쉼표", ";": "세미콜론" };

/** `')' or ',' expected` 처럼 기호 둘 중 하나가 필요한 자리는 어느 기호인지 말해 준다. */
function pairExpected(head: string): string | null {
  const m = /^'(.)' or '(.)' expected/.exec(head);
  if (!m) return null;
  const [, a, b] = m;
  const name = (c: string) => SYMBOL_KO[c] ?? c;
  const hints = [...new Set([a, b].map((c) => SYMBOL_HINT[c] ?? c))];
  return `${name(a)} 또는 ${name(b)} 가 필요한 자리예요. ${hints.join("·")}${hasBatchim(hints[hints.length - 1]) ? "을" : "를"} 확인해 보세요`;
}

/** 매개변수 목록 글(`Direction,int` · `Map<String,String>,int`)의 개수. `no arguments` 는 0. */
function countArgs(list: string): number {
  const t = list.trim();
  if (t === "" || /^no arguments$/i.test(t)) return 0;
  let depth = 0;
  let n = 1;
  for (const c of t) {
    if (c === "<" || c === "(" || c === "[") depth++;
    else if (c === ">" || c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) n++;
  }
  return n;
}

/** 받는 값의 개수 목록(오름차순)을 한 문장으로: [0] 넣지 않아요 · [1] 하나만 · [0,1] 하나만 넣거나 비워 둬요. */
function countSentence(subject: string, counts: number[]): string {
  const [a, b] = counts;
  if (counts.length === 1) return a === 0 ? `${subject} 값을 넣지 않아요` : a === 1 ? `${subject} 값을 하나만 넣어요` : `${subject} 값을 ${a}개 넣어요`;
  if (counts.length === 2 && a === 0 && b === 1) return `${subject} 값을 하나만 넣거나 비워 둬요`;
  return `${subject} 값을 ${counts.map((c) => `${c}개`).join(" 또는 ")} 넣어요`;
}

/** 값의 개수가 틀린 호출(`hero.turn(Direction.LEFT, 1)`)은 몇 개를 넣는지 말한다(#204 4). 형이 틀린 호출은 아래 규칙이 말한다. */
function argCountMismatch(raw: string): string | null {
  const m = /^(method|constructor) (\w+) in (?:class|interface|enum) [\w.$<>,]+ cannot be applied to given types/i.exec(raw);
  if (!m || !/reason:\s*actual and formal argument lists differ in length/i.test(raw)) return null;
  const req = /^\s*required:\s*(.+)$/im.exec(raw)?.[1];
  if (req === undefined) return null;
  const name = m[2];
  return countSentence(m[1].toLowerCase() === "constructor" ? `${name} 을 만들 때는` : `${name} 에는`, [countArgs(req)]);
}

/**
 * 겹쳐 정의한 명령(`step()` · `step(int)`)에 값 개수를 틀리게 넣으면 javac 는 `no suitable method found for step(int,int)` 하나만 말한다(#206 1).
 * 받는 개수는 학생 API 표(student-api.json)에서 읽는다. 표에 없는 이름이거나 개수는 맞는데 형이 틀린 경우는 null.
 */
function noSuitableCount(head: string): string | null {
  const m = /^no suitable method found for (\w+)\(([^)]*)\)/i.exec(head);
  if (!m) return null;
  const allowed = argCountsOf("hero", m[1]);
  if (!allowed || allowed.includes(countArgs(m[2]))) return null;
  return countSentence(`${m[1]} 에는`, allowed);
}

/** 1층: 형 이름 대신 쉬운 말. 「A 가 아니라 B 를 넣어요」 꼴이고 조사는 낱말마다 정해 둔다. */
const EASY_CONVERT: Record<string, string> = {
  "String>int": "글자(따옴표 안)가 아니라 숫자를 넣어요",
  "String>Direction": "글자(따옴표 안)가 아니라 Direction.LEFT 나 Direction.RIGHT 를 넣어요",
  "int>Direction": "숫자가 아니라 Direction.LEFT 나 Direction.RIGHT 를 넣어요",
  "Direction>int": "방향이 아니라 숫자를 넣어요",
  "boolean>int": "true·false 가 아니라 숫자를 넣어요",
  "double>int": "소수점이 있는 수가 아니라 정수(1, 2, 3 …)를 넣어요",
};

function easyConvert(head: string): string | null {
  const m = /^incompatible types: (?:(\w+) cannot be converted to (\w+)|possible lossy conversion from (\w+) to (\w+))$/i.exec(head);
  return m ? (EASY_CONVERT[`${m[1] ?? m[3]}>${m[2] ?? m[4]}`] ?? null) : null;
}

/** 괄호 짝이 틀렸는데 javac 는 다른 말을 하는 오류들(`';' expected`: 남는 `)` 뒤에서, `illegal start of expression`: 열린 `(` 뒤에서). 괄호를 먼저 말한다(#206 3·4). */
const PAREN_MASKED = /^(?:'?;'? expected|illegal start of (?:expression|statement)|not a statement|<identifier> expected)/i;

function parenSentence(kind: "extra" | "missing"): string {
  return kind === "extra" ? "닫는 ) 가 하나 더 있어요. ( 와 ) 의 짝을 맞춰 보세요" : "여는 ( 에 짝이 되는 닫는 ) 가 빠졌어요. ( 와 ) 의 짝을 맞춰 보세요";
}

/** 영어 원문 대신 보이는 한 줄(원문은 FriendlyDiagnostic.raw 에 남는다). */
export const UNKNOWN_ENGLISH = "코드에 문제가 있어요. 괄호·쉼표·세미콜론·따옴표를 확인해 보세요";
const HANGUL = /[가-힣]/;
/** 한글이 든 원문(엔진이 직접 쓴 한국어 문장)은 길면 줄여서 그대로 보인다. */
const RAW_MAX = 80;

/** 학생에게 낯선 패키지 앞이름(`kr.sandcorp.dungeon.Direction` · `java.lang.String`)은 모든 규칙에서 뗀다(#206 2). 원문은 FriendlyDiagnostic.raw 에 그대로 남는다. */
const PACKAGE_PREFIX = /\b(?:kr\.sandcorp\.dungeon|java\.lang|java\.util)\./g;

export function friendlyMessage(raw: string, ctx: MessageContext = {}): string {
  const first = raw.trim().replace(PACKAGE_PREFIX, "");
  const sym = cannotFindSymbol(first, ctx.easy);
  if (sym) return sym;
  const head = first.split("\n")[0].trim();
  if (ctx.parens && PAREN_MASKED.test(head)) return parenSentence(ctx.parens);
  const count = argCountMismatch(first) ?? noSuitableCount(head);
  if (count) return count;
  const easy = ctx.easy ? easyConvert(head) : null;
  if (easy) return easy;
  const pair = pairExpected(head);
  if (pair) return pair;
  for (const [re, text] of RULES) {
    const m = re.exec(head);
    if (m) return text.replace(/\$(\d)/g, (_, i: string) => m[Number(i)] ?? "");
  }
  if (!HANGUL.test(head)) return UNKNOWN_ENGLISH;
  return head.length > RAW_MAX ? head.slice(0, RAW_MAX - 1) + "…" : head;
}

function lineOf(src: string, pos: number): number {
  let n = 1;
  for (let i = src.indexOf("\n"); i >= 0 && i < pos; i = src.indexOf("\n", i + 1)) n++;
  return n;
}

/** 파일 전체 기준 줄 → 편집기 줄. 보이는 범위 밖이면 -1. */
export function toEditorLine(fullLine: number, full: string, shown: Range): number {
  if (fullLine < 1 || shown.end <= shown.start) return -1;
  const first = lineOf(full, shown.start);
  const last = lineOf(full, shown.end - 1);
  return fullLine >= first && fullLine <= last ? fullLine - first + 1 : -1;
}

/** 메서드 머리줄(`void walk() {`, `public int count(int n)` 등). 명령 줄(`hero.step(2);`)·`if (…) {` 와는 앞말(형)이 있어 갈린다. */
const METHOD_HEADER = /^\s*(?:(?:public|private|protected|static|final)\s+)*(?:void|int|boolean|String|double|long|char|float|byte|short|[A-Z][\w]*(?:<[^>]*>)?)(?:\[\])*\s+[\w$]+\s*\([^)]*\)\s*(?:throws\s+[\w.,\s]+)?\{?\s*$/;

/** src[0..pos) 에서 문자열·글자·주석을 건너뛰고 센 `{` − `}` 수. 클래스 안(멤버 줄)은 1, 메서드 안은 2 이상이다. */
function braceDepthAt(src: string, pos: number): number {
  let depth = 0;
  for (let i = 0; i < pos; i++) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") {
      while (i < pos && src[i] !== "\n") i++;
    } else if (c === "/" && src[i + 1] === "*") {
      const e = src.indexOf("*/", i + 2);
      i = e < 0 ? pos : e + 1;
    } else if (c === '"' || c === "'") {
      for (i++; i < pos && src[i] !== c && src[i] !== "\n"; i++) if (src[i] === "\\") i++;
    } else if (c === "{") depth++;
    else if (c === "}") depth--;
  }
  return depth;
}

/** 한 줄에서 문자열·글자·`//` 주석을 뺀 글. */
function codeOnly(line: string): string {
  return line.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""').replace(/\/\/.*$/, "");
}

const parenDelta = (code: string) => (code.match(/\(/g)?.length ?? 0) - (code.match(/\)/g)?.length ?? 0);

/**
 * 파일 전체 기준 줄 `fullLine` 의 괄호 짝. 앞줄에서 열고 안 닫은 `(` 는 문장이 이어지는 동안(앞줄이 `;` `{` `}` 로 안 끝날 때)만 센다.
 * 이 줄 끝에서 `)` 가 남으면 `extra`, 이 줄이 `(` 를 더 열었는데 끝까지 안 닫으면 `missing`, 짝이 맞으면 undefined.
 */
export function parenState(full: string, fullLine: number): MessageContext["parens"] {
  const lines = full.split("\n");
  if (fullLine < 1 || fullLine > lines.length) return undefined;
  let depth = 0;
  for (let i = 0; i < fullLine - 1; i++) {
    const code = codeOnly(lines[i]);
    depth += parenDelta(code);
    if (/[;{}]\s*$/.test(code) || code.trim() === "") depth = 0;
  }
  const here = parenDelta(codeOnly(lines[fullLine - 1]));
  if (depth + here < 0) return "extra";
  return depth + here > 0 && here > 0 ? "missing" : undefined;
}

const UNUSED_LINE = "이 줄은 쓰지 않아요 — 지워요";

/** 메서드 안에 친 `package …;` · `import …;` 줄인가(틀에 이미 import 가 있어 쓸 곳이 없다). javac 는 한 줄에 「앞줄을 보세요」와 「명령이 아니에요」 둘을 낸다(#208 4). */
function isUnusedPackageLine(full: string, fullLine: number): boolean {
  const lines = full.split("\n");
  const text = lines[fullLine - 1];
  if (text === undefined || !/^\s*(?:package|import)\s/.test(text)) return false;
  const pos = lines.slice(0, fullLine - 1).reduce((n, l) => n + l.length + 1, 0);
  return braceDepthAt(full, pos) >= 2;
}

const NESTED_METHOD = "메서드 안에는 메서드를 만들 수 없어요 — 틀의 빈 칸에 쓰세요";

/** 파일 전체 기준 줄 `fullLine` 이 다른 메서드 안에 들어간 메서드 머리줄인가(학생이 틀을 못 지워 메서드를 통째로 다시 쳤을 때). */
function isNestedMethodHeader(full: string, fullLine: number): boolean {
  const lines = full.split("\n");
  const text = lines[fullLine - 1];
  if (text === undefined || !METHOD_HEADER.test(text)) return false;
  const pos = lines.slice(0, fullLine - 1).reduce((n, l) => n + l.length + 1, 0);
  return braceDepthAt(full, pos) >= 2;
}

const SEMICOLON_EXPECTED = /^'?;'? expected$/i;

/**
 * 같은 줄에 「not a statement」가 이미 있고 그 줄이 `;`(뒤에 `}` 만 더 올 수 있다)로 끝나는데 `';' expected` 가 또 났나(#212 3).
 * `hero,step(4);` 처럼 `.` 자리에 다른 글자를 친 줄이다 — javac 는 식 하나(hero)를 문장으로 읽고 그다음 글자(쉼표)에서 ; 를 찾는다.
 * 세미콜론은 줄 끝에 있으므로 「줄 끝에 ; 가 빠졌어요」는 틀린 말이고, 「명령이 아니에요」 하나만 말한다.
 */
function isSpuriousSemicolon(d: Diagnostic, all: Diagnostic[], full: string): boolean {
  if (d.severity !== "error" || d.line <= 0 || !SEMICOLON_EXPECTED.test(d.message.trim().split("\n")[0])) return false;
  if (!all.some((o) => o.severity === "error" && o.line === d.line && /^not a statement/i.test(o.message))) return false;
  const text = full.split("\n")[d.line - 1];
  return text !== undefined && /;[\s}]*$/.test(codeOnly(text));
}

/**
 * 쓸 수 없는 클래스(`System`·`Runtime`·`Thread`…)를 쓴 코드의 안내(#214 2): 진도를 저장하지 못했다는 서버 고장 말투가 아니라 학생이 고칠 일로 말한다.
 * 어느 줄인지는 서버도 브라우저 검사도 모르므로(클래스 파일 검사) 소스에서 그 이름이 처음 나오는 줄을 찾고, 못 찾으면(`getClass()` 처럼 이름이 안 보이는 것) 줄 없이 말한다.
 */
function forbiddenNote(classes: string[], full: string): { line: number; text: string } {
  const lines = full.split("\n").map(codeOnly);
  let best: { line: number; token: string } | null = null;
  for (const c of classes) {
    const simple = c.slice(c.lastIndexOf("/") + 1).replace(/\$/g, ".");
    const re = simple === "System" ? /\bSystem\s*\.\s*\w+/ : new RegExp(`\\b${simple.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    for (let i = 0; i < lines.length && (!best || i + 1 < best.line); i++) {
      const m = re.exec(lines[i]);
      if (m) {
        best = { line: i + 1, token: m[0].replace(/\s+/g, "") };
        break;
      }
    }
  }
  const token = best?.token ?? classes.filter((c) => c !== "java/io/PrintStream").map((c) => c.slice(c.lastIndexOf("/") + 1).replace(/\$/g, "."))[0] ?? "이것";
  return { line: best?.line ?? -1, text: `${token} 같은 건 이 게임에서 쓸 수 없어요. hero 명령만 써요` };
}

const HERO_COMMA = "hero 뒤에는 쉼표(,)가 아니라 점(.)을 써요 — hero.step() 처럼";

/** 「not a statement」가 난 줄이 `hero,` 로 시작하나(#214 3): `.` 자리에 쉼표를 친 줄이다. 「명령이 아니에요」만으로는 쉼표를 못 찾는다. */
function isHeroComma(full: string, fullLine: number): boolean {
  const text = full.split("\n")[fullLine - 1];
  return text !== undefined && /^\s*hero\s*,/.test(codeOnly(text));
}

const FRAME_ABOVE = "이 줄은 이미 위에 있어요 — 지워요";
const FRAME_BELOW = "이 줄은 이미 아래에 있어요 — 지워요";
const FRAME_ERASED = "이 줄은 메서드 안에 있어야 해요 — 메서드 머리(void 이름() {)와 닫는 } 가 지워지지 않았는지 보세요";

/** 앞쪽부터 맞추는 줄 짝짓기(최장 공통 부분열). `b` 의 줄마다 `a` 의 줄과 짝지어졌으면 true. 글이 아주 길면 짝짓지 않는다(안내를 못 하는 쪽이 안전하다). */
function matchLines(a: string[], b: string[]): boolean[] {
  const out = b.map(() => false);
  if (a.length * b.length > 250_000) return out.map(() => true);
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      out[j] = true;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return out;
}

/** 짝지어지지 않은 줄의 덩어리들(`[from, to)`, b 줄 번호 0부터). */
function unmatchedBlocks(matched: boolean[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let j = 0; j < matched.length; ) {
    if (matched[j]) {
      j++;
      continue;
    }
    let k = j;
    while (k < matched.length && !matched[k]) k++;
    out.push([j, k]);
    j = k;
  }
  return out;
}

const braceNet = (lines: string[]) => lines.reduce((n, l) => n + (codeOnly(l).match(/\{/g)?.length ?? 0) - (codeOnly(l).match(/\}/g)?.length ?? 0), 0);

/**
 * 학생이 칸 앞뒤의 틀 줄(메서드 머리·`@Override`·닫는 `}`)을 한 번 더 쳐서 겹친 줄(#214 4): 파일 전체 기준 줄 번호(1부터)와 위·아래.
 * 처음 코드(`original`)와 줄 단위로 맞춰 보아 새로 생긴 덩어리가 바로 위(아래)의 짝 지어진 줄과 똑같고, 덩어리의 { } 가 한쪽으로 쏠려 있을 때만 겹친 줄로 본다
 * (`if (x) { … }` 처럼 균형 잡힌 새 글의 `}` 는 겹친 줄이 아니다).
 */
export function duplicatedFrameLines(original: string, full: string): Array<{ line: number; where: "above" | "below" }> {
  const a = original.split("\n").map((l) => l.trim());
  const rawB = full.split("\n");
  const b = rawB.map((l) => l.trim());
  const out: Array<{ line: number; where: "above" | "below" }> = [];
  // 머리(위): 앞쪽부터 맞춰, 새 덩어리의 앞 줄들이 바로 위 줄과 같다
  // { } 의 균형은 새 줄 전체로 본다: `if (x) {` 와 그 `}` 는 사이의 짝 지어진 줄 때문에 다른 덩어리가 될 수 있다
  const front = matchLines(a, b);
  let surplus = braceNet(rawB.filter((_, j) => !front[j]));
  for (const [from, to] of unmatchedBlocks(front)) {
    if (surplus <= 0) break;
    const above = b.slice(0, from).filter((l) => l !== "").slice(-3);
    for (let j = from; j < to && surplus > 0; j++) {
      if (b[j] === "") continue;
      const head = /^@\w+(?:\(.*\))?$/.test(b[j]) || /\{$/.test(codeOnly(b[j]));
      if (!head || !above.includes(b[j])) break;
      out.push({ line: j + 1, where: "above" });
      if (/\{$/.test(codeOnly(b[j]))) surplus--;
    }
  }
  // 닫는 `}`(아래): 뒤쪽부터 맞춰, 새 덩어리의 끝 줄들이 바로 아래 줄과 같다
  const back = matchLines([...a].reverse(), [...b].reverse()).reverse();
  let missing = -braceNet(rawB.filter((_, j) => !back[j]));
  for (const [from, to] of unmatchedBlocks(back)) {
    if (missing <= 0) break;
    const below = b.slice(to).filter((l) => l !== "").slice(0, 3);
    for (let j = to - 1; j >= from && missing > 0; j--) {
      if (b[j] === "") continue;
      if (b[j] !== "}" || !below.includes("}")) break;
      out.push({ line: j + 1, where: "below" });
      missing--;
    }
  }
  return out;
}

const STATEMENT_AT_CLASS_LEVEL = /^\s*(?:(?:for|if|while|switch|return|do)\b|[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*\s*\(.*\)\s*;\s*$)/;

/** 파일 전체 기준 줄 `fullLine` 이 클래스 몸(메서드 밖)에 있는 명령 줄인가(#214 4): 메서드 머리·닫는 `}` 가 지워지고 본문만 남은 꼴이다. */
function isStatementAtClassLevel(full: string, fullLine: number): boolean {
  const lines = full.split("\n");
  const text = lines[fullLine - 1];
  if (text === undefined || !STATEMENT_AT_CLASS_LEVEL.test(codeOnly(text))) return false;
  const pos = lines.slice(0, fullLine - 1).reduce((n, l) => n + l.length + 1, 0);
  return braceDepthAt(full, pos) === 1;
}

/** `locked(편집기 줄)` 가 참이면 그 줄은 잠긴 줄이다 — 학생이 친 줄이 아니라 틀 줄을 가리키는 오류임을 줄 번호 옆에 밝힌다(#197). */
export function explainDiagnostics(diagnostics: Diagnostic[], full: string, shown: Range, locked?: (editorLine: number) => boolean, opts: { easy?: boolean; original?: string } = {}): FriendlyDiagnostic[] {
  const seen = new Set<string>();
  // 겹친 틀 줄은 숨은 틀 오류 문장보다 먼저, 그 줄의 다른 진단 대신 말한다(#214 4)
  const dups = opts.original === undefined ? [] : duplicatedFrameLines(opts.original, full);
  const dupLines = new Set(dups.map((x) => x.line));
  const first: FriendlyDiagnostic[] = dups
    .sort((x, y) => x.line - y.line)
    .flatMap((x) => {
      const line = toEditorLine(x.line, full, shown);
      if (line <= 0) return [];
      return [{ severity: "error" as const, line, text: `${line}번째 줄${locked?.(line) ? "(잠긴 줄)" : ""}: ${x.where === "above" ? FRAME_ABOVE : FRAME_BELOW}`, raw: "duplicated frame line" }];
    });
  const rest = diagnostics.flatMap((raw) => {
    const forbidden = raw.severity === "error" ? forbiddenClassesOf(raw.message) : null;
    const note = forbidden ? forbiddenNote(forbidden, full) : null;
    const d = note ? { ...raw, line: note.line } : raw;
    if (d.severity === "error" && dupLines.has(d.line)) return [];
    if (isSpuriousSemicolon(d, diagnostics, full)) return [];
    const line = toEditorLine(d.line, full, shown);
    const msg = note ? note.text : d.severity === "error" && d.line > 0 && isUnusedPackageLine(full, d.line) ? UNUSED_LINE : d.severity === "error" && d.line > 0 && isNestedMethodHeader(full, d.line) ? NESTED_METHOD : d.severity === "error" && d.line > 0 && /^not a statement/i.test(d.message) && isHeroComma(full, d.line) ? HERO_COMMA : d.severity === "error" && d.line > 0 && /^(?:<identifier> expected|illegal start of type)/i.test(d.message) && isStatementAtClassLevel(full, d.line) ? FRAME_ERASED : friendlyMessage(d.message, { easy: opts.easy, parens: d.severity === "error" && d.line > 0 ? parenState(full, d.line) : undefined });
    const text = line > 0 ? `${line}번째 줄${locked?.(line) ? "(잠긴 줄)" : ""}: ${msg}` : d.line > 0 ? `편집기에 안 보이는 부분(맨 위나 맨 아래)에 문제가 있어요 — 보이는 코드 때문일 수 있어요: ${msg}` : msg;
    // javac 는 }가 모자란 코드 같은 데서 같은 줄에 같은 진단을 두 번 낸다(예: level-120 21번째 줄 `';' expected` ×2). 같은 줄·같은 문장은 한 번만 보여 준다(#201 4).
    const key = `${d.severity}\n${text}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ severity: d.severity, line, text, raw: raw.message }];
  });
  return [...first, ...rest];
}
