-- 진도·별·힌트 기록. 별은 서버가 제출 코드를 다시 돌려 판정한 것만 쓴다(화면이 보낸 별은 믿지 않는다).

-- 학생·단계마다 한 줄. 별은 한 번 받으면 다시 풀어 놓쳐도 남는다(star_* 는 0 → 1 로만 간다).
CREATE TABLE level_progress (
    user_id       INTEGER NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    level_id      TEXT    NOT NULL,
    star_escape   INTEGER NOT NULL DEFAULT 0 CHECK (star_escape IN (0, 1)),
    star_treasure INTEGER NOT NULL DEFAULT 0 CHECK (star_treasure IN (0, 1)),
    star_code     INTEGER NOT NULL DEFAULT 0 CHECK (star_code IN (0, 1)),
    -- 재판정까지 간 제출 횟수(컴파일 오류·허용 밖 클래스로 막힌 제출은 세지 않는다)
    attempts      INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    -- 그중 출구에 닿지 못한 제출(별을 놓친 횟수). 화면의 힌트 열림 기준(진행 규칙)이 이 값을 쓴다
    fails         INTEGER NOT NULL DEFAULT 0 CHECK (fails >= 0),
    -- 마지막으로 재판정한 코드(학생 파일 전체)와 그때 끝난 이유(escaped·failed·timeout·exception)
    last_code     TEXT,
    last_end      TEXT,
    updated_at    TEXT    NOT NULL,
    PRIMARY KEY (user_id, level_id)
);

-- 힌트 사용: 학생·단계·힌트 단계마다 처음 연 때 한 줄. 단계 이름은 코드가 정한다(line 줄 짚기 · skeleton 답안 뼈대 · teacher 강사 호출).
CREATE TABLE hint_use (
    user_id  INTEGER NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    level_id TEXT    NOT NULL,
    stage    TEXT    NOT NULL,
    used_at  TEXT    NOT NULL,
    PRIMARY KEY (user_id, level_id, stage)
);
