package kr.sandcorp.dungeon.backend;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.ResultActions;

/** 진도·별·힌트 기록과 서버 별 재판정. 모범 답안·순진한 풀이는 저장소 levels/ 의 것을 쓴다. */
class ProgressApiTest extends ApiTestBase {
    private static final String LEVEL = "level-001";
    private static final String ALL_EARNED = "{\"escape\":\"earned\",\"treasure\":\"earned\",\"code\":\"earned\"}";

    private static String levelFile(String suffix) throws Exception {
        return levelFile(LEVEL, suffix);
    }

    private static String levelFile(String level, String suffix) throws Exception {
        return Files.readString(Path.of(System.getProperty("levels.dir"), level + suffix));
    }

    private static String quote(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\"";
    }

    private ResultActions submit(MockHttpSession session, String levelId, String code, String claimed) throws Exception {
        String body = "{\"code\":" + quote(code) + (claimed == null ? "" : ",\"claimedStars\":" + claimed) + "}";
        return mvc.perform(post("/api/progress/levels/" + levelId + "/submissions").session(session).with(xsrf())
                .contentType("application/json").content(body));
    }

    @Test
    void faithfulSolutionEarnsAllThreeStarsAndIsSaved() throws Exception {
        MockHttpSession me = login("stud-a1");
        submit(me, LEVEL, levelFile(".solution.java"), ALL_EARNED)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("judged"))
                .andExpect(jsonPath("$.end").value("escaped"))
                .andExpect(jsonPath("$.stars.escape").value("earned"))
                .andExpect(jsonPath("$.stars.treasure").value("earned"))
                .andExpect(jsonPath("$.stars.code").value("earned"))
                .andExpect(jsonPath("$.corrected").value(false))
                .andExpect(jsonPath("$.progress.attempts").value(1))
                .andExpect(jsonPath("$.progress.fails").value(0));
    }

    @Test
    void claimingThreeStarsWithTheNaiveSolutionIsCorrectedByTheServer() throws Exception {
        MockHttpSession me = login("stud-a1");
        // 코드 줄 수 별은 3단계부터 시험한다: 3단계는 2단계를 풀어야 열린다
        jdbc.sql("""
                        INSERT INTO level_progress (user_id, level_id, star_escape, star_treasure, star_code, attempts, updated_at)
                        VALUES (:u, 'level-002', 1, 0, 0, 1, '2026-01-01T00:00:00Z')
                        """).param("u", studentA1).update();
        submit(me, "level-003", levelFile("level-003", ".naive.java"), ALL_EARNED)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.corrected").value(true))
                .andExpect(jsonPath("$.stars.escape").value("earned"))
                .andExpect(jsonPath("$.stars.code").value("missed"))
                .andExpect(jsonPath("$.missed.code").value(containsString("3줄 이하")))
                .andExpect(jsonPath("$.progress.stars.code").value(false))
                .andExpect(jsonPath("$.progress.stars.escape").value(true));
        // 저장된 것도 서버 판정이다
        mvc.perform(get("/api/progress").session(me))
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[?(@.levelId == 'level-003')].stars.code").value(contains(false)));
    }

    @Test
    void claimingStarsWithCodeThatNeverReachesTheExitEarnsNothing() throws Exception {
        MockHttpSession me = login("stud-a1");
        submit(me, LEVEL, "import kr.sandcorp.dungeon.*;\npublic class Lazy extends Adventure {\n    @Override\n    public void run() {\n        hero.step();\n    }\n}\n", ALL_EARNED)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.end").value("failed"))
                .andExpect(jsonPath("$.corrected").value(true))
                .andExpect(jsonPath("$.progress.fails").value(1))
                .andExpect(jsonPath("$.progress.stars.escape").value(false))
                .andExpect(jsonPath("$.progress.stars.treasure").value(false))
                .andExpect(jsonPath("$.progress.stars.code").value(false));
    }

    @Test
    void theSameFailingCodeSubmittedAgainCountsAsAnotherFailure() throws Exception {
        MockHttpSession me = login("stud-a1");
        String lazy = "import kr.sandcorp.dungeon.*;\npublic class Lazy extends Adventure {\n    @Override\n    public void run() {\n        hero.step();\n    }\n}\n";
        for (int i = 1; i <= 3; i++) {
            submit(me, LEVEL, lazy, null)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.progress.fails").value(i))
                    .andExpect(jsonPath("$.progress.compileErrors").value(0))
                    .andExpect(jsonPath("$.progress.attempts").value(i));
        }
    }

    @Test
    void starsOnlyGrowAndTheLastCodeIsTheLatestSubmission() throws Exception {
        MockHttpSession me = login("stud-a1");
        submit(me, LEVEL, levelFile(".solution.java"), null).andExpect(status().isOk());
        String naive = levelFile(".naive.java");
        submit(me, LEVEL, naive, null)
                .andExpect(jsonPath("$.stars.code").value("missed"))
                .andExpect(jsonPath("$.progress.stars.code").value(true))
                .andExpect(jsonPath("$.progress.attempts").value(2))
                .andExpect(jsonPath("$.progress.fails").value(0)) // 탈출은 했다: 별을 놓쳐도 실패 제출이 아니다
                .andExpect(jsonPath("$.progress.lastCode").value(naive));
    }

    @Test
    void progressFollowsTheAccountToAnotherSessionButNotToAnotherAccount() throws Exception {
        submit(login("stud-a1"), LEVEL, levelFile(".solution.java"), null).andExpect(status().isOk());
        // 다른 브라우저(새 세션)로 다시 로그인
        mvc.perform(get("/api/progress").session(login("stud-a1")))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].stars.escape").value(true))
                .andExpect(jsonPath("$[0].attempts").value(1));
        // 같은 반 다른 학생·다른 학원 학생은 자기 것만 본다
        mvc.perform(get("/api/progress").session(login("stud-a3"))).andExpect(jsonPath("$", hasSize(0)));
        mvc.perform(get("/api/progress").session(login("stud-b"))).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void codeThatReachesForTheSystemIsRefusedAndRecordsNothing() throws Exception {
        MockHttpSession me = login("stud-a1");
        String[] sneaky = {
            "System.exit(0);",
            "try { Runtime.getRuntime().exec(\"id\"); } catch (Exception e) { }",
            "new Thread(() -> {}).start();",
            "new java.io.File(\"/etc/passwd\").delete();",
            "Object o = hero.getClass();",
            "try { Class.forName(\"java.lang.System\"); } catch (Exception e) { }",
        };
        for (String stmt : sneaky) {
            String code = "import kr.sandcorp.dungeon.*;\npublic class Evil extends Adventure {\n    @Override\n    public void run() {\n        " + stmt + "\n    }\n}\n";
            submit(me, LEVEL, code, null).andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.message").value(containsString("쓸 수 없는 클래스")));
        }
        mvc.perform(get("/api/progress").session(me)).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void compileErrorIsRefusedAndRecordsNothing() throws Exception {
        MockHttpSession me = login("stud-a1");
        submit(me, LEVEL, "import kr.sandcorp.dungeon.*;\npublic class Broken extends Adventure {\n    public void run() { hero.step() }\n}\n", null)
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.message").value(containsString("컴파일 오류")));
        mvc.perform(get("/api/progress").session(me)).andExpect(jsonPath("$", hasSize(0)));
    }

    /** #211 2: 컴파일 오류만 되풀이하는 학생도 시도·실패로 남는다(코드는 싣지 않는다). */
    @Test
    void compileErrorRunsCountAsAttemptsAndFailsWithoutTouchingStarsOrLastCode() throws Exception {
        MockHttpSession me = login("stud-a1");
        for (int i = 1; i <= 3; i++) {
            mvc.perform(post("/api/progress/levels/" + LEVEL + "/compile-errors").session(me).with(xsrf()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.attempts").value(i))
                    .andExpect(jsonPath("$.fails").value(i))
                    .andExpect(jsonPath("$.compileErrors").value(i))
                    .andExpect(jsonPath("$.lastEnd").value("compile-error"))
                    .andExpect(jsonPath("$.lastCode").doesNotExist())
                    .andExpect(jsonPath("$.stars.escape").value(false));
        }
        // 풀이를 낸 뒤의 컴파일 오류는 그 코드·별을 지우지 않고 횟수만 늘린다
        submit(me, LEVEL, levelFile(".solution.java"), null).andExpect(status().isOk());
        mvc.perform(post("/api/progress/levels/" + LEVEL + "/compile-errors").session(me).with(xsrf()))
                .andExpect(jsonPath("$.attempts").value(5))
                .andExpect(jsonPath("$.compileErrors").value(4))
                .andExpect(jsonPath("$.stars.escape").value(true))
                .andExpect(jsonPath("$.lastCode").value(containsString("hero.")));
    }

    @Test
    void compileErrorRecordingNeedsALoginAnExistingLevelAndAnOpenLevel() throws Exception {
        mvc.perform(post("/api/progress/levels/" + LEVEL + "/compile-errors").with(xsrf())).andExpect(status().isUnauthorized());
        MockHttpSession me = login("stud-a1");
        mvc.perform(post("/api/progress/levels/level-999/compile-errors").session(me).with(xsrf())).andExpect(status().isNotFound());
        mvc.perform(post("/api/progress/levels/level-005/compile-errors").session(me).with(xsrf())).andExpect(status().isForbidden());
        mvc.perform(get("/api/progress").session(me)).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void endlessLoopEndsAsTimeoutWithoutHangingTheServer() throws Exception {
        MockHttpSession me = login("stud-a1");
        long t0 = System.nanoTime();
        submit(me, LEVEL, "import kr.sandcorp.dungeon.*;\npublic class Spin extends Adventure {\n    @Override\n    public void run() {\n        while (true) { }\n    }\n}\n", ALL_EARNED)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.end").value("timeout"))
                .andExpect(jsonPath("$.stars.escape").value("missed"))
                .andExpect(jsonPath("$.corrected").value(true))
                .andExpect(jsonPath("$.progress.attempts").value(1));
        assertEquals(true, (System.nanoTime() - t0) / 1_000_000_000L < 30, "무한 반복이 30초 안에 끝나야 한다");
    }

    @Test
    void unknownLevelAndOversizedCodeAndAnonymous() throws Exception {
        MockHttpSession me = login("stud-a1");
        submit(me, "level-9999", "x", null).andExpect(status().isNotFound());
        submit(me, LEVEL, "a".repeat(20_001), null).andExpect(status().isContentTooLarge());
        mvc.perform(post("/api/progress/levels/" + LEVEL + "/submissions").with(xsrf()).contentType("application/json").content("{\"code\":\"x\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/progress")).andExpect(status().isUnauthorized());
    }

    @Test
    void hintUseIsRecordedOncePerStageAndStarsAreUntouched() throws Exception {
        MockHttpSession me = login("stud-a1");
        submit(me, LEVEL, levelFile(".solution.java"), null).andExpect(status().isOk());
        for (String stage : new String[] {"line", "line", "skeleton", "teacher"}) {
            mvc.perform(post("/api/progress/levels/" + LEVEL + "/hints").session(me).with(xsrf()).contentType("application/json")
                            .content("{\"stage\":\"" + stage + "\"}"))
                    .andExpect(status().isOk());
        }
        mvc.perform(get("/api/progress").session(login("stud-a1")))
                .andExpect(jsonPath("$[0].hints", contains("line", "skeleton", "teacher")))
                .andExpect(jsonPath("$[0].stars.escape").value(true))
                .andExpect(jsonPath("$[0].stars.code").value(true));
    }

    @Test
    void hintsOnALevelWithoutSubmissionsStillShowUpAndBadStagesAreRefused() throws Exception {
        MockHttpSession me = login("stud-a2");
        mvc.perform(post("/api/progress/levels/" + LEVEL + "/hints").session(me).with(xsrf()).contentType("application/json").content("{\"stage\":\"line\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attempts").value(0))
                .andExpect(jsonPath("$.hints", contains("line")));
        mvc.perform(post("/api/progress/levels/" + LEVEL + "/hints").session(me).with(xsrf()).contentType("application/json").content("{\"stage\":\"answer\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/progress/levels/level-9999/hints").session(me).with(xsrf()).contentType("application/json").content("{\"stage\":\"line\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void deletingAnAccountDropsItsProgress() throws Exception {
        submit(login("stud-a1"), LEVEL, levelFile(".solution.java"), null).andExpect(status().isOk());
        jdbc.sql("DELETE FROM app_user WHERE id = :id").param("id", studentA1).update();
        assertEquals(0, jdbc.sql("SELECT COUNT(*) FROM level_progress").query(Integer.class).single());
    }
}
