package kr.sandcorp.dungeon.backend.progress;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class ProgressRepository {
    /** 학생·단계 하나의 진도. 별은 한 번 받으면 남는다. */
    public record LevelProgress(
            String levelId,
            Stars stars,
            int attempts,
            /** 출구에 닿지 못한 제출 수에 컴파일 오류 실행 수를 더한 것(강사 화면의 실패·막힘 셈) */
            int fails,
            /** 그중 컴파일 오류로 끝난 실행 수. 화면의 힌트 열림 셈은 {@code fails - compileErrors} 다(#212) */
            int compileErrors,
            /** 연 힌트 단계들(연 순서) */
            List<String> hints,
            String lastCode,
            String lastEnd,
            String updatedAt) {}

    public record Stars(boolean escape, boolean treasure, boolean code) {}

    private final JdbcClient jdbc;

    ProgressRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<LevelProgress> listFor(long userId) {
        Map<String, List<String>> hints = new LinkedHashMap<>();
        jdbc.sql("SELECT level_id, stage FROM hint_use WHERE user_id = :u ORDER BY used_at, rowid")
                .param("u", userId)
                .query((rs, n) -> {
                    hints.computeIfAbsent(rs.getString("level_id"), k -> new java.util.ArrayList<>()).add(rs.getString("stage"));
                    return 0;
                })
                .list();
        return jdbc.sql("SELECT * FROM level_progress WHERE user_id = :u ORDER BY level_id")
                .param("u", userId)
                .query((rs, n) -> row(rs, hints.getOrDefault(rs.getString("level_id"), List.of())))
                .list();
    }

    /** 단계 id → 받은 별(열림 판정용). */
    public Map<String, Stars> starsFor(long userId) {
        Map<String, Stars> out = new LinkedHashMap<>();
        jdbc.sql("SELECT level_id, star_escape, star_treasure, star_code FROM level_progress WHERE user_id = :u")
                .param("u", userId)
                .query((rs, n) -> out.put(rs.getString("level_id"), new Stars(rs.getInt("star_escape") == 1, rs.getInt("star_treasure") == 1, rs.getInt("star_code") == 1)))
                .list();
        return out;
    }

    public Optional<LevelProgress> find(long userId, String levelId) {
        List<String> hints = jdbc.sql("SELECT stage FROM hint_use WHERE user_id = :u AND level_id = :l ORDER BY used_at, rowid")
                .param("u", userId)
                .param("l", levelId)
                .query(String.class)
                .list();
        return jdbc.sql("SELECT * FROM level_progress WHERE user_id = :u AND level_id = :l")
                .param("u", userId)
                .param("l", levelId)
                .query((rs, n) -> row(rs, hints))
                .optional();
    }

    private static LevelProgress row(java.sql.ResultSet rs, List<String> hints) throws java.sql.SQLException {
        return new LevelProgress(
                rs.getString("level_id"),
                new Stars(rs.getInt("star_escape") == 1, rs.getInt("star_treasure") == 1, rs.getInt("star_code") == 1),
                rs.getInt("attempts"),
                rs.getInt("fails"),
                rs.getInt("compile_errors"),
                hints,
                rs.getString("last_code"),
                rs.getString("last_end"),
                rs.getString("updated_at"));
    }

    /** 재판정 결과를 합친다: 별은 늘기만 하고, 제출 횟수가 하나 늘고, 마지막 코드가 바뀐다. */
    public void recordSubmission(long userId, String levelId, boolean escape, boolean treasure, boolean code, String source, String end) {
        jdbc.sql("""
                        INSERT INTO level_progress (user_id, level_id, star_escape, star_treasure, star_code, attempts, fails, last_code, last_end, updated_at)
                        VALUES (:u, :l, :e, :t, :c, 1, :f, :src, :end, :now)
                        ON CONFLICT (user_id, level_id) DO UPDATE SET
                            star_escape = MAX(star_escape, excluded.star_escape),
                            star_treasure = MAX(star_treasure, excluded.star_treasure),
                            star_code = MAX(star_code, excluded.star_code),
                            attempts = attempts + 1,
                            fails = fails + excluded.fails,
                            last_code = excluded.last_code,
                            last_end = excluded.last_end,
                            updated_at = excluded.updated_at
                        """)
                .param("u", userId)
                .param("l", levelId)
                .param("e", escape ? 1 : 0)
                .param("t", treasure ? 1 : 0)
                .param("c", code ? 1 : 0)
                .param("f", escape ? 0 : 1)
                .param("src", source)
                .param("end", end)
                .param("now", Instant.now().toString())
                .update();
    }

    /**
     * 컴파일 오류로 끝난 실행 한 번을 시도·실패(강사 셈)로 세고 {@code compile_errors} 도 올린다(#211 2·#212 1). 별은 그대로 두고, 코드는 받지 않으며 마지막 코드도 건드리지 않는다.
     * 끝난 이유는 {@code compile-error}.
     */
    public void recordCompileError(long userId, String levelId) {
        jdbc.sql("""
                        INSERT INTO level_progress (user_id, level_id, attempts, fails, compile_errors, last_end, updated_at)
                        VALUES (:u, :l, 1, 1, 1, 'compile-error', :now)
                        ON CONFLICT (user_id, level_id) DO UPDATE SET
                            attempts = attempts + 1,
                            fails = fails + 1,
                            compile_errors = compile_errors + 1,
                            last_end = 'compile-error',
                            updated_at = excluded.updated_at
                        """)
                .param("u", userId)
                .param("l", levelId)
                .param("now", Instant.now().toString())
                .update();
    }

    /** 힌트 단계를 처음 연 때만 적는다(같은 단계를 다시 열어도 그대로). 새로 적었으면 true. */
    public boolean recordHint(long userId, String levelId, String stage) {
        // 제출 없이 힌트만 연 단계도 진도 한 줄이 있어야 목록에 나온다
        jdbc.sql("INSERT OR IGNORE INTO level_progress (user_id, level_id, updated_at) VALUES (:u, :l, :now)")
                .param("u", userId)
                .param("l", levelId)
                .param("now", Instant.now().toString())
                .update();
        return jdbc.sql("INSERT OR IGNORE INTO hint_use (user_id, level_id, stage, used_at) VALUES (:u, :l, :s, :now)")
                        .param("u", userId)
                        .param("l", levelId)
                        .param("s", stage)
                        .param("now", Instant.now().toString())
                        .update()
                > 0;
    }
}
