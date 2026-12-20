-- 컴파일 오류로 끝난 실행 수(#212). attempts·fails 에는 그대로 들어 있어(강사 화면의 실패·막힘 셈) 이 값만 따로 센다.
-- 화면의 힌트 열림 셈은 fails - compile_errors(컴파일 오류는 힌트 셈에 넣지 않는다).
ALTER TABLE level_progress ADD COLUMN compile_errors INTEGER NOT NULL DEFAULT 0 CHECK (compile_errors >= 0);
