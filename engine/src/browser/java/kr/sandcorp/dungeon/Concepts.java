package kr.sandcorp.dungeon;

import java.util.Set;
import java.util.TreeSet;

/**
 * 브라우저(TeaVM)용 대역: 구문 분석기(JavaParser)가 브라우저에 없다. 브라우저 진입점 Simulation.runInline 은 소스를 넘기지 않아
 * 이 클래스를 부르지 않는다(코드 별은 pending) — 컴파일이 통과하도록 모양만 같게 둔다.
 */
public final class Concepts {
    public final Set<String> used = new TreeSet<>();
    public final int lines = 0;

    private Concepts() {}

    public static Concepts analyze(String source) {
        return null;
    }
}
