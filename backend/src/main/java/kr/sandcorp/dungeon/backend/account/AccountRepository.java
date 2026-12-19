package kr.sandcorp.dungeon.backend.account;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;

@Repository
public class AccountRepository {
    private static final String COLUMNS = "id, academy_id, username, password_hash, display_name, role, active";

    private final JdbcClient jdbc;

    AccountRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private static AccountRow row(java.sql.ResultSet rs, int n) throws java.sql.SQLException {
        return new AccountRow(
                rs.getLong("id"),
                rs.getLong("academy_id"),
                rs.getString("username"),
                rs.getString("password_hash"),
                rs.getString("display_name"),
                Role.valueOf(rs.getString("role")),
                rs.getInt("active") == 1);
    }

    public Optional<AccountRow> findById(long id) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM app_user WHERE id = :id")
                .param("id", id)
                .query(AccountRepository::row)
                .optional();
    }

    public Optional<AccountRow> findByUsername(String username) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM app_user WHERE username = :u")
                .param("u", username)
                .query(AccountRepository::row)
                .optional();
    }

    public List<AccountRow> listByAcademy(long academyId, Role role) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM app_user WHERE academy_id = :a"
                        + (role == null ? "" : " AND role = :r") + " ORDER BY id")
                .params(role == null ? java.util.Map.<String, Object>of("a", academyId) : java.util.Map.<String, Object>of("a", academyId, "r", role.name()))
                .query(AccountRepository::row)
                .list();
    }

    public long insert(long academyId, String username, String passwordHash, String displayName, Role role) {
        var keys = new GeneratedKeyHolder();
        jdbc.sql("INSERT INTO app_user (academy_id, username, password_hash, display_name, role, created_at)"
                        + " VALUES (:a, :u, :h, :d, :r, :t)")
                .param("a", academyId)
                .param("u", username)
                .param("h", passwordHash)
                .param("d", displayName)
                .param("r", role.name())
                .param("t", Instant.now().toString())
                .update(keys);
        return keys.getKey().longValue();
    }

    public void setPasswordHash(long id, String hash) {
        jdbc.sql("UPDATE app_user SET password_hash = :h WHERE id = :id").param("h", hash).param("id", id).update();
    }

    public void setActive(long id, boolean active) {
        jdbc.sql("UPDATE app_user SET active = :v WHERE id = :id").param("v", active ? 1 : 0).param("id", id).update();
    }

    public void setDisplayName(long id, String displayName) {
        jdbc.sql("UPDATE app_user SET display_name = :d WHERE id = :id").param("d", displayName).param("id", id).update();
    }

    /** 로그인이 잠겨 있으면 풀리는 시각(epoch 밀리초). 잠기지 않았거나 이미 풀렸으면 비어 있다. */
    public Optional<Long> lockedUntil(long id, long nowMillis) {
        return jdbc.sql("SELECT locked_until FROM app_user WHERE id = :id AND locked_until > :now")
                .param("id", id)
                .param("now", nowMillis)
                .query(Long.class)
                .optional();
    }

    /**
     * 로그인 시도를 비밀번호를 검사하기 **전에** 센다(한 문장이라 동시 요청도 하나씩 차례대로 셈이 된다).
     * 잠겨 있으면 세지 않고 빈 값을 돌려준다. 아니면 올린 뒤의 시도 횟수를 돌려준다 — 성공하면 {@link #clearLoginFailures} 가 지운다.
     * 학생은 횟수가 {@code maxFailures} 에 닿는 그 시도에서 잠금을 건다(그 시도 자신은 검사한다). 강사·관리자는 잠그지 않는다
     * (학생이 틀린 비밀번호로 잠가 둘 수 없게). 지난 잠금의 흔적은 이 시도에서 0 부터 다시 센다.
     */
    public java.util.OptionalInt beginLoginAttempt(long id, int maxFailures, long nowMillis, long lockedUntilMillis) {
        String count = "(CASE WHEN locked_until IS NOT NULL AND locked_until <= :now THEN 1 ELSE failed_logins + 1 END)";
        return jdbc.sql("UPDATE app_user SET failed_logins = " + count + ","
                        + " locked_until = CASE WHEN role <> 'STUDENT' THEN NULL WHEN " + count + " >= :max THEN :until ELSE NULL END"
                        + " WHERE id = :id AND (locked_until IS NULL OR locked_until <= :now) RETURNING failed_logins")
                .param("id", id)
                .param("now", nowMillis)
                .param("max", maxFailures)
                .param("until", lockedUntilMillis)
                .query(Integer.class)
                .optional()
                .map(java.util.OptionalInt::of)
                .orElseGet(java.util.OptionalInt::empty);
    }

    /** 틀린 횟수와 잠금을 지운다(로그인 성공, 관리자 풀기, 비밀번호 다시 정하기). */
    public void clearLoginFailures(long id) {
        jdbc.sql("UPDATE app_user SET failed_logins = 0, locked_until = NULL WHERE id = :id")
                .param("id", id)
                .update();
    }

    public boolean anyAdmin() {
        return jdbc.sql("SELECT COUNT(*) FROM app_user WHERE role = 'ACADEMY_ADMIN'").query(Long.class).single() > 0;
    }
}
