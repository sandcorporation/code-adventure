package kr.sandcorp.dungeon.backend.db;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;

/**
 * 실행 중인 서버의 SQLite 에서 일관된 백업 한 파일을 뜬다. `VACUUM INTO` 는 읽기 한 번 안에서 WAL 에 있는 최근 쓰기까지 담은
 * 새 파일을 만든다(서버는 멈추지 않는다). 실행 중인 `dungeon.db` 만 복사하면 WAL(`dungeon.db-wal`)에 있는 것을 빠뜨린다.
 *
 * <p>사용(설치본 컨테이너 안): {@code java -jar /app/app.jar backup <파일 | ->}. `-` 이면 백업 내용을 표준 출력으로 낸다
 * (`backup.sh` 가 호스트 파일로 받는다). 데이터 폴더는 서버와 같은 {@code DUNGEON_DATA_DIR}.
 */
public final class DbBackup {
    private DbBackup() {}

    /** {@code BackendApplication.main} 이 첫 인자가 {@code backup} 일 때 나머지 인자로 부른다. */
    public static void run(String[] args, String dataDir) throws Exception {
        if (args.length != 1) throw new IllegalArgumentException("사용: backup <파일 | ->");
        Path db = Path.of(dataDir).resolve("dungeon.db").toAbsolutePath();
        if (args[0].equals("-")) {
            Path tmp = Files.createTempFile("dungeon-backup", ".db");
            Files.delete(tmp); // VACUUM INTO 는 없는 파일에 쓴다
            try {
                snapshot(db, tmp);
                Files.copy(tmp, System.out);
                System.out.flush();
            } finally {
                Files.deleteIfExists(tmp);
            }
        } else {
            snapshot(db, Path.of(args[0]).toAbsolutePath());
        }
    }

    /** {@code db} 의 지금 모습을 {@code out}(없는 파일이어야 한다)으로 뜨고 무결성을 확인한다. */
    public static void snapshot(Path db, Path out) throws IOException {
        if (!Files.isRegularFile(db)) throw new IOException("데이터베이스 파일이 없다: " + db);
        if (Files.exists(out)) throw new IOException("이미 있는 파일이다: " + out);
        try (Connection c = DriverManager.getConnection("jdbc:sqlite:" + db + "?busy_timeout=10000"); Statement s = c.createStatement()) {
            s.execute("VACUUM INTO '" + out.toString().replace("'", "''") + "'");
        } catch (SQLException e) {
            throw new IOException("백업하지 못했다: " + e.getMessage(), e);
        }
        try (Connection c = DriverManager.getConnection("jdbc:sqlite:" + out); Statement s = c.createStatement(); ResultSet r = s.executeQuery("PRAGMA integrity_check")) {
            if (!r.next() || !"ok".equals(r.getString(1))) throw new IOException("백업 파일이 온전하지 않다: " + out);
        } catch (SQLException e) {
            throw new IOException("백업 파일을 확인하지 못했다: " + e.getMessage(), e);
        }
    }
}
