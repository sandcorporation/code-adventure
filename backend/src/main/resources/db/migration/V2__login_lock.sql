-- 로그인 시도 제한: 연달아 틀린 횟수와 잠금이 풀리는 시각(epoch 밀리초). 잠기지 않았으면 NULL.
ALTER TABLE app_user ADD COLUMN failed_logins INTEGER NOT NULL DEFAULT 0;
ALTER TABLE app_user ADD COLUMN locked_until INTEGER;
