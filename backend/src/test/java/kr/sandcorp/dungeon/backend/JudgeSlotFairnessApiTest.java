package kr.sandcorp.dungeon.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import kr.sandcorp.dungeon.Json;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;

/**
 * 채점 자리(동시 3)를 한 학생이 다 쥐지 못하게: 제출과 실행이 계정별로 같은 잠금을 쓴다 — 한 계정은 한 건만, 겹치면 429.
 */
class JudgeSlotFairnessApiTest extends ApiTestBase {
    private static final String LEVEL = "level-001";
    private static final String LOOP =
            "import kr.sandcorp.dungeon.*;\npublic class Bad extends Adventure {\n    @Override\n    public void run() {\n        while (true) { }\n    }\n}\n";

    private static String solution() {
        try {
            return Files.readString(Path.of(System.getProperty("levels.dir"), LEVEL + ".solution.java"));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private int submit(MockHttpSession s, String code) {
        return call(s, "/api/progress/levels/" + LEVEL + "/submissions", "{\"code\":" + Json.quote(code) + "}");
    }

    private int run(MockHttpSession s, String code) {
        return call(s, "/api/runner/run", "{\"levelId\":" + Json.quote(LEVEL) + ",\"code\":" + Json.quote(code) + "}");
    }

    private int call(MockHttpSession s, String url, String body) {
        try {
            return mvc.perform(post(url).session(s).with(xsrf()).contentType("application/json").content(body)).andReturn().getResponse().getStatus();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void oneAccountCannotSubmitTwiceAtOnce() throws Exception {
        MockHttpSession me = login("stud-a1");
        MockHttpSession other = login("stud-a2");
        CompletableFuture<Integer> first = CompletableFuture.supplyAsync(() -> submit(me, LOOP));
        Thread.sleep(500); // 첫 제출이 자리를 잡을 때까지
        assertEquals(429, submit(me, solution()), "같은 계정의 두 번째 제출");
        assertEquals(200, submit(other, solution()), "다른 학생은 막히지 않는다");
        assertEquals(200, first.get(30, TimeUnit.SECONDS));
        assertEquals(200, submit(me, solution()), "끝난 뒤에는 다시 된다");
    }

    @Test
    void submitAndRunShareOneLockPerAccount() throws Exception {
        MockHttpSession me = login("stud-a1");
        CompletableFuture<Integer> submitting = CompletableFuture.supplyAsync(() -> submit(me, LOOP));
        Thread.sleep(500);
        assertEquals(429, run(me, solution()), "제출 중에 실행");
        assertEquals(200, submitting.get(30, TimeUnit.SECONDS));

        CompletableFuture<Integer> running = CompletableFuture.supplyAsync(() -> run(me, LOOP));
        Thread.sleep(500);
        assertEquals(429, submit(me, solution()), "실행 중에 제출");
        assertEquals(200, running.get(30, TimeUnit.SECONDS));
    }

    @Test
    void theRefusalSaysSoInKorean() throws Exception {
        MockHttpSession me = login("stud-a1");
        CompletableFuture<Integer> first = CompletableFuture.supplyAsync(() -> submit(me, LOOP));
        Thread.sleep(500);
        String body = mvc.perform(post("/api/progress/levels/" + LEVEL + "/submissions").session(me).with(xsrf()).contentType("application/json")
                        .content("{\"code\":" + Json.quote(solution()) + "}"))
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertTrue(body.contains("이미") && body.contains("끝난 뒤"), body);
        first.get(30, TimeUnit.SECONDS);
    }

    /** 한 학생이 제출·실행을 한꺼번에 몰아 보내도 자리는 하나만 쥐고, 같이 낸 다른 둘은 바로 채점된다. */
    @Test
    void threeStudentsAtOnceOneCannotHoldAllSlots() throws Exception {
        MockHttpSession a = login("stud-a1");
        MockHttpSession b = login("stud-a2");
        MockHttpSession c = login("stud-a3");
        List<CompletableFuture<Integer>> flood = new ArrayList<>();
        for (int i = 0; i < 3; i++) flood.add(CompletableFuture.supplyAsync(() -> submit(a, LOOP)));
        for (int i = 0; i < 2; i++) flood.add(CompletableFuture.supplyAsync(() -> run(a, LOOP)));
        Thread.sleep(700);
        long t0 = System.nanoTime();
        CompletableFuture<Integer> fb = CompletableFuture.supplyAsync(() -> submit(b, solution()));
        CompletableFuture<Integer> fc = CompletableFuture.supplyAsync(() -> run(c, solution()));
        assertEquals(200, fb.get(30, TimeUnit.SECONDS));
        assertEquals(200, fc.get(30, TimeUnit.SECONDS));
        long ms = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - t0);
        assertTrue(ms < 8_000, "다른 학생이 자리를 기다렸다: " + ms + "ms");
        int through = 0;
        int refused = 0;
        for (var f : flood) {
            int status = f.get(30, TimeUnit.SECONDS);
            if (status == 429) refused++;
            else if (status == 200) through++;
        }
        assertEquals(1, through, "한 계정이 쥔 자리");
        assertEquals(4, refused);
    }
}
