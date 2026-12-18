package kr.sandcorp.dungeon.backend;

import static kr.sandcorp.dungeon.backend.ApiTestBase.xsrf;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;

/** 역할마다 볼 수 있는 것·없는 것. 학원 A 의 세 역할과 학원 B 의 관리자로 본다. */
class RolePermissionsApiTest extends ApiTestBase {

    private static String newAccount(String username, String role, String extra) {
        return "{\"username\":\"" + username + "\",\"password\":\"" + PASSWORD + "\",\"displayName\":\"새 계정\",\"role\":\"" + role + "\"" + extra + "}";
    }

    // ---- 학원 관리자 ----

    @Test
    void adminSeesOnlyOwnAcademyAccountsAndClasses() throws Exception {
        MockHttpSession admin = login("admin-a");
        mvc.perform(get("/api/accounts").session(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(6)))
                .andExpect(jsonPath("$[*].username", not(org.hamcrest.Matchers.hasItem("stud-b"))))
                .andExpect(content().string(not(containsString("$2"))));
        mvc.perform(get("/api/accounts?role=STUDENT").session(admin))
                .andExpect(jsonPath("$[*].username", containsInAnyOrder("stud-a1", "stud-a2", "stud-a3")));
        mvc.perform(get("/api/classrooms").session(admin))
                .andExpect(jsonPath("$[*].name", containsInAnyOrder("1A", "1B")));
        mvc.perform(get("/api/academy").session(admin)).andExpect(jsonPath("$.name").value("학원 A"));
    }

    @Test
    void adminCreatesAccountsOfEveryRoleAndTheyCanLogin() throws Exception {
        MockHttpSession admin = login("admin-a");
        for (String role : new String[] {"ACADEMY_ADMIN", "INSTRUCTOR", "STUDENT"}) {
            String name = "new-" + role.toLowerCase().replace('_', '-');
            mvc.perform(post("/api/accounts").session(admin).with(xsrf()).contentType("application/json")
                            .content(newAccount(name, role, ",\"classroomIds\":[" + classA1 + "]")))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.role").value(role))
                    .andExpect(jsonPath("$.academyId").value(academyA));
            login(name);
        }
        mvc.perform(get("/api/classrooms/" + classA1 + "/members").session(admin)).andExpect(jsonPath("$", hasSize(5)));
    }

