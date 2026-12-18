// 브라우저(TeaVM)는 호출 스택의 소스 줄 번호를 못 읽는다. 대신 컴파일 전에 행동 호출마다 줄 번호를 넣는다:
// `hero.step()` → `hero.at(7).step()`. 줄바꿈을 더하지 않아서 javac 진단의 줄 번호는 그대로이고,
// 줄 번호는 넘겨받은 소스의 줄(첫 줄 = 1) 기준이다. 이벤트 핸들러·메서드 안의 호출도 같다.

const ACTIONS = new Set(["step", "turn", "turnLeft", "turnRight"]);
const IDENT_START = /[A-Za-z_$]/;
const IDENT_PART = /[A-Za-z0-9_$]/;

/** 문자열·문자·주석 안은 건드리지 않고, `hero.<행동>(` 만 고친다. 줄 수는 늘 같다. */
export function instrumentLines(src: string): string {
  let out = "";
  let line = 1;
  let i = 0;
  const n = src.length;
  /** 직전에 나온 토큰이 `.`(그 앞이 `this` 가 아니면 다른 객체의 멤버) 인지 */
  let prevDot = false;
  let prevThis = false;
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
    } else if (IDENT_START.test(c)) {
      let j = i + 1;
      while (j < n && IDENT_PART.test(src[j])) j++;
      const word = src.slice(i, j);
      const afterDot = prevDot;
      const afterThis = prevThis;
      out += word;
      i = j;
      prevDot = false;
      prevThis = word === "this";
      if (word === "hero" && (!afterDot || afterThis)) {
        // hero [공백·줄바꿈] . 행동 [공백·줄바꿈] (
        const m = /^(\s*)\.(\s*)([A-Za-z_$][A-Za-z0-9_$]*)(\s*)\(/.exec(src.slice(i, i + 200));
        if (m && ACTIONS.has(m[3])) {
          const actionLine = line + countNl(m[1]) + countNl(m[2]);
          // 공백·줄바꿈은 그대로 다시 넣고, 행동 이름부터는 다음 반복이 평범한 토큰으로 읽는다
          out += `${m[1]}.at(${actionLine})${m[2]}.`;
          line += countNl(m[1]) + countNl(m[2]);
          i += m[0].indexOf(m[3]);
          prevDot = true;
          prevThis = false;
        }
      }
    } else if (c === ".") {
      out += c;
      i++;
      prevDot = true;
    } else {
      out += c;
      i++;
      if (!/\s/.test(c)) {
        prevDot = false;
        prevThis = false;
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
