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

    /**
     * 실패로 올린 층 수: 1층부터 이 수까지는 지도 문법·난이도 곡선 어긋남이 시험을 깬다. 나머지 층은 경고로만 찍는다.
     * 층 지도를 새로 그리는 티켓이 끝날 때마다 하나씩 올린다. 보스방(20번 자리)은 지도를 다시 그린 층에서도 문법 시험 밖이다.
     */
    static final int ENFORCED_FLOORS = 10;

    private LevelMeasures() {}

    /** 곡선 위반 줄 가운데 실패로 올린 층의 것(층 안 줄 「N층 …」, 층 평균 줄 「층 평균 N층 …」은 두 층 다 실패로 올린 쌍만). */
    static List<String> enforcedCurveViolations(List<Row> rows) {
        return violations(rows).stream().filter(s -> {
            for (int f = 1; f <= ENFORCED_FLOORS; f++) {
                if (s.startsWith(f + "층 ")) return true;
                if (f < ENFORCED_FLOORS && s.startsWith("층 평균 " + f + "층 ")) return true;
            }
            return false;
        }).toList();
    }

    /** 실패로 올린 층의 1–19 번 자리 지도 문법 위반 줄. */
    static List<String> enforcedGrammarViolations(Path levels) throws Exception {
        MapGrammar g = MapGrammar.parse(Files.readString(levels.resolve("map-grammar.json")));
        List<String> lines = new ArrayList<>();
        for (int n = FIRST; n <= ENFORCED_FLOORS * DifficultyCurve.LEVELS_PER_FLOOR; n++) {
            if (DifficultyCurve.slotOf(n) == DifficultyCurve.LEVELS_PER_FLOOR) continue;
            Level level = Level.parse(Files.readString(levels.resolve(String.format("level-%03d.json", n))));
            List<String> bad = g.violations(n, level);
            if (!bad.isEmpty()) lines.add(DifficultyCurve.floorOf(n) + "층 " + DifficultyCurve.slotOf(n) + "단계(#" + n + ") " + String.join(" · ", bad));
        }
        return lines;
    }

    /** 모범 풀이로 잰 한 단계. 개념 {@code seen} 은 앞 단계까지 나온 개념(새 개념 표시용). */
    static Row measure(Path levels, int number, Set<String> seen) throws Exception {
        String id = String.format("level-%03d", number);
        String source = Files.readString(levels.resolve(id + ".solution.java"));
        return measure(levels, number, seen, source, JavaSource.factory(source));
    }

    private static Row measure(Path levels, int number, Set<String> seen, String source, java.util.function.Supplier<Adventure> factory) throws Exception {
        String id = String.format("level-%03d", number);
        Level level = Level.parse(Files.readString(levels.resolve(id + ".json")));
        Trace trace = Simulation.run(level, factory, source);
        if (trace.end != Trace.End.ESCAPED) throw new IllegalStateException(id + ": 모범 풀이가 탈출하지 못한다 — " + trace.end);
        Concepts concepts = Concepts.analyze(source);
        List<String> used = new ArrayList<>(concepts.used);
        boolean fresh = used.stream().anyMatch(c -> !seen.contains(c));
        MapStats map = MapStats.of(level);
        double score = DifficultyCurve.score(trace.turns.size(), map.forks(), used.size());
        return new Row(number, level.title, map, trace.turns.size(), used, fresh, score);
    }

    /** 200 단계를 재느라 컴파일러를 200번 부르던 것을 한 번으로 줄였다(시험이 부하에서 5초 한도를 넘던 이유). */
    static List<Row> all(Path levels) throws Exception {
        List<String> sources = new ArrayList<>();
        for (int n = FIRST; n <= LAST; n++) sources.add(Files.readString(levels.resolve(String.format("level-%03d.solution.java", n))));
        List<java.util.function.Supplier<Adventure>> factories = JavaSource.factories(sources);
        List<Row> rows = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (int n = FIRST; n <= LAST; n++) {
            Row r = measure(levels, n, seen, sources.get(n - FIRST), factories.get(n - FIRST));
            seen.addAll(r.concepts());
            rows.add(r);
        }
        return rows;
    }

    static List<String> violations(List<Row> rows) {
        return DifficultyCurve.check(
                rows.stream().map(r -> new DifficultyCurve.Entry(r.number(), r.score(), r.newConcept())).toList(), WIGGLE);
    }

    // ---- 지도 문법(levels/map-grammar.json) ----

    /** 1–200단계를 문법에 댄 결과. {@code lines} = 범위 밖 단계마다 한 줄, {@code byKind} = 어긋난 항목 종류별 단계 수. */
    record GrammarReport(int outside, List<String> lines, java.util.Map<String, Integer> byKind) {
        String summary() {
            return byKind.entrySet().stream().map(e -> e.getKey() + " " + e.getValue()).collect(Collectors.joining(" · "));
        }
    }

    private static final List<String> KINDS = List.of("가로", "세로", "방", "갈림", "턴 한도", "변형");

    static GrammarReport grammar(Path levels) throws Exception {
        MapGrammar g = MapGrammar.parse(Files.readString(levels.resolve("map-grammar.json")));
        List<String> lines = new ArrayList<>();
        java.util.Map<String, Integer> byKind = new java.util.LinkedHashMap<>();
        for (String k : KINDS) byKind.put(k, 0);
        for (int n = FIRST; n <= LAST; n++) {
            Level level = Level.parse(Files.readString(levels.resolve(String.format("level-%03d.json", n))));
            List<String> bad = g.violations(n, level);
            if (bad.isEmpty()) continue;
            lines.add(DifficultyCurve.floorOf(n) + "층 " + DifficultyCurve.slotOf(n) + "단계(#" + n + ") " + String.join(" · ", bad));
            for (String k : KINDS) if (bad.stream().anyMatch(b -> b.startsWith(k))) byKind.merge(k, 1, Integer::sum);
        }
        return new GrammarReport(lines.size(), lines, byKind);
    }

    // ---- 기준선 문서 ----

    private static double avg(List<Row> rows, java.util.function.ToDoubleFunction<Row> f) {
        return rows.stream().mapToDouble(f).average().orElse(0);
    }

    static String baselineMarkdown(List<Row> rows, GrammarReport grammar) {
        List<String> bad = violations(rows);
        StringBuilder b = new StringBuilder();
        b.append("# 단계 지도 기준선 (1–200단계)\n\n");
        b.append("재생성: `./gradlew :engine:levelBaseline`\n\n");
        b.append("곡선 위반 **").append(bad.size()).append("** 건 · 방 있는 단계 **").append(rows.stream().filter(r -> r.map().rooms() > 0).count())
                .append("** · 갈림 없는 단계 **").append(rows.stream().filter(r -> r.map().forks() == 0).count()).append("** (200 중)\n\n");
        b.append("지도 문법(`levels/map-grammar.json`) 범위 밖 단계 **").append(grammar.outside()).append("** / 200 — 항목별 ").append(grammar.summary()).append("\n\n");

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

        b.append("\n## 지도 문법 범위 밖\n\n");
        if (grammar.lines().isEmpty()) b.append("없음\n");
        for (String s : grammar.lines()) b.append("- ").append(s).append('\n');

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
        Files.writeString(out, baselineMarkdown(rows, grammar(Path.of(args[0]))));
        System.out.println("곡선 위반 " + violations(rows).size() + " 건, 문서 " + out);
    }
}