    @Test
    void adminAccountCreationIsValidated() throws Exception {
        MockHttpSession admin = login("admin-a");
        mvc.perform(post("/api/accounts").session(admin).with(xsrf()).contentType("application/json")
                        .content(newAccount("stud-a1", "STUDENT", "")))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/accounts").session(admin).with(xsrf()).contentType("application/json")
                        .content("{\"username\":\"short-pw\",\"password\":\"abc\",\"displayName\":\"x\",\"role\":\"STUDENT\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/accounts").session(admin).with(xsrf()).contentType("application/json")
                        .content(newAccount("bad name!", "STUDENT", "")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/accounts").session(admin).with(xsrf()).contentType("application/json")
                        .content(newAccount("other-academy-class", "STUDENT", ",\"classroomIds\":[" + classB + "]")))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/accounts").session(admin).with(xsrf()).contentType("application/json")
                        .content(newAccount("who", "KING", "")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void adminCannotReachOtherAcademy() throws Exception {
        MockHttpSession admin = login("admin-a");
        mvc.perform(get("/api/accounts/" + studentB).session(admin)).andExpect(status().isNotFound());
        mvc.perform(patch("/api/accounts/" + studentB).session(admin).with(xsrf()).contentType("application/json").content("{\"active\":false}"))
                .andExpect(status().isNotFound());
        mvc.perform(put("/api/accounts/" + studentB + "/password").session(admin).with(xsrf()).contentType("application/json")
                        .content("{\"password\":\"another-pw-123\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/classrooms/" + classB + "/members").session(admin)).andExpect(status().isNotFound());
        mvc.perform(put("/api/classrooms/" + classB + "/members/" + studentA1).session(admin).with(xsrf())).andExpect(status().isNotFound());
        mvc.perform(put("/api/classrooms/" + classA1 + "/members/" + studentB).session(admin).with(xsrf())).andExpect(status().isNotFound());
        // 학원 B 쪽에서 본 학원 A 도 마찬가지다.
        MockHttpSession adminB = login("admin-b");
        mvc.perform(get("/api/accounts/" + studentA1).session(adminB)).andExpect(status().isNotFound());
        mvc.perform(get("/api/classrooms").session(adminB)).andExpect(jsonPath("$[*].name", containsInAnyOrder("2A")));
    }

    @Test
    void adminManagesClassesAndMembers() throws Exception {
        MockHttpSession admin = login("admin-a");
        mvc.perform(post("/api/classrooms").session(admin).with(xsrf()).contentType("application/json").content("{\"name\":\"2C\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("2C"));
        mvc.perform(post("/api/classrooms").session(admin).with(xsrf()).contentType("application/json").content("{\"name\":\"1A\"}"))
                .andExpect(status().isConflict());
        mvc.perform(put("/api/classrooms/" + classA1 + "/members/" + studentA3).session(admin).with(xsrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/classrooms/" + classA1 + "/members").session(admin))
                .andExpect(jsonPath("$[*].username", containsInAnyOrder("inst-a1", "stud-a1", "stud-a3")));
        mvc.perform(delete("/api/classrooms/" + classA1 + "/members/" + studentA3).session(admin).with(xsrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/classrooms/" + classA1 + "/members").session(admin)).andExpect(jsonPath("$", hasSize(2)));
    }

    @Test
    void adminResetsPasswordAndDeactivatesButNotSelf() throws Exception {
        MockHttpSession admin = login("admin-a");
        mvc.perform(put("/api/accounts/" + studentA1 + "/password").session(admin).with(xsrf()).contentType("application/json")
                        .content("{\"password\":\"fresh-pw-4567\"}"))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/auth/login").with(xsrf()).contentType("application/json")
                        .content("{\"username\":\"stud-a1\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").with(xsrf()).contentType("application/json")
                        .content("{\"username\":\"stud-a1\",\"password\":\"fresh-pw-4567\"}"))
                .andExpect(status().isOk());
        mvc.perform(put("/api/accounts/" + studentA1 + "/password").session(admin).with(xsrf()).contentType("application/json")
                        .content("{\"password\":\"short\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(patch("/api/accounts/" + studentA1).session(admin).with(xsrf()).contentType("application/json").content("{\"active\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
        mvc.perform(patch("/api/accounts/" + adminA).session(admin).with(xsrf()).contentType("application/json").content("{\"active\":false}"))
                .andExpect(status().isConflict());
    }

    // ---- 강사 ----

    @Test
    void instructorCannotManageAccountsOrClasses() throws Exception {
        MockHttpSession inst = login("inst-a1");
        mvc.perform(get("/api/accounts").session(inst)).andExpect(status().isForbidden());
        mvc.perform(get("/api/accounts/" + studentA1).session(inst)).andExpect(status().isForbidden());
        mvc.perform(post("/api/accounts").session(inst).with(xsrf()).contentType("application/json").content(newAccount("sneaky", "ACADEMY_ADMIN", "")))
                .andExpect(status().isForbidden());
        mvc.perform(patch("/api/accounts/" + studentA1).session(inst).with(xsrf()).contentType("application/json").content("{\"active\":false}"))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/accounts/" + studentA1 + "/password").session(inst).with(xsrf()).contentType("application/json")
                        .content("{\"password\":\"another-pw-123\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/classrooms").session(inst).with(xsrf()).contentType("application/json").content("{\"name\":\"3A\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/classrooms/" + classA1 + "/members/" + studentA3).session(inst).with(xsrf())).andExpect(status().isForbidden());
        mvc.perform(delete("/api/classrooms/" + classA1 + "/members/" + studentA1).session(inst).with(xsrf())).andExpect(status().isForbidden());
    }

    @Test
    void instructorSeesOnlyOwnClassesAndTheirMembers() throws Exception {
        MockHttpSession inst = login("inst-a1");
        mvc.perform(get("/api/classrooms").session(inst)).andExpect(jsonPath("$[*].name", containsInAnyOrder("1A")));
        mvc.perform(get("/api/classrooms/" + classA1 + "/members").session(inst))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].username", containsInAnyOrder("inst-a1", "stud-a1")))
                .andExpect(content().string(not(containsString("$2"))));
        mvc.perform(get("/api/classrooms/" + classA2 + "/members").session(inst)).andExpect(status().isForbidden());
        mvc.perform(get("/api/classrooms/" + classB + "/members").session(inst)).andExpect(status().isNotFound());
    }

    // ---- 학생 ----

    @Test
    void studentSeesOnlyOwnProfileAndClassName() throws Exception {
        MockHttpSession stud = login("stud-a1");
        mvc.perform(get("/api/me").session(stud)).andExpect(jsonPath("$.id").value(studentA1));
        mvc.perform(get("/api/classrooms").session(stud)).andExpect(jsonPath("$[*].name", containsInAnyOrder("1A")));
        mvc.perform(get("/api/accounts").session(stud)).andExpect(status().isForbidden());
        mvc.perform(get("/api/accounts/" + studentA2).session(stud)).andExpect(status().isForbidden());
        mvc.perform(get("/api/classrooms/" + classA1 + "/members").session(stud)).andExpect(status().isForbidden());
        mvc.perform(get("/api/classrooms/" + classA2 + "/members").session(stud)).andExpect(status().isForbidden());
        mvc.perform(post("/api/accounts").session(stud).with(xsrf()).contentType("application/json").content(newAccount("sneaky", "STUDENT", "")))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/classrooms").session(stud).with(xsrf()).contentType("application/json").content("{\"name\":\"3A\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/accounts/" + studentA1 + "/password").session(stud).with(xsrf()).contentType("application/json")
                        .content("{\"password\":\"another-pw-123\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void studentWithoutClassSeesNone() throws Exception {
        mvc.perform(get("/api/classrooms").session(login("stud-a3"))).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void roleChangeInDbTakesEffectOnOpenSession() throws Exception {
        MockHttpSession admin = login("admin-a");
        jdbc.sql("UPDATE app_user SET role = 'STUDENT' WHERE id = :id").param("id", adminA).update();
        mvc.perform(get("/api/accounts").session(admin)).andExpect(status().isUnauthorized());
    }
}
