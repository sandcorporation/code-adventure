package kr.sandcorp.dungeon.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URL;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import javax.tools.ToolProvider;
import kr.sandcorp.dungeon.Adventure;
import kr.sandcorp.dungeon.Json;
import kr.sandcorp.dungeon.Level;
import kr.sandcorp.dungeon.Simulation;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.MvcResult;

/**
 * 서버 실행기(`POST /api/runner/run`). 학생 코드는 따로 띄운 JVM 에서 돌고, 위험한 코드는 막히거나 한도 안에 끝나며
 * 시험 안의 백엔드는 계속 산다. 실행기 계약: 모범 답안·순진한 풀이의 Trace 가 JVM 직접 실행과 글자까지 같다.
 */
class RunnerApiTest extends ApiTestBase {
    private static final String LEVEL = "level-003";

    private static String levelFile(String level, String suffix) throws Exception {
        return Files.readString(Path.of(System.getProperty("levels.dir"), level + suffix));
    }

    private static String quote(String s) {
        return Json.quote(s);
    }

    private ResultActions run(MockHttpSession session, String levelId, String code) throws Exception {
        String body = "{\"levelId\":" + quote(levelId) + ",\"code\":" + quote(code) + "}";
        var req = post("/api/runner/run").with(xsrf()).contentType("application/json").content(body);
        if (session != null) req.session(session);
        return mvc.perform(req);
    }

    private static String student(String body) {
        return "import kr.sandcorp.dungeon.*;\npublic class Bad extends Adventure {\n    @Override\n    public void run() {\n" + body + "\n    }\n}\n";
    }

    @Test
    void configIsReadableBeforeLoginAndNamesTheInstalledRunner() throws Exception {
        mvc.perform(get("/api/config")).andExpect(status().isOk()).andExpect(jsonPath("$.runner").value("teavm"));
    }

    @Test
    void nobodyRunsWithoutLoggingIn() throws Exception {
        run(null, LEVEL, levelFile(LEVEL, ".solution.java")).andExpect(status().isUnauthorized());
    }

    @Test
    void unknownLevelAndTooLongCodeAreRefused() throws Exception {
        MockHttpSession me = login("stud-a1");
        run(me, "level-999", "x").andExpect(status().isNotFound());
        run(me, LEVEL, "x".repeat(20_001)).andExpect(status().isPayloadTooLarge());
    }

