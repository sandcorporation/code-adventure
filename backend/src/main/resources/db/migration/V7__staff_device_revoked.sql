-- 철회된 기기 쿠키: 한 기기 칸에서 기준(5회)을 넘게 틀린 비밀번호가 온 쿠키의 기기 번호. 철회된 번호의 쿠키는 처음 보는 기기(원격 주소 칸)로 취급된다.
-- 비밀번호를 다시 정하면 쿠키가 모두 무효가 되고(서명에 비밀번호 해시가 든다), 계정을 지우면 함께 지워진다.
CREATE TABLE staff_device_revoked (
    user_id INTEGER NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    device_id TEXT NOT NULL,
    PRIMARY KEY (user_id, device_id)
);
