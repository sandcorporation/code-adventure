package kr.sandcorp.dungeon.backend.teacher;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import kr.sandcorp.dungeon.backend.account.AccountRow;
import kr.sandcorp.dungeon.backend.account.Role;
import kr.sandcorp.dungeon.backend.classroom.ClassroomRepository;
import kr.sandcorp.dungeon.backend.classroom.ClassroomView;
import kr.sandcorp.dungeon.backend.progress.ProgressRepository.LevelProgress;
import kr.sandcorp.dungeon.backend.progress.ProgressRepository.Stars;
import kr.sandcorp.dungeon.backend.security.AccountPrincipal;
import kr.sandcorp.dungeon.backend.teacher.TeacherCallRepository.OpenCall;
import kr.sandcorp.dungeon.backend.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 강사 화면의 반 진도와 강사 호출. 강사는 자기가 속한 반만, 관리자는 자기 학원의 모든 반을 본다.
 * 반에는 학생만 나온다(강사·관리자 계정은 없다). 순위는 없다: 호출 중인 학생이 먼저, 나머지는 이름 순.
 */
@RestController
@RequestMapping("/api/classrooms/{classroomId}")
class ClassProgressController {
    /** 같은 단계에서 이만큼 실패해 출구에 못 닿았으면 막힌 것이다(화면의 힌트 열림 기준과 같다). */
    static final int STUCK_AFTER_FAILS = 3;
    /** 챕터 하나의 단계 수(1-20, 21-40, …)와 챕터 수. */
    static final int LEVELS_PER_CHAPTER = 20;
    static final int CHAPTERS = 10;

    private static final Pattern LEVEL_NUMBER = Pattern.compile("^level-(\\d+)$");

    /** 학생이 마지막으로 손댄 단계. */
    record Current(String levelId, int fails, int attempts, List<String> hints, Stars stars, String lastEnd, String updatedAt) {}

    record Call(long id, String levelId, int fails, String calledAt, long waitingSeconds) {}

    record StudentRow(
            long id,
            String displayName,
            String username,
            /** 받은 별 전부 */
            int stars,
            /** 별 3개를 다 받은 단계 수 */
            int fullStarLevels,
            /** 한 번이라도 손댄 단계 수 */
            int touchedLevels,
            /** 연 힌트 단계 총수 */
            int hints,
            Current current,
            /** 지금 단계가 든 챕터(1–10). 챕터 밖(숨은 던전 등)이면 없다 */
            Integer chapter,
            int chapterStars,
            int chapterStarsMax,
            /** 지금 단계에서 3번 이상 실패하고 출구에 못 닿았다 */
            boolean stuck,
            Call call) {}

    record ClassProgress(ClassroomView classroom, List<StudentRow> students) {}

    private final ClassroomRepository classrooms;
    private final ClassProgressRepository progress;
    private final TeacherCallRepository calls;

    ClassProgressController(ClassroomRepository classrooms, ClassProgressRepository progress, TeacherCallRepository calls) {
        this.classrooms = classrooms;
        this.progress = progress;
        this.calls = calls;
    }

    @GetMapping("/progress")
    @PreAuthorize("hasAnyRole('ACADEMY_ADMIN', 'INSTRUCTOR')")
    ClassProgress progress(@AuthenticationPrincipal AccountPrincipal me, @PathVariable long classroomId) {
        ClassroomView classroom = accessible(me, classroomId);
        List<AccountRow> students = students(classroomId);
        List<Long> ids = students.stream().map(AccountRow::id).toList();
        Map<Long, List<LevelProgress>> levels = progress.levelsOf(ids);
        Map<Long, OpenCall> open = new HashMap<>();
        for (OpenCall c : calls.openFor(ids)) open.put(c.userId(), c);
        Instant now = Instant.now();
        List<StudentRow> rows = new ArrayList<>();
        for (AccountRow s : students) rows.add(row(s, levels.getOrDefault(s.id(), List.of()), open.get(s.id()), now));
        // 호출 중인 학생이 먼저(오래 기다린 순), 그다음 이름 순. 별·진도로 줄 세우지 않는다.
        rows.sort(Comparator.comparing((StudentRow r) -> r.call() == null)
                .thenComparing(r -> r.call() == null ? "" : r.call().calledAt())
                .thenComparing(StudentRow::displayName)
                .thenComparingLong(StudentRow::id));
        return new ClassProgress(classroom, rows);
    }

