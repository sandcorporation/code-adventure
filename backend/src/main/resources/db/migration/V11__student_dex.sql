-- 도감: 학생별로 열린 카드(만난 몬스터·찾은 보물)와 열린 때(다른 PC 에서도 같은 도감). 카드 목록·글·여는 조건(단계와 별 종류)은 이야기 파일(story.json)이 말한다.
-- 서버가 제출을 재판정해 별을 얻은 뒤, 그 단계의 별로 열리는 카드를 한 번만 적는다(카드는 한 번 열리면 남는다).
CREATE TABLE student_dex (
    user_id  INTEGER NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    card_id  TEXT    NOT NULL,
    found_at TEXT    NOT NULL,
    PRIMARY KEY (user_id, card_id)
);
