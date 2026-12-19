package kr.sandcorp.dungeon.backend.progress;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import kr.sandcorp.dungeon.Json;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * 제출 코드를 규칙 엔진으로 다시 돌려 별을 판정한다. 학생 코드는 서버 프로세스 안에서 돌리지 않는다:
 * 컴파일·허용 목록 검사·실행을 모두 따로 띄운 JVM({@code kr.sandcorp.dungeon.JudgeCli})이 하고, 이 쪽은 결과 파일만 읽는다.
 * 그 JVM 은 힙이 작고 환경 변수가 비어 있고 보안 관리자가 학생 코드의 파일·네트워크·프로세스 접근을 막고 시간 안에 안 끝나면 죽인다. 한꺼번에 도는 수는 {@code dungeon.judge.concurrency} 로 막고, 컴파일은 실행 한도와 따로 {@code dungeon.judge.compile-limit} 안에 끝나야 한다(넘으면 시간 초과).
 */
@Component
public class JudgeRunner {
    private static final String STAR_KEYS = "escape,treasure,code";

    private final List<Path> classpath;
    private final Duration slack;
    private final String maxHeap;
    private final Semaphore slots;
    private final Duration queueWait;
    private final Duration compileLimit;

    JudgeRunner(
            @Value("${dungeon.data-dir}") String dataDir,
            @Value("${dungeon.judge.slack}") Duration slack,
            @Value("${dungeon.judge.max-heap}") String maxHeap,
            @Value("${dungeon.judge.concurrency}") int concurrency,
            @Value("${dungeon.judge.queue-wait}") Duration queueWait,
            @Value("${dungeon.judge.compile-limit}") Duration compileLimit)
            throws IOException {
        this.classpath = EngineLibs.locate(Path.of(dataDir).toAbsolutePath());
        org.slf4j.LoggerFactory.getLogger(JudgeRunner.class).info("판정 JVM 클래스 경로: {}", classpath);
        this.slack = slack;
        this.maxHeap = maxHeap;
        this.slots = new Semaphore(concurrency, true);
        this.queueWait = queueWait;
        this.compileLimit = compileLimit;
    }

    /** 판정 JVM 의 결과 파일 원문(`json`), 아니면 일찍 끝난 이유(`early`: 시간 초과·실패). 둘 중 하나만 있다. */
    public record Raw(String json, Verdict early) {}

    public Verdict judge(String levelJson, long timeLimitMs, String source) {
        Raw raw = runRaw(levelJson, timeLimitMs, source);
        return raw.early() != null ? raw.early() : parse(raw.json());
    }

