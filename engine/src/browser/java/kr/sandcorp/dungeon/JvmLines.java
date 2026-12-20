package kr.sandcorp.dungeon;

/**
 * 브라우저(TeaVM)용 대역: 호출 스택의 소스 줄 번호를 읽을 수 없다. 줄은 실행기가 소스에 넣은 표시({@link Hero#at})로 받는다.
 * 실행기가 JVM 용 JvmLines 대신 이 파일을 컴파일한다.
 */
final class JvmLines {
    private JvmLines() {}

    static boolean hasStack() {
        return false;
    }

    static int[] studentLines() {
        return new int[0];
    }

    static int throwLine(Throwable e) {
        return -1;
    }
}
