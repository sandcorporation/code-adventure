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
 * 그 JVM 은 힙이 작고 환경 변수가 비어 있고 시간 안에 안 끝나면 죽인다. 한꺼번에 도는 수는 {@code dungeon.judge.concurrency} 로 막는다.
 */
@Component
public class JudgeRunner {
    private static final String STAR_KEYS = "escape,treasure,code";

    private final List<Path> classpath;
    private final Duration slack;
    private final String maxHeap;
    private final Semaphore slots;
    private final Duration queueWait;

    JudgeRunner(
            @Value("${dungeon.data-dir}") String dataDir,
            @Value("${dungeon.judge.slack}") Duration slack,
            @Value("${dungeon.judge.max-heap}") String maxHeap,
            @Value("${dungeon.judge.concurrency}") int concurrency,
            @Value("${dungeon.judge.queue-wait}") Duration queueWait)
            throws IOException {
        this.classpath = EngineLibs.locate(Path.of(dataDir).toAbsolutePath());
        org.slf4j.LoggerFactory.getLogger(JudgeRunner.class).info("판정 JVM 클래스 경로: {}", classpath);
        this.slack = slack;
        this.maxHeap = maxHeap;
        this.slots = new Semaphore(concurrency, true);
        this.queueWait = queueWait;
    }

    public Verdict judge(String levelJson, long timeLimitMs, String source) {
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

    private Verdict run(String levelJson, long timeLimitMs, String source) {
        Path dir = null;
        try {
            dir = Files.createTempDirectory("judge-run");
            Path level = dir.resolve("level.json");
            Path src = dir.resolve("source.java");
            Path out = dir.resolve("result.json");
            Files.writeString(level, levelJson, StandardCharsets.UTF_8);
            Files.writeString(src, source, StandardCharsets.UTF_8);

            List<String> cmd = new ArrayList<>(List.of(
                    Path.of(System.getProperty("java.home"), "bin", "java").toString(),
                    "-Xmx" + maxHeap, "-Xss1m", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-Xshare:auto",
                    "-Djava.io.tmpdir=" + dir,
                    "-cp", String.join(File.pathSeparator, classpath.stream().map(Path::toString).toList()),
                    "kr.sandcorp.dungeon.JudgeCli", level.toString(), src.toString(), out.toString()));
            ProcessBuilder pb = new ProcessBuilder(cmd).directory(dir.toFile());
            pb.environment().clear();
            Path log = dir.resolve("judge.log");
            pb.redirectErrorStream(true).redirectOutput(log.toFile());
            Process p = pb.start();
            if (!p.waitFor(timeLimitMs + slack.toMillis(), TimeUnit.MILLISECONDS)) {
                p.destroyForcibly();
                p.waitFor(5, TimeUnit.SECONDS);
                return Verdict.of(Verdict.Kind.TIMEOUT, "너무 오래 걸렸다");
            }
            if (!Files.exists(out)) {
                // 이 글은 서버 로그에만 남고 학생에게는 가지 않는다
                String tail = Files.exists(log) ? Files.readString(log, StandardCharsets.UTF_8) : "";
                return Verdict.of(Verdict.Kind.FAILED, "채점 프로세스가 결과 없이 끝났다(종료 코드 " + p.exitValue() + "): " + tail.substring(Math.max(0, tail.length() - 600)));
            }
            return parse(Files.readString(out, StandardCharsets.UTF_8));
        } catch (IOException e) {
            return Verdict.of(Verdict.Kind.FAILED, "채점을 띄우지 못했다: " + e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Verdict.of(Verdict.Kind.FAILED, "채점이 끊겼다");
        } finally {
            if (dir != null) delete(dir);
        }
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
