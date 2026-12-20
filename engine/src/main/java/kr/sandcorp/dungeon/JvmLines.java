package kr.sandcorp.dungeon;

/**
 * 학생 코드의 소스 줄 번호를 호출 스택에서 읽는다(JVM 전용).
 * 브라우저(TeaVM)에는 스택 줄 번호가 없어서, 실행기가 이 파일을 줄 번호 -1 을 돌려주는 대역
 * (`engine/src/browser/java/…/JvmLines.java`)으로 바꿔 컴파일한다.
 */
final class JvmLines {
    private JvmLines() {}

    /** 호출 스택에서 줄을 읽을 수 있나(JVM 은 true, 브라우저 대역은 false). */
    static boolean hasStack() {
        return true;
    }

    /**
     * Hero 를 부른 학생 코드의 줄들, 안쪽부터: 앞이 걸음이 일어난 줄, 뒤는 그 걸음에 이른 내 메서드 호출(이어 부른) 줄들.
     * 학생 코드가 아닌 프레임(JDK·Hero)은 건너뛰고, 엔진({@code Simulation})이 학생 코드를 부른 자리에서 멈춘다 —
     * 이벤트 메서드는 엔진이 부른 것이라 그 걸음을 일으킨 run() 의 줄을 잇지 않는다.
     */
    static int[] studentLines() {
        return StackWalker.getInstance().walk(frames -> {
            java.util.List<Integer> out = new java.util.ArrayList<>();
            java.util.Iterator<StackWalker.StackFrame> it = frames.iterator();
            while (it.hasNext()) {
                StackWalker.StackFrame f = it.next();
                String c = f.getClassName();
                if (c.equals(SIMULATION)) break;
                if (isEngineOrJdk(c)) continue;
                out.add(f.getLineNumber());
            }
            int[] a = new int[out.size()];
            for (int i = 0; i < a.length; i++) a[i] = out.get(i);
            return a;
        });
    }

    /** 예외가 난 학생 코드의 줄(예외 호출 스택에서 안쪽부터 첫 학생 프레임). 학생 프레임이 없으면 -1. */
    static int throwLine(Throwable e) {
        for (StackTraceElement f : e.getStackTrace()) {
            String c = f.getClassName();
            if (c.equals(SIMULATION) && f.getMethodName().equals("execute")) return -1; // 엔진이 학생 코드를 부른 자리: 이 밑은 학생 코드가 아니다
            if (c.equals(SIMULATION) || c.startsWith(SIMULATION + "$") || isEngineOrJdk(c)) continue;
            return f.getLineNumber() > 0 ? f.getLineNumber() : -1;
        }
        return -1;
    }

    private static final String SIMULATION = Simulation.class.getName();
    private static final String HERO = Hero.class.getName();
    private static final String ME = JvmLines.class.getName();

    private static boolean isEngineOrJdk(String c) {
        return c.equals(HERO) || c.equals(ME) || c.startsWith("java.") || c.startsWith("javax.") || c.startsWith("jdk.")
                || c.startsWith("sun.") || c.startsWith("com.sun.");
    }
}
