package kr.sandcorp.dungeon.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import kr.sandcorp.dungeon.Json;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.ResultActions;

/** 모험가 꾸미기: 모은 별이 문턱 미만이면 고를 수 없고, 고른 것은 학생별로 저장돼 다른 PC(새 로그인)에서도 보인다. 문턱은 이야기 파일(story.json)의 값이다. */
class LookApiTest extends ApiTestBase {
    private ResultActions pick(MockHttpSession session, String helmet, String cape, String color) throws Exception {
        return mvc.perform(put("/api/look").session(session).with(xsrf()).contentType("application/json")
                .content("{\"helmet\":\"" + helmet + "\",\"cape\":\"" + cape + "\",\"color\":\"" + color + "\"}"));
    }

    /** 별 n 개를 모은 것으로 만든다(단계마다 별 셋씩). */
    private void giveStars(long userId, int n) {
        for (int i = 0; i < n; i++) {
            int level = i / 3;
            String col = new String[] {"star_escape", "star_treasure", "star_code"}[i % 3];
            jdbc.sql("INSERT INTO level_progress (user_id, level_id, " + col + ", attempts, updated_at) VALUES (:u, :l, 1, 1, '2026-01-01T00:00:00Z') "
                            + "ON CONFLICT (user_id, level_id) DO UPDATE SET " + col + " = 1")
                    .param("u", userId)
                    .param("l", "level-" + String.format("%03d", level + 1))
                    .update();
        }
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> storySlots() throws Exception {
        String json = Files.readString(Path.of(System.getProperty("levels.dir")).resolveSibling("story.json"));
        return (List<Map<String, Object>>) ((Map<String, Object>) ((Map<String, Object>) Json.parse(json)).get("cosmetics")).get("slots");
    }

    @Test
    void newStudentGetsTheDefaultLook() throws Exception {
        mvc.perform(get("/api/look").session(login("stud-a1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.helmet").value("knight"))
                .andExpect(jsonPath("$.cape").value("knight"))
                .andExpect(jsonPath("$.color").value("default"))
                .andExpect(jsonPath("$.stars").value(0));
    }

    @Test
    void anOptionBelowItsThresholdCannotBePickedAndNothingIsSaved() throws Exception {
        MockHttpSession me = login("stud-a1");
        giveStars(studentA1, 29);
        pick(me, "bear", "knight", "default").andExpect(status().isForbidden());
        mvc.perform(get("/api/look").session(me)).andExpect(jsonPath("$.helmet").value("knight")).andExpect(jsonPath("$.stars").value(29));
        assertEquals(0, jdbc.sql("SELECT COUNT(*) FROM student_look").query(Integer.class).single());
    }

    @Test
    void thePickedLookIsSavedAndSeenFromAnotherLogin() throws Exception {
        giveStars(studentA1, 30);
        pick(login("stud-a1"), "bear", "knight", "default")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.helmet").value("bear"))
                .andExpect(jsonPath("$.stars").value(30));
        // 다른 PC = 새 로그인(새 세션)
        mvc.perform(get("/api/look").session(login("stud-a1")))
                .andExpect(jsonPath("$.helmet").value("bear"))
                .andExpect(jsonPath("$.cape").value("knight"))
                .andExpect(jsonPath("$.color").value("default"));
        // 다른 학생의 모양은 그대로다
        mvc.perform(get("/api/look").session(login("stud-a2"))).andExpect(jsonPath("$.helmet").value("knight"));
    }

    @Test
    void pickingAgainReplacesTheSavedLookAndNeverSpendsStars() throws Exception {
        giveStars(studentA1, 100);
        MockHttpSession me = login("stud-a1");
        pick(me, "bear", "mage", "ember").andExpect(status().isOk());
        pick(me, "wizard", "mage", "violet").andExpect(status().isOk()).andExpect(jsonPath("$.helmet").value("wizard")).andExpect(jsonPath("$.stars").value(100));
        pick(me, "knight", "knight", "default").andExpect(status().isOk());
        assertEquals(1, jdbc.sql("SELECT COUNT(*) FROM student_look WHERE user_id = :u").param("u", studentA1).query(Integer.class).single());
        assertEquals(100, jdbc.sql("SELECT SUM(star_escape + star_treasure + star_code) FROM level_progress WHERE user_id = :u").param("u", studentA1).query(Integer.class).single());
    }

    @Test
    void unknownValuesAreRejected() throws Exception {
        giveStars(studentA1, 600);
        MockHttpSession me = login("stud-a1");
        pick(me, "crown", "knight", "default").andExpect(status().isBadRequest());
        pick(me, "knight", "knight", "#ff0000").andExpect(status().isBadRequest());
        mvc.perform(put("/api/look").session(me).with(xsrf()).contentType("application/json").content("{\"helmet\":\"knight\"}")).andExpect(status().isBadRequest());
    }

    @Test
    void everyThresholdInTheStoryFileHoldsExactly() throws Exception {
        MockHttpSession me = login("stud-a1");
        int checked = 0;
        for (Map<String, Object> slot : storySlots()) {
            for (Object o : (List<?>) slot.get("options")) {
                @SuppressWarnings("unchecked")
                Map<String, Object> option = (Map<String, Object>) o;
                int need = ((Number) option.get("stars")).intValue();
                if (need == 0) continue;
                jdbc.sql("DELETE FROM level_progress WHERE user_id = :u").param("u", studentA1).update();
                giveStars(studentA1, need - 1);
                pick(me, slot.get("id").equals("helmet") ? (String) option.get("id") : "knight", slot.get("id").equals("cape") ? (String) option.get("id") : "knight", slot.get("id").equals("color") ? (String) option.get("id") : "default")
                        .andExpect(status().isForbidden());
                giveStars(studentA1, need);
                pick(me, slot.get("id").equals("helmet") ? (String) option.get("id") : "knight", slot.get("id").equals("cape") ? (String) option.get("id") : "knight", slot.get("id").equals("color") ? (String) option.get("id") : "default")
                        .andExpect(status().isOk());
                checked++;
            }
        }
        assertEquals(true, checked >= 7, "문턱이 있는 값을 모두 봤다: " + checked);
    }

    @Test
    void lookNeedsALogin() throws Exception {
        mvc.perform(get("/api/look")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/look").with(xsrf()).contentType("application/json").content("{\"helmet\":\"knight\",\"cape\":\"knight\",\"color\":\"default\"}")).andExpect(status().isUnauthorized());
    }
}
