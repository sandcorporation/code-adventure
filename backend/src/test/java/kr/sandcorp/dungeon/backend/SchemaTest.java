package kr.sandcorp.dungeon.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

/** 첫 스키마의 제약이 SQLite 에서 실제로 걸리는지. */
class SchemaTest extends ApiTestBase {

    @Test
    void foreignKeysAreEnforced() {
        assertEquals(1, jdbc.sql("PRAGMA foreign_keys").query(Integer.class).single());
        assertThrows(org.springframework.jdbc.UncategorizedSQLException.class, () -> jdbc.sql(
                        "INSERT INTO app_user (academy_id, username, password_hash, display_name, role, created_at)"
                                + " VALUES (9999, 'ghost', 'x', 'x', 'STUDENT', 'now')")
                .update());
    }

    @Test
    void roleAndUsernameConstraints() {
        assertThrows(org.springframework.jdbc.UncategorizedSQLException.class, () -> jdbc.sql(
                        "INSERT INTO app_user (academy_id, username, password_hash, display_name, role, created_at)"
                                + " VALUES (" + academyA + ", 'king', 'x', 'x', 'KING', 'now')")
                .update());
        assertThrows(org.springframework.jdbc.UncategorizedSQLException.class, () -> jdbc.sql(
                        "INSERT INTO app_user (academy_id, username, password_hash, display_name, role, created_at)"
                                + " VALUES (" + academyA + ", 'stud-a1', 'x', 'x', 'STUDENT', 'now')")
                .update());
    }

    @Test
    void deletingAClassroomDropsItsMembershipsOnly() {
        jdbc.sql("DELETE FROM classroom WHERE id = :id").param("id", classA1).update();
        assertEquals(0, jdbc.sql("SELECT COUNT(*) FROM classroom_member WHERE classroom_id = :id").param("id", classA1).query(Integer.class).single());
        assertEquals(true, accounts.findById(studentA1).isPresent());
    }
}
