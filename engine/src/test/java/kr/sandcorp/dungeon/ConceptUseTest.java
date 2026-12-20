package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;

/**
 * 개념 판정({@link ConceptUse})을 코드 조각으로 본다. 걸음이 일어난 줄은 「hero 명령이 든 줄 가운데 NEVER 표시가 없는 줄」로 갈음한다
 * (NEVER 줄은 한 번도 안 도는 코드). 실제 실행으로 본 우회 풀이는 {@code BossConceptBypassTest}.
 */
class ConceptUseTest {
    private static final String[] COMMANDS = {".step(", ".turn(", ".turnLeft(", ".turnRight(", ".rest(", ".cast(", ".answer("};

    private static Set<Integer> ran(String src) {
        Set<Integer> out = new HashSet<>();
        String[] lines = src.split("\n", -1);
        for (int i = 0; i < lines.length; i++) {
            if (lines[i].contains("NEVER")) continue;
            for (String c : COMMANDS) if (lines[i].contains(c)) out.add(i + 1);
        }
        return out;
    }

    private static boolean used(String concept, String body) {
        String src = "import kr.sandcorp.dungeon.*;\nimport java.util.*;\npublic class S extends Adventure {\n" + body + "\n}\n";
        return ConceptUse.used(concept, src, ran(src), 0);
    }

    private static String run(String inside) {
        return "    public void run() {\n" + inside + "\n    }";
    }

    @Test
    void namesAreTheFloorPowers() {
        assertEquals("while", ConceptUse.nameOf("while"));
        assertEquals("배열·리스트", ConceptUse.nameOf("array"));
        assertEquals(null, ConceptUse.nameOf("nope"));
        assertThrows(IllegalArgumentException.class, () -> ConceptUse.used("nope", "", Set.of(), 0));
    }

    @Test
    void ifNeedsAStepInsideABranch() {
        assertTrue(used("if", run("if (hero.canStep()) { hero.step(); } else { hero.turnLeft(); }")));
        assertTrue(used("if", run("if (hero.canStep()) hero.step(); else hero.turnLeft();")));
        assertTrue(used("if", run("if (hero.isBlocked()) {\n hero.turnLeft();\n } else if (hero.isTrapAhead()) {\n hero.rest();\n }")));
        assertFalse(used("if", run("if (hero.canStep()) { }\n hero.step();")));
        assertFalse(used("if", run("if (false) {\n hero.step(); // NEVER\n }\n hero.turnLeft();")));
        assertFalse(used("if", run("if (hero.canStep()) { } hero.step();")), "한 줄에 안팎의 걸음이 섞이면 안이 아니다");
        // 갈림 안에서 부른 내 메서드의 걸음
        assertTrue(used("if", "    void go() {\n hero.step();\n }\n" + run("if (hero.canStep()) {\n go();\n }")));
        assertFalse(used("if", "    void go() {\n hero.step();\n }\n" + run("if (hero.canStep()) {\n }\n go();")), "갈림 밖에서만 부른 메서드");
    }

    @Test
    void whileNeedsAStepInsideALoop() {
        assertTrue(used("while", run("while (hero.canStep()) {\n hero.step();\n }")));
        assertTrue(used("while", run("int i = 0;\n do {\n hero.step();\n i++;\n } while (i < 3);")));
        assertTrue(used("while", run("while (true) {\n while (hero.canStep()) {\n hero.step();\n }\n hero.turnRight();\n }")));
        assertFalse(used("while", run("for (int i = 0; i < 300; i++) {\n hero.step();\n }")));
        assertFalse(used("while", run("int z = 0;\n while (z > 0) {\n z--;\n }\n for (int i = 0; i < 3; i++) {\n hero.step();\n }")));
        assertFalse(used("while", run("while (false) {\n hero.step(); // NEVER\n }\n hero.turnLeft();")));
        assertTrue(used("while", "    void go() {\n hero.step();\n }\n" + run("while (hero.canStep()) {\n go();\n }")));
        // 문자열·주석 속 while 은 구조가 아니다
        assertFalse(used("while", run("// while (x) { hero.step(); }\n String s = \"while (x) {\";\n hero.step();")));
    }

    @Test
    void variableMustReachAStepOrABranch() {
        assertTrue(used("variable", run("int n = 3;\n hero.step(n);")));
        assertTrue(used("variable", run("int n = hero.getShout();\n while (n > 0) {\n hero.step();\n n--;\n }")));
        assertTrue(used("variable", run("boolean wait = hero.isTrapAhead();\n if (wait) {\n hero.rest(2);\n }")));
        assertFalse(used("variable", run("int unused = 3;\n hero.step(1);")));
        assertFalse(used("variable", run("for (int i = 0; i < 3; i++) {\n hero.step();\n }")), "반복문 머리의 셈 변수는 변수 개념이 아니다");
        assertFalse(used("variable", run("int n = 3;\n hero.step(n); // NEVER")));
    }

