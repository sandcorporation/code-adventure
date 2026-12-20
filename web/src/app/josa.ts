// 우리말 조사: 앞말의 마지막 소리에 받침이 있는지로 고른다. 순수 함수.
// 숫자는 읽는 소리로 본다(0 영·1 일·3 삼·6 육·7 칠·8 팔 은 받침, 2 이·4 사·5 오·9 구 는 받침 없음). `1-2` 처럼 이름표 끝이 숫자인 말에 쓴다.
const DIGIT_BATCHIM = new Set(["0", "1", "3", "6", "7", "8"]);

/** 앞말 끝소리에 받침이 있나. 한글·숫자만 가른다(그 밖은 받침 없음으로 본다). */
export function hasBatchim(word: string): boolean {
  const last = word.trimEnd().slice(-1);
  if (!last) return false;
  if (DIGIT_BATCHIM.has(last)) return true;
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  return false;
}

/** `단계 을/를`: 받침 있으면 을, 없으면 를. */
export const eulReul = (word: string): "을" | "를" => (hasBatchim(word) ? "을" : "를");
/** 은/는. */
export const eunNeun = (word: string): "은" | "는" => (hasBatchim(word) ? "은" : "는");
/** 이/가. */
export const iGa = (word: string): "이" | "가" => (hasBatchim(word) ? "이" : "가");