    /**
     * 같은 판정 JVM·같은 동시 실행 상한을 쓰되 결과 JSON 을 풀지 않고 그대로 돌려준다(서버 실행기가 Trace 를 화면에 넘긴다).
     * 자리가 {@code dungeon.judge.queue-wait} 안에 안 나면 503.
     */
    public Raw runRaw(String levelJson, long timeLimitMs, String source) {
        try {
            if (!slots.tryAcquire(queueWait.toMillis(), TimeUnit.MILLISECONDS)) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "채점이 밀려 있다. 잠시 뒤 다시 낸다");
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "채점이 끊겼다");
        }
        try {
            return run(levelJson, timeLimitMs, source);
        } finally {
            slots.release();
        }
    }

    private Raw run(String levelJson, long timeLimitMs, String source) {
        Path dir = null;
        try {
            dir = Files.createTempDirectory("judge-run");
            Path level = dir.resolve("level.json");
            Path src = dir.resolve("source.java");
            Path out = dir.resolve("result.json");
            Files.writeString(level, levelJson, StandardCharsets.UTF_8);
            Files.writeString(src, source, StandardCharsets.UTF_8);

            Path policy = dir.resolve("judge.policy");
            Files.writeString(policy, policyFor(classpath), StandardCharsets.UTF_8);
            List<String> cmd = new ArrayList<>();
            cmd.add(Path.of(System.getProperty("java.home"), "bin", "java").toString());
            cmd.addAll(hardenedJvmArgs(maxHeap, dir, policy));
            cmd.addAll(List.of(
                    "-cp", String.join(File.pathSeparator, classpath.stream().map(Path::toString).toList()),
                    "kr.sandcorp.dungeon.JudgeCli", level.toString(), src.toString(), out.toString(), Long.toString(compileLimit.toMillis())));
            ProcessBuilder pb = new ProcessBuilder(cmd).directory(dir.toFile());
            pb.environment().clear();
            Path log = dir.resolve("judge.log");
            pb.redirectErrorStream(true).redirectOutput(log.toFile());
            Process p = pb.start();
            if (!p.waitFor(timeLimitMs + slack.toMillis(), TimeUnit.MILLISECONDS)) {
                p.destroyForcibly();
                p.waitFor(5, TimeUnit.SECONDS);
                return early(Verdict.Kind.TIMEOUT, "너무 오래 걸렸다");
            }
            if (!Files.exists(out)) {
                // 이 글은 서버 로그에만 남고 학생에게는 가지 않는다
                String tail = Files.exists(log) ? Files.readString(log, StandardCharsets.UTF_8) : "";
                return early(Verdict.Kind.FAILED, "채점 프로세스가 결과 없이 끝났다(종료 코드 " + p.exitValue() + "): " + tail.substring(Math.max(0, tail.length() - 600)));
            }
            String json = Files.readString(out, StandardCharsets.UTF_8);
            if (json.startsWith("{\"status\":\"timeout\"")) return early(Verdict.Kind.TIMEOUT, "너무 오래 걸렸다");
            return new Raw(json, null);
        } catch (IOException e) {
            return early(Verdict.Kind.FAILED, "채점을 띄우지 못했다: " + e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return early(Verdict.Kind.FAILED, "채점이 끊겼다");
        } finally {
            if (dir != null) delete(dir);
        }
    }

    /**
     * 판정 JVM 실행 인자. 컨테이너가 파일 시스템·사용자·메모리·프로세스 수를 막는 위에, JVM 안에서도 학생 코드가 닿는 것을 닫는다:
     * 보안 관리자를 켜고 정책 파일은 엔진·구문 분석기 클래스 경로에만 모든 권한을 준다. 학생 클래스는 아무 권한이 없어서
     * 파일 읽기·쓰기, 소켓 접속·이름 풀이, 프로세스 띄우기, 시스템 속성·환경 변수 읽기, JVM 끝내기가 모두 SecurityException 이다
     * (클래스 허용 목록이 먼저 막고, 이것이 한 겹 더). JDK 21 까지 쓸 수 있는 방식이라 JDK 를 올릴 때 이 시험({@code JudgeSandboxTest})이 먼저 깨진다.
     */
    static List<String> hardenedJvmArgs(String maxHeap, Path tmpDir, Path policy) {
        return List.of(
                "-Xmx" + maxHeap, "-Xss1m", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-Xshare:auto",
                "-XX:MaxMetaspaceSize=128m", "-XX:MaxDirectMemorySize=32m", "-XX:-UsePerfData",
                "-Djava.io.tmpdir=" + tmpDir,
                "-Djava.security.manager",
                "-Djava.security.policy=" + policy);
    }

    /** 클래스 경로의 jar·폴더(엔진 쪽 코드)에만 모든 권한을 주는 정책 글. 그 밖(학생 클래스)은 권한이 없다. */
    static String policyFor(List<Path> trusted) {
        StringBuilder b = new StringBuilder();
        // 컴파일러 모듈은 이 JDK 의 기본 정책에 권한이 없다. 학생 클래스가 스택에 있으면 어차피 학생 쪽 권한(없음)으로 줄어든다.
        for (String module : new String[] {"jdk.compiler", "java.compiler"}) {
            b.append("grant codeBase \"jrt:/").append(module).append("\" { permission java.security.AllPermission; };\n");
        }
        for (Path p : trusted) {
            String url = p.toAbsolutePath().toUri().toString().replaceFirst("^file:///", "file:/");
            if (Files.isDirectory(p)) url = (url.endsWith("/") ? url : url + "/") + "-";
            b.append("grant codeBase \"").append(url).append("\" { permission java.security.AllPermission; };\n");
        }
        return b.toString();
    }

    private static Raw early(Verdict.Kind kind, String message) {
        return new Raw(null, Verdict.of(kind, message));
    }

    @SuppressWarnings("unchecked")
    static Verdict parse(String json) {
        Map<String, Object> m = (Map<String, Object>) Json.parse(json);
        String status = (String) m.get("status");
        switch (status) {
            case "judged" -> {
                Map<String, Object> t = (Map<String, Object>) m.get("trace");
                Map<String, Object> end = (Map<String, Object>) t.get("end");
                Map<String, String> stars = new LinkedHashMap<>();
                for (String k : STAR_KEYS.split(",")) stars.put(k, (String) ((Map<String, Object>) t.get("stars")).get(k));
                Map<String, String> missed = new LinkedHashMap<>();
                for (var e : ((Map<String, Object>) t.get("missed")).entrySet()) missed.put(e.getKey(), (String) e.getValue());
                return new Verdict(Verdict.Kind.JUDGED, (String) end.get("reason"), (String) end.get("message"),
                        ((Long) end.get("turns")).intValue(), stars, missed, List.of(), List.of());
            }
            case "compile-error" -> {
                List<Verdict.Diagnostic> ds = new ArrayList<>();
                for (Object o : (List<Object>) m.get("diagnostics")) {
                    Map<String, Object> d = (Map<String, Object>) o;
                    ds.add(new Verdict.Diagnostic(((Long) d.get("line")).intValue(), (String) d.get("message")));
                }
                return new Verdict(Verdict.Kind.COMPILE_ERROR, null, "컴파일 오류", 0, Map.of(), Map.of(), ds, List.of());
            }
            case "forbidden" -> {
                List<String> classes = new ArrayList<>();
                for (Object o : (List<Object>) m.get("classes")) classes.add((String) o);
                return new Verdict(Verdict.Kind.FORBIDDEN, null, "쓸 수 없는 클래스를 쓴다", 0, Map.of(), Map.of(), List.of(), classes);
            }
            default -> {
                return Verdict.of(Verdict.Kind.FAILED, String.valueOf(m.get("message")));
            }
        }
    }

    private static void delete(Path dir) {
        try (var walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
        } catch (IOException ignored) {
            // 임시 폴더 정리 실패는 결과와 무관
        }
    }
}
