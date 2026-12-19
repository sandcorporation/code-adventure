import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.tools.JavaCompiler;
import javax.tools.ToolProvider;
import kr.sandcorp.dungeon.ApiCheck;
import kr.sandcorp.dungeon.Level;
import kr.sandcorp.dungeon.Simulation;
import kr.sandcorp.dungeon.StudentFactory;
import kr.sandcorp.dungeon.StudentSource;
import kr.sandcorp.dungeon.Trace;

/**
 * 세계 변형 검사기. 단계마다 모범 답안·순진한 풀이를 한 판씩 돌려 LevelsTest 의 변형 규칙을 한 줄로 보인다.
 * 모범 답안 = 3별(놓친 판 없음) · 순진한 풀이 = 보물 별 MISSED 이고 놓친 판이 비지 않음. 변형이 없는 단계는 건너뛴다.
 *
 * <pre>scripts/variants/check.sh 121 124-130 150</pre>
 * `--worlds` 를 더하면 판마다 따로 돌려 모범 답안·순진한 풀이가 각각 어느 판에서 어떻게 되는지(보물·턴 수) 본다.
 */
public final class Check {
    private static final Pattern CLASS = Pattern.compile("public\\s+class\\s+(\\w+)");

    public static void main(String[] args) throws Exception {
        Path levels = Path.of(System.getProperty("levels.dir", "levels"));
        boolean perWorld = false;
        List<Integer> ids = new ArrayList<>();
        boolean literal = false;
        for (String a : args) {
            if (a.equals("--literal")) {
                literal = true;
            } else if (a.equals("--worlds")) {
                perWorld = true;
            } else if (a.contains("-")) {
                String[] p = a.split("-");
                for (int i = Integer.parseInt(p[0]); i <= Integer.parseInt(p[1]); i++) ids.add(i);
            } else {
                ids.add(Integer.parseInt(a));
            }
        }
        if (literal) {
            for (int n : ids) literal(levels, n);
            return;
        }
        int bad = 0;
        for (int n : ids) {
            String id = String.format("level-%03d", n);
            Level level = Level.parse(Files.readString(levels.resolve(id + ".json")));
            String sol = Files.readString(levels.resolve(id + ".solution.java"));
            String nai = Files.readString(levels.resolve(id + ".naive.java"));
            StringBuilder why = new StringBuilder();
            Trace s = run(level, sol, why, "solution");
            Trace v = run(level, nai, why, "naive");
            boolean solOk = s != null && s.end == Trace.End.ESCAPED && s.earnedStars() == 3 && s.missedWorlds.isEmpty();
            boolean naiveBreaks = v != null && v.star(Trace.Star.TREASURE) == Trace.StarState.MISSED && !v.missedWorlds.isEmpty()
                    && v.star(Trace.Star.CODE) == Trace.StarState.MISSED && v.earnedStars() <= 2;
            boolean hasVariants = !level.variants.isEmpty();
            boolean ok = solOk && naiveBreaks && hasVariants;
            if (!ok) bad++;
            System.out.printf("%s %s 변형 %d | 모범 %s | 순진 %s%s%n", id, ok ? "OK  " : "FAIL", level.variants.size(), describe(s), describe(v), why);
            if (perWorld && hasVariants) {
                for (Level w : level.variants) {
                    Trace s2 = run(w, sol, new StringBuilder(), "solution");
                    Trace v2 = run(w, nai, new StringBuilder(), "naive");
                    boolean works = v != null && v.missedWorlds.contains(w.variantName);
                    boolean solPasses = s2 != null && s2.end == Trace.End.ESCAPED && s2.earnedStars() == 3;
                    System.out.printf("    판 [%s] %s모범 %s | 순진 %s%s%n", w.variantName, solPasses ? "" : "✗", describe(s2), describe(v2),
                            works ? "" : "  ⚠ 순진한 풀이가 이 판에서 보물을 줍는다(변형이 일을 안 한다)");
                }
            }
        }
        System.out.println(bad == 0 ? "전부 OK" : bad + "개 단계 FAIL");
        System.exit(bad == 0 ? 0 : 1);
    }

    /** 모범 답안이 기본 판에서 한 행동을 그대로 적은 순진한 풀이(걸음 수를 박은 풀이)를 찍는다. 순진한 풀이가 기본 판을 못 지날 때 바탕으로 쓴다. */
    private static void literal(Path levels, int n) throws Exception {
        String id = String.format("level-%03d", n);
        Level level = Level.parse(Files.readString(levels.resolve(id + ".json")));
        Trace t = run(level, Files.readString(levels.resolve(id + ".solution.java")), new StringBuilder(), "solution");
        StringBuilder b = new StringBuilder(StudentSource.load().header() + "\npublic class Naive extends Adventure {\n    @Override\n    public void run() {\n");
        String prev = null;
        int count = 0;
        List<String> acts = new ArrayList<>();
        for (Trace.Turn turn : t.turns) acts.add(turn.action());
        acts.add("");
        for (String a : acts) {
            String k = a.equals("blocked") ? "step" : a;
            if (prev != null && k.equals(prev) && (prev.equals("step") || prev.equals("rest"))) {
                count++;
                continue;
            }
            if (prev != null) b.append(emit(prev, count));
            prev = k;
            count = 1;
        }
        b.append("    }\n}\n");
        System.out.println(b);
    }

    private static String emit(String act, int count) {
        return switch (act) {
            case "step" -> "        hero.step(" + count + ");\n";
            case "rest" -> "        hero.rest(" + count + ");\n";
            case "turnLeft", "turn-left", "left" -> "        hero.turnLeft();\n";
            case "turnRight", "turn-right", "right" -> "        hero.turnRight();\n";
            default -> "        // " + act + " x" + count + "\n";
        };
    }

    private static String describe(Trace t) {
        if (t == null) return "실행 불가";
        return t.earnedStars() + "별 " + t.end.json + " 턴" + t.turns.size() + (t.missedWorlds.isEmpty() ? "" : " 놓침" + t.missedWorlds)
                + " [탈출 " + t.star(Trace.Star.ESCAPE) + " 보물 " + t.star(Trace.Star.TREASURE) + " 코드 " + t.star(Trace.Star.CODE) + "]"
                + (t.message == null ? "" : " " + t.message);
    }

    private static Trace run(Level level, String source, StringBuilder why, String kind) {
        try {
            Matcher m = CLASS.matcher(source);
            if (!m.find()) {
                why.append(" ").append(kind).append(": public class 없음");
                return null;
            }
            String name = m.group(1);
            Path dir = Files.createTempDirectory("check");
            Path file = dir.resolve(name + ".java");
            Files.writeString(file, source);
            JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
            int rc = javac.run(null, null, null, "-g", "-classpath", System.getProperty("java.class.path"), "-d", dir.toString(), file.toString());
            if (rc != 0) {
                why.append(" ").append(kind).append(": 컴파일 실패");
                return null;
            }
            List<ApiCheck.Violation> bad = ApiCheck.check(source, level.api);
            if (!bad.isEmpty()) why.append(" ").append(kind).append(" 열리지 않은 API: ").append(bad);
            URLClassLoader cl = new URLClassLoader(new URL[] {dir.toUri().toURL()}, Check.class.getClassLoader());
            return Simulation.run(level, StudentFactory.of(cl, name), source);
        } catch (Exception e) {
            why.append(" ").append(kind).append(": ").append(e);
            return null;
        }
    }
}
