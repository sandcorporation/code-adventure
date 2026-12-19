package kr.sandcorp.dungeon.backend;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.ResultActions;

/**
 * 잠긴 단계(앞 단계를 풀기 전의 일반 단계, 챕터 별 관문 전의 보스방, 챕터를 3별로 끝내기 전의 숨은 던전) 제출은 서버가 거절한다.
 * 열림 판정이 화면과 같은 것은 UnlockRulesTest 가 같은 표로 본다. 여기서는 API 에서 실제로 막히고 풀리는지 본다.
 */
class ProgressGateApiTest extends ApiTestBase {
    private static String solution(String levelId) throws Exception {
        return Files.readString(Path.of(System.getProperty("levels.dir"), levelId + ".solution.java"));
    }

    private static String quote(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\"";
    }

    private ResultActions submit(MockHttpSession session, String levelId) throws Exception {
        return mvc.perform(post("/api/progress/levels/" + levelId + "/submissions").session(session).with(xsrf())
                .contentType("application/json").content("{\"code\":" + quote(solution(levelId)) + "}"));
    }

    /** 단계 from–to 에 받은 별을 직접 적어 둔다(재판정을 거치지 않고 진도 상태만 만든다). */
    private void seedStars(long userId, int from, int to, boolean escape, boolean treasure, boolean code) {
        for (int n = from; n <= to; n++) {
            jdbc.sql("""
                            INSERT INTO level_progress (user_id, level_id, star_escape, star_treasure, star_code, attempts, updated_at)
                            VALUES (:u, :l, :e, :t, :c, 1, '2026-01-01T00:00:00Z')
                            """)
                    .param("u", userId)
                    .param("l", "level-%03d".formatted(n))
                    .param("e", escape ? 1 : 0)
                    .param("t", treasure ? 1 : 0)
                    .param("c", code ? 1 : 0)
                    .update();
        }
    }

    @Test
    void bossRoomIsRefusedBeforeTheChapterGateAndNothingIsRecorded() throws Exception {
        MockHttpSession me = login("stud-a1");
        submit(me, "level-020").andExpect(status().isForbidden()).andExpect(jsonPath("$.message").value(containsString("잠긴")));
        // 35별 — 관문(36)에 한 별 모자란다
        seedStars(studentA1, 1, 11, true, true, true);
        seedStars(studentA1, 12, 12, true, true, false);
        submit(me, "level-020").andExpect(status().isForbidden());
        mvc.perform(get("/api/progress").session(me)).andExpect(jsonPath("$", hasSize(12)));
    }

