package kr.sandcorp.dungeon.backend;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/** 로그인 시도 제한: 기본 설정은 연달아 5번 틀리면 10분 잠금. */
class LoginLockApiTest extends ApiTestBase {
    private static final int MAX = 5;

    private ResultActions tryLogin(String user, String password) throws Exception {
        return mvc.perform(post("/api/auth/login")
                .with(xsrf())
                .contentType("application/json")
                .content("{\"username\":\"" + user + "\",\"password\":\"" + password + "\"}"));
    }

    private void failTimes(String user, int n) throws Exception {
        for (int i = 0; i < n; i++) tryLogin(user, "wrong-pass-1").andExpect(status().isUnauthorized());
    }

    @Test
    void lockedAccountRejectsEvenTheRightPassword() throws Exception {
        failTimes("stud-a1", MAX);
        tryLogin("stud-a1", PASSWORD).andExpect(status().isTooManyRequests());
        tryLogin("stud-a1", "wrong-pass-1").andExpect(status().isTooManyRequests());
    }

    @Test
    void lockedStudentGetsTheRemainingLockTimeInRetryAfter() throws Exception {
        failTimes("stud-a1", MAX);
        // 화면이 잠금 시간을 글로 박아 두지 않고 이 값을 읽는다(기본 lock-duration 10분).
        String retryAfter = tryLogin("stud-a1", PASSWORD).andExpect(status().isTooManyRequests()).andReturn().getResponse().getHeader("Retry-After");
        long seconds = Long.parseLong(retryAfter);
        org.junit.jupiter.api.Assertions.assertTrue(seconds > 590 && seconds <= 600, "Retry-After=" + retryAfter);
    }

    @Test
    void belowTheLimitStillWorksAndSuccessResetsTheCount() throws Exception {
        failTimes("stud-a1", MAX - 1);
        tryLogin("stud-a1", PASSWORD).andExpect(status().isOk());
        // 성공으로 횟수가 0 이 됐으니 다시 MAX-1 번 틀려도 안 잠긴다.
        failTimes("stud-a1", MAX - 1);
        tryLogin("stud-a1", PASSWORD).andExpect(status().isOk());
    }

    @Test
    void otherStudentsInTheSameClassroomAreNotLocked() throws Exception {
        classrooms.addMember(classA1, studentA3);
        failTimes("stud-a1", MAX);
        tryLogin("stud-a1", PASSWORD).andExpect(status().isTooManyRequests());
        tryLogin("stud-a3", PASSWORD).andExpect(status().isOk());
        tryLogin("inst-a1", PASSWORD).andExpect(status().isOk());
    }

    @Test
    void lockEndsByItselfAndTheCountStartsOver() throws Exception {
        failTimes("stud-a1", MAX);
        jdbc.sql("UPDATE app_user SET locked_until = :t WHERE id = :id")
                .param("t", System.currentTimeMillis() - 1)
                .param("id", studentA1)
                .update();
        // 풀린 뒤 한 번 틀린다고 곧바로 다시 잠기지 않는다.
        tryLogin("stud-a1", "wrong-pass-1").andExpect(status().isUnauthorized());
        tryLogin("stud-a1", PASSWORD).andExpect(status().isOk());
    }

    @Test
    void unknownUsernameJustGets401() throws Exception {
        failTimes("ghost", MAX + 1);
        tryLogin("ghost", PASSWORD).andExpect(status().isUnauthorized());
    }

    @Test
    void adminUnlocksAnAccountInTheirAcademy() throws Exception {
        failTimes("stud-a1", MAX);
        var admin = login("admin-a");
        mvc.perform(post("/api/accounts/" + studentA1 + "/unlock").session(admin).with(xsrf()))
                .andExpect(status().isNoContent());
        tryLogin("stud-a1", PASSWORD).andExpect(status().isOk());
    }

    @Test
    void adminListShowsLockedFlagAndOthersDoNotSeeIt() throws Exception {
        failTimes("stud-a1", MAX);
        var admin = login("admin-a");
        mvc.perform(get("/api/accounts?role=STUDENT").session(admin))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$[?(@.username=='stud-a1')].locked").value(true))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$[?(@.username=='stud-a2')].locked").value(false));
        mvc.perform(post("/api/accounts/" + studentA1 + "/unlock").session(admin).with(xsrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/accounts/" + studentA1).session(admin))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.locked").value(false));
        mvc.perform(get("/api/me").session(login("stud-a1")))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.locked").doesNotExist());
    }

    @Test
    void unlockIsAdminOnlyAndStaysInsideTheAcademy() throws Exception {
        failTimes("stud-a1", MAX);
        mvc.perform(post("/api/accounts/" + studentA1 + "/unlock").with(xsrf())).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/accounts/" + studentA1 + "/unlock").session(login("inst-a1")).with(xsrf()))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/accounts/" + studentA1 + "/unlock").session(login("stud-a2")).with(xsrf()))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/accounts/" + studentA1 + "/unlock").session(login("admin-b")).with(xsrf()))
                .andExpect(status().isNotFound());
        tryLogin("stud-a1", PASSWORD).andExpect(status().isTooManyRequests());
    }

    @Test
    void resettingThePasswordAlsoUnlocks() throws Exception {
        failTimes("stud-a1", MAX);
        mvc.perform(put("/api/accounts/" + studentA1 + "/password")
                        .session(login("admin-a"))
                        .with(xsrf())
                        .contentType("application/json")
                        .content("{\"password\":\"another-pass-9\"}"))
                .andExpect(status().isNoContent());
        tryLogin("stud-a1", "another-pass-9").andExpect(status().isOk());
    }

    @Test
    void lockSurvivesInTheDatabase() throws Exception {
        failTimes("stud-a1", MAX);
        long until = jdbc.sql("SELECT locked_until FROM app_user WHERE id = :id")
                .param("id", studentA1)
                .query(Long.class)
                .single();
        org.junit.jupiter.api.Assertions.assertTrue(until > System.currentTimeMillis());
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
    }

    /** 한꺼번에 보내도 「연달아 5번」을 넘지 못한다: 시도를 먼저 세고 그 값으로 거절한다. */
    @Test
    void parallelWrongPasswordsCannotOutrunTheLimit() throws Exception {
        int threads = 40;
        var barrier = new java.util.concurrent.CyclicBarrier(threads);
        var pool = java.util.concurrent.Executors.newFixedThreadPool(threads);
        try {
            var jobs = new java.util.ArrayList<java.util.concurrent.Future<Integer>>();
            for (int i = 0; i < threads; i++) {
                jobs.add(pool.submit(() -> {
                    barrier.await();
                    return tryLogin("stud-a1", "wrong-pass-1").andReturn().getResponse().getStatus();
                }));
            }
            int unauthorized = 0;
            int limited = 0;
            for (var j : jobs) {
                int st = j.get(60, java.util.concurrent.TimeUnit.SECONDS);
                if (st == 401) unauthorized++;
                else if (st == 429) limited++;
            }
            org.junit.jupiter.api.Assertions.assertEquals(MAX, unauthorized, "비밀번호를 실제로 검사받은 횟수");
            org.junit.jupiter.api.Assertions.assertEquals(threads - MAX, limited);
        } finally {
            pool.shutdownNow();
        }
        tryLogin("stud-a1", PASSWORD).andExpect(status().isTooManyRequests());
    }

    @Test
    void studentsStillLockAfterTheLimit() throws Exception {
        failTimes("stud-a1", MAX);
        tryLogin("stud-a1", PASSWORD).andExpect(status().isTooManyRequests());
    }
}
