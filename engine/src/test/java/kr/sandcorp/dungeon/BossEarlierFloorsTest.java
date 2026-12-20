package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * 앞 층의 모범 답안으로는 보스방(3–10층의 20단계) 출구 별을 못 받는다 — 「그 층 개념 없이는 이길 수 없다」.
 * 앞 층 답이 기본 판을 우연히 탈출하는 것은 괜찮고, 모든 판에서 출구에 닿아 별을 받는 것만 막는다.
 */
class BossEarlierFloorsTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));

    @Test
    void earlierFloorSolutionsNeverEarnABossEscapeStar() throws Exception {
        List<Integer> numbers = numbers();
        List<String> sources = new ArrayList<>();
        List<Integer> sourceNumbers = new ArrayList<>();
        for (int n : numbers) {
            if (n > 0 && n <= 200) {
                sources.add(Files.readString(LEVELS.resolve(id(n) + ".solution.java")));
                sourceNumbers.add(n);
            }
        }
        List<Supplier<Adventure>> factories = JavaSource.factories(sources);
        List<String> offenders = new ArrayList<>();
        for (int floor = 3; floor <= 10; floor++) {
            int boss = floor * 20;
            Level level = Level.parse(Files.readString(LEVELS.resolve(id(boss) + ".json")));
            assertTrue(level.boss, id(boss) + " 는 보스방이다");
            for (int i = 0; i < factories.size(); i++) {
                int n = sourceNumbers.get(i);
                if (n > (floor - 1) * 20) continue;
                Trace t;
                try {
                    t = Simulation.run(level, factories.get(i), sources.get(i));
                } catch (RuntimeException e) {
                    continue;
                }
                if (t.star(Trace.Star.ESCAPE) == Trace.StarState.EARNED) offenders.add(id(n) + " → " + floor + "층 보스 " + id(boss));
            }
        }
        assertTrue(offenders.isEmpty(), "앞 층 모범 답안이 보스방 출구 별을 받는다: " + offenders);
    }

    private static String id(int n) {
        return String.format("level-%03d", n);
    }

    private static List<Integer> numbers() throws IOException {
        try (Stream<Path> files = Files.list(LEVELS)) {
            return files.map(p -> p.getFileName().toString())
                    .filter(f -> f.matches("level-\\d{3}\\.solution\\.java"))
                    .map(f -> Integer.parseInt(f.substring(6, 9)))
                    .sorted()
                    .toList();
        }
    }
}
