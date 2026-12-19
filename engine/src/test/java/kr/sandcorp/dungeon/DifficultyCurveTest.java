package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 난이도 곡선: 규칙 자체의 단위 시험 + 지금 1–200단계를 재어 어긋남을 경고로 찍는 시험(빌드는 깨지 않는다). */
class DifficultyCurveTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));
    private static final double WIGGLE = LevelMeasures.WIGGLE;

    /** 층 하나의 점수 20개를 {@code base} 만큼 올려 한 층씩 이어 붙인다. */
    private static List<DifficultyCurve.Entry> floors(double[]... scores) {
        List<DifficultyCurve.Entry> out = new ArrayList<>();
        int n = 1;
        for (double[] floor : scores) for (double s : floor) out.add(new DifficultyCurve.Entry(n++, s, false));
        return out;
    }

    private static double[] ramp(double from) {
        double[] s = new double[20];
        for (int i = 0; i < 19; i++) s[i] = from + i;
        s[19] = from + 25;
        return s;
    }

    @Test
    void scoreGrowsWithTurnsForksAndConcepts() {
        double base = DifficultyCurve.score(10, 0, 0);
        assertTrue(DifficultyCurve.score(30, 0, 0) > base);
        assertTrue(DifficultyCurve.score(10, 2, 0) > base);
        assertTrue(DifficultyCurve.score(10, 0, 3) > base);
        assertEquals(100.0, DifficultyCurve.score(500, 50, 50), 1e-9);
        assertEquals(0.0, DifficultyCurve.score(0, 0, 0), 1e-9);
    }

    @Test
    void risingFloorsPass() {
        assertEquals(List.of(), DifficultyCurve.check(floors(ramp(10), ramp(40), ramp(70)), WIGGLE));
    }

    @Test
    void dropBeyondWiggleIsFlaggedButSmallWiggleIsNot() {
        double[] f = ramp(10);
        f[10] = f[9] - WIGGLE;
        assertEquals(List.of(), DifficultyCurve.check(floors(f), WIGGLE));
        f[10] = f[9] - WIGGLE - 1;
        List<String> bad = DifficultyCurve.check(floors(f), WIGGLE);
        assertEquals(1, bad.size(), bad.toString());
        assertTrue(bad.get(0).contains("1층 11단계"), bad.get(0));
    }

    @Test
    void bossMustBeTheFloorMaximum() {
        double[] f = ramp(10);
        f[19] = f[18];
        List<String> bad = DifficultyCurve.check(floors(f), WIGGLE);
        assertEquals(1, bad.size(), bad.toString());
        assertTrue(bad.get(0).contains("보스방"), bad.get(0));
    }

    @Test
    void floorMeansMustRiseFloorAfterFloor() {
        List<String> bad = DifficultyCurve.check(floors(ramp(40), ramp(10)), WIGGLE);
        assertEquals(1, bad.size(), bad.toString());
        assertTrue(bad.get(0).startsWith("층 평균 1층"), bad.get(0));
    }

    @Test
    void flatQuarterMeansAreFlagged() {
        double[] f = ramp(10);
        for (int i = 5; i < 10; i++) f[i] = f[4]; // 6–10 구간 평균이 1–5 보다 높지 않다…
        for (int i = 0; i < 5; i++) f[i] = f[4];
        List<String> bad = DifficultyCurve.check(floors(f), WIGGLE);
        assertTrue(bad.stream().anyMatch(s -> s.contains("구간 평균이 오르지 않는다")), bad.toString());
    }

    @Test
    void firstUseOfAConceptIsLeftOutOfJudgement() {
        List<DifficultyCurve.Entry> in = floors(ramp(10));
        double[] f = ramp(10);
        f[10] = 0; // 큰 떨어짐
        List<DifficultyCurve.Entry> dropped = floors(f);
        assertEquals(1, DifficultyCurve.check(dropped, WIGGLE).stream().filter(s -> s.contains("1층 11단계")).count());
        dropped.set(10, new DifficultyCurve.Entry(11, 0, true));
        assertTrue(DifficultyCurve.check(dropped, WIGGLE).stream().noneMatch(s -> s.contains("1층 11단계")));
        assertEquals(List.of(), DifficultyCurve.check(in, WIGGLE));
    }

    /**
     * 지금 1–200단계의 곡선 어긋남을 찍는다. {@link LevelMeasures#ENFORCED_FLOORS} 층까지의 어긋남은 실패로 올리고, 나머지 층은 경고로만 둔다.
     * 기준선 표: docs/level-map-baseline.md (./gradlew :engine:levelBaseline 으로 다시 쓴다).
     */
    @Test
    void currentLevelsCurveWarnings() throws Exception {
        List<LevelMeasures.Row> rows = LevelMeasures.all(LEVELS);
        assertEquals(200, rows.size());
        List<String> bad = LevelMeasures.violations(rows);
        String report = "난이도 곡선 경고: 위반 " + bad.size() + " 건 (허용 굴곡 " + WIGGLE + "점)\n" + String.join("\n", bad) + "\n";
        System.out.print(report);
        Path out = Path.of("build", "difficulty-curve-violations.txt");
        Files.createDirectories(out.getParent());
        Files.writeString(out, report);
        assertEquals(List.of(), LevelMeasures.enforcedCurveViolations(rows), "1–" + LevelMeasures.ENFORCED_FLOORS + "층 난이도 곡선이 어긋난다");
    }
}
