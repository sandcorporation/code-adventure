package kr.sandcorp.dungeon;

/**
 * 학생 코드의 소스 줄 번호를 호출 스택에서 읽는다(JVM 전용).
 * 브라우저(TeaVM)에는 스택 줄 번호가 없어서, 실행기가 이 파일을 줄 번호 -1 을 돌려주는 대역
 * (`engine/src/browser/java/…/JvmLines.java`)으로 바꿔 컴파일한다.
 */
final class JvmLines {
    private JvmLines() {}

    /** Hero 바로 위 호출 프레임(= 학생 코드)의 소스 줄 번호. 알 수 없으면 -1. */
    static int callerLine() {
        String hero = Hero.class.getName();
        String me = JvmLines.class.getName();
        return StackWalker.getInstance().walk(frames -> frames
                .filter(f -> !f.getClassName().equals(hero) && !f.getClassName().equals(me))
                .findFirst()
                .map(StackWalker.StackFrame::getLineNumber)
                .orElse(-1));
    }
}
