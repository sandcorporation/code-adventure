package kr.sandcorp.dungeon.backend.classroom;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import kr.sandcorp.dungeon.backend.account.AccountRow;
import kr.sandcorp.dungeon.backend.account.Role;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;

@Repository
public class ClassroomRepository {
    private final JdbcClient jdbc;

    ClassroomRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private static ClassroomView view(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new ClassroomView(rs.getLong("id"), rs.getLong("academy_id"), rs.getString("name"));
    }

    public Optional<ClassroomView> findById(long id) {
        return jdbc.sql("SELECT id, academy_id, name FROM classroom WHERE id = :id")
                .param("id", id)
                .query(ClassroomRepository::view)
                .optional();
    }

    public List<ClassroomView> listByAcademy(long academyId) {
        return jdbc.sql("SELECT id, academy_id, name FROM classroom WHERE academy_id = :a ORDER BY id")
                .param("a", academyId)
                .query(ClassroomRepository::view)
                .list();
    }

    public List<ClassroomView> listForMember(long userId) {
        return jdbc.sql("SELECT c.id, c.academy_id, c.name FROM classroom c"
                        + " JOIN classroom_member m ON m.classroom_id = c.id WHERE m.user_id = :u ORDER BY c.id")
                .param("u", userId)
                .query(ClassroomRepository::view)
                .list();
    }

    public boolean existsName(long academyId, String name) {
        return jdbc.sql("SELECT COUNT(*) FROM classroom WHERE academy_id = :a AND name = :n")
                        .param("a", academyId)
                        .param("n", name)
                        .query(Long.class)
                        .single()
                > 0;
    }

    public long insert(long academyId, String name) {
        var keys = new GeneratedKeyHolder();
        jdbc.sql("INSERT INTO classroom (academy_id, name, created_at) VALUES (:a, :n, :t)")
                .param("a", academyId)
                .param("n", name)
                .param("t", Instant.now().toString())
                .update(keys);
        return keys.getKey().longValue();
    }

    public boolean isMember(long classroomId, long userId) {
        return jdbc.sql("SELECT COUNT(*) FROM classroom_member WHERE classroom_id = :c AND user_id = :u")
                        .param("c", classroomId)
                        .param("u", userId)
                        .query(Long.class)
                        .single()
                > 0;
    }

    public void addMember(long classroomId, long userId) {
        jdbc.sql("INSERT OR IGNORE INTO classroom_member (classroom_id, user_id) VALUES (:c, :u)")
                .param("c", classroomId)
                .param("u", userId)
                .update();
    }

    public boolean removeMember(long classroomId, long userId) {
        return jdbc.sql("DELETE FROM classroom_member WHERE classroom_id = :c AND user_id = :u")
                        .param("c", classroomId)
                        .param("u", userId)
                        .update()
                > 0;
    }

    public List<AccountRow> members(long classroomId) {
        return jdbc.sql("SELECT u.id, u.academy_id, u.username, u.password_hash, u.display_name, u.role, u.active, u.session_version"
                        + " FROM app_user u JOIN classroom_member m ON m.user_id = u.id"
                        + " WHERE m.classroom_id = :c ORDER BY u.id")
                .param("c", classroomId)
                .query((rs, n) -> new AccountRow(
                        rs.getLong("id"),
                        rs.getLong("academy_id"),
                        rs.getString("username"),
                        rs.getString("password_hash"),
                        rs.getString("display_name"),
                        Role.valueOf(rs.getString("role")),
                        rs.getInt("active") == 1,
                        rs.getLong("session_version")))
                .list();
    }
}
