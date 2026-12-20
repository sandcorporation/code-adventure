package kr.sandcorp.dungeon.backend;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import kr.sandcorp.dungeon.backend.progress.ProgressRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpSession;

/** 강사 화면: 반 진도와 강사 호출. 반 단위 권한(다른 반 학생은 보이면 안 된다)이 핵심이다. */
class ClassProgressApiTest extends ApiTestBase {
    @Autowired ProgressRepository progress;

    private void fail(long user, String level, int times) {
        for (int i = 0; i < times; i++) progress.recordSubmission(user, level, false, false, false, "code", "failed");
    }

    private void call(MockHttpSession session, String level) throws Exception {
        mvc.perform(post("/api/progress/levels/" + level + "/hints").session(session).with(xsrf()).contentType("application/json").content("{\"stage\":\"teacher\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void instructorSeesOnlyStudentsOfOwnClassroom() throws Exception {
        progress.recordSubmission(studentA1, "level-001", true, true, true, "a", "escaped");
        progress.recordSubmission(studentA2, "level-001", true, false, false, "b", "escaped");
        MockHttpSession inst = login("inst-a1");
        mvc.perform(get("/api/classrooms/" + classA1 + "/progress").session(inst))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.classroom.name").value("1A"))
                .andExpect(jsonPath("$.students", hasSize(1)))
                .andExpect(jsonPath("$.students[0].id").value(studentA1))
                .andExpect(jsonPath("$.students[0].stars").value(3))
                .andExpect(jsonPath("$.students[0].fullStarLevels").value(1))
                // 같은 반의 강사 계정은 학생 목록에 없다
                .andExpect(jsonPath("$.students[*].id", not(hasItem((int) instructorA1))));
    }

    @Test
    void otherClassroomsOfTheSameAcademyAreForbiddenAndOtherAcademiesAreInvisible() throws Exception {
        MockHttpSession inst = login("inst-a1");
        mvc.perform(get("/api/classrooms/" + classA2 + "/progress").session(inst)).andExpect(status().isForbidden());
        mvc.perform(get("/api/classrooms/" + classB + "/progress").session(inst)).andExpect(status().isNotFound());
        mvc.perform(get("/api/classrooms/99999/progress").session(inst)).andExpect(status().isNotFound());
        // 다른 반 학생의 호출을 끝내는 것도 막힌다
        mvc.perform(delete("/api/classrooms/" + classA2 + "/students/" + studentA2 + "/call").session(inst).with(xsrf())).andExpect(status().isForbidden());
        mvc.perform(delete("/api/classrooms/" + classA1 + "/students/" + studentA2 + "/call").session(inst).with(xsrf())).andExpect(status().isNotFound());
    }

    @Test
    void studentsAndAnonymousCannotReadClassProgress() throws Exception {
        mvc.perform(get("/api/classrooms/" + classA1 + "/progress")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/classrooms/" + classA1 + "/progress").session(login("stud-a1"))).andExpect(status().isForbidden());
        mvc.perform(delete("/api/classrooms/" + classA1 + "/students/" + studentA1 + "/call").session(login("stud-a1")).with(xsrf())).andExpect(status().isForbidden());
    }

    @Test
    void adminSeesAnyClassroomOfOwnAcademyButNotOtherAcademies() throws Exception {
        MockHttpSession admin = login("admin-a");
        mvc.perform(get("/api/classrooms/" + classA2 + "/progress").session(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.students[0].id").value(studentA2));
        mvc.perform(get("/api/classrooms/" + classB + "/progress").session(admin)).andExpect(status().isNotFound());
    }

    @Test
    void aStudentInTwoClassroomsShowsInBothButNeverInAThird() throws Exception {
        classrooms.addMember(classA2, studentA1);
        mvc.perform(get("/api/classrooms/" + classA2 + "/progress").session(login("inst-a2")))
                .andExpect(jsonPath("$.students[*].id", contains((int) studentA1, (int) studentA2)));
        long third = classrooms.insert(academyA, "1C");
        classrooms.addMember(third, instructorA1);
        mvc.perform(get("/api/classrooms/" + third + "/progress").session(login("inst-a1"))).andExpect(jsonPath("$.students", hasSize(0)));
    }

    @Test
    void currentLevelStuckAndChapterStarsComeFromTheLatestLevel() throws Exception {
        progress.recordSubmission(studentA1, "level-021", true, true, false, "x", "escaped");
        progress.recordSubmission(studentA1, "level-022", true, false, false, "x", "escaped");
        fail(studentA1, "level-023", 3);
        progress.recordHint(studentA1, "level-023", "line");
        mvc.perform(get("/api/classrooms/" + classA1 + "/progress").session(login("inst-a1")))
                .andExpect(jsonPath("$.students[0].current.levelId").value("level-023"))
                .andExpect(jsonPath("$.students[0].current.fails").value(3))
                .andExpect(jsonPath("$.students[0].current.hints", contains("line")))
                .andExpect(jsonPath("$.students[0].stuck").value(true))
                .andExpect(jsonPath("$.students[0].chapter").value(2))
                .andExpect(jsonPath("$.students[0].chapterStars").value(3))
                .andExpect(jsonPath("$.students[0].chapterStarsMax").value(60))
                .andExpect(jsonPath("$.students[0].hints").value(1))
                .andExpect(jsonPath("$.students[0].touchedLevels").value(3));
    }

    /** #211 2: 새 학생이 컴파일 오류만 5번 되풀이해도 강사 화면에 「시작 전」이 아니라 지금 단계·실패 5·막힘으로 보인다. */
    @Test
    void aStudentWhoOnlyRepeatsCompileErrorsIsStuckOnThatLevel() throws Exception {
        for (int i = 0; i < 5; i++) progress.recordCompileError(studentA1, "level-001");
        mvc.perform(get("/api/classrooms/" + classA1 + "/progress").session(login("inst-a1")))
                .andExpect(jsonPath("$.students[0].current.levelId").value("level-001"))
                .andExpect(jsonPath("$.students[0].current.fails").value(5))
                .andExpect(jsonPath("$.students[0].current.attempts").value(5))
                .andExpect(jsonPath("$.students[0].current.lastEnd").value("compile-error"))
                .andExpect(jsonPath("$.students[0].stuck").value(true));
    }

    @Test
    void aStudentWithoutProgressHasNoCurrentLevelAndIsNotStuck() throws Exception {
        mvc.perform(get("/api/classrooms/" + classA1 + "/progress").session(login("inst-a1")))
                .andExpect(jsonPath("$.students[0].current").doesNotExist())
                .andExpect(jsonPath("$.students[0].stuck").value(false))
                .andExpect(jsonPath("$.students[0].stars").value(0));
    }

    @Test
    void openingTheTeacherHintRaisesAHandThatTheClassInstructorCanLower() throws Exception {
        fail(studentA1, "level-001", 3);
        MockHttpSession student = login("stud-a1");
        MockHttpSession inst = login("inst-a1");
        mvc.perform(get("/api/classrooms/" + classA1 + "/progress").session(inst)).andExpect(jsonPath("$.students[0].call").doesNotExist());

        call(student, "level-001");
        mvc.perform(get("/api/classrooms/" + classA1 + "/progress").session(inst))
                .andExpect(jsonPath("$.students[0].call.levelId").value("level-001"))
                .andExpect(jsonPath("$.students[0].call.fails").value(3));
        // 다른 반 강사에게는 보이지 않는다
        mvc.perform(get("/api/classrooms/" + classA2 + "/progress").session(login("inst-a2"))).andExpect(jsonPath("$.students[0].call").doesNotExist());

        mvc.perform(delete("/api/classrooms/" + classA1 + "/students/" + studentA1 + "/call").session(inst).with(xsrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/classrooms/" + classA1 + "/progress").session(inst)).andExpect(jsonPath("$.students[0].call").doesNotExist());
        mvc.perform(delete("/api/classrooms/" + classA1 + "/students/" + studentA1 + "/call").session(inst).with(xsrf())).andExpect(status().isNotFound());
    }

    @Test
    void callingAgainWhileOpenKeepsOneCallAndTheOriginalTime() throws Exception {
        MockHttpSession student = login("stud-a1");
        call(student, "level-001");
        progress.recordSubmission(studentA1, "level-001", true, false, false, "x", "escaped"); // 2번 단계는 앞 단계를 풀어야 열린다(잠긴 단계엔 힌트도 못 보낸다)
        String first = jdbc.sql("SELECT called_at FROM teacher_call").query(String.class).single();
        call(student, "level-002");
        call(student, "level-002");
        mvc.perform(get("/api/classrooms/" + classA1 + "/progress").session(login("inst-a1")))
                .andExpect(jsonPath("$.students[0].call.levelId").value("level-002"));
        org.junit.jupiter.api.Assertions.assertEquals(1, jdbc.sql("SELECT COUNT(*) FROM teacher_call").query(Integer.class).single());
        org.junit.jupiter.api.Assertions.assertEquals(first, jdbc.sql("SELECT called_at FROM teacher_call").query(String.class).single());
    }

    @Test
    void callingersAreListedFirstThenByNameWithoutRanking() throws Exception {
        long s4 = accounts.insert(academyA, "stud-a4", encoder.encode(PASSWORD), "가나다", kr.sandcorp.dungeon.backend.account.Role.STUDENT);
        classrooms.addMember(classA1, s4);
        progress.recordSubmission(s4, "level-001", true, true, true, "x", "escaped");
        call(login("stud-a1"), "level-001");
        // 별이 가장 많은 학생(s4)이 위에 오지 않는다: 호출 중인 stud-a1 이 먼저, 그다음 이름 순
        mvc.perform(get("/api/classrooms/" + classA1 + "/progress").session(login("inst-a1")))
                .andExpect(jsonPath("$.students[*].id", contains((int) studentA1, (int) s4)));
    }
}
