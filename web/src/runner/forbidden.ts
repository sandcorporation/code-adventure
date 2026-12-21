// 쓸 수 없는 클래스를 알리는 컴파일 진단의 문장: 브라우저 컴파일(toolchain)과 서버 실행기(server-runner)가 같은 글을 내고, 안내 문장(diagnostics-ko)이 머리로 알아본다.
export const FORBIDDEN_PREFIX = "쓸 수 없는 클래스를 쓴다: ";

export const forbiddenMessage = (classes: string[]): string => `${FORBIDDEN_PREFIX}${classes.join(", ")}`;

/** 진단 원문이 쓸 수 없는 클래스를 알리는 것이면 그 클래스 내부 이름들(`java/lang/System`)을, 아니면 null. */
export function forbiddenClassesOf(message: string): string[] | null {
  const head = message.trim().split("\n")[0];
  if (!head.startsWith(FORBIDDEN_PREFIX)) return null;
  return head.slice(FORBIDDEN_PREFIX.length).split(",").map((c) => c.trim()).filter(Boolean);
}
