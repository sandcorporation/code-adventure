package kr.sandcorp.dungeon.backend;

import static kr.sandcorp.dungeon.backend.ApiTestBase.xsrf;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;

class AuthApiTest extends ApiTestBase {

    private static String body(String user, String password) {
        return "{\"username\":\"" + user + "\",\"password\":\"" + password + "\"}";
    }

    @Test
    void loginReturnsAccountWithoutSecretsAndSessionWorks() throws Exception {
        MockHttpSession session = login("stud-a1");
        mvc.perform(get("/api/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("stud-a1"))
                .andExpect(jsonPath("$.role").value("STUDENT"))
                .andExpect(jsonPath("$.academyId").value(academyA))
                .andExpect(content().string(not(containsString("assword"))))
                .andExpect(content().string(not(containsString("$2"))));
    }

    @Test
    void wrongPasswordAndUnknownUserLookAlike() throws Exception {
        var wrong = mvc.perform(post("/api/auth/login").with(xsrf()).contentType("application/json").content(body("stud-a1", "nope-nope-1")))
                .andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString();
        var unknown = mvc.perform(post("/api/auth/login").with(xsrf()).contentType("application/json").content(body("ghost", "nope-nope-1")))
                .andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString();
        org.junit.jupiter.api.Assertions.assertEquals(wrong, unknown);
    }

    @Test
    void anonymousGets401NotARedirect() throws Exception {
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/classrooms")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/accounts")).andExpect(status().isUnauthorized());
    }

    @Test
    void logoutEndsTheSession() throws Exception {
        MockHttpSession session = login("inst-a1");
        mvc.perform(post("/api/auth/logout").session(session).with(xsrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/me").session(session)).andExpect(status().isUnauthorized());
    }

    @Test
    void sessionAnswersWithoutAnErrorStatusBeforeAndAfterLogin() throws Exception {
        // 로그인 전: 401 이 아니라 204(브라우저 콘솔에 오류로 남지 않는다). XSRF 쿠키는 그대로 내려온다.
        mvc.perform(get("/api/session")).andExpect(status().isNoContent()).andExpect(cookie().exists("XSRF-TOKEN"));
        MockHttpSession session = login("stud-a1");
        mvc.perform(get("/api/session").session(session)).andExpect(status().isOk()).andExpect(jsonPath("$.username").value("stud-a1"));
        mvc.perform(post("/api/auth/logout").session(session).with(xsrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/session").session(session)).andExpect(status().isNoContent());
    }

    @Test
    void stateChangingRequestsNeedTheXsrfToken() throws Exception {
        mvc.perform(post("/api/auth/login").contentType("application/json").content(body("stud-a1", PASSWORD)))
                .andExpect(status().isForbidden());
        // 아무 요청이나 첫 응답에 XSRF-TOKEN 쿠키가 실려 화면이 그 값을 머리글로 되돌려 보낼 수 있다.
        mvc.perform(get("/api/me")).andExpect(cookie().exists("XSRF-TOKEN"));
    }

    @Test
    void deactivatedAccountCannotLoginAndOpenSessionsDie() throws Exception {
        MockHttpSession session = login("stud-a1");
        accounts.setActive(studentA1, false);
        mvc.perform(get("/api/me").session(session)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").with(xsrf()).contentType("application/json").content(body("stud-a1", PASSWORD)))
                .andExpect(status().isUnauthorized());
    }
}
