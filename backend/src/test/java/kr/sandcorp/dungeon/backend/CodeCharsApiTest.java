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
import kr.sandcorp.dungeon.SourceChars;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.ResultActions;

/**
 * 원문 어디든 허용 목록(인쇄 가능한 ASCII·탭·줄바꿈·한글) 밖의 글자가 있으면 제출·서버 실행 모두 422(#200 5).
 * javac 는 무시 글자를 빼고 읽고 결합 부호·서로게이트를 식별자로 받는데 판정기는 거기서 끊어, 같은 소스를 둘이 다르게 읽는 길이 15–18바퀴 내리 나왔다.
 */
class CodeCharsApiTest extends ApiTestBase {
    private static String solution(String level) throws Exception {
        return Files.readString(Path.of(System.getProperty("levels.dir"), level + ".solution.java"));
    }

    /** 18바퀴 꼴(무시 글자·결합 부호·서로게이트 쌍. 짝 없는 서로게이트는 UTF-8 로 못 보내 엔진 시험이 맡는다)과 글·주석 안의 비한글 글자. */
    private static final List<String> SHAPES = List.of(
            "        // void go­while() {}\n",
            "        // void go​while() {}\n",
            "        // void go﻿while() {}\n",
            "        // void gówhile() {}\n",
            "        // 😀\n",
            "        String s = \"café\";\n");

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
            submit(me, "level-001", inject(base, shape))
                    .andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.message").value(SourceChars.NOT_ALLOWED_MESSAGE))
                    .andExpect(jsonPath("$.message").value(containsString("쓸 수 없는 글자")));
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
                    .andExpect(jsonPath("$.message").value(SourceChars.NOT_ALLOWED_MESSAGE));
        }
    }

    @Test
    void hangulIdentifiersStringsAndCommentsStillPass() throws Exception {
        MockHttpSession me = login("stud-a1");
        String code = inject(solution("level-001"), "        int 걸음수 = 1; // 한글 주석 ㄱㅏ\n        String 이름 = \"한글\";\n");
        submit(me, "level-001", code).andExpect(status().isOk());
        run(me, "level-001", code).andExpect(status().isOk());
    }
}
