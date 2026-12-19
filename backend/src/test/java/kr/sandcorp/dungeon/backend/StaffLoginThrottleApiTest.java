package kr.sandcorp.dungeon.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

/**
 * 강사·관리자 로그인: 막지는 않고(학생이 잠가 둘 수 없게) 계정마다 「다음 시도 허용 시각」을 둔다.
 * 그 전에 온 시도는 비밀번호를 검사하지 않고 429 로 거절한다. 간격은 늘어나되 상한이 있다.
 * 여기서는 쿠키 없이(처음 보는 기기 칸(한 주소)) 센다. 기기별 칸은 {@link StaffLoginDeviceCookieApiTest}.
 * 시험이 시계에 기대지 않게 간격을 길게(1분 → 상한 4분) 두고, 시간이 흐른 것은 DB 의 허용 시각을 당겨 흉내 낸다.
 */
@TestPropertySource(
        properties = {
            "dungeon.security.login.staff-delay-step=1m",
            "dungeon.security.login.staff-delay-max=4m",
            "dungeon.security.login.staff-new-device-delay-max=4m"
        })
class StaffLoginThrottleApiTest extends ApiTestBase {
    private static final int MAX = 5;
    private static final long STEP_MS = 60_000;
    private static final long CAP_MS = 240_000;

    private ResultActions tryLogin(String user, String password) throws Exception {
        return mvc.perform(post("/api/auth/login")
                .with(xsrf())
                .contentType("application/json")
                .content("{\"username\":\"" + user + "\",\"password\":\"" + password + "\"}"));
    }

    private long nextLoginAt(String user) {
        return jdbc.sql("SELECT MAX(w.next_login_at) FROM staff_login_window w JOIN app_user u ON u.id = w.user_id WHERE u.username = :u").param("u", user).query(Long.class).optional().orElse(0L);
    }

    private void windowPasses(String user) {
        jdbc.sql("UPDATE staff_login_window SET next_login_at = 0 WHERE user_id = (SELECT id FROM app_user WHERE username = :u)").param("u", user).update();
    }

    /** 같은 계정에 동시 요청 수십 건을 보내도 비밀번호를 검사받는 것은 한도까지뿐이고 나머지는 거절이다. */
    @Test
    void parallelWrongPasswordsOnAStaffAccountAreCheckedOnlyUpToTheLimit() throws Exception {
        for (String staff : new String[] {"inst-a1", "admin-a"}) {
            int threads = 40;
            var barrier = new CyclicBarrier(threads);
            var pool = Executors.newFixedThreadPool(threads);
            try {
                var jobs = new ArrayList<Future<Integer>>();
                for (int i = 0; i < threads; i++) {
                    jobs.add(pool.submit(() -> {
                        barrier.await();
                        return tryLogin(staff, "wrong-pass-1").andReturn().getResponse().getStatus();
                    }));
                }
                int unauthorized = 0;
                int limited = 0;
                for (var j : jobs) {
                    int st = j.get(20, TimeUnit.SECONDS);
                    if (st == 401) unauthorized++;
                    else if (st == 429) limited++;
                }
                assertEquals(MAX, unauthorized, staff + ": 비밀번호를 실제로 검사받은 횟수");
                assertEquals(threads - MAX, limited, staff + ": 거절된 수");
            } finally {
                pool.shutdownNow();
            }
        }
    }

    @Test
    void attemptsInsideTheWindowAreRejectedWithoutCheckingEvenTheRightPassword() throws Exception {
        for (int i = 0; i < MAX; i++) tryLogin("inst-a1", "wrong-pass-1").andExpect(status().isUnauthorized());
        long next = nextLoginAt("inst-a1");
        tryLogin("inst-a1", PASSWORD).andExpect(status().isTooManyRequests()).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().exists("Retry-After"));
        tryLogin("inst-a1", "wrong-pass-1").andExpect(status().isTooManyRequests());
        assertEquals(next, nextLoginAt("inst-a1"), "거절된 시도는 허용 시각을 밀지 않는다");
        // 때가 되면 옳은 비밀번호가 들어가고 횟수가 지워진다
        windowPasses("inst-a1");
        tryLogin("inst-a1", PASSWORD).andExpect(status().isOk());
        for (int i = 0; i < MAX; i++) tryLogin("inst-a1", "wrong-pass-1").andExpect(status().isUnauthorized());
    }

    @Test
    void theIntervalGrowsButStopsAtTheCap() throws Exception {
        long[] expected = {STEP_MS, 2 * STEP_MS, CAP_MS, CAP_MS, CAP_MS};
        for (int i = 0; i < MAX - 1; i++) tryLogin("inst-a1", "wrong-pass-1").andExpect(status().isUnauthorized());
        for (long want : expected) {
            long before = System.currentTimeMillis();
            tryLogin("inst-a1", "wrong-pass-1").andExpect(status().isUnauthorized());
            long gap = nextLoginAt("inst-a1") - before;
            assertTrue(gap >= want && gap <= want + 5_000, "다음 허용까지 " + gap + "ms, 기대 " + want);
            windowPasses("inst-a1");
        }
    }

    @Test
    void aStudentHammeringStaffNeverLocksThemOutForGood() throws Exception {
        for (String staff : new String[] {"inst-a1", "admin-a"}) {
            for (int i = 0; i < MAX + 3; i++) {
                tryLogin(staff, "wrong-pass-1");
                windowPasses(staff);
            }
            tryLogin(staff, PASSWORD).andExpect(status().isOk());
        }
        long before = System.currentTimeMillis();
        tryLogin("inst-a1", "wrong-pass-1").andExpect(status().isUnauthorized());
        assertTrue(nextLoginAt("inst-a1") <= before, "성공하면 횟수가 지워져 다음 틀림은 간격이 없다");
    }

    @Test
    void resettingThePasswordClearsTheWait() throws Exception {
        for (int i = 0; i < MAX; i++) tryLogin("inst-a1", "wrong-pass-1");
        tryLogin("inst-a1", PASSWORD).andExpect(status().isTooManyRequests());
        mvc.perform(put("/api/accounts/" + instructorA1 + "/password")
                        .session(login("admin-a"))
                        .with(xsrf())
                        .contentType("application/json")
                        .content("{\"password\":\"another-pass-9\"}"))
                .andExpect(status().isNoContent());
        tryLogin("inst-a1", "another-pass-9").andExpect(status().isOk());
    }
}