    @Test
    void methodMustBeCalledAndMustStep() {
        assertTrue(used("method", "    void go() {\n hero.step();\n }\n" + run("go();")));
        assertFalse(used("method", "    void idle() {\n }\n" + run("idle();\n hero.step();")));
        assertFalse(used("method", run("hero.step();\n hero.turnLeft();")));
        assertFalse(used("method", "    void go() {\n hero.step(); // NEVER\n }\n" + run("hero.turnLeft();")), "부르지 않은 메서드");
        // 이벤트 메서드는 내가 만든 메서드로 치지 않는다
        assertFalse(used("method", "    public void onBlocked() {\n hero.turnLeft();\n }\n" + run("hero.turnLeft();")));
    }

    @Test
    void returnValueMustReachAStepOrABranch() {
        assertTrue(used("return", "    int f() {\n return 2;\n }\n" + run("hero.step(f());")));
        assertTrue(used("return", "    int dive() {\n int n = 0;\n hero.step();\n return n;\n }\n"
                + run("int total = 0;\n total += dive();\n hero.answer(total * 2);")));
        assertTrue(used("return", "    boolean ok() {\n return hero.canStep();\n }\n" + run("while (ok()) {\n hero.step();\n }")));
        assertFalse(used("return", "    int f() {\n return 2;\n }\n" + run("hero.step(2);")), "부르지 않은 값 메서드");
        assertFalse(used("return", "    int f() {\n return 2;\n }\n" + run("f();\n hero.step();")), "반환값을 어디에도 안 썼다");
        assertFalse(used("return", "    int f() {\n return 2;\n }\n" + run("int x = f();\n hero.step();")), "변수에 담고 안 썼다");
        assertFalse(used("return", "    void g() {\n hero.step();\n return;\n }\n" + run("g();")), "값 없는 return");
    }

    @Test
    void arrayOrListMustReachAStepOrABranch() {
        assertTrue(used("array", run("int[] xs = {1, 2};\n hero.step(xs[1]);")));
        assertTrue(used("array", run("for (int k : hero.getKeyOrder()) {\n hero.step(k);\n }")));
        assertTrue(used("array", run("List<Integer> l = new ArrayList<>();\n l.add(2);\n hero.step(l.get(0));")));
        assertTrue(used("array", "    void goX(int x) {\n hero.step(x);\n }\n" + run("int[] xs = {1, 2};\n goX(xs[1]);")));
        assertFalse(used("array", run("int[] unused = {1, 2};\n hero.step(3);")));
        assertFalse(used("array", run("List<Integer> unused = new ArrayList<>();\n hero.step(3);")));
        assertFalse(used("array", run("for (int i = 0; i < 3; i++) {\n hero.step();\n }")));
    }

    @Test
    void eventNeedsATurnInsideAHandlerTheEngineCalled() {
        String src = "import kr.sandcorp.dungeon.*;\npublic class S extends Adventure {\n public void onBlocked() { hero.turnLeft(); }\n public void run() { hero.step(); }\n}\n";
        assertTrue(ConceptUse.used("event", src, ran(src), 1));
        assertFalse(ConceptUse.used("event", src, ran(src), 0), "핸들러를 엔진이 부르지 않았다(run 에서 직접 부른 것도 같다)");
    }

    @Test
    void classNeedsAStepInsideAnotherClass() {
        String helper = "import kr.sandcorp.dungeon.*;\npublic class S extends Adventure {\n public void run() {\n new W().go(hero);\n }\n}\nclass W {\n void go(Hero h) {\n h.step();\n }\n}\n";
        assertTrue(ConceptUse.used("class", helper, ran(helper), 0));
        String empty = "import kr.sandcorp.dungeon.*;\npublic class S extends Adventure {\n public void run() {\n hero.step();\n }\n}\nclass W {\n void go(Hero h) {\n }\n}\n";
        assertFalse(ConceptUse.used("class", empty, ran(empty), 0));
        String nested = "import kr.sandcorp.dungeon.*;\npublic class S extends Adventure {\n static class W {\n void go(Hero h) {\n h.step();\n }\n }\n public void run() {\n new W().go(hero);\n }\n}\n";
        assertTrue(ConceptUse.used("class", nested, ran(nested), 0));
    }
}
