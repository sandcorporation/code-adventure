package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/** 예외로 끝난 실행은 예외가 난 학생 소스 줄을 Trace 의 end.line 에 싣는다(#208 1). 마지막으로 실행한 줄과 다를 수 있다. */
class ExceptionLineTest {
    private static final String LEVEL = "{\"id\":\"t\",\"map\":[\"#########\",\"#S.....E#\",\"#########\"],\"turnLimit\":60,"
            + "\"doors\":[{\"x\":6,\"y\":1,\"open\":1,\"closed\":1}]}";

    /** 코드 앞 4줄(import 둘·class·run 선언) 뒤에 줄마다 한 문장을 둔다: body 의 첫 줄이 5번째 줄. */
    private static String src(String... body) {
        return "import kr.sandcorp.dungeon.*;\nimport java.util.*;\npublic class S extends Adventure {\n    @Override public void run() {\n"
                + String.join("\n", body) + "\n    }\n}\n";
    }

    private static Trace run(String source) throws Exception {
        return Simulation.run(Level.parse(LEVEL), JavaSource.load(source), source);
    }

    @Test
    void hero_call_exception_names_its_own_line_not_the_last_action() throws Exception {
        Trace t = run(src("hero.step();", "hero.step();", "boolean open = hero.isDoorOpen(2);"));
        assertEquals(Trace.End.EXCEPTION, t.end);
        assertEquals(7, t.exceptionLine);
        assertEquals(6, t.turns.get(t.turns.size() - 1).line(), "마지막 행동 줄은 6");
        assertTrue(t.toJson().contains("\"line\":7"), t.toJson());
    }

    @Test
    void student_code_exception_names_the_line_it_happened_on() throws Exception {
        Trace t = run(src("hero.step();", "int[] cells = new int[2];", "int zero = 0;", "hero.step();", "cells[3] = 10 / 1;"));
        assertEquals(Trace.End.EXCEPTION, t.end);
        assertEquals(9, t.exceptionLine);
        Trace d = run(src("hero.step();", "int zero = 0;", "", "int x = 5 / zero;"));
        assertEquals(8, d.exceptionLine);
        Trace n = run(src("hero.step();", "String s = null;", "hero.step();", "int n = s.length();"));
        assertEquals(8, n.exceptionLine);
    }

    @Test
    void exception_inside_a_student_method_names_the_line_inside_that_method() throws Exception {
        String source = "import kr.sandcorp.dungeon.*;\npublic class S extends Adventure {\n    int pick(int[] a) {\n        return a[5];\n    }\n"
                + "    @Override public void run() {\n        hero.step();\n        pick(new int[1]);\n    }\n}\n";
        Trace t = run(source);
        assertEquals(Trace.End.EXCEPTION, t.end);
        assertEquals(4, t.exceptionLine);
    }

    @Test
    void failed_runs_carry_no_end_line() throws Exception {
        Trace t = run(src("hero.step(2);"));
        assertEquals(Trace.End.FAILED, t.end);
        String end = t.toJson().substring(t.toJson().indexOf("\"end\":"));
        assertFalse(end.contains("\"line\""), end);
    }
}
