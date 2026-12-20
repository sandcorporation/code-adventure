package kr.sandcorp.dungeon.backend.teacher;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import kr.sandcorp.dungeon.backend.progress.ProgressRepository.LevelProgress;
import kr.sandcorp.dungeon.backend.progress.ProgressRepository.Stars;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** 여러 학생의 단계별 진도(강사 화면). 마지막 코드는 싣지 않는다. */
@Repository
class ClassProgressRepository {
    private final JdbcClient jdbc;

    ClassProgressRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** 학생마다 단계별 진도. 진도가 없는 학생은 키가 없다. */
    Map<Long, List<LevelProgress>> levelsOf(Collection<Long> userIds) {
        Map<Long, List<LevelProgress>> out = new HashMap<>();
        if (userIds.isEmpty()) return out;
        Map<String, List<String>> hints = new HashMap<>();
        jdbc.sql("SELECT user_id, level_id, stage FROM hint_use WHERE user_id IN (:ids) ORDER BY used_at, rowid")
                .param("ids", userIds)
                .query((rs, n) -> {
                    hints.computeIfAbsent(rs.getLong("user_id") + "/" + rs.getString("level_id"), k -> new ArrayList<>()).add(rs.getString("stage"));
                    return 0;
                })
                .list();
        jdbc.sql("SELECT user_id, level_id, star_escape, star_treasure, star_code, attempts, fails, compile_errors, last_end, updated_at FROM level_progress WHERE user_id IN (:ids) ORDER BY level_id")
                .param("ids", userIds)
                .query((rs, n) -> {
                    long user = rs.getLong("user_id");
                    String level = rs.getString("level_id");
                    out.computeIfAbsent(user, k -> new ArrayList<>())
                            .add(new LevelProgress(
                                    level,
                                    new Stars(rs.getInt("star_escape") == 1, rs.getInt("star_treasure") == 1, rs.getInt("star_code") == 1),
                                    rs.getInt("attempts"),
                                    rs.getInt("fails"),
                                    rs.getInt("compile_errors"),
                                    hints.getOrDefault(user + "/" + level, List.of()),
                                    null,
                                    rs.getString("last_end"),
                                    rs.getString("updated_at")));
                    return 0;
                })
                .list();
        return out;
    }
}
