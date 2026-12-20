package kr.sandcorp.dungeon.backend.runner;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import java.util.Set;
import kr.sandcorp.dungeon.Json;
import kr.sandcorp.dungeon.backend.progress.JudgeGate;
import kr.sandcorp.dungeon.backend.progress.JudgeRunner;
import kr.sandcorp.dungeon.backend.progress.LevelCatalog;
import kr.sandcorp.dungeon.backend.progress.StudentCode;
import kr.sandcorp.dungeon.backend.security.AccountPrincipal;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 서버 실행기(web 의 `ServerRunner` 가 부른다)와 설치 설정. 학생 코드는 별도 JVM 에서 컴파일·실행한다 — 판정과 같은 격리 JVM,
 * 같은 동시 실행 상한({@code dungeon.judge.concurrency})을 쓴다(진도를 기록하지는 않는다).
 */
@RestController
@RequestMapping("/api")
class RunnerController {
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(RunnerController.class);

    record RunRequest(@NotNull @NotBlank String levelId, @NotNull @NotBlank String code) {}

    private final JudgeRunner judge;
    private final LevelCatalog levels;
    private final int maxCodeChars;
    private final String defaultRunner;
    /** 계정별 채점 잠금(제출과 같은 것). 한 사람이 동시에 여럿 부르지 못하게 한다. */
    private final JudgeGate gate;

    RunnerController(
            JudgeRunner judge,
            JudgeGate gate,
            LevelCatalog levels,
            @Value("${dungeon.judge.max-code-chars}") int maxCodeChars,
            @Value("${dungeon.runner.default}") String defaultRunner) {
        if (!Set.of("teavm", "server").contains(defaultRunner)) {
            throw new IllegalStateException("DUNGEON_RUNNER 는 teavm 또는 server 여야 한다: " + defaultRunner);
        }
        this.judge = judge;
        this.gate = gate;
        this.levels = levels;
        this.maxCodeChars = maxCodeChars;
        this.defaultRunner = defaultRunner;
    }

    /** 화면이 뜰 때 읽는 설치 설정(로그인 전에도 읽힌다). 기본 실행기 종류 하나. */
    @GetMapping("/config")
    Map<String, String> config() {
        return Map.of("runner", defaultRunner);
    }

    /**
     * 코드를 컴파일해 돌리고 결과 JSON 을 그대로 돌려준다(`{"status":"judged","trace":{…}}` ·
     * `{"status":"compile-error","diagnostics":[…]}` · `{"status":"forbidden","classes":[…]}`).
     * 시간이 넘으면 엔진이 `end.reason = "timeout"` 인 Trace 로 끝낸다.
     */
    @PostMapping("/runner/run")
    ResponseEntity<String> run(@AuthenticationPrincipal AccountPrincipal me, @RequestBody @Valid RunRequest body) {
        String json = levels.json(body.levelId()).orElseThrow(() -> ApiException.notFound("단계"));
        if (body.code().length() > maxCodeChars) throw new ApiException(HttpStatus.CONTENT_TOO_LARGE, "코드가 너무 길다(" + maxCodeChars + "자까지)");
        StudentCode.requireNoUnicodeEscape(body.code());
        try (var permit = gate.enter(me.id())) {
            long limit = timeLimitMs(json);
            JudgeRunner.Raw raw = judge.runRaw(json, limit, body.code());
            if (raw.early() != null) {
                return switch (raw.early().kind()) {
                    case TIMEOUT -> ok(timeoutResult(body.levelId(), limit));
                    default -> {
                        log.error("실행 실패({}): {}", body.levelId(), raw.early().message());
                        throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "실행하지 못했다");
                    }
                };
            }
            String result = raw.json();
            if (result.startsWith("{\"status\":\"error\"")) {
                log.error("실행 실패({}): {}", body.levelId(), result);
                throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "실행하지 못했다");
            }
            return ok(result);
        }
    }

    private static ResponseEntity<String> ok(String json) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(json);
    }

    /** 판정 JVM 을 죽여야 했을 때(컴파일·시동까지 포함해 한도를 넘음)의 Trace. */
    static String timeoutResult(String levelId, long limitMs) {
        return "{\"status\":\"judged\",\"trace\":{\"schema\":1,\"level\":" + Json.quote(levelId)
                + ",\"turns\":[],\"end\":{\"reason\":\"timeout\",\"turns\":0,\"message\":"
                + Json.quote("실행이 " + limitMs + "ms 안에 끝나지 않았다")
                + "},\"stars\":{\"escape\":\"missed\",\"treasure\":\"pending\",\"code\":\"pending\"}}}";
    }

    @SuppressWarnings("unchecked")
    private static long timeLimitMs(String levelJson) {
        Object limit = ((Map<String, Object>) Json.parse(levelJson)).get("timeLimitMs");
        return limit instanceof Long n ? n : 2000L;
    }
}
