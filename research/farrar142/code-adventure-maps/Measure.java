import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.tools.JavaCompiler;
import javax.tools.ToolProvider;
import kr.sandcorp.dungeon.Concepts;
import kr.sandcorp.dungeon.Level;
import kr.sandcorp.dungeon.Simulation;
import kr.sandcorp.dungeon.StudentFactory;
import kr.sandcorp.dungeon.Trace;

/** 단계마다 모범 풀이 턴 수·개념·줄 수를 TSV 로 찍는다(시험 묶음 아님). */
public final class Measure {
    private static final Pattern CLASS = Pattern.compile("public\\s+class\\s+(\\w+)");

    public static void main(String[] args) throws Exception {
        Path levels = Path.of(args[0]);
        System.out.println("id\tsolTurns\tsolEnd\tstars\tconcepts\tlines\tnaiveTurns");
        for (int n = 1; n <= 200; n++) emit(levels, String.format("level-%03d", n));
        for (int n = 901; n <= 910; n++) emit(levels, String.format("level-%03d", n));
    }

    private static void emit(Path levels, String id) throws Exception {
        Path jf = levels.resolve(id + ".json");
        if (!Files.exists(jf)) return;
        Level level = Level.parse(Files.readString(jf));
        String sol = Files.readString(levels.resolve(id + ".solution.java"));
        Trace s = run(level, sol);
        Concepts c = Concepts.analyze(sol);
        Trace v = run(level, Files.readString(levels.resolve(id + ".naive.java")));
        System.out.printf("%s\t%d\t%s\t%d\t%s\t%d\t%d%n", id, s == null ? -1 : s.turns.size(), s == null ? "?" : s.end.json,
                s == null ? -1 : s.earnedStars(), String.join(",", c.used), c.lines, v == null ? -1 : v.turns.size());
    }

    private static Trace run(Level level, String source) {
        try {
            String name = CLASS.matcher(source).results().findFirst().get().group(1);
            Path dir = Files.createTempDirectory("measure");
            Path file = dir.resolve(name + ".java");
            Files.writeString(file, source);
            JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
            if (javac.run(null, null, null, "-g", "-classpath", System.getProperty("java.class.path"), "-d", dir.toString(), file.toString()) != 0) return null;
            URLClassLoader cl = new URLClassLoader(new URL[] {dir.toUri().toURL()}, Measure.class.getClassLoader());
            return Simulation.run(level, StudentFactory.of(cl, name), source);
        } catch (Exception e) {
            System.err.println(level.id + ": " + e);
            return null;
        }
    }
}
