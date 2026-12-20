package kr.sandcorp.dungeon.backend;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import kr.sandcorp.dungeon.Json;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.ResultActions;

/**
 * 원문에 역슬래시 + u 가 한 번이라도 있으면 제출·서버 실행 모두 422 로 거절한다(#198). javac 의 글자 풀기(JLS §3.3)를 손으로 흉내 내다
 * 15·16·17바퀴 내리 판정기와 javac 가 갈렸으므로 흉내를 그만뒀다 — 별도 제출 횟수도 남기지 않는다.
 */
class UnicodeEscapeApiTest extends ApiTestBase {
    private static String solution(String level) throws Exception {
        return Files.readString(Path.of(System.getProperty("levels.dir"), level + ".solution.java"));
    }

    /** 17·16·15바퀴 꼴과 글 안의 보통 이스케이프. 테스트 소스에서 역슬래시를 두 번 써서 값에 한 번만 들어가게 한다. */
    private static final List<String> SHAPES = List.of(
            "        // \\u005c\\\\\\u000a while (true) { hero.step(); }\n",
            "        /*\\u005c\\u002a/ hero.turnLeft(); /**/\n",
            "        /*\\u002a/ hero.turnLeft(); /**/\n",
            "        String s = \"caf\\u00e9\";\n",
            "        char c = '\\u0041';\n");

    private static String inject(String code, String shape) {
        String head = "    public void run() {\n";
        int at = code.indexOf(head);
        if (at < 0) throw new IllegalStateException("run() 머리를 못 찾았다");
        return code.substring(0, at + head.length()) + shape + code.substring(at + head.length());
    }

    private ResultActions submit(MockHttpSession s, String level, String code) throws Exception {
        return mvc.perform(post("/api/progress/levels/" + level + "/submissions").session(s).with(xsrf())
                .contentType("application/json").content("{\"code\":" + Json.quote(code) + "}"));
    }

    private ResultActions run(MockHttpSession s, String level, String code) throws Exception {
        return mvc.perform(post("/api/runner/run").session(s).with(xsrf())
                .contentType("application/json").content("{\"levelId\":" + Json.quote(level) + ",\"code\":" + Json.quote(code) + "}"));
    }

    @Test
    void everyShapeIsRejectedOnSubmitWithoutCountingAnAttempt() throws Exception {
        MockHttpSession me = login("stud-a1");
        String base = solution("level-001");
        for (String shape : SHAPES) {
            String code = inject(base, shape);
            assertEquals(true, code.contains("\\u"), shape);
            submit(me, "level-001", code)
                    .andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.message").value(containsString("역슬래시")));
        }
        Integer attempts = jdbc.sql("SELECT COUNT(*) FROM level_progress WHERE user_id = :u AND level_id = 'level-001'").param("u", studentA1).query(Integer.class).single();
        assertEquals(0, attempts, "거절된 제출은 제출 횟수도 별도 남기지 않는다");
    }

    @Test
    void everyShapeIsRejectedOnServerRun() throws Exception {
        MockHttpSession me = login("stud-a1");
        String base = solution("level-001");
        for (String shape : SHAPES) {
            run(me, "level-001", inject(base, shape))
                    .andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.message").value(containsString("역슬래시")));
        }
    }

    @Test
    void theModelSolutionStillWorks() throws Exception {
        MockHttpSession me = login("stud-a1");
        submit(me, "level-001", solution("level-001")).andExpect(status().isOk());
    }
}
