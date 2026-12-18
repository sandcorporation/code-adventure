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
        return factory(source).get();
    }

    /** 한 번 컴파일해 두고 부를 때마다 새 인스턴스를 주는 공급자(세계 변형 판마다 새로 만든다). */
    static java.util.function.Supplier<Adventure> factory(String source) throws Exception {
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
            // 클래스 로더는 닫지 않는다: 학생이 만든 보조 클래스(class Walker …)는 처음 쓸 때 읽히므로, 임시 폴더를 지운 뒤에도 읽혀야 한다.
            // 그래서 지우기 전에 .class 를 모두 미리 읽어 둔다.
            URLClassLoader cl = new URLClassLoader(new URL[] {dir.toUri().toURL()}, JavaSource.class.getClassLoader());
            try (var walk = Files.list(dir)) {
                for (Path p : walk.toList()) {
                    String f = p.getFileName().toString();
                    if (f.endsWith(".class")) cl.loadClass(f.substring(0, f.length() - ".class".length()));
                }
            }
            return StudentFactory.of(cl, name);
        } finally {
            try (var walk = Files.walk(dir)) {
                walk.sorted(java.util.Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
            } catch (IOException ignored) {
                // 임시 폴더 정리 실패는 시험 결과와 무관
            }
        }
    }
}
