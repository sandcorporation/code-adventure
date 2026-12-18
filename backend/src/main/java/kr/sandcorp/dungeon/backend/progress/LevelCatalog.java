package kr.sandcorp.dungeon.backend.progress;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import kr.sandcorp.dungeon.Level;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;

/** 서버가 재판정할 수 있는 단계. jar 에 실린 `levels/level-NNN.json` 을 시작할 때 읽는다(읽히지 않는 단계가 있으면 서버가 뜨지 않는다). */
@Component
public class LevelCatalog {
    private final Map<String, String> jsonById = new TreeMap<>();

    LevelCatalog() throws IOException {
        for (Resource r : new PathMatchingResourcePatternResolver().getResources("classpath*:levels/level-*.json")) {
            String json = new String(r.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            jsonById.put(Level.parse(json).id, json);
        }
    }

    public Optional<String> json(String levelId) {
        return Optional.ofNullable(jsonById.get(levelId));
    }

    public java.util.Set<String> ids() {
        return java.util.Collections.unmodifiableSet(jsonById.keySet());
    }

    public int size() {
        return jsonById.size();
    }
}
