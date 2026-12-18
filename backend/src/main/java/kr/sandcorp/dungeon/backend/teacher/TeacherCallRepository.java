package kr.sandcorp.dungeon.backend.teacher;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** 강사 호출. 학생 한 명에게 열린 호출은 하나다. */
@Repository
public class TeacherCallRepository {
    /** 열린 호출 하나. */
    public record OpenCall(long id, long userId, String levelId, int fails, String calledAt) {}

    private final JdbcClient jdbc;

    TeacherCallRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** 호출을 연다. 이미 열려 있으면 부른 때는 그대로 두고 단계·실패 횟수만 새로 가리킨다. */
    public void open(long userId, String levelId, int fails) {
        jdbc.sql("""
                        INSERT INTO teacher_call (user_id, level_id, fails, called_at) VALUES (:u, :l, :f, :now)
                        ON CONFLICT (user_id) WHERE resolved_at IS NULL DO UPDATE SET level_id = excluded.level_id, fails = excluded.fails
                        """)
                .param("u", userId)
                .param("l", levelId)
                .param("f", fails)
                .param("now", Instant.now().toString())
                .update();
    }

    /** 이 학생들에게 열려 있는 호출. */
    public List<OpenCall> openFor(Collection<Long> userIds) {
        if (userIds.isEmpty()) return List.of();
        return jdbc.sql("SELECT id, user_id, level_id, fails, called_at FROM teacher_call WHERE resolved_at IS NULL AND user_id IN (:ids)")
                .param("ids", userIds)
                .query((rs, n) -> new OpenCall(rs.getLong("id"), rs.getLong("user_id"), rs.getString("level_id"), rs.getInt("fails"), rs.getString("called_at")))
                .list();
    }

    /** 열린 호출을 끝낸다. 끝낸 호출이 있으면 true. */
    public boolean resolve(long userId, long resolvedBy) {
        return jdbc.sql("UPDATE teacher_call SET resolved_at = :now, resolved_by = :by WHERE user_id = :u AND resolved_at IS NULL")
                        .param("now", Instant.now().toString())
                        .param("by", resolvedBy)
                        .param("u", userId)
                        .update()
                > 0;
    }
}
