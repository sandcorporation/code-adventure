package kr.sandcorp.dungeon.backend.db;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;

/**
 * 서버 셸에서 한 계정의 로그인 제한(학생 잠금·강사·관리자의 모든 칸의 간격)을 푼다. 학생 스크립트가 관리자 아이디를 두드려
 * 관리자가 못 들어가는 때에 풀 사람이 없어서 둔다 — 서버를 만질 수 있는 사람만 한다. 서버는 멈추지 않는다.
 *
 * <p>사용(설치본 컨테이너 안): {@code java -jar /app/app.jar unlock <아이디>}. 데이터 폴더는 서버와 같은 {@code DUNGEON_DATA_DIR}.
 */
public final class LoginUnlock {
    private LoginUnlock() {}

    /** {@code BackendApplication.main} 이 첫 인자가 {@code unlock} 일 때 나머지 인자로 부른다. 풀었으면 true, 그런 아이디가 없으면 false. */
    public static boolean run(String[] args, String dataDir) throws Exception {
        if (args.length != 1 || args[0].isBlank()) throw new IllegalArgumentException("사용: unlock <아이디>");
        Path db = Path.of(dataDir).resolve("dungeon.db").toAbsolutePath();
        if (!Files.isRegularFile(db)) throw new java.io.IOException("데이터베이스 파일이 없다: " + db);
        boolean done = unlock(db, args[0]);
        System.out.println(done ? "로그인 제한을 풀었다: " + args[0] : "그런 아이디가 없다: " + args[0]);
        return done;
    }

    public static boolean unlock(Path db, String username) throws SQLException {
        try (Connection c = DriverManager.getConnection("jdbc:sqlite:" + db + "?busy_timeout=10000")) {
            c.setAutoCommit(false);
            try (PreparedStatement window = c.prepareStatement("DELETE FROM staff_login_window WHERE user_id IN (SELECT id FROM app_user WHERE username = ?)");
                    PreparedStatement user = c.prepareStatement("UPDATE app_user SET failed_logins = 0, locked_until = NULL WHERE username = ?")) {
                window.setString(1, username);
                window.executeUpdate();
                user.setString(1, username);
                boolean found = user.executeUpdate() > 0;
                c.commit();
                return found;
            }
        }
    }
}
