package kr.sandcorp.dungeon.backend;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;

/** 반 설정: 소리 끄기가 그 반 학생에게 가고, 묶음 3 자리는 기본 꺼짐이며, 권한은 반 단위다. */
class ClassroomSettingApiTest extends ApiTestBase {
    private void set(MockHttpSession s, long classroom, String json) throws Exception {
        mvc.perform(patch("/api/classrooms/" + classroom + "/settings").session(s).with(xsrf()).contentType("application/json").content(json))
                .andExpect(status().isOk());
    }

    @Test
    void defaultsAreSoundOnAndFourSlotsOff() throws Exception {
        mvc.perform(get("/api/classrooms/" + classA1 + "/settings").session(login("inst-a1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sound").value(true))
                .andExpect(jsonPath("$.slot1").value(false))
                .andExpect(jsonPath("$.slot2").value(false))
                .andExpect(jsonPath("$.slot3").value(false))
                .andExpect(jsonPath("$.slot4").value(false));
        mvc.perform(get("/api/me/settings").session(login("stud-a1"))).andExpect(status().isOk()).andExpect(jsonPath("$.sound").value(true));
    }

    @Test
    void classSoundOffMakesItsStudentsResponseSoundOff() throws Exception {
        set(login("inst-a1"), classA1, "{\"sound\":false}");
        mvc.perform(get("/api/me/settings").session(login("stud-a1"))).andExpect(jsonPath("$.sound").value(false));
        // 다른 반 학생(같은 학원)은 그대로
        mvc.perform(get("/api/me/settings").session(login("stud-a2"))).andExpect(jsonPath("$.sound").value(true));
        // 다시 켜면 돌아온다. 바꾸지 않은 칸은 그대로다
        set(login("inst-a1"), classA1, "{\"sound\":true,\"slot2\":true}");
        mvc.perform(get("/api/me/settings").session(login("stud-a1"))).andExpect(jsonPath("$.sound").value(true));
        mvc.perform(get("/api/classrooms/" + classA1 + "/settings").session(login("inst-a1")))
                .andExpect(jsonPath("$.slot2").value(true))
                .andExpect(jsonPath("$.slot1").value(false));
    }

    @Test
    void studentInSeveralClassesIsQuietIfAnyClassTurnedSoundOff() throws Exception {
        classrooms.addMember(classA2, studentA1);
        set(login("inst-a2"), classA2, "{\"sound\":false}");
        mvc.perform(get("/api/me/settings").session(login("stud-a1"))).andExpect(jsonPath("$.sound").value(false));
    }

    @Test
    void onlyOwnClassIsEditableByInstructorAndAdminReachesOwnAcademyOnly() throws Exception {
        MockHttpSession inst = login("inst-a1");
        mvc.perform(patch("/api/classrooms/" + classA2 + "/settings").session(inst).with(xsrf()).contentType("application/json").content("{\"sound\":false}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/classrooms/" + classB + "/settings").session(inst)).andExpect(status().isNotFound());
        MockHttpSession admin = login("admin-a");
        set(admin, classA2, "{\"sound\":false}");
        mvc.perform(get("/api/classrooms/" + classB + "/settings").session(admin)).andExpect(status().isNotFound());
        mvc.perform(patch("/api/classrooms/" + classB + "/settings").session(admin).with(xsrf()).contentType("application/json").content("{\"sound\":false}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void studentsAndAnonymousCannotReadOrChangeClassSettings() throws Exception {
        mvc.perform(get("/api/classrooms/" + classA1 + "/settings")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/me/settings")).andExpect(status().isUnauthorized());
        MockHttpSession stud = login("stud-a1");
        mvc.perform(get("/api/classrooms/" + classA1 + "/settings").session(stud)).andExpect(status().isForbidden());
        mvc.perform(patch("/api/classrooms/" + classA1 + "/settings").session(stud).with(xsrf()).contentType("application/json").content("{\"sound\":false}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/me/settings").session(stud)).andExpect(jsonPath("$.sound").value(true));
    }

    @Test
    void removingAClassroomRemovesItsSettings() throws Exception {
        set(login("inst-a1"), classA1, "{\"sound\":false}");
        jdbc.sql("DELETE FROM classroom WHERE id = :id").param("id", classA1).update();
        org.junit.jupiter.api.Assertions.assertEquals(0, jdbc.sql("SELECT COUNT(*) FROM classroom_setting").query(Integer.class).single());
    }
}
