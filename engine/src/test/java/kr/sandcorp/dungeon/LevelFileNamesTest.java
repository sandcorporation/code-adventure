package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/** levels/ 의 단계 파일 이름은 층당 20단계 1–200 과 숨은 던전 901–910 안에서만 쓴다. */
class LevelFileNamesTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));
    private static final Pattern NAME = Pattern.compile("level-(\\d{3})(\\.solution\\.java|\\.naive\\.java|\\.json)");
    private static final List<String> OTHER = List.of("level.schema.json", "unlock-cases.json", "map-grammar.json");

    @Test
    void everyFileFollowsTheNamingRule() throws IOException {
        try (Stream<Path> files = Files.list(LEVELS)) {
            for (Path f : files.toList()) {
                String name = f.getFileName().toString();
                if (OTHER.contains(name)) continue;
                var m = NAME.matcher(name);
                assertTrue(m.matches(), name + " 은 level-NNN.json|.solution.java|.naive.java 꼴이 아니다");
                int n = Integer.parseInt(m.group(1));
                assertTrue((n >= 1 && n <= 200) || (n >= 901 && n <= 910), name + " 의 번호가 1–200·901–910 밖이다");
            }
        }
    }
}
