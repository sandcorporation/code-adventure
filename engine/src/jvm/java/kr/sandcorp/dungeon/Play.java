package kr.sandcorp.dungeon;

import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.tools.JavaCompiler;
import javax.tools.ToolProvider;

/**
 * AI 플레이 시험용 실행기: `./gradlew :engine:play --args='<단계 번호> <학생 코드 파일>'`.
 * 학생 소스를 컴파일해 단계에서 돌리고 별·끝난 이유·빠진 이유·턴 수를 줄마다 찍는다. 모범 답안은 읽지 않는다.
 * 단계의 열린 API 밖의 것을 쓰면 그 줄도 찍는다(별은 그래도 계산한다).
 */
public final class Play {
    private static final Pattern CLASS = Pattern.compile("public\\s+class\\s+(\\w+)");

    private Play() {}

    public static void main(String[] args) throws Exception {
        if (args.length != 2) {
            System.out.println("사용: play <단계 번호> <학생 코드 파일>");
            System.exit(2);
        }
        String id = String.format("level-%03d", Integer.parseInt(args[0].replaceAll("\\D", "")));
        Path levels = Path.of(System.getProperty("levels.dir", "levels"));
        Level level = Level.parse(Files.readString(levels.resolve(id + ".json")));
        String source = Files.readString(Path.of(args[1]));

        Matcher m = CLASS.matcher(source);
        if (!m.find()) {
            System.out.println("컴파일 실패: public class 선언이 없다");
            System.exit(1);
        }
        String name = m.group(1);
        Path dir = Files.createTempDirectory("play");
        Path file = dir.resolve(name + ".java");
        Files.writeString(file, source);
        JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
        int rc = javac.run(null, null, null, "-g", "-classpath", System.getProperty("java.class.path"), "-d", dir.toString(), file.toString());
        if (rc != 0) {
            System.out.println("컴파일 실패: 위 오류를 고친다");
            System.exit(1);
        }
        List<ApiCheck.Violation> bad = ApiCheck.check(source, level.api);
        Trace t;
        try (URLClassLoader cl = new URLClassLoader(new URL[] {dir.toUri().toURL()}, Play.class.getClassLoader())) {
            t = Simulation.run(level, StudentFactory.of(cl, name), source);
        }
        System.out.println("별: " + t.earnedStars() + "/3 (탈출 " + state(t, Trace.Star.ESCAPE) + ", 보물 " + state(t, Trace.Star.TREASURE)
                + ", 코드 " + state(t, Trace.Star.CODE) + ")");
        System.out.println("끝: " + t.end.json + (t.message == null ? "" : " — " + t.message));
        StringBuilder missed = new StringBuilder();
        for (Trace.Star s : Trace.Star.values()) {
            if (t.starReason(s) != null) missed.append(missed.length() > 0 ? " / " : "").append(s.json).append(": ").append(t.starReason(s));
        }
        if (!t.missedWorlds.isEmpty()) System.out.println("놓친 판: " + String.join(", ", t.missedWorlds));
        System.out.println("빠진 별: " + (missed.length() == 0 ? "없음" : missed));
        System.out.println("턴: " + t.turns.size() + " / 한도 " + level.turnLimit);
        if (!bad.isEmpty()) System.out.println("열리지 않은 API: " + bad);
        System.exit(0);
    }

    private static String state(Trace t, Trace.Star s) {
        return t.star(s).name().toLowerCase();
    }
}
