package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

/**
 * 화면 시험이 쓰는 web/fixtures/*.trace.json 은 엔진이 만든 것과 같아야 한다. 고칠 때는 UPDATE_FIXTURES=1.
 * level-001 은 levels/ 의 단계, world·world-fail·gates 는 web/fixtures/ 의 순찰·문·함정·공방 문 단계다(`<이름>.level.json` + `<이름>.solution.java`).
 */
class TraceFixtureTest {
    private static void check(Path levelFile, Path solutionFile, Path fixture) throws Exception {
        Level level = Level.parse(Files.readString(levelFile));
        Adventure student = JavaSource.load(Files.readString(solutionFile));
        String json = Simulation.run(level, student).toJson() + "\n";
        if (System.getenv("UPDATE_FIXTURES") != null) Files.writeString(fixture, json);
        assertEquals(json, Files.readString(fixture), fixture.getFileName() + ": 엔진 출력이 바뀌었다 — UPDATE_FIXTURES=1 로 다시 만든다");
    }

    @Test
    void level001TraceFixtureMatchesEngine() throws Exception {
        Path levels = Path.of(System.getProperty("levels.dir"));
        Path fx = levels.resolveSibling("web/fixtures");
        check(levels.resolve("level-001.json"), levels.resolve("level-001.solution.java"), fx.resolve("level-001.trace.json"));
    }

    /** 화면이 열쇠·잠긴 출구·답하기를 그리는 걸 눈으로 보는 실제 단계의 모범 풀이 Trace. */
    @Test
    void realLevelTraceFixturesMatchEngine() throws Exception {
        Path levels = Path.of(System.getProperty("levels.dir"));
        Path fx = levels.resolveSibling("web/fixtures");
        for (String name : new String[] {"level-121", "level-141", "level-142"}) {
            check(levels.resolve(name + ".json"), levels.resolve(name + ".solution.java"), fx.resolve(name + ".trace.json"));
        }
    }

    @Test
    void worldTraceFixturesMatchEngine() throws Exception {
        Path fx = Path.of(System.getProperty("levels.dir")).resolveSibling("web/fixtures");
        for (String name : new String[] {"world", "world-fail", "gates"}) {
            check(fx.resolve(name + ".level.json"), fx.resolve(name + ".solution.java"), fx.resolve(name + ".trace.json"));
        }
    }
}