    /** 호출을 끝낸다(손을 내린다). 열린 호출이 없으면 404. */
    @DeleteMapping("/students/{userId}/call")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('ACADEMY_ADMIN', 'INSTRUCTOR')")
    void resolve(@AuthenticationPrincipal AccountPrincipal me, @PathVariable long classroomId, @PathVariable long userId) {
        accessible(me, classroomId);
        if (students(classroomId).stream().noneMatch(s -> s.id() == userId)) throw ApiException.notFound("학생");
        if (!calls.resolve(userId, me.id())) throw ApiException.notFound("호출");
    }

    /** 이 계정이 볼 수 있는 반. 다른 학원의 반은 없는 것(404), 같은 학원이라도 강사가 속하지 않은 반은 403. */
    private ClassroomView accessible(AccountPrincipal me, long classroomId) {
        ClassroomView c = classrooms.findById(classroomId).filter(x -> x.academyId() == me.academyId()).orElseThrow(() -> ApiException.notFound("반"));
        if (me.role() == Role.INSTRUCTOR && !classrooms.isMember(c.id(), me.id())) throw ApiException.forbidden("내 반이 아니다");
        return c;
    }

    private List<AccountRow> students(long classroomId) {
        return classrooms.members(classroomId).stream().filter(a -> a.role() == Role.STUDENT && a.active()).toList();
    }

    private static StudentRow row(AccountRow s, List<LevelProgress> levels, OpenCall call, Instant now) {
        int stars = 0;
        int full = 0;
        int hints = 0;
        LevelProgress latest = null;
        for (LevelProgress p : levels) {
            int n = count(p.stars());
            stars += n;
            if (n == 3) full++;
            hints += p.hints().size();
            if (latest == null || p.updatedAt().compareTo(latest.updatedAt()) > 0) latest = p;
        }
        Integer chapter = latest == null ? null : chapterOf(latest.levelId());
        int chapterStars = 0;
        if (chapter != null) for (LevelProgress p : levels) if (chapter.equals(chapterOf(p.levelId()))) chapterStars += count(p.stars());
        Current current = latest == null
                ? null
                : new Current(latest.levelId(), latest.fails(), latest.attempts(), latest.hints(), latest.stars(), latest.lastEnd(), latest.updatedAt());
        boolean stuck = latest != null && latest.fails() >= STUCK_AFTER_FAILS && !latest.stars().escape();
        Call c = call == null
                ? null
                : new Call(call.id(), call.levelId(), call.fails(), call.calledAt(), Math.max(0, Duration.between(Instant.parse(call.calledAt()), now).toSeconds()));
        return new StudentRow(s.id(), s.displayName(), s.username(), stars, full, levels.size(), hints, current, chapter, chapterStars, chapter == null ? 0 : LEVELS_PER_CHAPTER * 3, stuck, c);
    }

    private static int count(Stars s) {
        return (s.escape() ? 1 : 0) + (s.treasure() ? 1 : 0) + (s.code() ? 1 : 0);
    }

    /** `level-027` → 2. 챕터(1–200 번)가 아닌 단계(숨은 던전·시험용)는 null. */
    static Integer chapterOf(String levelId) {
        Matcher m = LEVEL_NUMBER.matcher(levelId);
        if (!m.matches()) return null;
        int n = Integer.parseInt(m.group(1));
        return n >= 1 && n <= LEVELS_PER_CHAPTER * CHAPTERS ? (n - 1) / LEVELS_PER_CHAPTER + 1 : null;
    }
}
