package kr.sandcorp.dungeon;

import java.util.function.Supplier;

/** 컴파일된 학생 클래스를 판마다 새로 만드는 공급자(세계 변형 판마다 새 인스턴스 — 컴파일은 한 번). JVM 전용. */
public final class StudentFactory {
    private StudentFactory() {}

    /** {@code first} 가 있으면 첫 호출에 그것을 주고(이미 만들어 둔 것), 그 뒤로는 {@code cl} 에서 새로 만든다. */
    public static Supplier<Adventure> of(ClassLoader cl, String className, Adventure first) {
        Adventure[] spare = {first};
        return () -> {
            Adventure a = spare[0];
            if (a != null) {
                spare[0] = null;
                return a;
            }
            try {
                return (Adventure) cl.loadClass(className).getDeclaredConstructor().newInstance();
            } catch (ReflectiveOperationException e) {
                Throwable cause = e instanceof java.lang.reflect.InvocationTargetException i && i.getCause() != null ? i.getCause() : e;
                if (cause instanceof RuntimeException r) throw r;
                if (cause instanceof Error r) throw r;
                throw new IllegalStateException(cause);
            }
        };
    }

    public static Supplier<Adventure> of(ClassLoader cl, String className) {
        return of(cl, className, null);
    }
}
