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
        return new BootstrapAdmin(accounts, academies, encoder, academy, user, password, "");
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
}
