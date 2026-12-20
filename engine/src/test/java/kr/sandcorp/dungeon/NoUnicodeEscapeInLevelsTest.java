package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * 입구(서버 제출·브라우저 실행)는 원문에 역슬래시 + u 가 있으면 거절한다(#198). 그래서 학생에게 나가는 코드 — 모범 답·순진한 풀이·시작 코드(단계 JSON) —
 * 에 그 글자 조합이 있으면 학생이 시작 코드를 그대로 내도 거절당한다. levels/ 의 어떤 파일에도 없어야 한다(3–10층 포함).
 */
class NoUnicodeEscapeInLevelsTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));
    private static final String ESCAPE = "\\" + "u";

    @Test
    void noLevelFileHasBackslashU() throws IOException {
        List<Path> files;
        try (Stream<Path> s = Files.list(LEVELS)) {
            files = s.filter(p -> p.getFileName().toString().matches("level-\\d{3}\\.(json|solution\\.java|naive\\.java)")).sorted().toList();
        }
        assertTrue(files.size() >= 3 * 8, "levels/ 파일을 못 찾았다");
        for (Path f : files) {
            assertTrue(!Files.readString(f).contains(ESCAPE), f.getFileName() + " 에 역슬래시 + u 가 있다 — 학생이 그대로 내면 거절당한다");
        }
    }
}
