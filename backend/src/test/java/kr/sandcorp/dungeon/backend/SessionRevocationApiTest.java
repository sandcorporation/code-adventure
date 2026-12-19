package kr.sandcorp.dungeon.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;

/**
 * 비밀번호를 다시 정하면 그 계정에 이미 로그인한 세션도 끊긴다(기기 쿠키가 무효가 되는 것과 같은 결).
 * 계정을 껐다 켜는 것도 켜는 사이에 요청이 없었어도 이미 있던 세션은 되살아나지 않는다.
 * 로그인 제한·잠금 풀기·이름 바꾸기는 세션을 건드리지 않는다.
 */
class SessionRevocationApiTest extends ApiTestBase {
    private static final String FRESH = "fresh-pw-4567";

    private void resetPassword(MockHttpSession as, long id, String password) throws Exception {
        mvc.perform(put("/api/accounts/" + id + "/password")
                        .session(as)
                        .with(xsrf())
                        .contentType("application/json")
                        .content("{\"password\":\"" + password + "\"}"))
                .andExpect(status().isNoContent());
    }

    private void setActive(MockHttpSession as, long id, boolean active) throws Exception {
        mvc.perform(patch("/api/accounts/" + id)
                        .session(as)
                        .with(xsrf())
                        .contentType("application/json")
                        .content("{\"active\":" + active + "}"))
                .andExpect(status().isOk());
    }

    private int me(MockHttpSession s) throws Exception {
        return mvc.perform(get("/api/me").session(s)).andReturn().getResponse().getStatus();
    }

    private int loginStatus(String user, String password) throws Exception {
        return mvc.perform(post("/api/auth/login")
                        .with(xsrf())
                        .contentType("application/json")
                        .content("{\"username\":\"" + user + "\",\"password\":\"" + password + "\"}"))
                .andReturn()
                .getResponse()
                .getStatus();
    }

    @Test
    void adminResettingAStudentPasswordEndsThatStudentsOpenSessions() throws Exception {
        MockHttpSession admin = login("admin-a");
        MockHttpSession classroomPc = login("stud-a1");
        MockHttpSession homePc = login("stud-a1");
        MockHttpSession other = login("stud-a2");
        assertEquals(200, me(classroomPc));

        resetPassword(admin, studentA1, FRESH);

        assertEquals(401, me(classroomPc), "다른 기기의 세션");
        assertEquals(401, me(homePc), "또 다른 세션");
        assertEquals(200, me(other), "다른 계정은 그대로");
        assertEquals(200, me(admin), "다시 정한 관리자 본인은 그대로");
        assertEquals(401, loginStatus("stud-a1", PASSWORD));
        assertEquals(200, loginStatus("stud-a1", FRESH), "새 비밀번호로는 다시 들어온다");
    }

    @Test
    void adminResettingAnInstructorPasswordEndsTheirSessionsAndStillRevokesDeviceCookies() throws Exception {
        MockHttpSession admin = login("admin-a");
        MockHttpSession instructor = login("inst-a1");
        assertEquals(200, me(instructor));

        resetPassword(admin, instructorA1, FRESH);

        assertEquals(401, me(instructor));
        assertEquals(200, loginStatus("inst-a1", FRESH));
    }

    @Test
    void adminResettingTheirOwnPasswordKeepsTheSessionTheyDidItFromButEndsTheOthers() throws Exception {
        MockHttpSession here = login("admin-a");
        MockHttpSession forgottenOnAnotherPc = login("admin-a");

        resetPassword(here, adminA, FRESH);

        assertEquals(200, me(here), "바꾼 쪽 세션은 이어진다");
        assertEquals(401, me(forgottenOnAnotherPc), "다른 PC 에 남은 세션은 끊긴다");
        assertEquals(401, loginStatus("admin-a", PASSWORD));
        assertEquals(200, loginStatus("admin-a", FRESH));
        // 바꾼 쪽 세션이 그 뒤로도 계속 쓸 수 있다(다음 요청에서도 끊기지 않는다)
        assertEquals(200, mvc.perform(get("/api/accounts").session(here)).andReturn().getResponse().getStatus());
    }

    @Test
    void switchingAnAccountOffAndOnEndsItsSessionsEvenWhenNoRequestCameBetween() throws Exception {
        MockHttpSession admin = login("admin-a");
        MockHttpSession student = login("stud-a1");

        setActive(admin, studentA1, false);
        setActive(admin, studentA1, true);

        assertEquals(401, me(student), "껐다 켜는 사이에 요청이 없었어도 옛 세션은 되살아나지 않는다");
        assertEquals(200, loginStatus("stud-a1", PASSWORD), "다시 로그인은 된다");
    }

    @Test
    void unlockingRenamingAndReEnablingAnAlreadyActiveAccountLeaveSessionsAlone() throws Exception {
        MockHttpSession admin = login("admin-a");
        MockHttpSession student = login("stud-a1");

        mvc.perform(post("/api/accounts/" + studentA1 + "/unlock").session(admin).with(xsrf())).andExpect(status().isNoContent());
        mvc.perform(patch("/api/accounts/" + studentA1)
                        .session(admin)
                        .with(xsrf())
                        .contentType("application/json")
                        .content("{\"displayName\":\"새 이름\"}"))
                .andExpect(status().isOk());
        setActive(admin, studentA1, true);

        assertEquals(200, me(student));
    }

    @Test
    void aSessionOfAnAccountWhoseSessionVersionNeverMovedStillWorks() throws Exception {
        MockHttpSession student = login("stud-a1");
        assertEquals(200, me(student));
        assertEquals(0L, jdbc.sql("SELECT session_version FROM app_user WHERE id = :id").param("id", studentA1).query(Long.class).single());
    }
}
