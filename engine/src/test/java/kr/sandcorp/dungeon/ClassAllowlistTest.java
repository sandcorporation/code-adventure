package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;
import javax.tools.JavaCompiler;
import javax.tools.ToolProvider;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

/** 서버 재판정의 클래스 허용 목록: 단계의 모범 답안·순진한 풀이는 통과하고, 시스템에 닿는 코드는 걸린다. */
class ClassAllowlistTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));

    static Stream<String> levelIds() throws IOException {
        return LevelsTest.levelIds();
    }

    /** 소스를 컴파일해 (클래스 이름 → 바이트) 를 돌려준다. */
    private static java.util.Map<String, byte[]> compile(String source) throws Exception {
        String name = java.util.regex.Pattern.compile("public\\s+class\\s+(\\w+)").matcher(source).results().findFirst().orElseThrow().group(1);
        Path dir = Files.createTempDirectory("allow");
        try {
            Path file = dir.resolve(name + ".java");
            Files.writeString(file, source);
            JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
            int rc = javac.run(null, null, null, "-g", "-proc:none", "-classpath", System.getProperty("java.class.path"), "-d", dir.toString(), file.toString());
            assertEquals(0, rc, "컴파일 실패");
            java.util.Map<String, byte[]> out = new java.util.TreeMap<>();
            try (var list = Files.list(dir)) {
                for (Path p : list.filter(f -> f.toString().endsWith(".class")).toList()) {
                    String f = p.getFileName().toString();
                    out.put(f.substring(0, f.length() - ".class".length()), Files.readAllBytes(p));
                }
            }
            return out;
        } finally {
            try (var walk = Files.walk(dir)) {
                walk.sorted(java.util.Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
            }
        }
    }

    private static List<String> violations(String source) throws Exception {
        var classes = compile(source);
        Set<String> own = new HashSet<>(classes.keySet());
        Set<String> bad = new java.util.TreeSet<>();
        for (byte[] bytes : classes.values()) bad.addAll(ClassAllowlist.violations(bytes, own));
        return List.copyOf(bad);
    }

    @ParameterizedTest(name = "{0} 모범 답안·순진한 풀이는 허용 목록 안")
    @MethodSource("levelIds")
    void levelSolutionsPass(String id) throws Exception {
        for (String kind : List.of("solution", "naive")) {
            List<String> bad = violations(Files.readString(LEVELS.resolve(id + "." + kind + ".java")));
            assertTrue(bad.isEmpty(), id + "." + kind + ".java 가 허용 밖 클래스를 쓴다: " + bad);
        }
    }

    private static String wrap(String body) {
        return "import kr.sandcorp.dungeon.*;\nimport java.util.*;\npublic class T extends Adventure {\n    @Override\n    public void run() {\n        " + body + "\n    }\n}\n";
    }

    @Test
    void collectionsLambdasEnumsAndStringConcatPass() throws Exception {
        String ok = """
                import kr.sandcorp.dungeon.*;
                import java.util.*;
                public class T extends Adventure {
                    enum Mode { A, B }
                    record Pt(int x, int y) {}
                    @Override
                    public void run() {
                        List<Integer> xs = new ArrayList<>(List.of(3, 1, 2));
                        Collections.sort(xs);
                        Map<String, Integer> m = new HashMap<>();
                        m.put("a" + xs.get(0), 1);
                        Runnable r = () -> hero.step();
                        r.run();
                        Mode mode = Mode.B;
                        switch (mode) { case A -> hero.step(); case B -> hero.rest(); }
                        Pt p = new Pt(1, 2);
                        StringBuilder sb = new StringBuilder().append(p.x()).append(p);
                        int n = Math.max(1, sb.length());
                        for (Enemy e : hero.scan()) { n += e.getDistance(); }
                    }
                }
                """;
        assertEquals(List.of(), violations(ok));
    }

    @Test
    void systemRuntimeThreadsFilesAndReflectionAreCaught() throws Exception {
        assertEquals(List.of("java/lang/System"), violations(wrap("System.exit(0);")).stream().filter(s -> s.equals("java/lang/System")).toList());
        for (String body : List.of(
                "System.exit(0);",
                "Runtime.getRuntime();",
                "new Thread(() -> {}).start();",
                "new java.io.File(\"x\").delete();",
                "java.nio.file.Files.exists(java.nio.file.Path.of(\"x\"));",
                "new java.net.Socket();",
                "Object c = hero.getClass();",
                "try { Class.forName(\"x\"); } catch (Exception e) { }",
                "new Scanner(\"x\");",
                "java.util.concurrent.Executors.newCachedThreadPool();",
                "kr.sandcorp.dungeon.Simulation.run(null, null);",
                "String s = Trace.End.ESCAPED.name();",
                "String s = System.getenv(\"HOME\");")) {
            assertTrue(!violations(wrap(body)).isEmpty(), body + " 가 걸러지지 않았다");
        }
    }

    @Test
    void judgeCliJudgesCleanCodeAndRefusesForbiddenCode() throws Exception {
        String level = Files.readString(LEVELS.resolve("level-003.json"));
        String solution = Files.readString(LEVELS.resolve("level-003.solution.java"));
        String ok = JudgeCli.judge(level, solution);
        assertTrue(ok.startsWith("{\"status\":\"judged\""), ok);
        assertTrue(ok.contains("\"stars\":{\"escape\":\"earned\",\"treasure\":\"earned\",\"code\":\"earned\"}"), ok);
        String bad = JudgeCli.judge(level, wrap("System.exit(0);"));
        assertTrue(bad.startsWith("{\"status\":\"forbidden\"") && bad.contains("java/lang/System"), bad);
        String broken = JudgeCli.judge(level, wrap("hero.step()"));
        assertTrue(broken.startsWith("{\"status\":\"compile-error\""), broken);
    }
}
