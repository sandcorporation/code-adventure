package kr.sandcorp.dungeon.backend.db;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** 서버 셸의 `unlock <아이디>`: 그 계정의 학생 잠금·모든 기기·주소 칸을 풀고 다른 계정은 건드리지 않는다. */
class LoginUnlockTest {
    @TempDir Path dir;

    private long count(Connection c, String sql) throws SQLException {
        try (Statement s = c.createStatement(); ResultSet r = s.executeQuery(sql)) {
            r.next();
            return r.getLong(1);
        }
    }

    @Test
    void liftsEverythingLimitingThatAccountAndNothingElse() throws Exception {
        Path db = dir.resolve("dungeon.db");
        try (Connection c = DriverManager.getConnection("jdbc:sqlite:" + db); Statement s = c.createStatement()) {
            s.execute("CREATE TABLE app_user (id INTEGER PRIMARY KEY, username TEXT NOT NULL, failed_logins INTEGER NOT NULL DEFAULT 0, locked_until INTEGER)");
            s.execute("CREATE TABLE staff_login_window (user_id INTEGER NOT NULL, device_id TEXT NOT NULL, failed_logins INTEGER NOT NULL DEFAULT 0, next_login_at INTEGER, PRIMARY KEY (user_id, device_id))");
            s.execute("INSERT INTO app_user VALUES (1, 'owner', 3, 9999999999999), (2, 'other', 3, 9999999999999)");
            s.execute("INSERT INTO staff_login_window VALUES (1, 'ip:10.0.0.50', 9, 9999999999999), (1, 'devA', 6, 9999999999999), (2, 'ip:10.0.0.50', 9, 9999999999999)");
        }
        assertTrue(LoginUnlock.unlock(db, "owner"));
        try (Connection c = DriverManager.getConnection("jdbc:sqlite:" + db)) {
            assertEquals(0, count(c, "SELECT COUNT(*) FROM staff_login_window WHERE user_id = 1"));
            assertEquals(0, count(c, "SELECT COUNT(*) FROM app_user WHERE id = 1 AND (failed_logins <> 0 OR locked_until IS NOT NULL)"));
            assertEquals(1, count(c, "SELECT COUNT(*) FROM staff_login_window WHERE user_id = 2"));
            assertEquals(1, count(c, "SELECT COUNT(*) FROM app_user WHERE id = 2 AND failed_logins = 3"));
        }
    }

    @Test
    void anUnknownUsernameChangesNothingAndSaysSo() throws Exception {
        Path db = dir.resolve("dungeon.db");
        try (Connection c = DriverManager.getConnection("jdbc:sqlite:" + db); Statement s = c.createStatement()) {
            s.execute("CREATE TABLE app_user (id INTEGER PRIMARY KEY, username TEXT NOT NULL, failed_logins INTEGER NOT NULL DEFAULT 0, locked_until INTEGER)");
            s.execute("CREATE TABLE staff_login_window (user_id INTEGER NOT NULL, device_id TEXT NOT NULL, failed_logins INTEGER NOT NULL DEFAULT 0, next_login_at INTEGER, PRIMARY KEY (user_id, device_id))");
        }
        assertFalse(LoginUnlock.unlock(db, "nobody"));
    }
}
