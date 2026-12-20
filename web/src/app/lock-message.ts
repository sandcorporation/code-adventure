// 로그인이 막혔다는 글(순수 함수).
/** 남은 시간 글: 한 분 아래는 초, 그 위는 올림한 분 — `7초` · `10분`. */
export function waitText(seconds: number): string {
  return seconds < 60 ? `${seconds}초` : `${Math.ceil(seconds / 60)}분`;
}

/**
 * 로그인이 묶였을 때(429): 기다릴 시간과 풀어 달라는 길. 서버가 남은 시간(Retry-After)을 주면 그것을 말하고(학생 잠금 시간은 서버 설정 `lock-duration` 이 정한다),
 * 없으면 시간을 짐작해 적지 않는다.
 */
export function lockedMessage(retryAfter?: number): string {
  const wait = retryAfter ? `${waitText(retryAfter)} 뒤에 다시 해 보세요.` : "강사·관리자 계정은 최대 60초, 학생 계정은 잠금이 풀린 뒤에 다시 해 보세요.";
  return `로그인이 잠시 막혔어요. ${wait} 급하면 관리자에게 관리 화면(/admin)의 「이 계정 제한 풀기」를 눌러 달라고 하세요.`;
}