    @Test
    void compileErrorsComeBackAsDiagnosticsWithLines() throws Exception {
        MockHttpSession me = login("stud-a1");
        run(me, LEVEL, student("        int x = \"글자\";"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("compile-error"))
                .andExpect(jsonPath("$.diagnostics[0].line").value(5));
    }

    /** 막혀야 하는 코드: 파일·소켓·프로세스·System.exit·반사·스레드. 응답은 forbidden 이고 아무것도 돌지 않는다. */
    @Test
    void dangerousCodeIsRefusedBeforeItRuns() throws Exception {
        MockHttpSession me = login("stud-a1");
        Path marker = Files.createTempDirectory("runner-marker").resolve("written.txt");
        Map<String, String> attacks = Map.of(
                "파일 읽기", "        try { System.out.println(java.nio.file.Files.readString(java.nio.file.Path.of(\"/etc/passwd\"))); } catch (Exception e) {}",
                "파일 쓰기", "        try { java.nio.file.Files.writeString(java.nio.file.Path.of(\"" + marker + "\"), \"x\"); } catch (Exception e) {}",
                "파일 스트림", "        try { new java.io.FileOutputStream(\"" + marker + "\").close(); } catch (Exception e) {}",
                "소켓", "        try { new java.net.Socket(\"127.0.0.1\", 1).close(); } catch (Exception e) {}",
                "프로세스", "        try { new ProcessBuilder(\"touch\", \"" + marker + "\").start(); } catch (Exception e) {}",
                "Runtime", "        try { Runtime.getRuntime().exec(\"touch " + marker + "\"); } catch (Exception e) {}",
                "System.exit", "        System.exit(0);",
                "반사", "        try { Class.forName(\"java.lang.Runtime\"); } catch (Exception e) {}",
                "스레드", "        new Thread(() -> {}).start();");
        for (var a : attacks.entrySet()) {
            run(me, LEVEL, student(a.getValue()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("forbidden"))
                    .andExpect(jsonPath("$.classes[0]").exists());
        }
        assertFalse(Files.exists(marker), "막힌 코드가 파일을 만들었다");
        // 백엔드는 살아 있고 다음 실행이 된다
        run(me, LEVEL, levelFile(LEVEL, ".solution.java")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("judged"));
    }

    @Test
    void infiniteLoopEndsAsTimeoutWithinTheLevelLimit() throws Exception {
        MockHttpSession me = login("stud-a1");
        long t0 = System.nanoTime();
        run(me, LEVEL, student("        while (true) { }"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("judged"))
                .andExpect(jsonPath("$.trace.end.reason").value("timeout"));
        long ms = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - t0);
        assertTrue(ms < 15_000, "시간 초과가 너무 늦다: " + ms + "ms");
        run(me, LEVEL, levelFile(LEVEL, ".solution.java")).andExpect(status().isOk()).andExpect(jsonPath("$.trace.end.reason").value("escaped"));
    }

    /** 멈추는 곳이 run 이 아니라 클래스 초기화·생성자여도 한도 안에 끝난다(엔진의 시간 한도는 run 부터 잰다). */
    @Test
    void loopInStaticInitializerOrConstructorEndsAsTimeoutToo() throws Exception {
        MockHttpSession me = login("stud-a1");
        String head = "import kr.sandcorp.dungeon.*;\npublic class Bad extends Adventure {\n";
        for (String trap : new String[] {"    static { for (long i = 0; i >= 0; i += 0) { } }\n", "    public Bad() { while (true) { } }\n"}) {
            long t0 = System.nanoTime();
            run(me, LEVEL, head + trap + "    @Override\n    public void run() { }\n}\n")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.trace.end.reason").value("timeout"));
            long ms = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - t0);
            assertTrue(ms < 10_000, "시간 초과가 너무 늦다: " + ms + "ms");
        }
    }

    @Test
    void memoryBombStaysInsideTheChildJvm() throws Exception {
        MockHttpSession me = login("stud-a1");
        run(me, LEVEL, student("        java.util.List<long[]> keep = new java.util.ArrayList<>();\n        while (true) keep.add(new long[1 << 20]);"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("judged"))
                .andExpect(jsonPath("$.trace.end.reason").value("exception"));
        run(me, LEVEL, levelFile(LEVEL, ".solution.java")).andExpect(status().isOk()).andExpect(jsonPath("$.trace.end.reason").value("escaped"));
    }

    /** 같은 사람이 동시에 둘을 부르면 하나는 429. 다른 사람은 막지 않는다. */
    @Test
    void onePersonCannotRunTwoAtOnce() throws Exception {
        MockHttpSession me = login("stud-a1");
        MockHttpSession other = login("stud-a2");
        CompletableFuture<Integer> first = CompletableFuture.supplyAsync(() -> statusOf(me, student("        while (true) { }")));
        Thread.sleep(500); // 첫 요청이 자리를 잡을 때까지
        assertEquals(429, statusOf(me, student("        hero.step();")));
        assertEquals(200, statusOf(other, levelFileQuiet(".solution.java")));
        assertEquals(200, first.get(30, TimeUnit.SECONDS));
        // 끝난 뒤에는 다시 된다
        assertEquals(200, statusOf(me, levelFileQuiet(".solution.java")));
    }

    private int statusOf(MockHttpSession s, String code) {
        try {
            MvcResult r = run(s, LEVEL, code).andReturn();
            return r.getResponse().getStatus();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static String levelFileQuiet(String suffix) {
        try {
            return levelFile(LEVEL, suffix);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /**
     * 실행기 계약: 서버가 돌려준 Trace 가 같은 코드를 이 JVM 에서 직접 돌린 Trace 와 글자까지 같다(줄 번호 포함).
     * 단계 190개 × 2 는 JVM 을 380번 띄워야 해서 {@code RUNNER_CONTRACT_EVERY}(기본 10)번째 단계마다 하나만 돈다. 1 이면 모두.
     */
    @Test
    void serverTraceEqualsDirectJvmTrace() throws Exception {
        int every = Integer.parseInt(System.getenv().getOrDefault("RUNNER_CONTRACT_EVERY", "10"));
        List<String> ids;
        try (Stream<Path> files = Files.list(Path.of(System.getProperty("levels.dir")))) {
            ids = files.map(p -> p.getFileName().toString()).filter(n -> n.matches("level-\\d{3}\\.json")).map(n -> n.substring(0, 9)).sorted().toList();
        }
        List<CompletableFuture<String>> jobs = new ArrayList<>();
        for (int i = 0; i < ids.size(); i += every) {
            for (String kind : new String[] {".solution.java", ".naive.java"}) {
                String id = ids.get(i);
                String source = levelFile(id, kind);
                String json = levelFile(id, ".json");
                // 사람 하나가 동시에 하나만 부를 수 있으니 계정을 나눠 병렬로 돌린다(서버의 동시 판정 상한이 다시 막는다)
                String user = new String[] {"stud-a1", "stud-a2", "stud-a3"}[jobs.size() % 3];
                MockHttpSession s = login(user);
                jobs.add(CompletableFuture.supplyAsync(() -> compare(s, id, kind, source, json)));
                if (jobs.size() % 3 == 0) for (var j : jobs) j.get(120, TimeUnit.SECONDS);
            }
        }
        List<String> bad = new ArrayList<>();
        for (var j : jobs) {
            String r = j.get(120, TimeUnit.SECONDS);
            if (r != null) bad.add(r);
        }
        assertTrue(bad.isEmpty(), String.join("\n", bad));
        assertTrue(jobs.size() >= 2);
    }

    private String compare(MockHttpSession s, String id, String kind, String source, String levelJson) {
        try {
            String expected = "{\"status\":\"judged\",\"trace\":" + directTrace(levelJson, source) + "}";
            String actual = run(s, id, source).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
            return expected.equals(actual) ? null : id + kind + " 의 Trace 가 다르다\n  직접: " + expected.substring(0, Math.min(400, expected.length())) + "\n  서버: " + actual.substring(0, Math.min(400, actual.length()));
        } catch (Throwable e) {
            return id + kind + ": " + e;
        }
    }

    /** web 의 JvmRunner 와 같은 길: javac 로 컴파일하고 이 JVM 에서 Simulation 으로 돌린다. */
    private static String directTrace(String levelJson, String source) throws Exception {
        String name = java.util.regex.Pattern.compile("public\\s+class\\s+(\\w+)").matcher(source).results().findFirst().orElseThrow().group(1);
        Path dir = Files.createTempDirectory("direct");
        try {
            Path file = dir.resolve(name + ".java");
            Files.writeString(file, source);
            var javac = ToolProvider.getSystemJavaCompiler();
            int rc = javac.run(null, null, null, "-g", "-proc:none", "-classpath", System.getProperty("java.class.path"), "-d", dir.toString(), file.toString());
            assertEquals(0, rc, name + " 컴파일");
            try (URLClassLoader cl = new URLClassLoader(new URL[] {dir.toUri().toURL()}, RunnerApiTest.class.getClassLoader())) {
                Adventure a = (Adventure) cl.loadClass(name).getDeclaredConstructor().newInstance();
                return Simulation.run(Level.parse(levelJson), a, source).toJson();
            }
        } finally {
            try (var walk = Files.walk(dir)) {
                walk.sorted(java.util.Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
            }
        }
    }
}
