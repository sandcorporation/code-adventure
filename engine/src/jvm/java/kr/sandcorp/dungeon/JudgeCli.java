package kr.sandcorp.dungeon;

import java.net.URL;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.tools.Diagnostic;
import javax.tools.DiagnosticCollector;
import javax.tools.JavaCompiler;
import javax.tools.JavaFileObject;
import javax.tools.StandardJavaFileManager;
import javax.tools.ToolProvider;

/**
 * 서버 재판정용 격리 실행기(JVM 전용). 서버는 학생 코드를 자기 프로세스에서 돌리지 않고, 이 클래스를 따로 띄운 JVM 에서 부른다
 * (멈추지 않는 코드·메모리 폭주를 프로세스째 죽일 수 있게).
 *
 * <p>사용: {@code JudgeCli <level.json> <학생 소스 파일> <결과 파일> [컴파일 한도 ms]}. 결과 파일에 JSON 한 개를 쓴다:
 * <pre>
 * {"status":"judged","trace":{…Trace…}}
 * {"status":"compile-error","diagnostics":[{"line":3,"message":"…"}]}
 * {"status":"forbidden","classes":["java/lang/System"]}
 * {"status":"error","message":"…"}
 * {"status":"timeout"}   (컴파일이 컴파일 한도 안에, 또는 클래스 초기화·생성자가 level.timeLimitMs 안에 끝나지 않음)
 * </pre>
 * 컴파일 → 클래스 허용 목록 검사({@link ClassAllowlist}) → 실행(`Simulation.run`) 순서다. 컴파일이 학생 코드에서 코드를 돌리지 않게
 * 애노테이션 처리기는 끈다(`-proc:none`).
 */
public final class JudgeCli {
    private static final Pattern CLASS = Pattern.compile("public\\s+class\\s+(\\w+)");
    /** 컴파일 한도(ms) 기본값. 실행 한도(level.timeLimitMs)와 따로 센다. */
    static final long DEFAULT_COMPILE_LIMIT_MS = 10_000;

    private JudgeCli() {}

    public static void main(String[] args) throws Exception {
        Path out = Path.of(args[2]);
        String result;
        try {
            long compileLimit = args.length > 3 ? Long.parseLong(args[3]) : DEFAULT_COMPILE_LIMIT_MS;
            result = judge(Files.readString(Path.of(args[0])), Files.readString(Path.of(args[1])), compileLimit);
        } catch (Throwable e) {
            result = "{\"status\":\"error\",\"message\":" + Json.quote(e.getClass().getSimpleName() + ": " + e.getMessage()) + "}";
        }
        Files.writeString(out, result, StandardCharsets.UTF_8);
        System.exit(0); // 멈추지 않는 학생 스레드가 남아 있어도 끝낸다
    }

    static String judge(String levelJson, String source) throws Exception {
        return judge(levelJson, source, DEFAULT_COMPILE_LIMIT_MS);
    }

