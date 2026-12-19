// 키 판정(순수 함수). 힌트 단축키 표기는 한 가지(Alt+H)다.
// 코드 칸에서는 H 가 글자라서 열기는 Alt+H 만 쓴다. 힌트 창·결과 카드 안에서는 H 만 눌러도 같다(글 치는 칸이 아니라서).

/** 화면에 적는 힌트 단축키. */
export const HINT_KEY_LABEL = "Alt+H";

type KeyLike = Pick<KeyboardEvent, "key" | "code" | "altKey" | "ctrlKey" | "metaKey">;

/** 맥에서는 Option+H 가 다른 글자(˙)를 내서 `key` 가 아니라 `code` 로 본다. */
const isH = (e: KeyLike) => e.code === "KeyH" || e.key.toLowerCase() === "h";

/** 힌트 열기: Alt+H. */
export function isHintOpenKey(e: KeyLike): boolean {
  return e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyH";
}

/** 힌트 창·결과 카드 안에서 다음 힌트를 여는 키: H 또는 Alt+H. */
export function isHintNextKey(e: KeyLike): boolean {
  return !e.ctrlKey && !e.metaKey && isH(e);
}
