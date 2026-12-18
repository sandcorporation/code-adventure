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
     * 틀린 횟수를 하나 올리고 한도에 닿으면 그 자리에서 잠근다(한 문장이라 동시 실패도 놓치지 않는다).
     * 지난 잠금의 흔적(횟수·시각)은 먼저 지운다.
     */
    @org.springframework.transaction.annotation.Transactional
    public void recordLoginFailure(long id, int maxFailures, long nowMillis, long lockedUntilMillis) {
        jdbc.sql("UPDATE app_user SET failed_logins = 0, locked_until = NULL"
                        + " WHERE id = :id AND locked_until IS NOT NULL AND locked_until <= :now")
                .param("id", id)
                .param("now", nowMillis)
                .update();
        jdbc.sql("UPDATE app_user SET failed_logins = failed_logins + 1,"
                        + " locked_until = CASE WHEN failed_logins + 1 >= :max THEN :until ELSE locked_until END"
                        + " WHERE id = :id")
                .param("id", id)
                .param("max", maxFailures)
                .param("until", lockedUntilMillis)
                .update();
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
