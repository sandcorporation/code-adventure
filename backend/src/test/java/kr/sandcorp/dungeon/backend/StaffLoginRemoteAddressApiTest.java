package kr.sandcorp.dungeon.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import jakarta.servlet.http.Cookie;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * 「처음 보는 기기」 칸은 원격 주소별로 나뉜다(#146): 한 학생 PC 의 스크립트가 강사·관리자 아이디를 두드려도 막히는 것은 그 PC 의 주소 칸뿐이고,
 * 다른 주소(쿠키 없는 강사 PC)는 바로 들어간다. 기기 칸에서 5회 넘게 틀리면 그 쿠키는 철회되어 처음 보는 기기로 취급된다.
 * X-Forwarded-For 는 DUNGEON_TLS_PROXY=true 일 때만 믿는다.
 */
abstract class StaffLoginRemoteAddressSupport extends ApiTestBase {
    static final String DEVICE = "device";
    static final String STUDENT_PC = "10.0.0.50";
    static final String INSTRUCTOR_PC = "10.0.0.7";

    MockHttpServletRequestBuilder loginRequest(String user, String password, Cookie device, String remoteAddr, String forwardedFor) {
        var request = post("/api/auth/login")
                .with(xsrf())
                .with(r -> {
                    r.setRemoteAddr(remoteAddr);
                    return r;
                })
                .contentType("application/json")
                .content("{\"username\":\"" + user + "\",\"password\":\"" + password + "\"}");
        if (forwardedFor != null) request.header("X-Forwarded-For", forwardedFor);
        return device == null ? request : request.cookie(device);
    }

    MvcResult tryLogin(String user, String password, Cookie device, String remoteAddr) throws Exception {
        return mvc.perform(loginRequest(user, password, device, remoteAddr, null)).andReturn();
    }

    int status(String user, String password, Cookie device, String remoteAddr, String forwardedFor) throws Exception {
        return mvc.perform(loginRequest(user, password, device, remoteAddr, forwardedFor)).andReturn().getResponse().getStatus();
    }

    Cookie browserOf(String user, String remoteAddr) throws Exception {
        var result = tryLogin(user, PASSWORD, null, remoteAddr);
        assertEquals(200, result.getResponse().getStatus());
        return result.getResponse().getCookie(DEVICE);
    }

    long revokedRows(String user) {
        return jdbc.sql("SELECT COUNT(*) FROM staff_device_revoked WHERE user_id = (SELECT id FROM app_user WHERE username = :u)").param("u", user).query(Long.class).single();
    }

    void windowsPass(String user) {
        jdbc.sql("UPDATE staff_login_window SET next_login_at = 0 WHERE user_id = (SELECT id FROM app_user WHERE username = :u)").param("u", user).update();
    }

    /**
     * 주소 칸(처음 보는 기기)의 다음 시도 허용 시각을 한 분 뒤로 박는다. 칸의 창은 시각으로 닫히므로(250ms 에서 두 배씩), 두드림이 창을 다시 걸기 전의
     * 틈(느린 러너에서 몇십 ms)에 온 올바른 비밀번호는 정상으로 200 이 된다 — 「그 PC 는 막혀 있다」를 보는 시험이 그 틈에 기대지 않게 한다.
     */
    void holdAddressWindows(String user) {
        jdbc.sql("UPDATE staff_login_window SET next_login_at = :until WHERE device_id LIKE 'ip:%' AND next_login_at IS NOT NULL"
                        + " AND user_id = (SELECT id FROM app_user WHERE username = :u)")
                .param("until", System.currentTimeMillis() + 60_000)
                .param("u", user)
                .update();
    }

    /** 학생 PC 의 스크립트: 강사 아이디로 50ms 마다 틀린 비밀번호를 보낸다. 제한에 닿을 때까지 기다렸다가 돌려준다. */
    AutoCloseable hammer(String user, String remoteAddr, String forwardedFor) throws Exception {
        var stop = new AtomicBoolean();
        var rejected = new AtomicInteger();
        var thread = new Thread(() -> {
            while (!stop.get()) {
                try {
                    if (status(user, "wrong-pass-1", null, remoteAddr, forwardedFor) == 429) rejected.incrementAndGet();
                    Thread.sleep(50);
                } catch (InterruptedException e) {
                    return;
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }
        });
        thread.start();
        long deadline = System.currentTimeMillis() + 10_000;
        while (rejected.get() < 3 && System.currentTimeMillis() < deadline) Thread.sleep(20);
        assertTrue(rejected.get() >= 3, "스크립트가 제한에 닿아 있어야 시험이 된다");
        holdAddressWindows(user);
        return () -> {
            stop.set(true);
            thread.join(5_000);
        };
    }
}

class StaffLoginRemoteAddressApiTest extends StaffLoginRemoteAddressSupport {
    @Test
    void anInstructorOnAnotherAddressWithoutCookieLogsInRightAwayWhileAStudentPcHammersTheAccountEveryFiftyMillis() throws Exception {
        for (String staff : new String[] {"inst-a1", "admin-a"}) {
            try (var ignored = hammer(staff, STUDENT_PC, null)) {
                for (int i = 0; i < 8; i++) {
                    assertEquals(200, tryLogin(staff, PASSWORD, null, INSTRUCTOR_PC).getResponse().getStatus(), staff + ": 쿠키 없는 강사 PC 의 " + (i + 1) + "번째 로그인");
                }
                assertEquals(429, tryLogin(staff, PASSWORD, null, STUDENT_PC).getResponse().getStatus(), "두드리는 그 PC 는 여전히 자기 칸에서 막힌다");
            }
        }
    }

    @Test
    void anotherPcsWrongPasswordsDoNotMoveThisPcsWindow() throws Exception {
        for (int i = 0; i < 12; i++) {
            tryLogin("inst-a1", "wrong-pass-1", null, STUDENT_PC);
            windowsPass("inst-a1");
        }
        tryLogin("inst-a1", "wrong-pass-1", null, STUDENT_PC);
        assertEquals(429, tryLogin("inst-a1", PASSWORD, null, STUDENT_PC).getResponse().getStatus());
        assertEquals(200, tryLogin("inst-a1", PASSWORD, null, INSTRUCTOR_PC).getResponse().getStatus());
    }

    @Test
    void xForwardedForIsIgnoredWhenNoTrustedProxyIsConfigured() throws Exception {
        try (var ignored = hammer("inst-a1", STUDENT_PC, "203.0.113.1")) {
            assertEquals(429, status("inst-a1", PASSWORD, null, STUDENT_PC, "203.0.113.2"), "머리글만 바꿔 다른 칸으로 옮겨 갈 수 없다");
        }
    }

    @Test
    void aDeviceCookieIsRevokedOnceMoreThanFiveWrongPasswordsWereSentFromIt() throws Exception {
        Cookie device = browserOf("inst-a1", INSTRUCTOR_PC);
        for (int i = 0; i < 5; i++) {
            assertEquals(401, tryLogin("inst-a1", "wrong-pass-1", device, INSTRUCTOR_PC).getResponse().getStatus());
            windowsPass("inst-a1");
        }
        assertEquals(0, revokedRows("inst-a1"), "다섯 번째까지는 철회 행이 없다");
        var sixth = tryLogin("inst-a1", "wrong-pass-1", device, INSTRUCTOR_PC).getResponse();
        assertEquals(401, sixth.getStatus());
        assertEquals(1, revokedRows("inst-a1"), "여섯 번째에 철회 행이 생긴다");
        windowsPass("inst-a1");
        // 쿠키는 이제 처음 보는 기기와 같다: 같은 주소의 쿠키 없는 스크립트가 막힌 상태이면 그 쿠키도 막힌다.
        try (var ignored = hammer("inst-a1", INSTRUCTOR_PC, null)) {
            assertEquals(429, tryLogin("inst-a1", PASSWORD, device, INSTRUCTOR_PC).getResponse().getStatus(), "철회된 쿠키는 처음 보는 기기 칸을 쓴다");
        }
    }

    @Test
    void aRevokedCookieIsReplacedByAFreshOneOnTheNextSuccessfulLogin() throws Exception {
        Cookie device = browserOf("inst-a1", INSTRUCTOR_PC);
        for (int i = 0; i < 6; i++) {
            tryLogin("inst-a1", "wrong-pass-1", device, INSTRUCTOR_PC);
            windowsPass("inst-a1");
        }
        var ok = tryLogin("inst-a1", PASSWORD, device, INSTRUCTOR_PC).getResponse();
        assertEquals(200, ok.getStatus());
        Cookie fresh = ok.getCookie(DEVICE);
        assertNotNull(fresh);
        assertTrue(!fresh.getValue().equals(device.getValue()), "철회된 번호를 다시 쓰지 않는다");
        try (var ignored = hammer("inst-a1", INSTRUCTOR_PC, null)) {
            assertEquals(200, tryLogin("inst-a1", PASSWORD, fresh, INSTRUCTOR_PC).getResponse().getStatus(), "새 쿠키는 통한다");
        }
    }

    @Test
    void fiveWrongPasswordsFromAKnownDeviceDoNotRevokeItYet() throws Exception {
        Cookie device = browserOf("inst-a1", INSTRUCTOR_PC);
        for (int i = 0; i < 5; i++) {
            tryLogin("inst-a1", "wrong-pass-1", device, INSTRUCTOR_PC);
            windowsPass("inst-a1");
        }
        assertEquals(0, revokedRows("inst-a1"), "다섯 번째까지는 철회 행이 없다");
        // 쿠키가 철회됐다면 이 주소의 처음 보는 기기 칸을 쓰게 되고, 그 칸을 두드리는 중이면 429 가 된다 — 철회 안 됐으면 200.
        try (var ignored = hammer("inst-a1", INSTRUCTOR_PC, null)) {
            assertEquals(200, tryLogin("inst-a1", PASSWORD, device, INSTRUCTOR_PC).getResponse().getStatus());
        }
    }
}

@TestPropertySource(properties = "DUNGEON_TLS_PROXY=true")
class StaffLoginTrustedProxyApiTest extends StaffLoginRemoteAddressSupport {
    private static final String PROXY = "172.18.0.1";

    @Test
    void behindATrustedProxyTheClientAddressFromXForwardedForPicksTheWindow() throws Exception {
        try (var ignored = hammer("admin-a", PROXY, "10.0.0.50")) {
            assertEquals(200, status("admin-a", PASSWORD, null, PROXY, "10.0.0.7"), "프록시 뒤 다른 클라이언트 주소는 바로 들어간다");
            assertEquals(429, status("admin-a", PASSWORD, null, PROXY, "10.0.0.50"), "두드리는 클라이언트는 자기 칸에서 막힌다");
        }
    }

    @Test
    void theRightmostForwardedAddressIsTheOneTheProxySawSoAClientCannotPrependAFakeOne() throws Exception {
        try (var ignored = hammer("admin-a", PROXY, "1.2.3.4, 10.0.0.50")) {
            assertEquals(429, status("admin-a", PASSWORD, null, PROXY, "9.9.9.9, 10.0.0.50"), "앞에 지어 붙인 주소로 칸을 바꿀 수 없다");
        }
    }
}
