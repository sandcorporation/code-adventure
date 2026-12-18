package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * 브라우저가 쓰는 낱말 분석기(LexConcepts)가 JVM 의 구문 분석기(Concepts, JavaParser)와 같은 개념·줄 수를 내는지 본다:
 * 모든 단계의 모범 답안·순진한 풀이, 그리고 주석·문자열 속 낱말처럼 낱말만으로 속기 쉬운 조각들.
 */
class ConceptsParityTest {
    private static void same(String label, String src) {
        Concepts jvm = Concepts.analyze(src);
        assertNotNull(jvm, label + " 를 JavaParser 가 못 읽었다");
        LexConcepts lex = LexConcepts.analyze(src);
        assertEquals(jvm.used, lex.used, label + " 개념");
        assertEquals(jvm.lines, lex.lines, label + " 줄 수");
    }

    private static String wrap(String body) {
        return "import kr.sandcorp.dungeon.Adventure;\npublic class S extends Adventure {\n    public void run() {\n" + body + "\n    }\n}\n";
    }

    @Test
    void everyLevelAnswer() throws IOException {
        Path dir = Path.of(System.getProperty("levels.dir"));
        List<Path> files = new ArrayList<>();
        try (Stream<Path> s = Files.list(dir)) {
            s.filter(p -> p.getFileName().toString().endsWith(".java")).sorted().forEach(files::add);
        }
        assertTrue(files.size() >= 2, "levels/ 에 답안이 없다");
        for (Path p : files) same(p.getFileName().toString(), Files.readString(p));
    }

    @Test
    void wordsInCommentsAndStringsDoNotCount() {
        same("주석·문자열", wrap("""
                // for while if else switch do return
                /* for (;;) { while (x) {} }
                   int[] a = new int[3]; */
                String s = "for (;;) if else while do switch -> return new int[2]";
                char c = '"';
                String t = \"\"\"
                    for while
                    if (x) { return 1; }
                    \"\"\";
                hero.step();
                """));
    }

    @Test
    void loopsAndBranches() {
        same("for", wrap("for (int i = 0; i < 3; i++) { hero.step(); }"));
        same("for 머리 없음", wrap("for (;;) { hero.step(); break; }"));
        same("foreach", wrap("int[] xs = {1, 2}; for (int x : xs) { hero.step(); }"));
        same("foreach 제네릭", wrap("java.util.List<java.util.List<?>> xs = null; for (java.util.List<?> l : xs) { hero.step(); }"));
        same("for 삼항", wrap("boolean b = true; for (int i = b ? 1 : 2; i < 3; i++) { hero.step(); }"));
        same("while", wrap("int i = 0; while (i < 3) { hero.step(); i++; }"));
        same("do while", wrap("int i = 0; do { hero.step(); i++; } while (i < 3);"));
        same("do 안의 while", wrap("int i = 0; do { while (i < 1) { i++; } i++; } while (i < 3);"));
        same("do 한 문장", wrap("int i = 0; do i++; while (i < 3);"));
        same("do while 뒤 while", wrap("int i = 0; do { i++; } while (i < 3); while (i < 5) { i++; }"));
        same("if else", wrap("if (true) hero.step(); else hero.turnLeft();"));
        same("else if", wrap("int a = 1; if (a == 0) { hero.step(); } else if (a == 1) { hero.turnLeft(); }"));
        same("if 만", wrap("if (true) { hero.step(); }"));
    }

    @Test
    void switchStatementVersusExpression() {
        same("switch 문", wrap("int a = 1; switch (a) { case 1: hero.step(); break; default: break; }"));
        same("switch 화살표 문", wrap("int a = 1; switch (a) { case 1 -> hero.step(); default -> {} }"));
        same("switch 식", wrap("int a = 1; int b = switch (a) { case 1 -> 2; default -> 3; };"));
        same("switch 식 return", wrap("int a = 1; int r = switch (a) { case 1: yield 5; default: yield 6; };"));
        same("switch 문 속 switch 식", wrap("int a = 1; switch (a) { case 1: int q = switch (a) { default -> 1; }; break; default: break; }"));
        same("case 뒤 변수", wrap("int a = 1; switch (a) { case 1: int y = 2; hero.step(); break; default: break; }"));
    }

