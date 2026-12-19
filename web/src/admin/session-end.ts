// 로그인한 채로 401 을 받았다 = 비밀번호가 바뀌었거나 계정이 꺼져 세션이 끊겼다(#171). 관리자·강사·학생 화면이 같은 판정·같은 문구로 말한다.
/** `ApiError`(api.ts)의 상태를 읽는다. 클래스를 부르지 않아 단위 시험이 그대로 읽을 수 있다. */
export function isSessionEnd(e: unknown): boolean {
  return e instanceof Error && (e as { status?: unknown }).status === 401;
}

/** 끊긴 까닭과 할 일. 관리자 화면은 평어(`polite` 아님), 학생·강사 화면은 「~요」 체. */
export function sessionEndText(polite: boolean): string {
  return polite
    ? "로그인이 끝났어요(비밀번호가 바뀌었거나 계정이 꺼졌어요). 다시 로그인해 주세요"
    : "로그인이 끝났다(비밀번호가 바뀌었거나 계정이 꺼졌다). 다시 로그인해라";
}
