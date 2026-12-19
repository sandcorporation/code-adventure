package kr.sandcorp.dungeon.backend.account;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;

@Repository
public class AccountRepository {
    private static final String COLUMNS = "id, academy_id, username, password_hash, display_name, role, active, session_version";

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
                rs.getInt("active") == 1,
                rs.getLong("session_version"));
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

    /** 비밀번호를 정한다. 그 계정에 이미 로그인한 세션은 모두 끊긴다(세션 무효 번호가 오른다). */
    public void setPasswordHash(long id, String hash) {
        jdbc.sql("UPDATE app_user SET password_hash = :h, session_version = session_version + 1 WHERE id = :id")
                .param("h", hash)
                .param("id", id)
                .update();
    }

    /** 켜고 끈다. 끄는 순간 그 계정의 세션이 모두 끊기고, 다시 켜도 되살아나지 않는다. 켜는 것은 세션 번호를 건드리지 않는다. */
    public void setActive(long id, boolean active) {
        jdbc.sql("UPDATE app_user SET active = :v, session_version = session_version + :bump WHERE id = :id")
                .param("v", active ? 1 : 0)
                .param("bump", active ? 0 : 1)
                .param("id", id)
                .update();
    }

    public void setDisplayName(long id, String displayName) {
        jdbc.sql("UPDATE app_user SET display_name = :d WHERE id = :id").param("d", displayName).param("id", id).update();
    }

    /** 학생 로그인이 잠겨 있으면 풀리는 시각(epoch 밀리초). 잠기지 않았거나 이미 풀렸으면 비어 있다. */
    public Optional<Long> lockedUntil(long id, long nowMillis) {
        return jdbc.sql("SELECT locked_until FROM app_user WHERE id = :id AND locked_until > :now")
                .param("id", id)
                .param("now", nowMillis)
                .query(Long.class)
                .optional();
    }

    /** 관리자 목록의 「제한 중」: 학생은 잠금이 남아 있을 때, 강사·관리자는 어느 기기 칸이든 다음 시도 허용 시각이 안 지났을 때. */
    public boolean isLimited(long id, long nowMillis) {
        return lockedUntil(id, nowMillis).isPresent()
                || jdbc.sql("SELECT COUNT(*) FROM staff_login_window WHERE user_id = :id AND next_login_at > :now")
                                .param("id", id)
                                .param("now", nowMillis)
                                .query(Long.class)
                                .single()
                        > 0;
    }

    /**
     * 학생의 로그인 시도를 비밀번호를 검사하기 **전에** 센다(한 문장이라 동시 요청도 하나씩 차례대로 셈이 된다).
     * 잠겨 있으면 세지 않고 빈 값을 돌려준다. 아니면 올린 뒤의 시도 횟수를 돌려준다 — 성공하면 {@link #clearLoginFailures} 가 지운다.
     * 횟수가 {@code maxFailures} 에 닿는 그 시도에서 잠금을 건다(그 시도 자신은 검사한다). 지난 잠금의 흔적은 이 시도에서 0 부터 다시 센다.
     */
    public java.util.OptionalInt beginStudentLoginAttempt(long id, int maxFailures, long nowMillis, long lockedUntilMillis) {
        String count = "(CASE WHEN locked_until IS NOT NULL AND locked_until <= :now THEN 1 ELSE failed_logins + 1 END)";
        return jdbc.sql("UPDATE app_user SET failed_logins = " + count + ","
                        + " locked_until = CASE WHEN " + count + " >= :max THEN :until ELSE NULL END"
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

    /**
     * 강사·관리자의 로그인 시도를 계정 × 기기 칸에 센다(비밀번호를 검사하기 전, 한 문장). 잠그지 않는다(학생이 틀린 비밀번호로 잠가 둘 수 없게) —
     * 칸의 「다음 시도 허용 시각」 전에 온 시도는 세지 않고 빈 값을 돌려주고, 횟수가 {@code maxFailures} 에 닿은 시도부터 다음 간격이
     * {@code stepMillis} 에서 두 배씩 {@code capMillis} 까지 늘어난다. {@code deviceId} 는 기기 번호이거나
     * 쿠키 없는 시도의 원격 주소 칸({@code ip:<주소>})이다.
     */
    public java.util.OptionalInt beginStaffLoginAttempt(
            long id, String deviceId, int maxFailures, long nowMillis, long stepMillis, long capMillis) {
        String gap = "MIN(:cap, :step * (1 << MIN(MAX(%s - :max, 0), 20)))";
        return jdbc.sql("INSERT INTO staff_login_window (user_id, device_id, failed_logins, next_login_at)"
                        + " VALUES (:id, :dev, 1, CASE WHEN 1 < :max THEN NULL ELSE :now + " + gap.formatted("1") + " END)"
                        + " ON CONFLICT (user_id, device_id) DO UPDATE SET failed_logins = failed_logins + 1,"
                        + " next_login_at = CASE WHEN failed_logins + 1 < :max THEN NULL ELSE :now + " + gap.formatted("(failed_logins + 1)") + " END"
                        + " WHERE next_login_at IS NULL OR next_login_at <= :now RETURNING failed_logins")
                .param("id", id)
                .param("dev", deviceId)
                .param("now", nowMillis)
                .param("max", maxFailures)
                .param("step", stepMillis)
                .param("cap", capMillis)
                .query(Integer.class)
                .optional()
                .map(java.util.OptionalInt::of)
                .orElseGet(java.util.OptionalInt::empty);
    }

    /** 그 기기 칸이 다음에 시도할 수 있는 시각(epoch 밀리초). 기다릴 것이 없으면 비어 있다. */
    public Optional<Long> nextLoginAt(long id, String deviceId, long nowMillis) {
        return jdbc.sql("SELECT next_login_at FROM staff_login_window WHERE user_id = :id AND device_id = :dev AND next_login_at > :now")
                .param("id", id)
                .param("dev", deviceId)
                .param("now", nowMillis)
                .query(Long.class)
                .optional();
    }

    /** 강사·관리자가 로그인에 성공했다: 그 기기 칸의 횟수·간격을 지운다(다른 기기 칸은 그대로). */
    public void clearStaffDevice(long id, String deviceId) {
        jdbc.sql("DELETE FROM staff_login_window WHERE user_id = :id AND device_id = :dev").param("id", id).param("dev", deviceId).update();
    }

    /** 그 기기 번호의 쿠키를 철회한다(처음 보는 기기로 취급된다). 이미 철회된 번호면 아무 일도 없다. */
    public void revokeDevice(long id, String deviceId) {
        jdbc.sql("INSERT OR IGNORE INTO staff_device_revoked (user_id, device_id) VALUES (:id, :dev)").param("id", id).param("dev", deviceId).update();
    }

    public boolean deviceRevoked(long id, String deviceId) {
        return jdbc.sql("SELECT COUNT(*) FROM staff_device_revoked WHERE user_id = :id AND device_id = :dev").param("id", id).param("dev", deviceId).query(Long.class).single() > 0;
    }

    /** 틀린 횟수·잠금·모든 기기 칸의 간격을 지운다(관리자 풀기, 비밀번호 다시 정하기, 학생 로그인 성공). */
    public void clearLoginFailures(long id) {
        jdbc.sql("UPDATE app_user SET failed_logins = 0, locked_until = NULL WHERE id = :id").param("id", id).update();
        jdbc.sql("DELETE FROM staff_login_window WHERE user_id = :id").param("id", id).update();
    }

    public boolean anyAdmin() {
        return jdbc.sql("SELECT COUNT(*) FROM app_user WHERE role = 'ACADEMY_ADMIN'").query(Long.class).single() > 0;
    }
}
