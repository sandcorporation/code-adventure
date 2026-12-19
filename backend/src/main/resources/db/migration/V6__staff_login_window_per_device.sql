-- 강사·관리자 로그인 간격을 계정 × 기기로 둔다(V5 의 계정 한 칸을 대신한다): 학생 스크립트가 아이디를 두드려도 그 계정의 「처음 보는 기기」 칸(device_id = '')만 막힌다.
-- 기기 쿠키가 맞는 브라우저는 자기 칸(device_id = 쿠키의 기기 번호)을 쓴다. next_login_at(epoch 밀리초)이 되기 전에 온 시도는 비밀번호를 검사하지 않고 거절한다.
CREATE TABLE staff_login_window (
    user_id INTEGER NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    device_id TEXT NOT NULL,
    failed_logins INTEGER NOT NULL DEFAULT 0,
    next_login_at INTEGER,
    PRIMARY KEY (user_id, device_id)
);
ALTER TABLE app_user DROP COLUMN next_login_at;
