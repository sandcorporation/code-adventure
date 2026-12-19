-- 세션 무효 번호: 비밀번호를 다시 정하거나 계정을 끄면 1 올라간다. 로그인한 세션은 로그인 때의 번호를 들고 있고,
-- 요청마다 지금 번호와 다르면 끊긴다. 기존 계정은 0 에서 시작하므로 옛 백업을 되살려도 로그인과 열려 있는 세션은 그대로다.
ALTER TABLE app_user ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0;
