package kr.sandcorp.dungeon.backend.progress;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.Set;
import kr.sandcorp.dungeon.backend.dex.DexRepository;
import kr.sandcorp.dungeon.backend.progress.ProgressRepository.LevelProgress;
import kr.sandcorp.dungeon.backend.security.AccountPrincipal;
import kr.sandcorp.dungeon.backend.teacher.TeacherCallRepository;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 진도·별·힌트. 로그인한 계정 자기 것만 읽고 쓴다(반 학생들의 진도는 강사 화면 `teacher` 패키지가 보여 준다).
 * 별은 화면이 알려 주는 값이 아니라 제출 코드를 서버가 다시 돌려 얻은 값만 저장한다.
 */
@RestController
@RequestMapping("/api/progress")
class ProgressController {
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(ProgressController.class);

    /** 힌트 단계(#15 의 「줄 짚기 → 답안 뼈대 → 강사 호출」). */
    static final Set<String> HINT_STAGES = Set.of("line", "skeleton", "teacher");

    record SubmitRequest(
            @NotNull @NotBlank String code,
            /** 화면이 계산한 별(믿지 않는다). 서버 판정과 다르면 응답에 `corrected` 로 알린다. */
            Map<String, String> claimedStars) {}

    record HintRequest(@NotBlank @Size(max = 32) String stage) {}

    record SubmitResponse(
            String result,
            String end,
            String message,
            int turns,
            Map<String, String> stars,
            Map<String, String> missed,
            List<Verdict.Diagnostic> diagnostics,
            List<String> forbidden,
            boolean corrected,
            LevelProgress progress) {}

    private final ProgressRepository progress;
    private final LevelCatalog levels;
    private final JudgeRunner judge;
    private final TeacherCallRepository teacherCalls;
    private final DexRepository dex;
    private final UnlockRules unlock;
    private final JudgeGate gate;
    private final int maxCodeChars;

    ProgressController(ProgressRepository progress, LevelCatalog levels, JudgeRunner judge, JudgeGate gate, TeacherCallRepository teacherCalls, DexRepository dex, @Value("${dungeon.judge.max-code-chars}") int maxCodeChars) {
        this.gate = gate;
        this.dex = dex;
        this.progress = progress;
        this.teacherCalls = teacherCalls;
        this.levels = levels;
        this.judge = judge;
        this.unlock = new UnlockRules(levels.ids());
        this.maxCodeChars = maxCodeChars;
    }

    @GetMapping
    List<LevelProgress> list(@AuthenticationPrincipal AccountPrincipal me) {
        return progress.listFor(me.id());
    }

