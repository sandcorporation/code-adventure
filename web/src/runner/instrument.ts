// 브라우저(TeaVM)는 호출 스택의 소스 줄 번호를 못 읽는다. 대신 컴파일 전에 행동 호출마다 줄 번호를 넣는다:
// `hero.step()` → `Hero.at(7, hero).step()`(받는 쪽 이름이 hero 가 아니어도 같다). 줄바꿈을 더하지 않아서 javac 진단의 줄 번호는 그대로이고,
// 줄 번호는 넘겨받은 소스의 줄(첫 줄 = 1) 기준이다. 이벤트 핸들러·메서드 안의 호출도 같다.

const ACTIONS = new Set(["step", "turn", "turnLeft", "turnRight", "rest", "answer", "cast"]);
const IDENT_START = /[A-Za-z_$]/;
const IDENT_PART = /[A-Za-z0-9_$]/;
const CALL = /^([A-Za-z_$][\w$]*(?:\s*\.\s*[A-Za-z_$][\w$]*)*?)(\s*)\.(\s*)()([A-Za-z_$][\w$]*)(\s*)\(/;

/** 문자열·문자·주석 안은 건드리지 않고, `hero.<행동>(` 만 고친다. 줄 수는 늘 같다. */
export function instrumentLines(src: string): string {
  let out = "";
  let line = 1;
  let i = 0;
  const n = src.length;
  /** 직전 토큰이 `.` 인지(점 뒤 이름은 받는 쪽 이름의 시작이 아니다) */
  let prevDot = false;
  while (i < n) {
    const c = src[i];
    const next = src[i + 1];
    if (c === "\n") {
      line++;
      out += c;
      i++;
    } else if (c === "/" && next === "/") {
      const e = src.indexOf("\n", i);
      const end = e < 0 ? n : e;
      out += src.slice(i, end);
      i = end;
    } else if (c === "/" && next === "*") {
      const e = src.indexOf("*/", i + 2);
      const end = e < 0 ? n : e + 2;
      const chunk = src.slice(i, end);
      line += chunk.split("\n").length - 1;
      out += chunk;
      i = end;
    } else if (c === '"' && src.startsWith('"""', i)) {
      const e = src.indexOf('"""', i + 3);
      const end = e < 0 ? n : e + 3;
      const chunk = src.slice(i, end);
      line += chunk.split("\n").length - 1;
      out += chunk;
      i = end;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
      const end = Math.min(j + 1, n);
      out += src.slice(i, end);
      i = end;
      prevDot = false;
    } else if (IDENT_START.test(c) && !prevDot) {
      // 받는 쪽 이름(점으로 이은 것) + `.행동(` 이면 줄 번호를 끼운다. 받는 쪽이 모험가가 아니면 Hero.at 이 그대로 돌려준다.
      const m = CALL.exec(src.slice(i, i + 300));
      if (m && ACTIONS.has(m[5])) {
        const recv = m[1];
        const actionLine = line + countNl(recv) + countNl(m[2]) + countNl(m[3]) + countNl(m[4]);
        out += `kr.sandcorp.dungeon.Hero.at(${actionLine}, ${recv})${m[2]}.${m[3]}${m[5]}${m[6]}(`;
        line += countNl(m[0]);
        i += m[0].length;
        prevDot = false;
      } else {
        let j = i + 1;
        while (j < n && IDENT_PART.test(src[j])) j++;
        out += src.slice(i, j);
        i = j;
        prevDot = false;
      }
    } else if (IDENT_START.test(c)) {
      let j = i + 1;
      while (j < n && IDENT_PART.test(src[j])) j++;
      out += src.slice(i, j);
      i = j;
      prevDot = false;
    } else if (c === ".") {
      out += c;
      i++;
      prevDot = true;
    } else {
      out += c;
      i++;
      if (!/\s/.test(c)) {
        prevDot = false;
      }
    }
  }
  return out;
}

function countNl(s: string): number {
  let k = 0;
  for (const ch of s) if (ch === "\n") k++;
  return k;
}

// javac 는 글 어디서든 `\uXXXX` 를 먼저 글자로 푼다(JLS §3.3). 그 셈을 손으로 흉내 내다 javac 와 갈린 적이 세 번이라(#193·#196·#198)
// 흉내를 그만두고, 원문에 역슬래시 + u 가 한 번이라도 있으면(글 안도 포함) 그 줄을 돌려준다. 없으면 null. 서버는 같은 규칙으로 422 를 낸다.
export const UNICODE_ESCAPE_MESSAGE = "코드에 역슬래시와 u 를 붙여 쓴 곳이 있어요. 이 글자 모양은 쓸 수 없으니 지우고 다시 내 보세요.";

export function unicodeEscapeLine(src: string): number | null {
  const at = src.indexOf("\\u");
  if (at < 0) return null;
  let line = 1;
  for (let i = 0; i < at; i++) if (src[i] === "\n") line++;
  return line;
}
