package kr.sandcorp.dungeon;

import java.util.Set;

/**
 * 브라우저(TeaVM)용 대역: 구문 분석기(JavaParser)가 브라우저에 없어 낱말 단위 분석기 {@link LexConcepts} 로 읽는다.
 * JVM 의 Concepts 와 같은 답을 내는지는 ConceptsParityTest 가 모든 단계 답안으로 확인한다.
 */
public final class Concepts {
    public final Set<String> used;
    public final int lines;

    private Concepts(LexConcepts l) {
        this.used = l.used;
        this.lines = l.lines;
    }

    public static Concepts analyze(String source) {
        return new Concepts(LexConcepts.analyze(source));
    }
}
