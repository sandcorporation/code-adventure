package kr.sandcorp.dungeon.backend.look;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import kr.sandcorp.dungeon.Json;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * 꾸미기 표: 칸(투구·망토·색)마다 고를 수 있는 값과 그것이 열리는 별 수. 정본은 이야기 파일(story.json)이고
 * 서버는 jar 에 실린 사본에서 시작할 때 한 번 읽는다(읽히지 않으면 서버가 뜨지 않는다).
 */
@Component
public class Cosmetics {
    /** 칸 하나: 값 id → 열리는 별 수(적은 순서가 아니라 파일 순서), 맨 앞 값이 기본이다. */
    public record Slot(String id, Map<String, Integer> unlockAt) {
        public String defaultOption() {
            return unlockAt.keySet().iterator().next();
        }
    }

    private final Map<String, Slot> slots = new LinkedHashMap<>();

    Cosmetics() throws IOException {
        this(read());
    }

    @SuppressWarnings("unchecked")
    Cosmetics(String storyJson) {
        Map<String, Object> story = (Map<String, Object>) Json.parse(storyJson);
        Map<String, Object> cosmetics = (Map<String, Object>) story.get("cosmetics");
        for (Object s : (List<Object>) cosmetics.get("slots")) {
            Map<String, Object> slot = (Map<String, Object>) s;
            Map<String, Integer> options = new LinkedHashMap<>();
            for (Object o : (List<Object>) slot.get("options")) {
                Map<String, Object> option = (Map<String, Object>) o;
                options.put((String) option.get("id"), ((Number) option.get("stars")).intValue());
            }
            if (options.isEmpty()) throw new IllegalStateException("story.json: 꾸미기 칸에 값이 없다: " + slot.get("id"));
            if (options.values().iterator().next() != 0) throw new IllegalStateException("story.json: 맨 앞 값(기본)은 별 0 에서 열려야 한다: " + slot.get("id"));
            slots.put((String) slot.get("id"), new Slot((String) slot.get("id"), options));
        }
    }

    private static String read() throws IOException {
        try (InputStream in = new ClassPathResource("story/story.json").getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    public Optional<Slot> slot(String id) {
        return Optional.ofNullable(slots.get(id));
    }

    public List<Slot> slots() {
        return List.copyOf(slots.values());
    }
}
