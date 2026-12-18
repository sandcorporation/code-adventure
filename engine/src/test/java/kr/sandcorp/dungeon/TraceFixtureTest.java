package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

/** 화면 시험이 쓰는 web/fixtures/level-001.trace.json 은 엔진이 만든 것과 같아야 한다. 고칠 때는 UPDATE_FIXTURES=1. */
class TraceFixtureTest {
    @Test
    void level001TraceFixtureMatchesEngine() throws Exception {
        Path levels = Path.of(System.getProperty("levels.dir"));
        Path fixture = levels.resolveSibling("web/fixtures/level-001.trace.json");
        Level level = Level.parse(Files.readString(levels.resolve("level-001.json")));
        Adventure student = JavaSource.load(Files.readString(levels.resolve("level-001.solution.java")));
        String json = Simulation.run(level, student).toJson() + "\n";
        if (System.getenv("UPDATE_FIXTURES") != null) Files.writeString(fixture, json);
        assertEquals(json, Files.readString(fixture), "엔진 출력이 바뀌었다 — UPDATE_FIXTURES=1 로 다시 만든다");
    }
}