    @Test
    void bossRoomOpensAtTheChapterGate() throws Exception {
        MockHttpSession me = login("stud-a1");
        seedStars(studentA1, 1, 12, true, true, true); // 36별
        submit(me, "level-020")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("judged"))
                .andExpect(jsonPath("$.progress.levelId").value("level-020"));
    }

    @Test
    void hiddenDungeonNeedsEveryLevelOfTheChapterAtThreeStars() throws Exception {
        MockHttpSession me = login("stud-a1");
        submit(me, "level-901").andExpect(status().isForbidden());
        seedStars(studentA1, 1, 19, true, true, true);
        seedStars(studentA1, 20, 20, true, true, false); // 20번째가 2별이면 아직
        submit(me, "level-901").andExpect(status().isForbidden());
        jdbc.sql("UPDATE level_progress SET star_code = 1 WHERE user_id = :u AND level_id = 'level-020'").param("u", studentA1).update();
        submit(me, "level-901")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("judged"));
        // 챕터 2 의 숨은 던전은 챕터 2 를 끝내야 한다
        submit(me, "level-902").andExpect(status().isForbidden());
    }

    @Test
    void anotherStudentsStarsDoNotOpenTheGate() throws Exception {
        seedStars(studentA2, 1, 12, true, true, true);
        MockHttpSession me = login("stud-a1");
        submit(me, "level-020").andExpect(status().isForbidden());
    }

    /** 지도가 「잠김」으로 보이는 일반 단계(3, 5-1, 10-1)는 주소로 열어 낸 제출도 거절하고 아무것도 기록하지 않는다(#161). */
    @Test
    void lockedOrdinaryLevelsAreRefusedAndNothingIsRecorded() throws Exception {
        MockHttpSession me = login("stud-a1");
        for (String id : new String[] {"level-003", "level-081", "level-181"}) {
            submit(me, id).andExpect(status().isForbidden()).andExpect(jsonPath("$.message").value(containsString("잠긴")));
        }
        // 앞 단계에서 보물·코드 별만 받아도(탈출 별 없이) 다음 단계는 열리지 않는다
        seedStars(studentA1, 2, 2, false, true, true);
        submit(me, "level-003").andExpect(status().isForbidden());
        mvc.perform(get("/api/progress").session(me)).andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void anOrdinaryLevelOpensWhenTheOneBeforeItIsEscaped() throws Exception {
        MockHttpSession me = login("stud-a1");
        submit(me, "level-001").andExpect(status().isOk());
        seedStars(studentA1, 2, 2, true, false, false);
        submit(me, "level-003").andExpect(status().isOk()).andExpect(jsonPath("$.progress.levelId").value("level-003"));
        // 5층 첫 단계(81)는 앞 층 보스방(80)을 풀어야 열린다
        seedStars(studentA1, 80, 80, true, false, false);
        submit(me, "level-081").andExpect(status().isOk());
    }

    /** 강사·관리자 계정은 잠금 예외다(자기 진도·별은 그대로 쌓인다). 학생은 같은 단계가 막힌다. */
    @Test
    void staffAccountsAreExemptFromLocksButTheirProgressIsTheirOwn() throws Exception {
        submit(login("stud-a1"), "level-003").andExpect(status().isForbidden());
        for (String staff : new String[] {"inst-a1", "admin-a"}) {
            MockHttpSession me = login(staff);
            submit(me, "level-003").andExpect(status().isOk()).andExpect(jsonPath("$.progress.levelId").value("level-003"));
            submit(me, "level-020").andExpect(status().isOk());
            submit(me, "level-901").andExpect(status().isOk());
        }
        // 학생 쪽 진도·별은 강사가 풀어도 그대로다
        mvc.perform(get("/api/progress").session(login("stud-a1"))).andExpect(jsonPath("$", hasSize(0)));
    }

    /** 힌트 기록도 제출과 같은 잠김 판정이다: 학생이 잠긴 단계 주소로 보내면 진도 줄도 강사 호출도 생기지 않는다. */
    @Test
    void hintsOnALockedLevelAreRefusedForStudentsAndLeaveNoTrace() throws Exception {
        MockHttpSession me = login("stud-a1");
        for (String stage : new String[] {"line", "skeleton", "teacher"}) {
            mvc.perform(post("/api/progress/levels/level-005/hints").session(me).with(xsrf()).contentType("application/json").content("{\"stage\":\"" + stage + "\"}"))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.message").value(containsString("잠긴")));
        }
        mvc.perform(post("/api/progress/levels/level-901/hints").session(me).with(xsrf()).contentType("application/json").content("{\"stage\":\"teacher\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/progress").session(me)).andExpect(jsonPath("$", hasSize(0)));
        Integer calls = jdbc.sql("SELECT COUNT(*) FROM teacher_call WHERE user_id = :u").param("u", studentA1).query(Integer.class).single();
        org.junit.jupiter.api.Assertions.assertEquals(0, calls, "강사 호출이 생기면 안 된다");
        // 앞 단계를 풀면 열린다
        seedStars(studentA1, 4, 4, true, false, false);
        mvc.perform(post("/api/progress/levels/level-005/hints").session(me).with(xsrf()).contentType("application/json").content("{\"stage\":\"line\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void staffAccountsMayRecordHintsOnLockedLevels() throws Exception {
        MockHttpSession me = login("inst-a1");
        mvc.perform(post("/api/progress/levels/level-005/hints").session(me).with(xsrf()).contentType("application/json").content("{\"stage\":\"line\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void unknownLevelsAreNotFound() throws Exception {
        MockHttpSession me = login("stud-a1");
        mvc.perform(post("/api/progress/levels/level-9999/submissions").session(me).with(xsrf()).contentType("application/json").content("{\"code\":\"x\"}"))
                .andExpect(status().isNotFound());
    }
}
