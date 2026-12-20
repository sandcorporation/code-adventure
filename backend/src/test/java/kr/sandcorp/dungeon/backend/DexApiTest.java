package kr.sandcorp.dungeon.backend;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import kr.sandcorp.dungeon.Json;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;

/** 도감: 단계를 깨면(별을 받으면) 그 단계의 카드가 열려 학생별로 저장되고, 못 만난 카드는 응답에 없다. 카드 목록·여는 조건은 이야기 파일(story.json)의 값이다. */
class DexApiTest extends ApiTestBase {
    private record Card(String id, String level, String star) {}

    @SuppressWarnings("unchecked")
    private static List<Card> storyCards() throws Exception {
        String json = Files.readString(Path.of(System.getProperty("levels.dir")).resolveSibling("story.json"));
        List<Card> out = new ArrayList<>();
        for (Object o : (List<Object>) ((Map<String, Object>) ((Map<String, Object>) Json.parse(json)).get("dex")).get("cards")) {
            Map<String, Object> card = (Map<String, Object>) o;
            Map<String, Object> opens = (Map<String, Object>) card.get("opens");
            out.add(new Card((String) card.get("id"), (String) opens.get("level"), (String) opens.get("star")));
        }
        return out;
    }

    /** 단계 한 줄의 별을 채운다(0 → 1 로만 간다). */
    private void giveStar(long userId, String levelId, String star) {
        jdbc.sql("INSERT INTO level_progress (user_id, level_id, star_" + star + ", attempts, updated_at) VALUES (:u, :l, 1, 1, '2026-01-01T00:00:00Z') "
                        + "ON CONFLICT (user_id, level_id) DO UPDATE SET star_" + star + " = 1")
                .param("u", userId)
                .param("l", levelId)
                .update();
    }

    private List<String> foundIds(MockHttpSession session) throws Exception {
        String body = mvc.perform(get("/api/dex").session(session)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        List<String> ids = new ArrayList<>();
        for (Object n : (List<?>) ((Map<?, ?>) Json.parse(body)).get("found")) ids.add((String) ((Map<?, ?>) n).get("cardId"));
        return ids;
    }

    @Test
    void newStudentHasNoCardsAndTheTotalIsTheStoryFileCount() throws Exception {
        mvc.perform(get("/api/dex").session(login("stud-a1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.found", hasSize(0)))
                .andExpect(jsonPath("$.total").value(storyCards().size()));
    }

    @Test
    void clearingALevelOpensItsCardsAndTheyAreSavedForAnotherLogin() throws Exception {
        String level = "level-001";
        String code = Files.readString(Path.of(System.getProperty("levels.dir"), level + ".solution.java")).replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n");
        MockHttpSession me = login("stud-a1");
        mvc.perform(post("/api/progress/levels/" + level + "/submissions").session(me).with(xsrf()).contentType("application/json").content("{\"code\":\"" + code + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stars.treasure").value("earned"));
        // 서버가 재판정해 보물 별을 받은 단계의 카드가 저장됐다(다른 PC = 새 로그인)
        List<String> expected = storyCards().stream().filter(c -> c.level().equals(level) && jdbc.sql("SELECT star_" + c.star() + " FROM level_progress WHERE user_id = :u AND level_id = :l").param("u", studentA1).param("l", level).query(Integer.class).single() == 1).map(Card::id).toList();
        assertTrue(expected.contains("treasure-1"), "1단계 보물 카드는 이 단계에서 열린다: " + expected);
        assertEquals(expected, foundIds(login("stud-a1")));
        assertEquals(expected.size(), jdbc.sql("SELECT COUNT(*) FROM student_dex WHERE user_id = :u").param("u", studentA1).query(Integer.class).single());
        // 다른 학생의 도감은 그대로 비어 있다
        assertEquals(List.of(), foundIds(login("stud-a2")));
    }

    @Test
    void aCardOnlyOpensWithItsOwnStarOnItsOwnLevel() throws Exception {
        MockHttpSession me = login("stud-a1");
        // 보스방(탈출 별)의 카드는 보물 별만으로는 안 열린다
        giveStar(studentA1, "level-020", "treasure");
        assertTrue(!foundIds(me).contains("boss-1"));
        giveStar(studentA1, "level-020", "escape");
        assertTrue(foundIds(me).contains("boss-1"));
        // 다른 단계의 별은 이 카드를 열지 않는다
        assertTrue(!foundIds(me).contains("boss-2"));
        assertTrue(!foundIds(me).contains("skeleton"));
    }

    @Test
    void everyCardInTheStoryFileOpensExactlyOnItsStar() throws Exception {
        MockHttpSession me = login("stud-a1");
        List<Card> cards = storyCards();
        assertTrue(cards.size() >= 20, "카드 수: " + cards.size());
        for (Card c : cards) {
            assertTrue(Files.exists(Path.of(System.getProperty("levels.dir"), c.level() + ".json")), c.id() + " 의 단계가 없다: " + c.level());
            jdbc.sql("DELETE FROM level_progress WHERE user_id = :u").param("u", studentA1).update();
            jdbc.sql("DELETE FROM student_dex WHERE user_id = :u").param("u", studentA1).update();
            giveStar(studentA1, c.level(), c.star());
            List<String> opened = foundIds(me);
            assertTrue(opened.contains(c.id()), c.id() + " 이(가) " + c.level() + " 의 " + c.star() + " 별로 열려야 한다: " + opened);
            // 같은 단계·같은 별로 열리는 다른 카드 말고는 열리지 않는다
            for (String id : opened) {
                Card o = cards.stream().filter(x -> x.id().equals(id)).findFirst().orElseThrow();
                assertEquals(c.level() + "/" + c.star(), o.level() + "/" + o.star(), id + " 이(가) 엉뚱하게 열렸다");
            }
        }
    }

    @Test
    void anOpenedCardStaysOpenAndKeepsItsTime() throws Exception {
        MockHttpSession me = login("stud-a1");
        giveStar(studentA1, "level-020", "escape");
        foundIds(me);
        String first = jdbc.sql("SELECT found_at FROM student_dex WHERE user_id = :u AND card_id = 'boss-1'").param("u", studentA1).query(String.class).single();
        giveStar(studentA1, "level-040", "escape");
        foundIds(me);
        assertEquals(first, jdbc.sql("SELECT found_at FROM student_dex WHERE user_id = :u AND card_id = 'boss-1'").param("u", studentA1).query(String.class).single());
        assertEquals(2, jdbc.sql("SELECT COUNT(*) FROM student_dex WHERE user_id = :u").param("u", studentA1).query(Integer.class).single());
    }

    @Test
    void thereIsNoWayToOpenACardFromTheScreenAndItNeedsALogin() throws Exception {
        mvc.perform(get("/api/dex")).andExpect(status().isUnauthorized());
        MockHttpSession me = login("stud-a1");
        mvc.perform(put("/api/dex").session(me).with(xsrf()).contentType("application/json").content("{\"cardId\":\"boss-1\"}")).andExpect(status().is4xxClientError());
        mvc.perform(post("/api/dex").session(me).with(xsrf()).contentType("application/json").content("{\"cardId\":\"boss-1\"}")).andExpect(status().is4xxClientError());
        assertEquals(List.of(), foundIds(me));
    }
}
