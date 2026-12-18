package kr.sandcorp.dungeon;

import java.io.IOException;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.tools.JavaCompiler;
import javax.tools.ToolProvider;

/** 시험용: 학생 소스를 JVM 에서 컴파일해 Adventure 로 올린다. */
final class JavaSource {
    private static final Pattern CLASS = Pattern.compile("public\\s+class\\s+(\\w+)");

    private JavaSource() {}

    static Adventure load(String source) throws Exception {
        Matcher m = CLASS.matcher(source);
        if (!m.find()) throw new IllegalArgumentException("public class 선언이 없다");
        String name = m.group(1);
        Path dir = Files.createTempDirectory("student");
        try {
            Path file = dir.resolve(name + ".java");
            Files.writeString(file, source);
            JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
            int rc = javac.run(null, null, null,
                    "-g", "-classpath", System.getProperty("java.class.path"), "-d", dir.toString(), file.toString());
            if (rc != 0) throw new IllegalStateException(name + " 컴파일 실패");
            try (URLClassLoader cl = new URLClassLoader(new URL[] {dir.toUri().toURL()}, JavaSource.class.getClassLoader())) {
                return (Adventure) cl.loadClass(name).getDeclaredConstructor().newInstance();
            }
        } finally {
            try (var walk = Files.walk(dir)) {
                walk.sorted(java.util.Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
            } catch (IOException ignored) {
                // 임시 폴더 정리 실패는 시험 결과와 무관
            }
        }
    }
}