    @Test
    void lambdasAndMethodsAndClasses() {
        same("람다", wrap("Runnable r = () -> hero.step(); r.run();"));
        same("람다 블록", wrap("Runnable r = () -> { hero.step(); }; r.run();"));
        same("switch 화살표는 람다 아님", wrap("int a = 1; switch (a) { case 1 -> hero.step(); default -> hero.turnLeft(); }"));
        same("case 안 람다", wrap("int a = 1; switch (a) { case 1 -> { Runnable r = () -> hero.step(); r.run(); } default -> {} }"));
        same("감소 뒤 비교", wrap("int i = 3; while (i-- > 0) { hero.step(); }"));
        same("메서드 참조", wrap("Runnable r = hero::step; r.run();"));
        same("다른 메서드", """
                import kr.sandcorp.dungeon.Adventure;
                public class S extends Adventure {
                    void go(int n) { for (int i = 0; i < n; i++) hero.step(); }
                    public void run() { go(2); }
                }
                """);
        same("run 만 다른 매개변수", """
                import kr.sandcorp.dungeon.Adventure;
                public class S extends Adventure {
                    public void run(int a) { }
                    public void run() { hero.step(); }
                }
                """);
        same("반환값 있는 메서드", """
                import kr.sandcorp.dungeon.Adventure;
                public class S extends Adventure {
                    int two() { return 2; }
                    java.util.List<String> names() { return null; }
                    int[] arr() { return null; }
                    public void run() { return; }
                }
                """);
        same("return 빈 것만", wrap("if (true) { return; } hero.step();"));
        same("람다 안 return", wrap("java.util.function.Supplier<Integer> f = () -> { return 1; }; hero.step();"));
        same("클래스 둘", """
                import kr.sandcorp.dungeon.Adventure;
                public class S extends Adventure {
                    public void run() { hero.step(); }
                }
                class Helper { int x; }
                """);
        same("안쪽 클래스·인터페이스", """
                import kr.sandcorp.dungeon.Adventure;
                public class S extends Adventure {
                    interface Walk { void go(); }
                    enum Mode { A, B }
                    record P(int x, int y) {}
                    public void run() { hero.step(); }
                }
                """);
        same("지역 클래스", wrap("class L { void a() {} } hero.step();"));
        same("익명 클래스", wrap("Runnable r = new Runnable() { public void run() { hero.step(); } }; r.run();"));
        same("Foo.class", wrap("Class<?> c = String.class; Class<?> d = int.class; hero.step();"));
        same("생성자와 필드", """
                import kr.sandcorp.dungeon.Adventure;
                public class S extends Adventure {
                    int n = Math.max(1, 2);
                    S() { }
                    public void run() { hero.step(); }
                }
                """);
    }

    @Test
    void variablesAndArrays() {
        same("변수 없음", wrap("hero.step();"));
        same("기본형", wrap("int a = 1; hero.step();"));
        same("선언만", wrap("int a; a = 2; hero.step();"));
        same("대입은 선언 아님", wrap("int a = 0; a = 2; a += 1; hero.step();"));
        same("var", wrap("var a = 1; hero.step();"));
        same("final", wrap("final int a = 1; hero.step();"));
        same("제네릭", wrap("java.util.Map<String, java.util.List<Integer>> m = null; hero.step();"));
        same("배열 형", wrap("String[] a = null; int[][] b = null; hero.step();"));
        same("호출 문장은 선언 아님", wrap("hero.step(); hero.turnLeft();"));
        same("for 머리 변수", wrap("for (int i = 0; i < 2; i++) hero.step();"));
        same("for 머리 변수 없음", wrap("int i; for (i = 0; i < 2; i++) hero.step();"));
        same("foreach 변수", wrap("int[] xs = null; for (int x : xs) hero.step();"));
        same("try 자원", wrap("try (java.io.StringReader r = new java.io.StringReader(\"\")) { hero.step(); } catch (Exception e) { }"));
        same("catch 만", wrap("try { hero.step(); } catch (Exception e) { }"));
        same("람다 매개변수", wrap("java.util.function.IntUnaryOperator f = x -> x; hero.step();"));
        same("배열 new", wrap("hero.step(); Object o = new int[3];"));
        same("배열 new 초기화", wrap("Object o = new int[] {1, 2}; hero.step();"));
        same("배열 new 다차원 클래스", wrap("Object o = new String[2][2]; hero.step();"));
        same("배열 초기화만", wrap("int[] a = {1, 2}; hero.step();"));
        same("객체 new", wrap("Object o = new Object(); hero.step();"));
        same("제네릭 new", wrap("Object o = new java.util.ArrayList<String>(); hero.step();"));
        same("instanceof 패턴", wrap("Object o = null; if (o instanceof String s) { hero.step(); }"));
    }

    @Test
    void lineCounting() {
        same("빈 줄·주석 줄 제외", wrap("hero.step();\n\n   // 쉬는 줄\n   /* 여럿\n 줄 */\n hero.step(); // 꼬리"));
        same("한 줄에 여럿", wrap("hero.step(); hero.step(); hero.step();"));
        same("여러 줄 문장", wrap("hero\n  .step\n  ();"));
        same("run 이 비었다", wrap(""));
        same("run 한 줄 안에 모두", "import kr.sandcorp.dungeon.Adventure;\npublic class S extends Adventure { public void run() { hero.step(); } }\n");
        same("텍스트 블록 여러 줄", wrap("String t = \"\"\"\n  a\n  b\n  \"\"\";\nhero.step();"));
        same("CRLF", wrap("hero.step();\n\n hero.step();").replace("\n", "\r\n"));
        same("줄 끝 주석 속 따옴표", wrap("hero.step(); // \"\n hero.step(); /* ' */"));
        same("중괄호 모양 글자", wrap("char a = '{'; String b = \"}\"; hero.step();"));
    }

    @Test
    void sourcesWithoutRun() {
        String src = "public class S {\n    int f() { return 1; }\n}\n";
        Concepts jvm = Concepts.analyze(src);
        LexConcepts lex = LexConcepts.analyze(src);
        assertEquals(jvm.used, lex.used);
        assertEquals(jvm.lines, lex.lines);
    }
}
