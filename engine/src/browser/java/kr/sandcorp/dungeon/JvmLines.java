package kr.sandcorp.dungeon;

/** 브라우저(TeaVM)용 대역: 호출 스택의 소스 줄 번호를 읽을 수 없으므로 늘 -1. 실행기가 JVM 용 JvmLines 대신 이 파일을 컴파일한다. */
final class JvmLines {
    private JvmLines() {}

    static int callerLine() {
        return -1;
    }
}
