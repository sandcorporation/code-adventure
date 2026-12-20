// 학생 코드 입구 검사. 규칙의 정본은 엔진 리소스 student-code-rules.json 하나이고(서버 StudentCode·엔진 SourceChars 가 같은 값을 가졌는지 엔진 시험이 본다),
// 브라우저는 그 파일을 읽는다. 허용: 인쇄 가능한 ASCII · 탭 · 줄바꿈 · 한글(음절·자모). 그 밖의 글자가 원문 어디든 있으면 거절한다.
import rules from "../../../engine/src/main/resources/kr/sandcorp/dungeon/student-code-rules.json" with { type: "json" };

export const UNICODE_ESCAPE_MESSAGE: string = rules.messages.unicodeEscape;
export const NOT_ALLOWED_MESSAGE: string = rules.messages.notAllowed;

const ALLOWED: [number, number][] = rules.allowed.map((r) => {
  const [lo, hi] = r.split("-").map((h) => parseInt(h, 16));
  return [lo, hi];
});

/** 허용 구간 목록(시험이 정본과 맞대어 본다). */
export const ALLOWED_RANGES: readonly (readonly [number, number])[] = ALLOWED;

/** UTF-16 칸 하나가 허용 글자인가(서로게이트 칸은 늘 거절이라 한 칸씩 봐도 된다). */
export function allowedChar(code: number): boolean {
  return ALLOWED.some(([lo, hi]) => code >= lo && code <= hi);
}

/** 원문에서 허용 목록 밖인 첫 글자가 있는 줄(1부터). 모두 허용이면 null. */
export function disallowedLine(src: string): number | null {
  let line = 1;
  for (let i = 0; i < src.length; i++) {
    const c = src.charCodeAt(i);
    if (!allowedChar(c)) return line;
    if (c === 10) line++;
  }
  return null;
}

/** 역슬래시 + u 가 있는 첫 줄(1부터), 없으면 null. javac 는 글 어디서든 이것을 먼저 글자로 푼다(JLS §3.3). */
export function unicodeEscapeLine(src: string): number | null {
  const at = src.indexOf("\\u");
  if (at < 0) return null;
  let line = 1;
  for (let i = 0; i < at; i++) if (src[i] === "\n") line++;
  return line;
}

/** 입구가 거절하는 글이면 { line, message }, 아니면 null. 역슬래시 + u 를 먼저 본다(서버 SourceChars.refusal 과 같은 차례). */
export function entranceRefusal(src: string): { line: number; message: string } | null {
  const esc = unicodeEscapeLine(src);
  if (esc != null) return { line: esc, message: UNICODE_ESCAPE_MESSAGE };
  const bad = disallowedLine(src);
  if (bad != null) return { line: bad, message: NOT_ALLOWED_MESSAGE };
  return null;
}
