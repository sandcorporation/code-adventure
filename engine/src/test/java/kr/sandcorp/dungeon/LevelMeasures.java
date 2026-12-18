package kr.sandcorp.dungeon;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 단계 1–200 을 재서 표로 만든다: 지도 수치({@link MapStats}) + 모범 풀이 턴·쓴 개념 + 난이도 점수.
 * 시험(DifficultyCurveTest)과 기준선 문서 생성(main)이 같이 쓴다. 문서 다시 쓰기: {@code ./gradlew :engine:levelBaseline}.
 */
final class LevelMeasures {
    static final int FIRST = 1;
    static final int LAST = 200;
    /** 허용 굴곡(점): 층 안에서 앞선 최댓값보다 이만큼까지 떨어져도 된다. 곡선 시험이 쓰는 숫자는 이것 하나다. */
    static final double WIGGLE = 6;

    record Row(int number, String title, MapStats map, int turns, List<String> concepts, boolean newConcept, double score) {
        int floor() {
            return DifficultyCurve.floorOf(number);
        }

        int slot() {
            return DifficultyCurve.slotOf(number);
        }
    }

    private LevelMeasures() {}

    /** 모범 풀이로 잰 한 단계. 개념 {@code seen} 은 앞 단계까지 나온 개념(새 개념 표시용). */
    static Row measure(Path levels, int number, Set<String> seen) throws Exception {
        String id = String.format("level-%03d", number);
        Level level = Level.parse(Files.readString(levels.resolve(id + ".json")));
        String source = Files.readString(levels.resolve(id + ".solution.java"));
        Trace trace = Simulation.run(level, JavaSource.factory(source), source);
        if (trace.end != Trace.End.ESCAPED) throw new IllegalStateException(id + ": 모범 풀이가 탈출하지 못한다 — " + trace.end);
        Concepts concepts = Concepts.analyze(source);
        List<String> used = new ArrayList<>(concepts.used);
        boolean fresh = used.stream().anyMatch(c -> !seen.contains(c));
        MapStats map = MapStats.of(level);
        double score = DifficultyCurve.score(trace.turns.size(), map.forks(), used.size());
        return new Row(number, level.title, map, trace.turns.size(), used, fresh, score);
    }

    static List<Row> all(Path levels) throws Exception {
        List<Row> rows = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (int n = FIRST; n <= LAST; n++) {
            Row r = measure(levels, n, seen);
            seen.addAll(r.concepts());
            rows.add(r);
        }
        return rows;
    }

    static List<String> violations(List<Row> rows) {
        return DifficultyCurve.check(
                rows.stream().map(r -> new DifficultyCurve.Entry(r.number(), r.score(), r.newConcept())).toList(), WIGGLE);
    }

    // ---- 기준선 문서 ----

    private static double avg(List<Row> rows, java.util.function.ToDoubleFunction<Row> f) {
        return rows.stream().mapToDouble(f).average().orElse(0);
    }

    static String baselineMarkdown(List<Row> rows) {
        List<String> bad = violations(rows);
        StringBuilder b = new StringBuilder();
        b.append("# 단계 지도 기준선 (1–200단계)\n\n");
        b.append("재생성: `./gradlew :engine:levelBaseline`\n\n");
        b.append("곡선 위반 **").append(bad.size()).append("** 건 · 방 있는 단계 **").append(rows.stream().filter(r -> r.map().rooms() > 0).count())
                .append("** · 갈림 없는 단계 **").append(rows.stream().filter(r -> r.map().forks() == 0).count()).append("** (200 중)\n\n");

        b.append("## 층별 평균\n\n");
        b.append("| 층 | 점수 | 판 크기 | 면적 | 열린 칸 | 방 | 갈림 | 막다른 | 모범 풀이 턴 | 개념 |\n|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|\n");
        for (int f = 1; f <= 10; f++) {
            final int floor = f;
            List<Row> r = rows.stream().filter(x -> x.floor() == floor).toList();
            b.append(String.format("| %d | %.1f | %.1f×%.1f | %.0f | %.1f | %.2f | %.2f | %.2f | %.1f | %.2f |%n", f,
                    avg(r, Row::score), avg(r, x -> x.map().width()), avg(r, x -> x.map().height()), avg(r, x -> x.map().area()),
                    avg(r, x -> x.map().open()), avg(r, x -> x.map().rooms()), avg(r, x -> x.map().forks()),
                    avg(r, x -> x.map().deadEnds()), avg(r, Row::turns), avg(r, x -> x.concepts().size())));
        }

        b.append("\n## 곡선 위반\n\n");
        if (bad.isEmpty()) b.append("없음\n");
        for (String s : bad) b.append("- ").append(s).append('\n');

        b.append("\n## 단계별\n\n");
        b.append("`*` = 새 개념이 처음 나오는 단계(곡선 판정에서 뺀다). 길 = 시작→보물→출구 최단 칸 수.\n\n");
        b.append("| 단계 | 층-자리 | 제목 | 판 | 열린 칸 | 방 | 갈림 | 막다른 | 길 | 턴 | 개념 | 점수 |\n|---:|:---:|---|:---:|---:|---:|---:|---:|---:|---:|---|---:|\n");
        for (Row r : rows) {
            MapStats m = r.map();
            b.append(String.format("| %d%s | %d-%d | %s | %d×%d | %d | %d | %d | %d | %d | %d | %s | %.1f |%n", r.number(), r.newConcept() ? "*" : "",
                    r.floor(), r.slot(), r.title(), m.width(), m.height(), m.open(), m.rooms(), m.forks(), m.deadEnds(), m.path(), r.turns(),
                    r.concepts().stream().collect(Collectors.joining(" ")), r.score()));
        }
        return b.toString();
    }

    /** 인자: 단계 폴더, 쓸 문서 경로. */
    public static void main(String[] args) throws Exception {
        List<Row> rows = all(Path.of(args[0]));
        Path out = Path.of(args[1]);
        Files.writeString(out, baselineMarkdown(rows));
        System.out.println("곡선 위반 " + violations(rows).size() + " 건, 문서 " + out);
    }
}
