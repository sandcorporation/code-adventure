package kr.sandcorp.dungeon.backend;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.ResultActions;

/**
 * 서버 재판정도 보스 탈출 별에 그 층 개념을 본다(#189). 같은 우회 제출에 서버도 탈출 별을 주지 않고,
 * 이미 받은 별은 줄지 않는다. 판정은 엔진의 같은 코드(`ConceptUse`)다 — 우회 풀이 자체는 엔진 `BossConceptBypassTest` 가 본다.
 */
class BossConceptApiTest extends ApiTestBase {
    private static String file(String level, String suffix) throws Exception {
        return Files.readString(Path.of(System.getProperty("levels.dir"), level + suffix));
    }

    private static String quote(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\"";
    }

    private ResultActions submit(MockHttpSession session, String levelId, String code) throws Exception {
        return mvc.perform(post("/api/progress/levels/" + levelId + "/submissions").session(session).with(xsrf())
                .contentType("application/json").content("{\"code\":" + quote(code) + ",\"claimedStars\":{\"escape\":\"earned\"}}"));
    }

    /** 4층(61–79)을 3별로 끝내 보스방(80)이 열리게 한다. */
    private void openFloor4Boss() {
        for (int n = 61; n <= 79; n++) {
            jdbc.sql("""
                            INSERT INTO level_progress (user_id, level_id, star_escape, star_treasure, star_code, attempts, updated_at)
                            VALUES (:u, :l, 1, 1, 1, 1, '2026-01-01T00:00:00Z')
                            """).param("u", studentA1).param("l", "level-%03d".formatted(n)).update();
        }
    }

    @Test
    void floor3AnswerWithMoreRepeatsGetsNoEscapeStarOnTheFloor4Boss() throws Exception {
        openFloor4Boss();
        MockHttpSession me = login("stud-a1");
        String bypass = file("level-060", ".solution.java").replace("i < 120", "i < 300");
        submit(me, "level-080", bypass)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("judged"))
                .andExpect(jsonPath("$.end").value("escaped"))
                .andExpect(jsonPath("$.stars.escape").value("missed"))
                .andExpect(jsonPath("$.missed.escape").value(containsString("while")))
                .andExpect(jsonPath("$.corrected").value(true))
                .andExpect(jsonPath("$.progress.stars.escape").value(false));
    }

    @Test
    void theRealSolutionStillEarnsItAndAnEarnedStarDoesNotShrink() throws Exception {
        openFloor4Boss();
        MockHttpSession me = login("stud-a1");
        submit(me, "level-080", file("level-080", ".solution.java"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stars.escape").value("earned"))
                .andExpect(jsonPath("$.missed.escape").doesNotExist())
                .andExpect(jsonPath("$.progress.stars.escape").value(true));
        // 이어서 우회 제출을 해도 이미 받은 별은 그대로다
        submit(me, "level-080", file("level-060", ".solution.java").replace("i < 120", "i < 300"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stars.escape").value("missed"))
                .andExpect(jsonPath("$.progress.stars.escape").value(true));
    }

    @Test
    void theMissedMessageNamesTheConceptWithoutGivingTheAnswer() throws Exception {
        openFloor4Boss();
        MockHttpSession me = login("stud-a1");
        submit(me, "level-080", file("level-060", ".solution.java").replace("i < 120", "i < 300"))
                .andExpect(jsonPath("$.missed.escape").value(containsString("「while」")))
                .andExpect(jsonPath("$.missed.escape").value(not(containsString("hero"))));
    }
}
