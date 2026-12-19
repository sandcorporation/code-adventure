package kr.sandcorp.dungeon.backend.progress;

import java.util.Collection;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import kr.sandcorp.dungeon.backend.account.Role;
import kr.sandcorp.dungeon.backend.progress.ProgressRepository.Stars;

/**
 * 어떤 단계에 제출할 수 있는가: 화면의 열림 규칙(`web/src/app/rules.ts` 의 `canEnter`)과 같은 결과를 내야 한다.
 * 두 쪽이 같은 표(`levels/unlock-cases.json`)를 시험으로 돌려 같음을 본다(이 쪽은 UnlockRulesTest).
 *
 * <ul>
 *   <li>숨은 던전(`level-901`–`level-910`)은 그 챕터 20단계를 모두 3별로 끝내야 한다.
 *   <li>챕터 1–10 의 단계(1–200)는 지도가 「잠김」으로 보이는 것과 같은 {@link #isOpen} 이다: 보스방(챕터의 20번째)은 그 챕터에서 모은 별이
 *       관문(60% = 36개)에 닿아야 하고, 나머지는 바로 앞 단계를 탈출 별로 풀어야 한다.
 *   <li>그 밖의 번호(시험용 단계 등)는 막지 않는다.
 *   <li>강사·관리자 계정은 잠금 예외다({@link #exempt}): 위 잠김을 모두 건너뛴다. 별·진도는 그 계정 자신의 것이다.
 * </ul>
 */
final class UnlockRules {
    static final int LEVELS_PER_CHAPTER = 20;
    static final int CHAPTER_COUNT = 10;
    static final int STAR_KINDS = 3;
    private static final int HIDDEN_BASE = 900;
    private static final Pattern LEVEL_ID = Pattern.compile("^level-(\\d{1,9})$");

    /** 챕터 1–10 에 드는 단계 번호 → 단계 id(서버가 아는 단계만). */
    private final Map<Integer, String> chapterLevels = new TreeMap<>();

    private final Collection<String> knownIds;

    UnlockRules(Collection<String> levelIds) {
        this.knownIds = levelIds;
        for (String id : levelIds) {
            Integer n = number(id);
            if (n != null && chapter(n) != null) chapterLevels.put(n, id);
        }
    }

    /** 강사·관리자는 잠금 예외다(화면의 `exemptFromLocks` 와 같은 판정). */
    static boolean exempt(Role role) {
        return role == Role.INSTRUCTOR || role == Role.ACADEMY_ADMIN;
    }

    /** 이 단계에 지금 제출·힌트를 낼 수 있는가. {@code progress} 는 단계 id → 받은 별. */
    boolean canSubmit(Map<String, Stars> progress, String levelId, Role role) {
        if (exempt(role)) return true;
        Integer n = number(levelId);
        if (n == null) return true;
        if (hiddenChapter(n) != null) return knownIds.contains(levelId) && chapterComplete(progress, hiddenChapter(n));
        if (chapter(n) != null) return isOpen(progress, n);
        return true;
    }

    /** 챕터 20번째 단계가 있고 챕터 별이 관문에 닿았는가. */
    boolean bossOpen(Map<String, Stars> progress, int n) {
        Integer c = chapter(n);
        return chapterLevels.containsKey(n) && c != null && chapterStars(progress, c) >= bossGateStars();
    }

    /** 챕터의 20단계가 모두 있고 전부 3별로 끝났는가(완주 배지 = 숨은 던전의 열쇠). */
    boolean chapterComplete(Map<String, Stars> progress, int chapter) {
        int first = (chapter - 1) * LEVELS_PER_CHAPTER + 1;
        for (int n = first; n < first + LEVELS_PER_CHAPTER; n++) {
            String id = chapterLevels.get(n);
            if (id == null || starsEarned(progress, id) != STAR_KINDS) return false;
        }
        return true;
    }

    private int chapterStars(Map<String, Stars> progress, int chapter) {
        int first = (chapter - 1) * LEVELS_PER_CHAPTER + 1;
        int sum = 0;
        for (int n = first; n < first + LEVELS_PER_CHAPTER; n++) {
            String id = chapterLevels.get(n);
            if (id != null) sum += starsEarned(progress, id);
        }
        return sum;
    }

    /** 챕터 별이 이만큼 모이면 보스방이 열린다(전체의 60%, 올림). */
    static int bossGateStars() {
        return Math.ceilDiv(LEVELS_PER_CHAPTER * STAR_KINDS * 6, 10);
    }

    private static int starsEarned(Map<String, Stars> progress, String id) {
        Stars s = progress.get(id);
        return s == null ? 0 : (s.escape() ? 1 : 0) + (s.treasure() ? 1 : 0) + (s.code() ? 1 : 0);
    }

    /** 앞 단계를 풀었는가(탈출 별) — 화면의 `isOpen` 이 일반 단계를 여는 조건. 시험(열림 표)에서 화면과 견준다. */
    boolean isOpen(Map<String, Stars> progress, int n) {
        String id = chapterLevels.get(n);
        if (id == null) return false;
        if (n % LEVELS_PER_CHAPTER == 0) return bossOpen(progress, n);
        Integer prev = chapterLevels.keySet().stream().filter(m -> m < n).max(Integer::compare).orElse(null);
        if (prev == null) return true;
        Stars s = progress.get(chapterLevels.get(prev));
        return s != null && s.escape();
    }

    Collection<Integer> chapterNumbers() {
        return chapterLevels.keySet();
    }

    static Integer number(String levelId) {
        Matcher m = LEVEL_ID.matcher(levelId);
        return m.matches() ? Integer.valueOf(m.group(1)) : null;
    }

    private static Integer chapter(int n) {
        return n >= 1 && n <= CHAPTER_COUNT * LEVELS_PER_CHAPTER ? (n - 1) / LEVELS_PER_CHAPTER + 1 : null;
    }

    private static Integer hiddenChapter(int n) {
        return n > HIDDEN_BASE && n <= HIDDEN_BASE + CHAPTER_COUNT ? n - HIDDEN_BASE : null;
    }
}
