package kr.sandcorp.dungeon.backend;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import kr.sandcorp.dungeon.backend.account.AccountRepository;
import kr.sandcorp.dungeon.backend.account.Role;
import kr.sandcorp.dungeon.backend.classroom.AcademyRepository;
import kr.sandcorp.dungeon.backend.classroom.ClassroomRepository;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/**
 * 백엔드 API 시험의 공통 바탕. SQLite 시험 DB 는 시험 묶음마다 임시 폴더에 새로 만들고(마이그레이션이 그 위에서 돈다),
 * 시험마다 표를 비우고 같은 학원 둘을 다시 채운다. 비밀번호 해시는 비용을 최소로 낮춘다.
 */
@SpringBootTest(
        properties = {
            "dungeon.security.bcrypt-strength=4",
            "dungeon.bootstrap.admin-username=",
            "dungeon.bootstrap.admin-password="
        })
@AutoConfigureMockMvc
public abstract class ApiTestBase {
    public static final String PASSWORD = "pw-for-tests-1";

    private static final Path DATA_DIR = tempDir();

    private static Path tempDir() {
        try {
            Path dir = Files.createTempDirectory("dungeon-test-db");
            dir.toFile().deleteOnExit();
            return dir;
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("dungeon.data-dir", DATA_DIR::toString);
    }

    /**
     * 화면이 하는 대로 XSRF-TOKEN 쿠키와 같은 값을 X-XSRF-TOKEN 머리글로 보낸다.
     * (spring-security-test 의 csrf() 는 공유 필터의 토큰 저장소를 바꿔 놓아 쿠키 발급 시험을 흔든다.)
     */
    public static RequestPostProcessor xsrf() {
        return request -> {
            request.setCookies(append(request.getCookies(), new jakarta.servlet.http.Cookie("XSRF-TOKEN", "test-xsrf-token")));
            request.addHeader("X-XSRF-TOKEN", "test-xsrf-token");
            return request;
        };
    }

    private static jakarta.servlet.http.Cookie[] append(jakarta.servlet.http.Cookie[] cookies, jakarta.servlet.http.Cookie extra) {
        if (cookies == null) return new jakarta.servlet.http.Cookie[] {extra};
        var all = java.util.Arrays.copyOf(cookies, cookies.length + 1);
        all[cookies.length] = extra;
        return all;
    }

    @Autowired protected MockMvc mvc;
    @Autowired protected JdbcClient jdbc;
    @Autowired protected AccountRepository accounts;
    @Autowired protected AcademyRepository academies;
    @Autowired protected ClassroomRepository classrooms;
    @Autowired protected PasswordEncoder encoder;

    /** 학원 A: 관리자·강사 둘·학생 셋, 반 1A(강사 a1, 학생 s1)·1B(강사 a2, 학생 s2). 학원 B: 관리자·강사·학생. */
    protected long academyA;
    protected long academyB;
    protected long classA1;
    protected long classA2;
    protected long classB;
    protected long adminA;
    protected long instructorA1;
    protected long instructorA2;
    protected long studentA1;
    protected long studentA2;
    protected long studentA3;
    protected long adminB;
    protected long instructorB;
    protected long studentB;

    @BeforeEach
    void seed() {
        for (String table : new String[] {"hint_use", "level_progress", "classroom_setting", "classroom_member", "classroom", "app_user", "academy"}) {
            jdbc.sql("DELETE FROM " + table).update();
        }
        academyA = academies.insert("학원 A");
        academyB = academies.insert("학원 B");
        adminA = user(academyA, "admin-a", Role.ACADEMY_ADMIN);
        instructorA1 = user(academyA, "inst-a1", Role.INSTRUCTOR);
        instructorA2 = user(academyA, "inst-a2", Role.INSTRUCTOR);
        studentA1 = user(academyA, "stud-a1", Role.STUDENT);
        studentA2 = user(academyA, "stud-a2", Role.STUDENT);
        studentA3 = user(academyA, "stud-a3", Role.STUDENT);
        adminB = user(academyB, "admin-b", Role.ACADEMY_ADMIN);
        instructorB = user(academyB, "inst-b", Role.INSTRUCTOR);
        studentB = user(academyB, "stud-b", Role.STUDENT);
        classA1 = classrooms.insert(academyA, "1A");
        classA2 = classrooms.insert(academyA, "1B");
        classB = classrooms.insert(academyB, "2A");
        classrooms.addMember(classA1, instructorA1);
        classrooms.addMember(classA1, studentA1);
        classrooms.addMember(classA2, instructorA2);
        classrooms.addMember(classA2, studentA2);
        classrooms.addMember(classB, instructorB);
        classrooms.addMember(classB, studentB);
    }

    private long user(long academyId, String username, Role role) {
        return accounts.insert(academyId, username, encoder.encode(PASSWORD), username, role);
    }

    /** 로그인해서 세션을 돌려준다. */
    protected MockHttpSession login(String username) throws Exception {
        var result = mvc.perform(post("/api/auth/login")
                        .with(xsrf())
                        .contentType("application/json")
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + PASSWORD + "\"}"))
                .andReturn();
        if (result.getResponse().getStatus() != 200) {
            throw new AssertionError("login failed: " + result.getResponse().getStatus());
        }
        return (MockHttpSession) result.getRequest().getSession(false);
    }
}
