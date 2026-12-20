package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

/**
 * 단계 지도 기준선 문서(docs/level-map-baseline.md)는 단계별 행(판 크기·방·갈림·점수)을 담는다 — 곡선 위반 수가 0 그대로여도 단계를 갈아 끼우면 행이 바뀐다(#196 5).
 * 지금 levels/ 로 다시 쓴 문서와 같지 않으면 빨강이다. 고치는 길: {@code ./gradlew :engine:levelBaseline} 으로 다시 쓰고 같이 커밋한다.
 */
class LevelBaselineDocTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));

    @Test
    void baselineDocMatchesCurrentLevels() throws Exception {
        Path doc = LEVELS.resolveSibling("docs").resolve("level-map-baseline.md");
        String now = LevelMeasures.baselineMarkdown(LevelMeasures.all(LEVELS), LevelMeasures.grammar(LEVELS)).replace("\r\n", "\n");
        String written = Files.readString(doc).replace("\r\n", "\n");
        assertEquals(now, written, "docs/level-map-baseline.md 가 지금 단계와 어긋난다 — `./gradlew :engine:levelBaseline` 으로 다시 쓰고 같이 커밋한다");
    }
}
