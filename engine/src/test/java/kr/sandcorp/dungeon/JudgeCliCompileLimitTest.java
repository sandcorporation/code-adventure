package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

/** 컴파일 단계에도 따로 시간 한도가 있다 — 한도를 넘으면 `{"status":"timeout"}` 이고 실행 한도(timeLimitMs)와 따로 센다. */
class JudgeCliCompileLimitTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir", "../levels"));

    @Test
    void compileThatOutlastsItsLimitEndsAsTimeout() throws Exception {
        String level = Files.readString(LEVELS.resolve("level-003.json"));
        String solution = Files.readString(LEVELS.resolve("level-003.solution.java"));
        assertEquals("{\"status\":\"timeout\"}", JudgeCli.judge(level, solution, 1));
    }

    @Test
    void compileWithinItsLimitIsJudgedAsBefore() throws Exception {
        String level = Files.readString(LEVELS.resolve("level-003.json"));
        String solution = Files.readString(LEVELS.resolve("level-003.solution.java"));
        String ok = JudgeCli.judge(level, solution, 60_000);
        assertTrue(ok.startsWith("{\"status\":\"judged\""), ok);
    }
}
