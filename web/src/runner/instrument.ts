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

// javac 는 글 어디서든 `\uXXXX` 를 먼저 글자로 푼다(JLS §3.3). 그래서 주석을 닫는 별·글 닫는 따옴표·줄바꿈을 이스케이프로 쓰면
// 위의 줄 번호 넣기와 엔진의 개념 판정이 읽는 글과 javac 가 읽는 글이 갈린다(주석 안에 숨긴 진짜 hero 호출이 주석처럼 보인다).
// 학생 코드에 그런 이스케이프가 있으면 그 줄을 돌려준다: 코드·주석 안의 것은 모두, 글·문자·글 덩어리 안의 것은 `" ' \ 줄바꿈` 을 만드는 것만.
// 없으면 null. 글 안의 `\u00e9` 같은 보통 글자는 막지 않는다.
export function unicodeEscapeLine(src: string): number | null {
  const n = src.length;
  let line = 1;
  let i = 0;
  let mode: "code" | "line" | "block" | "string" | "char" | "text" = "code";
  let backslashes = 0;
  while (i < n) {
    const c = src[i];
    if (c === "\\" && backslashes % 2 === 0 && src[i + 1] === "u") {
      let j = i + 1;
      while (src[j] === "u") j++;
      const hex = src.slice(j, j + 4);
      if (/^[0-9a-fA-F]{4}$/.test(hex)) {
        const v = parseInt(hex, 16);
        const risky = mode === "code" || mode === "line" || mode === "block" || [0x22, 0x27, 0x5c, 0x0a, 0x0d].includes(v);
        if (risky) return line;
        backslashes = 0;
        i = j + 4;
        continue;
      }
    }
    backslashes = c === "\\" ? backslashes + 1 : 0;
    const next = src[i + 1];
    if (c === "\n") {
      line++;
      if (mode === "line") mode = "code";
    } else if (mode === "code") {
      if (c === "/" && next === "/") mode = "line";
      else if (c === "/" && next === "*") {
        mode = "block";
        i++;
      } else if (c === '"') {
        if (src.startsWith('"""', i)) {
          mode = "text";
          i += 2;
        } else mode = "string";
      } else if (c === "'") mode = "char";
    } else if (mode === "block") {
      if (c === "*" && next === "/") {
        mode = "code";
        i++;
      }
    } else if (mode === "string") {
      if (c === "\\") {
        if (next === "\n") line++;
        i++;
      }
      else if (c === '"') mode = "code";
    } else if (mode === "char") {
      if (c === "\\") {
        if (next === "\n") line++;
        i++;
      }
      else if (c === "'") mode = "code";
    } else if (mode === "text") {
      if (c === "\\") {
        if (next === "\n") line++;
        i++;
      }
      else if (src.startsWith('"""', i)) {
        mode = "code";
        i += 2;
      }
    }
    i++;
  }
  return null;
}
