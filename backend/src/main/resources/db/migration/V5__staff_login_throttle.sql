-- 강사·관리자 로그인 간격: 이 시각(epoch 밀리초)이 되기 전에 온 시도는 비밀번호를 검사하지 않고 거절한다. 없으면 NULL.
ALTER TABLE app_user ADD COLUMN next_login_at INTEGER;
