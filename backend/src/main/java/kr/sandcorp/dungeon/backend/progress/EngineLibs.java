package kr.sandcorp.dungeon.backend.progress;

import java.io.IOException;
import java.io.InputStream;
import java.net.URISyntaxException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.CodeSource;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * 학생 코드를 따로 띄운 JVM 이 쓸 클래스 경로: 규칙 엔진 jar 와 구문 분석기 jar 의 실제 파일.
 * 개발·시험에서는 지금 클래스 경로의 파일을 그대로 쓰고, 한 덩어리 실행 jar(Spring Boot) 안에 들어 있으면
 * 데이터 폴더 아래로 꺼내 둔다(안쪽 jar 는 `-classpath` 로 못 읽는다).
 */
final class EngineLibs {
    private static final String[] PREFIXES = {"engine", "javaparser-core"};

    private EngineLibs() {}

    static List<Path> locate(Path dataDir) throws IOException {
        Path engine = fileOf(kr.sandcorp.dungeon.Simulation.class);
        Path parser = fileOf(classNamed("com.github.javaparser.JavaParser"));
        // 한 덩어리 실행 jar 에서는 코드 위치가 바깥 jar 로 나올 수 있다: 그 안에 그 클래스가 직접 있을 때만 쓴다.
        if (engine != null && parser != null) return List.of(engine, parser);
        return extractFromBootJar(dataDir.resolve("judge-lib"));
    }

    private static Class<?> classNamed(String name) {
        try {
            return Class.forName(name, false, EngineLibs.class.getClassLoader());
        } catch (ClassNotFoundException e) {
            return null;
        }
    }

    private static Path fileOf(Class<?> c) {
        if (c == null) return null;
        try {
            CodeSource cs = c.getProtectionDomain().getCodeSource();
            if (cs == null) return null;
            Path p = Path.of(cs.getLocation().toURI());
            return holds(p, c.getName().replace('.', '/') + ".class") ? p : null;
        } catch (URISyntaxException | IOException | RuntimeException e) {
            return null; // jar:nested:… 같은 안쪽 주소
        }
    }

    /** 클래스 경로 항목(폴더 또는 jar)이 그 클래스 파일을 직접 담고 있는가. */
    private static boolean holds(Path entry, String classFile) throws IOException {
        // Spring Boot 는 안쪽 jar 를 자기 파일 시스템의 경로("/")로 알려 준다. 따로 띄운 JVM 이 못 읽으니 진짜 파일만 쓴다.
        if (entry.getFileSystem() != java.nio.file.FileSystems.getDefault()) return false;
        if (Files.isDirectory(entry)) return Files.exists(entry.resolve(classFile));
        if (!Files.isRegularFile(entry)) return false;
        try (ZipFile zip = new ZipFile(entry.toFile())) {
            return zip.getEntry(classFile) != null;
        }
    }

    private static List<Path> extractFromBootJar(Path into) throws IOException {
        Files.createDirectories(into);
        Path app = Path.of(System.getProperty("java.class.path").split(java.io.File.pathSeparator)[0]);
        List<Path> out = new ArrayList<>();
        try (ZipFile zip = new ZipFile(app.toFile())) {
            for (String prefix : PREFIXES) {
                ZipEntry entry = zip.stream()
                        .filter(e -> e.getName().startsWith("BOOT-INF/lib/" + prefix) && e.getName().endsWith(".jar"))
                        .findFirst()
                        .orElseThrow(() -> new IllegalStateException(app + " 안에 " + prefix + " jar 가 없다"));
                Path target = into.resolve(entry.getName().substring(entry.getName().lastIndexOf('/') + 1));
                if (!Files.exists(target) || Files.size(target) != entry.getSize()) {
                    try (InputStream in = zip.getInputStream(entry)) {
                        Path tmp = Files.createTempFile(into, "lib", ".tmp");
                        Files.copy(in, tmp, StandardCopyOption.REPLACE_EXISTING);
                        Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING);
                    }
                }
                out.add(target);
            }
        }
        return out;
    }
}
