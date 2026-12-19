package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertFalse;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

/**
 * 시작 코드(일부러 덜 된 초안)를 고치지 않고 그대로 실행해도 ★★★ 이 되는 단계는 없다.
 * 줄 겹침({@link StartCodeOverlapTest})은 글자만 비교하지만 여기는 실제로 돌려 별을 본다.
 */
class StartCodeStarsTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));

    @ParameterizedTest(name = "{0} 시작 코드를 그대로 돌려도 ★★★ 이 아니다")
    @MethodSource("kr.sandcorp.dungeon.LevelsTest#levelIds")
    @SuppressWarnings("unchecked")
    void startCodeAloneDoesNotEarnAllStars(String id) throws Exception {
        Map<String, Object> raw = (Map<String, Object>) Json.parse(Files.readString(LEVELS.resolve(id + ".json")));
        if (Boolean.TRUE.equals(raw.get("startCodeBroken"))) return;
        Level level = Level.parse(Files.readString(LEVELS.resolve(id + ".json")));
        String source = StudentSource.load().wrap((String) raw.get("startCode"));
        Trace t = Simulation.run(level, JavaSource.factory(source), source);
        assertFalse(t.earnedStars() == 3, id + ": 시작 코드가 고치지 않아도 ★★★ 이다 " + t.toJson());
    }
}
