-- 모험가 꾸미기: 학생별로 고른 투구·망토·색(다른 PC 에서도 같은 모양). 고를 수 있는 값과 열리는 별 수는 이야기 파일(story.json)이 말하고,
-- 서버가 저장할 때 모은 별(level_progress)로 다시 센다. 별은 쓰지 않는다.
CREATE TABLE student_look (
    user_id    INTEGER PRIMARY KEY REFERENCES app_user (id) ON DELETE CASCADE,
    helmet     TEXT NOT NULL,
    cape       TEXT NOT NULL,
    color      TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
