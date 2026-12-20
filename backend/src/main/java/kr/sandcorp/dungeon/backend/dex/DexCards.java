package kr.sandcorp.dungeon.backend.dex;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import kr.sandcorp.dungeon.Json;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * 도감 카드 목록: 카드마다 id 와 「어느 단계의 어느 별로 열리나」. 글은 이야기 파일(story.json)에만 있고 서버는 열리는 조건만 읽는다
 * (jar 에 실린 사본을 시작할 때 한 번 읽는다 — 모르는 별 종류가 있으면 서버가 뜨지 않는다).
 */
@Component
public class DexCards {
    static final Set<String> STARS = Set.of("escape", "treasure", "code");

    /** 카드 하나: 이 단계에서 이 별을 받으면 열린다. */
    public record Card(String id, String levelId, String star) {}

    private final List<Card> cards = new ArrayList<>();

    DexCards() throws IOException {
        this(read());
    }

    @SuppressWarnings("unchecked")
    DexCards(String storyJson) {
        Object dex = ((java.util.Map<String, Object>) Json.parse(storyJson)).get("dex");
        if (dex == null) throw new IllegalStateException("story.json: dex 가 없다");
        Set<String> seen = new java.util.HashSet<>();
        for (Object o : (List<Object>) ((java.util.Map<String, Object>) dex).get("cards")) {
            java.util.Map<String, Object> card = (java.util.Map<String, Object>) o;
            java.util.Map<String, Object> opens = (java.util.Map<String, Object>) card.get("opens");
            Card c = new Card((String) card.get("id"), (String) opens.get("level"), (String) opens.get("star"));
            if (!seen.add(c.id())) throw new IllegalStateException("story.json: 도감 카드 id 가 겹친다: " + c.id());
            if (!STARS.contains(c.star())) throw new IllegalStateException("story.json: 도감 카드 " + c.id() + " 의 별 종류를 모른다: " + c.star());
            cards.add(c);
        }
    }

    private static String read() throws IOException {
        try (InputStream in = new ClassPathResource("story/story.json").getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    public List<Card> all() {
        return List.copyOf(cards);
    }
}
