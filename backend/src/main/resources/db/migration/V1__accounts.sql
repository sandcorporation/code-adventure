-- 첫 스키마: 학원·계정·반. 진도·별·힌트는 뒤 티켓의 마이그레이션이 더한다.
CREATE TABLE academy (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL,
    created_at TEXT    NOT NULL
);

CREATE TABLE app_user (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    academy_id    INTEGER NOT NULL REFERENCES academy (id),
    username      TEXT    NOT NULL UNIQUE,
    password_hash TEXT    NOT NULL,
    display_name  TEXT    NOT NULL,
    role          TEXT    NOT NULL CHECK (role IN ('ACADEMY_ADMIN', 'INSTRUCTOR', 'STUDENT')),
    active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at    TEXT    NOT NULL
);
CREATE INDEX idx_app_user_academy ON app_user (academy_id, role);

CREATE TABLE classroom (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    academy_id INTEGER NOT NULL REFERENCES academy (id),
    name       TEXT    NOT NULL,
    created_at TEXT    NOT NULL,
    UNIQUE (academy_id, name)
);

-- 반에 속한 학생·강사. 역할은 app_user.role 이 정한다.
CREATE TABLE classroom_member (
    classroom_id INTEGER NOT NULL REFERENCES classroom (id) ON DELETE CASCADE,
    user_id      INTEGER NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    PRIMARY KEY (classroom_id, user_id)
);
CREATE INDEX idx_classroom_member_user ON classroom_member (user_id);