    static String judge(String levelJson, String source, long compileLimitMs) throws Exception {
        Level level = Level.parse(levelJson);
        Matcher m = CLASS.matcher(source);
        if (!m.find()) return compileError(-1, "public class 선언이 없다");
        String name = m.group(1);
        Path dir = Files.createTempDirectory("judge");
        try {
            Path file = dir.resolve(name + ".java");
            Files.writeString(file, source, StandardCharsets.UTF_8);
            JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
            if (javac == null) throw new IllegalStateException("서버 Java 에 컴파일러(jdk.compiler)가 없다");
            DiagnosticCollector<JavaFileObject> diags = new DiagnosticCollector<>();
            // 컴파일은 따로 만든 스레드에서 하고 compileLimitMs 만 기다린다(javac 는 끊을 수 없으니 넘으면 JVM 째 끝낸다).
            boolean[] compiled = new boolean[1];
            Throwable[] compileFailed = new Throwable[1];
            Thread compile = new Thread(() -> {
                try (StandardJavaFileManager fm = javac.getStandardFileManager(diags, null, StandardCharsets.UTF_8)) {
                    compiled[0] = javac.getTask(null, fm, diags,
                            List.of("-g", "-proc:none", "-Xlint:none", "-classpath", System.getProperty("java.class.path"), "-d", dir.toString()),
                            null, fm.getJavaFileObjects(file)).call();
                } catch (Throwable e) {
                    compileFailed[0] = e;
                }
            }, "student-compile");
            compile.setDaemon(true);
            compile.start();
            compile.join(compileLimitMs);
            if (compile.isAlive()) return "{\"status\":\"timeout\"}";
            if (compileFailed[0] instanceof Exception e) throw e;
            if (compileFailed[0] != null) throw new IllegalStateException(compileFailed[0]);
            boolean ok = compiled[0];
            if (!ok) {
                StringBuilder b = new StringBuilder("{\"status\":\"compile-error\",\"diagnostics\":[");
                boolean first = true;
                for (Diagnostic<? extends JavaFileObject> d : diags.getDiagnostics()) {
                    if (d.getKind() != Diagnostic.Kind.ERROR) continue;
                    if (!first) b.append(',');
                    first = false;
                    b.append("{\"line\":").append(d.getLineNumber()).append(",\"message\":")
                            .append(Json.quote(d.getMessage(null))).append('}');
                }
                return b.append("]}").toString();
            }

            Set<String> own = new HashSet<>();
            List<Path> classFiles;
            try (var walk = Files.list(dir)) {
                classFiles = walk.filter(p -> p.getFileName().toString().endsWith(".class")).toList();
            }
            for (Path p : classFiles) {
                String f = p.getFileName().toString();
                own.add(f.substring(0, f.length() - ".class".length()));
            }
            Set<String> forbidden = new java.util.TreeSet<>();
            for (Path p : classFiles) forbidden.addAll(ClassAllowlist.violations(Files.readAllBytes(p), own));
            if (!forbidden.isEmpty()) {
                StringBuilder b = new StringBuilder("{\"status\":\"forbidden\",\"classes\":[");
                boolean first = true;
                for (String c : forbidden) {
                    if (!first) b.append(',');
                    first = false;
                    b.append(Json.quote(c));
                }
                return b.append("]}").toString();
            }

            URLClassLoader cl = new URLClassLoader(new URL[] {dir.toUri().toURL()}, JudgeCli.class.getClassLoader());
            // 클래스 초기화·생성자는 학생 코드다: 여기서 멈춰도 한도 안에 끝나도록 따로 만든 스레드에서 하고 level.timeLimitMs 만 기다린다.
            Adventure[] made = new Adventure[1];
            Throwable[] failed = new Throwable[1];
            Thread init = new Thread(() -> {
                try {
                    for (String c : own) cl.loadClass(c); // 지우기 전에 모두 읽어 둔다
                    made[0] = (Adventure) cl.loadClass(name).getDeclaredConstructor().newInstance();
                } catch (Throwable e) {
                    failed[0] = e;
                }
            }, "student-init");
            init.setDaemon(true);
            init.start();
            init.join(level.timeLimitMs);
            if (init.isAlive()) return "{\"status\":\"timeout\"}";
            if (failed[0] instanceof Exception e) throw e;
            if (failed[0] != null) throw new IllegalStateException(failed[0]);
            Adventure student = made[0];
            Trace trace = Simulation.run(level, StudentFactory.of(cl, name, student), source);
            return "{\"status\":\"judged\",\"trace\":" + trace.toJson() + "}";
        } finally {
            try (var walk = Files.walk(dir)) {
                walk.sorted(java.util.Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
            } catch (java.io.IOException ignored) {
                // 임시 폴더 정리 실패는 결과와 무관
            }
        }
    }

    private static String compileError(int line, String message) {
        return "{\"status\":\"compile-error\",\"diagnostics\":[{\"line\":" + line + ",\"message\":" + Json.quote(message) + "}]}";
    }
}
