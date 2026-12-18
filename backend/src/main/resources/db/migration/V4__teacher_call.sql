-- 강사 호출: 학생이 힌트 3단계(강사 호출)를 열면 한 줄이 생기고, 강사가 끝내면 resolved_at 이 찬다.
CREATE TABLE teacher_call (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    level_id    TEXT    NOT NULL,
    -- 부를 때까지 그 단계에서 실패한 횟수
    fails       INTEGER NOT NULL DEFAULT 0 CHECK (fails >= 0),
    called_at   TEXT    NOT NULL,
    resolved_at TEXT,
    resolved_by INTEGER REFERENCES app_user (id) ON DELETE SET NULL
);

-- 학생 한 명이 동시에 들 수 있는 손은 하나다(다시 부르면 그 손이 새 단계를 가리킨다).
CREATE UNIQUE INDEX teacher_call_open ON teacher_call (user_id) WHERE resolved_at IS NULL;
