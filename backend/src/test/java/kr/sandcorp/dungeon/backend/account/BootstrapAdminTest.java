package kr.sandcorp.dungeon.backend.account;

import static kr.sandcorp.dungeon.backend.ApiTestBase.xsrf;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import kr.sandcorp.dungeon.backend.ApiTestBase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** 설치 때 정한 값으로 만드는 첫 관리자. 기본 비밀번호는 없다. */
class BootstrapAdminTest extends ApiTestBase {

    @BeforeEach
    void emptyDatabase() {
        for (String table : new String[] {"classroom_member", "classroom", "app_user", "academy"}) {
            jdbc.sql("DELETE FROM " + table).update();
        }
    }

    private BootstrapAdmin bootstrap(String academy, String user, String password) {
        return new BootstrapAdmin(accounts, academies, encoder, academy, user, password, "", false);
    }

    private BootstrapAdmin reset(String user, String password) {
        return new BootstrapAdmin(accounts, academies, encoder, "", user, password, "", true);
    }

    @Test
    void createsAcademyAndAdminWhoCanLogin() throws Exception {
        bootstrap("우리 학원", "owner", "install-secret-1").run(null);
        AccountRow admin = accounts.findByUsername("owner").orElseThrow();
        assertEquals(Role.ACADEMY_ADMIN, admin.role());
        assertTrue(admin.passwordHash().startsWith("$2"), "BCrypt 해시여야 한다");
        assertFalse(admin.passwordHash().contains("install-secret-1"));
        assertEquals("우리 학원", academies.findById(admin.academyId()).orElseThrow().name());
        mvc.perform(post("/api/auth/login").with(xsrf()).contentType("application/json")
                        .content("{\"username\":\"owner\",\"password\":\"install-secret-1\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void doesNothingWithoutAnyValueAndNeverInventsAPassword() {
        bootstrap("", "", "").run(null);
        assertFalse(accounts.anyAdmin());
    }

    @Test
    void doesNothingWhenAnAdminAlreadyExists() {
        bootstrap("우리 학원", "owner", "install-secret-1").run(null);
        bootstrap("다른 학원", "second", "install-secret-2").run(null);
        assertTrue(accounts.findByUsername("second").isEmpty());
    }

    @Test
    void refusesHalfSetOrWeakValues() {
        assertThrows(IllegalStateException.class, () -> bootstrap("", "owner", "").run(null));
        assertThrows(IllegalStateException.class, () -> bootstrap("", "", "install-secret-1").run(null));
        assertThrows(IllegalStateException.class, () -> bootstrap("", "owner", "short").run(null));
        assertThrows(IllegalStateException.class, () -> bootstrap("", "bad name!", "install-secret-1").run(null));
        assertFalse(accounts.anyAdmin());
    }

    /** 서버에서 관리자 비밀번호를 다시 정하고 잠금·틀린 횟수를 지우는 길: DUNGEON_ADMIN_RESET=true. */
    @Test
    void resetFlagSetsTheNamedAdminsPasswordAndClearsTheLock() throws Exception {
        bootstrap("우리 학원", "owner", "install-secret-1").run(null);
        long id = accounts.findByUsername("owner").orElseThrow().id();
        // 이전 판이 남긴 잠금
        jdbc.sql("UPDATE app_user SET failed_logins = 5, locked_until = :t WHERE id = :id").param("t", System.currentTimeMillis() + 600_000).param("id", id).update();
        assertTrue(accounts.lockedUntil(id, System.currentTimeMillis()).isPresent());
        reset("owner", "brand-new-secret-2").run(null);
        assertTrue(accounts.lockedUntil(id, System.currentTimeMillis()).isEmpty());
        mvc.perform(post("/api/auth/login").with(xsrf()).contentType("application/json")
                        .content("{\"username\":\"owner\",\"password\":\"brand-new-secret-2\"}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/auth/login").with(xsrf()).contentType("application/json")
                        .content("{\"username\":\"owner\",\"password\":\"install-secret-1\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void resetFlagNeverTouchesNonAdminsAndNeedsBothValues() {
        bootstrap("우리 학원", "owner", "install-secret-1").run(null);
        long academy = accounts.findByUsername("owner").orElseThrow().academyId();
        accounts.insert(academy, "teacher1", encoder.encode("teacher-secret-1"), "t", Role.INSTRUCTOR);
        assertThrows(IllegalStateException.class, () -> reset("teacher1", "brand-new-secret-2").run(null));
        assertThrows(IllegalStateException.class, () -> reset("nobody", "brand-new-secret-2").run(null));
        assertThrows(IllegalStateException.class, () -> reset("", "").run(null));
        assertTrue(encoder.matches("teacher-secret-1", accounts.findByUsername("teacher1").orElseThrow().passwordHash()));
    }
}
