package kr.sandcorp.dungeon.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.MvcResult;

/**
 * 강사·관리자 로그인 제한은 계정 × 기기로 건다(OWASP 기기 쿠키). 그 계정으로 로그인에 성공한 브라우저는 서명 쿠키를 받고,
 * 쿠키가 없거나 맞지 않는 시도는 「처음 보는 기기」 칸을 원격 주소별로 쓴다(주소별 칸은 {@link StaffLoginRemoteAddressApiTest}). 학생 스크립트가 아이디를 두드려도 그 주소의 칸만 막힌다.
 * 기본 설정(간격 250ms → 기기 2초·처음 보는 기기 60초)으로 돈다.
 */
class StaffLoginDeviceCookieApiTest extends ApiTestBase {
    private static final String DEVICE = "device";

    private MockHttpServletRequestBuilder loginRequest(String user, String password, Cookie device) {
        var request = post("/api/auth/login")
                .with(xsrf())
                .contentType("application/json")
                .content("{\"username\":\"" + user + "\",\"password\":\"" + password + "\"}");
        return device == null ? request : request.cookie(device);
    }

    private MvcResult tryLogin(String user, String password, Cookie device) throws Exception {
        return mvc.perform(loginRequest(user, password, device)).andReturn();
    }

    /** 강사가 자기 브라우저로 한 번 로그인해서 받은 기기 쿠키(없으면 null). */
    private Cookie browserOf(String user) throws Exception {
        var result = tryLogin(user, PASSWORD, null);
        assertEquals(200, result.getResponse().getStatus());
        return result.getResponse().getCookie(DEVICE);
    }

    private long windowGap(String user, String deviceId) {
        return jdbc.sql("SELECT w.next_login_at FROM staff_login_window w JOIN app_user u ON u.id = w.user_id WHERE u.username = :u AND w.device_id = :d")
                .param("u", user)
                .param("d", deviceId)
                .query(Long.class)
                .optional()
                .orElse(0L);
    }

    private void windowsPass(String user) {
        jdbc.sql("UPDATE staff_login_window SET next_login_at = 0 WHERE user_id = (SELECT id FROM app_user WHERE username = :u)").param("u", user).update();
    }

