package kr.sandcorp.dungeon.backend.db;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** 실행 중에도 일관된 백업: WAL 에 있는 최근 쓰기까지 담는다. 실행 중인 파일을 그냥 복사하면 그것을 빠뜨린다. */
class DbBackupTest {
    @TempDir Path dir;

    private static int rows(Path db) throws SQLException {
        try (Connection c = DriverManager.getConnection("jdbc:sqlite:" + db); Statement s = c.createStatement(); ResultSet r = s.executeQuery("SELECT COUNT(*) FROM progress")) {
            r.next();
            return r.getInt(1);
        }
    }

    /** 앱처럼 연결을 열어 둔 채 쓴다(WAL). */
    private Connection runningApp(Path db) throws SQLException {
        Connection app = DriverManager.getConnection("jdbc:sqlite:" + db + "?journal_mode=WAL");
        try (Statement s = app.createStatement()) {
            s.execute("CREATE TABLE progress (id INTEGER PRIMARY KEY, stars INTEGER)");
            s.execute("PRAGMA wal_checkpoint(TRUNCATE)");
            for (int i = 1; i <= 9; i++) s.execute("INSERT INTO progress (stars) VALUES (" + i + ")");
        }
        return app;
    }

    @Test
    void plainCopyOfARunningDatabaseLosesTheLatestWrites() throws Exception {
        Path db = dir.resolve("dungeon.db");
        try (Connection app = runningApp(db)) {
            Path copy = dir.resolve("copied.db");
            Files.copy(db, copy);
            assertEquals(0, rows(copy), "문서의 옛 백업(실행 중 파일 복사)은 WAL 의 쓰기를 빠뜨린다");
        }
    }

    @Test
    void snapshotOfARunningDatabaseHasEverythingTheAppWrote() throws Exception {
        Path db = dir.resolve("dungeon.db");
        try (Connection app = runningApp(db)) {
            Path out = dir.resolve("backup.db");
            DbBackup.snapshot(db, out);
            assertEquals(9, rows(out));
            // 앱은 계속 쓴다 — 백업이 앱을 막지 않았다
            try (Statement s = app.createStatement()) {
                s.execute("INSERT INTO progress (stars) VALUES (10)");
            }
            assertEquals(9, rows(out), "백업은 그 시점 그대로");
        }
    }

    @Test
    void snapshotRefusesToOverwriteAndToTakeAMissingDatabase() throws Exception {
        Path db = dir.resolve("dungeon.db");
        try (Connection app = runningApp(db)) {
            Path out = dir.resolve("backup.db");
            DbBackup.snapshot(db, out);
            org.junit.jupiter.api.Assertions.assertThrows(java.io.IOException.class, () -> DbBackup.snapshot(db, out));
        }
        org.junit.jupiter.api.Assertions.assertThrows(java.io.IOException.class, () -> DbBackup.snapshot(dir.resolve("none.db"), dir.resolve("x.db")));
    }

    /** `backup -` 는 백업 파일 내용을 표준 출력으로 낸다(설치본 backup.sh 가 호스트 파일로 받는다). */
    @Test
    void cliStreamsTheBackupToStandardOutput() throws Exception {
        Path db = dir.resolve("dungeon.db");
        PrintStream real = System.out;
        var captured = new ByteArrayOutputStream();
        try (Connection app = runningApp(db)) {
            System.setOut(new PrintStream(captured, true));
            DbBackup.run(new String[] {"-"}, dir.toString());
        } finally {
            System.setOut(real);
        }
        Path out = dir.resolve("streamed.db");
        Files.write(out, captured.toByteArray());
        assertTrue(new String(captured.toByteArray(), 0, 15, java.nio.charset.StandardCharsets.US_ASCII).equals("SQLite format 3"));
        assertEquals(9, rows(out));
    }
}