    /**
     * 코드를 낸다. 서버가 같은 규칙 엔진으로 다시 돌려 별을 판정하고, 받은 별(늘기만 한다)·제출 횟수·마지막 코드를 저장한다.
     * 잠긴 단계(앞 단계를 풀기 전의 일반 단계, 챕터 별 관문 전의 보스방, 챕터를 3별로 끝내기 전의 숨은 던전)는 학생에게 403(강사·관리자는 예외) — 열림 규칙은 화면과 같다({@link UnlockRules}).
     * 컴파일 오류·쓸 수 없는 클래스·역슬래시+u({@link StudentCode})는 422, 재판정이 끝나지 않으면 별 없이 `timeout`(제출 횟수는 센다).
     * 한 계정은 한 건만(제출·서버 실행이 같은 잠금 — {@link JudgeGate}): 겹치면 429.
     */
    @PostMapping("/levels/{levelId}/submissions")
    SubmitResponse submit(@AuthenticationPrincipal AccountPrincipal me, @PathVariable String levelId, @RequestBody @Valid SubmitRequest body) {
        String json = levels.json(levelId).orElseThrow(() -> ApiException.notFound("단계"));
        requireUnlocked(me, levelId);
        if (body.code().length() > maxCodeChars) throw new ApiException(HttpStatus.CONTENT_TOO_LARGE, "코드가 너무 길다(" + maxCodeChars + "자까지)");
        StudentCode.requireReadable(body.code());
        Verdict v;
        try (var permit = gate.enter(me.id())) {
            v = judge.judge(json, timeLimitMs(json), body.code());
        }
        switch (v.kind()) {
            case COMPILE_ERROR -> throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "컴파일 오류: " + describe(v));
            case FORBIDDEN -> throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "쓸 수 없는 클래스를 쓴다: " + String.join(", ", v.forbidden()));
            case FAILED -> {
                log.error("채점 실패({}): {}", levelId, v.message());
                throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "채점하지 못했다");
            }
            default -> { }
        }
        boolean timedOut = v.kind() == Verdict.Kind.TIMEOUT;
        progress.recordSubmission(me.id(), levelId, v.earned("escape"), v.earned("treasure"), v.earned("code"), body.code(), timedOut ? "timeout" : v.end());
        // 받은 별로 열리는 도감 카드를 적는다(별은 서버가 재판정해 얻은 것만 센다)
        dex.sync(me.id());
        return new SubmitResponse(
                timedOut ? "timeout" : "judged",
                timedOut ? "timeout" : v.end(),
                timedOut ? "너무 오래 걸렸다" : v.message(),
                v.turns(),
                timedOut ? Map.of("escape", "missed", "treasure", "missed", "code", "missed") : v.stars(),
                v.missed(),
                v.diagnostics(),
                v.forbidden(),
                overclaimed(body.claimedStars(), v),
                progress.find(me.id(), levelId).orElseThrow());
    }

    /**
     * 컴파일 오류로 끝난 실행을 시도·실패 한 번으로 센다(#211 2). 본문은 없다 — 코드는 싣지 않고, 서버가 컴파일하지도 않는다(브라우저가 컴파일하므로 학생이 거짓으로 올릴 수는 있어도
     * 늘어나는 것은 자기 진도의 실패 수뿐이고 별은 그대로다). 잠긴 단계는 제출과 같이 403(학생).
     */
    @PostMapping("/levels/{levelId}/compile-errors")
    LevelProgress compileError(@AuthenticationPrincipal AccountPrincipal me, @PathVariable String levelId) {
        if (levels.json(levelId).isEmpty()) throw ApiException.notFound("단계");
        requireUnlocked(me, levelId);
        progress.recordCompileError(me.id(), levelId);
        return progress.find(me.id(), levelId).orElseThrow();
    }

    /** 단계의 힌트 단계를 처음 연 때를 적는다(같은 단계를 다시 열어도 그대로). 힌트를 써도 별은 깎이지 않는다. 잠긴 단계는 제출과 같이 403(학생). */
    @PostMapping("/levels/{levelId}/hints")
    LevelProgress hint(@AuthenticationPrincipal AccountPrincipal me, @PathVariable String levelId, @RequestBody @Valid HintRequest body) {
        if (levels.json(levelId).isEmpty()) throw ApiException.notFound("단계");
        if (!HINT_STAGES.contains(body.stage())) throw ApiException.badRequest("알 수 없는 힌트 단계다: " + body.stage());
        requireUnlocked(me, levelId);
        progress.recordHint(me.id(), levelId, body.stage());
        LevelProgress now = progress.find(me.id(), levelId).orElseThrow();
        // 강사 호출 단계를 열면 그 반 강사 화면에 손든 표시가 뜬다
        if ("teacher".equals(body.stage())) teacherCalls.open(me.id(), levelId, now.fails());
        return now;
    }

    /** 제출과 힌트가 같은 잠김 판정을 지난다(강사·관리자는 예외). 잠긴 단계 주소로 힌트만 보내 진도 줄·강사 호출을 만드는 길을 막는다. */
    private void requireUnlocked(AccountPrincipal me, String levelId) {
        if (!unlock.canSubmit(progress.starsFor(me.id()), levelId, me.role())) throw ApiException.forbidden("아직 잠긴 단계다");
    }

    /** 화면이 받았다고 한 별(earned)을 서버가 인정하지 않았다. */
    private static boolean overclaimed(Map<String, String> claimed, Verdict v) {
        if (claimed == null) return false;
        for (var e : claimed.entrySet()) if ("earned".equals(e.getValue()) && !v.earned(e.getKey())) return true;
        return false;
    }

    private static String describe(Verdict v) {
        return v.diagnostics().stream().map(d -> d.line() > 0 ? d.line() + "번째 줄 " + d.message() : d.message()).findFirst().orElse("");
    }

    @SuppressWarnings("unchecked")
    private static long timeLimitMs(String levelJson) {
        Object limit = ((Map<String, Object>) kr.sandcorp.dungeon.Json.parse(levelJson)).get("timeLimitMs");
        return limit instanceof Long n ? n : 2000L;
    }
}