    /** 학생 PC 의 스크립트: 강사 아이디로 50ms 마다 틀린 비밀번호를 보낸다. 제한에 닿을 때까지 기다렸다가 돌려준다. */
    private AutoCloseable hammer(String user) throws Exception {
        var stop = new AtomicBoolean();
        var rejected = new AtomicInteger();
        var thread = new Thread(() -> {
            while (!stop.get()) {
                try {
                    if (tryLogin(user, "wrong-pass-1", null).getResponse().getStatus() == 429) rejected.incrementAndGet();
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
        return () -> {
            stop.set(true);
            thread.join(5_000);
        };
    }

    @Test
    void aKnownInstructorBrowserLogsInRightAwayWhileAStudentScriptHammersTheAccountEveryFiftyMillis() throws Exception {
        for (String staff : new String[] {"inst-a1", "admin-a"}) {
            Cookie device = browserOf(staff);
            try (var ignored = hammer(staff)) {
                for (int i = 0; i < 12; i++) {
                    assertEquals(200, tryLogin(staff, PASSWORD, device).getResponse().getStatus(), staff + ": 쿠키 있는 강사 브라우저의 " + (i + 1) + "번째 로그인");
                    Thread.sleep(100);
                }
            }
        }
    }

    @Test
    void aNewDeviceIsStillHeldBackBySharedHammeringButWaitsAtMostSixtySeconds() throws Exception {
        long before = System.currentTimeMillis();
        for (int i = 0; i < 20; i++) {
            tryLogin("inst-a1", "wrong-pass-1", null);
            long next = windowGap("inst-a1", "ip:127.0.0.1");
            assertTrue(next - before <= 60_000 + 5_000, "처음 보는 기기의 간격은 60초를 넘지 않는다: " + (next - before));
            windowsPass("inst-a1");
        }
        tryLogin("inst-a1", "wrong-pass-1", null);
        long gap = windowGap("inst-a1", "ip:127.0.0.1") - System.currentTimeMillis();
        assertTrue(gap > 50_000, "처음 보는 기기의 간격은 60초까지 늘어난다: " + gap);
        assertEquals(429, tryLogin("inst-a1", PASSWORD, null).getResponse().getStatus());
    }

    @Test
    void theDeviceCookieIsSignedHttpOnlySameSiteStrictAndOnlyForStaff() throws Exception {
        var staff = tryLogin("inst-a1", PASSWORD, null).getResponse();
        var setCookie = staff.getHeaders("Set-Cookie").stream().filter(c -> c.startsWith(DEVICE + "=")).findFirst().orElseThrow(() -> new AssertionError("기기 쿠키가 없다"));
        assertTrue(setCookie.contains("HttpOnly"), setCookie);
        assertTrue(setCookie.contains("SameSite=Strict"), setCookie);
        assertTrue(setCookie.toLowerCase().contains("max-age="), "오래 남는 쿠키여야 한다: " + setCookie);
        assertNull(tryLogin("stud-a1", PASSWORD, null).getResponse().getCookie(DEVICE), "학생은 기기 쿠키를 받지 않는다(학생은 계정 잠금)");
        assertNull(tryLogin("inst-a1", "wrong-pass-1", null).getResponse().getCookie(DEVICE), "실패한 로그인에는 쿠키를 주지 않는다");
    }

    @Test
    void aForgedOrForeignCookieCountsAsANewDevice() throws Exception {
        Cookie mine = browserOf("inst-a1");
        Cookie other = browserOf("inst-a2");
        var tampered = new Cookie(DEVICE, mine.getValue().substring(0, mine.getValue().length() - 2) + "xx");
        var made = new Cookie(DEVICE, "AAAAAAAAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
        try (var ignored = hammer("inst-a1")) {
            assertEquals(200, tryLogin("inst-a1", PASSWORD, mine).getResponse().getStatus());
            assertEquals(429, tryLogin("inst-a1", PASSWORD, tampered).getResponse().getStatus(), "서명이 깨진 쿠키");
            assertEquals(429, tryLogin("inst-a1", PASSWORD, made).getResponse().getStatus(), "서명을 모르고 지어낸 쿠키");
            assertEquals(429, tryLogin("inst-a1", PASSWORD, other).getResponse().getStatus(), "다른 계정의 쿠키");
        }
    }

    @Test
    void wrongPasswordsFromAKnownDeviceAreCountedInThatDevicesOwnWindow() throws Exception {
        Cookie device = browserOf("inst-a1");
        for (int i = 0; i < 5; i++) assertEquals(401, tryLogin("inst-a1", "wrong-pass-1", device).getResponse().getStatus());
        assertEquals(429, tryLogin("inst-a1", PASSWORD, device).getResponse().getStatus(), "그 기기의 창은 닫혀 있다");
        assertEquals(0L, windowGap("inst-a1", "ip:127.0.0.1"), "다른 기기(처음 보는 기기)의 칸은 건드리지 않았다");
        windowsPass("inst-a1");
        assertEquals(200, tryLogin("inst-a1", PASSWORD, device).getResponse().getStatus());
    }

    @Test
    void changingThePasswordInvalidatesEveryDeviceCookieOfThatAccount() throws Exception {
        Cookie device = browserOf("inst-a1");
        var admin = login("admin-a");
        mvc.perform(put("/api/accounts/" + instructorA1 + "/password")
                        .session(admin)
                        .with(xsrf())
                        .contentType("application/json")
                        .content("{\"password\":\"another-pass-9\"}"))
                .andExpect(status().isNoContent());
        try (var ignored = hammer("inst-a1")) {
            assertEquals(429, tryLogin("inst-a1", "another-pass-9", device).getResponse().getStatus(), "옛 비밀번호로 받은 쿠키는 처음 보는 기기와 같다");
        }
        windowsPass("inst-a1");
        var again = tryLogin("inst-a1", "another-pass-9", null);
        assertEquals(200, again.getResponse().getStatus());
        Cookie fresh = again.getResponse().getCookie(DEVICE);
        assertNotNull(fresh);
        try (var ignored = hammer("inst-a1")) {
            assertEquals(200, tryLogin("inst-a1", "another-pass-9", fresh).getResponse().getStatus(), "새 비밀번호로 받은 쿠키는 통한다");
        }
    }

    @Test
    void theAdminCanLiftTheLimitOfAnyAccountAndSeesWhichAreLimited() throws Exception {
        var admin = login("admin-a");
        for (int i = 0; i < 5; i++) tryLogin("inst-a1", "wrong-pass-1", null);
        assertEquals(429, tryLogin("inst-a1", PASSWORD, null).getResponse().getStatus());
        mvc.perform(get("/api/accounts/" + instructorA1).session(admin)).andExpect(jsonPath("$.locked").value(true));
        mvc.perform(get("/api/accounts/" + instructorA2).session(admin)).andExpect(jsonPath("$.locked").value(false));
        mvc.perform(post("/api/accounts/" + instructorA1 + "/unlock").session(admin).with(xsrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/accounts/" + instructorA1).session(admin)).andExpect(jsonPath("$.locked").value(false));
        assertEquals(200, tryLogin("inst-a1", PASSWORD, null).getResponse().getStatus());
        assertFalse(jdbc.sql("SELECT COUNT(*) FROM staff_login_window WHERE user_id = :id").param("id", instructorA1).query(Long.class).single() > 0, "푼 계정의 기기별 칸은 지워진다");
    }
}
