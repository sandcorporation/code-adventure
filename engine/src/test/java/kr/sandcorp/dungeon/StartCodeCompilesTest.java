package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

/** 모든 단계(숨은 던전 포함)의 시작 코드를 숨은 머리로 감싼 글이 컴파일된다. 일부러 오류를 내는 시작 코드는 `startCodeBroken` 으로 표시한다. */
class StartCodeCompilesTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));

    static Stream<String> levelIds() throws Exception {
        return LevelsTest.levelIds();
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> raw(String id) throws Exception {
        return (Map<String, Object>) Json.parse(Files.readString(LEVELS.resolve(id + ".json")));
    }

    @ParameterizedTest(name = "{0} 시작 코드가 컴파일된다")
    @MethodSource("levelIds")
    void startCodeCompiles(String id) throws Exception {
        Map<String, Object> d = raw(id);
        if (Boolean.TRUE.equals(d.get("startCodeBroken"))) return;
        String source = StudentSource.load().wrap((String) d.get("startCode"));
        assertDoesNotThrow(() -> JavaSource.factory(source), id + " 시작 코드를 감싼 글이 컴파일되지 않는다:\n" + source);
    }
}
