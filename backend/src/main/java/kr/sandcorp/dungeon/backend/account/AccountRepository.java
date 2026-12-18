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

    public boolean anyAdmin() {
        return jdbc.sql("SELECT COUNT(*) FROM app_user WHERE role = 'ACADEMY_ADMIN'").query(Long.class).single() > 0;
    }
}
