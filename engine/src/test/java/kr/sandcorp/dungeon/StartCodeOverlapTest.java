package kr.sandcorp.dungeon;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * 시작 코드가 모범 답안을 얼마나 미리 보여 주는지 잰다 — 겹침 = 모범 답안의 뼈대 아닌 줄 가운데 시작 코드에도 있는 줄 수 / 모범 답안의 뼈대 아닌 줄 수.
 * 줄은 공백을 접어 비교하고 빈 줄·뼈대 줄(import·클래스 머리·@Override·run() 머리·괄호만 있는 줄)은 세지 않는다.
 * 실패로 막지 않는다: 기준값(docs/level-format.md 「시작 코드 겹침」)을 넘는 단계를 목록으로 출력하고
 * engine/build/start-code-overlap.txt 에 쓴다.
 */
class StartCodeOverlapTest {
    private static final Path LEVELS = Path.of(System.getProperty("levels.dir"));
    /** 기준값: 이 비율 이상이면 목록에 올린다. */
    static final double THRESHOLD = 0.85;

    static boolean skeleton(String l) {
        return l.equals("{") || l.equals("}") || l.equals("};") || l.startsWith("import ") || l.equals("@Override")
                || l.matches("(public )?class \\w+.*") || l.startsWith("public void run()");
    }

    static List<String> lines(String code) {
        List<String> out = new ArrayList<>();
        for (String raw : code.split("\n")) {
            String l = raw.replaceAll("\\s+", " ").strip();
            if (!l.isEmpty() && !skeleton(l)) out.add(l);
        }
        return out;
    }

    static double overlap(String startCode, String solution) {
        List<String> sol = lines(solution);
        if (sol.isEmpty()) return 0;
        Map<String, Integer> have = new HashMap<>();
        for (String l : lines(startCode)) have.merge(l, 1, Integer::sum);
        int same = 0;
        for (String l : sol) {
            if (have.getOrDefault(l, 0) > 0) {
                have.merge(l, -1, Integer::sum);
                same++;
            }
        }
        return (double) same / sol.size();
    }

    @Test
    void listLevelsWhoseStartCodeRevealsTheSolution() throws IOException {
        List<String> files;
        try (Stream<Path> s = Files.list(LEVELS)) {
            files = s.map(p -> p.getFileName().toString()).filter(n -> n.matches("level-\\d{3}\\.json")).sorted().toList();
        }
        StringBuilder report = new StringBuilder("# 시작 코드 겹침 >= " + THRESHOLD + "\n");
        int count = 0;
        for (String f : files) {
            Map<?, ?> d = (Map<?, ?>) Json.parse(Files.readString(LEVELS.resolve(f)));
            String sol = Files.readString(LEVELS.resolve(f.replace(".json", ".solution.java")));
            double r = overlap((String) d.get("startCode"), sol);
            if (r >= THRESHOLD) {
                count++;
                report.append(String.format("%s %.2f%n", f.replace(".json", ""), r));
            }
        }
        report.append("합계 ").append(count).append("/").append(files.size()).append('\n');
        System.out.print(report);
        Path out = Path.of("build", "start-code-overlap.txt");
        Files.createDirectories(out.getParent());
        Files.writeString(out, report.toString());
        assertTrue(true);
    }
}
